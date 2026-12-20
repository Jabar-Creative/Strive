/**
 * Isi halaman `/docs` — panduan cara pakai Strive (permintaan fatih, 20 Des 2026).
 *
 * Dipisah dari `page.tsx` supaya teks bisa diubah tanpa menyentuh tata letak.
 * Semua gambar ada di `public/docs/` dan diambil dari site demo Railway pada
 * 20 Des 2026 (1280×800, kecuali yang ditandai HP). Kalau tampilan sebuah
 * layar berubah, ganti berkas gambarnya dengan nama yang sama.
 *
 * Angka koin di sini mengikuti `docs/PRD.md` §6 dan `pricing_config` seed
 * (`db/seeds/seed-dev.mjs`). Kalau harga berubah, yang berlaku adalah yang
 * tampil di aplikasi; halaman ini menyebutkannya.
 *
 * Email dan sandi akun demo hanya boleh muncul saat `MODE_DEMO` — termasuk di
 * butir langkah, bukan cuma di tabel akun. Build produksi tidak boleh
 * mengiklankan akun bersandi bersama.
 */

import { MODE_DEMO } from '@/lib/demo';

export type Gambar = {
  src: string;
  alt: string;
  w: number;
  h: number;
};

export type Langkah = {
  judul: string;
  /** Paragraf penjelasan. Satu string = satu paragraf. */
  teks: readonly string[];
  /** Butir yang perlu dilakukan pengguna, berurutan. */
  lakukan?: readonly string[];
  gambar?: readonly Gambar[];
  /** Alamat halaman, ditampilkan sebagai label kecil. */
  rute?: string;
};

const g = (nama: string, alt: string, h = 800, w = 1280): Gambar => ({
  src: `/docs/${nama}.jpg`,
  alt,
  w,
  h,
});

export const PERAN = [
  {
    nama: 'Student',
    kode: 'student',
    ringkas: 'Pengguna utama. Semua orang yang mendaftar sendiri otomatis jadi Student.',
    bisa: [
      'Belajar lewat lesson kartu, menjaga streak, dan menyelesaikan quest harian',
      'Ikut squad mingguan, melihat papan peringkat, dan menilai tugas sesama (peer review)',
      'Memakai Klinik kemiripan, CV ramah ATS, Prompt Lab, Mastery, dan Store',
      'Mengisi koin (top-up) dan melihat riwayat dompet',
    ],
    tidak: ['Membuka konsol /mentor dan /admin', 'Melihat data pengguna lain selain nama di papan peringkat'],
    halaman: '/hub, /learn, /squad, /career, /clinic, /mastery, /store, /wallet',
  },
  {
    nama: 'Mentor',
    kode: 'mentor',
    ringkas: 'Pembina squad, ditunjuk superadmin. Mentor juga bisa belajar seperti Student.',
    bisa: [
      'Semua yang Student bisa',
      'Membuka Antrean validasi di /mentor dan menyetujui atau menolak penilaian anggota squad binaannya',
      'Memberi catatan untuk reviewer',
    ],
    tidak: [
      'Melihat squad yang bukan binaannya',
      'Mengubah saldo koin siapa pun',
      'Membuka konsol superadmin /admin',
    ],
    halaman: 'Semua halaman Student + /mentor',
  },
  {
    nama: 'Superadmin',
    kode: 'superadmin',
    ringkas: 'Operator platform. Melihat kondisi seluruh platform dari satu konsol baca-saja.',
    bisa: [
      'Membuka Konsol superadmin di /admin: pengguna aktif, pendapatan top-up, koin beredar, squad musim ini, transaksi, dan log audit',
      'Membuka /mentor untuk melihat antrean (hanya membaca, tidak memvalidasi)',
    ],
    tidak: [
      'Memakai fitur Student (belajar, scan, top-up, store). Superadmin sengaja tidak otomatis lolos rute Student',
      'Memvalidasi peer review (itu tugas mentor pembina)',
    ],
    halaman: '/admin, /mentor',
  },
] as const;

/** Akun site demo — dibuat `pnpm seed:demo` (apps/api/src/demo-seed/persona.ts). */
export const SANDI_DEMO = 'demo123';

