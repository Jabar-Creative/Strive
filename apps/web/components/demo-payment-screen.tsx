'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useMemo, useState } from 'react';

import { apiBase } from '@/lib/api-base';
import { ApiError, createApiClient } from '@/lib/api-client';
import { MODE_DEMO } from '@/lib/demo';

type Fase = 'memuat' | 'siap' | 'memproses' | 'selesai' | 'gagal';

const rupiah = (idr: number) =>
  new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(idr);

/**
 * Pengganti halaman Snap Midtrans di MODE DEMO.
 *
 * Halaman ini TIDAK menambah koin. Ia hanya meminta API melunasi order
 * lewat jalur webhook bertanda tangan (`DemoPaymentService`); jumlahnya dari
 * baris order di server. Tab dompet yang membukanya tetap mem-poll status
 * order seperti dengan Midtrans asli (PA-5), jadi kembali ke tab itu
 * menampilkan hasilnya.
 */
export function DemoPaymentScreen() {
  return (
    <Suspense fallback={<p className="p-6 text-sm text-ink-500">Memuat…</p>}>
      <Isi />
    </Suspense>
  );
}

function Isi() {
  const orderId = useSearchParams().get('order');
  const api = useMemo(() => createApiClient({ baseUrl: apiBase() }), []);
  const [fase, setFase] = useState<Fase>('memuat');
  const [order, setOrder] = useState<{ coins: number; amount_idr: number; status: string } | null>(
    null,
  );
  const [pesan, setPesan] = useState<string | null>(null);

  useEffect(() => {
    if (!orderId) {
      setFase('gagal');
      setPesan('Tautan bayar tidak memuat order.');
      return;
    }
    const c = new AbortController();
    api
      .getOrder(orderId, { signal: c.signal })
      .then((o) => {
        setOrder({ coins: o.coins, amount_idr: o.amount_idr, status: o.status });
        setFase(o.status === 'pending' ? 'siap' : 'selesai');
      })
      .catch((e: unknown) => {
        if (c.signal.aborted) return;
        setFase('gagal');
        setPesan(
          e instanceof ApiError && e.code === 'NOT_FOUND'
            ? 'Order tidak ditemukan.'
            : 'Gagal memuat order.',
        );
      });
    return () => c.abort();
  }, [api, orderId]);

  async function pilih(outcome: 'settlement' | 'deny') {
    if (!orderId) return;
    setFase('memproses');
    try {
      const r = await api.selesaikanBayarDemo(orderId, outcome);
      setOrder((o) => (o ? { ...o, status: r.status } : o));
      setFase('selesai');
    } catch (e) {
      setFase('gagal');
      setPesan(e instanceof ApiError ? `Gagal (${e.code}).` : 'Gagal menghubungi server.');
    }
  }

  return (
    <section className="mx-auto max-w-md p-6" data-testid="bayar-demo">
      <h1 className="font-display text-2xl font-bold">Bayar (demo)</h1>
      {!MODE_DEMO ? (
        <p className="mt-2 text-sm text-ink-500">Halaman ini hanya tersedia di mode demo.</p>
      ) : null}

      {fase === 'memuat' ? <p className="mt-4 text-sm text-ink-500">Memuat order…</p> : null}

      {order ? (
        <div className="mt-4 rounded-card bg-surface p-5 ring-1 ring-line">
          <p className="text-sm text-ink-500">Top-up</p>
          <p className="font-medium" data-testid="bayar-demo-ringkasan">
            {order.coins.toLocaleString('id-ID')} koin · {rupiah(order.amount_idr)}
          </p>
          <p className="mt-1 text-xs text-ink-500">
            Tidak ada uang sungguhan. Menekan “Bayar” mensimulasikan notifikasi pembayaran sukses.
          </p>
        </div>
      ) : null}

      {fase === 'siap' || fase === 'memproses' ? (
        <div className="mt-4 flex gap-2">
          <button
            type="button"
            disabled={fase === 'memproses'}
            onClick={() => void pilih('settlement')}
            className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-brand px-6 font-semibold text-on-brand transition-colors hover:bg-brand/85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:bg-line disabled:text-ink-500"
            data-testid="bayar-demo-sukses"
          >
            Bayar (demo)
          </button>
          <button
            type="button"
            disabled={fase === 'memproses'}
            onClick={() => void pilih('deny')}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-surface px-5 text-sm font-semibold text-ink-900 ring-1 ring-inset ring-ink-900 transition-colors hover:bg-paper focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:text-ink-500 disabled:ring-line"
            data-testid="bayar-demo-gagal"
          >
            Gagalkan
          </button>
        </div>
      ) : null}

      {fase === 'selesai' && order ? (
        <p className="mt-4 text-sm" data-testid="bayar-demo-hasil">
          {order.status === 'paid'
            ? 'Pembayaran demo berhasil. Koin sudah masuk.'
            : `Status order: ${order.status}. Tidak ada koin yang berpindah.`}
        </p>
      ) : null}

      {fase === 'gagal' && pesan ? (
        <p className="mt-4 text-sm text-rose-500" role="alert">
          {pesan}
        </p>
      ) : null}

      <Link href="/wallet" className="mt-6 inline-block text-sm underline">
        Kembali ke dompet
      </Link>
    </section>
  );
}
