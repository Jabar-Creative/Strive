'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import {
  ApiError,
  createApiClient,
  type ModuleDetailResponse,
  type TrackDetailResponse,
  type TrackSummaryResponse,
} from '@/lib/api-client';
import { apiBase } from '@/lib/api-base';
import { KepalaHalaman, WADAH } from './kepala-halaman';

/**
 * Layar daftar track & progres — L-05 (Dev B), PRD §7 E2 LE-9.
 *
 * AC layar ini ada di KEDUA sisi "akurat": progres TIDAK PERNAH dihitung
 * atau disimpan di sini (server menghitung dari lesson DISTINCT), dan
 * pengambilannya TIDAK PERNAH menajwab dari cache:
 *
 * 1. "Setelah refresh" — fetch biasa saat mount, `cache: 'no-store'` di
 *    lapis request klien.
 * 2. "Setelah menyelesaikan lesson di tab lain" — pengambilan ULANG saat
 *    tab kembali terlihat (visibilitychange + focus). Mengerjakan lesson
 *    di tab kedua lalu kembali ke tab ini harus menaikkan progres TANPA
 *    refresh manual; kalau halaman diam, pengguna akan menyimpulkan
 *    progresnya hilang.
 */

type Fase = 'memuat' | 'gagal' | 'siap';

