import type { Metadata } from 'next';
import { HubScreen } from '@/components/hub-screen';

export const metadata: Metadata = { title: 'Beranda' };

/**
 * /hub — layar beranda mahasiswa (S-03): streak 4 status dengan sisa jam
 * zona-waktu-pengguna, quest harian, ringkas squad, saldo, lanjutkan
 * belajar. Strip sesi sementara dari A-03 digantikan layar ini.
 */
export default function Page() {
  return <HubScreen />;
}
