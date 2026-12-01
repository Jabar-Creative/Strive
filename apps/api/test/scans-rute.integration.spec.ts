import { randomUUID } from 'node:crypto';
import { deflateSync } from 'node:zlib';
import { Kysely, sql } from 'kysely';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';

import { AllExceptionsFilter, PELACAK_GALAT } from '../src/common';
import { createDatabase, type DB } from '../src/infra/kysely';
import { KyselyModule } from '../src/infra/kysely';
import { StorageModule } from '../src/infra/storage';
import { DemoScanService, ScanModule } from '../src/modules/scan';

/**
 * Rute klinik `POST /scans` ⚡ dan `GET /scans/:id` — PRD §10.3, untuk `K-04`.
 *
 * Diuji lewat HTTP + multipart sungguhan, karena yang baru di sini justru
 * lapisan HTTP-nya: multer, header idempotensi, kepemilikan, dan bentuk
 * galat. Aturan uangnya sendiri (KL-3..KL-9) sudah dijaga
 * `scan-service.integration.spec.ts`.
 */

const URL_DEV = 'postgres://strive:strive_dev_only@localhost:55432/strive';
const url = process.env['DATABASE_URL_TEST'] ?? process.env['DATABASE_URL'] ?? URL_DEV;

const ADMIN = '00000000-0000-4000-8000-0000005c4001';
const SISWA = '00000000-0000-4000-8000-0000005c4002';
const LAIN = '00000000-0000-4000-8000-0000005c4003';
const token = (id: string) => `sc4-${id.slice(-6)}`;
const BIAYA = 2400;

let db: Kysely<DB>;
let app: INestApplication;
let base: string;
let reachable = false;
const demoAwal = process.env['DEMO_MODE'];

function pdf(teks: string): Buffer {
  const data = deflateSync(Buffer.from(`BT (${teks}) Tj ET`, 'latin1'));
  return Buffer.concat([
    Buffer.from(`%PDF-1.7\n1 0 obj\n<< /Filter /FlateDecode >>\nstream\n`, 'latin1'),
    data,
    Buffer.from('\nendstream\nendobj\n%%EOF\n', 'latin1'),
  ]);
}

async function unggah(
  sebagai: string,
  isi: Buffer | null,
  idem: string | null = randomUUID(),
  nama = 'skripsi.pdf',
) {
  const form = new FormData();
  if (isi) form.append('file', new Blob([new Uint8Array(isi)]), nama);
  return fetch(`${base}/api/v1/scans`, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${token(sebagai)}`,
      ...(idem ? { 'idempotency-key': idem } : {}),
    },
    body: form,
  });
}

async function ambil(sebagai: string, id: string) {
  return fetch(`${base}/api/v1/scans/${id}`, {
    headers: { authorization: `Bearer ${token(sebagai)}` },
  });
}

async function saldo(userId: string): Promise<number> {
  const r = await db
    .selectFrom('users')
    .select('coin_balance')
    .where('id', '=', userId)
    .executeTakeFirstOrThrow();
  return r.coin_balance;
}

beforeAll(async () => {
  db = createDatabase(url);
  try {
    await db.selectFrom('plagiarism_scans').select('id').limit(1).execute();
    reachable = true;
  } catch {
    reachable = false;
    return;
  }
  process.env['DATABASE_URL'] = url;
  const moduleRef = await Test.createTestingModule({
    imports: [KyselyModule, StorageModule, ScanModule],
    providers: [{ provide: PELACAK_GALAT, useValue: { name: 'uji', tangkap: () => undefined } }],
  }).compile();
  app = moduleRef.createNestApplication();
  app.setGlobalPrefix('api/v1', { exclude: ['health'] });
  app.useGlobalFilters(new AllExceptionsFilter(moduleRef.get(PELACAK_GALAT)));
  const server = await app.listen(0);
  const addr = server.address();
  if (!addr || typeof addr === 'string') throw new Error('tidak mendapat port listen');
  base = `http://127.0.0.1:${addr.port}`;
});

afterAll(async () => {
  if (app) await app.close();
  if (db) await db.destroy();
});

afterEach(() => {
  if (demoAwal === undefined) delete process.env['DEMO_MODE'];
  else process.env['DEMO_MODE'] = demoAwal;
});

