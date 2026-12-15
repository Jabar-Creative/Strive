import { modeDemo } from './demo';
import { envTeks } from './env';

/**
 * Peran proses ini — dipilih lewat `MODE`.
 *
 *   api     REST + WebSocket gateway (docs/PRD.md §8.1)
 *   worker  pool BullMQ dan penjadwal job berkala, tanpa HTTP
 *   all     KEDUANYA dalam satu proses — HANYA untuk site demo
 *
 * ── Kenapa `all` ada, dan kenapa ia dikurung di mode demo ──
 *
 * PRD §8.1 memisahkan worker dari API supaya pekerjaan menit-an tidak menahan
 * koneksi HTTP dan skalanya independen dari trafik. Itu tetap benar untuk
 * produksi, dan `all` TIDAK mengubahnya.
 *
 * Site demo di Railway (docs/runbooks/deploy-railway.md) hidup dari kredit
 * trial $5 selama 30 hari dengan batas 5 service per project. Proses kedua
 * berarti satu runtime Node lagi (±120–150 MB RAM terus-menerus, dibayar per
 * menit) dan satu slot service yang dibutuhkan web. Menggabungkannya adalah
 * satu-satunya cara stack ini muat di anggaran itu — keputusan Dev A, 15 Des 2026.
 *
 * Dikurung di `DEMO_MODE=true` supaya ia tidak bisa menjadi konfigurasi
 * produksi karena disalin dari template demo: produksi yang menjalankan
 * worker di dalam proses API kehilangan pemisahan §8.2 tanpa satu galat pun.
 */
export type ModeProses = 'api' | 'worker' | 'all';

export function modeProses(): ModeProses {
  const raw = envTeks('MODE') ?? 'api';
  if (raw !== 'api' && raw !== 'worker' && raw !== 'all') {
    throw new Error(`MODE tidak dikenal: "${raw}". Yang sah: api | worker | all.`);
  }
  if (raw === 'all' && !modeDemo()) {
    throw new Error(
      'MODE=all hanya boleh bersama DEMO_MODE=true. Produksi menjalankan api dan worker ' +
        'sebagai dua proses (docs/PRD.md §8.1).',
    );
  }
  return raw;
}

/** Apakah proses ini melayani HTTP. */
export function melayaniHttp(mode: ModeProses): boolean {
  return mode !== 'worker';
}
