/**
 * Logika murni halaman Akun (/akun) — 20 Des 2026.
 *
 * Halaman ini tidak menambah satu pun endpoint: profil memakai `GET/PATCH /me`
 * (A-05), password dan sesi memakai endpoint Better-Auth yang sudah ada
 * (`/auth/change-password`, `/auth/revoke-other-sessions`, `/auth/sign-out`).
 * Yang hidup di sini hanya validasi form dan pemetaan `code` → pesan, supaya
 * bisa diuji tanpa browser.
 */

export type Peran = 'student' | 'mentor' | 'superadmin';

/** Bentuk `MyProfile` yang dipakai halaman Akun — subset dari profile.service.ts. */
export interface ProfilSaya {
  id: string;
  email: string;
  display_name: string;
  role: Peran;
  timezone: string;
  email_verified: boolean;
  created_at: string;
}

export const LABEL_PERAN: Record<Peran, string> = {
  student: 'Pelajar',
  mentor: 'Mentor',
  superadmin: 'Superadmin',
};

/** Sejalan dengan `DISPLAY_NAME_MAX` di apps/api/src/modules/users/profile.service.ts. */
export const NAMA_MAKS = 80;

/**
 * Zona waktu yang ditawarkan. Tiga zona Indonesia cukup untuk pengguna
 * sasaran (PRD: mahasiswa Indonesia); zona yang sudah tersimpan selain itu
 * tetap ditampilkan sebagai pilihan supaya form tidak diam-diam mengubahnya.
 * Server yang memvalidasi (AU-7) — daftar ini hanya untuk kenyamanan.
 */
export const ZONA_INDONESIA: readonly { nilai: string; label: string }[] = [
  { nilai: 'Asia/Jakarta', label: 'WIB — Jakarta' },
  { nilai: 'Asia/Makassar', label: 'WITA — Makassar' },
  { nilai: 'Asia/Jayapura', label: 'WIT — Jayapura' },
];

export function pilihanZona(sekarang: string): { nilai: string; label: string }[] {
  const ada = ZONA_INDONESIA.some((z) => z.nilai === sekarang);
  return ada || !sekarang
    ? [...ZONA_INDONESIA]
    : [...ZONA_INDONESIA, { nilai: sekarang, label: sekarang }];
}

/** Hanya field yang BERUBAH yang dikirim; `null` berarti tidak ada yang perlu disimpan. */
export function patchProfil(
  awal: Pick<ProfilSaya, 'display_name' | 'timezone'>,
  form: { display_name: string; timezone: string },
): { display_name?: string; timezone?: string } | null {
  const patch: { display_name?: string; timezone?: string } = {};
  const nama = form.display_name.trim();
  if (nama !== awal.display_name) patch.display_name = nama;
  if (form.timezone !== awal.timezone) patch.timezone = form.timezone;
  return Object.keys(patch).length > 0 ? patch : null;
}

export function validasiNama(nama: string): string | null {
  const bersih = nama.trim();
  if (bersih.length === 0) return 'Nama tidak boleh kosong';
  if (bersih.length > NAMA_MAKS) return `Nama maksimal ${NAMA_MAKS} karakter`;
  return null;
}

export interface GantiPasswordInput {
  lama: string;
  baru: string;
  ulang: string;
}

export type GantiPasswordErrors = Partial<Record<keyof GantiPasswordInput, string>>;

/**
 * Validasi cepat di klien. Panjang minimal SENGAJA tidak diperiksa di sini:
 * batasnya 10 di produksi dan 6 di mode demo (`DEMO_MIN_PASSWORD_LENGTH`),
 * dan menyalin salah satunya ke web membuat form menolak password yang
 * diterima server, atau sebaliknya. Server yang memutuskan; pesannya
 * dipetakan `pesanGagalPassword`.
 */
export function validasiGantiPassword(input: GantiPasswordInput): GantiPasswordErrors {
  const e: GantiPasswordErrors = {};
  if (!input.lama) e.lama = 'Isi password sekarang';
  if (!input.baru) e.baru = 'Isi password baru';
  else if (input.baru === input.lama) e.baru = 'Password baru harus berbeda dari yang sekarang';
  if (input.baru && input.ulang !== input.baru) e.ulang = 'Konfirmasi password tidak sama';
  return e;
}

/** Cabang pada `code` Better-Auth, tidak pernah pada pesannya (CLAUDE.md §Error). */
export function pesanGagalPassword(code: string | null | undefined, status?: number): string {
  // 429 dari pembatas repo sendiri (R-03) berbentuk §10.1, bukan bentuk
  // Better-Auth, jadi klien auth tidak selalu bisa membaca `code`-nya.
  if (status === 429) return 'Terlalu banyak percobaan. Tunggu sebentar lalu coba lagi.';
  switch (code) {
    case 'INVALID_PASSWORD':
      return 'Password sekarang salah.';
    case 'PASSWORD_TOO_SHORT':
      return 'Password baru terlalu pendek.';
    case 'PASSWORD_TOO_LONG':
      return 'Password baru terlalu panjang.';
    case 'CREDENTIAL_ACCOUNT_NOT_FOUND':
      return 'Akun ini tidak memakai password, jadi tidak ada yang bisa diganti.';
    case 'RATE_LIMITED':
    case 'TOO_MANY_REQUESTS':
      return 'Terlalu banyak percobaan. Tunggu sebentar lalu coba lagi.';
    default:
      return 'Password belum bisa diganti. Coba lagi sebentar lagi.';
  }
}

/** Pesan untuk galat `PATCH /me` (bentuk §10.1). */
export function pesanGagalProfil(code: string | null | undefined): string {
  if (code === 'VALIDATION_ERROR') return 'Isian belum valid. Periksa nama dan zona waktu.';
  if (code === 'UNAUTHENTICATED') return 'Sesi berakhir. Masuk lagi untuk menyimpan.';
  return 'Profil belum tersimpan. Coba lagi sebentar lagi.';
}

/**
 * Kerangka mana yang membungkus /akun, dari jawaban GET /me di server.
 *
 * Halaman ini untuk SEMUA peran, jadi ia tidak boleh tinggal di route group
 * (student) atau (console) — keduanya kerangka satu peran. Layout-nya
 * bertanya ke API sekali, lalu memilih:
 *  - 401/403 → login (sesi tidak ada atau basi);
 *  - mentor/superadmin → kerangka konsol;
 *  - selain itu, TERMASUK API tidak menjawab → kerangka pelajar. Ini
 *    pilihan tampilan, bukan otorisasi: isi halaman hanya data pemanggil
 *    sendiri dari `/me`, yang dijaga SessionGuard di API.
 */
export function kerangkaAkun(
  statusMe: number,
  peran: string | null | undefined,
): 'login' | 'konsol' | 'pelajar' {
  if (statusMe === 401 || statusMe === 403) return 'login';
  if (statusMe === 200 && (peran === 'mentor' || peran === 'superadmin')) return 'konsol';
  return 'pelajar';
}
