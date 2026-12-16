'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { apiBase } from '@/lib/api-base';
import { ApiError, type ScanItem, createApiClient } from '@/lib/api-client';
import { MODE_DEMO } from '@/lib/demo';
import { estimasiKata } from '@/lib/estimasi-kata';
import { Ikon } from './ikon';
import { KepalaHalaman, WADAH_SEMPIT } from './kepala-halaman';
import {
  kategoriSkor,
  koinDikembalikan,
  labelStatus,
  masihBerjalan,
  pesanGalat,
  ringkasanBiaya,
  skorAngka,
  teksEstimasi,
  tolakSebelumKirim,
} from '@/lib/klinik';

/** Polling scan berjalan — lebih jarang dari irama job, cukup untuk mata. */
const INTERVAL_POLL_MS = 3_000;
/** Batas polling: reaper melepas hold setelah 30 menit, jadi lebih dari itu tidak ada gunanya. */
const BATAS_POLL_MS = 31 * 60 * 1_000;

interface Pilihan {
  berkas: File;
  estimasi: number | null;
  /** Kunci idempoten MILIK PERCOBAAN: satu berkas dipilih = satu kunci. */
  kunci: string;
  tolak: string | null;
}

/**
 * Layar Klinik plagiarisme — `K-04`, PRD §7 E7, wireframe Stitch §5.
 *
 * Urutan janji layar ini: biaya + estimasi kata tampil SEBELUM kirim (KL-11);
 * dokumen yang ditolak ditolak SEBELUM unggahan berbayar; scan yang berjalan
 * di-poll sampai selesai; gagal selalu disertai "koin dikembalikan penuh"
 * (KL-7). Seluruh keputusan uang tetap di server.
 */
