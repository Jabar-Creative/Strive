'use client';

import { LABEL_TEMA, URUTAN_TEMA, type Tema } from '@/lib/tema';
import { useTema } from '@/lib/use-tema';

import { Ikon, type NamaIkon } from './ikon';

const IKON: Record<Tema, NamaIkon> = { sistem: 'layar', terang: 'matahari', gelap: 'bulan' };

/**
 * Saklar mode warna: satu tombol yang berputar Sistem → Terang → Gelap.
 * Dipakai di bilah atas halaman publik dan auth. Setelah masuk, pengaturan
 * yang sama (dengan tiga pilihan terlihat) ada di halaman Akun (/akun);
 * keduanya berbagi `useTema`. Label yang terbaca pembaca layar menyebut mode SEKARANG dan
 * mode BERIKUTNYA, karena ikon saja tidak memberi tahu apa yang akan terjadi.
 */
export function SaklarTema({ className = '' }: { className?: string }) {
  const [tema, setTema] = useTema();

  const berikutnya = (t: Tema) => URUTAN_TEMA[(URUTAN_TEMA.indexOf(t) + 1) % URUTAN_TEMA.length]!;

  const tekan = () => {
    if (tema !== null) setTema(berikutnya(tema));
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
