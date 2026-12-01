import { describe, expect, it } from 'vitest';

import {
  type Penyimpan,
  adalahDaftarTeks,
  bacaFeedbackWawancara,
  bacaReviewStatement,
  bolehKirim,
  hapusDraf,
  labelStatus,
  menungguAi,
  muatDraf,
  pesanGalat,
  simpanDraf,
  validasiJawaban,
  validasiStatement,
} from './mastery';

function penyimpanPeta(): Penyimpan & { isi: Map<string, string> } {
  const isi = new Map<string, string>();
  return {
    isi,
    getItem: (k) => isi.get(k) ?? null,
    setItem: (k, v) => void isi.set(k, v),
    removeItem: (k) => void isi.delete(k),
  };
}

describe('MT-6 — autosave draf', () => {
  it('draf tersimpan lalu termuat kembali; dihapus setelah dikirim', () => {
    const p = penyimpanPeta();
    simpanDraf(p, 'sesi-1', ['a', 'b', '', '', '']);
    expect(muatDraf(p, 'sesi-1', adalahDaftarTeks)).toEqual(['a', 'b', '', '', '']);
    hapusDraf(p, 'sesi-1');
    expect(muatDraf(p, 'sesi-1', adalahDaftarTeks)).toBeNull();
  });

  it('penyimpanan yang melempar (mode privat, penuh) tidak menghentikan apa pun', () => {
    const rusak: Penyimpan = {
      getItem: () => {
        throw new Error('SecurityError');
      },
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
      removeItem: () => {
        throw new Error('x');
      },
    };
    expect(() => simpanDraf(rusak, 's', ['a'])).not.toThrow();
    expect(muatDraf(rusak, 's', adalahDaftarTeks)).toBeNull();
    expect(() => hapusDraf(rusak, 's')).not.toThrow();
    expect(() => simpanDraf(null, 's', ['a'])).not.toThrow();
  });

  it('isi yang bukan bentuk yang diharapkan diabaikan, bukan dipakai', () => {
    const p = penyimpanPeta();
    p.isi.set('strive:mastery:draf:s', '{"bukan":"daftar"}');
    expect(muatDraf(p, 's', adalahDaftarTeks)).toBeNull();
    p.isi.set('strive:mastery:draf:s', 'bukan json');
    expect(muatDraf(p, 's', adalahDaftarTeks)).toBeNull();
  });
});

describe('validasi sebelum kirim', () => {
  it('lima jawaban terisi', () => {
    expect(validasiJawaban(['a', 'b', 'c', 'd', 'e'])).toBeNull();
    expect(validasiJawaban(['a', 'b', 'c', 'd', ' '])).toMatch(/Jawaban 5/);
    expect(validasiJawaban(['a'])).toMatch(/kelima/);
  });

  it('statement 200..10.000 karakter', () => {
    expect(validasiStatement('x'.repeat(199))).toMatch(/minimal/);
    expect(validasiStatement('x'.repeat(200))).toBeNull();
    expect(validasiStatement('x'.repeat(10_001))).toMatch(/maksimal/);
  });
});

describe('status dan feedback', () => {
  it('status', () => {
    expect(labelStatus('ai_reviewed')).toBe('Selesai');
    expect(menungguAi('submitted')).toBe(true);
    expect(bolehKirim('failed')).toBe(true);
    expect(bolehKirim('ai_reviewed')).toBe(false);
  });

  it('feedback tanpa penanda saran DITOLAK (MT-5); bentuk rusak tidak meledakkan layar', () => {
    expect(bacaFeedbackWawancara({ per_jawaban: [] })).toBeNull();
    expect(bacaFeedbackWawancara(null)).toBeNull();
    const f = bacaFeedbackWawancara({ saran: true, per_jawaban: [{ kekuatan: ['a', 1] }] });
    expect(f?.per_jawaban[0]).toEqual({ kekuatan: ['a'], perbaikan: [] });
    const r = bacaReviewStatement({ saran: true, struktur: { catatan: 'c', saran: ['s'] } });
    expect(r?.struktur).toEqual({ catatan: 'c', saran: ['s'] });
    expect(r?.bukti).toEqual({ catatan: '', saran: [] });
    expect(bacaReviewStatement({ struktur: {} })).toBeNull();
  });

  it('pesan per code', () => {
    expect(pesanGalat('DAILY_AI_QUOTA_EXCEEDED')).toMatch(/besok/);
    expect(pesanGalat('ANEH')).toMatch(/Coba lagi/);
  });
});
