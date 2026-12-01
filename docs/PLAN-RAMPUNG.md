# PLAN RAMPUNG — dari 82,8% ke site demo yang live

> **Ditulis 1 Des 2026.** Menjawab isu #266: rencana delapan minggu sudah habis
> (6 Nov) dan Dev A memutuskan **mengambil alih seluruh sisa pekerjaan, termasuk
> antrean Dev B**. Papan status tetap di `docs/BACKLOG.md`; berkas ini hanya
> **urutan dan gerbang**, bukan status.

## Keputusan pemilik (1 Des)

| # | Keputusan |
|---:|---|
| 1 | Dev A mengambil alih seluruh sisa pekerjaan |
| 2 | **Target sekarang: site live yang fiturnya bisa dicoba**, bukan rilis produksi |
| 3 | **Semua fitur yang bergantung vendor berjalan dalam mode DEMO**: tidak ada Midtrans (sandbox pun tidak), Copyleaks, LLM, Resend, maupun Retool |
| 4 | Hosting gratis penuh |
| 5 | Domain dibeli (opsional untuk tahap demo, lihat Fase 2) |

## Titik awal (diverifikasi terhadap repo dan GitHub, 1 Des)

| | |
|---|---|
| Item selesai | 68 / 80 · 65,0 / 78,5 dev-hari (82,8%) |
| `todo` | `AI-07` (PR #267 terbuka) · `K-04` · `MT-02` · `MT-03` · `MT-04` · `R-01` · `R-05` |
| `blocked` | `P-02` Midtrans · `K-03` Copyleaks · `SA-04` Retool · `A-04` dua domain · `F-05` staging mati |
| CI | **Akan merah di setiap PR**: empat pengecualian audit lewat `tinjau_ulang` (zod 8 Nov, tiga kysely 21 Nov). Run terakhir `main` yang hijau terjadi 28 Okt, sebelum tanggal-tanggal itu lewat |
| Staging | Mati sejak ±26 Okt, tag `staging-live` = `a56cb96` |

---

## Mode demo — rancangannya

Mode demo **bukan** jalan pintas di sekitar aturan keras. Ia provider pengganti
yang dipasang di seam yang sudah ada, supaya alur sungguhan (hold → settle |
release, ledger, outbox, idempotensi) tetap berjalan persis seperti nanti
dengan vendor asli.

**Satu sakelar: `DEMO_MODE=true`.**

| Fitur | Seam | Perilaku demo |
|---|---|---|
| Top-up koin | `payment/snap.client.ts` + `payment-webhook.service.ts` | Checkout membuat order seperti biasa, lalu menampilkan **halaman bayar demo milik kita** dengan tombol "Bayar (demo)" / "Gagalkan". Tombolnya memanggil API, dan **server** yang menjalankan jalur pelunasan yang SAMA dengan webhook: entri `purchase` lewat `CoinLedgerService`, idempoten per order. Klien tidak pernah menentukan jumlah koin (aturan keras 9) |
| Klinik plagiarisme | `PLAGIARISM_PROVIDER` (`scan/plagiarism-provider.ts`) | `DemoPlagiarismProvider`: hold → beberapa detik → settle dengan skor kemiripan deterministik dari hash dokumen. Laporan diberi cap **"DEMO — bukan hasil pemeriksaan sungguhan"** |
| CV builder, Mastery, Prompt Lab | `LLM_PROVIDER` (`services/ai/app/pipelines/llm.py`) | `LLM_PROVIDER=demo`: keluaran berbasis template yang disusun **dari isi masukan pengguna**, supaya tetap lolos `validasi_keterlacakan`. Skor ATS tetap deterministik dan sungguhan (tidak memakai LLM sejak awal). Node tetap memanggil lewat `ai_jobs` (aturan keras 8) |
| Email | Pengirim Resend | Email tidak dikirim, hanya dicatat di log. Pendaftar dianggap terverifikasi. **Reset password dimatikan** dengan pesan yang jelas, karena menampilkan tautan reset di layar berarti siapa pun bisa mengambil alih akun siapa pun |
| Panel admin | Retool | Ditunda. View dan role `strive_readonly` tetap ada |
| Storage | S3 | MinIO di VM yang sama: tidak ada akun vendor sama sekali |

**Pagar supaya demo tidak bocor ke produksi:**

1. API **menolak boot** kalau `DEMO_MODE=true` bersamaan dengan
   `MIDTRANS_IS_PRODUCTION=true` atau kunci vendor asli terisi. Gagal keras
   dan terlihat, bukan diam.
2. Di luar `DEMO_MODE`, rute pelunasan demo menjawab **404 `NOT_FOUND`**,
   kode yang sama dengan rute yang tidak ada. Rencana awalnya "tidak
   terdaftar sama sekali", tapi `access-matrix.drift.spec.ts` (isu #68)
   memeriksa matriks akses terhadap rute yang terpasang, dan rute yang
   muncul-hilang menurut env membuat matriks itu tidak bisa benar di kedua
   mode sekaligus. Penjaganya test "di luar DEMO_MODE" di
   `demo-payment.integration.spec.ts`.
3. Spanduk **"Mode demo"** di setiap layar, dan di laporan scan, CV, dan
   Mastery.
4. **Database demo tidak pernah dipromosikan menjadi database produksi.**
   `coin_ledger` append-only (aturan keras 1), jadi koin demo tidak bisa
   dihapus. Produksi nanti mulai dari database kosong.

**Yang TIDAK dibuka mode demo:** `P-02` dan `K-03` tetap `blocked`, karena
AC-nya menuntut vendor sungguhan. Demo hanya membuat fiturnya bisa dicoba,
bukan membuktikan integrasinya.

---

## Fase 0 — Ambil alih dan pulihkan gerbang (hari 1–2)

1. **Catat keputusan ambil alih** di `CLAUDE.md` (tabel kepemilikan),
   `docs/TASKS-DEV-B.md`, dan `docs/HANDOFF.md`, lalu tutup #266. Akibatnya
   tidak ada lagi PR yang punya reviewer manusia. Gantinya: CI, test integrasi
   terhadap DB sungguhan, `/code-review` sebelum merge, dan sabotase penjaga
   untuk setiap jalur uang.
2. **Hijaukan CI.**
   - `#256` zod 3 → 4 di `packages/contracts` (dan pemakainya di `apps/web`).
   - `#48` kysely 0.27 → 0.28.5+. Ini juga syarat dari better-auth; suite
     integrasi penuh wajib hijau.
   - `#249` `pnpm.overrides` yang tidak dibaca pnpm versi baru.
3. **#265** di-merge sebagai catatan sejarah, atau ditutup karena sudah
   digantikan berkas ini.

**Gerbang:** `main` hijau di keempat job, dan gerbang lokal lima langkah
`EXIT=0`.

## Fase 1 — Tutup kode + mode demo (hari 2–9)

| # | Item | Hari | Catatan |
|---:|---|---:|---|
| 1 | `AI-07` — PR #267 | 0,5 | 53 berkas, +5,7k baris dari Dev B. **Review bermusuhan**: menyentuh hold/settle, `ai_jobs`, dan body parser 11 MB. Menutup #197 dan #207 |
| 2 | **Mode demo** | 2,0 | Semua isi bagian "Mode demo" di atas, termasuk test penjaganya: koin demo hanya lewat jalur server, rute demo tidak ada saat sakelar mati, dan boot ditolak saat demo bercampur kunci asli |
| 3 | `K-04` UI klinik | 1,0 | Dibuktikan ujung ke ujung dengan provider demo |
| 4 | `MT-02` Wawancara terpandu | 1,5 | Bank soal statis + jawaban → umpan balik lewat `ai_jobs` |
| 5 | `MT-03` Review personal statement | 1,0 | |
| 6 | `MT-04` UI Mastery | 1,0 | Butuh MT-02 dan MT-03 |
| 7 | `R-01` E2E Playwright | 1,0 | Alur daftar → belajar → streak → top-up demo → store. Bisa jalan penuh di CI karena tidak ada vendor |
| 8 | Isu sisa yang relevan untuk site live | 0,5 | `#250` fallback `NEXT_PUBLIC_API_URL` ke localhost · `#257` ditutup (sudah diperbaiki `8211e68`, verifikasi dulu) |

**Ditunda sampai rilis produksi** (tidak perlu untuk demo): `#123` retensi 90
hari (data demo tidak sensitif dan databasenya dibuang), `#125` CSP nonce,
`#71`, `#28`, `#98`.

## Fase 2 — Infrastruktur gratis (paralel dengan Fase 1)

### Kenapa bukan rangkaian free tier serverless

Strive punya tiga proses yang **harus hidup terus**: API (dengan WebSocket),
worker (BullMQ, tujuh job berkala, outbox), dan layanan AI.

| Kandidat | Kenapa tidak cocok |
|---|---|
| Render free | Web service tidur setelah 15 menit tanpa trafik; WebSocket dan worker ikut mati |
| Neon free (Postgres) | 100 CU-jam per bulan. Worker yang mem-poll outbox membuat compute tidak pernah turun ke nol; 0,25 CU × 730 jam ≈ 182 CU-jam |
| Upstash free (Redis) | 500 ribu perintah per bulan. BullMQ, rate limit, dan leaderboard menghabiskannya dalam hitungan hari |
| Vercel Hobby (web) | Bukan untuk pemakaian komersial, dan web di domain lain mengembalikan masalah #176 |

### Rekomendasi: satu VM Oracle Cloud Always Free, satu origin

| Komponen | Tempat |
|---|---|
| web, api, worker, ai, Postgres 16, Redis 7, MinIO | **Satu VM ARM Oracle Always Free**, `docker compose` |
| TLS + reverse proxy | Caddy, sertifikat otomatis |
| Image | GitHub Actions (runner ARM) → GHCR → SSH `docker compose pull` |

**Satu origin, bukan dua subdomain.** Caddy merutekan `/api/*` dan
`/socket.io/*` ke API, dan sisanya ke web, semuanya di satu host. Cookie jadi
first-party, middleware web melihatnya, dan CORS tidak relevan. Ini menutup
`#176`/`A-04` **tanpa** perlu subdomain. Kekhawatiran WebSocket di #176 berlaku
untuk rewrite Next, bukan untuk reverse proxy di depan keduanya.

**Domain:** tidak wajib untuk tahap demo. Hostname gratis berbasis IP (mis.
`sslip.io`) bisa dipakai dulu. Begitu domain dibeli, cukup ganti hostname di
`Caddyfile` dan arahkan DNS ke IP VM.

**Risiko yang harus diterima dengan sadar:**

- **Reklamasi instance menganggur.** Oracle bisa menghentikan instance Always
  Free yang CPU persentil ke-95-nya di bawah 20% selama 7 hari, dan demo yang
  sepi masuk kriteria itu. Penangkalnya: upgrade akun ke Pay As You Go (sumber
  daya Always Free tetap gratis). Pastikan kebijakan ini di dokumen Oracle.
- **Kuota A1 dilaporkan dipotong pada 2026** menjadi 2 OCPU / 12 GB (masih
  cukup), dan kapasitas ARM di region Singapura sering habis.
- **Build ARM64 belum pernah dibuktikan.** Dependensi native
  (`@node-rs/argon2`, paket Python) harus dibuktikan di arm64.
- **Satu VM, satu environment, tanpa staging.** Backup cukup `pg_dump` harian
  ke disk lain di VM. Untuk data demo itu wajar.
- Daftar Oracle butuh kartu untuk verifikasi, walau tidak ditagih.

**Cadangan kalau Oracle gagal:** Railway Hobby sekitar US$5/bulan ditambah
pemakaian. Pipeline dan config-nya sudah terbukti di 12 dari 13 V.

### Status (1 Des)

Berkasnya sudah ada: `infra/demo/` (compose, Caddyfile, `env.contoh`,
`backup.sh`), `.github/workflows/deploy-demo.yml` (manual, image ARM64 native),
dan `docs/runbooks/deploy-demo.md`. **Yang menahan tinggal VM-nya** (langkah
1–5 runbook, semuanya butuh manusia: akun Oracle, kartu, DNS, secret GitHub).
Deploy pertama sekaligus pembuktian build ARM64 dan TLS.

### Langkah-langkahnya

1. `infra/docker-compose.demo.yml` + `infra/Caddyfile`. Port Postgres, Redis,
   dan MinIO **tidak** dipublikasikan. Redis `noeviction`.
2. `deploy-demo.yml`: build image arm64 → GHCR → SSH ke VM → migrasi → cek
   skema hanya-baca → api, worker, ai → web → smoke. Urutan dan penjaganya
   diambil dari `deploy-staging.yml`. Secret disimpan di GitHub Environments.
3. Semai: `pnpm seed` + satu track lengkap, plus akun demo mentor/superadmin
   yang dibuat lewat jalur yang sah (daftar, lalu ubah peran).
4. Smoke manual di browser sungguhan: daftar, belajar, streak, top-up demo,
   store, klinik, CV, Mastery, squad, konsol mentor.

## Gerbang "site demo live"

- [ ] `main` hijau, termasuk E2E (`R-01`)
- [ ] Site bisa dibuka lewat HTTPS
- [ ] Setiap fitur di tabel mode demo bisa dicoba ujung ke ujung oleh akun baru
- [ ] Spanduk demo terlihat di setiap layar
- [ ] `/mentor` dan `/admin` bisa dimasuki peran yang benar, dan ditolak untuk student (`A-04`)
- [ ] Rekonsiliasi koin (`C-04`) nol selisih setelah satu hari pemakaian

**Gerbang rilis produksi E10 (PRD) sengaja belum dikejar.** Yang tersisa untuk
nanti: vendor sungguhan (Midtrans, Copyleaks, LLM, Resend, Retool), #123
retensi 90 hari, load test di infra produksi, checklist §16 di domain
sungguhan, soak rekonsiliasi 3 hari, alert biaya, staging terpisah, dan
database produksi yang baru.

## Perkiraan kalender

| Minggu | Isi |
|---|---|
| 1 | Fase 0 · AI-07 · mode demo · akun Oracle + VM |
| 2 | K-04 · MT-02 · MT-03 · MT-04 · R-01 · compose + pipeline arm64 · **site live** |

Kurang lebih **2 minggu**. Yang paling mungkin menggeser jadwal adalah
mendapatkan VM ARM di Oracle, bukan kode.

## Yang masih menunggu pemilik

1. Setuju rancangan mode demo, khususnya: koin top-up demo ditulis sebagai
   entri `purchase` sungguhan lewat `CoinLedgerService`, dan database demo
   tidak pernah jadi database produksi.
2. Setuju Oracle + satu origin, termasuk risiko reklamasi dan tanpa staging?
