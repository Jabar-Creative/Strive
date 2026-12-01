import { type Page, expect, test } from '@playwright/test';
import path from 'node:path';

/**
 * Alur inti PRD §18.3 (`R-01`), di stack MODE DEMO.
 *
 *   1. Daftar akun baru
 *   2. Selesaikan satu lesson  → koin bertambah
 *   3. Cek Hub                 → streak dan quest bergerak
 *   4. Top-up (demo)           → koin bertambah setelah webhook bertanda tangan
 *   5. Unggah dokumen scan     → hold, hasil, settle
 *   6. Buka dompet             → riwayat ledger memuat ketiga jenis entri
 *
 * Langkah 4–5 memakai penyedia demo (`docs/PLAN-RAMPUNG.md`): jalur uangnya
 * sama dengan vendor sungguhan, yang berganti hanya vendornya.
 */

const SANDI = 'kataSandiPanjang123';

async function angkaSaldo(page: Page): Promise<number> {
  await page.goto('/wallet');
  const teks = await page.getByTestId('dompet-saldo').innerText();
  return Number(teks.replace(/[^\d]/g, ''));
}

test('daftar → belajar → hub → top-up → scan → dompet', async ({ page, context }) => {
  // 1 · Daftar
  await page.goto('/register');
  await expect(page.getByTestId('demo-banner')).toBeVisible();
  await page.fill('#display_name', 'Uji E2E');
  await page.fill('#email', `e2e-${Date.now()}@uji.test`);
  await page.fill('#password', SANDI);
  await page.fill('#password_confirm', SANDI);
  await page.click('button[type=submit]');
  await expect(page).not.toHaveURL(/\/register/);
  const saldoAwal = await angkaSaldo(page);

  // 2 · Satu lesson sampai skor — kunci jawaban tidak diketahui klien, dan
  // jawaban salah pun tetap memberi koin minimum (PRD §6.1), jadi pilihan
  // pertama cukup untuk membuktikan alurnya.
  await page.goto('/learn');
  // Daftar track dulu; lesson muncul setelah kartu track dibuka.
  // `li > button`: lonceng notifikasi juga ber-aria-expanded.
  await page.locator('li > button[aria-expanded]').first().click();
  await page.getByTestId('detail-track').locator('a[href^="/learn/lesson/"]').first().click();
  const skor = page.getByTestId('skor');
  for (let i = 0; i < 40 && !(await skor.isVisible()); i++) {
    const benar = page.getByRole('button', { name: 'Benar', exact: true });
    const opsi = page.getByTestId('opsi-kartu').first();
    if (await benar.isVisible()) await benar.click();
    else if (await opsi.isVisible()) await opsi.click();
    await page.waitForTimeout(400);
  }
  await expect(skor).toBeVisible();
  const saldoSetelahLesson = await angkaSaldo(page);
  expect(saldoSetelahLesson).toBeGreaterThan(saldoAwal);

  // 3 · Hub
  await page.goto('/hub');
  await expect(page.getByTestId('kartu-streak')).toContainText('1');
  await expect(page.getByTestId('kartu-quest')).toContainText('1');

  // 4 · Top-up demo — halaman bayar terbuka di tab baru, tab dompet mem-poll.
  await page.goto('/wallet');
  await page.locator('[data-testid=topup-siap] input[type=radio]').last().check();
  const [bayar] = await Promise.all([
    context.waitForEvent('page'),
    page.getByTestId('tombol-bayar').click(),
  ]);
  await bayar.getByTestId('bayar-demo-sukses').click();
  await expect(bayar.getByTestId('bayar-demo-hasil')).toContainText('berhasil');
  await bayar.close();
  await expect(page.getByTestId('topup-berhasil')).toBeVisible();
  const saldoSetelahTopup = await angkaSaldo(page);
  expect(saldoSetelahTopup).toBeGreaterThan(saldoSetelahLesson);

  // 5 · Scan — biaya dan estimasi kata SEBELUM kirim (KL-11), lalu hasil.
  await page.goto('/clinic');
  await page.getByTestId('klinik-berkas').setInputFiles(path.join(__dirname, 'berkas', 'bab1.pdf'));
  await expect(page.getByTestId('klinik-estimasi')).toContainText('kata');
  await expect(page.getByTestId('klinik-biaya')).toContainText('cukup');
  await page.getByTestId('klinik-kirim').click();
  await expect(page.getByTestId('klinik-skor').first()).toBeVisible({ timeout: 60_000 });

  // 6 · Dompet — saldo turun sebesar biaya scan, ledger memuat entri ketiga jalur.
  const saldoAkhir = await angkaSaldo(page);
  expect(saldoAkhir).toBeLessThan(saldoSetelahTopup);
  await expect(page.getByTestId('dompet-entri').first()).toBeVisible();
  expect(await page.getByTestId('dompet-entri').count()).toBeGreaterThanOrEqual(3);
});
