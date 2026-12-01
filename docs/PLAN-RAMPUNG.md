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

## Fase 2 — Infrastruktur (mulai hari 1, paralel dengan Fase 1)

1. **Domain dengan satu domain induk**: `app.<domain>` untuk web dan
   `api.<domain>` untuk API, cookie `Domain=.<domain>`. Satu langkah ini menutup
   tiga hal: `#176`/`A-04` (middleware web akhirnya melihat cookie),
   `SameSite=None` (`AUTH_COOKIE_CROSS_SITE` dibuang), dan pemblokiran cookie
   pihak ketiga oleh Safari/ITP. Resend juga butuh domain terverifikasi untuk
   email verifikasi dan reset password.
2. **Hosting** (rekomendasi: Railway berbayar untuk semuanya). Pipeline,
   `infra/Dockerfile.*`, dan `infra/railway/*.json` sudah terbukti di 12 dari 13
   V. Web ikut pindah ke Railway, karena paket Hobby Vercel bukan untuk
   pemakaian komersial dan web di domain yang sama menyederhanakan langkah 1.
   Satu project, dua environment: `staging` (kecil) dan `production`.
3. **Pipeline produksi.** Tambah `deploy-production.yml`, dipicu manual dari tag
   setelah staging hijau, dengan urutan yang sama: migrasi → cek skema → api,
   worker, ai → web → smoke. Hidupkan lagi pemicu otomatis `deploy-staging.yml`.
4. **Data.** Postgres dengan backup/PITR (PRD §19.1 meminta PITR untuk
   produksi; cek fitur paketnya). Redis `noeviction`. Bucket R2 terpisah per
   environment.
5. **`F-05` dibuktikan ulang.** V1–V13 dijalankan di staging baru, termasuk
   **V13 (rollback terukur)**. Bukti lama tidak otomatis berlaku untuk instance
   baru. Setelah itu kamu mengumumkan "staging ready", dan baris DoD
   "ter-deploy ke staging" dikembalikan.
6. Jadikan `image runtime` required status check (disetujui 5 Okt, belum
   dipasang).

## Fase 3 — Vendor (ajukan hari 1; lead time-nya yang paling panjang)

| Vendor | Membuka | Catatan |
|---|---|---|
| Midtrans | `P-02`, top-up sungguhan | Kunci sandbox langsung jadi → `P-02` bisa `done`. Kunci **produksi** butuh verifikasi bisnis, jadi ajukan sekarang |
| Copyleaks | `K-03`, scan di `K-04` | Tanpa kredensial ia gagal tertutup, jadi klinik tetap aman tapi mati |
| OpenAI/Gemini | `AI-07`, `MT-02`, `MT-03`, Prompt Lab | Pasang batas pemakaian di sisi vendor + alert biaya (`SA-03`) |
| Resend | Email verifikasi, reset password, peringatan streak | Butuh domain dari Fase 2 |
| Retool | `SA-04` | Query siap di `docs/retool/queries.sql`; perakitannya ±30 menit. Cek apakah paket gratisnya cukup |

Vendor yang tidak dibeli **tidak menahan rilis**: fiturnya gagal tertutup dan
kartunya dicatat sebagai potongan v0.1 secara eksplisit (preseden: #223).

## Fase 4 — Gerbang rilis dan go-live

Seluruh gerbang E10 (PRD) wajib terpenuhi:

- [ ] E2E Playwright hijau di CI (`R-01`)
- [ ] p95 `/hub` dan leaderboard < 250 ms pada 500 rps, **diulang di infra staging** (`R-02` lulus di lokal)
- [ ] Checklist §16.1 tuntas: baris ⏸ (TLS 1.3/HSTS, ASVS transport) dibuktikan di domain sungguhan
- [ ] Retensi 90 hari aktif (#123)
- [ ] **Rekonsiliasi koin nol selisih 3 hari berturut-turut** di staging (jalankan alur demo lewat API sungguhan tiap hari)
- [ ] Alert biaya vendor aktif dan **pernah diuji memicu**
- [ ] Runbook tiga skenario (`R-04`, sudah ada; baca ulang terhadap infra baru)

Lalu: deploy produksi → smoke → **beta tertutup** (PRD §19.1) → `R-05`
cadangan bug selama minggu pertama beta.

## Perkiraan kalender

| Minggu | Isi |
|---|---|
| 1 | Fase 0 · AI-07 · K-04 · MT-02 · domain + Railway + vendor diajukan |
| 2 | MT-03 · MT-04 · #123 · R-01 · isu sisa · staging hidup + V1–V13 |
| 3 | Soak 3 hari (rekonsiliasi) · load test ulang · checklist §16 · produksi · beta |

Kurang lebih **3 minggu**, dengan syarat keputusan di bawah diambil di hari
pertama. Yang paling mungkin menggeser jadwal adalah verifikasi Midtrans
produksi, bukan kode.

## Keputusan yang hanya bisa diambil pemilik

1. Hosting dan anggaran (rekomendasi: Railway berbayar untuk semuanya).
2. Domain.
3. Vendor mana yang dibeli sekarang; sisanya jadi potongan v0.1 yang tertulis.
4. Produksi langsung memakai uang sungguhan, atau beta tertutup dengan Midtrans
   sandbox dulu.
5. `#98`: jenis entri koin untuk pembelian kredit freeze (menyentuh `coin_ledger`).