export function TrackList() {
  const api = useMemo(() => createApiClient({ baseUrl: apiBase() }), []);

  const [fase, setFase] = useState<Fase>('memuat');
  const [galat, setGalat] = useState<ApiError | null>(null);
  const [galatDetail, setGalatDetail] = useState<string | null>(null);
  const [tracks, setTracks] = useState<TrackSummaryResponse[]>([]);
  const [terpilih, setTerpilih] = useState<TrackDetailResponse | null>(null);
  const [memuatDetail, setMemuatDetail] = useState(false);
  // Ref, bukan state: penjaga fetch dan id detail-terbuka tidak perlu
  // merender ulang apa pun.
  const sedangMuatRef = useRef(false);
  const terbukaRef = useRef<string | null>(null);
  terbukaRef.current = terpilih?.id ?? null;

  const muat = useCallback(
    (sinyal?: AbortSignal) => {
      // Dedup audit L-05: visibilitychange dan focus dua-duanya menyala saat
      // kembali ke tab — tanpa penjaga ini satu tindakan pengguna memicu
      // dua GET, dan alt-tab cepat bisa menyentuh rate limit 120/menit.
      if (sedangMuatRef.current) return;
      sedangMuatRef.current = true;
      api
        .listTracks({ signal: sinyal })
        .then((data) => {
          setTracks(data);
          setFase('siap');
          // Temuan audit L-05: detail yang sedang terbuka harus ikut
          // diperbarui — kalau tidak, progres kartu naik sementara lesson
          // di panel terbuka masih bergaris tipis belum selesai.
          const buka = terbukaRef.current;
          if (buka) {
            api
              .getTrack(buka)
              .then((detail) => setTerpilih((lama) => (lama?.id === buka ? detail : lama)))
              .catch(() => undefined); // detail lama tetap tampil; ringkasan sudah memberi sinyal hidup
          }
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
    // Abort saat unmount menutup race "respons tiba setelah pindah layar".
    const batal = new AbortController();
    muat(batal.signal);
    return () => batal.abort();
  }, [muat]);

  // AC kedua: pengambilan ulang saat tab kembali terlihat. Dua event,
  // bukan satu: `visibilitychange` untuk pindah tab, `focus` untuk pindah
  // jendela — keduanya murah dan idempoten.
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

  const bukaTrack = useCallback(
    (trackId: string) => {
      if (terpilih?.id === trackId) {
        setTerpilih(null); // ketuk ulang = tutup
        return;
      }
      setGalatDetail(null);
      setMemuatDetail(true);
      // Galat detail TIDAK ditelan (temuan audit L-05): tampilkan kodenya,
      // jangan biarkan "Memuat modul…" sekadar hilang tanpa cerita.
      api
        .getTrack(trackId)
        .then((detail) => {
          setTerpilih(detail);
          setMemuatDetail(false);
        })
        .catch((e: unknown) => {
          setTerpilih(null);
          setMemuatDetail(false);
          setGalatDetail(e instanceof ApiError ? e.code : 'NETWORK_ERROR');
        });
    },
    [api, terpilih],
  );

  if (fase === 'memuat') {
    return <Pesan judul="Memuat track…" teks="Sebentar, daftar track sedang disiapkan." />;
  }

  if (fase === 'gagal' && galat) {
    return (
      <Pesan
        judul="Daftar track gagal dimuat"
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

  if (tracks.length === 0) {
    return (
      <Pesan judul="Belum ada track" teks="Konten belajar belum diterbitkan. Coba kembali nanti." />
    );
  }

  return (
    <div className={WADAH}>
      <KepalaHalaman
        judul="Belajar"
        sub="Pilih track, lalu kerjakan satu lesson. Setiap lesson butuh sekitar lima menit."
      />
      <ul className="flex max-w-3xl flex-col gap-3">
        {tracks.map((t) => (
          <li key={t.id}>
            <button
              type="button"
              onClick={() => bukaTrack(t.id)}
              aria-expanded={terpilih?.id === t.id}
              className="w-full rounded-card bg-surface ring-1 ring-line p-4 text-left transition-colors hover:bg-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-lg font-bold">{t.title}</span>
                {t.category ? (
                  <span className="rounded-full bg-paper px-2.5 py-0.5 text-xs font-semibold text-ink-500">
                    {t.category}
                  </span>
                ) : null}
              </div>
              {t.description ? <p className="mt-1 text-sm text-ink-500">{t.description}</p> : null}
              <BarProgres
                selesai={t.progress.completedLessons}
                total={t.progress.totalLessons}
                persen={t.progress.percent}
              />
            </button>

            {terpilih?.id === t.id ? <DetailTrack detail={terpilih} /> : null}
            {memuatDetail ? <p className="px-1 pt-2 text-sm text-ink-500">Memuat modul…</p> : null}
            {galatDetail ? (
              <p className="px-1 pt-2 font-num text-xs text-ink-500">
                modul gagal dimuat · code: {galatDetail}
              </p>
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  );
}

function DetailTrack({ detail }: { detail: TrackDetailResponse }) {
  return (
    <div className="mt-2 rounded-card bg-surface p-4 ring-1 ring-line" data-testid="detail-track">
      <BarProgres
        selesai={detail.progress.completedLessons}
        total={detail.progress.totalLessons}
        persen={detail.progress.percent}
      />
      {detail.modules.map((m: ModuleDetailResponse) => (
        <section key={m.id} className="mt-3">
          <div className="flex items-baseline justify-between gap-2">
            <h3 className="font-semibold">{m.title}</h3>
            <span className="font-num text-label text-ink-500 tabular-nums">
              {m.progress.completedLessons}/{m.progress.totalLessons}
            </span>
          </div>
          <ul className="mt-2 flex flex-col gap-2">
            {m.lessons.map((l) => (
              <li key={l.id}>
                <Link
                  href={`/learn/lesson/${l.id}`}
                  className="flex min-h-12 items-center justify-between gap-2 rounded-2xl bg-paper px-4 py-3 text-[15px] font-medium transition-colors hover:bg-line focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                >
                  <span className={l.completed ? 'text-ink-500 line-through' : ''}>{l.title}</span>
                  <span className="font-num text-label text-ink-500 tabular-nums">
                    {l.completed ? 'Selesai' : `${Math.max(1, Math.round(l.estSeconds / 60))} mnt`}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

function BarProgres({
  selesai,
  total,
  persen,
}: {
  selesai: number;
  total: number;
  persen: number;
}) {
  return (
    <div className="mt-3 flex items-center gap-2">
      <div
        className="h-2 flex-1 overflow-hidden rounded-full bg-paper"
        role="progressbar"
        aria-valuenow={persen}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={`${selesai} dari ${total} lesson selesai`}
      >
        {/* width dari persen SERVER — bukan dihitung ulang di sini. */}
        <div className="h-full rounded-full bg-brand" style={{ width: `${persen}%` }} />
      </div>
      <span className="font-num text-label text-ink-500 tabular-nums" data-testid="progres">
        {selesai}/{total}
      </span>
    </div>
  );
}

function galatJaringan() {
  return new ApiError('NETWORK_ERROR', 0, 'Koneksi ke server terputus. Coba lagi.');
}

const KELAS_TOMBOL =
  'inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-brand px-6 font-semibold text-on-brand transition-colors hover:bg-brand/85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:bg-line disabled:text-ink-500';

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
