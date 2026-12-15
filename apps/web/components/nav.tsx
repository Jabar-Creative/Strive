'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';

/**
 * Navigasi atas untuk ketiga grup rute.
 *
 * Kenapa client component: penanda halaman aktif butuh `usePathname()`.
 * Tanpa penanda itu pengguna tidak tahu sedang di layar mana — tidak ada
 * satu pun layar Student yang punya judul halaman sendiri.
 *
 * Tiga hal yang dijaga di sini (audit desain 15 Des):
 * - `aria-current="page"` pada tautan aktif, supaya pembaca layar ikut tahu.
 * - Target sentuh minimal 44px tinggi (`min-h-11`). Sebelumnya 18px.
 * - Di layar sempit daftar tautan MENGGULIR ke samping, bukan membungkus
 *   jadi dua-tiga baris yang mendorong konten ke bawah.
 */
export function Nav({
  links,
  aksi,
}: {
  links: ReadonlyArray<{ href: string; label: string }>;
  /** Slot kanan navigasi (mis. lonceng notifikasi N-02) — opsional. */
  aksi?: ReactNode;
}) {
  const pathname = usePathname() ?? '';

  return (
    <nav aria-label="Navigasi utama" className="border-b border-border bg-background">
      <div className="mx-auto flex max-w-5xl items-center gap-2 px-4 sm:px-6">
        <Link
          href={links[0]?.href ?? '/'}
          className="flex min-h-11 shrink-0 items-center pr-2 font-display text-lg font-extrabold tracking-tight text-indigo-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          Strive
        </Link>
        <ul className="-mb-px flex min-w-0 flex-1 items-stretch gap-1 overflow-x-auto text-sm [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {links.map((l) => {
            const aktif = pathname === l.href || pathname.startsWith(`${l.href}/`);
            return (
              <li key={l.href} className="shrink-0">
                <Link
                  aria-current={aktif ? 'page' : undefined}
                  className={
                    aktif
                      ? 'flex min-h-11 items-center border-b-2 border-indigo-600 px-2 font-semibold text-foreground focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-primary'
                      : 'flex min-h-11 items-center border-b-2 border-transparent px-2 text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-primary'
                  }
                  href={l.href}
                >
                  {l.label}
                </Link>
              </li>
            );
          })}
        </ul>
        {aksi ? (
          <div className="flex shrink-0 items-center" data-testid="nav-aksi">
            {aksi}
          </div>
        ) : null}
      </div>
    </nav>
  );
}
