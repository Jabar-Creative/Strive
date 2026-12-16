import type { Metadata } from 'next';
import { StoreScreen } from '@/components/store-screen';

export const metadata: Metadata = { title: 'Store' };

/**
 * /store — etalase Strive Store (ST-02): 8 item seed, pembelian transaksional
 * (ST-01), unduh via signed URL 15 menit. Layar klien penuh (cookie sesi),
 * halaman Server Component tipis pola L-04.
 */
export default function Page() {
  return <StoreScreen />;
}
