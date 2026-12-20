import type { Metadata } from 'next';

import { AkunScreen } from '@/components/akun-screen';

export const metadata: Metadata = { title: 'Akun' };

/** Halaman Akun — profil, mode warna, password, keluar. Semua peran. */
export default function Page() {
  return <AkunScreen />;
}
