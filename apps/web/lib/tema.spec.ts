import { readFileSync } from 'node:fs';
import path from 'node:path';

import { colorTokens } from '@strive/ui';
import { describe, expect, it } from 'vitest';

import { AA_NORMAL_TEXT_THRESHOLD, contrastRatio } from '@/app/%5Fspecimen/contrast';

import { bacaTema, pakaiGelap, SKRIP_TEMA } from './tema';

describe('mode warna', () => {
  it('nilai tersimpan yang tidak dikenal jatuh ke "sistem"', () => {
    expect(bacaTema(null)).toBe('sistem');
    expect(bacaTema('dark')).toBe('sistem');
    expect(bacaTema('gelap')).toBe('gelap');
    expect(bacaTema('terang')).toBe('terang');
  });

  it('"sistem" mengikuti OS, pilihan eksplisit menang atas OS', () => {
    expect(pakaiGelap('sistem', true)).toBe(true);
    expect(pakaiGelap('sistem', false)).toBe(false);
    expect(pakaiGelap('terang', true)).toBe(false);
    expect(pakaiGelap('gelap', false)).toBe(true);
  });

  it('skrip <head> memutuskan sama dengan pakaiGelap untuk setiap kombinasi', () => {
    for (const simpan of [null, 'terang', 'gelap', 'ngawur']) {
      for (const os of [true, false]) {
        const kelas = new Set<string>();
        const jalankan = new Function('localStorage', 'window', 'document', SKRIP_TEMA);
        jalankan(
          { getItem: () => simpan },
          { matchMedia: () => ({ matches: os }) },
          {
            documentElement: {
              classList: {
                toggle: (k: string, on: boolean) => (on ? kelas.add(k) : kelas.delete(k)),
              },
            },
          },
        );
        expect(kelas.has('dark'), `${simpan}/${os}`).toBe(pakaiGelap(bacaTema(simpan), os));
      }
    }
  });
});

/**
 * Pasangan teks/latar yang pecah di mode gelap sebelum audit 20 Des 2026
 * (lime di atas lime, teks terang di atas lime). Dihitung dari token, bukan
 * dari screenshot, supaya mengubah satu nilai hex yang membuat pasangannya
 * gagal AA langsung merah.
 */
describe('kontras pasangan aman mode gelap', () => {
  const pasangan: Array<[keyof typeof colorTokens, keyof typeof colorTokens]> = [
    ['on-brand', 'brand'],
    ['on-lime', 'lime-300'],
    ['on-panel', 'panel'],
    ['lime-300', 'panel'],
  ];
  for (const mode of ['light', 'dark'] as const) {
    for (const [teks, latar] of pasangan) {
      it(`${teks} di atas ${latar} (${mode}) >= 4.5:1`, () => {
        const r = contrastRatio(colorTokens[teks][mode], colorTokens[latar][mode]);
        expect(r).toBeGreaterThanOrEqual(AA_NORMAL_TEXT_THRESHOLD);
      });
    }
  }

  it('globals.css dan packages/ui/src/tokens memakai hex yang sama untuk token baru', () => {
    const css = readFileSync(path.resolve(__dirname, '../app/globals.css'), 'utf8').toLowerCase();
    for (const nama of ['on-brand', 'on-lime', 'panel', 'on-panel'] as const) {
      for (const mode of ['light', 'dark'] as const) {
        expect(css).toContain(`--color-${nama}: ${colorTokens[nama][mode].toLowerCase()};`);
      }
    }
  });
});
