import { describe, expect, it } from 'vitest';

import {
  kategoriSkor,
  koinDikembalikan,
  labelStatus,
  masihBerjalan,
  pesanGalat,
  ringkasanBiaya,
  skorAngka,
  teksEstimasi,
  tolakSebelumKirim,
} from './klinik';

describe('K-04 — biaya SEBELUM kirim (KL-11)', () => {
  it('cukup / kurang dihitung dari saldo; saldo belum termuat = tidak diketahui', () => {
    expect(ringkasanBiaya(2400, 10000)).toEqual({
      biaya: 2400,
      saldo: 10000,
      cukup: true,
      kurang: 0,
    });
    expect(ringkasanBiaya(2400, 1000)).toMatchObject({ cukup: false, kurang: 1400 });
    expect(ringkasanBiaya(2400, null)).toMatchObject({ cukup: null });
  });
});

describe('K-04 — penolakan klien sebelum unggahan berbayar', () => {
  it('ukuran, tipe, dan batas kata', () => {
    expect(tolakSebelumKirim(26 * 1024 * 1024, 100)).toMatch(/25 MB/);
    expect(tolakSebelumKirim(1000, null)).toMatch(/PDF dan DOCX/);
    expect(tolakSebelumKirim(1000, 15_001)).toMatch(/Pecah per bab/);
    expect(tolakSebelumKirim(1000, 15_000)).toBeNull();
    // 0 = tidak bisa diperkirakan (PDF pindaian) — server yang memutuskan.
    expect(tolakSebelumKirim(1000, 0)).toBeNull();
  });

  it('teks estimasi', () => {
    expect(teksEstimasi(1234)).toBe('± 1.234 kata');
    expect(teksEstimasi(0)).toMatch(/tidak bisa diperkirakan/);
  });
});

describe('K-04 — status dan skor', () => {
  it('label sesuai wireframe; polling hanya selagi berjalan; gagal = koin kembali', () => {
    expect(
      ['queued', 'running', 'done', 'failed', 'released'].map((s) => labelStatus(s as never)),
    ).toEqual(['Antre', 'Memindai', 'Selesai', 'Gagal', 'Dibatalkan']);
    expect(masihBerjalan('queued')).toBe(true);
    expect(masihBerjalan('done')).toBe(false);
    expect(koinDikembalikan('released')).toBe(true);
    expect(koinDikembalikan('done')).toBe(false);
  });

  it('skor string numeric → angka; null tetap null', () => {
    expect(skorAngka({ similarity_score: '12.50' })).toBe(12.5);
    expect(skorAngka({ similarity_score: null })).toBeNull();
    expect(skorAngka({ similarity_score: 'bukan' })).toBeNull();
  });

  it('kategori tampilan', () => {
    expect(kategoriSkor(5)).toBe('rendah');
    expect(kategoriSkor(20)).toBe('sedang');
    expect(kategoriSkor(45)).toBe('tinggi');
  });

  it('pesan bercabang pada code, kode asing jatuh ke pesan umum', () => {
    expect(pesanGalat('INSUFFICIENT_COINS')).toMatch(/Saldo/);
    expect(pesanGalat('KODE_ANEH')).toMatch(/Coba lagi/);
  });
});
