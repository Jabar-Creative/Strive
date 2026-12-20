import { headers } from 'next/headers';
import { redirect } from 'next/navigation';

import { ConsoleShell } from '@/components/console-shell';
import { NotificationBell } from '@/components/notification-bell';
import { NotificationProvider } from '@/components/notification-provider';
import { StudentShell } from '@/components/student-shell';
import { TautanAkun } from '@/components/tautan-akun';
import { kerangkaAkun } from '@/lib/akun';

const API_URL = process.env.API_URL || 'http://localhost:3001';

/**
 * Layout /akun — dipakai pelajar, mentor, DAN superadmin, jadi kerangkanya
 * dipilih dari peran (lib/akun.ts `kerangkaAkun`) alih-alih menumpang di
 * route group satu peran. Peran dibaca di server dari GET /api/v1/me dengan
 * cookie permintaan, persis seperti middleware konsol: klien tidak pernah
 * menentukan perannya sendiri, dan tidak ada kilatan kerangka yang salah.
 */
export default async function AkunLayout({ children }: { children: React.ReactNode }) {
  const cookie = (await headers()).get('cookie');
  if (!cookie) redirect('/login');

  let statusMe = 0;
  let peran: string | undefined;
  try {
    const jawaban = await fetch(`${API_URL}/api/v1/me`, {
      headers: { cookie },
      cache: 'no-store',
      signal: AbortSignal.timeout(3000),
    });
    statusMe = jawaban.status;
    if (jawaban.ok) peran = (await jawaban.json())?.role;
  } catch {
    // API tak terjangkau: statusMe 0 → kerangka pelajar. Halamannya sendiri
    // akan menampilkan "profil belum bisa dimuat" dari panggilan kliennya.
  }

  const kerangka = kerangkaAkun(statusMe, peran);
  if (kerangka === 'login') redirect('/login');

  if (kerangka === 'konsol') {
    return (
      <ConsoleShell denganAdmin={peran === 'superadmin'} aksi={<TautanAkun />}>
        {children}
      </ConsoleShell>
    );
  }
  return (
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