export function ClinicScreen() {
  const api = useMemo(() => createApiClient({ baseUrl: apiBase() }), []);
  const [harga, setHarga] = useState<{ penuh: number; cache: number } | null>(null);
  const [saldo, setSaldo] = useState<number | null>(null);
  const [riwayat, setRiwayat] = useState<ScanItem[] | null>(null);
  const [galatMuat, setGalatMuat] = useState<string | null>(null);
  const [pilihan, setPilihan] = useState<Pilihan | null>(null);
  const [mengirim, setMengirim] = useState(false);
  const [galatKirim, setGalatKirim] = useState<{ code: string; pesan: string } | null>(null);
  const masukanRef = useRef<HTMLInputElement>(null);

  const muat = useCallback(async () => {
    setGalatMuat(null);
    try {
      const [p, w, r] = await Promise.all([
        api.getActivePricing(),
        api.getWallet(),
        api.listScans(),
      ]);
      setHarga({ penuh: p.scan_cost_coins, cache: p.scan_cached_cost_coins });
      setSaldo(w.balance);
      setRiwayat(r.data);
    } catch (e) {
      setGalatMuat(e instanceof ApiError ? pesanGalat(e.code) : 'Gagal memuat klinik.');
    }
  }, [api]);

  useEffect(() => {
    void muat();
  }, [muat]);

  // Polling SETIAP scan yang masih berjalan, berbatas waktu — layar yang
  // menunggu selamanya tanpa tanda adalah kegagalan yang tidak terlihat.
  const berjalan = riwayat?.filter((s) => masihBerjalan(s.status)).map((s) => s.id) ?? [];
  const kunciBerjalan = berjalan.join(',');
  useEffect(() => {
    if (!kunciBerjalan) return;
    const mulai = Date.now();
    const t = setInterval(() => {
      if (Date.now() - mulai > BATAS_POLL_MS) {
        clearInterval(t);
        return;
      }
      for (const id of kunciBerjalan.split(',')) {
        api
          .getScan(id)
          .then((baru) => {
            setRiwayat((lama) => lama?.map((s) => (s.id === baru.id ? baru : s)) ?? lama);
            if (!masihBerjalan(baru.status)) {
              void api
                .getWallet()
                .then((w) => setSaldo(w.balance))
                .catch(() => undefined);
            }
          })
          .catch(() => undefined);
      }
    }, INTERVAL_POLL_MS);
    return () => clearInterval(t);
  }, [api, kunciBerjalan]);

  async function pilihBerkas(berkas: File | undefined) {
    setGalatKirim(null);
    if (!berkas) return;
    const isi = new Uint8Array(await berkas.arrayBuffer());
    const estimasi = await estimasiKata(isi);
    setPilihan({
      berkas,
      estimasi,
      kunci: crypto.randomUUID(),
      tolak: tolakSebelumKirim(berkas.size, estimasi),
    });
  }

  async function kirim() {
    if (!pilihan || pilihan.tolak) return;
    setMengirim(true);
    setGalatKirim(null);
    try {
      const baru = await api.unggahScan(pilihan.berkas, pilihan.kunci);
      setRiwayat((lama) => [baru, ...(lama ?? []).filter((s) => s.id !== baru.id)]);
      setPilihan(null);
      if (masukanRef.current) masukanRef.current.value = '';
      const w = await api.getWallet();
      setSaldo(w.balance);
    } catch (e) {
      const code = e instanceof ApiError ? e.code : 'INTERNAL_ERROR';
      setGalatKirim({ code, pesan: pesanGalat(code) });
    } finally {
      setMengirim(false);
    }
  }

  const biaya = harga ? ringkasanBiaya(harga.penuh, saldo) : null;

  return (
    <section className={WADAH_SEMPIT} data-testid="klinik">
      <KepalaHalaman
        judul="Klinik kemiripan"
        sub="Periksa kemiripan bab skripsimu dengan sumber lain sebelum dikumpulkan."
      />

      {galatMuat ? (
        <div className="rounded-card bg-surface p-5 ring-1 ring-line" role="alert">
          <p className="text-sm">{galatMuat}</p>
          <button
            type="button"
            onClick={() => void muat()}
            className="mt-2 rounded-ctl border border-line px-3 py-1.5 text-sm"
          >
            Coba lagi
          </button>
        </div>
      ) : null}

      <div
        className="rounded-card bg-surface p-5 ring-1 ring-line text-sm"
        data-testid="klinik-info"
      >
        <p>
          <strong>{harga ? harga.penuh.toLocaleString('id-ID') : '…'} koin</strong> per dokumen ·
          PDF atau DOCX · maksimal 15.000 kata dan 25 MB.
        </p>
        <p className="mt-1 text-ink-500">
          Dokumen identik yang pernah diperiksa: {harga ? harga.cache.toLocaleString('id-ID') : '…'}{' '}
          koin.
        </p>
        {MODE_DEMO ? (
          <p className="mt-2 rounded-xl bg-coin-500/20 px-3 py-2 font-medium text-ink-900">
            Mode demo: skor kemiripan adalah contoh, bukan hasil pemeriksaan sungguhan.
          </p>
        ) : null}
      </div>

      <div className="rounded-card bg-surface p-5 ring-1 ring-line">
        <input
          id="berkas-klinik"
          ref={masukanRef}
          type="file"
          accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
          className="peer sr-only"
          data-testid="klinik-berkas"
          onChange={(e) => void pilihBerkas(e.target.files?.[0])}
        />
        <label
          htmlFor="berkas-klinik"
          className="flex cursor-pointer flex-col items-center gap-2 rounded-2xl border-2 border-dashed border-line-strong bg-paper px-6 py-8 text-center transition-colors hover:bg-line peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-primary"
        >
          <span className="grid size-12 place-items-center rounded-full bg-brand text-lime-300">
            <Ikon nama="unggah" />
          </span>
          <span className="font-semibold">
            {pilihan ? `Ganti dokumen (${pilihan.berkas.name})` : 'Pilih dokumen'}
          </span>
          <span className="text-sm text-ink-500">PDF atau DOCX, maksimal 25 MB</span>
        </label>

        {pilihan ? (
          <div className="mt-3 space-y-1 text-sm" data-testid="klinik-ringkasan">
            <p className="truncate">
              <span className="text-ink-500">Berkas:</span> {pilihan.berkas.name}
            </p>
            <p>
              <span className="text-ink-500">Estimasi:</span>{' '}
              <span data-testid="klinik-estimasi">{teksEstimasi(pilihan.estimasi)}</span>
            </p>
            {biaya ? (
              <p data-testid="klinik-biaya">
                <span className="text-ink-500">Biaya:</span> {biaya.biaya.toLocaleString('id-ID')}{' '}
                koin · saldo {biaya.saldo?.toLocaleString('id-ID') ?? '…'}{' '}
                {biaya.cukup === false ? (
                  <span className="text-rose-500">
                    (kurang {biaya.kurang.toLocaleString('id-ID')})
                  </span>
                ) : biaya.cukup ? (
                  <span className="text-mint-500">(cukup)</span>
                ) : null}
              </p>
            ) : null}
            {pilihan.tolak ? (
              <p className="text-rose-500" role="alert" data-testid="klinik-tolak">
                {pilihan.tolak}
              </p>
            ) : null}
          </div>
        ) : null}

        <button
          type="button"
          disabled={!pilihan || !!pilihan.tolak || mengirim || biaya?.cukup === false}
          onClick={() => void kirim()}
          className="mt-3 inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-brand px-6 font-semibold text-lime-300 transition-colors hover:bg-brand/85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:bg-line disabled:text-ink-500"
          data-testid="klinik-kirim"
        >
          {mengirim ? 'Mengirim…' : 'Kirim scan'}
        </button>

        {biaya?.cukup === false || galatKirim?.code === 'INSUFFICIENT_COINS' ? (
          <p className="mt-2 text-sm">
            Saldo koin tidak cukup.{' '}
            <Link href="/wallet" className="underline">
              Isi koin
            </Link>
          </p>
        ) : null}
        {galatKirim && galatKirim.code !== 'INSUFFICIENT_COINS' ? (
          <p className="mt-2 text-sm text-rose-500" role="alert" data-testid="klinik-galat">
            {galatKirim.pesan}
          </p>
        ) : null}
      </div>

      <div>
        <h2 className="font-display text-lg font-semibold">Riwayat scan</h2>
        {riwayat === null && !galatMuat ? (
          <p className="mt-2 text-sm text-ink-500">Memuat…</p>
        ) : null}
        {riwayat?.length === 0 ? (
          <p className="mt-2 text-sm text-ink-500">
            Belum ada scan. Unggah dokumen pertamamu di atas.
          </p>
        ) : null}
        <ul className="mt-2 space-y-2" data-testid="klinik-riwayat">
          {riwayat?.map((s) => (
            <BarisScan key={s.id} scan={s} />
          ))}
        </ul>
      </div>
    </section>
  );
}

