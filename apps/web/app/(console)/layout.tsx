import { ConsoleShell } from '@/components/console-shell';
import { SaklarTema } from '@/components/saklar-tema';
import { TombolKeluar } from '@/components/tombol-keluar';

/**
 * Layout (console) — profil kepadatan "Console": radius 8px, tanpa maskot,
 * tanpa animasi perayaan (docs/PRD.md §14.3). `data-density="console"`
 * dipasang di `<main>` kerangka (components/console-shell.tsx).
 * Mentor dan Superadmin adalah DUA peran berbeda: guard memeriksa peran yang
 * tepat, bukan "minimal" — docs/PRD.md §2.3.
 */
export default function ConsoleLayout({ children }: { children: React.ReactNode }) {
  return (
    <ConsoleShell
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
