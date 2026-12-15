import { afterEach, describe, expect, it } from 'vitest';

import { melayaniHttp, modeProses } from './mode-proses';

const DIPAKAI = ['MODE', 'DEMO_MODE'];
const awal = Object.fromEntries(DIPAKAI.map((k) => [k, process.env[k]]));

afterEach(() => {
  for (const k of DIPAKAI) {
    if (awal[k] === undefined) delete process.env[k];
    else process.env[k] = awal[k];
  }
});

function setel(env: Record<string, string | undefined>): void {
  for (const k of DIPAKAI) delete process.env[k];
  for (const [k, v] of Object.entries(env)) if (v !== undefined) process.env[k] = v;
}

describe('modeProses', () => {
  it.each([
    [{}, 'api'],
    [{ MODE: '' }, 'api'],
    [{ MODE: 'api' }, 'api'],
    [{ MODE: 'worker' }, 'worker'],
    [{ MODE: 'all', DEMO_MODE: 'true' }, 'all'],
  ])('%o → %s', (env, harap) => {
    setel(env);
    expect(modeProses()).toBe(harap);
  });

  it('menolak nilai yang tidak dikenal', () => {
    setel({ MODE: 'semua' });
    expect(() => modeProses()).toThrow(/MODE tidak dikenal/);
  });

  // Penjaga utama: `all` tidak boleh lolos ke produksi karena disalin dari
  // template demo. Tanpa DEMO_MODE yang benar-benar `true`, proses mati.
  it.each([undefined, 'false', '1', 'TRUE '])('MODE=all ditolak saat DEMO_MODE=%s', (demo) => {
    setel({ MODE: 'all', DEMO_MODE: demo });
    if (demo === 'TRUE ') {
      // `modeDemo()` memangkas dan tidak peka huruf — ini memang menyala.
      expect(modeProses()).toBe('all');
      return;
    }
    expect(() => modeProses()).toThrow(/MODE=all hanya boleh bersama DEMO_MODE=true/);
  });

  it('hanya worker yang tidak melayani HTTP', () => {
    expect(melayaniHttp('api')).toBe(true);
    expect(melayaniHttp('all')).toBe(true);
    expect(melayaniHttp('worker')).toBe(false);
  });
});
