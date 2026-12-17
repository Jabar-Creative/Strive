'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { ApiError, createApiClient } from '@/lib/api-client';
import {
  KUNCI_BAGIAN,
  LABEL_BAGIAN,
  TEMPLATE_CONTOH,
  bukaRiwayat,
  isiBagian,
  jalanGagal,
  jalanTiba,
  labGagal,
  labSiap,
  mulaiJalan,
  mulaiLab,
  muatDariRiwayat,
  pakaiTemplate,
  pesanGalat,
  type LabState,
} from '@/lib/prompt-lab';
import { apiBase } from '@/lib/api-base';

/**
 * Layar Prompt Lab — PL-01 + PL-02 (Dev B), PRD §7 E13. Formulir 5 bagian,
 * 3 template contoh (PL-5), jalankan sinkron (⚡ kunci idempoten milik
 * percobaan), riwayat berpasangan prompt+hasil yang bisa dibuka (PL-6),
 * jalankan-ulang dari riwayat. Output dirender TEKS POLOS (interpolasi JSX —
 * tanpa dangerouslySetInnerHTML; isi keluaran LLM sepenuhnya dipengaruhi
 * input pengguna; catatan audit #239).
 */
export function PromptLabScreen() {
  const api = useMemo(() => createApiClient({ baseUrl: apiBase() }), []);

  const [state, setState] = useState<LabState>(mulaiLab);
  const kunciRef = useRef<string | null>(null);

  useEffect(() => {
    const batal = new AbortController();
    Promise.all([
      api.getActivePricing({ signal: batal.signal }),
      api.promptLabHistory({ signal: batal.signal }),
    ])
      .then(([harga, riwayat]) =>
        setState((s) => labSiap(s, harga.prompt_run_cost_coins, riwayat.data)),
      )
      .catch(() => setState(labGagal('NETWORK')));
    return () => batal.abort();
  }, [api]);

  const jalankan = useCallback(() => {
    if (!kunciRef.current) kunciRef.current = crypto.randomUUID();
    setState((s) => mulaiJalan(s));
    api
      .runPromptLab(state.form, kunciRef.current)
      .then((res) => setState((s) => jalanTiba(s, res)))
      .catch((e: unknown) =>
        setState((s) => jalanGagal(s, e instanceof ApiError ? e.code : 'NETWORK')),
      )
      .finally(() => {
        kunciRef.current = null; // run berikut = percobaan baru
      });
  }, [api, state.form]);

  if (state.fase === 'memuat') return <Pesan teks="Memuat Prompt Lab…" />;
  if (state.fase === 'gagal')
    return <Pesan teks="Prompt Lab gagal dimuat. Muat ulang halaman untuk mencoba lagi." />;

  return (
    <div className="flex w-full flex-col gap-4" data-testid="prompt-lab">
      <header>
        <h2 className="text-xl font-bold">Prompt Lab</h2>
        <p className="mt-1 text-sm text-ink-500">
          Latih menyusun prompt terstruktur. {state.biaya ?? 20} koin per run.
          {state.saldo !== null ? ` Saldo kamu ${state.saldo.toLocaleString('id-ID')} koin.` : ''}
        </p>
      </header>

      <section className="rounded-card bg-surface p-5 ring-1 ring-line">
        <p className="font-medium">Template contoh</p>
        <p className="mt-1 text-sm text-ink-500">
          Salin satu, ubah sesukamu, lalu jalankan. Salinannya jadi milikmu.
        </p>
        <div className="mt-2 flex flex-col gap-2">
          {TEMPLATE_CONTOH.map((t, i) => (
            <button
              key={t.nama}
              type="button"
              className="rounded-ctl border border-line px-3 py-2 text-left text-sm hover:bg-line"
              onClick={() => setState((s) => pakaiTemplate(s, t))}
              data-testid={`template-${i}`}
            >
              {t.nama}
            </button>
          ))}
        </div>
      </section>

      <section className="rounded-card bg-surface p-5 ring-1 ring-line">
        {KUNCI_BAGIAN.map((k) => (
          <div key={k} className="mb-3 last:mb-0">
            <label className="text-sm font-medium" htmlFor={`bagian-${k}`}>
              {LABEL_BAGIAN[k].label}
              <span className="ml-1 font-normal text-ink-500">· {LABEL_BAGIAN[k].bantu}</span>
            </label>
            <textarea
              id={`bagian-${k}`}
              className="mt-1 w-full rounded-2xl border border-input bg-surface px-4 py-3 text-base outline-none focus-visible:ring-2 focus-visible:ring-ring"
              rows={k === 'context' || k === 'constraints' ? 3 : 2}
              maxLength={2000}
              value={state.form[k]}
              onChange={(e) => setState((s) => isiBagian(s, k, e.target.value))}
              data-testid={`bagian-${k}`}
            />
          </div>
        ))}

        {state.galat ? (
          <p className="mt-2 text-sm text-flame-600" role="alert" data-testid="lab-galat">
            {pesanGalat(state.galat.code, state.biaya)}
          </p>
        ) : null}

        <button
          type="button"
          className="mt-3 inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-brand px-6 font-semibold text-lime-300 transition-colors hover:bg-brand/85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:bg-line disabled:text-ink-500"
          disabled={state.sedangJalan || KUNCI_BAGIAN.some((k) => state.form[k].trim() === '')}
          onClick={jalankan}
          data-testid="tombol-jalankan"
        >
          {state.sedangJalan ? 'Menjalankan…' : `Jalankan (${state.biaya ?? 20} koin)`}
        </button>
      </section>

      {state.hasil ? (
        <section className="rounded-card bg-surface p-5 ring-1 ring-line" data-testid="hasil-run">
          <p className="font-medium">Hasil</p>
          <p className="mt-2 whitespace-pre-wrap text-sm">{state.hasil.output}</p>
        </section>
      ) : null}

      <section className="rounded-card bg-surface p-5 ring-1 ring-line" data-testid="riwayat-lab">
        <p className="font-medium">Riwayat</p>
        {state.riwayat.length === 0 ? (
          <p className="mt-2 text-sm text-ink-500">
            Belum ada run. Susun prompt pertamamu di atas.
          </p>
        ) : (
          <ul className="mt-2 flex flex-col gap-2">
            {state.riwayat.map((r) => {
              const terbuka = state.riwayatTerbuka === r.id;
              return (
                <li key={r.id} className="rounded-ctl border border-line">
                  <button
                    type="button"
                    aria-expanded={terbuka}
                    className="w-full rounded-ctl px-3 py-2 text-left text-sm hover:bg-line"
                    onClick={() => setState((s) => bukaRiwayat(s, r.id))}
                    data-testid={`riwayat-${r.id.slice(0, 8)}`}
                  >
                    <span className="block font-medium">
                      {(r.structure.task ?? '').slice(0, 60)}
                    </span>
                    <span className="mt-0.5 block text-label text-ink-500">
                      {new Intl.DateTimeFormat('id-ID', {
                        dateStyle: 'medium',
                        timeStyle: 'short',
                      }).format(new Date(r.created_at))}{' '}
                      · {terbuka ? 'tutup' : 'lihat pasangan prompt + hasil'}
                    </span>
                  </button>
                  {terbuka ? (
                    <div
                      className="border-t border-line px-3 py-2"
                      data-testid={`pasangan-${r.id.slice(0, 8)}`}
                    >
                      <p className="text-label text-ink-500">Prompt</p>
                      <dl className="mt-1 flex flex-col gap-1.5">
                        {KUNCI_BAGIAN.map((k) => (
                          <div key={k}>
                            <dt className="text-label text-ink-500">{LABEL_BAGIAN[k].label}</dt>
                            <dd className="whitespace-pre-wrap text-sm">{r.structure[k] ?? ''}</dd>
                          </div>
                        ))}
                      </dl>
                      <p className="mt-3 text-label text-ink-500">Hasil</p>
                      <p className="mt-1 whitespace-pre-wrap text-sm">{r.output ?? ''}</p>
                      <button
                        type="button"
                        className="mt-3 inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-surface px-5 text-sm font-semibold text-ink-900 ring-1 ring-inset ring-ink-900 transition-colors hover:bg-paper focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:text-ink-500 disabled:ring-line"
                        onClick={() => setState((s) => muatDariRiwayat(s, r))}
                        data-testid={`salin-${r.id.slice(0, 8)}`}
                      >
                        Salin ke formulir
                      </button>
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}

function Pesan({ teks }: { teks: string }) {
  return (
    <div className="mx-auto w-full max-w-md px-4 py-10 text-center text-sm text-ink-500">
      {teks}
    </div>
  );
}
