import type { SVGProps } from 'react';

/**
 * Ikon garis Strive (revamp "Saku", 16 Des 2026). Ditulis sendiri sebagai
 * SVG inline: repo ini tidak punya pustaka ikon, dan enam belas ikon tidak
 * sepadan dengan satu dependensi baru. Semua dekoratif (`aria-hidden`); label
 * yang terbaca selalu ada di teks di sebelahnya.
 */
const PATHS = {
  beranda: <path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />,
  belajar: (
    <path d="M4 4.5A1.5 1.5 0 0 1 5.5 3H20v15H5.5A1.5 1.5 0 0 0 4 19.5zM4 19.5A1.5 1.5 0 0 0 5.5 21H20" />
  ),
  squad: (
    <>
      <circle cx="9" cy="8" r="3.5" />
      <path d="M2.5 20c.6-3.4 3.2-5.5 6.5-5.5s5.9 2.1 6.5 5.5" />
      <path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18 14.8c1.9.7 3.1 2.5 3.5 5.2" />
    </>
  ),
  karier: (
    <>
      <rect x="3" y="7" width="18" height="13" rx="2" />
      <path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 13h18" />
    </>
  ),
  dompet: (
    <>
      <path d="M3 7a2 2 0 0 1 2-2h13v4" />
      <rect x="3" y="7" width="18" height="13" rx="2" />
      <circle cx="16.5" cy="13.5" r="1.3" />
    </>
  ),
  klinik: (
    <>
      <path d="M12 3 4.5 6v5.5c0 4.6 3.1 8.2 7.5 9.5 4.4-1.3 7.5-4.9 7.5-9.5V6z" />
      <path d="M9 12l2.2 2.2L15.5 10" />
    </>
  ),
  mastery: (
    <>
      <circle cx="12" cy="9" r="5.5" />
      <path d="M8.5 13.5 7 21l5-2.5 5 2.5-1.5-7.5" />
    </>
  ),
  store: (
    <>
      <path d="M4 8h16l-1.2 11.2a2 2 0 0 1-2 1.8H7.2a2 2 0 0 1-2-1.8z" />
      <path d="M9 8V6.5a3 3 0 0 1 6 0V8" />
    </>
  ),
  api: (
    <path d="M12 22c4 0 7-2.7 7-6.6 0-3.3-2.2-5.6-3.6-7.2-.4 1.9-1.4 3-2.6 3.4.4-3.5-1.3-6.9-4.3-8.6.3 3.2-1.4 5.3-2.9 7.1C4.4 11.6 5 13.6 5 15.4 5 19.3 8 22 12 22z" />
  ),
  koin: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.5v9M9.5 9.5h3.7a1.8 1.8 0 0 1 0 3.5H10.8a1.8 1.8 0 0 0 0 3.5H14.5" />
    </>
  ),
  panah: <path d="M5 12h14M13 6l6 6-6 6" />,
  centang: <path d="M5 12.5 10 17.5 19 7" />,
  silang: <path d="M6 6l12 12M18 6 6 18" />,
  lonceng: (
    <>
      <path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z" />
      <path d="M10 20.5a2 2 0 0 0 4 0" />
    </>
  ),
  dokumen: (
    <>
      <path d="M6 3h8l4 4v14H6z" />
      <path d="M14 3v4h4M9 12h6M9 16h6" />
    </>
  ),
  keluar: <path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 8l-4 4 4 4M6 12h10" />,
  unggah: <path d="M12 16V4M7 9l5-5 5 5M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3" />,
  matahari: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4" />
    </>
  ),
  bulan: <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" />,
  layar: (
    <>
      <rect x="3" y="4" width="18" height="12" rx="2" />
      <path d="M8 20h8M12 16v4" />
    </>
  ),
  validasi: (
    <>
      <path d="M9 4h6v3H9z" />
      <path d="M7 5.5H5.5V21h13V5.5H17" />
      <path d="m9 14 2 2 4-4.5" />
    </>
  ),
  orang: (
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21a8 8 0 0 1 16 0" />
    </>
  ),
  grafik: <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />,
  gembok: (
    <>
      <rect x="5" y="10" width="14" height="11" rx="2" />
      <path d="M8 10V7a4 4 0 0 1 8 0v3" />
    </>
  ),
} as const;

export type NamaIkon = keyof typeof PATHS;

export function Ikon({
  nama,
  className,
  isi = false,
  ...rest
}: { nama: NamaIkon; isi?: boolean } & SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
      fill={isi ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className ?? 'size-5 shrink-0'}
      {...rest}
    >
      {PATHS[nama]}
    </svg>
  );
}
