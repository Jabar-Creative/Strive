'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';

import { ApiError, createApiClient } from '@/lib/api-client';
import {
  CATATAN_MAKS_MENTOR,
  LABEL_APPROVE,
  LABEL_REJECT,
  TOTAL_MAKS_MENTOR,
  type AntreanMentorItem,
  type HasilValidasi,
  pesanGalatMentor,
  pesanHasilValidasi,
  totalRubrikMentor,
} from '@/lib/mentor-console';
import { KUNCI_RUBRIK, RUBRIC_KRITERIA } from '@/lib/review-queue';
import { apiBase } from '@/lib/api-base';

import { Ikon } from './ikon';

/**
 * Konsol mentor: antrean validasi review — PR-04 (Dev B), PRD §7 E11.
 *
 * - Kartu menampilkan SKOR yang dikirim reviewer (rubrik yang sama dengan
 *   form PR-03 — satu sumber `review-queue.ts`), bukan form isian: mentor
 *   MEMVALIDASI, tidak menilai ulang.
 * - Identitas PENULIS attempt tidak ada di sini — server memang tidak
 *   mengirimnya (PR-2). Yang tampil adalah anggota binaan sendiri si
 *   reviewer (PR-9: mentor yang melatih mutu anggotanya).
 * - Menolak WAJIB catatan, menyetujui opsional — gerbang server
 *   `validasiKeputusan`; tombol tolak di-disable sampai catatan ada,
 *   itu gerbang tampilan (aturan keras 9: server tetap pemutus).
 * - Tanpa draf lokal: keputusan bersifat final di server (keputusan pertama
 *   tidak bisa dibatalkan), menyimpan draf "belum dikirim" hanya menggoda
 *   mentor menunda — antrean singkat, satu layar satu keputusan.
 */
