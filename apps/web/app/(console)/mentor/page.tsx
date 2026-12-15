import type { Metadata } from 'next';
import { MentorConsoleScreen } from '@/components/mentor-console-screen';

export const metadata: Metadata = { title: 'Konsol mentor' };

/**
 * /mentor — konsol mentor (PR-04, Dev B). `middleware.ts` sudah menjaga
 * gerbang peran sebelum halaman ini dirender (student → 403, belum login →
 * /login); superadmin lolos middleware dan API mengembalikan antrean kosong
 * (ia bukan mentor_id squad mana pun).
 */
export default function Page() {
  return <MentorConsoleScreen />;
}
