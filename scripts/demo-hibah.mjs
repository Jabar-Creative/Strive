#!/usr/bin/env node
// `pnpm demo:hibah <email> <jumlah> [label]` — koin untuk akun demo, lewat
// CoinLedgerService (entri `adjust`). Lihat apps/api/src/demo-seed/hibah-cli.ts.
// Prasyarat: DEMO_MODE=true dan DATABASE_URL menunjuk database demo.
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { muatEnv } from './env-berkas.mjs';
import { resolveBin } from './resolve-bin.mjs';

muatEnv();

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const apiDir = path.join(root, 'apps', 'api');

if ((process.env.DEMO_MODE ?? '').toLowerCase() !== 'true') {
  console.error('[demo:hibah] DEMO_MODE=true wajib.');
  process.exit(1);
}

function jalankan(args) {
  const r = spawnSync(process.execPath, args, { cwd: apiDir, stdio: 'inherit', env: process.env });
  if (r.status !== 0) process.exit(r.status ?? 1);
}

if (!process.argv.includes('--tanpa-build')) {
  jalankan([resolveBin(apiDir, '@nestjs/cli', 'nest'), 'build']);
}
jalankan([
  path.join(apiDir, 'dist', 'demo-seed', 'hibah-cli.js'),
  ...process.argv.slice(2).filter((a) => a !== '--tanpa-build'),
]);
