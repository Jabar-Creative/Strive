'use client';

import { useCallback, useEffect, useState } from 'react';

import { KUNCI_TEMA, bacaTema, pakaiGelap, type Tema } from './tema';

/** Event di jendela yang sama: `storage` hanya menyala untuk tab LAIN. */
const EVENT_TEMA = 'strive-tema';

/**
 * Pilihan mode warna yang dipakai bersama saklar bilah atas (halaman publik
 * dan auth) dan halaman Akun. Satu sumber, supaya dua kontrol di satu
 * halaman — atau di dua tab — tidak saling menimpa diam-diam.
 *
 * `null` sampai terpasang: localStorage tidak ada di server, dan pilihan yang
 * salah sesaat lebih buruk daripada kontrol kosong sesaat.
 */
export function useTema(): [Tema | null, (t: Tema) => void] {
  const [tema, setTemaState] = useState<Tema | null>(null);

  useEffect(() => {
    const baca = () => {
      let t: Tema = 'sistem';
      try {
        t = bacaTema(localStorage.getItem(KUNCI_TEMA));
      } catch {
        /* localStorage diblokir: tetap `sistem` */
      }
      setTemaState(t);
    };
    baca();
    const diStorage = (e: StorageEvent) => {
      if (e.key === null || e.key === KUNCI_TEMA) baca();
    };
    window.addEventListener('storage', diStorage);
    window.addEventListener(EVENT_TEMA, baca);
    return () => {
      window.removeEventListener('storage', diStorage);
      window.removeEventListener(EVENT_TEMA, baca);
    };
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

  const setTema = useCallback((baru: Tema) => {
    setTemaState(baru);
    try {
      if (baru === 'sistem') localStorage.removeItem(KUNCI_TEMA);
      else localStorage.setItem(KUNCI_TEMA, baru);
    } catch {
      /* tidak tersimpan, tapi tetap berlaku untuk halaman ini */
    }
    window.dispatchEvent(new Event(EVENT_TEMA));
  }, []);

  return [tema, setTema];
}
