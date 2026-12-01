import { Kysely, sql } from 'kysely';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';

import { createDatabase, type DB } from '../src/infra/kysely';
import { KyselyModule } from '../src/infra/kysely';
import { PaymentModule } from '../src/modules/payment';

/**
 * Top-up MODE DEMO — `docs/PLAN-RAMPUNG.md` §"Mode demo".
 *
 * Yang dijaga berkas ini adalah janji bahwa mode demo TIDAK membuka jalan
 * pintas di sekitar aturan keras pembayaran:
 *
 * - koin tetap masuk lewat `PaymentWebhookService.handle()` bertanda tangan
 *   (satu entri `purchase`, `webhook:<order_id>`), bukan dari klien;
 * - jumlahnya dari baris order, tidak bisa dipilih klien;
 * - order orang lain dan order non-demo tidak bisa dilunasi;
 * - di luar `DEMO_MODE`, rutenya menjawab 404 dan checkout tetap Midtrans;
 * - kunci demo turunan tidak sama dengan kunci kosong (webhook palsu tanpa
 *   kunci tetap ditolak).
 */

const URL_DEV = 'postgres://strive:strive_dev_only@localhost:55432/strive';
const url = process.env['DATABASE_URL_TEST'] ?? process.env['DATABASE_URL'] ?? URL_DEV;

const uuid = (n: number) => `00000000-0000-4000-8000-d3a${String(n).padStart(9, '0')}`;
const SISWA = uuid(1);
const LAIN = uuid(2);
const token = (id: string) => `d3a-${id.slice(-6)}`;

let db: Kysely<DB>;
let app: INestApplication;
let base: string;
let reachable = false;
const envAwal = { ...process.env };

async function post(path: string, sebagai?: string, body?: unknown, idem?: string) {
  return fetch(`${base}${path}`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      ...(sebagai ? { authorization: `Bearer ${token(sebagai)}` } : {}),
      ...(idem ? { 'idempotency-key': idem } : {}),
    },
    body: JSON.stringify(body ?? {}),
  });
}

async function saldo(userId: string): Promise<{ cache: number; ledger: number }> {
  const u = await db
    .selectFrom('users')
    .select('coin_balance')
    .where('id', '=', userId)
    .executeTakeFirstOrThrow();
  const l = await db
    .selectFrom('coin_ledger')
    .select(sql<string>`coalesce(sum(amount), 0)`.as('s'))
    .where('user_id', '=', userId)
    .executeTakeFirstOrThrow();
  return { cache: Number(u.coin_balance), ledger: Number(l.s) };
}

async function checkoutDemo(sebagai = SISWA, idem = `idem-${Math.random()}`) {
  const r = await post('/api/v1/payments/checkout', sebagai, { package_id: 'starter' }, idem);
  expect(r.status).toBe(200);
  return (await r.json()) as { order_id: string; redirect_url: string; token: string };
}

beforeAll(async () => {
  db = createDatabase(url);
  try {
    await db.selectFrom('orders').select('id').limit(1).execute();
    reachable = true;
  } catch {
    reachable = false;
    return;
  }

  process.env['DATABASE_URL'] = url;
  process.env['AUTH_SECRET'] ??= 'rahasia-uji-demo-payment-minimal-32-byte-panjang';
  const moduleRef = await Test.createTestingModule({
    imports: [KyselyModule, PaymentModule],
  }).compile();
  app = moduleRef.createNestApplication();
  app.setGlobalPrefix('api/v1', { exclude: ['health'] });
  const server = await app.listen(0);
  const addr = server.address();
  if (!addr || typeof addr === 'string') throw new Error('tidak mendapat port listen');
  base = `http://127.0.0.1:${addr.port}`;
});

afterAll(async () => {
  if (app) await app.close();
  if (db) await db.destroy();
});

