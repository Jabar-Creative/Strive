import 'reflect-metadata';

import { Logger } from '@nestjs/common';

import { modeDemo } from '../common/demo';
import { createDatabase } from '../infra/kysely';
import { StorageService, bucketAssets, createS3FromEnv } from '../infra/storage';
import { SquadService } from '../modules/squad/squad.service';
import { CoinLedgerService } from '../modules/wallet/coin-ledger.service';
import { zipAset } from './aset-store';
import { DemoSeeder } from './demo-seeder';
import { DOMAIN_DEMO, PERSONA, SANDI_DEMO, emailDari } from './persona';

/**
 * `pnpm seed:demo` — mengisi site demo dengan akun dan riwayat yang terlihat
 * hidup. Dijalankan dari `apps/api/dist`, jadi `pnpm --filter @strive/api
 * build` dulu (perintah root melakukannya).
 *
 * Menolak berjalan tanpa `DEMO_MODE=true`: akun bersandi `demo123` di
 * database produksi adalah pintu yang terbuka untuk siapa pun.
 */
async function main(): Promise<void> {
  const log = new Logger('seed:demo');

  if (!modeDemo()) {
    throw new Error(
      'seed:demo hanya untuk DEMO_MODE=true. Akun bersandi bersama tidak boleh ada di luar site demo.',
    );
  }

  const db = createDatabase();
  try {
    const seeder = new DemoSeeder(db, new CoinLedgerService(), new SquadService(db), (m) =>
      log.log(m),
    );
    const hasil = await seeder.jalankan();
    log.log(`Selesai: ${JSON.stringify(hasil)}`);

    if (process.env['SEED_DEMO_SKIP_ASSETS'] === 'true') {
      log.warn('Unggah aset store dilewati (SEED_DEMO_SKIP_ASSETS=true).');
    } else {
      const storage = new StorageService(createS3FromEnv());
      const items = await db.selectFrom('store_items').select(['slug', 'asset_key']).execute();
      let diunggah = 0;
      for (const it of items) {
        const zip = zipAset(it.slug);
        if (!zip || (await storage.exists(bucketAssets(), it.asset_key))) continue;
        await storage.put({
          bucket: bucketAssets(),
          key: it.asset_key,
          body: zip,
          contentType: 'application/zip',
        });
        diunggah++;
      }
      log.log(`${diunggah} berkas store diunggah ke bucket ${bucketAssets()}`);
    }

    const peran = (r: string) => PERSONA.filter((p) => p.role === r).map((p) => emailDari(p.lokal));
    log.log(`Akun (@${DOMAIN_DEMO}, sandi ${SANDI_DEMO}):`);
    log.log(`  superadmin: ${peran('superadmin').join(', ')}`);
    log.log(`  mentor    : ${peran('mentor').join(', ')}`);
    log.log(
      `  student   : ${peran('student')[0]} (utama) + ${peran('student').length - 1} lainnya`,
    );
  } finally {
    await db.destroy();
  }
}

main().catch((e: unknown) => {
  new Logger('seed:demo').error(e instanceof Error ? (e.stack ?? e.message) : String(e));
  process.exit(1);
});
