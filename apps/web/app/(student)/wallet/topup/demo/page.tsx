import type { Metadata } from 'next';
import { DemoPaymentScreen } from '@/components/demo-payment-screen';

export const metadata: Metadata = { title: 'Bayar (demo)' };

/**
 * Halaman bayar MODE DEMO — tujuan `redirect_url` checkout saat
 * `DEMO_MODE=true` (API `SnapClient`). Server Component tipis; layarnya klien
 * karena butuh cookie sesi ke API.
 */
export default function Page() {
  return <DemoPaymentScreen />;
}
