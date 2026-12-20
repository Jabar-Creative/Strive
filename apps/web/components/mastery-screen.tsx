'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';

import { apiBase } from '@/lib/api-base';
import { ApiError, createApiClient } from '@/lib/api-client';
import { KepalaHalaman, WADAH_SEMPIT } from './kepala-halaman';
import {
  ASPEK_STATEMENT,
  JUMLAH_JAWABAN,
  PROGRAM,
  type Penyimpan,
  type Program,
  type SesiMastery,
  adalahDaftarTeks,
  adalahTeks,
  bacaFeedbackWawancara,
  bacaReviewStatement,
  bolehKirim,
  hapusDraf,
  jawabanTersimpan,
  labelStatus,
  menungguAi,
  muatDraf,
  pertanyaan,
  pesanGalat,
  simpanDraf,
  validasiJawaban,
  validasiStatement,
} from '@/lib/mastery';

const INTERVAL_POLL_MS = 2_500;
const BATAS_POLL_MS = 5 * 60 * 1_000;
const DRAF_STATEMENT = 'statement-baru';

type Tab = 'wawancara' | 'statement';
type Ringkas = Omit<SesiMastery, 'turns'>;

/** `localStorage` kalau ada dan bisa diakses — bisa melempar di mode privat. */
function penyimpan(): Penyimpan | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

/**
 * Layar Mastery Track — `MT-04`, PRD §7 E12.
 *
 * Janji layar: draf jawaban tersimpan otomatis (MT-6), riwayat sesi bisa
 * dibuka kembali (MT-8), setiap feedback berlabel "saran, bukan penilaian
 * resmi" (MT-5), dan biaya terlihat sebelum kirim. Keputusan uang di server.
 */