export const AKUN_DEMO = [
  { email: 'admin@strive.demo', nama: 'Admin Strive', peran: 'Superadmin', catatan: 'Buka /admin setelah masuk' },
  {
    email: 'mentor@strive.demo',
    nama: 'Dimas Prasetyo',
    peran: 'Mentor',
    catatan: 'Membina squad Pejuang Skripsi dan Kopi & Kode',
  },
  {
    email: 'mentor2@strive.demo',
    nama: 'Laras Wulandari',
    peran: 'Mentor',
    catatan: 'Membina squad Fast Track Karir dan Anak Perpus',
  },
  {
    email: 'demo@strive.demo',
    nama: 'Nadia Putri',
    peran: 'Student',
    catatan: 'Akun utama untuk mencoba: squad Pejuang Skripsi, saldo koin besar, riwayat lengkap',
  },
] as const;

export const KELOMPOK_STUDENT = [
  { rentang: 'student1 – student9', squad: 'Pejuang Skripsi (Liga Silver)', mentor: 'mentor@' },
  { rentang: 'student10 – student19', squad: 'Kopi & Kode (Liga Gold)', mentor: 'mentor@' },
  { rentang: 'student20 – student28', squad: 'Fast Track Karir (Liga Silver)', mentor: 'mentor2@' },
  { rentang: 'student29 – student36', squad: 'Anak Perpus (Liga Bronze)', mentor: 'mentor2@' },
  { rentang: 'student37 – student40', squad: 'Belum punya squad (pengguna baru)', mentor: '-' },
] as const;

/** Alur besar dari awal sampai akhir. */
export const ALUR = [
  {
    judul: 'Daftar atau masuk',
    teks: 'Pengguna baru mendaftar di /register dan langsung jadi Student. Streak, dompet, dan quest dibuat otomatis saat itu juga.',
  },
  {
    judul: 'Belajar satu lesson',
    teks: 'Satu lesson berisi beberapa kartu (pilihan ganda, benar/salah). Skor dihitung di server. Hasilnya koin, poin squad, streak hari ini, dan kemajuan quest.',
  },
  {
    judul: 'Bersaing di squad',
    teks: 'Poin dari lesson masuk papan peringkat squad mingguan (8 sampai 12 orang, satu liga). Musim berganti tiap Senin 00.00 WIB.',
  },
  {
    judul: 'Saling menilai',
    teks: 'Jawaban lesson masuk antrean review untuk 2 reviewer dari squad lain. Nama penulis disembunyikan. Reviewer menilai dengan rubrik 4 kriteria.',
  },
  {
    judul: 'Mentor memvalidasi',
    teks: 'Mentor pembina menyetujui atau menolak penilaian itu. Penilaian yang disetujui memberi reviewer 15 koin (maksimal 5 per hari).',
  },
  {
    judul: 'Pakai koin',
    teks: 'Koin dipakai untuk Klinik kemiripan, CV ramah ATS, Prompt Lab, Mastery, dan Store. Kalau kurang, isi lewat top-up.',
  },
  {
    judul: 'Semua tercatat',
    teks: 'Setiap koin yang masuk dan keluar tercatat di Dompet. Superadmin memantau seluruh platform dari /admin.',
  },
] as const;

export const KOIN_MASUK = [
  ['Menyelesaikan 1 lesson', 'hingga 20 koin (skor 0 tetap dapat 5)', 'sekali per lesson per hari'],
  ['Peer review disetujui mentor', '15 koin', 'maksimal 5 review berpoin per hari'],
  ['Bonus streak hari ke-3, 7, 14, 30, 60, 100', '30 sampai 1.000 koin', 'sekali per tonggak'],
  ['Top-up Starter / Reguler / Skripsi', '1.000 / 2.200 / 4.800 koin', 'Rp25.000 / Rp50.000 / Rp100.000'],
] as const;

export const KOIN_KELUAR = [
  ['Klinik: cek kemiripan (maks 15.000 kata)', '2.400 koin', 'dokumen identik yang pernah dicek: 240 koin'],
  ['CV ramah ATS: generate', '400 koin', ''],
  ['Prompt Lab: satu run', '20 koin', ''],
  ['Mastery: feedback wawancara', '300 koin', 'membuka sesi gratis'],
  ['Mastery: review personal statement', '500 koin', ''],
  ['Store: template dan aset', '300 sampai 1.500 koin', 'sekali beli, unduh berkali-kali'],
  ['Kredit pembeku streak', '200 koin', 'menyelamatkan satu hari yang terlewat'],
] as const;

