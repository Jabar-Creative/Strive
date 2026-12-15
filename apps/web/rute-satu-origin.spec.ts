import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import {
  BATAS_BODY_PROXY_MB,
  PATH_WS,
  ruteSatuOrigin,
  tujuanApiInternal,
} from './rute-satu-origin.mjs';

describe('rute satu origin (site demo Railway)', () => {
  it.each([undefined, '', '   '])('kosong (%o) → tidak ada rewrite', (v) => {
    expect(ruteSatuOrigin(v)).toEqual([]);
  });

  it('meneruskan /api (termasuk WebSocket /api/v1/ws) dan /health ke API internal', () => {
    expect(ruteSatuOrigin('http://app.railway.internal:3001/')).toEqual([
      // PERTAMA dan mempertahankan garis miring — engine.io menuntutnya.
      { source: '/api/v1/ws/', destination: 'http://app.railway.internal:3001/api/v1/ws/' },
      { source: '/api/:path*', destination: 'http://app.railway.internal:3001/api/:path*' },
      { source: '/health', destination: 'http://app.railway.internal:3001/health' },
      { source: '/health/:path*', destination: 'http://app.railway.internal:3001/health/:path*' },
    ]);
  });

  it.each([
    ['app.railway.internal:3001', /bukan URL|http\(s\)/],
    ['ftp://app:21', /http\(s\)/],
    // Path diam-diam menggandakan prefiks (`/api/api/v1`) — ditolak saat build.
    ['http://app:3001/api', /tanpa path/],
  ])('menolak %s', (v, pola) => {
    expect(() => tujuanApiInternal(v)).toThrow(pola);
  });

  it('path WebSocket sama dengan yang dipakai klien socket.io', () => {
    const klien = readFileSync(new URL('./lib/leaderboard-live.ts', import.meta.url), 'utf8');
    expect(klien).toContain(`path: '${PATH_WS}'`);
  });

  it('batas body proxy di atas unggahan klinik terbesar yang diterima API', () => {
    // Di bawah batas ini Next memotong body lalu menjawab 500 polos — pengguna
    // tidak pernah melihat `413 FILE_TOO_LARGE` milik API.
    const sumber = readFileSync(
      new URL('../api/src/modules/scan/document-upload.service.ts', import.meta.url),
      'utf8',
    );
    const cocok = /MAX_UPLOAD_BYTES = (\d+) \* 1024 \* 1024/.exec(sumber);
    expect(cocok, 'bentuk MAX_UPLOAD_BYTES berubah — perbarui spec ini').not.toBeNull();
    expect(BATAS_BODY_PROXY_MB).toBeGreaterThan(Number(cocok?.[1]));
  });
});
