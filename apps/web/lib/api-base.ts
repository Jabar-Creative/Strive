/**
 * URL dasar Core API untuk kode yang berjalan di BROWSER — isu #250.
 *
 * Dulu tiga belas tempat menulis `process.env.NEXT_PUBLIC_API_URL ||
 * 'http://localhost:3001'` masing-masing. Itu jebakan "default menunjuk
 * dev" yang sama dengan `APP_URL` di sisi API: build produksi yang lupa
 * menyetel variabelnya tidak gagal, melainkan diam-diam mengirim setiap
 * request pengguna ke `localhost` MEREKA sendiri.
 *
 * Aturannya sekarang satu, di satu tempat:
 *
 * - disetel (tidak kosong) → itu yang dipakai, tanpa garis miring di ujung;
 * - kosong di build PRODUKSI → `''`, artinya ORIGIN YANG SAMA. Itu bentuk
 *   deploy demo (`docs/PLAN-RAMPUNG.md`): Caddy menyajikan web dan
 *   `/api/*` dari satu host, jadi cookie sesi first-party dan CORS tidak
 *   ikut campur (sekaligus menutup #176);
 * - kosong di dev → `http://localhost:3001`, supaya `pnpm dev` tetap jalan
 *   tanpa `.env` web.
 *
 * `process.env.NEXT_PUBLIC_API_URL` ditulis HARFIAH: Next.js meng-inline-kan
 * variabel `NEXT_PUBLIC_*` hanya untuk akses langsung seperti ini.
 */
export function apiBase(): string {
  const v = process.env.NEXT_PUBLIC_API_URL?.trim();
  if (v) return v.replace(/\/+$/, '');
  return process.env.NODE_ENV === 'production' ? '' : 'http://localhost:3001';
}
