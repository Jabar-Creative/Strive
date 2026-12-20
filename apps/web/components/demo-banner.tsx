import { MODE_DEMO } from '@/lib/demo';

/**
 * Spanduk MODE DEMO — `docs/PLAN-RAMPUNG.md` §"Mode demo", pagar ke-3.
 *
 * Dirender di layout akar, jadi muncul di SETIAP layar termasuk login:
 * siapa pun yang melihat skor plagiarisme, CV, atau top-up di situs demo
 * harus tahu tanpa menebak bahwa tidak ada vendor sungguhan di baliknya.
 * Server Component tanpa state — nilainya di-inline saat build.
 */
export function DemoBanner() {
  if (!MODE_DEMO) return null;
  return (
    <div
      role="note"
      data-testid="demo-banner"
      className="bg-panel px-4 py-1.5 text-center text-xs text-on-panel"
    >
      <strong className="text-lime-300">Mode demo.</strong> Tanpa uang sungguhan. Hasil cek
      kemiripan dan AI adalah contoh.
    </div>
  );
}