function BarisScan({ scan }: { scan: ScanItem }) {
  const skor = skorAngka(scan);
  const warna =
    skor === null
      ? ''
      : { rendah: 'text-mint-500', sedang: 'text-amber-700', tinggi: 'text-rose-500' }[
          kategoriSkor(skor)
        ];
  return (
    <li
      className="flex items-center justify-between gap-3 rounded-card border border-line p-3"
      data-testid="klinik-baris"
      data-status={scan.status}
    >
      <div className="min-w-0">
        <p className="truncate text-sm font-medium">{scan.filename}</p>
        <p className="text-xs text-ink-500">
          {new Date(scan.created_at).toLocaleString('id-ID')} ·{' '}
          {scan.word_count ? `${scan.word_count.toLocaleString('id-ID')} kata · ` : ''}
          {scan.cost_coins.toLocaleString('id-ID')} koin
          {scan.from_cache ? ' · dari cache' : ''}
        </p>
        {koinDikembalikan(scan.status) ? (
          <p className="text-xs text-ink-500">Koin dikembalikan penuh.</p>
        ) : null}
      </div>
      <div className="flex shrink-0 items-center gap-3">
        <span
          className="whitespace-nowrap rounded-full border border-line px-2 py-0.5 text-xs"
          data-testid="klinik-status"
        >
          {masihBerjalan(scan.status) ? '⏳ ' : ''}
          {labelStatus(scan.status)}
        </span>
        {skor !== null && scan.status === 'done' ? (
          <span className={`font-num text-xl tabular-nums ${warna}`} data-testid="klinik-skor">
            {skor.toLocaleString('id-ID', { maximumFractionDigits: 1 })}%
          </span>
        ) : null}
        {scan.report_url ? (
          <a href={scan.report_url} className="text-xs underline" rel="noopener">
            Unduh laporan
          </a>
        ) : null}
      </div>
    </li>
  );
}
