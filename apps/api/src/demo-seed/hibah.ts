import type { Kysely } from 'kysely';

import type { DB } from '../infra/kysely';
import type { CoinLedgerService } from '../modules/wallet/coin-ledger.service';
import { DOMAIN_DEMO } from './persona';

/**
 * Hibah koin untuk akun demo — entri `adjust` lewat CoinLedgerService
 * (aturan keras 1–3). Idempoten per `(email, label)`: kunci ledger
 * `demo-hibah:<email>:<label>`, jadi perintah yang diulang tidak menggandakan.
 */
export async function hibahKoin(
  db: Kysely<DB>,
  coins: CoinLedgerService,
  email: string,
  jumlah: number,
  label: string,
): Promise<{ sebelum: number; sesudah: number }> {
  const e = email.toLowerCase();
  if (!e.endsWith(`@${DOMAIN_DEMO}`)) throw new Error(`Hanya akun @${DOMAIN_DEMO}`);
  if (!Number.isSafeInteger(jumlah) || jumlah <= 0 || jumlah > 1_000_000) {
    throw new Error('Jumlah harus bilangan bulat 1..1.000.000');
  }
  const user = await db
    .selectFrom('users')
    .select(['id', 'coin_balance'])
    .where('email', '=', e)
    .executeTakeFirst();
  if (!user) throw new Error(`Akun ${e} tidak ditemukan — jalankan seed:demo dulu.`);

  await db.transaction().execute((trx) =>
    coins.write(trx, {
      userId: user.id,
      entryType: 'adjust',
      amount: jumlah,
      idempotencyKey: `demo-hibah:${e}:${label}`,
      note: `demo: hibah koin (${label})`,
    }),
  );
  const sesudah = await db
    .selectFrom('users')
    .select('coin_balance')
    .where('id', '=', user.id)
    .executeTakeFirstOrThrow();
  return { sebelum: Number(user.coin_balance), sesudah: Number(sesudah.coin_balance) };
}
