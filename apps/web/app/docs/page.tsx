import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';

import { TOMBOL_UTAMA } from '@/components/kepala-halaman';
import { MODE_DEMO } from '@/lib/demo';

import {
  AKUN_DEMO,
  ALUR,
  BATAS_AKSES,
  GAMBAR_DITOLAK,
  type Gambar,
  KELOMPOK_STUDENT,
  KOIN_KELUAR,
  KOIN_MASUK,
  type Langkah,
  PERAN,
  SANDI_DEMO,
  TUTORIAL_ADMIN,
  TUTORIAL_MENTOR,
  TUTORIAL_STUDENT,
} from './isi';

export const metadata: Metadata = {
  title: { absolute: 'Panduan Strive: peran, akun demo, dan cara pakai' },
  description: 'Cara memakai Strive Academy dari daftar sampai memakai koin, untuk Student, Mentor, dan Superadmin.',
};

/**
 * `/docs` — panduan cara pakai, publik (tanpa login).
 *
 * Akun demo beserta sandinya HANYA dirender saat `MODE_DEMO`: akun bersandi
 * bersama tidak boleh ada di luar site demo (`scripts/seed-demo.mjs`), jadi
 * build produksi tidak boleh mengiklankannya. Sisanya berlaku untuk keduanya.
 */

const DAFTAR_ISI = [
  { id: 'ringkasan', label: 'Apa itu Strive' },
  { id: 'peran', label: 'Tiga peran' },
  { id: 'masuk', label: 'Cara masuk dan akun demo' },
  { id: 'alur', label: 'Alur kerja dari awal sampai akhir' },
  { id: 'koin', label: 'Koin: dari mana dan untuk apa' },
  { id: 'student', label: 'Tutorial Student' },
  { id: 'mentor', label: 'Tutorial Mentor' },
  { id: 'admin', label: 'Tutorial Superadmin' },
  { id: 'akses', label: 'Batas akses tiap peran' },
] as const;

const KARTU = 'rounded-card bg-surface p-6 ring-1 ring-line';