beforeEach(async () => {
  if (!reachable) return;
  process.env['DEMO_MODE'] = 'true';
  delete process.env['MIDTRANS_SERVER_KEY'];
  process.env['APP_URL'] = 'https://demo.strive.test';

  await sql`TRUNCATE users, orders, pricing_config RESTART IDENTITY CASCADE`.execute(db);
  await db
    .insertInto('users')
    .values([
      { id: SISWA, email: 'd3a-siswa@uji.test', display_name: 'Siswa', email_verified: true },
      { id: LAIN, email: 'd3a-lain@uji.test', display_name: 'Lain', email_verified: true },
    ])
    .execute();
  await db
    .insertInto('sessions')
    .values([
      { user_id: SISWA, token: token(SISWA), expires_at: sql`now() + interval '1 day'` },
      { user_id: LAIN, token: token(LAIN), expires_at: sql`now() + interval '1 day'` },
    ])
    .execute();
  await db
    .insertInto('pricing_config')
    .values({
      version: 1,
      coin_price_idr: 25,
      scan_cost_coins: 2400,
      scan_cached_cost_coins: 1200,
      lesson_reward_coins: 10,
      cv_cost_coins: 1500,
      interview_cost_coins: 2000,
      statement_cost_coins: 2000,
      prompt_run_cost_coins: 300,
      freeze_cost_coins: 200,
      packages: JSON.stringify([{ id: 'starter', name: 'Starter', coins: 1000, price_idr: 25000 }]),
      created_by: SISWA,
    })
    .execute();
});

afterEach(() => {
  for (const k of ['DEMO_MODE', 'MIDTRANS_SERVER_KEY', 'APP_URL']) {
    if (envAwal[k] === undefined) delete process.env[k];
    else process.env[k] = envAwal[k];
  }
});

