/**
 * Siapa saja yang tinggal di site demo — `pnpm seed:demo`.
 *
 * Semua akun memakai domain `@strive.demo` supaya bisa dibedakan dari akun
 * QA atau pendaftar sungguhan dengan satu `WHERE email LIKE`. Sandi semuanya
 * {@link SANDI_DEMO}, dan itu hanya bisa dipakai karena `DEMO_MODE=true`
 * menurunkan batas AU-2 (lihat `DEMO_MIN_PASSWORD_LENGTH`).
 */

export const SANDI_DEMO = 'demo123';
export const DOMAIN_DEMO = 'strive.demo';

export type Profil = 'juara' | 'rajin' | 'sedang' | 'jarang' | 'baru';

/** Kunci squad di {@link SQUAD_DEMO}. `null` = belum punya squad (pengguna baru). */
export type KunciSquad = 'pejuang' | 'kopi' | 'karir' | 'perpus' | null;

export interface Persona {
  /** Bagian sebelum `@strive.demo`. */
  lokal: string;
  nama: string;
  role: 'student' | 'mentor' | 'superadmin';
  profil: Profil;
  squad: KunciSquad;
  timezone: string;
  /** Berapa hari lalu akun ini terdaftar. */
  daftarHariLalu: number;
}

export interface SquadDemo {
  kunci: Exclude<KunciSquad, null>;
  nama: string;
  tier: 'bronze' | 'silver' | 'gold';
  mentor: string;
}

/** Empat squad musim berjalan. Mentor dirujuk lewat `lokal` email-nya. */
export const SQUAD_DEMO: SquadDemo[] = [
  { kunci: 'pejuang', nama: 'Pejuang Skripsi', tier: 'silver', mentor: 'mentor' },
  { kunci: 'kopi', nama: 'Kopi & Kode', tier: 'gold', mentor: 'mentor' },
  { kunci: 'karir', nama: 'Fast Track Karir', tier: 'silver', mentor: 'mentor2' },
  { kunci: 'perpus', nama: 'Anak Perpus', tier: 'bronze', mentor: 'mentor2' },
];

const WIB = 'Asia/Jakarta';

const s = (
  lokal: string,
  nama: string,
  profil: Profil,
  squad: KunciSquad,
  daftarHariLalu: number,
  timezone = WIB,
): Persona => ({ lokal, nama, role: 'student', profil, squad, timezone, daftarHariLalu });

/** Akun utama yang dipakai mencoba alur — streak panjang, squad, dompet berisi. */
export const AKUN_UTAMA = 'demo';

