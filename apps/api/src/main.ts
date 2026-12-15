import 'reflect-metadata';
import { json } from 'body-parser';
import { NestApplication, NestFactory } from '@nestjs/core';
import { Logger } from '@nestjs/common';
import { AppModule } from './app.module';
import { AllModule } from './all.module';
import {
  StructuredLogger,
  appOrigins,
  headerKeamanan,
  modeProses,
  pastikanDemoTidakBercampur,
  type ModeProses,
} from './common';
import { ruteHealthTanpaPrefiks } from './modules/health';
import { RedisIoAdapter } from './realtime';
import { WorkerModule } from './workers';

/**
 * Satu image, dua peran — dipilih lewat `MODE`.
 *
 *   MODE=api     REST + WebSocket gateway dalam SATU proses (docs/PRD.md §8.1)
 *   MODE=worker  pool BullMQ: outbox, scan, ai-dispatch, notify, league-rollup,
 *                reconcile-balance, reaper. Tidak mendengarkan HTTP.
 *   MODE=all     keduanya dalam satu proses — HANYA site demo, ditolak tanpa
 *                DEMO_MODE=true. Lihat `common/mode-proses.ts`.
 *
 * Worker dipisah dari API karena pekerjaan menit-an tidak boleh menahan koneksi
 * HTTP, dan skalanya independen dari trafik (docs/PRD.md §8.2).
 */
/** Prefiks rute API — docs/PRD.md §10. Satu konstanta supaya parser CV dan prefiks global tidak menyimpang. */
const PREFIKS_API = 'api/v1';

async function bootstrapApi(mode: Exclude<ModeProses, 'worker'>): Promise<void> {
  const port = Number(process.env['API_PORT'] ?? 3001);
  // `rawBody: true` — WAJIB, dan kalau hilang yang rusak cuma di PRODUKSI.
  //
  // Verifikasi tanda tangan webhook (Midtrans & Copyleaks) dihitung atas BYTE
  // yang dikirim. Tanpa opsi ini `req.rawBody` undefined, controller jatuh ke
  // `JSON.stringify(body)`, dan hasilnya berbeda dari aslinya begitu urutan
  // kunci atau spasi berbeda — tanda tangan yang sah pun ditolak.
  //
  // Test integrasi memakai `createNestApplication({ rawBody: true })` sendiri,
  // jadi ia TIDAK akan menangkap kalau baris ini hilang dari sini.
  // Logger JSON terstruktur (R-04, §17.1) dipasang SEBELUM modul dirakit,
  // supaya galat saat boot pun ikut terstruktur — dan galat saat boot justru
  // yang paling sering dibaca dari log agregat, bukan dari terminal.
  const app = await NestFactory.create<NestApplication>(mode === 'all' ? AllModule : AppModule, {
    rawBody: true,
    logger: new StructuredLogger(),
    // Parser default Express dibongkar DAN dipasang ulang manual di bawah —
    // satu-satunya cara resmi menaikkan batas body untuk unggahan CV inline
    // AI-07 (base64 PDF/DOCX sampai ~11 MB) tanpa melepas tangkapan `rawBody`
    // milik webhook. `useBodyParser` platform-express lewat jalur pemasangan
    // yang sama dengan `rawBody: true` (adaptor memasang parser lalu
    // mendaftarkan rawBodyRequestListener atasnya), jadi tanda tangan
    // Midtrans/Copyleaks tetap dihitung atas byte asli.
    bodyParser: false,
  });

  // Batas 11 MB = `cvGenerateRequestSchema.document_base64.max(11_000_000)`
  // + amplop JSON — HANYA untuk rute CV, dipasang lebih dulu sehingga parser
  // global di bawahnya melewati request yang sudah di-parse (`req._body`).
  //
  // Bukan 11 MB untuk semua rute: parsing terjadi SEBELUM guard dan rate
  // limiter, jadi batas global sebesar itu membuat siapa pun — tanpa sesi —
  // bisa mengirim JSON 11 MB berulang-ulang ke `/auth/sign-in` dan membakar
  // CPU sebelum ada yang sempat menolak. Rute CV tidak butuh `rawBody`
  // (bukan webhook), jadi parser khususnya tidak memasang tangkapan itu.
  app.use(`/${PREFIKS_API}/career/cv`, json({ limit: '11mb' }));

  // Rute lain: batas bawaan body-parser (100 kb), dengan `rawBody` utuh untuk
  // tanda tangan webhook Midtrans/Copyleaks.
  app.useBodyParser('json');
  app.useBodyParser('urlencoded', { extended: true });

  // Prefiks /api/v1 — docs/PRD.md §10. `/health` dikecualikan agar probe
  // orkestrator tidak ikut terpengaruh saat versi API naik.
  // Daftarnya diturunkan dari metadata `HealthController`, bukan diketik di
  // sini. `exclude: ['health']` yang dulu tertulis mengecualikan path PERSIS
  // `health` saja, jadi `/health/ready` mendarat di `/api/v1/health/ready` —
  // dan seluruh alasan pengecualian ini ada adalah supaya probe orkestrator
  // TIDAK ikut berubah. Lihat `rute-tanpa-prefiks.ts`.
  app.setGlobalPrefix(PREFIKS_API, { exclude: ruteHealthTanpaPrefiks() });

  // Header keamanan §16.1 — DIPASANG SEBELUM rute apa pun, supaya respons
  // galat dan 404 ikut membawanya.
  app.use(headerKeamanan());

  // CORS SEKALI DI SINI, terbatas ketat (A-03): web dan API berjalan di port
  // berbeda, dan cookie sesi httpOnly hanya terkirim lintas origin kalau
  // respons eksplisit mengizinkan origin + credentials. Origin dipin ke
  // APP_URL — BUKAN true/false, memakai `origin: true` berarti CORS longgar
  // dan itu masuk daftar jebakan keamanan repo ini.
  //
  // `appOrigins()`, bukan `process.env['APP_URL'] ?? …` — `??` meloloskan
  // string KOSONG, dan paket `cors` membaca origin falsy sebagai `*`
  // (temuan audit R-03).
  app.enableCors({ origin: appOrigins(), credentials: true });

  // Adapter Redis pub/sub untuk WebSocket (RT-2) — DITUNGGU sebelum listen.
  // Tanpa adapter, event hanya sampai ke klien di instance yang sama; dengan
  // dua instance, separuh anggota squad tidak pernah menerima pembaruan, dan
  // tidak ada galat apa pun karena tiap instance mengira pengirimannya sukses.
  const wsAdapter = new RedisIoAdapter(app);
  await wsAdapter.connect();
  app.useWebSocketAdapter(wsAdapter);

  await app.listen(port);
  new Logger('bootstrap').log(`API mendengarkan di :${port} (MODE=${mode})`);
}

async function bootstrapWorker(): Promise<void> {
  // Konteks aplikasi tanpa HTTP listener.
  await NestFactory.createApplicationContext(WorkerModule, { logger: new StructuredLogger() });
  new Logger('bootstrap').log('Worker pool hidup (MODE=worker)');
}

async function bootstrap(): Promise<void> {
  const mode = modeProses();
  // Mode demo yang bercampur kredensial vendor asli ditolak SEBELUM modul apa
  // pun dirakit, untuk SETIAP mode proses — lihat `common/demo.ts`.
  pastikanDemoTidakBercampur();
  if (mode === 'worker') {
    await bootstrapWorker();
    return;
  }
  await bootstrapApi(mode);
}

void bootstrap();