export const TUTORIAL_STUDENT: readonly Langkah[] = [
  {
    judul: 'Buka halaman depan',
    rute: '/',
    teks: [
      'Halaman depan menjelaskan Strive singkat: cara kerja, fitur, dan harga. Dari sini pengguna baru menekan Daftar, pengguna lama menekan Masuk.',
    ],
    gambar: [g('01-landing', 'Halaman depan Strive dengan tombol Daftar gratis dan Masuk')],
  },
  {
    judul: 'Daftar akun baru (opsional)',
    rute: '/register',
    teks: [
      'Isi nama tampilan, email, dan password (minimal 10 karakter untuk akun baru). Setelah menekan Daftar, kamu langsung masuk sebagai Student dan dibawa ke Beranda.',
      'Untuk mencoba tanpa mendaftar, pakai akun demo di atas.',
    ],
    gambar: [g('02-daftar', 'Formulir daftar: nama tampilan, email, password, ulangi password')],
  },
  {
    judul: 'Masuk',
    rute: '/login',
    lakukan: MODE_DEMO
      ? ['Isi email, misalnya demo@strive.demo', 'Isi password demo123', 'Tekan Masuk']
      : ['Isi email dan password akunmu', 'Tekan Masuk'],
    teks: [
      'Setelah masuk, Student dan Mentor dibawa ke Beranda (/hub). Superadmin langsung dibawa ke Konsol superadmin (/admin), karena Beranda hanya untuk Student dan Mentor.',
    ],
    gambar: [g('03-login-terisi', 'Halaman masuk dengan email dan password terisi')],
  },
  {
    judul: 'Kenali Beranda',
    rute: '/hub',
    teks: [
      'Beranda adalah pusat harian: kartu streak (berapa hari berturut-turut kamu belajar, dihitung di zona waktumu sendiri), quest hari ini (3 kartu belajar), peringkatmu di squad, lesson berikutnya, dan pintas ke alat lain. Saldo koin ada di pojok kanan atas.',
      'Di desktop menu ada di sidebar kiri. Di HP menu pindah ke bilah bawah dengan lima tujuan utama; Klinik dan Mastery dibuka dari Karier, Store dari Dompet.',
    ],
    gambar: [
      g('10-beranda', 'Beranda: streak, quest hari ini, squad, lanjutkan belajar, alat lain'),
      g('12-beranda-hp', 'Beranda di HP dengan bilah navigasi bawah', 844, 390),
    ],
  },
  {
    judul: 'Cek notifikasi',
    teks: [
      'Lonceng di kanan atas berisi pengingat streak, hasil review, dan kabar squad. Angka di lonceng adalah jumlah yang belum dibaca.',
    ],
    gambar: [g('11-notifikasi', 'Panel notifikasi terbuka di Beranda')],
  },
  {
    judul: 'Pilih track belajar',
    rute: '/learn',
    lakukan: ['Buka menu Belajar', 'Tekan salah satu track untuk melihat modul dan lesson-nya', 'Tekan sebuah lesson'],
    teks: [
      'Track adalah kumpulan modul bertema (akademik, karier, AI, produktivitas, keuangan, komunikasi). Garis di tiap track menunjukkan berapa lesson yang sudah kamu selesaikan. Satu lesson butuh sekitar 3 sampai 5 menit.',
    ],
    gambar: [
      g('20-belajar', 'Daftar track belajar dengan bilah kemajuan'),
      g('21-detail-track', 'Track terbuka: daftar modul dan lesson beserta durasinya'),
    ],
  },
  {
    judul: 'Kerjakan kartu',
    rute: '/learn/lesson/…',
    teks: [
      'Kartu muncul satu per satu. Ada pilihan ganda (ketuk satu jawaban) dan benar/salah (geser kanan untuk Benar, kiri untuk Salah, atau ketuk tombolnya). Bilah di atas menunjukkan kartu ke berapa.',
      'Kunci jawaban tidak pernah dikirim ke browser; jawabanmu dinilai di server setelah lesson selesai.',
    ],
    gambar: [
      g('22-kartu-pertama', 'Kartu pilihan ganda: Mana contoh active recall?'),
      g('23-kartu-dijawab', 'Kartu benar atau salah dengan tombol Salah dan Benar'),
    ],
  },
  {
    judul: 'Lihat skor dan hadiah',
    teks: [
      'Layar hasil menunjukkan skor 0 sampai 100, koin dan poin yang didapat, lalu penjelasan setiap kartu. Jawaban salah tetap memberi koin minimum, karena mencoba dengan jujur tidak dihukum.',
      'Satu lesson yang selesai juga menyalakan streak hari ini dan menambah quest harian. Hadiah koin hanya sekali per lesson per hari.',
    ],
    gambar: [g('24-skor', 'Hasil lesson: skor 50/100, +14 koin, +8 poin, dan penjelasan per kartu')],
  },
  {
    judul: 'Pantau squad',
    rute: '/squad',
    teks: [
      'Squad adalah kelompok 8 sampai 12 orang dalam satu liga (Bronze, Silver, Gold) yang bersaing poin selama satu minggu. Papan mingguan diperbarui langsung saat anggota menyelesaikan lesson. Pengguna baru masuk squad saat pembentukan squad berikutnya.',
    ],
    gambar: [g('30-squad', 'Halaman Squad: kartu squad, peringkatku, papan mingguan, antrean review')],
  },
  {
    judul: 'Nilai tugas sesama (peer review)',
    rute: '/squad',
    lakukan: [
      'Di kolom Antrean review, tekan salah satu tugas',
      'Baca jawaban penulis (namanya disembunyikan)',
      'Beri nilai 0 sampai 5 untuk Kejelasan, Ketepatan, Kelengkapan, dan Sitasi',
      'Tambahkan catatan (opsional), lalu tekan Kirim penilaian',
    ],
    teks: [
      'Penilaianmu lalu masuk antrean mentor. Kalau mentor menyetujuinya, kamu mendapat 15 koin. Kamu tidak pernah diberi tugasmu sendiri untuk dinilai.',
    ],
    gambar: [g('31-form-review', 'Form peer review dengan rubrik empat kriteria', 1000)],
  },
  {
    judul: 'Cek kemiripan dokumen di Klinik',
    rute: '/clinic',
    lakukan: ['Tekan Pilih dokumen (PDF atau DOCX, maksimal 25 MB)', 'Tekan Kirim scan', 'Tunggu hasilnya muncul di Riwayat scan'],
    teks: [
      'Satu dokumen biaya 2.400 koin. Koin ditahan dulu saat scan berjalan, lalu dipotong kalau berhasil atau dikembalikan utuh kalau gagal. Di site demo skor kemiripannya contoh, bukan hasil pemeriksaan sungguhan.',
    ],
    gambar: [g('40-klinik', 'Klinik kemiripan: unggah dokumen dan riwayat scan dengan skor 35%')],
  },
  {
    judul: 'Buat CV ramah ATS',
    rute: '/career',
    lakukan: [
      'Pilih sumber: unggah CV lama atau pakai profil Strive',
      'Isi target role, misalnya Data Analyst',
      'Tekan Generate CV ATS (400 koin)',
    ],
    teks: [
      'Skor ATS dihitung dengan aturan tetap, jadi dokumen yang sama selalu mendapat skor yang sama. Hasilnya bisa diunduh. Kuota AI 10 run per hari, dibagi dengan Prompt Lab dan Mastery.',
    ],
    gambar: [g('41-cv-ats', 'Tab CV ramah ATS di halaman Karier')],
  },
  {
    judul: 'Latihan menulis prompt di Prompt Lab',
    rute: '/career → Prompt Lab',
    teks: [
      'Pilih template contoh atau tulis sendiri: peran, konteks, tugas, dan format keluaran. Satu run 20 koin. Prompt Lab mengajarkan cara menulis prompt yang jelas, bukan menggantikan tugasmu.',
    ],
    gambar: [g('42-prompt-lab', 'Tab Prompt Lab dengan template contoh dan isian prompt')],
  },
  {
    judul: 'Latihan wawancara dan personal statement di Mastery',
    rute: '/mastery',
    lakukan: [
      'Pilih tab Wawancara atau Personal statement',
      'Pilih program beasiswa, misalnya LPDP',
      'Tekan Mulai sesi, jawab pertanyaan, lalu minta feedback',
    ],
    teks: [
      'Membuka sesi wawancara gratis; feedback AI 300 koin. Review personal statement 500 koin. Hasil lama bisa dibuka lagi dari Riwayat sesi.',
    ],
    gambar: [
      g('43-mastery', 'Halaman Mastery: pilih program dan mulai sesi'),
      g('44-mastery-hasil', 'Hasil sesi Mastery: jawaban dengan kekuatan dan perbaikan', 1100),
    ],
  },
  {
    judul: 'Tukar koin di Store',
    rute: '/store',
    teks: [
      'Store berisi template dan aset siap pakai (pustaka prompt, template Notion, template slide sidang, dan lain-lain), 300 sampai 1.500 koin. Barang yang sudah dibeli berubah jadi tombol Unduh.',
    ],
    gambar: [g('50-store', 'Etalase Store dengan tombol Beli dan Unduh')],
  },
  {
    judul: 'Lihat dompet',
    rute: '/wallet',
    teks: [
      'Dompet menunjukkan saldo dan riwayat setiap koin yang masuk dan keluar, termasuk koin yang sedang ditahan untuk pekerjaan yang masih berjalan. Ketuk satu baris untuk penjelasannya.',
    ],
    gambar: [g('51-dompet', 'Dompet: saldo, pilihan paket isi koin, dan riwayat')],
  },
  {
    judul: 'Isi koin (top-up)',
    rute: '/wallet → /wallet/topup/demo',
    lakukan: [
      'Di Dompet, pilih paket Starter, Reguler, atau Skripsi',
      'Tekan Lanjut bayar',
      'Di halaman bayar, tekan Bayar (demo) untuk berhasil atau Gagalkan untuk mencoba jalur gagal',
    ],
    teks: [
      'Koin baru masuk setelah pembayaran dikonfirmasi server, bukan dari halaman browser. Di site demo halaman bayarnya tiruan dan tidak ada uang sungguhan; di produksi halaman ini diganti Midtrans.',
    ],
    gambar: [g('52-bayar-demo', 'Halaman bayar demo dengan tombol Bayar (demo) dan Gagalkan')],
  },
];