beforeEach(async () => {
  if (!reachable) return;
  await sql`TRUNCATE users, pricing_config RESTART IDENTITY CASCADE`.execute(db);
  await db
    .insertInto('users')
    .values([
      { id: ADMIN, email: 'sc4a@uji.test', display_name: 'A', role: 'superadmin' },
      { id: SISWA, email: 'sc4s@uji.test', display_name: 'S', coin_balance: 10000 },
      { id: LAIN, email: 'sc4l@uji.test', display_name: 'L', coin_balance: 10000 },
    ])
    .execute();
  for (const u of [SISWA, LAIN]) {
    await db
      .insertInto('coin_ledger')
      .values({ user_id: u, entry_type: 'adjust', amount: 10000, balance_after: 10000 })
      .execute();
    await db
      .insertInto('sessions')
      .values({ user_id: u, token: token(u), expires_at: sql`now() + interval '1 day'` })
      .execute();
  }
  await db
    .insertInto('pricing_config')
    .values({
      version: 1,
      coin_price_idr: 25,
      scan_cost_coins: BIAYA,
      scan_cached_cost_coins: 240,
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

describe('POST /scans + GET /scans/:id', () => {
  it('database siap dipakai', () => {
    expect(reachable, `DATABASE_URL tidak bisa dipakai (${url})`).toBe(true);
  });

  it('unggah PDF: 200, queued, hold penuh, estimasi kata tersimpan', async () => {
    if (!reachable) return;
    const r = await unggah(SISWA, pdf('Bab satu pendahuluan penelitian ini'));
    expect(r.status).toBe(200);
    const b = (await r.json()) as Record<string, unknown>;
    expect(b).toMatchObject({
      filename: 'skripsi.pdf',
      status: 'queued',
      cost_coins: BIAYA,
      word_count: 5,
      report_url: null,
    });
    expect(await saldo(SISWA)).toBe(10000 - BIAYA);
  });

  it('Idempotency-Key wajib — tanpa kunci 400, nol koin', async () => {
    if (!reachable) return;
    const r = await unggah(SISWA, pdf('satu dua'), null);
    expect(r.status).toBe(400);
    expect(await saldo(SISWA)).toBe(10000);
  });

  it('tanpa berkas → 400 VALIDATION_ERROR', async () => {
    if (!reachable) return;
    const r = await unggah(SISWA, null);
    expect(r.status).toBe(400);
    expect(((await r.json()) as { error: { code: string } }).error.code).toBe('VALIDATION_ERROR');
  });

  it('berkas bukan PDF/DOCX → UNSUPPORTED_FILE_TYPE, nol koin', async () => {
    if (!reachable) return;
    const r = await unggah(SISWA, Buffer.from('bukan pdf'), randomUUID(), 'skripsi.pdf');
    expect(((await r.json()) as { error: { code: string } }).error.code).toBe(
      'UNSUPPORTED_FILE_TYPE',
    );
    expect(await saldo(SISWA)).toBe(10000);
  });

  it('KL-1: > 15.000 kata → 422 DOCUMENT_TOO_LONG, tidak ada scan, nol koin', async () => {
    if (!reachable) return;
    const panjang = Array.from({ length: 15_050 }, (_, i) => `k${i}`).join(' ');
    const r = await unggah(SISWA, pdf(panjang));
    expect(r.status).toBe(422);
    const b = (await r.json()) as { error: { code: string; details: { words: number } } };
    expect(b.error.code).toBe('DOCUMENT_TOO_LONG');
    expect(b.error.details.words).toBeGreaterThan(15_000);
    expect(await db.selectFrom('plagiarism_scans').select('id').execute()).toEqual([]);
    expect(await saldo(SISWA)).toBe(10000);
  });

  it('kunci sama + dokumen sama = satu scan, satu hold', async () => {
    if (!reachable) return;
    const k = randomUUID();
    const isi = pdf('dokumen yang sama persis');
    const satu = (await (await unggah(SISWA, isi, k)).json()) as { id: string };
    const dua = (await (await unggah(SISWA, isi, k)).json()) as { id: string };
    expect(dua.id).toBe(satu.id);
    expect(await saldo(SISWA)).toBe(10000 - BIAYA);
  });

  it('GET /scans/:id: milik sendiri 200; milik orang lain dan id asal-asalan 404', async () => {
    if (!reachable) return;
    const { id } = (await (await unggah(SISWA, pdf('punya siswa'))).json()) as { id: string };
    expect((await ambil(SISWA, id)).status).toBe(200);
    expect((await ambil(LAIN, id)).status).toBe(404);
    expect((await ambil(SISWA, 'bukan-uuid')).status).toBe(404);
    expect((await ambil(SISWA, randomUUID())).status).toBe(404);
  });

  it('nama berkas: path dibuang sebelum disimpan', async () => {
    if (!reachable) return;
    const r = await unggah(SISWA, pdf('nama'), randomUUID(), '../../etc/skripsi.pdf');
    expect(r.status).toBe(200);
    expect(((await r.json()) as { filename: string }).filename).toBe('skripsi.pdf');
  });

  it('karakter kontrol di header multipart ditolak parser — 400, nol koin', async () => {
    if (!reachable) return;
    const r = await unggah(SISWA, pdf('nama'), randomUUID(), 'sk\u0007ripsi.pdf');
    expect(r.status).toBe(400);
    expect(await saldo(SISWA)).toBe(10000);
  });

  it('mode demo: setelah job demo, GET menunjukkan done + skor', async () => {
    if (!reachable) return;
    process.env['DEMO_MODE'] = 'true';
    const { id } = (await (await unggah(SISWA, pdf('demo klinik'))).json()) as { id: string };
    await sql`UPDATE plagiarism_scans SET created_at = now() - interval '1 minute' WHERE id = ${id}::uuid`.execute(
      db,
    );
    await app.get(DemoScanService).runOnce();
    const d = (await (await ambil(SISWA, id)).json()) as {
      status: string;
      similarity_score: string;
      word_count: number;
    };
    expect(d.status).toBe('done');
    expect(Number(d.similarity_score)).toBeGreaterThanOrEqual(2);
    expect(d.word_count).toBe(2); // estimasi unggah TIDAK ditimpa null oleh penyelesai
  });
});
