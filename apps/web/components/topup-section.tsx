'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { ApiError, createApiClient } from '@/lib/api-client';
import {
  checkoutGagal,
  checkoutTiba,
  detikBerlalu,
  mulaiTopup,
  orderTiba,
  paketGagal,
  paketTiba,
  pilihPaket,
  type TopupState,
  urlBayarAman,
} from '@/lib/topup';
import { apiBase } from '@/lib/api-base';
import { MODE_DEMO } from '@/lib/demo';

/**
 * Seksi top-up di layar dompet — P-04 (PRD §7 E6 + §6.3).
 *
 * Komponen hanya: fetch, tick, dan memanggil transisi mesin `lib/topup`
 * (teruji unit, jam tidak pernah hidup di mesin). Checkout membuka Snap
 * HOSTED di tab baru (redirect_url) — tidak ada halaman pembayaran sendiri
 * (keputusan "beli, jangan bangun"). Setelah kembali, polling status order
 * berjalan dengan BATAS WAKTU: habis → pesan tenggang yang jelas, bukan
 * layar yang menggantung selamanya.
 */

const DETIK_POLL_ORDER = 5;

const rupiah = (idr: number) =>
  new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(idr);

export function TopupSection({ onKoinMasuk }: { onKoinMasuk?: () => void }) {
  const api = useMemo(() => createApiClient({ baseUrl: apiBase() }), []);
  // Halaman bayar demo hidup di origin web ini sendiri; di luar demo null,
  // dan `urlBayarAman` jadi identik dengan pintu Midtrans-saja yang lama.
  const originDemo = MODE_DEMO && typeof window !== 'undefined' ? window.location.origin : null;

  const [state, setState] = useState<TopupState>(mulaiTopup);
  // Kunci idempoten MILIK PERCOBAAN (PA-3): retry percobaan yang sama kunci
  // sama; memilih paket lagi/percobaan baru → kunci baru.
  const kunciRef = useRef<string | null>(null);

  useEffect(() => {
    const batal = new AbortController();
    api
      .getActivePricing({ signal: batal.signal })
      .then((res) => setState((s) => paketTiba(s, res)))
      .catch((e: unknown) => {
        if (e instanceof DOMException && e.name === 'AbortError') return;
        setState((s) => paketGagal(s, e instanceof ApiError ? e.code : 'NETWORK'));
      });
    return () => batal.abort();
  }, [api]);

  // Tick 1 detik hanya saat menunggu — memajukan hitungan batas waktu.
  useEffect(() => {
    if (state.fase !== 'menunggu') return;
    const t = setInterval(() => setState((s) => detikBerlalu(s)), 1_000);
    return () => clearInterval(t);
  }, [state.fase]);

  // Polling status order tiap 5 detik hanya saat menunggu.
  useEffect(() => {
    if (state.fase !== 'menunggu' || !state.order) return;
    const orderId = state.order.id;
    const t = setInterval(() => {
      void api
        .getOrder(orderId)
        .then((res) => setState((s) => orderTiba(s, res)))
        .catch(() => undefined); // gagal poll sesaat ≠ layar galat; tick berikut mencoba lagi
    }, DETIK_POLL_ORDER * 1_000);
    return () => clearInterval(t);
  }, [api, state.fase, state.order]);

  // Efek samping "order lunas" hidup di EFFECT, bukan di updater state:
  // memanggil setState komponen lain dari dalam updater adalah pembaruan
  // saat render — React menolaknya dan di dev menimpa pembaruan order
  // (ketemu via console error saat verifikasi browser, bukan tebakan).
  // Snap hosted dibuka SEKALI saat redirectUrl pertama tiba — efek samping
  // di effect, bukan di updater state (StrictMode menjalankan updater dua
  // kali; window.open di sana membuka dua tab — temuan audit P-04). Pengguna
  // kembali ke tab ini setelah bayar; polling yang menentukan nasib order
  // (PA-5: koin hanya dari webhook).
  const snapSudahDibukaRef = useRef(false);
  useEffect(() => {
    if (
      state.fase === 'menunggu' &&
      !snapSudahDibukaRef.current &&
      urlBayarAman(state.redirectUrl, originDemo)
    ) {
      snapSudahDibukaRef.current = true;
      window.open(state.redirectUrl, '_blank', 'noopener');
    }
  }, [state.fase, state.redirectUrl, originDemo]);

  const koinMasukRef = useRef(onKoinMasuk);
  koinMasukRef.current = onKoinMasuk;
  useEffect(() => {
    if (state.fase === 'berhasil') koinMasukRef.current?.();
  }, [state.fase]);

  const bayar = useCallback(() => {
    if (!state.terpilih) return;
    if (!kunciRef.current) kunciRef.current = crypto.randomUUID();
    setState((s) => ({ ...s, galat: null }));
    api
      .checkoutTopup(state.terpilih, kunciRef.current)
      .then((res) => setState((s) => checkoutTiba(s, res)))
      .catch((e: unknown) => {
        setState((s) => checkoutGagal(s, e instanceof ApiError ? e.code : 'NETWORK'));
      });
  }, [api, state.terpilih]);

  const pilih = useCallback((code: string) => {
    kunciRef.current = null; // percobaan baru
    setState((s) => pilihPaket(s, code));
  }, []);

  if (state.fase === 'memuat') {
    return (
      <section className="rounded-card bg-surface p-5 ring-1 ring-line" data-testid="topup-memuat">
        <p className="text-sm text-ink-500">Memuat paket top-up…</p>
      </section>
    );
  }

  if (state.fase === 'gagal') {
    return (
      <section className="rounded-card bg-surface p-5 ring-1 ring-line" data-testid="topup-gagal">
        <p className="font-medium">Paket top-up belum bisa dimuat</p>
        <p className="mt-1 text-sm text-ink-500" data-testid="topup-galat">
          {state.galat?.code === 'PRICING_NOT_CONFIGURED'
            ? 'Harga paket belum diterbitkan. Coba lagi nanti.'
            : 'Jaringan bermasalah. Muat ulang halaman untuk mencoba lagi.'}
        </p>
      </section>
    );
  }

  if (state.fase === 'menunggu' && state.order) {
    const mnt = Math.floor(state.sisaDetik / 60);
    const dtk = state.sisaDetik % 60;
    return (
      <section
        className="rounded-card bg-surface p-5 ring-1 ring-line"
        data-testid="topup-menunggu"
      >
        <p className="font-medium">Menunggu pembayaran</p>
        <p className="mt-1 text-sm text-ink-500">
          {state.order.coins.toLocaleString('id-ID')} koin · {rupiah(state.order.amountIdr)} —
          {MODE_DEMO
            ? 'selesaikan di tab bayar demo yang terbuka (tanpa uang sungguhan).'
            : 'selesaikan QRIS di tab Midtrans yang terbuka.'}
        </p>
        <p className="mt-2 font-num text-sm tabular-nums" data-testid="topup-hitungan">
          Batas waktu {mnt}:{String(dtk).padStart(2, '0')}
        </p>
        {urlBayarAman(state.redirectUrl, originDemo) ? (
          <button
            type="button"
            className="mt-2 rounded-ctl border border-line px-3 py-1.5 text-sm hover:bg-line"
            onClick={() => {
              if (urlBayarAman(state.redirectUrl, originDemo))
                window.open(state.redirectUrl, '_blank', 'noopener');
            }}
          >
            Buka halaman bayar lagi
          </button>
        ) : null}
      </section>
    );
  }

  if (state.fase === 'tenggang') {
    return (
      <section
        className="rounded-card bg-surface p-5 ring-1 ring-line"
        data-testid="topup-tenggang"
      >
        <p className="font-medium">Waktu pembayaran habis</p>
        <p className="mt-1 text-sm text-ink-500">
          Order ini berhenti dipantau. Kalau kamu belum membayarnya, order kedaluwarsa sendiri dalam
          24 jam. Kalau sudah, koin masuk otomatis lewat notifikasi pembayaran dan saldo dompet
          menyusul.
        </p>
      </section>
    );
  }

  if (state.fase === 'selesai-gagal') {
    return (
      <section
        className="rounded-card bg-surface p-5 ring-1 ring-line"
        data-testid="topup-gagal-order"
      >
        <p className="font-medium">Pembayaran tidak selesai</p>
        <p className="mt-1 text-sm text-ink-500">
          Status order: {state.statusAkhir}. Tidak ada koin yang terpotong, jadi kamu bisa mencoba
          lagi.
        </p>
      </section>
    );
  }

  if (state.fase === 'berhasil') {
    return (
      <section
        className="rounded-card bg-surface p-5 ring-1 ring-line"
        data-testid="topup-berhasil"
      >
        <p className="font-medium">Top-up berhasil</p>
        <p className="mt-1 text-sm text-ink-500">
          {(state.koinMasuk ?? 0).toLocaleString('id-ID')} koin masuk ke dompetmu.
        </p>
      </section>
    );
  }

  // fase 'siap' — pilih paket
  return (
    <section className="rounded-card bg-surface p-5 ring-1 ring-line" data-testid="topup-siap">
      <h2 className="text-lg font-bold">Isi koin</h2>
      <div className="mt-3 grid gap-2">
        {state.paket.map((p) => (
          <label
            key={p.id}
            className="flex min-h-14 cursor-pointer items-center justify-between gap-3 rounded-2xl bg-surface px-4 py-3 text-[15px] ring-1 ring-inset ring-line-strong transition-colors hover:bg-paper has-[:checked]:bg-lime-300 has-[:checked]:text-on-lime has-[:checked]:ring-2 has-[:checked]:ring-on-lime has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-primary"
          >
            <span className="flex items-center gap-2">
              <input
                type="radio"
                className="size-4 accent-brand"
                name="paket-topup"
                value={p.id}
                checked={state.terpilih === p.id}
                onChange={() => pilih(p.id)}
              />
              <span>
                <span className="font-medium">{p.name}</span> · {p.coins.toLocaleString('id-ID')}{' '}
                koin
              </span>
            </span>
            <span className="font-num font-bold">{rupiah(p.price_idr)}</span>
          </label>
        ))}
      </div>
      {state.galat ? (
        <p className="mt-2 text-sm text-flame-600" role="alert" data-testid="topup-galat-checkout">
          Pembayaran belum bisa dimulai ({state.galat.code}). Coba lagi nanti.
        </p>
      ) : null}
      <button
        type="button"
        className="mt-3 inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-brand px-6 font-semibold text-on-brand transition-colors hover:bg-brand/85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:bg-line disabled:text-ink-500"
        disabled={!state.terpilih}
        onClick={bayar}
        data-testid="tombol-bayar"
      >
        Lanjut bayar
      </button>
      <p className="mt-2 text-xs text-ink-500">
        {MODE_DEMO
          ? 'Halaman bayar demo terbuka di tab baru. Tidak ada uang sungguhan.'
          : 'Pembayaran lewat Midtrans. Halaman bayar terbuka di tab baru.'}
      </p>
    </section>
  );
}
