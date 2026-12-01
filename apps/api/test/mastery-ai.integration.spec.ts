import { NotFoundException } from '@nestjs/common';
import { Kysely, sql } from 'kysely';
import type { Queue } from 'bullmq';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { createDatabase, type DB } from '../src/infra/kysely';
import { type AiRunResult, AiJobsService, type BarisJobAi } from '../src/modules/ai';
import {
  BANK_SOAL,
  InterviewFinalizeService,
  MasteryAiService,
  MasteryService,
  StatementFinalizeService,
} from '../src/modules/mastery';
import { PricingConfigService } from '../src/modules/payment';
import { CoinLedgerService } from '../src/modules/wallet';

/**
 * Mastery Track — MT-02/MT-03 terhadap PostgreSQL sungguhan (jalur uang).
 *
 * AC-MT-1..4 dengan satu penyimpangan yang disengaja dan tercatat di
 * `MasteryAiService`: hold ditulis saat jawaban DIKIRIM (bersama baris job),
 * bukan saat sesi dibuka.
 */

const URL_DEV = 'postgres://strive:strive_dev_only@localhost:55432/strive';
const url = process.env['DATABASE_URL_TEST'] ?? process.env['DATABASE_URL'] ?? URL_DEV;

const uuid = (n: number) => `00000000-0000-4000-8000-0a${String(n).padStart(10, '0')}`;
const AKU = uuid(1);
const LAIN = uuid(2);
const MISKIN = uuid(3);
const BIAYA_WAWANCARA = 300;
const BIAYA_STATEMENT = 500;
const JAWABAN = [
  'Saya memimpin 12 relawan mengajar di desa selama dua tahun.',
  'Saya memilih kampus ini karena riset kebijakan pendidikannya.',
  'Kegagalan terbesar saya adalah proyek pertama yang terlambat tiga bulan.',
  'Setelah pulang saya akan bekerja di dinas pendidikan provinsi.',
  'Saya akan menjaga jaringan alumni lewat komunitas daring bulanan.',
];
const STATEMENT =
  'Saya ingin mempelajari kebijakan publik karena di daerah saya empat puluh persen anak putus sekolah sebelum SMA. '.repeat(
    3,
  );

let db: Kysely<DB>;
let svc: MasteryAiService;
let wawancara: InterviewFinalizeService;
let statement: StatementFinalizeService;
let reachable = false;
let terlihatSaatEnqueue: boolean[] = [];

function antreanPalsu(): Queue {
  return {
    getJob: vi.fn(async () => null),
    add: vi.fn(async (_n: string, data: { jobId: string }) => {
      // Aturan keras 10: baris job SUDAH ter-commit saat enqueue.
      const r = await db.selectFrom('ai_jobs').select('id').where('id', '=', data.jobId).execute();
      terlihatSaatEnqueue.push(r.length === 1);
      return { id: data.jobId };
    }),
  } as unknown as Queue;
}

async function saldo(userId: string): Promise<{ cache: number; ledger: number }> {
  const u = await db
    .selectFrom('users')
    .select('coin_balance')
    .where('id', '=', userId)
    .executeTakeFirstOrThrow();
  const l = await db
    .selectFrom('coin_ledger')
    .select(sql<string>`coalesce(sum(amount), 0)`.as('s'))
    .where('user_id', '=', userId)
    .executeTakeFirstOrThrow();
  return { cache: u.coin_balance, ledger: Number(l.s) };
}

async function jobDari(sessionId: string) {
  return db
    .selectFrom('ai_jobs')
    .select(['id', 'kind', 'status', 'input', 'user_id'])
    .where(sql<string>`input->>'session_id'`, '=', sessionId)
    .orderBy('created_at', 'desc')
    .execute();
}

const baris = (j: { id: string; user_id: string; kind: string; input: unknown }): BarisJobAi => ({
  id: j.id,
  userId: j.user_id,
  kind: j.kind as BarisJobAi['kind'],
  input: j.input,
});

const hasilSah = (output: unknown): AiRunResult => ({
  output,
  model: 'demo',
  promptVersion: 'mastery-interview/2026-12-01',
  inputTokens: 10,
  outputTokens: 5,
  costUsd: 0,
});

