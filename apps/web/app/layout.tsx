import type { Metadata, Viewport } from 'next';
import { Onest } from 'next/font/google';
import './globals.css';
import { DemoBanner } from '@/components/demo-banner';
import { SKRIP_TEMA } from '@/lib/tema';

// Revamp "Saku" (16 Des 2026, keputusan fatih): SATU keluarga font, Onest,
// untuk judul, isi, dan angka. Peran dibedakan lewat ukuran dan bobot, bukan
// lewat tiga keluarga berbeda; mono sebagai "kostum teknis" dibuang (audit
// desain 16 Des). Self-host lewat next/font, `weight: 'variable'` = satu
// file untuk 400–800.
const fontOnest = Onest({
  subsets: ['latin'],
  variable: '--font-body',
  display: 'swap',
  weight: 'variable',
});

export const metadata: Metadata = {
  // Template supaya tab browser, riwayat, dan pembaca layar menyebut layar
  // yang sedang dibuka — sebelumnya SEMUA rute berjudul "Strive Academy".
  title: { default: 'Strive Academy', template: '%s · Strive Academy' },
  description:
    'Kartu belajar lima menit soal menulis akademik dan karier, cek kemiripan, dan CV ramah ATS untuk mahasiswa Indonesia.',
  openGraph: {
    title: 'Strive Academy',
    description:
      'Kartu belajar lima menit soal menulis akademik dan karier, cek kemiripan, dan CV ramah ATS untuk mahasiswa Indonesia.',
    locale: 'id_ID',
    type: 'website',
  },
};

export const viewport: Viewport = { themeColor: '#111311' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id" suppressHydrationWarning className={fontOnest.variable}>
      <head>
        {/* Sebelum dilukis, supaya mode gelap tidak berkedip putih — lib/tema.ts. */}
        <script dangerouslySetInnerHTML={{ __html: SKRIP_TEMA }} />
      </head>
      <body className="min-h-screen font-body text-body antialiased">
        <a
          href="#konten"
          className="fixed left-4 top-4 z-[60] -translate-y-24 rounded-ctl bg-brand px-4 py-2 font-semibold text-on-brand transition-transform focus:translate-y-0"
        >
          Lewati ke konten utama
        </a>
        <DemoBanner />
        {children}
      </body>
    </html>
  );
}
