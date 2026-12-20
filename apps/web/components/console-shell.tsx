'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';

import { Ikon, type NamaIkon } from './ikon';

/**
 * Kerangka konsol (mentor + superadmin) — revamp "Saku", 20 Des 2026.
 *
 * Bahasa visualnya sama dengan kerangka Student (sidebar kiri di desktop,
 * bilah atas di HP, lime = penanda aktif), supaya konsol tidak terasa seperti
 * produk lain. Yang berbeda hanya kepadatan: radius 8px dan tanpa animasi
 * perayaan, dari `data-density="console"` (PRD §14.3). Sebelumnya konsol
 * memakai `Nav` bertab polos — sisa sebelum revamp, cuma warnanya diganti.
 *
 * Tautan /admin hanya ditawarkan ke superadmin (`denganAdmin`): mentor
 * akan ditolak 403 di sana. Itu kenyamanan, bukan keamanan — gerbang peran
 * tetap middleware dan API (Mentor dan Superadmin dua peran berbeda, PRD §2.3).
 */
type Tujuan = { href: string; label: string; ikon: NamaIkon; sub: string };

const TUJUAN: readonly Tujuan[] = [
  { href: '/mentor', label: 'Antrean validasi', ikon: 'validasi', sub: 'Mentor' },
  { href: '/admin', label: 'Ringkasan', ikon: 'grafik', sub: 'Superadmin' },
];

function cocok(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function ConsoleShell({
  aksi,
  denganAdmin = false,
  children,
}: {
  aksi?: ReactNode;
  denganAdmin?: boolean;
  children: ReactNode;
}) {
  const pathname = usePathname() ?? '';
  const tujuan = denganAdmin ? TUJUAN : TUJUAN.filter((t) => t.href !== '/admin');

  return (
    <div className="min-h-screen bg-background lg:grid lg:grid-cols-[232px_minmax(0,1fr)]">
      <aside className="hidden border-r border-line bg-surface lg:sticky lg:top-0 lg:flex lg:h-screen lg:flex-col lg:px-3 lg:py-6">
        <div className="mb-6 flex items-center gap-2 px-3">
          <span className="text-2xl font-extrabold tracking-tight text-ink-900">Strive</span>
          <span className="rounded-ctl bg-panel px-1.5 py-0.5 text-xs font-semibold text-lime-300">
            Konsol
          </span>
        </div>
        <nav aria-label="Navigasi konsol">
          <ul className="flex flex-col gap-1">
            {tujuan.map((t) => {
              const aktif = cocok(pathname, t.href);
              return (
                <li key={t.href}>
                  <Link
                    href={t.href}
                    aria-current={aktif ? 'page' : undefined}
                    className={`flex min-h-12 items-center gap-3 rounded-card px-3 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                      aktif
                        ? 'bg-paper text-ink-900'
                        : 'text-ink-500 hover:bg-paper hover:text-ink-900'
                    }`}
                  >
                    <span
                      className={`grid size-8 shrink-0 place-items-center rounded-ctl ${aktif ? 'bg-lime-300 text-on-lime' : ''}`}
                    >
                      <Ikon nama={t.ikon} />
                    </span>
                    <span className="flex flex-col leading-tight">
                      <span className={`text-[15px] ${aktif ? 'font-semibold' : ''}`}>
                        {t.label}
                      </span>
                      <span className="text-xs text-ink-500">{t.sub}</span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      </aside>

      <div className="min-w-0">
        <header className="sticky top-0 z-30 border-b border-line bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80">
          <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-3 px-4 lg:h-16 lg:px-8">
            <span className="flex items-center gap-2 lg:invisible">
              <span className="text-xl font-extrabold tracking-tight text-ink-900">Strive</span>
              <span className="rounded-ctl bg-panel px-1.5 py-0.5 text-xs font-semibold text-lime-300">
                Konsol
              </span>
            </span>
            {aksi ? (
              <div className="flex items-center gap-1" data-testid="nav-aksi">
                {aksi}
              </div>
            ) : null}
          </div>
          {/* HP: tujuan sebagai tab di bawah bilah atas. */}
          <nav aria-label="Navigasi konsol" className="border-t border-line lg:hidden">
            <ul className="mx-auto grid max-w-6xl auto-cols-fr grid-flow-col px-2">
              {tujuan.map((t) => {
                const aktif = cocok(pathname, t.href);
                return (
                  <li key={t.href}>
                    <Link
                      href={t.href}
                      aria-current={aktif ? 'page' : undefined}
                      className={`flex min-h-11 items-center justify-center gap-2 border-b-2 text-sm focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-primary ${
                        aktif
                          ? 'border-ink-900 font-semibold text-ink-900'
                          : 'border-transparent text-ink-500'
                      }`}
                    >
                      <Ikon nama={t.ikon} className="size-4 shrink-0" />
                      {t.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
        </header>

        <main id="konten" data-density="console" className="pb-12">
          {children}
        </main>
      </div>
    </div>
  );
}
