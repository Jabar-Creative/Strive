'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { CoinPill, StreakChip } from '@strive/ui';
import type { HubResponse } from '@strive/contracts';

import { ApiError, createApiClient } from '@/lib/api-client';
import { jamSisaHariLokal, statusStreak } from '@/lib/streak-status';
import { StreakWarningBanner } from './streak-warning-banner';
import { apiBase } from '@/lib/api-base';
import { Ikon } from './ikon';
import { KARTU, KepalaHalaman, TOMBOL_UTAMA, WADAH } from './kepala-halaman';

/**
 * Layar Hub — S-03 (Dev B), PRD §7 E3 SK-9/SK-10 + §14.4.
 *
 * Pembagian tugas dengan server sama tegasnya dengan L-05:
 * - STATUS streak (at_risk_today) dan seluruh angka datang dari GET /hub
 *   yang menghitung tanggalnya di Postgres, di zona waktu PENGGUNA.
 * - Client hanya MENAMPILKAN sisa jam: jamSisaHariLokal membaca zona waktu
 *   dari Intl dengan zona waktu pengguna — bukan Date proses — sehingga
 *   AC "sisa N jam benar di zona waktu pengguna, bukan UTC" terpenuhi
 *   secara konstruksi, bukan kebetulan TZ mesin uji.
 * - SK-10: status broken ("mulai lagi") TIDAK pernah merah — itu dijaga
 *   StreakChip (packages/ui) dan copy-nya memilih kata yang tak menyalahkan.
 */

type Fase = 'memuat' | 'gagal' | 'siap';

