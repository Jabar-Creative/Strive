/**
 * Satu origin TANPA reverse proxy terpisah — site demo di Railway
 * (docs/runbooks/deploy-railway.md).
 *
 * Browser hanya bicara ke domain web. Next meneruskan `/api/*` (termasuk
 * WebSocket socket.io di `/api/v1/ws`) dan probe `/health*` ke Core API lewat
 * jaringan PRIVAT. Hasilnya sama dengan Caddy di `infra/demo`: cookie sesi
 * first-party, CORS tidak ikut campur, middleware web melihat sesinya —
 * menutup #176 tanpa subdomain dan tanpa service keenam.
 *
 * Kenapa bukan dua domain `*.up.railway.app`: domain itu ada di Public Suffix
 * List, jadi web dan API di sana adalah dua SITU berbeda dan cookie sesi
 * menjadi cookie pihak ketiga. Itu persis #176.
 *
 * ── Dibaca SAAT BUILD ──
 *
 * `rewrites()` dievaluasi `next build` dan hasilnya dibekukan ke
 * `routes-manifest.json`; menyetel `API_INTERNAL_URL` saat runtime tidak
 * mengubah apa pun. Karena itu ia ARG di `infra/Dockerfile.web`.
 *
 * Kosong = tidak ada rewrite: dev lokal dan stack Caddy (`infra/demo`)
 * berjalan persis seperti sebelumnya.
 */

/** @param {string | undefined} mentah */
export function tujuanApiInternal(mentah) {
  const v = mentah?.trim();
  if (!v) return undefined;
  let url;
  try {
    url = new URL(v);
  } catch {
    throw new Error(`API_INTERNAL_URL bukan URL: "${v}"`);
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error(`API_INTERNAL_URL harus http(s): "${v}"`);
  }
  if (url.pathname !== '/' || url.search || url.hash) {
    // Path di sini akan diam-diam menggandakan prefiks (`/api/api/v1/...`).
    throw new Error(`API_INTERNAL_URL hanya origin, tanpa path: "${v}"`);
  }
  return url.origin;
}

/**
 * Batas body yang disangga Next saat meneruskan ke API, dalam MB. Harus di
 * atas unggahan sah terbesar (`MAX_UPLOAD_BYTES` klinik, 25 MB) — spec
 * membandingkannya dengan berkas API supaya keduanya tidak menyimpang.
 * Alasan lengkapnya di `next.config.mjs`.
 */
export const BATAS_BODY_PROXY_MB = 26;

/**
 * Path WebSocket socket.io — SAMA dengan `path` di `lib/leaderboard-live.ts`
 * dan gateway API. Spec membandingkannya dengan berkas klien.
 */
export const PATH_WS = '/api/v1/ws';

/**
 * Rewrite `beforeFiles`: dicocokkan SEBELUM halaman, jadi tidak ada rute web
 * yang bisa membayangi `/api` — dan memang tidak boleh ada.
 *
 * Rute WebSocket ditulis TERSENDIRI dan PERTAMA. `:path*` membuang garis
 * miring di ujung (`/api/v1/ws/?EIO=4` tiba di API sebagai `/api/v1/ws?EIO=4`),
 * sementara engine.io hanya mengenali path yang berakhiran `/` — handshake
 * gagal 404 tanpa satu pun galat di web. Diukur lewat server penggema di
 * belakang build standalone, bukan diduga.
 *
 * @param {string | undefined} mentah
 */
export function ruteSatuOrigin(mentah) {
  const tujuan = tujuanApiInternal(mentah);
  if (!tujuan) return [];
  return [
    { source: `${PATH_WS}/`, destination: `${tujuan}${PATH_WS}/` },
    { source: '/api/:path*', destination: `${tujuan}/api/:path*` },
    { source: '/health', destination: `${tujuan}/health` },
    { source: '/health/:path*', destination: `${tujuan}/health/:path*` },
  ];
}
