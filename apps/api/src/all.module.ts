import { Module } from '@nestjs/common';

import { AppModule } from './app.module';
import { WorkerModule } from './workers';

/**
 * `MODE=all` — API dan worker dalam SATU proses. Khusus site demo; pagarnya
 * ada di `common/mode-proses.ts`, alasannya juga di sana.
 *
 * Dua modul akar diimpor apa adanya, bukan disalin daftarnya: Nest
 * menyatukan modul berdasarkan kelas, jadi `KyselyModule`, `RedisModule`,
 * `CareerModule`, dan seterusnya berdiri SEKALI dan dipakai bersama. Satu pool
 * Postgres, satu set koneksi Redis — itu sumber penghematannya, selain satu
 * runtime Node yang hilang.
 *
 * Hook `onApplicationBootstrap` milik `PenjadwalService` dan
 * `AiDispatchService` berjalan saat `app.listen()` → `init()`, sama seperti
 * di `MODE=worker`. Penjaganya `all.module.spec.ts`.
 */
@Module({ imports: [AppModule, WorkerModule] })
export class AllModule {}
