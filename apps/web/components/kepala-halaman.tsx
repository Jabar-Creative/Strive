import type { ReactNode } from 'react';

/**
 * Judul layar Student — revamp "Saku". Setiap layar punya SATU h1 yang
 * terlihat (audit 16 Des: sebagian besar layar tidak punya h1 sama sekali,
 * hanya label kecil huruf kapital). Tanpa eyebrow di atas judul.
 */
export function KepalaHalaman({
  judul,
  sub,
  aksi,
}: {
  judul: string;
  sub?: ReactNode;
  aksi?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <h1 className="text-[28px] font-extrabold leading-tight tracking-tight text-ink-900 lg:text-[34px]">
          {judul}
        </h1>
        {sub ? <p className="mt-1 max-w-prose text-[15px] text-ink-500">{sub}</p> : null}
      </div>
      {aksi ? <div className="flex shrink-0 items-center gap-2">{aksi}</div> : null}
    </div>
  );
}

/** Kartu putih di atas latar paper — wadah dasar semua layar Student. */
export const KARTU = 'rounded-card bg-surface p-5 ring-1 ring-line';

/** Wadah halaman: lebar penuh di HP, kolom terbaca di desktop. */
export const WADAH = 'mx-auto flex w-full max-w-5xl flex-col gap-5 px-4 pb-8 pt-5 lg:px-8 lg:pt-8';

/** Tombol utama: hitam dengan teks lime, pil, tinggi 48px. */
export const TOMBOL_UTAMA =
  'inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-brand px-6 font-semibold text-lime-300 transition-colors hover:bg-brand/85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:bg-line disabled:text-ink-500';

/** Tombol kedua: garis hitam tipis. */
export const TOMBOL_KEDUA =
  'inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-surface px-6 font-semibold text-ink-900 ring-1 ring-inset ring-ink-900 transition-colors hover:bg-paper focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:text-ink-500 disabled:ring-line';

/** Wadah untuk layar satu kolom (formulir, alat): lebih sempit supaya baris tetap terbaca. */
export const WADAH_SEMPIT =
  'mx-auto flex w-full max-w-3xl flex-col gap-5 px-4 pb-8 pt-5 lg:px-8 lg:pt-8';
