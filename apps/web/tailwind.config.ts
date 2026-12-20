import type { Config } from 'tailwindcss';
import animate from 'tailwindcss-animate';

/**
 * Token warna Strive (indigo-600, flame-500, coin-500, mint-500, rose-500,
 * ink-900/500, paper, surface, line), tipografi, dan dua profil kepadatan
 * Student/Console — item F-06, docs/PRD.md §14. MILIK Dev B: kalau perlu
 * token baru atau perubahan nilai, minta ke pemilik F-06, jangan menambah
 * sendiri di sini.
 *
 * Warna, radius (`--r-card`/`--r-ctl`), dan durasi (`--t-base`/`--t-cel`)
 * semuanya mengarah ke custom property CSS yang didefinisikan di
 * app/globals.css (nilai terang di `:root`, nilai gelap di `.dark`, nilai
 * per-profil-kepadatan di `[data-density]`) — BUKAN nilai literal di sini.
 * Ini pola yang sama dengan slot shadcn di atas (`hsl(var(--background))`
 * dst), supaya kelas Tailwind (`bg-indigo-600`, `rounded-card`, dst)
 * otomatis mengikuti mode dan profil tanpa perlu varian `dark:` manual.
 *
 * Slot semantik shadcn (primary/secondary/muted/accent/destructive/dst di
 * atas) SUDAH dipetakan ke token Strive — keputusan desain komponen item
 * F-07, lihat komentar lengkap di app/globals.css tepat di atas blok
 * `:root` shadcn. Nilai custom property-nya sekarang HEX (`var(--color-*)`),
 * bukan lagi triplet HSL shadcn default (`222.2 84% 4.9%`) — makanya setiap
 * slot di bawah dibungkus `var(--x)` polos, BUKAN `hsl(var(--x))` seperti
 * template shadcn standar (hsl() akan invalid kalau argumennya sudah berupa
 * string hex).
 */
/**
 * Warna token dibungkus `color-mix()` dengan placeholder `<alpha-value>`.
 *
 * Kenapa: nilai custom property di repo ini HEX (`#4f3de8`), dan Tailwind 3
 * tidak bisa menyuntikkan opasitas ke `var(--x)` polos. Akibatnya setiap
 * modifier opasitas (`hover:bg-primary/90`, `bg-flame-500/15`,
 * `border-destructive/40`, ...) DIAM-DIAM tidak menghasilkan CSS sama sekali
 * — ±60 pemakaian di 18 berkas, termasuk tint StreakChip/CoinPill/Pill dan
 * seluruh hover tombol. Ditemukan audit desain 15 Des dengan memeriksa
 * stylesheet situs demo: kelasnya tidak ada.
 *
 * Tanpa modifier, Tailwind mengganti `<alpha-value>` dengan `1` atau
 * `var(--tw-*-opacity)` (bernilai 1), jadi warnanya identik dengan sebelumnya.
 */
const tok = (name: string) =>
  `color-mix(in srgb, var(${name}) calc(<alpha-value> * 100%), transparent)`;

