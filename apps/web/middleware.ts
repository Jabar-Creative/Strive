import { NextResponse, type NextRequest } from 'next/server';

import {
  HALAMAN_KHUSUS_SUPERADMIN,
  HALAMAN_TERLARANG,
  HEADER_PERAN,
  areaAdmin,
  putusAksesConsole,
} from '@/lib/console-guard';

/**
 * Middleware rute (student) vs (console) — A-04 (Dev B), PRD §2.3 dan §8.1.
 *
 * Menjaga URL milik route group (console): /mentor dan /admin. Keputusan
 * selalu diambil di sisi server dari GET /api/v1/me (A-05) dengan cookie
 * permintaan diteruskan apa adanya; middleware tidak pernah memercayai
 * klaim peran dari client (CLAUDE.md aturan 9). Halaman data di balik rute
 * ini tetap dijaga guard API A-02 — middleware adalah lapis pertama, bukan
 * satu-satunya.
 *
 * Tiga keluaran, semuanya jelas bagi pengguna:
 *  - belum masuk        → redirect /login (bukan 403: belum ada yang ditolak)
 *  - masuk sebagai student → 403 + HALAMAN_TERLARANG (AC A-04)
 *  - mentor/superadmin  → lewat (/mentor)
 *  - /admin             → HANYA superadmin; mentor juga 403
 */

const API_URL = process.env.API_URL || 'http://localhost:3001';

/**
 * Cookie sesi Better-Auth. Di HTTPS namanya berawalan `__Secure-` — tanpa
 * awalan itu pemeriksaan ini akan memulangkan SEMUA pengguna di demo/produksi
 * ke /login sementara di localhost terlihat benar.
 */
const COOKIE_SESI = /(?:^|;\s*)(?:__Secure-)?better-auth\.session_token=[^;\s]/;

/** Prefiks rute (student). Harus sejalan dengan `config.matcher` di bawah. */
const RUTE_STUDENT = [
  '/hub',
  '/learn',
  '/squad',
  '/clinic',
  '/career',
  '/mastery',
  '/store',
  '/wallet',
] as const;

/**
 * Rute yang cukup butuh SESI, untuk peran apa pun: halaman Akun dipakai
 * pelajar, mentor, dan superadmin. Peran dibaca layout-nya sendiri dari
 * GET /me untuk memilih kerangka — bukan untuk menolak siapa pun.
 */
const RUTE_BERSESI = [...RUTE_STUDENT, '/akun'] as const;

function ruteBersesi(pathname: string): boolean {
  return RUTE_BERSESI.some((r) => pathname === r || pathname.startsWith(`${r}/`));
}

export async function middleware(req: NextRequest) {
  const cookie = req.headers.get('cookie');

  // Rute (student) dan /akun: cukup periksa KEBERADAAN cookie sesi, tanpa GET /me.
  // Tanpanya pengunjung yang belum masuk (atau baru keluar) mendarat di
  // layar galat yang mencetak pesan mentah API ("kirim cookie sesi atau
  // header Authorization Bearer") — temuan QA demo Railway, 15 Des 2026.
  // Sesi yang ada tapi basi tetap ditangani tiap layar lewat `code`
  // UNAUTHENTICATED; menambah satu GET /me per navigasi student hanya untuk
  // kasus itu adalah harga latensi yang tidak sepadan.
  if (ruteBersesi(req.nextUrl.pathname)) {
    return cookie && COOKIE_SESI.test(cookie)
      ? NextResponse.next()
      : NextResponse.redirect(new URL('/login', req.url));
  }

  if (!cookie) {
    return NextResponse.redirect(new URL('/login', req.url));
  }

  let statusMe = 0;
  let peran: string | undefined;
  try {
    const jawaban = await fetch(`${API_URL}/api/v1/me`, {
      headers: { cookie },
      cache: 'no-store',
      signal: AbortSignal.timeout(3000),
    });
    statusMe = jawaban.status;
    if (jawaban.ok) {
      peran = (await jawaban.json())?.role;
    }
  } catch {
    // Timeout atau API tak terjangkau: statusMe tetap 0, keputusan
    // gagal-tertutup di console-guard. Jangan buka pintu hanya karena
    // penjaganya tidak menjawab.
  }

  const { pathname } = req.nextUrl;
  switch (putusAksesConsole(statusMe, peran, pathname)) {
    case 'lewat': {
      // Peran diteruskan ke layout konsol HANYA untuk memilih tautan nav
      // (mentor tidak ditawari tautan ke /admin yang akan menolaknya).
      // Header kiriman klien dengan nama yang sama SELALU ditimpa di sini,
      // dan tidak ada keputusan akses yang membacanya: penjaganya tetap
      // keputusan di atas dan guard API.
      const headers = new Headers(req.headers);
      headers.set(HEADER_PERAN, peran ?? '');
      return NextResponse.next({ request: { headers } });
    }
    case 'login':
      return NextResponse.redirect(new URL('/login', req.url));
    case 'terlarang':
      return new NextResponse(areaAdmin(pathname) ? HALAMAN_KHUSUS_SUPERADMIN : HALAMAN_TERLARANG, {
        status: 403,
        headers: { 'content-type': 'text/html; charset=utf-8' },
      });
  }
}

export const config = {
  matcher: [
    '/mentor/:path*',
    '/admin/:path*',
    '/hub/:path*',
    '/learn/:path*',
    '/squad/:path*',
    '/clinic/:path*',
    '/career/:path*',
    '/mastery/:path*',
    '/store/:path*',
    '/wallet/:path*',
    '/akun/:path*',
  ],
};
