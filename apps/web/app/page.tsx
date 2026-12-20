import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import Link from 'next/link';

import { Ikon, type NamaIkon } from '@/components/ikon';
import { TOMBOL_UTAMA } from '@/components/kepala-halaman';
import { SaklarTema } from '@/components/saklar-tema';

export const metadata: Metadata = {
  title: { absolute: 'Strive Academy: belajar lima menit sehari untuk kuliah dan karier' },
};

/**
 * `/` — halaman depan publik (revamp "Saku", keputusan fatih 16 Des 2026:
 * tamu tidak lagi langsung dilempar ke /login).
 *
 * Aturan isi: JANGAN ada angka pengguna, testimoni, logo kampus, atau klaim
 * yang belum benar di kode. Semua harga di sini sama dengan `pricing_config`
 * dari `db/seeds/seed-dev.mjs` (PRD §6); kalimat di bawah tabel harga
 * mengakui bahwa harga yang berlaku adalah yang tampil di aplikasi.
 * Retensi 90 hari (PRD §16.2) SENGAJA tidak disebut: belum ada
 * implementasinya (isu #123).
 */

const COOKIE_SESI = /(?:^|;\s*)(?:__Secure-)?better-auth\.session_token=/;

export default async function LandingPage() {
  const toko = await cookies();
  const sudahMasuk = toko
    .getAll()
    .some((c) => COOKIE_SESI.test(`${c.name}=${c.value}`) && c.value.length > 0);

  return (
    <div className="bg-background text-ink-900">
      <header className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 lg:h-20 lg:px-8">
        <Link
          href="/"
          className="flex min-h-11 items-center text-2xl font-extrabold tracking-tight focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          Strive
        </Link>
        <nav aria-label="Bagian halaman" className="hidden md:block">
          <ul className="flex items-center gap-6 text-[15px] font-medium text-ink-500">
            <li>
              <a className="hover:text-ink-900" href="#cara-kerja">
                Cara kerja
              </a>
            </li>
            <li>
              <a className="hover:text-ink-900" href="#fitur">
                Fitur
              </a>
            </li>
            <li>
              <a className="hover:text-ink-900" href="#harga">
                Harga
              </a>
            </li>
            <li>
              <Link className="hover:text-ink-900" href="/docs">
                Panduan
              </Link>
            </li>
          </ul>
        </nav>
        <div className="flex items-center gap-2">
          <SaklarTema />
          {sudahMasuk ? (
            <Link href="/hub" className={TOMBOL_UTAMA}>
              Buka Beranda
            </Link>
          ) : (
            <>
              <Link
                href="/login"
                className="hidden min-h-11 items-center rounded-full px-4 font-semibold hover:bg-surface sm:inline-flex"
              >
                Masuk
              </Link>
              <Link href="/register" className={TOMBOL_UTAMA}>
                Daftar
              </Link>
            </>
          )}
        </div>
      </header>

      <main id="konten">
        {/* Hero */}
        <section className="px-4 lg:px-8">
          <div className="mx-auto grid max-w-6xl items-center gap-10 terang overflow-hidden rounded-[32px] bg-lime-300 px-6 text-ink-900 pt-10 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] lg:px-14 lg:pt-14">
            <div className="pb-2 lg:pb-14">
              <h1 className="text-[40px] font-extrabold leading-[1.02] tracking-tight sm:text-[56px] lg:text-[64px]">
                Belajar lima menit sehari. Skripsi dan kariermu ikut maju.
              </h1>
              <p className="mt-5 max-w-xl text-lg text-ink-900/80">
                Kartu belajar singkat soal menulis akademik dan karier, cek kemiripan sebelum bab
                dikumpulkan, dan CV yang terbaca sistem ATS. Koin dari belajar bisa dipakai untuk
                semuanya.
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <Link href={sudahMasuk ? '/hub' : '/register'} className={TOMBOL_UTAMA}>
                  {sudahMasuk ? 'Buka Beranda' : 'Daftar gratis'}
                </Link>
                <a
                  href="#harga"
                  className="inline-flex min-h-12 items-center justify-center rounded-full px-6 font-semibold ring-1 ring-inset ring-ink-900 hover:bg-ink-900/5"
                >
                  Lihat harga
                </a>
              </div>
              <p className="mt-4 text-sm text-ink-900/70">
                Daftar dan belajar tanpa biaya. Koin hanya dipakai untuk alat berbayar.
              </p>
            </div>
            <div className="flex justify-center lg:self-end">
              <ContohBeranda />
            </div>
          </div>
        </section>

        {/* Cara kerja */}
        <section id="cara-kerja" className="mx-auto max-w-6xl scroll-mt-8 px-4 py-20 lg:px-8">
          <h2 className="max-w-2xl text-3xl font-extrabold tracking-tight lg:text-4xl">
            Belajar memberi koin. Koin membuka alat yang kamu butuhkan.
          </h2>
          <ol className="mt-10 grid gap-5 md:grid-cols-3">
            {LANGKAH.map((l, i) => (
              <li key={l.judul} className="rounded-card bg-surface p-6 ring-1 ring-line">
                <span className="grid size-10 place-items-center rounded-full bg-brand font-num font-bold text-on-brand">
                  {i + 1}
                </span>
                <h3 className="mt-5 text-xl font-bold">{l.judul}</h3>
                <p className="mt-2 text-ink-500">{l.teks}</p>
              </li>
            ))}
          </ol>
        </section>

        {/* Fitur */}
        <section id="fitur" className="scroll-mt-8 bg-panel py-20 text-on-panel">
          <div className="mx-auto max-w-6xl px-4 lg:px-8">
            <h2 className="max-w-2xl text-3xl font-extrabold tracking-tight lg:text-4xl">
              Satu saldo untuk urusan kuliah dan karier.
            </h2>
            <ul className="mt-10 grid gap-x-10 gap-y-8 md:grid-cols-2">
              {FITUR.map((f) => (
                <li key={f.judul} className="flex gap-4">
                  <span className="grid size-12 shrink-0 place-items-center rounded-full bg-lime-300 text-on-lime">
                    <Ikon nama={f.ikon} className="size-6" />
                  </span>
                  <div>
                    <h3 className="text-xl font-bold">{f.judul}</h3>
                    <p className="mt-1 text-on-panel/75">{f.teks}</p>
                    <p className="mt-2 font-num text-sm font-semibold text-lime-300">{f.biaya}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Harga */}
        <section id="harga" className="mx-auto max-w-6xl scroll-mt-8 px-4 py-20 lg:px-8">
          <h2 className="text-3xl font-extrabold tracking-tight lg:text-4xl">Harga paket koin</h2>
          <p className="mt-3 max-w-2xl text-lg text-ink-500">
            Satu koin setara Rp 25. Setiap lesson yang selesai memberi 20 koin, jadi alat berbayar
            bisa dibuka dari belajar saja, atau ditambah lewat paket.
          </p>
          <ul className="mt-10 grid gap-5 md:grid-cols-3">
            {PAKET.map((p) => (
              <li
                key={p.nama}
                className={`flex flex-col rounded-card p-6 ${
                  p.sorot ? 'bg-panel text-on-panel' : 'bg-surface ring-1 ring-line'
                }`}
              >
                <h3 className="text-lg font-bold">{p.nama}</h3>
                <p className="mt-4 font-num text-4xl font-extrabold tracking-tight">{p.harga}</p>
                <p className={`mt-1 ${p.sorot ? 'text-on-panel/75' : 'text-ink-500'}`}>
                  <span className="font-num">{p.koin}</span> koin · {p.perKoin}
                </p>
                {p.sorot ? (
                  <p className="mt-4 inline-flex self-start rounded-full bg-lime-300 px-3 py-1 text-sm font-semibold text-on-lime">
                    Paling hemat per koin
                  </p>
                ) : null}
              </li>
            ))}
          </ul>
          <p className="mt-6 text-sm text-ink-500">
            Pembayaran lewat halaman Midtrans (QRIS, e-wallet, transfer bank). Harga yang berlaku
            selalu tampil di aplikasi sebelum kamu membayar.
          </p>
        </section>

        {/* Kepercayaan */}
        <section className="mx-auto max-w-6xl px-4 pb-20 lg:px-8">
          <div className="grid gap-5 rounded-card bg-surface p-6 ring-1 ring-line md:grid-cols-3 lg:p-8">
            {JAMINAN.map((j) => (
              <div key={j.judul} className="flex gap-3">
                <Ikon nama={j.ikon} className="mt-0.5 size-5 shrink-0" />
                <div>
                  <h3 className="text-lg font-bold">{j.judul}</h3>
                  <p className="mt-1 text-sm text-ink-500">{j.teks}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Penutup */}
        <section className="px-4 pb-16 lg:px-8">
          <div className="mx-auto flex max-w-6xl flex-col items-start terang justify-between gap-6 rounded-[32px] bg-lime-300 p-8 text-ink-900 md:flex-row md:items-center lg:p-12">
            <h2 className="max-w-xl text-3xl font-extrabold tracking-tight lg:text-4xl">
              Mulai dari satu kartu hari ini.
            </h2>
            <Link href={sudahMasuk ? '/hub' : '/register'} className={TOMBOL_UTAMA}>
              {sudahMasuk ? 'Buka Beranda' : 'Daftar gratis'}
            </Link>
          </div>
        </section>
      </main>

      <footer className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 pb-10 text-sm text-ink-500 lg:px-8">
        <p>Strive Academy · untuk mahasiswa Indonesia</p>
        <div className="flex gap-4">
          <Link href="/docs" className="inline-flex min-h-11 items-center hover:text-ink-900">
            Panduan
          </Link>
          <Link href="/login" className="inline-flex min-h-11 items-center hover:text-ink-900">
            Masuk
          </Link>
          <Link href="/register" className="inline-flex min-h-11 items-center hover:text-ink-900">
            Daftar
          </Link>
        </div>
      </footer>
    </div>
  );
}

const LANGKAH = [
  {
    judul: 'Selesaikan satu kartu',
    teks: 'Lesson pendek soal parafrase, mengutip, dan CV. Setiap lesson yang selesai memberi 20 koin.',
  },
  {
    judul: 'Jaga streak dan squad',
    teks: 'Streak harian dihitung di zona waktumu. Tiap minggu kamu masuk squad untuk bersaing poin.',
  },
  {
    judul: 'Pakai koin untuk alat',
    teks: 'Cek kemiripan, CV ramah ATS, latihan wawancara, dan template di Store, dari satu saldo.',
  },
] as const;

const FITUR: ReadonlyArray<{ ikon: NamaIkon; judul: string; teks: string; biaya: string }> = [
  {
    ikon: 'klinik',
    judul: 'Klinik kemiripan',
    teks: 'Unggah bab skripsi dan lihat bagian yang mirip sumber lain sebelum dikumpulkan.',
    biaya: '2.400 koin per cek',
  },
  {
    ikon: 'dokumen',
    judul: 'CV ramah ATS',
    teks: 'Susun CV dan lihat skor keterbacaannya oleh sistem rekrutmen. Skor dihitung dengan aturan tetap, bukan tebakan AI.',
    biaya: '400 koin per CV',
  },
  {
    ikon: 'mastery',
    judul: 'Mastery',
    teks: 'Latihan wawancara kerja dan umpan balik untuk personal statement.',
    biaya: '300 koin wawancara · 500 koin statement',
  },
  {
    ikon: 'store',
    judul: 'Store',
    teks: 'Tukar koin dengan template Notion, sheet keuangan, pustaka prompt, dan aset slide sidang.',
    biaya: 'Mulai 300 koin',
  },
];

const PAKET = [
  { nama: 'Starter', harga: 'Rp 25.000', koin: '1.000', perKoin: 'Rp 25 per koin', sorot: false },
  { nama: 'Reguler', harga: 'Rp 50.000', koin: '2.200', perKoin: 'Rp 22,7 per koin', sorot: false },
  { nama: 'Skripsi', harga: 'Rp 100.000', koin: '4.800', perKoin: 'Rp 20,8 per koin', sorot: true },
] as const;

const JAMINAN: ReadonlyArray<{ ikon: NamaIkon; judul: string; teks: string }> = [
  {
    ikon: 'gembok',
    judul: 'Dokumen di penyimpanan privat',
    teks: 'Berkas yang kamu unggah hanya dibuka lewat tautan sementara yang berlaku 15 menit.',
  },
  {
    ikon: 'koin',
    judul: 'Koin tidak hilang saat gagal',
    teks: 'Koin ditahan dulu saat cek berjalan dan baru dipotong kalau hasilnya keluar.',
  },
  {
    ikon: 'centang',
    judul: 'Nilai dihitung di server',
    teks: 'Skor lesson dan skor ATS tidak bisa diubah dari aplikasi, jadi hasilnya sama untuk semua orang.',
  },
];

/**
 * Tampilan Beranda sebagai gambar statis di hero. Angka di dalamnya contoh,
 * dan itu ditulis di bawahnya — bukan data siapa pun.
 */
function ContohBeranda() {
  return (
    <figure className="flex w-full max-w-[340px] flex-col">
      <figcaption className="order-first mb-2 text-center text-xs font-medium text-ink-900/70">
        Contoh tampilan. Angkanya ilustrasi.
      </figcaption>
      <div
        aria-hidden="true"
        className="rounded-t-[40px] bg-panel px-2.5 pt-2.5 shadow-[0_30px_60px_-30px_rgba(0,0,0,0.45)]"
      >
        <div className="flex flex-col gap-3 rounded-t-[32px] bg-paper px-4 pb-6 pt-8">
          <div className="flex items-center justify-between">
            <p className="text-2xl font-extrabold tracking-tight">Beranda</p>
            <span className="inline-flex items-center gap-1 rounded-full bg-coin-500/20 px-2.5 py-1 text-sm font-semibold">
              <Ikon nama="koin" className="size-4 text-coin-700" />
              <span className="font-num">1.240</span>
            </span>
          </div>
          <div className="rounded-3xl bg-panel p-4 text-on-panel">
            <div className="flex items-center gap-3">
              <span className="grid size-11 place-items-center rounded-full bg-flame-500 text-on-lime">
                <Ikon nama="api" isi className="size-6" />
              </span>
              <div>
                <p className="text-3xl font-extrabold leading-none">
                  6 <span className="text-lg font-bold">hari</span>
                </p>
                <p className="text-sm font-medium text-lime-300">Streak 6 hari menyala</p>
              </div>
            </div>
          </div>
          <div className="rounded-3xl bg-surface p-4 ring-1 ring-line">
            <div className="flex justify-between text-sm font-bold">
              <span>Quest hari ini</span>
              <span className="text-ink-500">1 dari 3</span>
            </div>
            <div className="mt-2 h-2 rounded-full bg-paper">
              <div className="h-full w-1/3 rounded-full bg-brand" />
            </div>
          </div>
          <div className="rounded-3xl bg-surface p-4 ring-1 ring-line">
            <p className="text-sm font-bold">Lanjutkan belajar</p>
            <div className="mt-2 flex items-center justify-between gap-2 rounded-2xl bg-paper p-3">
              <div>
                <p className="text-sm font-semibold">Mengutip tanpa plagiat</p>
                <p className="text-xs text-ink-500">Dasar Menulis Akademik</p>
              </div>
              <span className="grid size-8 place-items-center rounded-full bg-brand text-on-brand">
                <Ikon nama="panah" className="size-4" />
              </span>
            </div>
          </div>
        </div>
      </div>
    </figure>
  );
}
