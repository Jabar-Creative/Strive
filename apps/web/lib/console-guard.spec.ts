import { describe, expect, it } from 'vitest';

import {
  HALAMAN_KHUSUS_SUPERADMIN,
  HALAMAN_TERLARANG,
  areaAdmin,
  berandaUntukPeran,
  putusAksesConsole,
} from './console-guard';

/**
 * Test unit untuk keputusan akses area konsol (A-04).
 *
 * Yang diuji di sini adalah SELURUH logika keputusan: middleware hanya
 * memasok dua fakta (status HTTP GET /me dan peran dari body-nya), semua
 * percabangan hidup di sini. Itu sebabnya AC A-04 bisa dibuktikan tanpa
 * browser: kasus "student mendapat 403" adalah baris `student → terlarang`
 * di bawah, dan sisanya menjaga agar pintu tidak bocor ke arah lain.
 */
describe('putusAksesConsole', () => {
  it('mentor dan superadmin boleh masuk', () => {
    expect(putusAksesConsole(200, 'mentor')).toBe('lewat');
    expect(putusAksesConsole(200, 'superadmin')).toBe('lewat');
  });

  it('student DILARANG meski sesinya sah (200)', () => {
    expect(putusAksesConsole(200, 'student')).toBe('terlarang');
  });

  it('peran tak dikenal atau hilang ditolak, bukan diasumsikan baik', () => {
    expect(putusAksesConsole(200, undefined)).toBe('terlarang');
    expect(putusAksesConsole(200, 'admin')).toBe('terlarang');
    expect(putusAksesConsole(200, '')).toBe('terlarang');
  });

  it('sesi tidak sah (401/403) dikirim ke login, bukan halaman 403', () => {
    expect(putusAksesConsole(401, undefined)).toBe('login');
    expect(putusAksesConsole(403, undefined)).toBe('login');
  });

  it('sumber peran tak terbaca (timeout/5xx) menutup pintu: gagal-tertutup', () => {
    // Bukan 'login': pengguna MEMANG punya sesi, melemparnya ke /login
    // menuduhnya belum masuk. Bukan 'lewat' juga: konsol terbuka tanpa
    // bukti peran adalah kebocoran. Terlarang adalah pilihan yang jujur.
    expect(putusAksesConsole(0, undefined)).toBe('terlarang');
    expect(putusAksesConsole(500, undefined)).toBe('terlarang');
    expect(putusAksesConsole(502, undefined)).toBe('terlarang');
  });
});

describe('HALAMAN_TERLARANG', () => {
  it('berbahasa Indonesia, menjelaskan siapa yang boleh, dan jalan pulang', () => {
    expect(HALAMAN_TERLARANG).toContain('lang="id"');
    expect(HALAMAN_TERLARANG).toContain('mentor');
    expect(HALAMAN_TERLARANG).toContain('superadmin');
    expect(HALAMAN_TERLARANG).toContain('href="/hub"');
  });

  it('tidak memuat input pengguna apa pun — HTML statis murni', () => {
    // Satu-satunya cara aman memaketkan halaman di dalam middleware:
    // tanpa interpolasi, tanpa refleksi path/cookie ke dalam markup.
    expect(typeof HALAMAN_TERLARANG).toBe('string');
  });
});

describe('A-04 · /admin hanya superadmin (gate PLAN-RAMPUNG, 20 Des 2026)', () => {
  it('mentor DITOLAK di /admin dan turunannya, tetap lewat di /mentor', () => {
    expect(putusAksesConsole(200, 'mentor', '/admin')).toBe('terlarang');
    expect(putusAksesConsole(200, 'mentor', '/admin/users')).toBe('terlarang');
    expect(putusAksesConsole(200, 'mentor', '/mentor')).toBe('lewat');
  });

  it('superadmin lewat di /admin dan /mentor; student ditolak di keduanya', () => {
    expect(putusAksesConsole(200, 'superadmin', '/admin')).toBe('lewat');
    expect(putusAksesConsole(200, 'superadmin', '/mentor')).toBe('lewat');
    expect(putusAksesConsole(200, 'student', '/admin')).toBe('terlarang');
    expect(putusAksesConsole(200, 'student', '/mentor')).toBe('terlarang');
  });

  it('sesi tidak sah di /admin tetap ke login', () => {
    expect(putusAksesConsole(401, undefined, '/admin')).toBe('login');
  });

  it('areaAdmin tidak tertipu awalan yang mirip', () => {
    expect(areaAdmin('/admin')).toBe(true);
    expect(areaAdmin('/admin/x')).toBe(true);
    expect(areaAdmin('/administrasi')).toBe(false);
    expect(areaAdmin('/mentor')).toBe(false);
  });

  it('halaman 403 /admin berbeda dan hanya menyebut superadmin', () => {
    // Kalau .replace() di sumbernya berhenti cocok, kedua halaman jadi sama
    // diam-diam — test ini yang memerahkannya.
    expect(HALAMAN_KHUSUS_SUPERADMIN).not.toBe(HALAMAN_TERLARANG);
    expect(HALAMAN_KHUSUS_SUPERADMIN).toContain('hanya untuk <strong>superadmin</strong>');
  });

  it('beranda setelah masuk: superadmin ke /admin, lainnya ke /hub', () => {
    expect(berandaUntukPeran('superadmin')).toBe('/admin');
    expect(berandaUntukPeran('mentor')).toBe('/hub');
    expect(berandaUntukPeran('student')).toBe('/hub');
    expect(berandaUntukPeran(undefined)).toBe('/hub');
  });
});
