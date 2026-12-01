/**
 * Mode demo di sisi web — `docs/PLAN-RAMPUNG.md` §"Mode demo".
 *
 * Nilainya di-inline saat BUILD (`NEXT_PUBLIC_*`), jadi image web demo dan
 * image web produksi adalah dua build yang berbeda. Itu disengaja: spanduk
 * "Mode demo" tidak boleh bisa dimatikan dengan mengubah satu variabel
 * runtime sementara API-nya tetap demo — atau sebaliknya.
 *
 * Hanya `true` yang menyalakan, sama dengan `modeDemo()` di API.
 */
export const MODE_DEMO = process.env.NEXT_PUBLIC_DEMO_MODE === 'true';

/** Path halaman bayar demo — satu-satunya tujuan redirect non-Midtrans yang sah. */
export const PATH_BAYAR_DEMO = '/wallet/topup/demo';