beforeAll(async () => {
  db = createDatabase(url);
  const koin = new CoinLedgerService();
  svc = new MasteryAiService(
    db,
    koin,
    new PricingConfigService(db),
    new AiJobsService(db, antreanPalsu()),
    new MasteryService(db),
  );
  wawancara = new InterviewFinalizeService(db, koin);
  statement = new StatementFinalizeService(db, koin);
  try {
    await db.selectFrom('mastery_sessions').select('id').limit(1).execute();
    reachable = true;
  } catch {
    reachable = false;
  }
});

afterAll(async () => {
  if (db) await db.destroy();
});

beforeEach(async () => {
  if (!reachable) return;
  terlihatSaatEnqueue = [];
  await sql`TRUNCATE users, ai_jobs, mastery_sessions, coin_ledger, audit_log, pricing_config RESTART IDENTITY CASCADE`.execute(
    db,
  );
  await db
    .insertInto('users')
    .values([
      { id: AKU, email: 'mt-aku@uji.test', display_name: 'Aku', coin_balance: 2000 },
      { id: LAIN, email: 'mt-lain@uji.test', display_name: 'Lain', coin_balance: 2000 },
      { id: MISKIN, email: 'mt-miskin@uji.test', display_name: 'Miskin', coin_balance: 100 },
    ])
    .execute();
  for (const [u, n] of [
    [AKU, 2000],
    [LAIN, 2000],
    [MISKIN, 100],
  ] as const) {
    await db
      .insertInto('coin_ledger')
      .values({ user_id: u, entry_type: 'adjust', amount: n, balance_after: n })
      .execute();
  }
  await db
    .insertInto('pricing_config')
    .values({
      version: 1,
      coin_price_idr: 25,
      scan_cost_coins: 2400,
      scan_cached_cost_coins: 240,
      lesson_reward_coins: 20,
      cv_cost_coins: 400,
      interview_cost_coins: BIAYA_WAWANCARA,
      statement_cost_coins: BIAYA_STATEMENT,
      prompt_run_cost_coins: 20,
      freeze_cost_coins: 200,
      packages: JSON.stringify([{ id: 'starter', name: 'Starter', coins: 1000, price_idr: 25000 }]),
      created_by: AKU,
    })
    .execute();
});

