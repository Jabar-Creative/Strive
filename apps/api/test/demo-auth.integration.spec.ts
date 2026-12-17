import { Kysely, sql } from 'kysely';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { createDatabase, type DB } from '../src/infra/kysely';
import {
  DEMO_MIN_PASSWORD_LENGTH,
  MIN_PASSWORD_LENGTH,
  createAuth,
} from '../src/modules/auth/auth.config';
import type { StriveAuth } from '../src/modules/auth/auth.types';

/**
 * Mode demo, sisi auth — `AuthOptions.autoVerifyEmail`.
 *
 * Demo tidak mengirim email, jadi tanpa ini AU-8 memblokir top-up SETIAP
 * pengguna demo selamanya. Yang dibuktikan: (1) nilainya ikut di INSERT
 * registrasi yang sama, (2) tanpa opsi itu perilaku lama tidak berubah, dan
 * (3) reset password TIDAK ikut terbuka — ia tetap mati tanpa pengirim email.
 */

const URL_DEV = 'postgres://strive:strive_dev_only@localhost:55432/strive';
const url = process.env['DATABASE_URL_TEST'] ?? process.env['DATABASE_URL'] ?? URL_DEV;
const SANDI = 'kataSandiPanjang123';
const RAHASIA = 'rahasia-uji-demo-auth-yang-cukup-panjang-0123';

let db: Kysely<DB>;
let demo: StriveAuth;
let biasa: StriveAuth;
let reachable = false;

async function terverifikasi(email: string): Promise<boolean> {
  const r = await db
    .selectFrom('users')
    .select('email_verified')
    .where('email', '=', email)
    .executeTakeFirstOrThrow();
  return r.email_verified;
}

beforeAll(async () => {
  db = createDatabase(url);
  demo = createAuth({ connectionString: url, secret: RAHASIA, autoVerifyEmail: true });
  biasa = createAuth({ connectionString: url, secret: RAHASIA });
  try {
    await db.selectFrom('users').select('id').limit(1).execute();
    reachable = true;
  } catch {
    reachable = false;
  }
});

afterAll(async () => {
  if (db) await db.destroy();
});

beforeEach(async () => {
  if (!reachable) return;
  await sql`TRUNCATE users RESTART IDENTITY CASCADE`.execute(db);
});

describe('autoVerifyEmail (mode demo)', () => {
  it('database siap dipakai', () => {
    expect(reachable, `DATABASE_URL tidak bisa dipakai (${url})`).toBe(true);
  });

  it('pendaftar demo langsung email_verified = true — gerbang top-up AU-8 terbuka', async () => {
    if (!reachable) return;
    await demo.api.signUpEmail({ body: { email: 'demo@uji.test', password: SANDI, name: 'D' } });
    expect(await terverifikasi('demo@uji.test')).toBe(true);
  });

  it('trigger registrasi AU-6 tetap jalan (streaks ikut tertulis)', async () => {
    if (!reachable) return;
    await demo.api.signUpEmail({ body: { email: 'demo2@uji.test', password: SANDI, name: 'D' } });
    const n = await db
      .selectFrom('streaks')
      .innerJoin('users', 'users.id', 'streaks.user_id')
      .select(sql<string>`count(*)`.as('n'))
      .where('users.email', '=', 'demo2@uji.test')
      .executeTakeFirstOrThrow();
    expect(Number(n.n)).toBe(1);
  });

  it('TANPA opsi itu perilaku lama tetap: belum terverifikasi', async () => {
    if (!reachable) return;
    await biasa.api.signUpEmail({ body: { email: 'biasa@uji.test', password: SANDI, name: 'B' } });
    expect(await terverifikasi('biasa@uji.test')).toBe(false);
  });

  it('reset password TIDAK ikut terbuka di demo — tanpa pengirim email ia tetap ditolak', async () => {
    if (!reachable) return;
    await demo.api.signUpEmail({ body: { email: 'reset@uji.test', password: SANDI, name: 'R' } });
    // Dihitung sebelum/sesudah: `auth_verifications` tidak punya FK ke
    // `users`, jadi TRUNCATE di atas tidak membersihkan sisa berkas lain.
    const hitungToken = async () =>
      Number(
        (
          await db
            .selectFrom('auth_verifications')
            .select(sql<string>`count(*)`.as('n'))
            .where('identifier', 'like', 'reset-password:%')
            .executeTakeFirstOrThrow()
        ).n,
      );
    const sebelum = await hitungToken();
    await expect(
      demo.api.requestPasswordReset({ body: { email: 'reset@uji.test', redirectTo: '/reset' } }),
    ).rejects.toThrow();
    expect(await hitungToken()).toBe(sebelum);
  });
});

describe('minPasswordLength (mode demo, sandi bersama `demo123`)', () => {
  it('instance demo menerima dan memverifikasi sandi 7 karakter', async () => {
    if (!reachable) return;
    const pendek = createAuth({
      connectionString: url,
      secret: RAHASIA,
      autoVerifyEmail: true,
      minPasswordLength: DEMO_MIN_PASSWORD_LENGTH,
    });
    await pendek.api.signUpEmail({
      body: { email: 'pendek@uji.test', password: 'demo123', name: 'P' },
    });
    const r = await pendek.api.signInEmail({
      body: { email: 'pendek@uji.test', password: 'demo123' },
    });
    expect(r.token).toBeTruthy();
  });

  it('TANPA opsi itu AU-2 tetap: sandi di bawah 10 karakter ditolak', async () => {
    if (!reachable) return;
    expect(MIN_PASSWORD_LENGTH).toBe(10);
    await expect(
      biasa.api.signUpEmail({
        body: { email: 'pendek2@uji.test', password: 'demo123', name: 'P' },
      }),
    ).rejects.toThrow();
  });
});
