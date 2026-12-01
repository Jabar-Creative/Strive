import { afterEach, describe, expect, it } from 'vitest';

import { kunciMidtransDemo, modeDemo, pastikanDemoTidakBercampur } from './demo';

const DIPAKAI = [
  'DEMO_MODE',
  'AUTH_SECRET',
  'MIDTRANS_SERVER_KEY',
  'MIDTRANS_CLIENT_KEY',
  'MIDTRANS_IS_PRODUCTION',
  'COPYLEAKS_API_KEY',
  'COPYLEAKS_WEBHOOK_SECRET',
];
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

describe('modeDemo — hanya `true` yang menyalakan', () => {
  it.each([
    [undefined, false],
    ['', false],
    ['   ', false],
    ['false', false],
    ['1', false],
    ['yes', false],
    ['true', true],
    ['TRUE', true],
    [' true ', true],
  ])('DEMO_MODE=%j → %s', (nilai, harap) => {
    setel({ DEMO_MODE: nilai });
    expect(modeDemo()).toBe(harap);
  });
});

describe('pastikanDemoTidakBercampur — boot ditolak bila demo bercampur vendor asli', () => {
  it('demo mati: kredensial apa pun boleh', () => {
    setel({ MIDTRANS_SERVER_KEY: 'SB-Mid-server-x', MIDTRANS_IS_PRODUCTION: 'true' });
    expect(() => pastikanDemoTidakBercampur()).not.toThrow();
  });

  it('demo nyala tanpa kredensial vendor: boleh boot', () => {
    setel({ DEMO_MODE: 'true', MIDTRANS_SERVER_KEY: '', MIDTRANS_IS_PRODUCTION: 'false' });
    expect(() => pastikanDemoTidakBercampur()).not.toThrow();
  });

  it.each([
    ['MIDTRANS_SERVER_KEY', 'SB-Mid-server-x'],
    ['MIDTRANS_CLIENT_KEY', 'SB-Mid-client-x'],
    ['COPYLEAKS_API_KEY', 'kunci'],
    ['COPYLEAKS_WEBHOOK_SECRET', 'rahasia'],
    ['MIDTRANS_IS_PRODUCTION', 'true'],
  ])('demo nyala + %s terisi → melempar dan menyebut variabelnya', (nama, nilai) => {
    setel({ DEMO_MODE: 'true', [nama]: nilai });
    expect(() => pastikanDemoTidakBercampur()).toThrow(nama);
  });
});

describe('kunciMidtransDemo — rahasia turunan, bukan konstanta', () => {
  it('tanpa AUTH_SECRET kosong — tandaTanganSah menolak semuanya (gagal tertutup)', () => {
    setel({});
    expect(kunciMidtransDemo()).toBe('');
  });

  it('bergantung pada AUTH_SECRET dan tidak sama dengannya', () => {
    setel({ AUTH_SECRET: 'a'.repeat(40) });
    const satu = kunciMidtransDemo();
    setel({ AUTH_SECRET: 'b'.repeat(40) });
    const dua = kunciMidtransDemo();
    expect(satu).toMatch(/^[0-9a-f]{64}$/);
    expect(satu).not.toBe(dua);
    expect(satu).not.toContain('a'.repeat(40));
  });
});
