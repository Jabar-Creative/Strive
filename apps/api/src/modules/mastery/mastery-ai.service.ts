import {
  BadRequestException,
  ConflictException,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { sql, type Kysely, type Transaction } from 'kysely';

import { DATABASE, type DB } from '../../infra/kysely';
import { AiJobsService, pastikanKuotaAi } from '../ai';
import { PricingConfigService } from '../payment';
import { CoinLedgerService } from '../wallet';

import { PERTANYAAN_PER_SESI, type Program, pilihPertanyaan, programSah } from './bank-soal';
import { MasteryService, type MasterySession, type MasteryTurn } from './mastery.service';

/** Batas satu jawaban wawancara — kenop biaya token, sekaligus batas wajar. */
export const MAKS_JAWABAN = 3_000;
/** Batas draf personal statement (±1.500 kata; statement beasiswa umumnya ≤1.000). */
export const MAKS_STATEMENT = 10_000;
export const MIN_STATEMENT = 200;

type Trx = Transaction<DB>;

/**
 * Mastery Track — `MT-02` (wawancara) dan `MT-03` (personal statement),
 * PRD §7 E12.
 *
 * ── Uang: pola CV builder, bukan pola baru ──
 *
 * Satu TRX: `users` FOR UPDATE → kuota AI gabungan → baris `ai_jobs` → hold
 * `ref_type='ai_job'`. Enqueue SETELAH commit (aturan keras 10). Settle saat
 * finalisasi sukses, release saat gagal atau disapu (`MasteryFinalizeService`
 * lewat hook `PENYELESAI_JOB_AI`, sama dengan `CvFinalizeService`).
 *
 * ── Penyimpangan dari AC-MT-1, dan alasannya ──
 *
 * AC-MT-1 menulis 300 koin ditahan saat sesi wawancara DIBUKA. Di sini hold
 * ditulis saat jawaban DIKIRIM (bersama baris job). Dua alasan:
 *
 * 1. Hold saat dibuka tidak terikat job apa pun, jadi sesi yang ditinggalkan
 *    menahan koin SELAMANYA — reaper hanya melepas hold scan dan hold
 *    `ai_job` milik job yang mengendap.
 * 2. AC-MT-3 menjanjikan sesi gagal bisa diulang. Index unik
 *    `(user_id, ref_type, ref_id, entry_type)` menolak hold kedua untuk ref
 *    yang sama; ref per JOB (satu percobaan = satu job) membuat ulang aman.
 *
 * Yang dijanjikan AC tetap utuh: tidak ada LLM tanpa hold, dan gagal = koin
 * kembali penuh. Membuka sesi gratis; mengirim yang berbayar.
 */
@Injectable()
export class MasteryAiService {
  constructor(
    @Inject(DATABASE) private readonly db: Kysely<DB>,
    private readonly coins: CoinLedgerService,
    private readonly pricing: PricingConfigService,
    private readonly jobs: AiJobsService,
    private readonly mastery: MasteryService,
  ) {}

  /** `POST /mastery/interview` — lima pertanyaan dari bank soal, tanpa biaya. */
  async bukaWawancara(userId: string, target: unknown): Promise<MasterySession> {
    if (!programSah(target)) {
      galat("target wajib 'chevening', 'lpdp', atau 'fulbright'", 'target');
    }
    const sekarang = new Date().toISOString();
    const turns: MasteryTurn[] = pilihPertanyaan(target).map((text) => ({
      role: 'question',
      text,
      at: sekarang,
    }));
    const row = await this.db
      .insertInto('mastery_sessions')
      .values({ user_id: userId, kind: 'interview', target, turns: JSON.stringify(turns) })
      .returning('id')
      .executeTakeFirstOrThrow();
    return this.mastery.byId(userId, row.id);
  }

  /** `POST /mastery/interview/:id/submit` ⚡ — jawaban → feedback LLM. */
  async kirimJawaban(
    userId: string,
    sessionId: string,
    jawaban: unknown,
    idempotencyKey: string,
  ): Promise<MasterySession> {
    const replay = await this.sesiDariKunci(userId, idempotencyKey);
    if (replay) return replay;

    if (!Array.isArray(jawaban) || jawaban.length !== PERTANYAAN_PER_SESI) {
      galat(`answers wajib ${PERTANYAAN_PER_SESI} jawaban teks`, 'answers');
    }
    const bersih = jawaban.map((j, i) => {
      if (typeof j !== 'string' || j.trim().length === 0) {
        galat(`Jawaban ${i + 1} masih kosong`, `answers.${i}`);
      }
      if (j.length > MAKS_JAWABAN)
        galat(`Jawaban ${i + 1} maksimal ${MAKS_JAWABAN} karakter`, `answers.${i}`);
      return j.trim();
    });
    const biaya = await this.biaya('interview_cost_coins');

    const jobId = await this.db.transaction().execute(async (trx) => {
      await this.kunciPengguna(trx, userId);
      const sesi = await trx
        .selectFrom('mastery_sessions')
        .select(['id', 'kind', 'target', 'status', 'turns'])
        .where('id', '=', sessionId)
        .where('user_id', '=', userId)
        .forUpdate()
        .executeTakeFirst();
      if (!sesi || sesi.kind !== 'interview') throw tidakAda();
      // `failed` boleh dikirim ULANG (AC-MT-3): hold lamanya sudah dilepas.
      if (sesi.status !== 'draft' && sesi.status !== 'failed') {
        throw new ConflictException({
          error: {
            code: 'ALREADY_PURCHASED',
            message: 'Sesi ini sudah dikirim',
            details: { status: sesi.status },
          },
        });
      }
      await pastikanKuotaAi(trx, userId);

      const pertanyaan = (sesi.turns as unknown as MasteryTurn[]).filter(
        (t) => t.role === 'question',
      );
      const sekarang = new Date().toISOString();
      const turns: MasteryTurn[] = pertanyaan.flatMap((q, i) => [
        q,
        { role: 'answer', text: bersih[i]!, at: sekarang },
      ]);

      const id = await this.jobs.buat(trx, {
        userId,
        kind: 'interview_feedback',
        input: {
          session_id: sessionId,
          target: sesi.target,
          qa: pertanyaan.map((q, i) => ({ pertanyaan: q.text, jawaban: bersih[i] })),
        },
      });
      await this.tahan(trx, userId, biaya, id, idempotencyKey, 'MT-02: feedback wawancara');
      await trx
        .updateTable('mastery_sessions')
        .set({ turns: JSON.stringify(turns), status: 'submitted', feedback: null })
        .where('id', '=', sessionId)
        .execute();
      return id;
    });

    await this.jobs.enqueue(jobId); // SETELAH commit — aturan keras 10
    return this.mastery.byId(userId, sessionId);
  }

  /** `POST /mastery/statement` ⚡ — draf personal statement → review terstruktur. */
  async kirimStatement(
    userId: string,
    target: unknown,
    teks: unknown,
    idempotencyKey: string,
  ): Promise<MasterySession> {
    const replay = await this.sesiDariKunci(userId, idempotencyKey);
    if (replay) return replay;

    if (!programSah(target)) {
      galat("target wajib 'chevening', 'lpdp', atau 'fulbright'", 'target');
    }
    if (typeof teks !== 'string' || teks.trim().length < MIN_STATEMENT) {
      galat(`Draf minimal ${MIN_STATEMENT} karakter`, 'text');
    }
    if (teks.length > MAKS_STATEMENT) galat(`Draf maksimal ${MAKS_STATEMENT} karakter`, 'text');
    const biaya = await this.biaya('statement_cost_coins');
    const program: Program = target;

    const { jobId, sessionId } = await this.db.transaction().execute(async (trx) => {
      await this.kunciPengguna(trx, userId);
      await pastikanKuotaAi(trx, userId);
      const sesi = await trx
        .insertInto('mastery_sessions')
        .values({
          user_id: userId,
          kind: 'statement',
          target: program,
          status: 'submitted',
          turns: JSON.stringify([
            { role: 'answer', text: teks.trim(), at: new Date().toISOString() },
          ] satisfies MasteryTurn[]),
        })
        .returning('id')
        .executeTakeFirstOrThrow();
      const id = await this.jobs.buat(trx, {
        userId,
        kind: 'statement_review',
        input: { session_id: sesi.id, target: program, teks: teks.trim() },
      });
      await this.tahan(trx, userId, biaya, id, idempotencyKey, 'MT-03: review personal statement');
      return { jobId: id, sessionId: sesi.id };
    });

    await this.jobs.enqueue(jobId);
    return this.mastery.byId(userId, sessionId);
  }

  private async biaya(kolom: 'interview_cost_coins' | 'statement_cost_coins'): Promise<number> {
    const cfg = await this.pricing.getCurrentVersion();
    if (!cfg) {
      throw new ServiceUnavailableException({
        error: { code: 'PRICING_NOT_CONFIGURED', message: 'Harga belum diterbitkan', details: {} },
      });
    }
    return cfg[kolom];
  }

  private async kunciPengguna(trx: Trx, userId: string): Promise<void> {
    await trx.selectFrom('users').select('id').where('id', '=', userId).forUpdate().execute();
  }

  private async tahan(
    trx: Trx,
    userId: string,
    jumlah: number,
    jobId: string,
    idempotencyKey: string,
    note: string,
  ): Promise<void> {
    const hold = await this.coins.hold(trx, {
      userId,
      amount: jumlah,
      refType: 'ai_job',
      refId: jobId,
      idempotencyKey,
      note,
    });
    // Kunci ini sudah memegang hold percobaan LAIN yang bersamaan (pola
    // PL-01/AI-07): 409 jujur, dan TRX ini rollback termasuk baris job-nya.
    if (hold.refId !== jobId) {
      throw new HttpException(
        {
          error: {
            code: 'KEY_CONFLICT',
            message: 'Idempotency-Key ini sedang dipakai percobaan lain',
            details: {},
          },
        },
        HttpStatus.CONFLICT,
      );
    }
  }

  /**
   * Replay kunci yang sama → sesi yang sama, tanpa hold dan kuota baru.
   * Kunci → hold ledger → job → `input.session_id`. Job `failed` TIDAK
   * dijawab dari sini: percobaan ulang adalah percobaan baru (kunci baru).
   */
  private async sesiDariKunci(userId: string, key: string): Promise<MasterySession | null> {
    const r = await this.db
      .selectFrom('coin_ledger as cl')
      .innerJoin('ai_jobs as j', 'j.id', 'cl.ref_id')
      .select(['j.status', sql<string>`j.input->>'session_id'`.as('session_id')])
      .where('cl.user_id', '=', userId)
      .where('cl.idempotency_key', '=', key)
      .where('cl.ref_type', '=', 'ai_job')
      .where('j.kind', 'in', ['interview_feedback', 'statement_review'])
      .executeTakeFirst();
    if (!r || r.status === 'failed' || !r.session_id) return null;
    return this.mastery.byId(userId, r.session_id);
  }
}

function galat(pesan: string, field: string): never {
  throw new BadRequestException({
    error: { code: 'VALIDATION_ERROR', message: pesan, details: { field } },
  });
}

function tidakAda(): NotFoundException {
  return new NotFoundException({
    error: { code: 'NOT_FOUND', message: 'Sesi tidak ditemukan', details: {} },
  });
}
