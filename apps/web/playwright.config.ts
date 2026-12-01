import { defineConfig, devices } from '@playwright/test';

/**
 * E2E `R-01` — PRD §18.3, satu alur utuh di browser sungguhan.
 *
 * Playwright TIDAK menyalakan stack-nya sendiri: alur ini butuh API, worker,
 * layanan AI, dan web sekaligus, dalam mode demo (tanpa vendor). Job CI `e2e`
 * yang menyalakannya; lokal, nyalakan keempatnya lalu `pnpm test:e2e`
 * (langkahnya di `apps/web/e2e/README.md`).
 *
 * `*.e2e.ts`, bukan `*.spec.ts`: Vitest mengambil `*.spec.ts` dan akan
 * mencoba menjalankan berkas Playwright sebagai unit test.
 */
export default defineConfig({
  testDir: './e2e',
  testMatch: '**/*.e2e.ts',
  // Satu alur berurutan — paralel tidak mempercepat apa pun dan membuat
  // jejak kegagalan sulit dibaca.
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 180_000,
  // Satu langkah yang macet jangan sampai menghabiskan seluruh batas test.
  expect: { timeout: 30_000 },
  reporter: process.env['CI'] ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: process.env['E2E_BASE_URL'] ?? 'http://localhost:3800',
    trace: 'off',
    actionTimeout: 30_000,
    screenshot: 'only-on-failure',
    ...devices['Pixel 7'],
  },
});
