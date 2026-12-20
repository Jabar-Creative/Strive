import { NotificationBell } from '@/components/notification-bell';
import { NotificationProvider } from '@/components/notification-provider';
import { SaklarTema } from '@/components/saklar-tema';
import { StudentShell } from '@/components/student-shell';
import { TombolKeluar } from '@/components/tombol-keluar';

/**
 * Layout (student) — profil kepadatan "Student" (docs/PRD.md §14.3), di
 * dalam kerangka revamp "Saku" (sidebar desktop + tab bar HP, lihat
 * components/student-shell.tsx). `data-density="student"` dipasang di
 * `<main>` kerangka itu.
 */
export default function StudentLayout({ children }: { children: React.ReactNode }) {
  return (
    // Provider notifikasi membungkus kerangka (lonceng) DAN children (banner
    // streak di Hub) — satu state untuk keduanya, N-02.
    <NotificationProvider>
      <StudentShell
        aksi={
          <>
            <SaklarTema />
            <NotificationBell />
            <TombolKeluar />
          </>
        }
      >
        {children}
      </StudentShell>
    </NotificationProvider>
  );
}