export default function DocsPage() {
  return (
    <div className="bg-background text-ink-900">
      <header className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 lg:h-20 lg:px-8">
        <Link
          href="/"
          className="flex min-h-11 items-center text-2xl font-extrabold tracking-tight focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          Strive
        </Link>
        <Link href="/login" className={TOMBOL_UTAMA}>
          Masuk
        </Link>
      </header>

      <div className="mx-auto max-w-6xl px-4 pb-20 lg:grid lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-12 lg:px-8">
        <nav aria-label="Daftar isi" className="hidden lg:block">
          <ol className="sticky top-6 space-y-1 text-sm">
            {DAFTAR_ISI.map((d) => (
              <li key={d.id}>
                <a
                  href={`#${d.id}`}
                  className="flex min-h-9 items-center rounded-lg px-3 text-ink-500 hover:bg-surface hover:text-ink-900"
                >
                  {d.label}
                </a>
              </li>
            ))}
          </ol>
        </nav>

        <main id="konten" className="min-w-0">
          <h1 className="text-[36px] font-extrabold leading-tight tracking-tight lg:text-5xl">
            Panduan cara pakai Strive
          </h1>
          <p className="mt-4 max-w-2xl text-lg text-ink-500">
            Siapa saja yang memakai Strive, cara masuk, bagaimana semuanya terhubung, lalu tutorial
            langkah demi langkah dengan tangkapan layar untuk setiap halaman.
          </p>

          <nav aria-label="Daftar isi" className="mt-6 lg:hidden">
            <ol className="flex flex-wrap gap-2 text-sm">
              {DAFTAR_ISI.map((d) => (
                <li key={d.id}>
                  <a
                    href={`#${d.id}`}
                    className="inline-flex min-h-9 items-center rounded-full bg-surface px-3 ring-1 ring-line"
                  >
                    {d.label}
                  </a>
                </li>
              ))}
            </ol>
          </nav>

          <Bagian id="ringkasan" judul="Apa itu Strive">
            <p>
              Strive Academy adalah aplikasi belajar untuk mahasiswa Indonesia: kartu belajar lima
              menit sehari soal menulis akademik, karier, AI, dan produktivitas. Ada dua mesin yang
              saling terhubung lewat <strong>koin Strive</strong>:
            </p>
            <ul className="mt-4 grid gap-4 md:grid-cols-2">
              <li className={KARTU}>
                <h3 className="text-lg font-bold">Kebiasaan belajar</h3>
                <p className="mt-2 text-ink-500">
                  Lesson kartu, streak harian, quest, squad mingguan, liga, dan peer review. Semua ini
                  memberi koin dan poin.
                </p>
              </li>
              <li className={KARTU}>
                <h3 className="text-lg font-bold">Alat untuk kuliah dan karier</h3>
                <p className="mt-2 text-ink-500">
                  Klinik cek kemiripan, CV ramah ATS, Prompt Lab, latihan wawancara beasiswa (Mastery),
                  dan Store. Semua dibayar dengan koin.
                </p>
              </li>
            </ul>
            {MODE_DEMO ? (
              <p className="mt-4 rounded-card bg-lime-300 p-4 text-sm text-on-lime">
                <strong>Ini site demo.</strong> Tidak ada uang sungguhan. Skor kemiripan, feedback AI,
                dan halaman bayar adalah contoh. Alur koinnya sama dengan produksi.
              </p>
            ) : null}
          </Bagian>

          <Bagian id="peran" judul="Tiga peran">
            <p>
              Setiap akun punya tepat satu peran. Peran menentukan halaman mana yang bisa dibuka;
              aturan ini dicek di server, bukan hanya disembunyikan di tampilan.
            </p>
            <ul className="mt-6 grid gap-4 lg:grid-cols-3">
              {PERAN.map((p) => (
                <li key={p.kode} className={KARTU}>
                  <p className="font-num text-xs font-semibold uppercase tracking-wide text-ink-500">
                    {p.kode}
                  </p>
                  <h3 className="mt-1 text-xl font-bold">{p.nama}</h3>
                  <p className="mt-2 text-sm text-ink-500">{p.ringkas}</p>
                  <h4 className="mt-4 text-sm font-semibold">Bisa</h4>
                  <ul className="mt-1 list-disc space-y-1 pl-5 text-sm">
                    {p.bisa.map((b) => (
                      <li key={b}>{b}</li>
                    ))}
                  </ul>
                  <h4 className="mt-4 text-sm font-semibold">Tidak bisa</h4>
                  <ul className="mt-1 list-disc space-y-1 pl-5 text-sm">
                    {p.tidak.map((b) => (
                      <li key={b}>{b}</li>
                    ))}
                  </ul>
                  <p className="mt-4 text-xs text-ink-500">
                    Halaman: <span className="font-num">{p.halaman}</span>
                  </p>
                </li>
              ))}
            </ul>
          </Bagian>

          <Bagian id="masuk" judul="Cara masuk dan akun demo">
            <ol className="list-decimal space-y-2 pl-5">
              <li>
                Buka <Link className="font-semibold underline" href="/login">halaman Masuk</Link>.
              </li>
              <li>Isi email dan password, lalu tekan Masuk.</li>
              <li>
                Semua peran dibawa ke Beranda (<span className="font-num">/hub</span>). Mentor membuka
                konsolnya di <span className="font-num">/mentor</span>, superadmin di{' '}
                <span className="font-num">/admin</span>.
              </li>
              <li>
                Akun baru dibuat di <Link className="font-semibold underline" href="/register">halaman Daftar</Link>{' '}
                dan selalu menjadi Student. Peran Mentor dan Superadmin hanya bisa diberikan oleh
                operator.
              </li>
              <li>
                Tekan <strong>Akun</strong> di pojok kanan atas (
                <span className="font-num">/akun</span>) untuk keluar, ganti password, ubah nama dan
                zona waktu, serta memilih mode terang atau gelap.
              </li>
            </ol>

            {MODE_DEMO ? (
              <>
                <h3 className="mt-8 text-xl font-bold">Akun demo</h3>
                <p className="mt-2">
                  Semua akun di bawah memakai password yang sama:{' '}
                  <code className="rounded bg-surface px-2 py-1 font-num font-semibold ring-1 ring-line">
                    {SANDI_DEMO}
                  </code>
                </p>
                <Tabel
                  kepala={['Email', 'Nama', 'Peran', 'Catatan']}
                  baris={AKUN_DEMO.map((a) => [a.email, a.nama, a.peran, a.catatan])}
                  monoKolomPertama
                />
                <p className="mt-6">
                  Ada juga 40 akun Student,{' '}
                  <span className="font-num">student1@strive.demo</span> sampai{' '}
                  <span className="font-num">student40@strive.demo</span> (password sama), dengan
                  riwayat belajar 30 hari:
                </p>
                <Tabel
                  kepala={['Akun', 'Squad', 'Mentor']}
                  baris={KELOMPOK_STUDENT.map((k) => [k.rentang, k.squad, k.mentor])}
                  monoKolomPertama
                />
                <p className="mt-4 text-sm text-ink-500">
                  Akun ini bersama: siapa pun yang membuka site demo bisa memakainya, jadi datanya
                  bisa berubah. Jangan simpan apa pun yang pribadi di sini.
                </p>
              </>
            ) : (
              <p className="mt-6 rounded-card bg-surface p-4 text-sm ring-1 ring-line">
                Akun demo bersandi bersama hanya tersedia di site demo. Di sini, daftarlah dengan
                akunmu sendiri.
              </p>
            )}
          </Bagian>

          <Bagian id="alur" judul="Alur kerja dari awal sampai akhir">
            <p>
              Inilah perjalanan satu pengguna, dari daftar sampai koinnya terpakai, dan di mana
              mentor serta superadmin ikut berperan.
            </p>
            <ol className="mt-6 space-y-3">
              {ALUR.map((a, i) => (
                <li key={a.judul} className={`${KARTU} flex gap-4`}>
                  <span className="grid size-10 shrink-0 place-items-center rounded-full bg-brand font-num font-bold text-on-brand">
                    {i + 1}
                  </span>
                  <div>
                    <h3 className="text-lg font-bold">{a.judul}</h3>
                    <p className="mt-1 text-ink-500">{a.teks}</p>
                  </div>
                </li>
              ))}
            </ol>
            <p className="mt-6 text-sm text-ink-500">
              Siklus hariannya: belajar satu lesson menjaga streak dan quest. Siklus mingguannya: poin
              dikumpulkan di squad sampai musim ditutup Senin 00.00 WIB.
            </p>
          </Bagian>

          <Bagian id="koin" judul="Koin: dari mana dan untuk apa">
            <p>
              Satu saldo untuk semua, dari belajar maupun dari top-up. Koin yang dipakai untuk
              pekerjaan yang butuh waktu (scan, AI) ditahan dulu, lalu dipotong kalau berhasil atau
              dikembalikan kalau gagal. Angka di bawah adalah harga awal; yang berlaku selalu yang
              tampil di aplikasi.
            </p>
            <h3 className="mt-6 text-lg font-bold">Koin masuk</h3>
            <Tabel kepala={['Dari', 'Jumlah', 'Batas']} baris={KOIN_MASUK.map((r) => [...r])} />
            <h3 className="mt-6 text-lg font-bold">Koin keluar</h3>
            <Tabel kepala={['Untuk', 'Harga', 'Catatan']} baris={KOIN_KELUAR.map((r) => [...r])} />
          </Bagian>

          <Bagian id="student" judul="Tutorial Student">
            <p>
              Ikuti dengan akun{' '}
              {MODE_DEMO ? <span className="font-num">demo@strive.demo</span> : 'Student-mu'}. Urutannya
              sama dengan perjalanan pengguna sungguhan.
            </p>
            <DaftarLangkah langkah={TUTORIAL_STUDENT} />
          </Bagian>

          <Bagian id="mentor" judul="Tutorial Mentor">
            <DaftarLangkah langkah={TUTORIAL_MENTOR} />
          </Bagian>

          <Bagian id="admin" judul="Tutorial Superadmin">
            <DaftarLangkah langkah={TUTORIAL_ADMIN} />
          </Bagian>

          <Bagian id="akses" judul="Batas akses tiap peran">
            <Tabel
              kepala={['Halaman atau tindakan', 'Student', 'Mentor', 'Superadmin']}
              baris={BATAS_AKSES.map((r) => [...r])}
            />
            <p className="mt-6">
              Student yang membuka <span className="font-num">/mentor</span> atau{' '}
              <span className="font-num">/admin</span> mendapat halaman 403 dengan jalan kembali ke
              Beranda.
            </p>
            <Tangkapan gambar={GAMBAR_DITOLAK} />
          </Bagian>

          <div className="mt-16 flex flex-wrap gap-3">
            <Link href="/login" className={TOMBOL_UTAMA}>
              Masuk dan coba sekarang
            </Link>
            <Link
              href="/"
              className="inline-flex min-h-12 items-center justify-center rounded-full px-6 font-semibold ring-1 ring-inset ring-ink-900 hover:bg-ink-900/5"
            >
              Halaman depan
            </Link>
          </div>
        </main>
      </div>
    </div>
  );
}