const config: Config = {
  darkMode: ['class'],
  content: [
    './app/**/*.{ts,tsx}',
    './components/**/*.{ts,tsx}',
    './lib/**/*.{ts,tsx}',
    '../../packages/ui/src/**/*.{ts,tsx}',
  ],
  theme: {
    container: {
      center: true,
      padding: '2rem',
      screens: { '2xl': '1400px' },
    },
    extend: {
      colors: {
        border: tok('--border'),
        input: tok('--input'),
        ring: tok('--ring'),
        background: tok('--background'),
        foreground: tok('--foreground'),
        primary: {
          DEFAULT: tok('--primary'),
          foreground: tok('--primary-foreground'),
        },
        secondary: {
          DEFAULT: tok('--secondary'),
          foreground: tok('--secondary-foreground'),
        },
        destructive: {
          DEFAULT: tok('--destructive'),
          foreground: tok('--destructive-foreground'),
        },
        // `success` BUKAN slot bawaan shadcn — tambahan F-07 (docs/PRD.md
        // §14.1, mint-500 = "Benar, selesai, tervalidasi"). Lihat komentar
        // panjang di app/globals.css soal kenapa perlu `--ink-on-accent`
        // sebagai foreground-nya, bukan `paper`.
        success: {
          DEFAULT: tok('--success'),
          foreground: tok('--success-foreground'),
        },
        muted: {
          DEFAULT: tok('--muted'),
          foreground: tok('--muted-foreground'),
        },
        accent: {
          DEFAULT: tok('--accent'),
          foreground: tok('--accent-foreground'),
        },
        popover: {
          DEFAULT: tok('--popover'),
          foreground: tok('--popover-foreground'),
        },
        card: {
          DEFAULT: tok('--card'),
          foreground: tok('--card-foreground'),
        },

        // ── Token Strive — docs/PRD.md §14.1 ──────────────────────────────
        // Revamp "Saku" 16 Des: `indigo-600` diganti nama jadi `brand`
        // (nilainya hitam sekarang, jadi nama warna lama akan berbohong).
        brand: tok('--color-brand'),
        lime: { 300: tok('--color-lime-300') },
        flame: { 500: tok('--color-flame-500'), 600: tok('--color-flame-600') },
        coin: { 500: tok('--color-coin-500'), 700: tok('--color-coin-700') },
        mint: { 500: tok('--color-mint-500') },
        rose: { 500: tok('--color-rose-500') },
        ink: { 900: tok('--color-ink-900'), 500: tok('--color-ink-500') },
        paper: tok('--color-paper'),
        surface: tok('--color-surface'),
        line: { DEFAULT: tok('--color-line'), strong: tok('--color-line-strong') },
        // Pasangan teks/panel yang aman di kedua mode — audit mode gelap
        // 20 Des 2026, alasan lengkap di blok `.dark` app/globals.css.
        'on-brand': tok('--color-on-brand'),
        'on-lime': tok('--color-on-lime'),
        panel: tok('--color-panel'),
        'on-panel': tok('--color-on-panel'),
      },
      borderRadius: {
        lg: 'var(--radius)',
        md: 'calc(var(--radius) - 2px)',
        sm: 'calc(var(--radius) - 4px)',
        // Radius Strive per profil kepadatan — docs/PRD.md §14.3.
        card: 'var(--r-card)',
        ctl: 'var(--r-ctl)',
      },
      // Tiga peran font Strive — docs/PRD.md §14.2. Variabel diisi next/font
      // di app/layout.tsx. Fallback stack dipilih agar tetap terbaca kalau
      // Google Fonts gagal dimuat.
      fontFamily: {
        display: ['var(--font-body)', 'Segoe UI', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        body: ['var(--font-body)', 'Segoe UI', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        // Revamp "Saku": tidak ada lagi font mono sebagai "kostum teknis".
        // Angka (saldo, skor, poin) memakai font body dengan tabular-nums —
        // lihat `.font-num` di app/globals.css.
        num: ['var(--font-body)', 'Segoe UI', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
      // Enam peran tipografi Strive — docs/PRD.md §14.2. Ukuran, bobot, dan
      // letter-spacing SALIN PERSIS dari tabel PRD; line-height tidak
      // ditentukan PRD, jadi diisi nilai wajar (keputusan Dev B, dicatat di
      // laporan sesi F-06).
      fontSize: {
        // Revamp "Saku" 16 Des: label tidak lagi huruf kapital mono 11px.
        display: ['44px', { lineHeight: '1.05', letterSpacing: '-0.02em', fontWeight: '800' }],
        title: ['24px', { lineHeight: '1.2', letterSpacing: '-0.01em', fontWeight: '700' }],
        body: ['15px', { lineHeight: '1.6', fontWeight: '400' }],
        caption: ['13px', { lineHeight: '1.5', fontWeight: '500' }],
        label: ['13px', { lineHeight: '1.4', fontWeight: '600' }],
        data: ['14px', { lineHeight: '1.4', fontWeight: '500' }],
      },
      // Gerak Strive — docs/PRD.md §14.3. `--t-base`/`--t-cel` di globals.css
      // adalah shorthand gabungan; di sini dipetakan sebagai pecahan
      // (duration terpisah dari easing) karena begitu cara Tailwind
      // mengekspos transitionDuration/transitionTimingFunction.
      transitionDuration: {
        base: 'var(--t-base-duration)',
        cel: 'var(--t-cel-duration)',
      },
      transitionTimingFunction: {
        base: 'var(--t-base-ease)',
      },
    },
  },
  plugins: [animate],
};

export default config;