export function MentorConsoleScreen() {
  const api = useMemo(() => createApiClient({ baseUrl: apiBase() }), []);

  const [fase, setFase] = useState<'memuat' | 'gagal' | 'siap'>('memuat');
  const [antrean, setAntrean] = useState<AntreanMentorItem[]>([]);
  const [terbuka, setTerbuka] = useState<string | null>(null);
  const [catatan, setCatatan] = useState('');
  const [mengirim, setMengirim] = useState<'approve' | 'reject' | null>(null);
  const [galat, setGalat] = useState<string | null>(null);
  const [hasil, setHasil] = useState<HasilValidasi | null>(null);

  const muat = useCallback(
    (sinyal?: AbortSignal) => {
      api
        .getMentorQueue({ signal: sinyal })
        .then((q) => {
          setAntrean(q);
          setFase('siap');
        })
        .catch((e: unknown) => {
          if (e instanceof DOMException && e.name === 'AbortError') return;
          setFase('gagal');
        });
    },
    [api],
  );

  useEffect(() => {
    const batal = new AbortController();
    muat(batal.signal);
    return () => batal.abort();
  }, [muat]);

  const buka = (item: AntreanMentorItem) => {
    if (terbuka === item.id) {
      setTerbuka(null); // toggle tutup
      return;
    }
    setTerbuka(item.id);
    setCatatan('');
    setGalat(null);
    setHasil(null);
  };

  const kirim = (item: AntreanMentorItem, decision: 'approve' | 'reject') => {
    if (mengirim) return;
    const note = catatan.trim();
    if (decision === 'reject' && note === '') return; // gerbang tampilan
    setMengirim(decision);
    setGalat(null);
    api
      .validateMentorReview(item.id, decision, note === '' ? undefined : note)
      .then((res) => {
        setHasil(res);
        setTerbuka(null);
        muat(); // review validated meninggalkan antrean
      })
      .catch((e: unknown) => {
        setGalat(e instanceof ApiError ? pesanGalatMentor(e.code) : pesanGalatMentor('NETWORK'));
      })
      .finally(() => setMengirim(null));
  };

  const ringkas = useMemo(() => {
    const berpoin = antrean.filter((i) => i.weighted_points > 0).length;
    const rata =
      antrean.length === 0
        ? null
        : antrean.reduce((t, i) => t + totalRubrikMentor(i.rubric_scores), 0) / antrean.length;
    return { berpoin, rata };
  }, [antrean]);

  return (
    <section
      className="mx-auto flex w-full max-w-6xl flex-col gap-5 px-4 pb-8 pt-5 lg:px-8 lg:pt-8"
      data-testid="antrean-mentor"
      aria-busy={fase === 'memuat'}
    >
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-[28px] font-extrabold leading-tight tracking-tight text-ink-900 lg:text-[34px]">
            Antrean validasi
          </h1>
          <p className="mt-1 max-w-prose text-[15px] text-ink-500">
            Penilaian anggota squad binaanmu yang menunggu keputusan. Disetujui berarti reviewer
            mendapat 15 koin (maks 5 berpoin per hari).
          </p>
        </div>
      </header>

      {hasil ? (
        <div
          className="flex items-start gap-3 rounded-card bg-surface p-4 ring-1 ring-line"
          data-testid="hasil-validasi"
          role="status"
        >
          <span
            className={`mt-0.5 grid size-8 shrink-0 place-items-center rounded-ctl ${
              hasil.decision === 'approve'
                ? 'bg-success text-success-foreground'
                : 'bg-paper text-ink-900 ring-1 ring-line'
            }`}
          >
            <Ikon nama={hasil.decision === 'approve' ? 'centang' : 'silang'} className="size-4" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="font-semibold">Keputusan tercatat</p>
            <p className="mt-0.5 text-sm text-ink-500" data-testid="pesan-hasil-mentor">
              {pesanHasilValidasi(hasil)}
            </p>
          </div>
          <button
            type="button"
            className="grid size-9 shrink-0 place-items-center rounded-ctl text-ink-500 hover:bg-paper hover:text-ink-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            onClick={() => setHasil(null)}
            aria-label="Tutup pemberitahuan"
          >
            <Ikon nama="silang" className="size-4" />
          </button>
        </div>
      ) : null}

      {fase === 'memuat' ? (
        <div className="rounded-card bg-surface p-5 text-sm text-ink-500 ring-1 ring-line">
          Memuat antrean validasi…
        </div>
      ) : fase === 'gagal' ? (
        <div className="rounded-card bg-surface p-5 ring-1 ring-line">
          <p className="font-semibold">Antrean gagal dimuat</p>
          <p className="mt-0.5 text-sm text-ink-500">
            Periksa koneksimu, lalu coba lagi. Tidak ada keputusan yang hilang.
          </p>
          <button type="button" className={`mt-3 ${TOMBOL_KONSOL}`} onClick={() => muat()}>
            Coba lagi
          </button>
        </div>
      ) : (
        <>
          <dl className="grid grid-cols-3 gap-3">
            <Angka label="Menunggu" nilai={String(antrean.length)} sorot />
            <Angka label="Masih berpoin" nilai={String(ringkas.berpoin)} />
            <Angka
              label="Rata-rata skor"
              nilai={
                ringkas.rata === null
                  ? '—'
                  : `${ringkas.rata.toLocaleString('id-ID', { maximumFractionDigits: 1 })}/${TOTAL_MAKS_MENTOR}`
              }
            />
          </dl>

          {antrean.length === 0 ? (
            <div className="flex flex-col items-center gap-2 rounded-card bg-surface px-5 py-10 text-center ring-1 ring-line">
              <span className="grid size-12 place-items-center rounded-full bg-lime-300 text-on-lime">
                <Ikon nama="centang" />
              </span>
              <p className="font-semibold">Antrean kosong</p>
              <p className="max-w-sm text-sm text-ink-500">
                Tidak ada penilaian anggota binaan yang menunggu. Penilaian baru muncul di sini
                begitu anggota squad-mu mengirimnya.
              </p>
            </div>
          ) : (
            <ul className="flex flex-col gap-2">
              {antrean.map((item) => {
                const id8 = item.id.slice(0, 8);
                const terbukaItem = terbuka === item.id;
                const catatanSah = catatan.trim() !== '';
                const total = totalRubrikMentor(item.rubric_scores);
                return (
                  <li
                    key={item.id}
                    className={`rounded-card bg-surface ring-1 ${terbukaItem ? 'ring-ink-900' : 'ring-line'}`}
                  >
                    <button
                      type="button"
                      aria-expanded={terbukaItem}
                      aria-controls={`form-${id8}`}
                      className="flex w-full items-center gap-3 rounded-card px-4 py-3 text-left transition-colors hover:bg-paper focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                      onClick={() => buka(item)}
                      data-testid={`mentor-antrean-${id8}`}
                    >
                      <span
                        aria-hidden="true"
                        className="grid size-10 shrink-0 place-items-center rounded-full bg-paper font-semibold text-ink-900 ring-1 ring-line"
                      >
                        {item.reviewer_name.slice(0, 1).toUpperCase()}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-semibold">{item.reviewer_name}</span>
                        <span className="block truncate text-sm text-ink-500">
                          {item.lesson_title}
                        </span>
                      </span>
                      <span className="hidden shrink-0 flex-col items-end gap-1 sm:flex">
                        <span className="font-num text-sm font-semibold">
                          {total}/{TOTAL_MAKS_MENTOR}
                        </span>
                        <BilahSkor nilai={total} maks={TOTAL_MAKS_MENTOR} />
                      </span>
                      <span
                        className={`hidden shrink-0 rounded-ctl px-2 py-1 text-xs font-semibold md:inline-flex ${
                          item.weighted_points > 0
                            ? 'bg-lime-300 text-on-lime'
                            : 'bg-paper text-ink-500 ring-1 ring-line'
                        }`}
                      >
                        {item.weighted_points > 0
                          ? `berpoin +${item.weighted_points}`
                          : 'di luar jatah berpoin'}
                      </span>
                      <span className="sr-only">
                        Skor {total} dari {TOTAL_MAKS_MENTOR}.{' '}
                        {terbukaItem ? 'Tutup' : 'Putuskan sekarang'}
                      </span>
                      <Ikon
                        nama="panah"
                        className={`size-4 shrink-0 text-ink-500 transition-transform ${terbukaItem ? 'rotate-90' : ''}`}
                      />
                    </button>

                    {terbukaItem ? (
                      <div
                        id={`form-${id8}`}
                        className="grid gap-5 border-t border-line px-4 py-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]"
                        data-testid={`mentor-form-${id8}`}
                      >
                        <div>
                          <p className="text-label text-ink-500">Rubrik yang dikirim reviewer</p>
                          <ul className="mt-2 flex flex-col gap-2.5">
                            {RUBRIC_KRITERIA.map((k) => {
                              const v = item.rubric_scores[k];
                              return (
                                <li key={k} className="text-sm">
                                  <div className="flex items-center justify-between gap-3">
                                    <span>{KUNCI_RUBRIK[k].label}</span>
                                    <span
                                      className="font-num font-semibold"
                                      data-testid={`rubrik-${k}`}
                                    >
                                      {typeof v === 'number' ? v : '—'}/5
                                    </span>
                                  </div>
                                  <BilahSkor nilai={typeof v === 'number' ? v : 0} maks={5} lebar />
                                </li>
                              );
                            })}
                          </ul>
                          <p className="mt-3 text-sm text-ink-500 md:hidden">
                            {item.weighted_points > 0
                              ? `Berpoin +${item.weighted_points}`
                              : 'Di luar jatah berpoin'}
                          </p>

                          {item.comment ? (
                            <figure className="mt-4 rounded-card bg-paper px-3 py-2.5 text-sm">
                              <figcaption className="text-label text-ink-500">
                                Komentar reviewer
                              </figcaption>
                              <blockquote className="mt-1">{item.comment}</blockquote>
                            </figure>
                          ) : null}
                        </div>

                        <div className="flex flex-col">
                          <label className="block text-sm font-semibold" htmlFor={`catatan-${id8}`}>
                            Catatan untuk reviewer{' '}
                            <span className="font-normal text-ink-500">
                              (wajib saat {LABEL_REJECT.toLowerCase()})
                            </span>
                          </label>
                          <textarea
                            id={`catatan-${id8}`}
                            className="mt-1.5 min-h-28 w-full rounded-card border border-input bg-surface px-3 py-2.5 text-base outline-none focus-visible:ring-2 focus-visible:ring-ring"
                            rows={4}
                            maxLength={CATATAN_MAKS_MENTOR}
                            value={catatan}
                            onChange={(e) => setCatatan(e.target.value)}
                            aria-describedby={`sisa-${id8}`}
                            data-testid="catatan-mentor"
                          />
                          <p id={`sisa-${id8}`} className="mt-1 text-right text-xs text-ink-500">
                            {catatan.length}/{CATATAN_MAKS_MENTOR}
                          </p>

                          {galat ? (
                            <p
                              className="mt-1 text-sm text-flame-600"
                              role="alert"
                              data-testid="mentor-galat"
                            >
                              {galat}
                            </p>
                          ) : null}

                          <div className="mt-2 flex flex-wrap gap-2">
                            <button
                              type="button"
                              className={TOMBOL_KONSOL}
                              disabled={mengirim !== null}
                              onClick={() => kirim(item, 'approve')}
                              data-testid={`tombol-approve-${id8}`}
                            >
                              <Ikon nama="centang" className="size-4" />
                              {mengirim === 'approve' ? 'Memproses…' : LABEL_APPROVE}
                            </button>
                            <button
                              type="button"
                              className={TOMBOL_KONSOL_KEDUA}
                              disabled={mengirim !== null || !catatanSah}
                              onClick={() => kirim(item, 'reject')}
                              data-testid={`tombol-reject-${id8}`}
                            >
                              {mengirim === 'reject' ? 'Memproses…' : LABEL_REJECT}
                            </button>
                          </div>
                          <p className="mt-2 text-xs text-ink-500">
                            Keputusan pertama final dan tidak bisa diubah setelah dikirim.
                          </p>
                        </div>
                      </div>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}
    </section>
  );
}

/** Tombol utama konsol: hitam + lime seperti Student, radius kontrol konsol. */
const TOMBOL_KONSOL =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-ctl bg-brand px-5 font-semibold text-on-brand transition-colors hover:bg-brand/85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:bg-line disabled:text-ink-500';

const TOMBOL_KONSOL_KEDUA =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-ctl bg-surface px-5 font-semibold text-ink-900 ring-1 ring-inset ring-ink-900 transition-colors hover:bg-paper focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:text-ink-500 disabled:ring-line';

function Angka({ label, nilai, sorot = false }: { label: string; nilai: string; sorot?: boolean }) {
  return (
    <div
      className={`rounded-card p-3 sm:p-4 ${sorot ? 'bg-panel text-on-panel' : 'bg-surface ring-1 ring-line'}`}
    >
      <dt
        className={`text-xs font-medium sm:text-sm ${sorot ? 'text-on-panel/75' : 'text-ink-500'}`}
      >
        {label}
      </dt>
      <dd
        className={`mt-1 font-num text-2xl font-extrabold tracking-tight sm:text-3xl ${sorot ? 'text-lime-300' : ''}`}
      >
        {nilai}
      </dd>
    </div>
  );
}

/** Bilah skor dekoratif — angkanya selalu tertulis di sebelahnya. */
function BilahSkor({
  nilai,
  maks,
  lebar = false,
}: {
  nilai: number;
  maks: number;
  lebar?: boolean;
}) {
  const persen = Math.max(0, Math.min(100, (nilai / maks) * 100));
  return (
    <span
      aria-hidden="true"
      className={`block h-1.5 overflow-hidden rounded-full bg-line ${lebar ? 'mt-1 w-full' : 'w-20'}`}
    >
      <span className="block h-full rounded-full bg-brand" style={{ width: `${persen}%` }} />
    </span>
  );
}
