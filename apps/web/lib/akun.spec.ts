import { describe, expect, it } from 'vitest';

import {
  kerangkaAkun,
  patchProfil,
  pesanGagalPassword,
  pilihanZona,
  validasiGantiPassword,
  validasiNama,
} from './akun';

describe('kerangkaAkun', () => {
  it('401/403 → login', () => {
    expect(kerangkaAkun(401, undefined)).toBe('login');
    expect(kerangkaAkun(403, undefined)).toBe('login');
  });
  it('mentor dan superadmin → kerangka konsol', () => {
    expect(kerangkaAkun(200, 'mentor')).toBe('konsol');
    expect(kerangkaAkun(200, 'superadmin')).toBe('konsol');
  });
  it('student, peran tak terbaca, atau API mati → kerangka pelajar', () => {
    expect(kerangkaAkun(200, 'student')).toBe('pelajar');
    expect(kerangkaAkun(200, undefined)).toBe('pelajar');
    expect(kerangkaAkun(0, undefined)).toBe('pelajar');
    expect(kerangkaAkun(500, 'mentor')).toBe('pelajar');
  });
});

describe('patchProfil', () => {
  const awal = { display_name: 'Rani', timezone: 'Asia/Jakarta' };
  it('tidak ada perubahan → null (tombol simpan mati)', () => {
    expect(patchProfil(awal, { display_name: '  Rani ', timezone: 'Asia/Jakarta' })).toBeNull();
  });
  it('hanya field yang berubah yang dikirim', () => {
    expect(patchProfil(awal, { display_name: 'Rani', timezone: 'Asia/Makassar' })).toEqual({
      timezone: 'Asia/Makassar',
    });
    expect(patchProfil(awal, { display_name: ' Rani P ', timezone: 'Asia/Jakarta' })).toEqual({
      display_name: 'Rani P',
    });
  });
});

describe('validasiNama', () => {
  it('menolak kosong dan > 80 karakter', () => {
    expect(validasiNama('   ')).not.toBeNull();
    expect(validasiNama('a'.repeat(81))).not.toBeNull();
    expect(validasiNama('a'.repeat(80))).toBeNull();
  });
});

describe('pilihanZona', () => {
  it('tiga zona Indonesia, tanpa duplikat untuk zona yang sudah ada', () => {
    expect(pilihanZona('Asia/Jakarta').map((z) => z.nilai)).toEqual([
      'Asia/Jakarta',
      'Asia/Makassar',
      'Asia/Jayapura',
    ]);
  });
  it('zona tersimpan di luar daftar tetap jadi pilihan — form tidak diam-diam mengubahnya', () => {
    expect(pilihanZona('Europe/Berlin').map((z) => z.nilai)).toContain('Europe/Berlin');
  });
});

describe('validasiGantiPassword', () => {
  it('semua kosong → tiap field wajib', () => {
    const e = validasiGantiPassword({ lama: '', baru: '', ulang: '' });
    expect(e.lama).toBeDefined();
    expect(e.baru).toBeDefined();
  });
  it('konfirmasi beda → galat di ulang', () => {
    expect(
      validasiGantiPassword({ lama: 'a', baru: 'bbbbbb', ulang: 'cccccc' }).ulang,
    ).toBeDefined();
  });
  it('password baru sama dengan lama → ditolak', () => {
    expect(
      validasiGantiPassword({ lama: 'sama123', baru: 'sama123', ulang: 'sama123' }).baru,
    ).toBeDefined();
  });
  it('panjang minimal TIDAK diperiksa di klien (10 produksi, 6 demo — server yang memutuskan)', () => {
    expect(validasiGantiPassword({ lama: 'lama', baru: 'abc', ulang: 'abc' })).toEqual({});
  });
});

describe('pesanGagalPassword', () => {
  it('bercabang pada code Better-Auth', () => {
    expect(pesanGagalPassword('INVALID_PASSWORD')).toMatch(/sekarang salah/);
    expect(pesanGagalPassword('PASSWORD_TOO_SHORT')).toMatch(/pendek/);
  });
  it('429 dari pembatas repo dikenali dari status walau code tak terbaca', () => {
    expect(pesanGagalPassword(undefined, 429)).toMatch(/Terlalu banyak/);
  });
  it('code tak dikenal → pesan umum, bukan teks mentah server', () => {
    expect(pesanGagalPassword('APA_INI')).toMatch(/belum bisa/);
  });
});
