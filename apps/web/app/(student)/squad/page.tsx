import type { Metadata } from 'next';
import { ReviewQueueScreen } from '@/components/review-queue-screen';
import { KepalaHalaman, WADAH } from '@/components/kepala-halaman';
import { SquadScreen } from '@/components/squad-screen';

export const metadata: Metadata = { title: 'Squad' };

/**
 * /squad — layar squad & papan mingguan (Q-05), lalu antrean review (PR-03)
 * di bawahnya: "squad/ anggota, leaderboard, antrean review" (CLAUDE.md).
 * Antrean tetap tampil walau pengguna belum punya squad — reviewer tanpa
 * squad justru melihat semua attempt yang menunggu (queueFor, PR-01).
 */
export default function Page() {
  return (
    <div className={WADAH}>
      <KepalaHalaman
        judul="Squad"
        sub="Bersaing poin mingguan dengan 8 sampai 12 orang, dan bantu menilai tugas sesama."
      />
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <SquadScreen />
        <ReviewQueueScreen />
      </div>
    </div>
  );
}
