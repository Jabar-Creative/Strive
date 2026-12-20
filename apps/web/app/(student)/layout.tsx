import { NotificationBell } from '@/components/notification-bell';
import { NotificationProvider } from '@/components/notification-provider';
import { StudentShell } from '@/components/student-shell';
import { TautanAkun } from '@/components/tautan-akun';

/**
 * Layout (student) — profil kepadatan "Student" (docs/PRD.md §14.3), di
 * dalam kerangka revamp "Saku" (sidebar desktop + tab bar HP, lihat
 * components/student-shell.tsx). `data-density="student"` dipasang di
 * `<main>` kerangka itu.
 *
 * Mode warna dan Keluar tinggal di halaman Akun (/akun), bukan di bilah atas.
 */
export default function StudentLayout({ children }: { children: React.ReactNode }) {
  return (
    // Provider notifikasi membungkus kerangka (lonceng) DAN children (banner
    // streak di Hub) — satu state untuk keduanya, N-02.
    <NotificationProvider>
      <StudentShell
        aksi={
          <>
            <NotificationBell />
            <TautanAkun />
          </>
        }
      >
        {children}
      </StudentShell>
    </NotificationProvider>
  );
}
