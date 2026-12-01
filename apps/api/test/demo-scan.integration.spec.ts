import { randomUUID } from 'node:crypto';
import { Kysely, sql } from 'kysely';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { createDatabase, type DB } from '../src/infra/kysely';
import { StorageService, createS3FromEnv } from '../src/infra/storage';
import { PricingConfigService } from '../src/modules/payment';
import { DemoScanService, DocumentUploadService, ScanService, skorDemo } from '../src/modules/scan';
import { CoinLedgerService } from '../src/modules/wallet';

/**
 * Klinik plagiarisme MODE DEMO — `docs/PLAN-RAMPUNG.md` §"Mode demo".
 *
 * Yang dijaga: scan demo menempuh jalur uang yang SAMA (hold saat unggah,
 * settle lewat `ScanService.complete()`), skor demo tidak pernah bocor
 * sebagai cache dedup untuk hasil sungguhan, dan di luar demo tidak ada
 * scan yang disentuh.
 */

const URL_DEV = 'postgres://strive:strive_dev_only@localhost:55432/strive';
const url = process.env['DATABASE_URL_TEST'] ?? process.env['DATABASE_URL'] ?? URL_DEV;

const ADMIN = '00000000-0000-4000-8000-00000d5c0001';
const USER = '00000000-0000-4000-8000-00000d5c0002';
const BIAYA = 2400;
const BIAYA_CACHE = 240;

let db: Kysely<DB>;
let scans: ScanService;
let demo: DemoScanService;
let reachable = false;
const demoAwal = process.env['DEMO_MODE'];

const pdf = (isi: string = randomUUID()) => Buffer.from(`%PDF-1.7\n% ${isi}\n%%EOF\n`, 'latin1');
const unggah = (buf: Buffer) =>
  scans.submit({
    userId: USER,
    document: { filename: 'skripsi.pdf', buffer: buf },
    idempotencyKey: randomUUID(),
  });

/** Scan demo baru dianggap layak diselesaikan setelah 3 detik — mundurkan. */
async function tuakan(scanId: string) {
  await sql`UPDATE plagiarism_scans SET created_at = now() - interval '1 minute' WHERE id = ${scanId}::uuid`.execute(
    db,
  );
}

async function saldo(): Promise<{ cache: number; ledger: number }> {
  const u = await db
    .selectFrom('users')
    .select('coin_balance')
    .where('id', '=', USER)
    .executeTakeFirstOrThrow();
  const l = await db
    .selectFrom('coin_ledger')
    .select(sql<string>`coalesce(sum(amount), 0)`.as('s'))
    .where('user_id', '=', USER)
    .executeTakeFirstOrThrow();
  return { cache: u.coin_balance, ledger: Number(l.s) };
}

beforeAll(async () => {
  db = createDatabase(url);
  const storage = new StorageService(createS3FromEnv());
  scans = new ScanService(
    db,
    new DocumentUploadService(storage),
    new CoinLedgerService(),
    new PricingConfigService(db),
  );
  demo = new DemoScanService(db, scans);
  try {
    await db.selectFrom('plagiarism_scans').select('id').limit(1).execute();
    await storage.exists('strive-documents', 'probe');
    reachable = true;
  } catch {
    reachable = false;
  }
});

afterAll(async () => {
  if (db) await db.destroy();
});

afterEach(() => {
  if (demoAwal === undefined) delete process.env['DEMO_MODE'];
  else process.env['DEMO_MODE'] = demoAwal;
});

beforeEach(async () => {
  if (!reachable) return;
  process.env['DEMO_MODE'] = 'true';
  await sql`TRUNCATE users, pricing_config RESTART IDENTITY CASCADE`.execute(db);
  await db
    .insertInto('users')
    .values([
      { id: ADMIN, email: 'd5c-a@uji.test', display_name: 'A', role: 'superadmin' },
      { id: USER, email: 'd5c-u@uji.test', display_name: 'U', coin_balance: 10000 },
    ])
    .execute();
  await db
    .insertInto('coin_ledger')
    .values({ user_id: USER, entry_type: 'adjust', amount: 10000, balance_after: 10000 })
    .execute();
  await db
    .insertInto('pricing_config')
    .values({
      version: 1,
      coin_price_idr: 25,
      scan_cost_coins: BIAYA,
      scan_cached_cost_coins: BIAYA_CACHE,
      lesson_reward_coins: 20,
      cv_cost_coins: 400,
      interview_cost_coins: 300,
      statement_cost_coins: 500,
      prompt_run_cost_coins: 20,
      freeze_cost_coins: 200,
      packages: JSON.stringify([{ id: 'starter', name: 'Starter', coins: 1000, price_idr: 25000 }]),
      created_by: ADMIN,
    })
    .execute();
});

