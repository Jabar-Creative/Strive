import { headers } from 'next/headers';

import { ConsoleShell } from '@/components/console-shell';
import { SaklarTema } from '@/components/saklar-tema';
import { TombolKeluar } from '@/components/tombol-keluar';
import { HEADER_PERAN } from '@/lib/console-guard';

/**
 * Layout (console) — profil kepadatan "Console": radius 8px, tanpa maskot,
 * tanpa animasi perayaan (docs/PRD.md §14.3). `data-density="console"`
 * dipasang di `<main>` kerangka (components/console-shell.tsx).
 * Mentor dan Superadmin adalah DUA peran berbeda: guard memeriksa peran yang
 * tepat, bukan "minimal" — docs/PRD.md §2.3.
 */
export default async function ConsoleLayout({ children }: { children: React.ReactNode }) {
  // Superadmin melihat kedua tujuan; mentor hanya antreannya, karena /admin
  // akan menolaknya (403). Peran dari middleware, yang sudah memutuskan akses.
  const peran = (await headers()).get(HEADER_PERAN);
  return (
    <ConsoleShell
      denganAdmin={peran === 'superadmin'}
      aksi={
        <>
          <SaklarTema />
          <TombolKeluar />
        </>
      }
    >
      {children}
    </ConsoleShell>
  );
}
