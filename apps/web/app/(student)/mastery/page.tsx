import type { Metadata } from 'next';
import { MasteryScreen } from '@/components/mastery-screen';

export const metadata: Metadata = { title: 'Mastery Track' };

/**
 * Layar Mastery Track — MT-04. Seluruh isinya butuh cookie sesi ke API, jadi
 * layarnya komponen klien; halaman ini Server Component tipis pola L-04.
 */
export default function Page() {
  return <MasteryScreen />;
}
