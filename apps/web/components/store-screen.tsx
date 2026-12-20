'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { ApiError, createApiClient } from '@/lib/api-client';
import {
  beliGagal,
  beliTiba,
  itemsGagal,
  itemsTiba,
  labelJenisStore,
  mulaiBeli,
  mulaiStore,
  unduhGagal,
  type StoreState,
} from '@/lib/store-screen';
import { apiBase } from '@/lib/api-base';
import { Ikon } from './ikon';
import { KepalaHalaman, WADAH } from './kepala-halaman';

/**
 * Etalase Strive Store — ST-02 (PRD §7 E14). Komponen hanya fetch + buka URL;
 * seluruh keputusan tampilan ada di mesin `lib/store-screen` (teruji unit).
 * Unduhan membuka signed URL 15 menit dari server (SR-5) — `asset_key`
 * tidak pernah sampai ke klien.
 */

export function StoreScreen() {
  const api = useMemo(() => createApiClient({ baseUrl: apiBase() }), []);

  const [state, setState] = useState<StoreState>(mulaiStore);
  const kunciRef = useRef<string | null>(null);

  useEffect(() => {
    const batal = new AbortController();
    api
      .listStoreItems({ signal: batal.signal })
      .then((items) => setState(itemsTiba(items)))
      .catch((e: unknown) => {
        if (e instanceof DOMException && e.name === 'AbortError') return;
        setState(itemsGagal(e instanceof ApiError ? e.code : 'NETWORK'));
      });
    return () => batal.abort();
  }, [api]);

  const beli = useCallback(
    (itemId: string) => {
      if (!kunciRef.current) kunciRef.current = crypto.randomUUID();
      setState((s) => mulaiBeli(s, itemId));
      api
        .purchaseStoreItem(itemId, kunciRef.current)
        .then((res) => setState((s) => beliTiba(s, itemId, res)))
        .catch((e: unknown) => {
          const kode = e instanceof ApiError ? e.code : 'NETWORK';
          setState((s) => beliGagal(s, itemId, kode, kode === 'ALREADY_PURCHASED'));
        });
    },
    [api],
  );

  const unduh = useCallback(
    (purchaseId: string) => {
      // Buka jendela SEBELUM fetch (aktifasi pengguna): popup blocker memakai
      // klik sebagai izin, dan fetch yang menunggu signed URL bisa lebih lama
      // dari usia izin itu. Jendela diarahkan belakangan.
      const jendela = window.open('', '_blank');
      // Putus rantai opener REKAN jendela about:blank: setelah dinavigasi
      // cross-origin ke host storage, konten sana tidak boleh bisa menavigasi
      // tab ini (reverse tabnabbing — temuan audit ST-02). Handle tetap terpakai.
      if (jendela) jendela.opener = null;
      api
        .storeDownload(purchaseId)
        .then((res) => {
          if (jendela) jendela.location.href = res.url;
          else window.open(res.url, '_blank', 'noopener'); // pemblokir popup: cadangan
        })
        .catch((e: unknown) => {
          jendela?.close();
          setState((s) => unduhGagal(s, e instanceof ApiError ? e.code : 'NETWORK'));
        });
    },
    [api],
  );

  if (state.fase === 'memuat') return <Pesan teks="Memuat etalase…" />;
  if (state.fase === 'gagal')
    return (
      <Pesan
        teks={
          state.galat?.code === 'UNAUTHENTICATED'
            ? 'Masuk dulu untuk melihat etalase.'
            : 'Etalase gagal dimuat. Muat ulang halaman untuk mencoba lagi.'
        }
      />
    );

  return (
    <div className={WADAH} data-testid="etalase">
      <KepalaHalaman
        judul="Store"
        sub="Tukar koin dengan template dan aset yang bisa langsung diunduh."
        aksi={
          state.saldo !== null ? (
            <p
              className="inline-flex min-h-11 items-center gap-2 rounded-full bg-coin-500/20 px-4 font-semibold"
              data-testid="store-saldo"
            >
              <Ikon nama="koin" className="size-4 text-coin-700" />
              Saldo kamu <span className="font-num">
                {state.saldo.toLocaleString('id-ID')}
              </span>{' '}
              koin
            </p>
          ) : null
        }
      />

      {state.galat ? (
        <p
          className="rounded-2xl bg-coin-500/20 px-4 py-3 text-sm"
          role="alert"
          data-testid="store-galat"
        >
          {state.galat.code === 'INSUFFICIENT_COINS'
            ? 'Koin belum cukup. Isi lewat Dompet, atau kumpulkan dari lesson.'
            : `Pembelian belum bisa diproses (${state.galat.code}). Coba lagi sebentar.`}
        </p>
      ) : null}
      {state.unduhGagal ? (
        <p className="rounded-card bg-surface ring-1 ring-line p-3 text-sm" role="alert">
          Unduhan belum bisa dibuka ({state.unduhGagal}). Coba lagi; tautannya berlaku 15 menit.
        </p>
      ) : null}

      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {state.items.map((i) => (
          <li
            key={i.id}
            className="flex flex-col rounded-card bg-surface p-5 ring-1 ring-line"
            data-testid={`item-${i.slug}`}
          >
            <p className="inline-flex self-start rounded-full bg-paper px-2.5 py-0.5 text-xs font-semibold text-ink-500">
              {labelJenisStore[i.kind]}
            </p>
            <h2 className="mt-3 text-lg font-bold leading-snug">{i.title}</h2>
            <p
              className="mt-2 font-num text-2xl font-extrabold tracking-tight"
              data-testid={`harga-${i.slug}`}
            >
              {i.price_coins.toLocaleString('id-ID')}{' '}
              <span className="text-base font-semibold text-ink-500">koin</span>
            </p>
            {!i.owned && state.saldo !== null && state.saldo < i.price_coins ? (
              <p className="mt-1 text-sm text-ink-500">
                Kurang{' '}
                <span className="font-num">
                  {(i.price_coins - state.saldo).toLocaleString('id-ID')}
                </span>{' '}
                koin
              </p>
            ) : null}
            <div className="mt-auto pt-4">
              {i.owned ? (
                <button
                  type="button"
                  className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-surface px-5 text-sm font-semibold text-ink-900 ring-1 ring-inset ring-ink-900 transition-colors hover:bg-paper focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:text-ink-500 disabled:ring-line"
                  onClick={() => i.purchase_id && unduh(i.purchase_id)}
                  data-testid={`unduh-${i.slug}`}
                >
                  Unduh
                </button>
              ) : (
                <button
                  type="button"
                  className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-brand px-5 text-sm font-semibold text-on-brand transition-colors hover:bg-brand/85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:bg-line disabled:text-ink-500"
                  disabled={state.sedangBeli !== null}
                  onClick={() => {
                    kunciRef.current = null; // percobaan baru
                    beli(i.id);
                  }}
                  data-testid={`beli-${i.slug}`}
                >
                  {state.sedangBeli === i.id ? 'Membeli…' : 'Beli'}
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>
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