export function MasteryScreen() {
  const api = useMemo(() => createApiClient({ baseUrl: apiBase() }), []);
  const [tab, setTab] = useState<Tab>('wawancara');
  const [program, setProgram] = useState<Program>('lpdp');
  const [harga, setHarga] = useState<{ wawancara: number; statement: number } | null>(null);
  const [riwayat, setRiwayat] = useState<Ringkas[] | null>(null);
  const [sesi, setSesi] = useState<SesiMastery | null>(null);
  const [jawaban, setJawaban] = useState<string[]>(Array(JUMLAH_JAWABAN).fill(''));
  const [statement, setStatement] = useState('');
  const [kunci, setKunci] = useState<string>(() => crypto.randomUUID());
  const [sibuk, setSibuk] = useState(false);
  const [galat, setGalat] = useState<string | null>(null);
  const [kodeGalat, setKodeGalat] = useState<string | null>(null);

  const muatRiwayat = useCallback(async () => {
    try {
      const r = await api.listSesiMastery();
      setRiwayat(r.data);
    } catch {
      setRiwayat([]);
    }
  }, [api]);

  useEffect(() => {
    api
      .getActivePricing()
      .then((p) =>
        setHarga({ wawancara: p.interview_cost_coins, statement: p.statement_cost_coins }),
      )
      .catch(() => undefined);
    void muatRiwayat();
    setStatement(muatDraf(penyimpan(), DRAF_STATEMENT, adalahTeks) ?? '');
  }, [api, muatRiwayat]);

  // Polling selama AI belum menjawab — berbatas waktu, tidak menunggu selamanya.
  const idMenunggu = sesi && menungguAi(sesi.status) ? sesi.id : null;
  useEffect(() => {
    if (!idMenunggu) return;
    const mulai = Date.now();
    const t = setInterval(() => {
      if (Date.now() - mulai > BATAS_POLL_MS) {
        clearInterval(t);
        return;
      }
      api
        .getSesiMastery(idMenunggu)
        .then((baru) => {
          if (!menungguAi(baru.status)) {
            setSesi(baru);
            void muatRiwayat();
          }
        })
        .catch(() => undefined);
    }, INTERVAL_POLL_MS);
    return () => clearInterval(t);
  }, [api, idMenunggu, muatRiwayat]);

  function tampilkan(s: SesiMastery) {
    setSesi(s);
    setGalat(null);
    setKodeGalat(null);
    setKunci(crypto.randomUUID());
    if (s.kind === 'interview') {
      const tersimpan = jawabanTersimpan(s);
      const draf = muatDraf(penyimpan(), s.id, adalahDaftarTeks);
      setJawaban(
        draf ?? (tersimpan.length === JUMLAH_JAWABAN ? tersimpan : Array(JUMLAH_JAWABAN).fill('')),
      );
      setTab('wawancara');
    } else {
      setTab('statement');
    }
  }

  async function jalankan(aksi: () => Promise<SesiMastery>, sesudah?: (s: SesiMastery) => void) {
    setSibuk(true);
    setGalat(null);
    setKodeGalat(null);
    try {
      const s = await aksi();
      sesudah?.(s);
      setSesi(s);
      void muatRiwayat();
    } catch (e) {
      const code = e instanceof ApiError ? e.code : 'INTERNAL_ERROR';
      setKodeGalat(code);
      setGalat(pesanGalat(code));
    } finally {
      setSibuk(false);
    }
  }

  const mulaiWawancara = () =>
    jalankan(
      () => api.bukaWawancara(program),
      (s) => tampilkan(s),
    );

  function ubahJawaban(i: number, nilai: string) {
    const baru = jawaban.map((j, k) => (k === i ? nilai : j));
    setJawaban(baru);
    if (sesi) simpanDraf(penyimpan(), sesi.id, baru); // MT-6: setiap ketikan
  }

  const kirimJawaban = () => {
    if (!sesi) return;
    const masalah = validasiJawaban(jawaban);
    if (masalah) {
      setGalat(masalah);
      return;
    }
    void jalankan(
      () => api.kirimJawabanWawancara(sesi.id, jawaban, kunci),
      (s) => {
        hapusDraf(penyimpan(), s.id);
        setKunci(crypto.randomUUID());
      },
    );
  };

  function ubahStatement(nilai: string) {
    setStatement(nilai);
    simpanDraf(penyimpan(), DRAF_STATEMENT, nilai);
  }

  const kirimStatement = () => {
    const masalah = validasiStatement(statement);
    if (masalah) {
      setGalat(masalah);
      return;
    }
    void jalankan(
      () => api.kirimStatement(program, statement, kunci),
      () => {
        hapusDraf(penyimpan(), DRAF_STATEMENT);
        setStatement('');
        setKunci(crypto.randomUUID());
      },
    );
  };

  async function buka(id: string) {
    try {
      tampilkan(await api.getSesiMastery(id));
    } catch (e) {
      setGalat(pesanGalat(e instanceof ApiError ? e.code : 'INTERNAL_ERROR'));
    }
  }

  const sesiWawancara = sesi?.kind === 'interview' ? sesi : null;
  const sesiStatement = sesi?.kind === 'statement' ? sesi : null;

  return (
    <section className={WADAH_SEMPIT} data-testid="mastery">
      <KepalaHalaman
        judul="Mastery"
        sub="Latihan wawancara dan umpan balik personal statement untuk beasiswa."
      />

      <div
        className="inline-flex gap-1 self-start rounded-full bg-surface p-1 ring-1 ring-line"
        role="tablist"
      >
        {(['wawancara', 'statement'] as const).map((t) => (
          <button
            key={t}
            type="button"
            role="tab"
            aria-selected={tab === t}
            onClick={() => setTab(t)}
            className={`min-h-11 rounded-full px-5 text-sm font-semibold ${
              tab === t ? 'bg-brand text-lime-300' : 'text-ink-500 hover:text-ink-900'
            }`}
            data-testid={`tab-${t}`}
          >
            {t === 'wawancara' ? 'Wawancara' : 'Personal statement'}
          </button>
        ))}
      </div>

      {/* Program hanya untuk sesi BARU — disembunyikan selama satu sesi terbuka,
          supaya tidak terbaca sebagai program sesi itu. */}
      {sesi ? null : (
        <label className="block text-sm">
          <span className="text-ink-500">Program</span>
          <select
            value={program}
            onChange={(e) => setProgram(e.target.value as Program)}
            className="mt-1 block w-full rounded-ctl border border-line bg-background px-2 py-1.5"
            data-testid="mastery-program"
          >
            {PROGRAM.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
        </label>
      )}

      {tab === 'wawancara' ? (
        <div className="space-y-3 rounded-card bg-surface p-5 ring-1 ring-line">
          {!sesiWawancara ? (
            <>
              <p className="text-sm">
                Lima pertanyaan dari bank soal program ini. Membuka sesi gratis; feedback AI{' '}
                {harga ? `${harga.wawancara.toLocaleString('id-ID')} koin` : '…'}.
              </p>
              <button
                type="button"
                disabled={sibuk}
                onClick={() => void mulaiWawancara()}
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-brand px-6 font-semibold text-lime-300 transition-colors hover:bg-brand/85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:bg-line disabled:text-ink-500"
                data-testid="mulai-wawancara"
              >
                Mulai sesi
              </button>
            </>
          ) : (
            <>
              <p className="text-xs text-ink-500">
                {PROGRAM.find((p) => p.id === sesiWawancara.target)?.label ?? sesiWawancara.target}{' '}
                · {labelStatus(sesiWawancara.status)}
              </p>
              <ol className="space-y-4">
                {pertanyaan(sesiWawancara).map((q, i) => (
                  <li key={i} className="space-y-1">
                    {/* <label>, bukan <p>: tanpanya kelima textarea tidak punya nama
                        aksesibel dan pembaca layar hanya menyebut "edit teks"
                        (QA 15 Des #12). */}
                    <label htmlFor={`jawaban-${i}`} className="block text-sm font-medium">
                      {i + 1}. {q}
                    </label>
                    <textarea
                      id={`jawaban-${i}`}
                      value={jawaban[i] ?? ''}
                      onChange={(e) => ubahJawaban(i, e.target.value)}
                      readOnly={!bolehKirim(sesiWawancara.status)}
                      rows={4}
                      maxLength={3000}
                      className="w-full rounded-lg border border-line bg-background px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      data-testid={`jawaban-${i}`}
                    />
                    <FeedbackJawaban sesi={sesiWawancara} indeks={i} />
                  </li>
                ))}
              </ol>
              <RingkasanWawancara sesi={sesiWawancara} />
              {bolehKirim(sesiWawancara.status) ? (
                <div className="space-y-1">
                  <p className="text-xs text-ink-500">Draf tersimpan otomatis di perangkat ini.</p>
                  <button
                    type="button"
                    disabled={sibuk}
                    onClick={kirimJawaban}
                    className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-brand px-6 font-semibold text-lime-300 transition-colors hover:bg-brand/85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:bg-line disabled:text-ink-500"
                    data-testid="kirim-jawaban"
                  >
                    {sesiWawancara.status === 'failed' ? 'Kirim ulang' : 'Kirim untuk feedback'}
                    {harga ? ` (${harga.wawancara.toLocaleString('id-ID')} koin)` : ''}
                  </button>
                </div>
              ) : null}
              {menungguAi(sesiWawancara.status) ? (
                <p className="text-sm" data-testid="menunggu-ai">
                  ⏳ Menunggu feedback…
                </p>
              ) : null}
              {sesiWawancara.status === 'failed' ? (
                <p className="text-sm">Feedback gagal dibuat. Koin dikembalikan penuh.</p>
              ) : null}
              <button type="button" onClick={() => setSesi(null)} className="text-sm underline">
                Sesi baru
              </button>
            </>
          )}
        </div>
      ) : (
        <div className="space-y-3 rounded-card bg-surface p-5 ring-1 ring-line">
          {sesiStatement ? (
            <>
              <p className="text-xs text-ink-500">
                {PROGRAM.find((p) => p.id === sesiStatement.target)?.label ?? sesiStatement.target}{' '}
                · {labelStatus(sesiStatement.status)}
              </p>
              <p className="max-h-48 overflow-auto whitespace-pre-wrap rounded-lg border border-line px-3 py-2 text-sm">
                {jawabanTersimpan(sesiStatement)[0] ?? ''}
              </p>
              {menungguAi(sesiStatement.status) ? (
                <p className="text-sm" data-testid="menunggu-ai">
                  ⏳ Menunggu review…
                </p>
              ) : null}
              {sesiStatement.status === 'failed' ? (
                <p className="text-sm">Review gagal dibuat. Koin dikembalikan penuh.</p>
              ) : null}
              <ReviewStatement sesi={sesiStatement} />
              <button type="button" onClick={() => setSesi(null)} className="text-sm underline">
                Draf baru
              </button>
            </>
          ) : (
            <>
              <label htmlFor="draf-statement" className="sr-only">
                Draf personal statement
              </label>
              <textarea
                id="draf-statement"
                value={statement}
                onChange={(e) => ubahStatement(e.target.value)}
                rows={10}
                maxLength={10_000}
                placeholder="Tempel draf personal statement-mu di sini."
                className="w-full rounded-lg border border-line bg-background px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
                data-testid="draf-statement"
              />
              <p className="text-xs text-ink-500">
                {statement.length.toLocaleString('id-ID')} / 10.000 karakter · draf tersimpan
                otomatis
              </p>
              <button
                type="button"
                disabled={sibuk}
                onClick={kirimStatement}
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-brand px-6 font-semibold text-lime-300 transition-colors hover:bg-brand/85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:bg-line disabled:text-ink-500"
                data-testid="kirim-statement"
              >
                Minta review
                {harga ? ` (${harga.statement.toLocaleString('id-ID')} koin)` : ''}
              </button>
            </>
          )}
        </div>
      )}

      {galat ? (
        <p className="text-sm text-rose-500" role="alert" data-testid="mastery-galat">
          {galat}{' '}
          {kodeGalat === 'INSUFFICIENT_COINS' ? (
            <Link href="/wallet" className="underline">
              Isi koin
            </Link>
          ) : null}
        </p>
      ) : null}

      <div>
        <h2 className="font-display text-lg font-semibold">Riwayat sesi</h2>
        {riwayat?.length === 0 ? (
          <p className="mt-2 text-sm text-ink-500">Belum ada sesi.</p>
        ) : null}
        <ul className="mt-2 space-y-2" data-testid="mastery-riwayat">
          {riwayat?.map((r) => (
            <li
              key={r.id}
              className="flex items-center justify-between gap-3 rounded-card border border-line p-3 text-sm"
            >
              <span className="min-w-0 truncate">
                {r.kind === 'interview' ? 'Wawancara' : 'Statement'} ·{' '}
                {PROGRAM.find((p) => p.id === r.target)?.label ?? r.target} ·{' '}
                {new Date(r.created_at).toLocaleDateString('id-ID')}
              </span>
              <span className="flex shrink-0 items-center gap-2">
                <span className="rounded-full border border-line px-2 py-0.5 text-xs">
                  {labelStatus(r.status)}
                </span>
                <button
                  type="button"
                  onClick={() => void buka(r.id)}
                  className="underline"
                  data-testid="buka-sesi"
                >
                  Buka
                </button>
              </span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/** MT-5: setiap feedback berlabel saran — ditampilkan, bukan disembunyikan di FAQ. */
function LabelSaran() {
  return (
    <p className="text-xs font-medium text-flame-600" data-testid="label-saran">
      Saran, bukan penilaian resmi.
    </p>
  );
}

function FeedbackJawaban({ sesi, indeks }: { sesi: SesiMastery; indeks: number }) {
  const f = sesi.status === 'ai_reviewed' ? bacaFeedbackWawancara(sesi.feedback) : null;
  const fb = f?.per_jawaban[indeks];
  if (!fb) return null;
  return (
    <div
      className="rounded-lg border border-line px-3 py-2 text-sm"
      data-testid={`feedback-${indeks}`}
    >
      <p className="font-medium">Kekuatan</p>
      <ul className="ml-4 list-disc">
        {fb.kekuatan.map((x, i) => (
          <li key={i}>{x}</li>
        ))}
      </ul>
      <p className="mt-1 font-medium">Perbaikan</p>
      <ul className="ml-4 list-disc">
        {fb.perbaikan.map((x, i) => (
          <li key={i}>{x}</li>
        ))}
      </ul>
    </div>
  );
}

function RingkasanWawancara({ sesi }: { sesi: SesiMastery }) {
  const f = sesi.status === 'ai_reviewed' ? bacaFeedbackWawancara(sesi.feedback) : null;
  if (!f) return null;
  return (
    <div className="space-y-1">
      <LabelSaran />
      {f.ringkasan ? <p className="text-sm">{f.ringkasan}</p> : null}
    </div>
  );
}

function ReviewStatement({ sesi }: { sesi: SesiMastery }) {
  const r = sesi.status === 'ai_reviewed' ? bacaReviewStatement(sesi.feedback) : null;
  if (!r) return null;
  return (
    <div className="space-y-3" data-testid="review-statement">
      <LabelSaran />
      {ASPEK_STATEMENT.map(({ kunci, label }) => (
        <div key={kunci} className="rounded-lg border border-line px-3 py-2 text-sm">
          <p className="font-medium">{label}</p>
          {r[kunci].catatan ? <p>{r[kunci].catatan}</p> : null}
          <ul className="ml-4 list-disc">
            {r[kunci].saran.map((x, i) => (
              <li key={i}>{x}</li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}