function Bagian({ id, judul, children }: { id: string; judul: string; children: React.ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-judul`} className="mt-16 scroll-mt-6">
      <h2 id={`${id}-judul`} className="text-3xl font-extrabold tracking-tight">
        {judul}
      </h2>
      <div className="mt-4 max-w-none leading-relaxed">{children}</div>
    </section>
  );
}

function Tabel({
  kepala,
  baris,
  monoKolomPertama = false,
}: {
  kepala: readonly string[];
  baris: ReadonlyArray<readonly string[]>;
  monoKolomPertama?: boolean;
}) {
  return (
    <div className="mt-4 overflow-x-auto rounded-card bg-surface ring-1 ring-line">
      <table className="w-full min-w-[560px] text-left text-sm">
        <thead>
          <tr className="border-b border-line text-ink-500">
            {kepala.map((k) => (
              <th key={k} scope="col" className="px-4 py-3 font-medium">
                {k}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {baris.map((r) => (
            <tr key={r.join('|')} className="border-b border-line last:border-0">
              {r.map((sel, i) => (
                <td
                  key={i}
                  className={`px-4 py-3 align-top ${i === 0 && monoKolomPertama ? 'font-num whitespace-nowrap' : ''}`}
                >
                  {sel}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function DaftarLangkah({ langkah }: { langkah: readonly Langkah[] }) {
  return (
    <ol className="mt-6 space-y-12">
      {langkah.map((l, i) => (
        <li key={l.judul}>
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <span className="font-num text-sm font-semibold text-ink-500">Langkah {i + 1}</span>
            {l.rute ? (
              <span className="rounded-full bg-surface px-2 py-0.5 font-num text-xs ring-1 ring-line">
                {l.rute}
              </span>
            ) : null}
          </div>
          <h3 className="mt-1 text-xl font-bold">{l.judul}</h3>
          {l.lakukan ? (
            <ol className="mt-3 list-decimal space-y-1 pl-5">
              {l.lakukan.map((x) => (
                <li key={x}>{x}</li>
              ))}
            </ol>
          ) : null}
          {l.teks.map((t) => (
            <p key={t} className="mt-3 text-ink-500">
              {t}
            </p>
          ))}
          {l.gambar?.length ? (
            <div
              className={
                l.gambar.length > 1 && l.gambar.some((x) => x.w < 600)
                  ? 'mt-4 grid items-start gap-4 sm:grid-cols-[minmax(0,1fr)_200px]'
                  : 'mt-4 grid gap-4'
              }
            >
              {l.gambar.map((x) => (
                <Tangkapan key={x.src} gambar={x} />
              ))}
            </div>
          ) : null}
        </li>
      ))}
    </ol>
  );
}

function Tangkapan({ gambar }: { gambar: Gambar }) {
  return (
    <figure className="mt-4 first:mt-0">
      <a href={gambar.src} target="_blank" rel="noreferrer" className="block">
        <Image
          src={gambar.src}
          alt={gambar.alt}
          width={gambar.w}
          height={gambar.h}
          // Tangkapan layar sudah JPEG berukuran pas; optimizer Next tidak
          // menambah apa pun dan butuh `sharp` di image standalone.
          unoptimized
          loading="lazy"
          className="h-auto w-full rounded-xl shadow-sm ring-1 ring-line"
        />
      </a>
      <figcaption className="mt-2 text-xs text-ink-500">{gambar.alt}</figcaption>
    </figure>
  );
}
