'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { ApiError, createApiClient } from '@/lib/api-client';
import type { SquadInfo, SquadMember } from '@/lib/api-client';
import { useRealtime } from '@/lib/use-realtime';
import { apiBase } from '@/lib/api-base';

/**
 * Layar squad & papan mingguan — Q-05 (Dev B), PRD §7 E5 + RT-5.
 *
 * Pembagian tugas:
 * - Data squad (nama, tier, musim) dari GET /squads/me SEKALI — itu fakta
 *   yang lambat berubah.
 * - Papan mingguan dari GET /squads/:id/leaderboard, disegarkan mesin
 *   leaderboard-live: WS `score.updated` bila bisa, polling 30 dtk bila
 *   tidak. `score.updated` hanya PEMBERITAHU refetch — tidak membawa angka.
 * - Indikator mode ditampilkan jujur ke pengguna ("Langsung" / "per 30
 *   dtk"): transport yang diam-diam berubah jenis tanpa tanda itu pernah
 *   membuat orang menunggu papan yang tak pernah bergerak.
 */

type Fase = 'memuat' | 'gagal' | 'siap' | 'kosong';

export function SquadScreen() {
  const dasarApi = apiBase();
  const api = useMemo(() => createApiClient({ baseUrl: dasarApi }), [dasarApi]);

  const [fase, setFase] = useState<Fase>('memuat');
  const [galat, setGalat] = useState<ApiError | null>(null);
  const [squad, setSquad] = useState<SquadInfo | null>(null);
  const [papan, setPapan] = useState<SquadMember[]>([]);
  const sedangMuatRef = useRef(false);

  const muat = useCallback(
    (sinyal?: AbortSignal) => {
      if (sedangMuatRef.current) return;
      sedangMuatRef.current = true;
      api
        .getSquadMe({ signal: sinyal })
        .then(({ squad: s }) => {
          if (s) {
            setSquad(s);
            setPapan(s.members);
            setFase('siap');
          } else {
            setFase('kosong');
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
    const batal = new AbortController();
    muat(batal.signal);
    return () => batal.abort();
  }, [muat]);

  // Papan live via hook RT-02: mesin Q-05 + penjaga refetch in-flight/trailing
  // (temuan audit Q-05) kini hidup teruji di `lib/`, dipakai ulang tiap layar
  // realtime — bukan closure privat layar ini. `ambil` menembak leaderboard
  // saja; identitas squad (nama/tier) tidak ikut di-refresh tiap 30 detik.
  const squadId = squad?.squad_id ?? null;
  const { mode } = useRealtime({
    squadId,
    apiBase: dasarApi,
    ambil: async () => {
      // squadId null (squad belum termuat): polling-murni tanpa tembakan —
      // mesin tetap terpasang supaya transisi null → id tidak memasang ulang.
      if (!squadId) return;
      try {
        setPapan(await api.getSquadLeaderboard(squadId));
      } catch {
        // Papan yang sudah tampil tetap tampil; polling/WS berikutnya
        // mencoba lagi. Kegagalan sesaat bukan layar galat.
      }
    },
  });

  if (fase === 'memuat')
    return <Pesan judul="Memuat squad…" teks="Sebentar, squad-mu sedang dicari." />;

  if (fase === 'gagal' && galat) {
    return (
      <Pesan
        judul="Squad gagal dimuat"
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

  if (fase === 'kosong' || !squad)
    return (
      <Pesan
        judul="Belum punya squad"
        teks="Squad dibentuk otomatis setiap minggu dari pengguna yang aktif. Selesaikan satu lesson hari ini supaya kamu ikut gelombang berikutnya."
      />
    );

  // Pertahanan atas isu #231: `ends_at` dari GET /squads/me memakai
  // to_char(..., 'OF') yang menghasilkan offset TANPA menit ("+00"), dan
  // `new Date("+00")` = Invalid Date → Intl melempar RangeError → SELURUH
  // layar squad mati ("Application error"). Sampai API-nya dibetulkan, nilai
  // yang tak terbaca ditampilkan sebagai "—" — layar tidak boleh crash
  // hanya karena satu kolom rusak.
  const akhirMusim = Number.isNaN(new Date(squad.season.ends_at).getTime())
    ? null
    : new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium' }).format(
        new Date(squad.season.ends_at),
      );

  return (
    <div className="flex min-w-0 flex-col gap-5" data-testid="kartu-squad">
      <section className="rounded-card bg-surface p-5 ring-1 ring-line">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="text-xl font-bold">{squad.name}</h2>
            <p className="mt-1 text-sm text-ink-500">
              Liga {squad.tier.charAt(0).toUpperCase() + squad.tier.slice(1)} · musim{' '}
              {squad.season.code} · berakhir {akhirMusim ?? '—'}
            </p>
          </div>
          <span
            className="flex items-center gap-1.5 rounded-full border border-line px-2.5 py-1 text-xs text-ink-500"
            data-testid="indikator-mode"
            aria-label={
              mode === 'langsung' ? 'Papan diperbarui langsung' : 'Papan diperbarui setiap 30 detik'
            }
          >
            <span
              className={
                mode === 'langsung'
                  ? 'h-2 w-2 rounded-full bg-mint-500'
                  : 'h-2 w-2 rounded-full bg-ink-500'
              }
              aria-hidden
            />
            {mode === 'langsung' ? 'Langsung' : 'per 30 dtk'}
          </span>
        </div>
        <div className="mt-5 flex items-end gap-6">
          <p>
            <span className="block text-sm text-ink-500">Peringkatmu</span>
            <span className="font-num text-4xl font-extrabold tracking-tight">
              #{squad.me.rank}
            </span>
          </p>
          <p>
            <span className="block text-sm text-ink-500">Poin minggu ini</span>
            <span className="font-num text-4xl font-extrabold tracking-tight">
              {squad.me.weekly_points}
            </span>
          </p>
        </div>
      </section>

      <section className="rounded-card bg-surface p-5 ring-1 ring-line" data-testid="papan">
        <h2 className="text-lg font-bold">Papan mingguan</h2>
        <ol className="mt-3 flex flex-col gap-1">
          {papan.map((anggota) => (
            <li
              key={anggota.user_id}
              className={`flex min-h-12 items-center gap-3 rounded-2xl px-3 ${
                anggota.rank === squad.me.rank && anggota.weekly_points === squad.me.weekly_points
                  ? 'bg-lime-300 font-semibold text-on-lime'
                  : ''
              }`}
              data-testid="baris-papan"
            >
              <span className="w-6 text-center font-num text-sm font-semibold">{anggota.rank}</span>
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-paper text-sm font-semibold text-ink-900 ring-1 ring-line">
                {anggota.display_name.slice(0, 1).toUpperCase()}
              </span>
              <span className="flex-1 truncate text-sm">{anggota.display_name}</span>
              <span className="font-num text-sm font-semibold">{anggota.weekly_points}</span>
            </li>
          ))}
        </ol>
      </section>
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
    <div className="flex w-full flex-col items-center gap-2 rounded-card bg-surface px-6 py-12 text-center ring-1 ring-line">
      <h2 className="text-xl font-bold">{judul}</h2>
      <p className="text-sm text-ink-500">{teks}</p>
      {kode ? <p className="font-num text-xs text-ink-500">code: {kode}</p> : null}
      {aksi ? <div className="mt-2">{aksi}</div> : null}
    </div>
  );
}
