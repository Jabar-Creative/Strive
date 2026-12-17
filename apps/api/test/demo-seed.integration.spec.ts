import { Kysely, sql } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { uuidDari } from '../src/demo-seed/acak';
import { buatZip } from '../src/demo-seed/aset-store';
import { hibahKoin } from '../src/demo-seed/hibah';
import { DemoSeeder, type HasilSeedDemo } from '../src/demo-seed/demo-seeder';
import {
  AKUN_UTAMA,
  PERSONA,
  SANDI_DEMO,
  SQUAD_DEMO,
  STREAK_AKUN_UTAMA,
  emailDari,
} from '../src/demo-seed/persona';
import { createDatabase, type DB } from '../src/infra/kysely';
import { DEMO_MIN_PASSWORD_LENGTH, createAuth } from '../src/modules/auth/auth.config';
import { SquadService } from '../src/modules/squad/squad.service';
import { CoinLedgerService } from '../src/modules/wallet/coin-ledger.service';

/**
 * `pnpm seed:demo` — seeder site demo. Yang dibuktikan:
 *
 *   1. akun demo bisa LOGIN lewat Better-Auth dengan `demo123` (hash-nya
 *      cocok dengan jalur auth sungguhan, bukan sekadar baris yang ada)
 *   2. saldo setiap pengguna = SUM(ledger) — aturan keras 2, setelah ribuan
 *      entri lewat `CoinLedgerService`
 *   3. streak akun utama konsisten dengan attempt-nya dan berhenti KEMARIN
 *   4. squad tidak melewati kapasitas, mentor tidak ikut jadi anggota
 *   5. jalan kedua tidak menambah satu entri ledger pun
 *
 * Menyentuh `users` secara global (TRUNCATE), jadi berkas ini membersihkan
 * sendiri di awal — aman karena `fileParallelism: false`.
 */

const URL_DEV = 'postgres://strive:strive_dev_only@localhost:55432/strive';
const url = process.env['DATABASE_URL_TEST'] ?? process.env['DATABASE_URL'] ?? URL_DEV;

let db: Kysely<DB>;
let reachable = false;
let hasil: HasilSeedDemo;

const seeder = () => new DemoSeeder(db, new CoinLedgerService(), new SquadService(db));

async function jumlahLedger(): Promise<number> {
  const r = await db
    .selectFrom('coin_ledger')
    .select(sql<string>`count(*)`.as('n'))
    .executeTakeFirstOrThrow();
  return Number(r.n);
}

beforeAll(async () => {
  db = createDatabase(url);
  try {
    await db.selectFrom('users').select('id').limit(1).execute();
    reachable = true;
  } catch {
    reachable = false;
    return;
  }
  await sql`TRUNCATE users RESTART IDENTITY CASCADE`.execute(db);

  // Satu track kecil yang pasti ada, apa pun isi database sebelumnya.
  const track = uuidDari('uji:track');
  const modul = uuidDari('uji:modul');
  await db
    .insertInto('tracks')
    .values({ id: track, slug: 'uji-demo-seed', title: 'Uji', is_published: true })
    .onConflict((oc) => oc.doNothing())
    .execute();
  await db
    .insertInto('modules')
    .values({ id: modul, track_id: track, title: 'M' })
    .onConflict((oc) => oc.doNothing())
    .execute();
  for (let i = 0; i < 4; i++) {
    const lesson = uuidDari(`uji:lesson:${i}`);
    await db
      .insertInto('lessons')
      .values({ id: lesson, module_id: modul, title: `L${i}`, sort_order: i })
      .onConflict((oc) => oc.doNothing())
      .execute();
    for (let k = 0; k < 3; k++) {
      await db
        .insertInto('lesson_cards')
        .values({
          id: uuidDari(`uji:kartu:${i}:${k}`),
          lesson_id: lesson,
          kind: 'multiple_choice',
          prompt: 'P',
          sort_order: k,
          content: JSON.stringify({
            options: [
              { id: 'a', text: 'A', correct: true, why: '' },
              { id: 'b', text: 'B', correct: false, why: '' },
            ],
          }),
        })
        .onConflict((oc) => oc.doNothing())
        .execute();
    }
  }

  hasil = await seeder().jalankan();
}, 180_000);

afterAll(async () => {
  if (db) await db.destroy();
});

