import type { Metadata } from 'next';
import { ClinicScreen } from '@/components/clinic-screen';

export const metadata: Metadata = { title: 'Klinik plagiarisme' };

/**
 * Layar Klinik plagiarisme — K-04. Seluruh isinya butuh cookie sesi ke API,
 * jadi layarnya komponen klien; halaman ini Server Component tipis pola L-04.
 */
export default function Page() {
  return <ClinicScreen />;
}
