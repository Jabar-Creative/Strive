import 'reflect-metadata';

import { Logger } from '@nestjs/common';

import { modeDemo } from '../common/demo';
import { createDatabase } from '../infra/kysely';
import { CoinLedgerService } from '../modules/wallet/coin-ledger.service';
import { hibahKoin } from './hibah';
import { DOMAIN_DEMO } from './persona';

/**
 * `pnpm demo:hibah <email> <jumlah> [label]` — menambah koin ke akun demo
 * supaya fitur berbayar bisa dicoba tanpa top-up berulang.
 *
 * Lewat `CoinLedgerService.write` sebagai entri `adjust` (aturan keras 1–3):
 * saldo tetap sama dengan SUM(ledger), dan jejaknya terlihat di dompet serta
 * di konsol admin. Kunci idempotensinya `demo-hibah:<email>:<label>`, jadi
 * menjalankan ulang perintah yang sama tidak menggandakan koin; hibah kedua
 * butuh label lain.
 *
 * Hanya untuk DEMO_MODE=true dan hanya untuk akun @strive.demo — koin gratis
 * untuk akun sungguhan adalah lubang, bukan fitur.
 */
async function main(): Promise<void> {
  const log = new Logger('demo:hibah');
  if (!modeDemo()) throw new Error('demo:hibah hanya untuk DEMO_MODE=true.');

  const [email, jumlahTeks, label = 'awal'] = process.argv.slice(2);
  const jumlah = Number(jumlahTeks);
  if (!email || !email.toLowerCase().endsWith(`@${DOMAIN_DEMO}`)) {
    throw new Error(`Pakai: demo:hibah <email @${DOMAIN_DEMO}> <jumlah> [label]`);
  }
  if (!Number.isSafeInteger(jumlah) || jumlah <= 0 || jumlah > 1_000_000) {
    throw new Error('Jumlah harus bilangan bulat 1..1.000.000');
  }

  const db = createDatabase();
  try {
    const h = await hibahKoin(db, new CoinLedgerService(), email, jumlah, label);
    log.log(`${email}: saldo ${h.sebelum} -> ${h.sesudah}`);
  } finally {
    await db.destroy();
  }
}

main().catch((e: unknown) => {
  new Logger('demo:hibah').error(e instanceof Error ? (e.stack ?? e.message) : String(e));
  process.exit(1);
});
