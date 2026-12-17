#!/usr/bin/env node
// `pnpm seed:demo` — isi site demo: konten belajar tambahan, 44 akun bersandi
// `demo123`, riwayat 30 hari, squad, review, notifikasi, dan berkas store.
//
// Urutannya:
//   1. `seed:content` untuk contoh-track.json + db/seeds/content/demo/*.json
//   2. build apps/api (seeder-nya TypeScript, memakai CoinLedgerService asli)
//   3. node apps/api/dist/demo-seed/cli.js
//
// Prasyarat: migrasi dan `pnpm seed` sudah jalan, DEMO_MODE=true. Lihat
// db/seeds/README.md bagian "Site demo".
import { spawnSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

import { muatEnv } from './env-berkas.mjs';
import { resolveBin } from './resolve-bin.mjs';

muatEnv();

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const apiDir = path.join(root, 'apps', 'api');

function jalankan(label, args, cwd = root) {
  console.log(`[seed:demo] ${label}`);
  const r = spawnSync(process.execPath, args, { cwd, stdio: 'inherit', env: process.env });
  if (r.status !== 0) {
    console.error(`[seed:demo] gagal di langkah: ${label}`);
    process.exit(r.status ?? 1);
  }
}

if ((process.env.DEMO_MODE ?? '').toLowerCase() !== 'true') {
  console.error(
    '[seed:demo] DEMO_MODE=true wajib. Akun bersandi bersama tidak boleh ada di luar site demo.',
  );
  process.exit(1);
}

const konten = path.join(root, 'db', 'seeds', 'content');
const berkas = [
  path.join(konten, 'contoh-track.json'),
  ...readdirSync(path.join(konten, 'demo'))
    .filter((f) => f.endsWith('.json'))
    .sort()
    .map((f) => path.join(konten, 'demo', f)),
];
// `seed:content` mengganti isi track lewat hapus-lalu-sisip, dan itu DITOLAK
// begitu lesson-nya pernah dikerjakan (db/seeds/README.md, "Batas yang perlu
// diketahui"). Jadi track yang lesson-nya SUDAH dikerjakan dilewati, bukan
// diimpor ulang — itulah yang membuat perintah ini aman dijalankan dua kali.
// Track yang ada tapi belum pernah dikerjakan siapa pun boleh diganti isinya:
// hapus-lalu-sisip tidak menabrak FK apa pun, dan konten yang diperkaya di
// repo (mis. track ke-4) memang perlu sampai ke database demo.
const klien = new pg.Client({ connectionString: process.env.DATABASE_URL });
await klien.connect();
const ada = new Set(
  (
    await klien.query(
      `SELECT DISTINCT t.slug FROM tracks t
         JOIN modules m ON m.track_id = t.id
         JOIN lessons l ON l.module_id = m.id
        WHERE EXISTS (SELECT 1 FROM lesson_attempts a WHERE a.lesson_id = l.id)`,
    )
  ).rows.map((r) => r.slug),
);
await klien.end();

for (const f of berkas) {
  const slug = JSON.parse(readFileSync(f, 'utf8')).track?.slug;
  if (ada.has(slug)) {
    // Isinya tidak diganti (hapus-lalu-sisip ditolak FK attempt), tapi
    // kartu/lesson/modul BARU di berkasnya tetap ditambahkan lewat mode
    // aditif — ia tidak pernah menghapus, jadi aman untuk lesson berriwayat.
    jalankan(`konten ${slug} sudah dikerjakan pengguna, tambah kartu baru saja`, [
      path.join(root, 'db', 'seeds', 'seed-content.mjs'),
      f,
      '--tambah-kartu',
    ]);
    continue;
  }
  jalankan(`konten ${path.relative(root, f)}`, [
    path.join(root, 'db', 'seeds', 'seed-content.mjs'),
    f,
  ]);
}

if (process.argv.includes('--hanya-konten')) {
  // Untuk menambah track baru ke database demo yang riwayatnya SUDAH disemai
  // di hari lain — seeder riwayat tidak dijalankan ulang (lihat README).
  console.log('[seed:demo] hanya konten (--hanya-konten), seeder riwayat dilewati');
  process.exit(0);
}

if (process.argv.includes('--tanpa-build')) {
  console.log('[seed:demo] build dilewati (--tanpa-build)');
} else {
  jalankan('build apps/api', [resolveBin(apiDir, '@nestjs/cli', 'nest'), 'build'], apiDir);
}

jalankan('akun + riwayat', [path.join(apiDir, 'dist', 'demo-seed', 'cli.js')], apiDir);
