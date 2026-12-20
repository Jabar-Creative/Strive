import { headers } from 'next/headers';

import { Nav } from '@/components/nav';
import { HEADER_PERAN } from '@/lib/console-guard';

const LINKS = [
  { href: '/mentor', label: 'Antrean validasi' },
  { href: '/admin', label: 'Superadmin' },
] as const;

/**
 * Layout (console) — profil kepadatan "Console": radius 8px, tanpa maskot,
 * tanpa animasi perayaan (docs/PRD.md §14.3).
 * `data-density="console"` mengaktifkan `--r-card`/`--r-ctl`/`--t-base`/
 * `--t-cel` versi Console dari app/globals.css untuk seluruh turunan
 * elemen ini (lihat komentar profil kepadatan di globals.css).
 * Mentor dan Superadmin adalah DUA peran berbeda: guard memeriksa peran yang
 * tepat, bukan "minimal" — docs/PRD.md §2.3.
 */
export default async function ConsoleLayout({ children }: { children: React.ReactNode }) {
  // Superadmin melihat kedua tautan; mentor hanya antreannya, karena /admin
  // akan menolaknya (403). Peran dari middleware, yang sudah memutuskan akses.
  const peran = (await headers()).get(HEADER_PERAN);
  const links = peran === 'superadmin' ? LINKS : LINKS.filter((l) => l.href !== '/admin');
  return (
    <main id="konten" data-density="console">
      <Nav links={links} />
      {children}
    </main>
  );
}
