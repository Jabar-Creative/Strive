import { createHmac } from 'node:crypto';

import { envTeks } from './env';

/**
 * Mode demo — `docs/PLAN-RAMPUNG.md` §"Mode demo", keputusan Dev A 1 Des 2026.
 *
 * Site demo harus bisa dicoba ujung ke ujung TANPA satu vendor pun: tidak ada
 * Midtrans (sandbox pun tidak), Copyleaks, LLM, maupun Resend. Mode ini
 * BUKAN jalan pintas di sekitar aturan keras: ia memasang penyedia pengganti
 * di seam yang sudah ada, sehingga jalur aslinya — hold → settle | release,
 * ledger, outbox, idempotensi, tanda tangan webhook — tetap berjalan persis
 * seperti nanti dengan vendor sungguhan.
 *
 * ── Hanya `true` yang menyalakan ──
 *
 * Kebalikan dari kill switch `fitur.ts`, dan itu disengaja: kill switch yang
 * lupa disetel harus tetap NYALA (penjualan tidak berhenti diam-diam), tapi
 * mode demo yang lupa disetel harus tetap MATI — mode yang memberi koin
 * gratis kepada siapa pun tidak boleh menyala karena salah ketik.
 */
export function modeDemo(): boolean {
  return envTeks('DEMO_MODE')?.toLowerCase() === 'true';
}

/**
 * Variabel yang, kalau terisi, berarti proses ini disambungkan ke vendor
 * SUNGGUHAN. Mode demo yang menyala bersamaan dengan salah satunya adalah
 * konfigurasi yang rusak: top-up demo akan menandatangani dengan kunci
 * turunan sementara Midtrans asli mengirim notifikasi dengan kunci asli, dan
 * koin demo bercampur dengan uang sungguhan di ledger yang tidak bisa dihapus
 * (aturan keras 1).
 */
const KUNCI_VENDOR_ASLI = [
  'MIDTRANS_SERVER_KEY',
  'MIDTRANS_CLIENT_KEY',
  'COPYLEAKS_API_KEY',
  'COPYLEAKS_WEBHOOK_SECRET',
] as const;

/**
 * Menolak BOOT kalau mode demo bercampur kredensial vendor asli.
 *
 * Dipanggil di `main.ts` sebelum modul apa pun dirakit, untuk KEDUA mode
 * proses. Gagal keras dan terlihat (proses mati dengan pesan yang menyebut
 * variabelnya), bukan peringatan di log yang mudah terlewat: konfigurasi
 * ini tidak punya keadaan setengah benar yang layak dilayani.
 */
export function pastikanDemoTidakBercampur(): void {
  if (!modeDemo()) return;
  const terisi: string[] = KUNCI_VENDOR_ASLI.filter((k) => envTeks(k) !== undefined);
  if (envTeks('MIDTRANS_IS_PRODUCTION')?.toLowerCase() === 'true') {
    terisi.push('MIDTRANS_IS_PRODUCTION=true');
  }
  if (terisi.length > 0) {
    throw new Error(
      `DEMO_MODE=true tidak boleh bersamaan dengan kredensial vendor asli: ${terisi.join(', ')}. ` +
        'Kosongkan variabel itu, atau matikan DEMO_MODE.',
    );
  }
}

/**
 * Kunci server Midtrans PENGGANTI untuk mode demo.
 *
 * Top-up demo melewati `PaymentWebhookService.handle()` yang SAMA dengan
 * webhook Midtrans asli, termasuk pemeriksaan tanda tangannya. Kuncinya
 * diturunkan dari `AUTH_SECRET` lewat HMAC, bukan konstanta: rute
 * `POST /webhooks/payment` tetap publik di mode demo, dan kunci yang bisa
 * dibaca dari repo publik ini berarti siapa pun bisa memalsukan notifikasi.
 *
 * Tanpa `AUTH_SECRET` (yang API memang tidak bisa boot tanpanya) kunci ini
 * kosong, dan `tandaTanganSah` menolak semuanya — gagal tertutup.
 */
export function kunciMidtransDemo(): string {
  const rahasia = envTeks('AUTH_SECRET');
  if (!rahasia) return '';
  return createHmac('sha256', rahasia).update('strive-demo:midtrans-server-key').digest('hex');
}