describe('Scan mode demo', () => {
  it('database dan storage siap dipakai', () => {
    expect(reachable, `DATABASE_URL / S3_ENDPOINT tidak bisa dipakai (${url})`).toBe(true);
  });

  it('unggah demo: provider demo, hold PENUH ditahan, belum selesai sebelum jeda', async () => {
    if (!reachable) return;
    const r = await unggah(pdf());
    const baris = await db
      .selectFrom('plagiarism_scans')
      .select(['provider', 'status'])
      .where('id', '=', r.scanId)
      .executeTakeFirstOrThrow();
    expect(baris).toEqual({ provider: 'demo', status: 'queued' });
    expect(await saldo()).toEqual({ cache: 10000 - BIAYA, ledger: 10000 - BIAYA });

    // Baru diunggah = belum lewat jeda 3 detik — antrean K-04 harus terlihat.
    expect(await demo.runOnce()).toEqual({ selesai: 0 });
  });

  it('runOnce: scan selesai lewat complete() — settle, skor deterministik, cache = ledger', async () => {
    if (!reachable) return;
    const r = await unggah(pdf());
    await tuakan(r.scanId);
    expect(await demo.runOnce()).toEqual({ selesai: 1 });

    const baris = await db
      .selectFrom('plagiarism_scans')
      .select(['status', 'similarity_score', 'document_sha256', 'provider_scan_id'])
      .where('id', '=', r.scanId)
      .executeTakeFirstOrThrow();
    expect(baris.status).toBe('done');
    expect(Number(baris.similarity_score)).toBe(skorDemo(baris.document_sha256));
    expect(baris.provider_scan_id).toBe(`demo-${r.scanId}`);

    // Hold → settle: saldo terpotong penuh SEKALI dan tidak dilepas. Settle
    // tidak menulis entri ledger (hold-nya sudah memotong saldo); jejaknya
    // di audit_log `coin.settle`.
    const entri = await db
      .selectFrom('coin_ledger')
      .select('entry_type')
      .where('ref_id', '=', r.scanId)
      .execute();
    expect(entri.map((e) => e.entry_type)).toEqual(['hold']);
    const settle = await db
      .selectFrom('audit_log')
      .select('action')
      .where('action', '=', 'coin.settle')
      .where('subject_id', '=', r.scanId)
      .execute();
    expect(settle).toHaveLength(1);
    expect(await saldo()).toEqual({ cache: 10000 - BIAYA, ledger: 10000 - BIAYA });

    // Dijalankan lagi tidak menggandakan apa pun.
    expect(await demo.runOnce()).toEqual({ selesai: 0 });
  });

  it('dokumen SAMA kedua kali → dedup dari hasil demo, tarif cache (KL-3 dalam dunia demo)', async () => {
    if (!reachable) return;
    const buf = pdf('dokumen-sama');
    const satu = await unggah(buf);
    await tuakan(satu.scanId);
    await demo.runOnce();

    const dua = await unggah(buf);
    expect(dua.costCoins).toBe(BIAYA_CACHE);
    expect(dua.status).toBe('done');
  });

  it('skor demo TIDAK PERNAH jadi cache untuk scan sungguhan (provider dipisah)', async () => {
    if (!reachable) return;
    const buf = pdf('dokumen-lintas-mode');
    const satu = await unggah(buf);
    await tuakan(satu.scanId);
    await demo.runOnce();

    delete process.env['DEMO_MODE'];
    const asli = await unggah(buf);
    expect(asli.costCoins).toBe(BIAYA);
    expect(asli.status).toBe('queued');
    const baris = await db
      .selectFrom('plagiarism_scans')
      .select(['provider', 'cached_from'])
      .where('id', '=', asli.scanId)
      .executeTakeFirstOrThrow();
    expect(baris).toEqual({ provider: 'copyleaks', cached_from: null });
  });

  it('di luar DEMO_MODE runOnce tidak menyentuh apa pun — juga scan demo yang tersisa', async () => {
    if (!reachable) return;
    const r = await unggah(pdf());
    await tuakan(r.scanId);
    delete process.env['DEMO_MODE'];
    expect(await demo.runOnce()).toEqual({ selesai: 0 });
    const baris = await db
      .selectFrom('plagiarism_scans')
      .select('status')
      .where('id', '=', r.scanId)
      .executeTakeFirstOrThrow();
    expect(baris.status).toBe('queued');
  });

  it('scan copyleaks yang menunggu vendor asli tidak pernah diselesaikan job demo', async () => {
    if (!reachable) return;
    delete process.env['DEMO_MODE'];
    const asli = await unggah(pdf());
    await tuakan(asli.scanId);
    process.env['DEMO_MODE'] = 'true';
    expect(await demo.runOnce()).toEqual({ selesai: 0 });
  });
});

describe('skorDemo', () => {
  it('deterministik dan di rentang 2..37', () => {
    expect(skorDemo('00000000ffff')).toBe(2);
    expect(skorDemo('ffffffff0000')).toBe(2 + (0xffffffff % 36));
    for (const h of ['a1b2c3d4', '12345678', 'deadbeef']) {
      const s = skorDemo(h);
      expect(s).toBe(skorDemo(h));
      expect(s).toBeGreaterThanOrEqual(2);
      expect(s).toBeLessThanOrEqual(37);
    }
  });
});
