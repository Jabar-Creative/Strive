# PLAN RAMPUNG — dari 82,8% ke produksi

> **Ditulis 1 Des 2026.** Menjawab isu #266: rencana delapan minggu sudah habis
> (6 Nov) dan Dev A memutuskan **mengambil alih seluruh sisa pekerjaan, termasuk
> antrean Dev B, sampai rilis**. Papan status tetap di `docs/BACKLOG.md`; berkas
> ini hanya **urutan dan gerbang**, bukan status.

## Titik awal (diverifikasi terhadap repo dan GitHub, 1 Des)

| | |
|---|---|
| Item selesai | 68 / 80 · 65,0 / 78,5 dev-hari (82,8%) |
| `todo` | `AI-07` (PR #267 terbuka) · `K-04` · `MT-02` · `MT-03` · `MT-04` · `R-01` · `R-05` |
| `blocked` | `P-02` Midtrans · `K-03` Copyleaks · `SA-04` Retool · `A-04` dua domain · `F-05` staging mati |
| CI | **Akan merah di setiap PR**: empat pengecualian audit lewat `tinjau_ulang` (zod 8 Nov, tiga kysely 21 Nov). Run terakhir `main` yang hijau terjadi 28 Okt, sebelum tanggal-tanggal itu lewat |
| Staging | Mati sejak ±26 Okt, tag `staging-live` = `a56cb96` |

**Jalur kritisnya bukan kode.** Kode yang tersisa sekitar 8,5 dev-hari. Yang
paling lama justru: (1) verifikasi bisnis Midtrans produksi, (2) domain dan DNS,
dan (3) gerbang rilis "rekonsiliasi koin nol selisih **3 hari berturut-turut**",
yang hanya bisa diukur pada deployment yang hidup. Ketiganya harus **dimulai di
hari pertama**, berjalan paralel dengan kode.

---

## Fase 0 — Ambil alih dan pulihkan gerbang (hari 1–2)

1. **Catat keputusan ambil alih.** Ubah tabel kepemilikan di `CLAUDE.md`
   (`packages/ui`, `packages/contracts`, `apps/web`, `services/ai` jadi milik
   Dev A), `docs/TASKS-DEV-B.md`, dan `docs/HANDOFF.md`, lalu tutup #266 dengan
   keputusannya. Akibatnya **tidak ada lagi PR yang punya reviewer manusia**.
   Gantinya: CI, test integrasi terhadap DB sungguhan, `/code-review` sebelum
   merge, dan sabotase penjaga untuk setiap jalur uang.
2. **Hijaukan CI.**
   - `#256` zod 3 → 4 di `packages/contracts` (dan pemakainya di `apps/web`).
   - `#48` kysely 0.27 → 0.28.5+. Ini juga syarat dari better-auth. Pemakainya
     seluruh API, jadi suite integrasi penuh wajib hijau.
   - `#249` `pnpm.overrides` yang tidak lagi dibaca pnpm versi baru: pindahkan ke
     tempat yang dibaca pnpm, lalu buktikan overridenya berlaku lewat `pnpm why`.
   - Pengecualian hanya boleh diperpanjang kalau upgradenya terbukti mustahil,
     dan alasannya wajib tertulis.
3. **#265** (laporan progres 5 Nov) di-merge sebagai catatan sejarah, atau
   ditutup karena sudah digantikan berkas ini.

**Gerbang:** `main` hijau di keempat job, dan gerbang lokal (lima langkah
termasuk `audit-deps.mjs`) `EXIT=0`.

## Fase 1 — Tutup semua kode (hari 2–9)

Urutannya mengikuti dependensi. Setiap item memakai pola yang sudah terbukti di
repo ini: kuota gabungan, hold→settle|release, enqueue setelah commit, dan kode
galat dari daftar putih §10.2.

| # | Item | Hari | Catatan |
|---:|---|---:|---|
| 1 | `AI-07` — PR #267 | 0,5 | 53 berkas, +5,7k baris dari Dev B. **Review bermusuhan**: menyentuh hold/settle, `ai_jobs`, dan body parser 11 MB. Rebase setelah Fase 0, CI hijau, merge. Menutup #197 dan #207 |
| 2 | `K-04` UI klinik | 1,0 | Jalur scan sungguhan butuh Copyleaks. Ikuti pola P-04 (#235 → #253): buktikan seluas permukaan yang ada, lalu tulis status dengan jujur |
| 3 | `MT-02` Wawancara terpandu | 1,5 | Bank soal statis + jawaban teks → umpan balik lewat `ai_jobs` (aturan keras 8). `MT-01` (skema + API) sudah ada |
| 4 | `MT-03` Review personal statement | 1,0 | LLM terstruktur. Pola keterlacakan dari `AI-03` |
| 5 | `MT-04` UI Mastery | 1,0 | Butuh MT-02 dan MT-03 |
| 6 | `#123` Retensi 90 hari | 1,0 | **Syarat rilis** (§16.2): `StorageService.delete` + job harian di `PenjadwalService`. ⚠ Kalau butuh kolom baru, berhenti dan tanya dulu (CLAUDE.md "Kapan harus berhenti" no. 2) |
| 7 | `R-01` E2E Playwright | 1,0 | Alur daftar → belajar → streak → top-up. `pnpm test:e2e` jadi sungguhan, plus job CI baru |
| 8 | Isu sisa | 1,0 | `#250` fallback `NEXT_PUBLIC_API_URL` ke localhost (wajib gagal tertutup di build produksi) · `#125` CSP nonce · `#71` skema auth era JWT · `#28` kontras WCAG · `#257` ditutup (sudah diperbaiki `8211e68`, verifikasi dulu) |
| — | `#98` entri koin pembelian freeze | ? | **Menyentuh `coin_ledger` → butuh keputusanmu**, bukan kode yang diputuskan sendiri |

**Gerbang:** ketujuh `todo` jadi `done` di papan (kecuali yang terbukti hanya
bisa ditutup vendor), dan E2E hijau di CI.

## Fase 2 — Infrastruktur gratis (mulai hari 1, paralel dengan Fase 1)

**Keputusan 1 Des: hosting gratis penuh, beta tertutup dengan Midtrans
sandbox, domain dibeli.** Satu-satunya biaya wajib adalah domainnya.

### Kenapa bukan rangkaian free tier serverless

Strive punya tiga proses yang **harus hidup terus**: API (WebSocket di proses
yang sama), worker (BullMQ, tujuh job berkala, outbox), dan layanan AI. Postgres
dan Redis-nya juga tidak pernah benar-benar diam. Free tier yang tidur saat sepi
tidak cocok dengan pola itu:

| Kandidat | Kenapa tidak cocok |
|---|---|
| Render free | Web service tidur setelah 15 menit tanpa trafik; WebSocket dan worker ikut mati |
| Neon free (Postgres) | 100 CU-jam per bulan. Worker yang mem-poll outbox membuat compute tidak pernah turun ke nol; 0,25 CU × 730 jam ≈ 182 CU-jam |
| Upstash free (Redis) | 500 ribu perintah per bulan. BullMQ, rate limit per request, dan leaderboard akan menghabiskannya dalam hitungan hari |
| Vercel Hobby (web) | Bukan untuk pemakaian komersial, dan web di domain lain mengembalikan masalah #176 |

### Rekomendasi: satu VM Oracle Cloud Always Free + Cloudflare

| Komponen | Tempat | Catatan |
|---|---|---|
| web, api, worker, ai, Postgres 16, Redis 7 | **Satu VM ARM Oracle Always Free**, `docker compose` | Kuota A1 dilaporkan dipotong pada 2026 dari 4 OCPU / 24 GB menjadi **2 OCPU / 12 GB**. Itu masih cukup untuk beta tertutup |
| TLS dan reverse proxy | Caddy di VM yang sama | Sertifikat otomatis. `app.<domain>` ke web, `api.<domain>` ke API |
| DNS + proxy | Cloudflare (gratis) | |
| Object storage | Cloudflare R2 (sudah dipakai staging lama) | Gratis sampai batas tertentu, cukup untuk beta |
| Backup | `pg_dump` harian ke R2 | Pengganti PITR. **Lebih lemah daripada §19.1**, dan itu harus tertulis |
| Image | GitHub Actions (runner ARM) → GHCR → SSH `docker compose pull` | Tetap lewat CI. Tidak ada integrasi Git yang melewati gerbang |

**Risiko yang harus diterima dengan sadar:**

- **Reklamasi instance menganggur.** Oracle bisa menghentikan instance Always Free
  yang CPU persentil ke-95-nya di bawah 20% selama 7 hari. Beta yang sepi
  masuk kriteria ini. Penangkalnya: upgrade akun ke Pay As You Go (sumber daya
  Always Free tetap gratis). Pastikan kebijakan ini di dokumen Oracle sebelum
  mengandalkannya.
- **Kapasitas ARM di region Singapura sering habis.** Pembuatan instance bisa
  perlu dicoba berkali-kali.
- **Build ARM64 belum pernah dibuktikan.** `infra/Dockerfile.*` selama ini
  dibangun untuk amd64. Dependensi native (`@node-rs/argon2`, paket Python)
  harus dibuktikan di arm64.
- **Satu VM berarti satu titik gagal.** Tidak ada staging terpisah: satu
  environment `beta` merangkap dua peran sampai ada anggaran. PRD §19.1 meminta
  tiga environment; potongan ini wajib dicatat.
- Daftar Oracle butuh kartu untuk verifikasi, walau tidak ditagih.

**Cadangan kalau Oracle gagal** (kapasitas, akun ditolak, atau instance
direklamasi): Railway Hobby sekitar US$5/bulan ditambah pemakaian. Pipeline dan
config-nya sudah terbukti di 12 dari 13 V.

### Langkah-langkahnya

1. **Domain dengan satu domain induk**: `app.<domain>` untuk web dan
   `api.<domain>` untuk API, cookie `Domain=.<domain>`. Satu langkah ini menutup
   tiga hal: `#176`/`A-04` (middleware web akhirnya melihat cookie),
   `SameSite=None` (`AUTH_COOKIE_CROSS_SITE` dibuang), dan pemblokiran cookie
   pihak ketiga oleh Safari/ITP. Resend juga butuh domain terverifikasi untuk
   email. Nameserver domain diarahkan ke Cloudflare.
2. **Compose produksi.** `infra/docker-compose.prod.yml` + `Caddyfile`. Port
   Postgres dan Redis **tidak** dipublikasikan (aturan yang sama dengan
   `127.0.0.1:` di compose dev). Redis `noeviction`.
3. **Pipeline.** `deploy-beta.yml`: build image arm64 → GHCR → SSH ke VM →
   migrasi → cek skema hanya-baca → api, worker, ai → web → smoke. Urutan dan
   penjaganya diambil dari `deploy-staging.yml`. Secret disimpan di GitHub
   Environments, tidak di VM image.
4. **Backup + uji restore.** Backup yang belum pernah di-restore belum terbukti
   berfungsi.
5. **`F-05` dibuktikan ulang** di environment `beta`: V1–V13, termasuk
   **V13 (rollback terukur)**, yang di sini berarti `docker compose` kembali ke
   tag image sebelumnya. Bukti lama tidak berlaku untuk infra baru. Setelah itu
   kamu mengumumkan "staging ready", dan baris DoD dikembalikan.
6. Jadikan `image runtime` required status check (disetujui 5 Okt, belum
   dipasang).

## Fase 3 — Vendor (rekomendasi untuk beta gratis)

| Vendor | Rekomendasi | Membuka | Catatan |
|---|---|---|---|
| Midtrans | **Ambil: sandbox** (gratis, langsung jadi) | `P-02` → `done`, top-up bisa dicoba ujung ke ujung | Sesuai keputusan beta sandbox. Kunci produksi baru diajukan saat mau memakai uang sungguhan |
| Resend | **Ambil: paket gratis** | Email verifikasi, reset password, peringatan streak | Butuh domain. Tanpa Resend, reset password mustahil (pelajaran staging lama) |
| LLM | **Ambil: berbayar dengan batas kecil** (mis. isi saldo US$5–10 dan pasang hard limit di vendor) | `AI-07`, `MT-02`, `MT-03`, Prompt Lab | Free tier Gemini boleh dipakai untuk pengembangan, **tidak** untuk CV dan personal statement pengguna: di layanan gratis, konten bisa dipakai vendor untuk memperbaiki produknya, sementara PRD §16.2 menggolongkan data itu Sensitif |
| Retool | **Coba paket gratis** | `SA-04` | Query siap di `docs/retool/queries.sql`. Catatan: Retool cloud perlu menjangkau Postgres di VM, artinya port DB dibuka **hanya** untuk IP Retool, dengan TLS dan role `strive_readonly`. Kalau terasa terlalu berisiko, tunda |
| Copyleaks | **Lewati dulu** | `K-03` | Tidak ada free tier yang berarti. Klinik tetap dibangun (`K-04`), tapi scan gagal tertutup. Dicatat sebagai potongan v0.1 |
| Sentry | Opsional, paket gratis | Pelacakan galat (`R-04`) | |

Vendor yang tidak diambil **tidak menahan rilis**: fiturnya gagal tertutup dan
kartunya dicatat sebagai potongan v0.1 secara eksplisit (preseden: #223).

## Fase 4 — Gerbang rilis dan go-live

Seluruh gerbang E10 (PRD) wajib terpenuhi:

- [ ] E2E Playwright hijau di CI (`R-01`)
- [ ] p95 `/hub` dan leaderboard < 250 ms pada 500 rps, **diulang di infra staging** (`R-02` lulus di lokal)
- [ ] Checklist §16.1 tuntas: baris ⏸ (TLS 1.3/HSTS, ASVS transport) dibuktikan di domain sungguhan
- [ ] Retensi 90 hari aktif (#123)
- [ ] **Rekonsiliasi koin nol selisih 3 hari berturut-turut** di `beta` sebelum undangan dikirim (jalankan alur demo lewat API sungguhan tiap hari)
- [ ] Alert biaya vendor aktif dan **pernah diuji memicu**
- [ ] Runbook tiga skenario (`R-04`, sudah ada; baca ulang terhadap infra baru)

Lalu: undangan **beta tertutup** dikirim → `R-05` cadangan bug selama minggu
pertama beta. Load test 500 rps di satu VM gratis kemungkinan **tidak** lulus;
hasilnya dicatat apa adanya sebagai batas beta, bukan diakali.

## Perkiraan kalender

| Minggu | Isi |
|---|---|
| 1 | Fase 0 · AI-07 · K-04 · MT-02 · beli domain · akun Oracle + VM · Midtrans sandbox · Resend |
| 2 | MT-03 · MT-04 · #123 · R-01 · isu sisa · compose produksi + pipeline arm64 · `beta` hidup + V1–V13 |
| 3 | Soak 3 hari (rekonsiliasi) · load test · checklist §16 · undangan beta |

Kurang lebih **3 minggu**. Yang paling mungkin menggeser jadwal adalah
mendapatkan VM ARM di Oracle, bukan kode.

## Yang sudah diputuskan (1 Des)

- Dev A mengambil alih seluruh sisa pekerjaan.
- Hosting: gratis penuh (rekomendasi di Fase 2).
- Domain: dibeli.
- Rilis: beta tertutup dengan Midtrans sandbox.

## Yang masih menunggu pemilik

1. Setuju rekomendasi Oracle + Cloudflare, termasuk risiko reklamasi dan
   tanpa staging terpisah?
2. Setuju rekomendasi vendor di Fase 3?
3. `#98`: jenis entri koin untuk pembelian kredit freeze (menyentuh `coin_ledger`).
4. `#123`: kalau retensi 90 hari butuh kolom baru, skemanya disetujui dulu.