export function HubScreen() {
  const api = useMemo(() => createApiClient({ baseUrl: apiBase() }), []);

  const [fase, setFase] = useState<Fase>('memuat');
  const [galat, setGalat] = useState<ApiError | null>(null);
  const [hub, setHub] = useState<HubResponse | null>(null);
  const sedangMuatRef = useRef(false);

  const muat = useCallback(
    (sinyal?: AbortSignal) => {
      if (sedangMuatRef.current) return;
      sedangMuatRef.current = true;
      api
        .getHub({ signal: sinyal })
        .then((data) => {
          setHub(data);
          setFase('siap');
        })
        .catch((e: unknown) => {
          if (e instanceof DOMException && e.name === 'AbortError') return;
          setGalat(e instanceof ApiError ? e : galatJaringan());
          setFase('gagal');
        })
        .finally(() => {
          sedangMuatRef.current = false;
        });
    },
    [api],
  );

  useEffect(() => {
    const batal = new AbortController();
    muat(batal.signal);
    return () => batal.abort();
  }, [muat]);

  // Sisa jam berubah tiap menit; layar bergerak sendiri tanpa reload.
  // (Bukan "penilaian" — hanya tampilan hitungan mundur.)
  const [kini, setKini] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setKini(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);

  // Refetch saat tab kembali terlihat — pola L-05: menyelesaikan lesson
  // di tab lain harus langsung menyalakan chip streak di tab ini.
  useEffect(() => {
    const ulang = () => {
      if (document.visibilityState === 'visible') muat();
    };
    document.addEventListener('visibilitychange', ulang);
    window.addEventListener('focus', ulang);
    return () => {
      document.removeEventListener('visibilitychange', ulang);
      window.removeEventListener('focus', ulang);
    };
  }, [muat]);

  // (Zona waktu untuk hitungan sisa jam kini datang dari /hub sendiri —
  // sumber yang SAMA dengan status yang didampinginya, #196. getMe()
  // dihapus: satu request lebih sedikit di layar paling sering dibuka,
  // dan /me mengembalikan users.timezone yang merupakan baris BERBEDA
  // dari streaks.timezone yang dipakai server menghitung status.)

  if (fase === 'memuat')
    return <Pesan judul="Memuat Beranda…" teks="Sebentar, ringkasanmu sedang disiapkan." />;

  if (fase === 'gagal' && galat) {
    return (
      <Pesan
        judul="Beranda gagal dimuat"
        teks={galat.message}
        kode={galat.code}
        aksi={
          <button type="button" onClick={() => muat()} className={KELAS_TOMBOL}>
            Coba lagi
          </button>
        }
      />
    );
  }

  if (!hub) return null;

  const st = statusStreak({
    currentStreak: hub.streak.current_streak,
    longestStreak: hub.streak.longest_streak,
    atRiskToday: hub.streak.at_risk_today,
    freezeUsedToday: hub.streak.freeze_used_today,
  });
  // -1 = zona waktu tak valid (korupsi data); hitungan disembunyikan,
  // bukan menjatuhkan halaman.
  const sisaJam = jamSisaHariLokal(kini, hub.streak.timezone);
  const menit = sisaJam >= 0 ? Math.floor(sisaJam * 60) : -1;

  const persenQuest =
    hub.quest.target_tasks === 0
      ? 0
      : Math.min(100, Math.round((hub.quest.done_tasks / hub.quest.target_tasks) * 100));

  return (
    <div className={WADAH} data-testid="hub">
      <KepalaHalaman judul="Beranda" aksi={<CoinPill amount={hub.balance} />} />
      {/* Peringatan "hampir putus" hanya benar selama streak MEMANG berisiko.
          Notifikasinya tetap belum dibaca setelah lesson selesai, jadi tanpa
          syarat ini banner bertahan di Hub yang sudah aktif (temuan 20 Des). */}
      {st.status === 'at_risk' ? <StreakWarningBanner /> : null}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-5">
          <section
            className="rounded-card bg-panel p-6 text-on-panel"
            data-testid="kartu-streak"
            aria-labelledby="judul-streak"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-4">
                <span
                  className={`grid size-14 shrink-0 place-items-center rounded-full ${
                    st.status === 'active'
                      ? 'bg-flame-500 text-on-lime'
                      : 'bg-on-panel/10 text-on-panel'
                  }`}
                >
                  <Ikon nama="api" isi={st.status === 'active'} className="size-7" />
                </span>
                <div>
                  <p
                    id="judul-streak"
                    className="text-5xl font-extrabold leading-none tracking-tight"
                  >
                    <span className="font-num">{hub.streak.current_streak}</span>
                    <span className="ml-2 text-2xl font-bold">hari</span>
                  </p>
                  <p className="mt-1 font-medium text-lime-300">{st.kop}</p>
                </div>
              </div>
              {st.pertama ? null : (
                <StreakChip
                  status={st.status}
                  className="hidden border-on-panel/20 bg-on-panel/10 text-on-panel sm:inline-flex"
                />
              )}
            </div>
            {st.pertama ? (
              <p className="mt-4 text-sm text-on-panel/80" data-testid="streak-pertama">
                Selesaikan satu kartu hari ini, dan hitungan streak-mu mulai dari 1.
              </p>
            ) : st.status === 'broken' ? (
              <p className="mt-4 text-sm text-on-panel/80">
                Satu kartu hari ini menyalakannya kembali. Rekor terpanjangmu{' '}
                {hub.streak.longest_streak} hari tetap tersimpan.
              </p>
            ) : st.status === 'frozen' ? (
              <p className="mt-4 text-sm text-on-panel/80">
                Hari ini aman berkat pembeku streak. Hitungan lanjut besok.
              </p>
            ) : hub.streak.at_risk_today && sisaJam >= 0 ? (
              <p className="mt-4 text-sm text-on-panel/80" data-testid="sisa-jam">
                Sisa {Math.floor(sisaJam)} jam {menit % 60 > 0 ? `${menit % 60} menit ` : ''}hari
                ini untuk menjaga streak-mu.
              </p>
            ) : (
              <p className="mt-4 text-sm text-on-panel/80">
                Kartu hari ini sudah selesai. Sampai besok.
              </p>
            )}
            <p className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-sm text-on-panel/70">
              {st.pertama ? null : <span>Rekor {hub.streak.longest_streak} hari</span>}
              {hub.streak.freeze_credits > 0 ? (
                <span>{hub.streak.freeze_credits} pembeku streak tersisa</span>
              ) : null}
            </p>
          </section>

          <section className={KARTU} data-testid="kartu-lanjut" aria-labelledby="judul-lanjut">
            <h2 id="judul-lanjut" className="text-lg font-bold">
              Lanjutkan belajar
            </h2>
            {hub.next_cards.length > 0 ? (
              <ul className="mt-3 flex flex-col gap-2">
                {hub.next_cards.map(
                  (c: { lesson_id: string; lesson_title: string; track_title: string }) => (
                    <li key={c.lesson_id}>
                      <Link
                        href={`/learn/lesson/${c.lesson_id}`}
                        className="group flex min-h-16 items-center justify-between gap-3 rounded-2xl bg-paper px-4 py-3 transition-colors hover:bg-line focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                      >
                        <span className="min-w-0">
                          <span className="block font-semibold text-ink-900">{c.lesson_title}</span>
                          <span className="block text-sm text-ink-500">{c.track_title}</span>
                        </span>
                        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-brand text-on-brand">
                          <Ikon nama="panah" />
                        </span>
                      </Link>
                    </li>
                  ),
                )}
              </ul>
            ) : (
              <div className="mt-3 flex flex-col items-start gap-3">
                <p className="text-sm text-ink-500">
                  Belum ada lesson yang sedang berjalan. Pilih satu track untuk mulai.
                </p>
                <Link href="/learn" className={TOMBOL_UTAMA}>
                  Pilih track
                </Link>
              </div>
            )}
          </section>
        </div>

        <div className="flex min-w-0 flex-col gap-5">
          <section className={KARTU} data-testid="kartu-quest" aria-labelledby="judul-quest">
            <div className="flex items-baseline justify-between gap-2">
              <h2 id="judul-quest" className="text-lg font-bold">
                Quest hari ini
              </h2>
              <span className="font-num text-sm font-semibold text-ink-500">
                {hub.quest.done_tasks} dari {hub.quest.target_tasks}
              </span>
            </div>
            <div
              className="mt-3 h-2.5 overflow-hidden rounded-full bg-paper"
              role="progressbar"
              aria-valuenow={persenQuest}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label={`${hub.quest.done_tasks} dari ${hub.quest.target_tasks} quest selesai`}
            >
              <div className="h-full rounded-full bg-brand" style={{ width: `${persenQuest}%` }} />
            </div>
            <p className="mt-3 text-sm text-ink-500">
              {hub.quest.completed
                ? 'Quest selesai. Kembali lagi besok.'
                : 'Selesaikan kartu belajar untuk maju.'}
            </p>
          </section>

          <section className={KARTU} data-testid="kartu-squad" aria-labelledby="judul-squad">
            <h2 id="judul-squad" className="text-lg font-bold">
              {hub.squad ? hub.squad.name : 'Squad'}
            </h2>
            {hub.squad ? (
              <>
                <p className="mt-3 flex items-baseline gap-2">
                  <span className="font-num text-3xl font-extrabold">#{hub.squad.rank}</span>
                  <span className="text-sm text-ink-500">dari {hub.squad.members} anggota</span>
                </p>
                <p className="mt-1 text-sm text-ink-500">
                  <span className="font-num">{hub.squad.weekly_points}</span> poin minggu ini
                </p>
                <Link
                  href="/squad"
                  className="mt-3 inline-flex min-h-11 items-center gap-1 font-semibold underline-offset-4 hover:underline"
                >
                  Lihat papan peringkat <Ikon nama="panah" className="size-4" />
                </Link>
              </>
            ) : (
              <p className="mt-2 text-sm text-ink-500">
                Squad dibentuk otomatis tiap minggu dari pengguna yang aktif belajar.
              </p>
            )}
          </section>

          <section className={KARTU} aria-labelledby="judul-alat">
            <h2 id="judul-alat" className="text-lg font-bold">
              Alat lain
            </h2>
            <ul className="mt-2 divide-y divide-line">
              {ALAT.map((a) => (
                <li key={a.href}>
                  <Link
                    href={a.href}
                    className="flex min-h-14 items-center gap-3 py-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                  >
                    <span className="grid size-10 shrink-0 place-items-center rounded-full bg-paper">
                      <Ikon nama={a.ikon} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold">{a.judul}</span>
                      <span className="block text-sm text-ink-500">{a.teks}</span>
                    </span>
                    <Ikon nama="panah" className="size-4 text-ink-500" />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
}

const ALAT = [
  { href: '/clinic', ikon: 'klinik', judul: 'Klinik', teks: 'Cek kemiripan sebelum dikumpulkan' },
  { href: '/career', ikon: 'karier', judul: 'Karier', teks: 'CV ramah ATS dan Prompt Lab' },
  { href: '/store', ikon: 'store', judul: 'Store', teks: 'Tukar koin dengan template' },
] as const;

function galatJaringan() {
  return new ApiError('NETWORK_ERROR', 0, 'Koneksi ke server terputus. Coba lagi.');
}

const KELAS_TOMBOL = TOMBOL_UTAMA;

function Pesan({
  judul,
  teks,
  kode,
  aksi,
}: {
  judul: string;
  teks: string;
  kode?: string;
  aksi?: React.ReactNode;
}) {
  return (
    <div className="mx-auto flex w-full max-w-md flex-col items-center gap-2 px-4 py-16 text-center">
      <h1 className="text-xl font-bold">{judul}</h1>
      <p className="text-sm text-ink-500">{teks}</p>
      {kode ? <p className="font-num text-xs text-ink-500">code: {kode}</p> : null}
      {aksi ? <div className="mt-2">{aksi}</div> : null}
    </div>
  );
}
