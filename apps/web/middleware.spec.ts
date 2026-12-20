import { afterEach, describe, expect, it, vi } from 'vitest';

import { NextRequest } from 'next/server';

import { config, middleware } from './middleware';

/**
 * Test unit untuk middleware (student) vs (console) — A-04.
 *
 * `fetch` ke GET /api/v1/me dimock di level global karena satu-satunya hal
 * yang diuji di sini adalah perilaku middleware terhadap tiap jawaban API.
 * Bagaimana API menghasilkan jawaban itu sudah punya test integrasinya
 * sendiri di apps/api (A-02, A-05).
 */

/** Mock fetch yang menjawab status + role seperti GET /me sungguhan. */
function mockMe(status: number, body?: unknown) {
  const fetchMock = vi.fn().mockResolvedValue(
    new Response(body === undefined ? null : JSON.stringify(body), {
      status,
      headers: { 'content-type': 'application/json' },
    }),
  );
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

function permintaan(lokasi: string, cookie?: string) {
  const headers = new Headers();
  if (cookie) headers.set('cookie', cookie);
  return new NextRequest(`http://localhost:3000${lokasi}`, { headers });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('middleware console (A-04)', () => {
  it('tanpa cookie sesi → redirect ke /login', async () => {
    mockMe(401);
    const res = await middleware(permintaan('/admin'));
    expect(res.status).toBeGreaterThanOrEqual(300);
    expect(res.status).toBeLessThan(400);
    expect(new URL(res.headers.get('location')!).pathname).toBe('/login');
  });

  it('student → 403 dengan halaman HTML yang jelas', async () => {
    mockMe(200, { role: 'student' });
    const res = await middleware(permintaan('/mentor', 'better-auth.session_token=x'));
    expect(res.status).toBe(403);
    expect(res.headers.get('content-type')).toContain('text/html');
    const body = await res.text();
    expect(body).toContain('konsol');
    expect(body).toContain('mentor');
    expect(body).toContain('superadmin');
  });

  it('mentor → lewat tanpa diubah', async () => {
    mockMe(200, { role: 'mentor' });
    const res = await middleware(permintaan('/mentor', 'better-auth.session_token=x'));
    expect(res.status).toBe(200);
  });

  it('sesi basi (401 dari API) → redirect ke /login', async () => {
    mockMe(401);
    const res = await middleware(permintaan('/admin', 'better-auth.session_token=kadaluarsa'));
    expect(new URL(res.headers.get('location')!).pathname).toBe('/login');
  });

  it('API tak terjangkau → gagal-tertutup: 403, bukan pintu terbuka', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('ECONNREFUSED')));
    const res = await middleware(permintaan('/admin', 'better-auth.session_token=x'));
    expect(res.status).toBe(403);
  });

  it('menjaga /mentor dan /admin beserta turunannya', () => {
    expect(config.matcher).toContain('/mentor/:path*');
    expect(config.matcher).toContain('/admin/:path*');
  });
});

describe('middleware student (QA demo 15 Des)', () => {
  it('tanpa cookie sama sekali → /login', async () => {
    const fetchMock = mockMe(200, { role: 'student' });
    const res = await middleware(permintaan('/hub'));
    expect(new URL(res.headers.get('location')!).pathname).toBe('/login');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('cookie lain tapi bukan cookie sesi → /login', async () => {
    mockMe(200, { role: 'student' });
    const res = await middleware(permintaan('/wallet/topup/demo', 'tema=gelap; _ga=1'));
    expect(new URL(res.headers.get('location')!).pathname).toBe('/login');
  });

  it('cookie sesi kosong (sisa sign-out) → /login', async () => {
    mockMe(200, { role: 'student' });
    const res = await middleware(permintaan('/hub', 'better-auth.session_token='));
    expect(new URL(res.headers.get('location')!).pathname).toBe('/login');
  });

  it.each([
    'better-auth.session_token=abc.def',
    '__Secure-better-auth.session_token=abc.def',
    'tema=gelap; __Secure-better-auth.session_token=abc.def',
  ])('cookie sesi %s → lewat, TANPA GET /me', async (cookie) => {
    const fetchMock = mockMe(401);
    const res = await middleware(permintaan('/learn/lesson/x', cookie));
    expect(res.status).toBe(200);
    expect(res.headers.get('location')).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('student TIDAK lolos ke console hanya karena rute student kini ikut dijaga', async () => {
    mockMe(200, { role: 'student' });
    const res = await middleware(permintaan('/admin', 'better-auth.session_token=x'));
    expect(res.status).toBe(403);
  });

  it('menjaga kedelapan rute student', () => {
    for (const r of ['hub', 'learn', 'squad', 'clinic', 'career', 'mastery', 'store', 'wallet']) {
      expect(config.matcher).toContain(`/${r}/:path*`);
    }
  });
});

describe('middleware /akun (semua peran)', () => {
  it('tanpa cookie sesi → /login', async () => {
    const fetchMock = mockMe(200, { role: 'mentor' });
    const res = await middleware(permintaan('/akun'));
    expect(new URL(res.headers.get('location')!).pathname).toBe('/login');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each(['student', 'mentor', 'superadmin'])(
    'cookie sesi peran %s → lewat (bukan 403 konsol)',
    async (role) => {
      mockMe(200, { role });
      const res = await middleware(permintaan('/akun', 'better-auth.session_token=abc.def'));
      expect(res.status).toBe(200);
      expect(res.headers.get('location')).toBeNull();
    },
  );

  it('dijaga matcher', () => {
    expect(config.matcher).toContain('/akun/:path*');
  });
});