export const TUTORIAL_MENTOR: readonly Langkah[] = [
  {
    judul: 'Masuk sebagai mentor',
    lakukan: [
      MODE_DEMO ? 'Masuk dengan mentor@strive.demo, password demo123' : 'Masuk dengan akun mentormu',
    ],
    teks: [
      'Mentor juga dibawa ke Beranda dulu, karena mentor bisa belajar seperti Student. Beranda mentor kosong karena akun mentor demo belum pernah belajar dan tidak ikut squad.',
    ],
    gambar: [g('70-mentor-setelah-login', 'Beranda akun mentor setelah masuk')],
  },
  {
    judul: 'Buka Antrean validasi',
    rute: '/mentor',
    lakukan: ['Ketik /mentor di alamat browser'],
    teks: [
      'Antrean berisi penilaian dari reviewer untuk tugas anggota squad binaanmu yang menunggu keputusan. Mentor hanya melihat squad yang ia bina.',
    ],
    gambar: [g('71-antrean-validasi', 'Antrean validasi mentor berisi daftar penilaian')],
  },
  {
    judul: 'Setujui atau tolak',
    lakukan: [
      'Tekan satu baris untuk membuka rubrik yang dikirim reviewer',
      'Tulis catatan untuk reviewer (wajib kalau menolak)',
      'Tekan Setuju atau Tolak',
    ],
    teks: [
      'Setuju memberi reviewer 15 koin, tepat sekali. Keputusan pertama yang final; tidak bisa diubah setelah dikirim.',
    ],
    gambar: [g('72-validasi-detail', 'Detail validasi: rubrik reviewer, catatan, tombol Setuju dan Tolak', 1000)],
  },
];

