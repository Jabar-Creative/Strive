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
      className="sticky top-0 z-50 bg-amber-100 px-4 py-1.5 text-center text-xs text-amber-900 dark:bg-amber-900 dark:text-amber-100"
    >
      <strong>Mode demo.</strong> Pembayaran, cek plagiarisme, dan fitur AI berjalan tanpa vendor
      sungguhan — tidak ada uang yang berpindah dan hasilnya contoh.
    </div>
  );
}
