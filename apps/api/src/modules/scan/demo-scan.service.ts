import { Inject, Injectable, Logger } from '@nestjs/common';
import { sql, type Kysely } from 'kysely';

import { modeDemo } from '../../common/demo';
import { DATABASE, type DB } from '../../infra/kysely';
import { PROVIDER_DEMO, ScanService } from './scan.service';

/**
 * Penyelesai scan MODE DEMO — `docs/PLAN-RAMPUNG.md` §"Mode demo".
 *
 * ── Kenapa bukan provider pengganti ──
 *
 * Jalur Copyleaks sungguhan berakhir di webhook bertanda tangan, dan di
 * demo tidak ada rahasia webhook — jadi `CopyleaksProvider` tetap menolak
 * SEMUA webhook, persis yang diinginkan (KL-12 gagal tertutup). Yang
 * dibutuhkan demo hanya pengganti VENDOR-nya: sesuatu yang membawa scan
 * `queued` ke hasil. Itu job ini, dan ia menyelesaikan lewat
 * `ScanService.complete()` yang SAMA dengan webhook — settle hold, status
 * `done`, dan baris itu jadi sumber dedup untuk dokumen yang sama.
 *
 * ── Hanya scan ber-provider `demo` ──
 *
 * Scan `copyleaks` yang menunggu vendor asli tidak pernah disentuh, bahkan
 * kalau database pernah dipakai keduanya. Dan di luar `DEMO_MODE` job ini
 * tidak melakukan apa pun: pengirim scan ke vendor sungguhan adalah bagian
 * `K-03` yang `blocked` (#90), bukan sesuatu yang demo boleh pura-pura isi.
 *
 * ── Skor ──
 *
 * Deterministik dari hash dokumen, 2–37%: dokumen yang sama selalu mendapat
 * skor yang sama (sama dengan dedup KL-3), dan rentangnya cukup lebar untuk
 * menampilkan ketiga warna ambang di UI. Skor ini **bukan** hasil
 * pemeriksaan apa pun — UI wajib menandainya DEMO.
 */
@Injectable()
export class DemoScanService {
  private readonly log = new Logger(DemoScanService.name);

  constructor(
    @Inject(DATABASE) private readonly db: Kysely<DB>,
    private readonly scans: ScanService,
  ) {}

  async runOnce(): Promise<{ selesai: number }> {
    if (!modeDemo()) return { selesai: 0 };

    // Jeda beberapa detik sebelum diselesaikan: antrean yang selesai di
    // milidetik yang sama dengan unggahan tidak menampilkan apa pun dari
    // layar antrean K-04, dan demo justru ada untuk dicoba.
    const menunggu = await this.db
      .selectFrom('plagiarism_scans')
      .select(['id', 'document_sha256'])
      .where('provider', '=', PROVIDER_DEMO)
      .where('status', '=', 'queued')
      .where('created_at', '<', sql<Date>`now() - interval '3 seconds'`)
      .orderBy('created_at', 'asc')
      .limit(20)
      .execute();

    let selesai = 0;
    for (const s of menunggu) {
      try {
        // `complete()` mengunci barisnya sendiri dan no-op untuk scan yang
        // sudah `done`, jadi dua worker yang memilih baris yang sama tidak
        // menggandakan settle.
        await this.scans.complete(s.id, {
          providerScanId: `demo-${s.id}`,
          similarityScore: skorDemo(s.document_sha256),
          reportKey: null,
          wordCount: null,
        });
        selesai += 1;
      } catch (err) {
        this.log.warn(
          `Scan demo ${s.id} gagal diselesaikan: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    }
    return { selesai };
  }
}

/** 2..37 dari 8 hex pertama hash dokumen. */
export function skorDemo(sha256: string): number {
  const n = Number.parseInt(sha256.slice(0, 8), 16);
  return Number.isFinite(n) ? 2 + (n % 36) : 2;
}
