import type { Metadata } from 'next';
import { AdminConsoleScreen } from '@/components/admin-console-screen';

export const metadata: Metadata = { title: 'Konsol superadmin' };

/**
 * /admin — ringkasan read-only untuk site demo, selama Retool (`SA-04`)
 * belum ada. `middleware.ts` menjaga gerbang peran; `GET /admin/overview`
 * menolak siapa pun selain superadmin di server.
 */
export default function Page() {
  return <AdminConsoleScreen />;
}