describe('seed:demo', () => {
  it('database siap dipakai', () => {
    expect(reachable, `DATABASE_URL tidak bisa dipakai (${url})`).toBe(true);
  });

  it('membuat setiap persona, dengan peran yang benar', async () => {
    if (!reachable) return;
    expect(hasil.pengguna).toBe(PERSONA.length);
    const rows = await db
      .selectFrom('users')
      .select(['email', 'role', 'email_verified'])
      .where('email', 'like', '%@strive.demo')
      .execute();
    expect(rows).toHaveLength(PERSONA.length);
    expect(rows.find((r) => r.email === emailDari('admin'))?.role).toBe('superadmin');
    expect(rows.find((r) => r.email === emailDari('mentor'))?.role).toBe('mentor');
    expect(rows.every((r) => r.email_verified)).toBe(true);
  });

  it('akun demo bisa login lewat Better-Auth dengan sandi demo', async () => {
    if (!reachable) return;
    const auth = createAuth({
      connectionString: url,
      secret: 'rahasia-uji-demo-seed-yang-cukup-panjang-0123456',
      minPasswordLength: DEMO_MIN_PASSWORD_LENGTH,
    });
    for (const lokal of ['admin', 'mentor', 'demo']) {
      const r = await auth.api.signInEmail({
        body: { email: emailDari(lokal), password: SANDI_DEMO },
      });
      expect(r.token, lokal).toBeTruthy();
    }
    await expect(
      auth.api.signInEmail({ body: { email: emailDari('demo'), password: 'salah123' } }),
    ).rejects.toThrow();
  });

  it('saldo setiap pengguna = SUM(coin_ledger) — aturan keras 2', async () => {
    if (!reachable) return;
    const selisih = await sql<{ n: string }>`
      SELECT count(*) AS n FROM users u
      WHERE u.coin_balance <> COALESCE((SELECT sum(amount) FROM coin_ledger l WHERE l.user_id = u.id), 0)
    `.execute(db);
    expect(Number(selisih.rows[0]!.n)).toBe(0);
    expect(await jumlahLedger()).toBeGreaterThan(hasil.attempt - 1);
  });

  it('streak akun utama konsisten dan berhenti kemarin (lesson hari ini menaikkannya)', async () => {
    if (!reachable) return;
    const r = await sql<{ current_streak: number; longest_streak: number; kemarin: boolean }>`
      SELECT s.current_streak, s.longest_streak,
             s.last_activity_date = (now() AT TIME ZONE u.timezone)::date - 1 AS kemarin
      FROM streaks s JOIN users u ON u.id = s.user_id
      WHERE u.email = ${emailDari('demo')}
    `.execute(db);
    expect(r.rows[0]).toMatchObject({ current_streak: STREAK_AKUN_UTAMA, kemarin: true });
    const hariIni = await sql<{ n: string }>`
      SELECT count(*) AS n FROM lesson_attempts a JOIN users u ON u.id = a.user_id
      WHERE u.email = ${emailDari('demo')} AND a.attempt_date = (now() AT TIME ZONE u.timezone)::date
    `.execute(db);
    expect(Number(hariIni.rows[0]!.n)).toBe(0);
  });

  it('empat squad dalam kapasitas, mentor dan admin tidak jadi anggota', async () => {
    if (!reachable) return;
    const r = await sql<{ name: string; n: string }>`
      SELECT s.name, count(m.id) AS n FROM squads s
      JOIN squad_members m ON m.squad_id = s.id AND m.left_at IS NULL
      GROUP BY s.name
    `.execute(db);
    expect(r.rows).toHaveLength(SQUAD_DEMO.length);
    for (const x of r.rows) expect(Number(x.n)).toBeGreaterThanOrEqual(8);
    for (const x of r.rows) expect(Number(x.n)).toBeLessThanOrEqual(12);
    const salah = await sql<{ n: string }>`
      SELECT count(*) AS n FROM squad_members m JOIN users u ON u.id = m.user_id
      WHERE u.role <> 'student'
    `.execute(db);
    expect(Number(salah.rows[0]!.n)).toBe(0);
  });

  it('antrean mentor terisi: ada review yang belum divalidasi', async () => {
    if (!reachable) return;
    const r = await db
      .selectFrom('peer_reviews')
      .select(sql<string>`count(*) FILTER (WHERE NOT mentor_checked)`.as('n'))
      .executeTakeFirstOrThrow();
    expect(Number(r.n)).toBeGreaterThan(0);
  });

  it('jalan kedua tidak menambah entri ledger maupun attempt', async () => {
    if (!reachable) return;
    const sebelum = await jumlahLedger();
    const kedua = await seeder().jalankan();
    expect(kedua.attempt).toBe(hasil.attempt);
    expect(kedua.review).toBe(0);
    expect(await jumlahLedger()).toBe(sebelum);
  }, 180_000);

  it('hibah koin lewat ledger, idempoten per label, dan menolak akun non-demo', async () => {
    if (!reachable) return;
    const coins = new CoinLedgerService();
    const email = emailDari(AKUN_UTAMA);
    const a = await hibahKoin(db, coins, email, 100_000, 'uji');
    expect(a.sesudah - a.sebelum).toBe(100_000);
    const b = await hibahKoin(db, coins, email, 100_000, 'uji');
    expect(b.sesudah).toBe(a.sesudah);
    const r = await db
      .selectFrom('users as u')
      .select([
        'u.coin_balance',
        sql<string>`(SELECT sum(amount) FROM coin_ledger WHERE user_id = u.id)`.as('total'),
      ])
      .where('u.email', '=', email)
      .executeTakeFirstOrThrow();
    expect(Number(r.coin_balance)).toBe(Number(r.total));
    await expect(hibahKoin(db, coins, 'orang@contoh.com', 10, 'uji')).rejects.toThrow();
  });
});

describe('buatZip', () => {
  it('menulis tanda tangan zip dan central directory untuk setiap berkas', () => {
    const z = buatZip({ 'a.txt': 'halo', 'b.md': '# judul' });
    expect(z.readUInt32LE(0)).toBe(0x04034b50);
    expect(z.readUInt32LE(z.length - 22)).toBe(0x06054b50);
    expect(z.readUInt16LE(z.length - 22 + 10)).toBe(2);
  });
});