export const TUTORIAL_ADMIN: readonly Langkah[] = [
  {
    judul: 'Masuk sebagai superadmin',
    rute: '/admin',
    lakukan: [
      MODE_DEMO ? 'Masuk dengan admin@strive.demo, password demo123' : 'Masuk dengan akun superadminmu',
      'Kamu langsung dibawa ke Konsol superadmin. Dari halaman konsol lain, tekan Ringkasan di navigasi konsol',
    ],
    teks: [
      'Konsol hanya-baca: pengguna aktif per peran, lesson selesai hari ini dan 14 hari terakhir, pendapatan top-up, total koin beredar, jumlah scan dan job AI, transaksi top-up terbaru, squad musim ini, pengguna terbaru, dan log audit. Tanggal "hari ini" memakai WIB.',
    ],
    gambar: [g('81-konsol-admin', 'Konsol superadmin dengan kartu angka, grafik, dan tabel', 1476)],
  },
];

export const BATAS_AKSES = [
  ['Halaman Student (/hub, /learn, /squad, …)', 'Ya', 'Ya', 'Tidak'],
  ['Antrean validasi (/mentor)', 'Tidak (403)', 'Ya, squad binaannya', 'Lihat saja'],
  ['Konsol superadmin (/admin)', 'Tidak (403)', 'Tidak', 'Ya'],
  ['Mengubah saldo koin orang lain', 'Tidak', 'Tidak', 'Hanya lewat entri koreksi tercatat'],
] as const;

export const GAMBAR_DITOLAK = g('60-student-ditolak', 'Halaman 403 Area konsol saat Student membuka /mentor');
