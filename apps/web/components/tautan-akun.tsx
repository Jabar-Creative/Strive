'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

import { Ikon } from './ikon';

/**
 * Pintu ke halaman Akun di bilah atas setiap layar yang butuh login
 * (pelajar, mentor, superadmin). Menggantikan saklar tema dan tombol Keluar
 * yang dulu berdiri sendiri di bilah atas: keduanya kini tinggal di /akun,
 * bersama ganti password dan profil — satu tempat untuk semua pengaturan.
 */
export function TautanAkun() {
  const pathname = usePathname() ?? '';
  const aktif = pathname === '/akun' || pathname.startsWith('/akun/');
  return (
    <Link
      href="/akun"
      aria-current={aktif ? 'page' : undefined}
      className={`inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
        aktif ? 'bg-surface text-ink-900' : 'text-ink-500 hover:bg-surface hover:text-ink-900'
      }`}
      data-testid="tautan-akun"
    >
      <Ikon nama="orang" className="size-5" />
      Akun
    </Link>
  );
}
