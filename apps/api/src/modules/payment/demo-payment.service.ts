import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { Kysely } from 'kysely';

import { kunciMidtransDemo, modeDemo } from '../../common/demo';
import { DATABASE, type DB } from '../../infra/kysely';
import { hitungTandaTangan } from './midtrans-signature';
import { PaymentWebhookService } from './payment-webhook.service';

/** Hasil yang dipilih pengguna di halaman bayar demo. */
export type HasilDemo = 'settlement' | 'deny';

export interface DemoPaymentResult {
  order_id: string;
  status: string;
  credited: boolean;
}

/**
 * Pelunasan top-up di MODE DEMO — `docs/PLAN-RAMPUNG.md`.
 *
 * ── Koin tetap HANYA dari webhook bertanda tangan ──
 *
 * Berkas ini tidak menulis koin, tidak menyentuh `orders.status`, dan tidak
 * memanggil `CoinLedgerService`. Yang dilakukannya hanya menyusun notifikasi
 * berbentuk Midtrans, menandatanganinya dengan kunci demo turunan, lalu
 * menyerahkannya ke `PaymentWebhookService.handle()` — fungsi yang SAMA yang
 * nanti menerima notifikasi Midtrans asli. Jadi seluruh jaminan di sana
 * (kunci `FOR UPDATE`, `sudah_paid`, pencocokan jumlah #139, idempotensi
 * ledger `webhook:<order_id>`, satu transaksi PA-8) teruji di demo persis
 * seperti di produksi.
 *
 * ── Yang ditentukan server, bukan klien ──
 *
 * Klien hanya memilih HASIL (bayar / gagalkan). Jumlah (`gross_amount`)
 * dibaca dari baris order di database, dan order harus milik pemanggil dan
 * ber-provider `demo`. Order Midtrans sungguhan — kalau database pernah
 * berisi keduanya — tidak pernah bisa dilunasi tombol ini.
 *
 * ── Mati = tidak ada ──
 *
 * Di luar mode demo setiap panggilan menjawab 404 `NOT_FOUND`, bentuk yang
 * sama dengan rute yang tidak terdaftar. Controllernya tetap terdaftar karena
 * `ACCESS_MATRIX` diperiksa terhadap rute yang terpasang (isu #68); rute yang
 * muncul-hilang menurut env akan membuat matriks itu tidak bisa sekaligus
 * benar di kedua mode.
 */
@Injectable()
export class DemoPaymentService {
  constructor(
    @Inject(DATABASE) private readonly db: Kysely<DB>,
    private readonly webhook: PaymentWebhookService,
  ) {}

  async selesaikan(userId: string, orderId: string, hasil: HasilDemo): Promise<DemoPaymentResult> {
    if (!modeDemo()) throw tidakAda();

    // Bentuk uuid diperiksa di Node: Postgres melempar untuk string sembarang,
    // dan itu 500 alih-alih 404 (jebakan `order_id` Midtrans di CLAUDE.md).
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(orderId)) {
      throw tidakAda();
    }

    const order = await this.db
      .selectFrom('orders')
      .select(['id', 'amount_idr', 'provider'])
      .where('id', '=', orderId)
      .where('user_id', '=', userId)
      .executeTakeFirst();
    // Order orang lain dan order non-demo dijawab SAMA dengan order yang
    // tidak ada — tidak ada yang bisa dipelajari dari bedanya.
    if (!order || order.provider !== 'demo') throw tidakAda();

    const statusCode = hasil === 'settlement' ? '200' : '202';
    // Midtrans mengirim IDR sebagai string dua desimal; tanda tangan dihitung
    // atas string itu persis (lihat `midtrans-signature.ts`).
    const grossAmount = `${order.amount_idr}.00`;
    const notifikasi = {
      order_id: order.id,
      status_code: statusCode,
      gross_amount: grossAmount,
      transaction_status: hasil,
      payment_type: 'demo',
      signature_key: hitungTandaTangan(order.id, statusCode, grossAmount, kunciMidtransDemo()),
    };

    const r = await this.webhook.handle(notifikasi);
    return { order_id: order.id, status: r.orderStatus ?? 'pending', credited: r.credited };
  }
}

function tidakAda(): NotFoundException {
  return new NotFoundException({
    error: { code: 'NOT_FOUND', message: 'Tidak ditemukan', details: {} },
  });
}
