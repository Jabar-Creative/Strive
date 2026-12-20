'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';

import { Ikon, type NamaIkon } from './ikon';

/**
 * Kerangka layar Student — revamp "Saku" (16 Des 2026).
 *
 * Desktop (lg+): sidebar tetap di kiri dengan SEMUA tujuan. HP: bilah atas
 * pendek + tab bar bawah lima tujuan utama; tiga sisanya (Klinik, Mastery,
 * Store) dijangkau dari layar induknya (Karier dan Dompet) dan tab induknya
 * ikut menyala saat salah satunya dibuka. Sebelumnya delapan tautan berjejer
 * di satu baris yang menggulir ke samping (audit 16 Des, P1).
 *
 * `aria-current="page"` dan target sentuh >= 44px dipertahankan dari #276.
 */
type Tujuan = {
  href: string;
  label: string;
  ikon: NamaIkon;
  /** Rute lain yang membuat tujuan ini menyala di tab bar HP. */
  juga?: readonly string[];
};

const SEMUA: readonly Tujuan[] = [
  { href: '/hub', label: 'Beranda', ikon: 'beranda' },
  { href: '/learn', label: 'Belajar', ikon: 'belajar' },
  { href: '/squad', label: 'Squad', ikon: 'squad' },
  { href: '/career', label: 'Karier', ikon: 'karier', juga: ['/clinic', '/mastery'] },
  { href: '/clinic', label: 'Klinik', ikon: 'klinik' },
  { href: '/mastery', label: 'Mastery', ikon: 'mastery' },
  { href: '/wallet', label: 'Dompet', ikon: 'dompet', juga: ['/store'] },
  { href: '/store', label: 'Store', ikon: 'store' },
];

const TAB_HP = ['/hub', '/learn', '/squad', '/career', '/wallet'];

function cocok(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function StudentShell({ aksi, children }: { aksi?: ReactNode; children: ReactNode }) {
  const pathname = usePathname() ?? '';
  const aktifSidebar = (t: Tujuan) => cocok(pathname, t.href);
  const aktifTab = (t: Tujuan) =>
    cocok(pathname, t.href) || (t.juga ?? []).some((h) => cocok(pathname, h));

  return (
    <div className="min-h-screen bg-background lg:grid lg:grid-cols-[240px_minmax(0,1fr)]">
      <aside className="hidden border-r border-line bg-surface lg:sticky lg:top-0 lg:flex lg:h-screen lg:flex-col lg:px-4 lg:py-6">
        <Link
          href="/hub"
          className="mb-6 flex min-h-11 items-center px-3 text-2xl font-extrabold tracking-tight text-ink-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          Strive
        </Link>
        <nav aria-label="Navigasi utama">
          <ul className="flex flex-col gap-1">
            {SEMUA.map((t) => {
              const aktif = aktifSidebar(t);
              return (
                <li key={t.href}>
                  <Link
                    href={t.href}
                    aria-current={aktif ? 'page' : undefined}
                    className={`flex min-h-11 items-center gap-3 rounded-2xl px-3 text-[15px] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                      aktif
                        ? 'bg-paper font-semibold text-ink-900'
                        : 'text-ink-500 hover:bg-paper hover:text-ink-900'
                    }`}
                  >
                    <span
                      className={`grid size-8 place-items-center rounded-full ${aktif ? 'bg-lime-300 text-on-lime' : ''}`}
                    >
                      <Ikon nama={t.ikon} />
                    </span>
                    {t.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      </aside>

      <div className="min-w-0">
        <header className="sticky top-0 z-30 border-b border-line bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80">
          <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-3 px-4 lg:h-16 lg:px-8">
            <Link
              href="/hub"
              className="flex min-h-11 items-center text-xl font-extrabold tracking-tight text-ink-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary lg:invisible"
            >
              Strive
            </Link>
            {aksi ? (
              <div className="flex items-center gap-2" data-testid="nav-aksi">
                {aksi}
              </div>
            ) : null}
          </div>
        </header>

        <main id="konten" data-density="student" className="pb-28 lg:pb-12">
          {children}
        </main>
      </div>

      <nav
        aria-label="Navigasi utama"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden"
      >
        <ul className="mx-auto grid max-w-lg grid-cols-5">
          {SEMUA.filter((t) => TAB_HP.includes(t.href)).map((t) => {
            const aktif = aktifTab(t);
            return (
              <li key={t.href}>
                <Link
                  href={t.href}
                  aria-current={aktif ? 'page' : undefined}
                  className={`flex min-h-16 flex-col items-center justify-center gap-1 text-xs focus-visible:outline-2 focus-visible:outline-offset-[-4px] focus-visible:outline-primary ${
                    aktif ? 'font-semibold text-ink-900' : 'text-ink-500'
                  }`}
                >
                  <span
                    className={`grid h-7 w-12 place-items-center rounded-full ${aktif ? 'bg-lime-300 text-on-lime' : ''}`}
                  >
                    <Ikon nama={t.ikon} />
                  </span>
                  {t.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}