describe('MT-02 — wawancara terpandu', () => {
  it('database siap dipakai', () => {
    expect(reachable, `DATABASE_URL tidak bisa dipakai (${url})`).toBe(true);
  });

  it('bank soal: minimal 30 pertanyaan untuk 3 program (MT-2)', () => {
    const total = Object.values(BANK_SOAL).reduce((n, x) => n + new Set(x).size, 0);
    expect(Object.keys(BANK_SOAL).sort()).toEqual(['chevening', 'fulbright', 'lpdp']);
    expect(total).toBeGreaterThanOrEqual(30);
  });

  it('membuka sesi: 5 pertanyaan dari bank program itu, TANPA koin', async () => {
    if (!reachable) return;
    const s = await svc.bukaWawancara(AKU, 'chevening');
    const q = s.turns.filter((t) => t.role === 'question').map((t) => t.text);
    expect(q).toHaveLength(5);
    expect(new Set(q).size).toBe(5);
    for (const x of q) expect(BANK_SOAL.chevening).toContain(x);
    expect(s.status).toBe('draft');
    expect(await saldo(AKU)).toEqual({ cache: 2000, ledger: 2000 });
  });

  it('target asing ditolak', async () => {
    if (!reachable) return;
    await expect(svc.bukaWawancara(AKU, 'harvard')).rejects.toThrow();
  });

  it('kirim jawaban: hold 300, job interview_feedback ter-commit SEBELUM enqueue, status submitted', async () => {
    if (!reachable) return;
    const s = await svc.bukaWawancara(AKU, 'lpdp');
    const hasil = await svc.kirimJawaban(AKU, s.id, JAWABAN, 'k-1');
    expect(hasil.status).toBe('submitted');
    expect(hasil.turns.filter((t) => t.role === 'answer').map((t) => t.text)).toEqual(JAWABAN);
    expect(await saldo(AKU)).toEqual({ cache: 1700, ledger: 1700 });
    const [job] = await jobDari(s.id);
    expect(job!.kind).toBe('interview_feedback');
    expect((job!.input as { qa: unknown[] }).qa).toHaveLength(5);
    expect(terlihatSaatEnqueue).toEqual([true]);
  });

  it('replay kunci yang sama = sesi yang sama, SATU hold', async () => {
    if (!reachable) return;
    const s = await svc.bukaWawancara(AKU, 'lpdp');
    await svc.kirimJawaban(AKU, s.id, JAWABAN, 'k-replay');
    const lagi = await svc.kirimJawaban(AKU, s.id, JAWABAN, 'k-replay');
    expect(lagi.id).toBe(s.id);
    expect(await saldo(AKU)).toEqual({ cache: 1700, ledger: 1700 });
    expect(await jobDari(s.id)).toHaveLength(1);
  });

  it('jawaban kurang dari 5 atau kosong ditolak tanpa koin', async () => {
    if (!reachable) return;
    const s = await svc.bukaWawancara(AKU, 'lpdp');
    await expect(svc.kirimJawaban(AKU, s.id, JAWABAN.slice(0, 4), 'k-a')).rejects.toThrow();
    await expect(
      svc.kirimJawaban(AKU, s.id, [...JAWABAN.slice(0, 4), '   '], 'k-b'),
    ).rejects.toThrow();
    expect(await saldo(AKU)).toEqual({ cache: 2000, ledger: 2000 });
  });

  it('sesi milik orang lain tidak bisa dikirim — nol koin untuk siapa pun', async () => {
    if (!reachable) return;
    const s = await svc.bukaWawancara(AKU, 'lpdp');
    // 404 — sama dengan sesi yang tidak ada (pola MT-01; AC-MT-4 menulis 403).
    await expect(svc.kirimJawaban(LAIN, s.id, JAWABAN, 'k-lain')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(await saldo(AKU)).toEqual({ cache: 2000, ledger: 2000 });
    expect(await saldo(LAIN)).toEqual({ cache: 2000, ledger: 2000 });
  });

  it('saldo kurang: INSUFFICIENT_COINS, tidak ada job dan sesi tetap draft', async () => {
    if (!reachable) return;
    const s = await svc.bukaWawancara(MISKIN, 'lpdp');
    await expect(svc.kirimJawaban(MISKIN, s.id, JAWABAN, 'k-m')).rejects.toThrow();
    expect(await jobDari(s.id)).toHaveLength(0);
    const sesi = await db
      .selectFrom('mastery_sessions')
      .select('status')
      .where('id', '=', s.id)
      .executeTakeFirstOrThrow();
    expect(sesi.status).toBe('draft');
  });

  it('AC-MT-2: sukses → feedback tersimpan, ai_reviewed, settle sekali (idempoten)', async () => {
    if (!reachable) return;
    const s = await svc.bukaWawancara(AKU, 'lpdp');
    await svc.kirimJawaban(AKU, s.id, JAWABAN, 'k-ok');
    const [job] = await jobDari(s.id);
    const out = { saran: true, per_jawaban: [], ringkasan: 'r' };
    await wawancara.sukses(job!.id, baris(job!), hasilSah(out));
    await wawancara.sukses(job!.id, baris(job!), hasilSah(out)); // pengantaran ulang
    const sesi = await db
      .selectFrom('mastery_sessions')
      .select(['status', 'feedback'])
      .where('id', '=', s.id)
      .executeTakeFirstOrThrow();
    expect(sesi.status).toBe('ai_reviewed');
    expect(sesi.feedback).toEqual(out);
    const settle = await db
      .selectFrom('audit_log')
      .select('id')
      .where('action', '=', 'coin.settle')
      .where('subject_id', '=', job!.id)
      .execute();
    expect(settle).toHaveLength(1);
    expect(await saldo(AKU)).toEqual({ cache: 1700, ledger: 1700 });
  });

  it('keluaran tanpa penanda saran (MT-5) ditolak finalisasi', async () => {
    if (!reachable) return;
    const s = await svc.bukaWawancara(AKU, 'lpdp');
    await svc.kirimJawaban(AKU, s.id, JAWABAN, 'k-tanpa');
    const [job] = await jobDari(s.id);
    await expect(
      wawancara.sukses(job!.id, baris(job!), hasilSah({ per_jawaban: [] })),
    ).rejects.toThrow(/saran/);
  });

  it('AC-MT-3: gagal → koin kembali penuh, sesi failed, bisa diulang dengan SATU biaya', async () => {
    if (!reachable) return;
    const s = await svc.bukaWawancara(AKU, 'lpdp');
    await svc.kirimJawaban(AKU, s.id, JAWABAN, 'k-gagal');
    const [job] = await jobDari(s.id);
    await wawancara.gagal(job!.id, baris(job!));
    expect(await saldo(AKU)).toEqual({ cache: 2000, ledger: 2000 });
    const sesi = await db
      .selectFrom('mastery_sessions')
      .select('status')
      .where('id', '=', s.id)
      .executeTakeFirstOrThrow();
    expect(sesi.status).toBe('failed');

    // Ulang dengan kunci BARU (kunci milik percobaan).
    const ulang = await svc.kirimJawaban(AKU, s.id, JAWABAN, 'k-ulang');
    expect(ulang.status).toBe('submitted');
    expect(await saldo(AKU)).toEqual({ cache: 1700, ledger: 1700 });
  });

  it('job lama yang gagal tidak menurunkan sesi yang SUDAH berhasil', async () => {
    if (!reachable) return;
    const s = await svc.bukaWawancara(AKU, 'lpdp');
    await svc.kirimJawaban(AKU, s.id, JAWABAN, 'k-x');
    const [job] = await jobDari(s.id);
    await wawancara.sukses(job!.id, baris(job!), hasilSah({ saran: true }));
    await wawancara.gagal(job!.id, baris(job!)).catch(() => undefined);
    const sesi = await db
      .selectFrom('mastery_sessions')
      .select('status')
      .where('id', '=', s.id)
      .executeTakeFirstOrThrow();
    expect(sesi.status).toBe('ai_reviewed');
  });
});

describe('MT-03 — review personal statement', () => {
  it('kirim draf: sesi statement submitted, hold 500, job statement_review', async () => {
    if (!reachable) return;
    const s = await svc.kirimStatement(AKU, 'fulbright', STATEMENT, 'k-st');
    expect(s.kind).toBe('statement');
    expect(s.status).toBe('submitted');
    expect(await saldo(AKU)).toEqual({ cache: 1500, ledger: 1500 });
    const [job] = await jobDari(s.id);
    expect(job!.kind).toBe('statement_review');
    expect(terlihatSaatEnqueue).toEqual([true]);

    await statement.sukses(job!.id, baris(job!), hasilSah({ saran: true, struktur: {} }));
    const akhir = await db
      .selectFrom('mastery_sessions')
      .select('status')
      .where('id', '=', s.id)
      .executeTakeFirstOrThrow();
    expect(akhir.status).toBe('ai_reviewed');
  });

  it('draf terlalu pendek ditolak tanpa sesi dan tanpa koin', async () => {
    if (!reachable) return;
    await expect(svc.kirimStatement(AKU, 'lpdp', 'pendek', 'k-pendek')).rejects.toThrow();
    expect(await db.selectFrom('mastery_sessions').select('id').execute()).toHaveLength(0);
    expect(await saldo(AKU)).toEqual({ cache: 2000, ledger: 2000 });
  });

  it('kuota AI gabungan: hold Mastery ikut terhitung (sumber tunggal = ledger)', async () => {
    if (!reachable) return;
    for (let i = 0; i < 4; i++) await svc.kirimStatement(AKU, 'lpdp', STATEMENT, `kq-${i}`);
    const holds = await db
      .selectFrom('coin_ledger')
      .select(sql<string>`count(*)`.as('n'))
      .where('user_id', '=', AKU)
      .where('entry_type', '=', 'hold')
      .executeTakeFirstOrThrow();
    // Satu hold per percobaan — bukan dua (hold + baris sesi) seperti sebelum MT-02.
    expect(Number(holds.n)).toBe(4);
  });
});