describe('Top-up mode demo — jalur webhook bertanda tangan yang sama', () => {
  it('database siap dipakai', () => {
    expect(reachable, `DATABASE_URL tidak bisa dipakai (${url})`).toBe(true);
  });

  it('checkout demo: order ber-provider demo, redirect ke halaman bayar demo di origin APP_URL', async () => {
    if (!reachable) return;
    const o = await checkoutDemo();
    expect(o.redirect_url).toBe(
      `https://demo.strive.test/wallet/topup/demo?order=${encodeURIComponent(o.order_id)}`,
    );
    const baris = await db
      .selectFrom('orders')
      .select(['provider', 'status'])
      .where('id', '=', o.order_id)
      .executeTakeFirstOrThrow();
    expect(baris).toEqual({ provider: 'demo', status: 'pending' });
    // PA-5 tetap: checkout sendiri tidak menyentuh koin.
    expect(await saldo(SISWA)).toEqual({ cache: 0, ledger: 0 });
  });

  it('bayar demo → satu entri purchase lewat webhook, order paid, cache = ledger', async () => {
    if (!reachable) return;
    const o = await checkoutDemo();
    const r = await post(`/api/v1/payments/demo/${o.order_id}/complete`, SISWA, {
      outcome: 'settlement',
    });
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ order_id: o.order_id, status: 'paid', credited: true });

    const entri = await db
      .selectFrom('coin_ledger')
      .select(['entry_type', 'amount', 'ref_type', 'ref_id', 'idempotency_key'])
      .where('user_id', '=', SISWA)
      .execute();
    expect(entri).toEqual([
      {
        entry_type: 'purchase',
        amount: 1000,
        ref_type: 'order',
        ref_id: o.order_id,
        idempotency_key: `webhook:${o.order_id}`,
      },
    ]);
    expect(await saldo(SISWA)).toEqual({ cache: 1000, ledger: 1000 });

    // Jejak webhook sah tetap ditulis (PA-8), sama seperti notifikasi Midtrans.
    const p = await db
      .selectFrom('payments')
      .select(['event_type', 'signature_ok'])
      .where('order_id', '=', o.order_id)
      .execute();
    expect(p).toEqual([{ event_type: 'settlement', signature_ok: true }]);
  });

  it('menekan bayar DUA kali tetap SATU kredit (idempotensi milik jalur webhook)', async () => {
    if (!reachable) return;
    const o = await checkoutDemo();
    const jalur = `/api/v1/payments/demo/${o.order_id}/complete`;
    await post(jalur, SISWA, { outcome: 'settlement' });
    const kedua = await post(jalur, SISWA, { outcome: 'settlement' });
    expect(kedua.status).toBe(200);
    expect(((await kedua.json()) as { credited: boolean }).credited).toBe(false);
    expect(await saldo(SISWA)).toEqual({ cache: 1000, ledger: 1000 });
  });

  it('gagalkan demo → order failed, nol koin', async () => {
    if (!reachable) return;
    const o = await checkoutDemo();
    const r = await post(`/api/v1/payments/demo/${o.order_id}/complete`, SISWA, {
      outcome: 'deny',
    });
    expect(((await r.json()) as { status: string }).status).toBe('failed');
    expect(await saldo(SISWA)).toEqual({ cache: 0, ledger: 0 });
  });

  it('order MILIK ORANG LAIN tidak bisa dilunasi — 404, nol koin untuk siapa pun', async () => {
    if (!reachable) return;
    const o = await checkoutDemo(SISWA);
    const r = await post(`/api/v1/payments/demo/${o.order_id}/complete`, LAIN, {
      outcome: 'settlement',
    });
    expect(r.status).toBe(404);
    expect(await saldo(SISWA)).toEqual({ cache: 0, ledger: 0 });
    expect(await saldo(LAIN)).toEqual({ cache: 0, ledger: 0 });
  });

  it('order NON-demo (Midtrans) tidak bisa dilunasi tombol demo', async () => {
    if (!reachable) return;
    const [o] = await db
      .insertInto('orders')
      .values({
        user_id: SISWA,
        pricing_version: 1,
        coins: 1000,
        amount_idr: 25000,
        idempotency_key: 'order-midtrans-asli',
        status: 'pending',
        provider: 'midtrans',
      })
      .returning('id')
      .execute();
    const r = await post(`/api/v1/payments/demo/${o!.id}/complete`, SISWA, {
      outcome: 'settlement',
    });
    expect(r.status).toBe(404);
    expect(await saldo(SISWA)).toEqual({ cache: 0, ledger: 0 });
  });

  it('outcome selain settlement/deny ditolak 400 — klien hanya memilih hasil, bukan jumlah', async () => {
    if (!reachable) return;
    const o = await checkoutDemo();
    const r = await post(`/api/v1/payments/demo/${o.order_id}/complete`, SISWA, {
      outcome: 'settlement',
      amount: 999999,
      coins: 999999,
    });
    expect(r.status).toBe(200);
    // Jumlah dari baris order, bukan dari badan request.
    expect(await saldo(SISWA)).toEqual({ cache: 1000, ledger: 1000 });

    const salah = await post(`/api/v1/payments/demo/${o.order_id}/complete`, SISWA, {
      outcome: 'capture',
    });
    expect(salah.status).toBe(400);
  });

  it('webhook publik bertanda tangan kunci KOSONG tetap ditolak di mode demo', async () => {
    if (!reachable) return;
    const o = await checkoutDemo();
    const { createHash } = await import('node:crypto');
    const sig = createHash('sha512').update(`${o.order_id}20025000.00`).digest('hex');
    const r = await post('/api/v1/webhooks/payment', undefined, {
      order_id: o.order_id,
      status_code: '200',
      gross_amount: '25000.00',
      transaction_status: 'settlement',
      signature_key: sig,
    });
    expect(r.status).toBe(401);
    expect(await saldo(SISWA)).toEqual({ cache: 0, ledger: 0 });
  });
});

describe('Di luar DEMO_MODE, tidak ada apa pun yang berubah', () => {
  it('rute pelunasan demo menjawab 404 NOT_FOUND — order demo pun tidak bisa dilunasi', async () => {
    if (!reachable) return;
    const o = await checkoutDemo();
    delete process.env['DEMO_MODE'];
    const r = await post(`/api/v1/payments/demo/${o.order_id}/complete`, SISWA, {
      outcome: 'settlement',
    });
    expect(r.status).toBe(404);
    expect(await saldo(SISWA)).toEqual({ cache: 0, ledger: 0 });
  });

  it('checkout kembali ke Midtrans: tanpa kunci server ia gagal eksplisit, bukan redirect demo', async () => {
    if (!reachable) return;
    delete process.env['DEMO_MODE'];
    const r = await post('/api/v1/payments/checkout', SISWA, { package_id: 'starter' }, 'idem-x');
    expect(r.status).toBe(503);
    const baris = await db.selectFrom('orders').select('provider').execute();
    expect(baris).toEqual([{ provider: 'midtrans' }]);
  });
});
