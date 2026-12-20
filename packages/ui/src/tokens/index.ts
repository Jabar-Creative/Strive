// Token design system Strive — item F-06 (Dev B).
//
// Aturan yang paling sering dilanggar di produk gamified, dari docs/PRD.md §14.1:
// setiap warna aksen dipatok ke SATU makna dan tidak boleh dipinjam.
//   flame-500  streak DAN HANYA STREAK — tidak untuk CTA
//   coin-500   koin, hadiah, liga Gold
//   indigo-600 aksi utama, tautan, fokus
// Mode gelap BUKAN inversi: setiap token punya nilai gelap yang ditulis terpisah.
//
// Sumber kebenaran non-visual (dipakai lintas paket, mis. perhitungan kontras
// di rute /_specimen — foldernya apps/web/app/%5Fspecimen, lihat komentar
// penamaan folder di page.tsx-nya). Nilai HEX yang sama JUGA ditulis sebagai
// custom property CSS di apps/web/app/globals.css supaya Tailwind bisa
// memakainya lewat `bg-indigo-600`, `text-ink-900`, dst — lihat komentar di
// globals.css.
//
// Duplikasi ini disengaja (tidak ada pipeline Style Dictionary di repo ini),
// bukan kelalaian. Kalau salah satu nilai di bawah diubah, ubah juga
// pasangannya di globals.css pada baris yang sama urutannya — keduanya
// SELALU harus identik. /_specimen memeriksa kecocokan ini secara runtime
// (baca `getComputedStyle` lalu bandingkan ke objek ini) supaya penyimpangan
// ketahuan di halaman itu sendiri, bukan lewat review manual.

/** Satu token warna: nilai terang dan gelap ditulis TERPISAH — bukan hasil hitung. */
export interface ColorToken {
  /** Nilai hex mode terang. */
  light: string;
  /** Nilai hex mode gelap. Ditulis manual, BUKAN inversi/filter/color-mix. */
  dark: string;
  /** Makna token menurut docs/PRD.md §14.1 — jangan dipakai untuk makna lain. */
  meaning: string;
}

export const colorTokens = {
  brand: {
    light: '#111311',
    dark: '#D7FF3A',
    meaning: 'Aksi utama, tautan, fokus. Warna merek (revamp Saku).',
  },
  'lime-300': {
    light: '#D7FF3A',
    dark: '#D7FF3A',
    meaning: 'Sorotan: tab aktif, teks di atas tombol hitam, hari streak.',
  },
  'flame-500': {
    light: '#FF6A2B',
    dark: '#FF7A45',
    meaning: 'Streak dan HANYA streak. Tidak untuk CTA.',
  },
  'flame-600': { light: '#B3401A', dark: '#FF9A6E', meaning: 'Teks bernada streak/peringatan.' },
  'coin-500': { light: '#F2B705', dark: '#FFC94F', meaning: 'Strive Coins: isian ikon dan latar.' },
  'coin-700': { light: '#7A5C00', dark: '#FFD77A', meaning: 'Strive Coins sebagai teks.' },
  'mint-500': { light: '#15703D', dark: '#4FD18B', meaning: 'Benar, selesai, tervalidasi.' },
  'rose-500': { light: '#C62A2A', dark: '#FF7B7B', meaning: 'Salah, gagal, destruktif.' },
  'ink-900': { light: '#111311', dark: '#F1F2EC', meaning: 'Teks utama.' },
  'ink-500': {
    light: '#53584F',
    dark: '#A9AEA2',
    meaning: 'Teks sekunder, label (6,6:1 di atas paper).',
  },
  paper: { light: '#F3F4EF', dark: '#111311', meaning: 'Latar aplikasi.' },
  surface: { light: '#FFFFFF', dark: '#1B1D1A', meaning: 'Latar kartu.' },
  line: { light: '#E2E4DC', dark: '#2C2F2A', meaning: 'Garis pemisah.' },
  'line-strong': { light: '#8A8F84', dark: '#6B7066', meaning: 'Garis kontrol (input), >= 3:1.' },
  'on-brand': {
    light: '#D7FF3A',
    dark: '#111311',
    meaning: 'Teks/ikon di atas tombol brand (brand berbalik jadi lime di mode gelap).',
  },
  'on-lime': {
    light: '#111311',
    dark: '#111311',
    meaning: 'Teks/ikon di atas lime-300. Selalu gelap: lime terang di kedua mode.',
  },
  panel: {
    light: '#111311',
    dark: '#262922',
    meaning: 'Panel sorotan gelap (kartu streak, saldo). Tetap gelap di kedua mode.',
  },
  'on-panel': { light: '#F3F4EF', dark: '#F1F2EC', meaning: 'Teks utama di atas panel.' },
} as const satisfies Record<string, ColorToken>;

export type ColorTokenName = keyof typeof colorTokens;

/** Satu peran tipografi — docs/PRD.md §14.2. */
export interface TypographyRole {
  /** Kunci keluarga font di theme.extend.fontFamily (tailwind.config.ts). */
  fontFamily: 'display' | 'body' | 'num';
  sizePx: number;
  weight: number;
  letterSpacingEm?: number;
  uppercase?: boolean;
  /** Angka/data pakai tabular-nums supaya kolom angka rata (mis. saldo koin). */
  tabularNums?: boolean;
}

export const typographyTokens = {
  display: { fontFamily: 'display', sizePx: 44, weight: 800 },
  title: { fontFamily: 'display', sizePx: 24, weight: 700 },
  body: { fontFamily: 'body', sizePx: 15, weight: 400 },
  caption: { fontFamily: 'body', sizePx: 13, weight: 500 },
  label: { fontFamily: 'body', sizePx: 13, weight: 600 },
  data: { fontFamily: 'num', sizePx: 14, weight: 500, tabularNums: true },
} as const satisfies Record<string, TypographyRole>;

export type TypographyRoleName = keyof typeof typographyTokens;

/** Basis spacing 4px — skala tetap, sama untuk kedua profil (docs/PRD.md §14.3). */
export const spacingScale = [4, 8, 12, 16, 24, 32, 48] as const;

/**
 * Satu profil kepadatan. `tCelMs: null` untuk Console berarti "tidak ada
 * animasi perayaan" (PRD §14.3) — dibedakan dari `0` yang berarti "durasi nol
 * karena prefers-reduced-motion". Konsumen yang mengecek `=== null` tahu ini
 * memang tidak pernah dipakai, bukan sekadar dipercepat.
 */
export interface DensityProfile {
  radiusCardPx: number;
  radiusCtlPx: number;
  tBaseMs: number;
  tBaseEasing: string;
  tCelMs: number | null;
}

export const densityProfiles = {
  student: {
    radiusCardPx: 24,
    radiusCtlPx: 999,
    tBaseMs: 240,
    tBaseEasing: 'cubic-bezier(0.22, 1, 0.36, 1)',
    tCelMs: 480,
  },
  console: {
    radiusCardPx: 8,
    radiusCtlPx: 6,
    tBaseMs: 160,
    tBaseEasing: 'ease-out',
    tCelMs: null,
  },
} as const satisfies Record<string, DensityProfile>;

export type DensityProfileName = keyof typeof densityProfiles;