export const PERSONA: Persona[] = [
  {
    lokal: 'admin',
    nama: 'Admin Strive',
    role: 'superadmin',
    profil: 'baru',
    squad: null,
    timezone: WIB,
    daftarHariLalu: 60,
  },
  {
    lokal: 'mentor',
    nama: 'Dimas Prasetyo',
    role: 'mentor',
    profil: 'baru',
    squad: null,
    timezone: WIB,
    daftarHariLalu: 58,
  },
  {
    lokal: 'mentor2',
    nama: 'Laras Wulandari',
    role: 'mentor',
    profil: 'baru',
    squad: null,
    timezone: WIB,
    daftarHariLalu: 55,
  },

  // Squad "Pejuang Skripsi" — tempat akun utama.
  s(AKUN_UTAMA, 'Nadia Putri', 'juara', 'pejuang', 45),
  s('student1', 'Raka Aditya', 'juara', 'pejuang', 44),
  s('student2', 'Salsabila Rahma', 'rajin', 'pejuang', 40),
  s('student3', 'Bima Saputra', 'rajin', 'pejuang', 39, 'Asia/Makassar'),
  s('student4', 'Aulia Kirana', 'sedang', 'pejuang', 37),
  s('student5', 'Fajar Nugroho', 'sedang', 'pejuang', 36),
  s('student6', 'Intan Permata', 'sedang', 'pejuang', 33),
  s('student7', 'Yoga Pratama', 'jarang', 'pejuang', 31),
  s('student8', 'Citra Maharani', 'jarang', 'pejuang', 30, 'Asia/Jayapura'),
  s('student9', 'Hendra Wijaya', 'rajin', 'pejuang', 29),

  // Squad "Kopi & Kode".
  s('student10', 'Kevin Santoso', 'juara', 'kopi', 52),
  s('student11', 'Maya Anggraini', 'juara', 'kopi', 50),
  s('student12', 'Rizky Ramadhan', 'rajin', 'kopi', 48),
  s('student13', 'Dewi Lestari', 'rajin', 'kopi', 47),
  s('student14', 'Arif Hidayat', 'rajin', 'kopi', 46, 'Asia/Makassar'),
  s('student15', 'Nabila Zahra', 'sedang', 'kopi', 41),
  s('student16', 'Galih Setiawan', 'sedang', 'kopi', 38),
  s('student17', 'Putri Ayu', 'sedang', 'kopi', 35),
  s('student18', 'Teguh Wibowo', 'jarang', 'kopi', 34),
  s('student19', 'Sekar Arum', 'rajin', 'kopi', 32),

  // Squad "Fast Track Karir".
  s('student20', 'Andini Paramitha', 'juara', 'karir', 43),
  s('student21', 'Farhan Maulana', 'rajin', 'karir', 42),
  s('student22', 'Rani Oktaviani', 'rajin', 'karir', 40),
  s('student23', 'Dimas Arya', 'sedang', 'karir', 38, 'Asia/Makassar'),
  s('student24', 'Tiara Safitri', 'sedang', 'karir', 36),
  s('student25', 'Ilham Akbar', 'sedang', 'karir', 34),
  s('student26', 'Wulan Sari', 'jarang', 'karir', 30),
  s('student27', 'Bayu Kurniawan', 'jarang', 'karir', 28),
  s('student28', 'Melati Sukma', 'rajin', 'karir', 27),

  // Squad "Anak Perpus".
  s('student29', 'Yusuf Habibi', 'rajin', 'perpus', 26),
  s('student30', 'Anisa Fitri', 'sedang', 'perpus', 25),
  s('student31', 'Reza Firmansyah', 'sedang', 'perpus', 24),
  s('student32', 'Lia Puspita', 'sedang', 'perpus', 22, 'Asia/Jayapura'),
  s('student33', 'Agus Salim', 'jarang', 'perpus', 21),
  s('student34', 'Nurul Hidayah', 'jarang', 'perpus', 20),
  s('student35', 'Eko Prasetya', 'jarang', 'perpus', 19),
  s('student36', 'Vina Amelia', 'sedang', 'perpus', 18),

  // Baru mendaftar — belum punya squad, menunggu pembentukan minggu depan.
  s('student37', 'Ahmad Fauzi', 'baru', null, 3),
  s('student38', 'Siti Nurhaliza', 'baru', null, 2),
  s('student39', 'Doni Kusuma', 'baru', null, 1),
  s('student40', 'Kartika Dewi', 'baru', null, 0),
];

export const emailDari = (lokal: string): string => `${lokal}@${DOMAIN_DEMO}`;

/**
 * Seberapa aktif tiap profil dalam 30 hari terakhir. `peluang` = peluang aktif
 * di satu hari, `lesson` = rentang lesson per hari aktif, `skor` = rentang skor.
 */
export const POLA: Record<
  Profil,
  { peluang: number; lesson: [number, number]; skor: [number, number] }
> = {
  juara: { peluang: 0.93, lesson: [2, 3], skor: [80, 100] },
  rajin: { peluang: 0.7, lesson: [1, 3], skor: [70, 100] },
  sedang: { peluang: 0.42, lesson: [1, 2], skor: [60, 95] },
  jarang: { peluang: 0.18, lesson: [1, 1], skor: [50, 90] },
  baru: { peluang: 0.6, lesson: [1, 1], skor: [60, 90] },
};

/** Streak akun utama: aktif setiap hari sampai KEMARIN, jadi lesson hari ini menaikkannya. */
export const STREAK_AKUN_UTAMA = 23;

/** Jendela riwayat aktivitas, dalam hari. */
export const JENDELA_HARI = 30;
