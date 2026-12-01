import { Inject, Injectable, Logger } from '@nestjs/common';
import type { Kysely } from 'kysely';

import { DATABASE, type DB } from '../../infra/kysely';
import type { AiRunResult, BarisJobAi, PenyelesaiJobAi } from '../ai';
import { CoinLedgerService } from '../wallet';

/**
 * Finalisasi job Mastery — `MT-02`/`MT-03`, penyedia `PENYELESAI_JOB_AI`.
 * Pola `CvFinalizeService` (AI-07), termasuk kontraknya: `sukses` idempoten
 * terhadap pengantaran ulang BullMQ, `gagal` aman dipanggil tanpa `sukses`.
 *
 * Satu kelas dasar, dua penyedia, karena hook memilih penyedia lewat SATU
 * `kind`. Keduanya didaftarkan di factory `PENYELESAI_JOB_AI` milik
 * `CareerModule` — token array yang didaftarkan dua modul saling menimpa
 * diam-diam, dan gejalanya hold menggantung tanpa galat (#86 versi lain).
 */
abstract class MasteryFinalizeDasar implements PenyelesaiJobAi {
  abstract readonly kind: 'interview_feedback' | 'statement_review';
  protected readonly log = new Logger(MasteryFinalizeDasar.name);

  constructor(
    @Inject(DATABASE) private readonly db: Kysely<DB>,
    private readonly coins: CoinLedgerService,
  ) {}

  async sukses(jobId: string, baris: BarisJobAi, hasil: AiRunResult): Promise<void> {
    const sessionId = sesiDari(baris);
    const feedback = bacaFeedback(hasil.output);
    await this.db.transaction().execute(async (trx) => {
      const sesi = await trx
        .selectFrom('mastery_sessions')
        .select(['status'])
        .where('id', '=', sessionId)
        .where('user_id', '=', baris.userId)
        .forUpdate()
        .executeTakeFirst();
      if (!sesi) throw new Error(`sesi mastery ${sessionId} tidak ada untuk job ${jobId}`);
      // Pengantaran ulang: feedback sudah tersimpan — cukup settle (idempoten).
      if (sesi.status !== 'ai_reviewed') {
        await trx
          .updateTable('mastery_sessions')
          .set({ feedback: JSON.stringify(feedback), status: 'ai_reviewed' })
          .where('id', '=', sessionId)
          .execute();
      }
      await this.coins.settle(trx, {
        userId: baris.userId,
        refType: 'ai_job',
        refId: jobId,
        note: 'Mastery: feedback AI diterima',
      });
    });
  }

  async gagal(jobId: string, baris: BarisJobAi): Promise<void> {
    const sessionId = sesiDari(baris);
    await this.db.transaction().execute(async (trx) => {
      await this.coins.release(trx, {
        userId: baris.userId,
        refType: 'ai_job',
        refId: jobId,
        // Generik: note tampil di riwayat dompet (pola PL-01 T4).
        reason: 'feedback Mastery gagal',
      });
      // `failed` hanya kalau belum ditinjau — job lama yang gagal tidak boleh
      // menurunkan sesi yang SUDAH berhasil lewat percobaan ulang.
      await trx
        .updateTable('mastery_sessions')
        .set({ status: 'failed' })
        .where('id', '=', sessionId)
        .where('user_id', '=', baris.userId)
        .where('status', '=', 'submitted')
        .execute();
    });
  }
}

@Injectable()
export class InterviewFinalizeService extends MasteryFinalizeDasar {
  readonly kind = 'interview_feedback' as const;
}

@Injectable()
export class StatementFinalizeService extends MasteryFinalizeDasar {
  readonly kind = 'statement_review' as const;
}

function sesiDari(baris: BarisJobAi): string {
  const id = (baris.input as { session_id?: unknown } | null)?.session_id;
  if (typeof id !== 'string') throw new Error(`job ${baris.id} tanpa session_id`);
  return id;
}

/**
 * Bentuk minimal sebelum menyentuh database — isi `output` milik rute AI.
 * `saran: true` WAJIB ada (MT-5): keluaran yang tidak menandai dirinya
 * sebagai saran tidak boleh disimpan sebagai feedback.
 */
function bacaFeedback(output: unknown): Record<string, unknown> {
  if (typeof output !== 'object' || output === null || Array.isArray(output)) {
    throw new Error('output Mastery bukan objek');
  }
  const o = output as Record<string, unknown>;
  if (o['saran'] !== true) throw new Error('output Mastery tanpa penanda saran (MT-5)');
  return o;
}
