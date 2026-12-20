'use client';

import { useEffect, useState } from 'react';

import { KUNCI_TEMA, LABEL_TEMA, URUTAN_TEMA, bacaTema, pakaiGelap, type Tema } from '@/lib/tema';

import { Ikon, type NamaIkon } from './ikon';

const IKON: Record<Tema, NamaIkon> = { sistem: 'layar', terang: 'matahari', gelap: 'bulan' };

/**
 * Saklar mode warna: satu tombol yang berputar Sistem → Terang → Gelap.
 * Satu tombol (bukan tiga) supaya muat di bilah atas HP di samping lonceng
 * dan Keluar. Label yang terbaca pembaca layar menyebut mode SEKARANG dan
 * mode BERIKUTNYA, karena ikon saja tidak memberi tahu apa yang akan terjadi.
 */
export function SaklarTema({ className = '' }: { className?: string }) {
  // `null` sampai terpasang: localStorage tidak ada di server, dan ikon yang
  // salah sesaat lebih buruk daripada tombol kosong sesaat.
  const [tema, setTema] = useState<Tema | null>(null);

  useEffect(() => {
    let awal: Tema = 'sistem';
    try {
      awal = bacaTema(localStorage.getItem(KUNCI_TEMA));
    } catch {
      /* localStorage diblokir: tetap `sistem` */
    }
    setTema(awal);
  }, []);

  useEffect(() => {
    if (tema === null) return;
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const terapkan = () =>
      document.documentElement.classList.toggle('dark', pakaiGelap(tema, media.matches));
    terapkan();
    // Hanya `sistem` yang perlu ikut berubah saat OS berganti mode.
    if (tema !== 'sistem') return;
    media.addEventListener('change', terapkan);
    return () => media.removeEventListener('change', terapkan);
  }, [tema]);

  const berikutnya = (t: Tema) => URUTAN_TEMA[(URUTAN_TEMA.indexOf(t) + 1) % URUTAN_TEMA.length]!;

  const tekan = () => {
    if (tema === null) return;
    const baru = berikutnya(tema);
    setTema(baru);
    try {
      if (baru === 'sistem') localStorage.removeItem(KUNCI_TEMA);
      else localStorage.setItem(KUNCI_TEMA, baru);
    } catch {
      /* tidak tersimpan, tapi tetap berlaku untuk halaman ini */
    }
  };

  const sekarang = tema ?? 'sistem';
  return (
    <button
      type="button"
      onClick={tekan}
      className={`grid size-11 shrink-0 place-items-center rounded-full text-ink-500 transition-colors hover:bg-surface hover:text-ink-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${className}`}
      aria-label={`Mode warna: ${LABEL_TEMA[sekarang]}. Ganti ke ${LABEL_TEMA[berikutnya(sekarang)]}`}
      title={`Mode warna: ${LABEL_TEMA[sekarang]}`}
      data-testid="saklar-tema"
      data-tema={tema ?? undefined}
    >
      <Ikon nama={IKON[sekarang]} className={`size-5 ${tema === null ? 'opacity-0' : ''}`} />
    </button>
  );
}
