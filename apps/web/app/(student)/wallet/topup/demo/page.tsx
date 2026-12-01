import { DemoPaymentScreen } from '@/components/demo-payment-screen';

/**
 * Halaman bayar MODE DEMO — tujuan `redirect_url` checkout saat
 * `DEMO_MODE=true` (API `SnapClient`). Server Component tipis; layarnya klien
 * karena butuh cookie sesi ke API.
 */
export default function Page() {
  return <DemoPaymentScreen />;
}
