# Runbook — deploy SITE DEMO ke Railway (trial $5 / 30 hari)

Keputusan Dev A, 15 Des 2026: site demo naik di **Railway** dengan akun baru,
dan seluruh stack harus muat di **kredit trial $5 selama 30 hari**. Semua
fitur berjalan dalam **mode demo** (tanpa Midtrans, Copyleaks, LLM, maupun
Resend — `docs/PLAN-RAMPUNG.md`).

Alternatif satu-VM (`infra/demo` + Caddy) tetap ada di
[`deploy-demo.md`](deploy-demo.md); kodenya sama, hanya bentuk deploy-nya
yang berbeda.

> **Belum pernah dijalankan terhadap Railway sungguhan.** Yang sudah
> terbukti secara lokal (15 Des): `MODE=all` lulus E2E alur inti dan alur
> Mastery melalui web satu origin; WebSocket ber-sesi tersambung lewat
> rewrite Next; body 12–24 MB dijawab `413` oleh API, bukan 500 oleh proxy.
> Yang baru terbukti di Railway: build di builder Railway, jaringan privat,
> serverless, Bucket, dan biaya. Langkah 7 adalah pembuktiannya.

---

## Anggaran — kenapa susunannya begini

Tarif Railway: RAM **$10/GB-bulan**, CPU **$20/vCPU-bulan**, dibayar per
menit. $5 untuk 30 hari berarti total RAM seluruh service rata-rata
**≈ 400 MB**. Pembanding: staging lama (postgres, redis, api, worker, ai —
web di Vercel) habis kreditnya sekitar **hari ke-31** (CLAUDE.md, "Staging").

Diukur lokal saat aktif: app (`MODE=all`) ±120 MB, web ±145 MB, ai ±80 MB,
ditambah Postgres dan Redis. Itu sebabnya:

| Keputusan | Hemat |
|---|---|
| API + worker **satu proses** (`MODE=all`) | satu runtime Node dan satu slot service |
| `web` dan `ai` **serverless** (tidur saat sepi) | RAM keduanya hampir nol di jam sepi |
| Satu origin lewat **rewrite Next**, bukan Caddy | tidak ada service keenam |
| **Bucket** Railway, bukan MinIO | tidak ada container storage |
| `app` **tanpa domain publik** | — (keamanan: lihat `TRUST_PROXY_HOPS`) |

**Yang dimatikan sama sekali:** PR environments, environment kedua
(staging), replika > 1, integrasi Git Railway, telemetri Next.

`app`, Postgres, dan Redis **tidak bisa tidur**: penjadwal job berkala
(outbox, `scan-demo` tiap 5 detik) selalu bicara ke Postgres dan Redis.

---

## 1 · Akun dan project (sekali, manusia)

1. Daftar Railway dengan akun baru. Satu akun per orang — membuat beberapa
   akun untuk menumpuk trial bisa melanggar ketentuan Railway.
2. Buat **satu project**, region **Southeast Asia (Singapore)**.
3. Project Settings → **matikan PR Environments**. Setiap salinan
   environment memakan kredit yang sama, diam-diam.

## 2 · Service (sekali)

Buat dengan **nama persis** ini — workflow memanggil service berdasarkan nama:

| Nama | Cara membuat |
|---|---|
| `Postgres` | + New → Database → PostgreSQL |
| `Redis` | + New → Database → Redis |
| `Bucket` | + New → Bucket (satu saja — lihat catatan di bawah) |
| `app` | + New → **Empty Service** |
| `ai` | + New → **Empty Service** |
| `web` | + New → **Empty Service** |

Itu **5 service + 1 bucket**. Kalau Railway menghitung bucket sebagai service
keenam dan menolaknya, pakai Cloudflare R2 (sudah dipakai staging lama) dan
isi variabel `S3_*` dengan kredensial R2.

**Satu bucket untuk dokumen dan aset** disengaja: kredensial Bucket Railway
berlaku per bucket, sementara API memakai satu pasang kunci. Kunci objeknya
tidak bertabrakan (`cvs/…`, `scans/…` vs `store/…`).

**Jangan** menyambungkan repo GitHub ke service mana pun (CLAUDE.md,
"Staging", hal 1). Service ini hanya diisi dari workflow.

## 3 · Variabel per service

Buat rahasia di mesinmu:

```bash
openssl rand -base64 48
```

```bash
openssl rand -hex 24
```

Yang pertama untuk `AUTH_SECRET`, yang kedua untuk `AI_SERVICE_TOKEN`.
Nilai `${{…}}` adalah *reference variable* Railway — tempel apa adanya.

### `app`

| Variabel | Nilai |
|---|---|
| `RAILWAY_DOCKERFILE_PATH` | `infra/Dockerfile.api` |
| `MODE` | `all` |
| `DEMO_MODE` | `true` |
| `NODE_ENV` | `production` |
| `PORT` | `3001` |
| `API_PORT` | `3001` |
| `DATABASE_URL` | `${{Postgres.DATABASE_URL}}` — **tanpa** `sslmode` (jaringan privat) |
| `REDIS_URL` | `${{Redis.REDIS_URL}}` |
| `AUTH_SECRET` | hasil `openssl rand -base64 48` |
| `APP_URL` | `https://${{web.RAILWAY_PUBLIC_DOMAIN}}` |
| `API_URL` | `https://${{web.RAILWAY_PUBLIC_DOMAIN}}` — URL API **publik** = domain web (satu origin) |
| `TRUST_PROXY_HOPS` | `1` — lihat langkah 7 |
| `AI_SERVICE_URL` | `http://ai.railway.internal:8000` — lihat catatan *private domain* di bawah |
| `AI_SERVICE_TOKEN` | `${{ai.AI_SERVICE_TOKEN}}` |
| `S3_ENDPOINT` · `S3_REGION` · `S3_ACCESS_KEY` · `S3_SECRET_KEY` | dari panel kredensial **Bucket** (reference ke variabelnya) |
| `S3_BUCKET_DOCUMENTS` · `S3_BUCKET_ASSETS` | **keduanya** `${{Bucket.BUCKET}}` — nama bucket untuk API S3, bukan `RAILWAY_BUCKET_NAME` |
| `S3_FORCE_PATH_STYLE` | `false` **hanya** kalau panel Bucket menyebut *virtual-hosted*; selain itu jangan disetel |
| `LOG_FORMAT` | `json` |

**Jangan** mengisi `MIDTRANS_*`, `COPYLEAKS_*`, `RESEND_API_KEY`, atau kunci
LLM apa pun. API menolak **boot** kalau mode demo bercampur kunci vendor asli.

Settings: **tanpa** Public Networking (jangan Generate Domain). Healthcheck
Path `/health/ready`. Serverless **mati**. Replicas 1.

### `ai`

| Variabel | Nilai |
|---|---|
| `RAILWAY_DOCKERFILE_PATH` | `infra/Dockerfile.ai` |
| `PORT` | `8000` |
| `NODE_ENV` | `production` |
| `LLM_PROVIDER` | `demo` |
| `AI_SERVICE_TOKEN` | hasil `openssl rand -hex 24` |
| `REDIS_URL` | `${{Redis.REDIS_URL}}` |

Settings: tanpa domain publik. Healthcheck Path `/health`. **Serverless
nyala.** Saat ia tidur, panggilan pertama dari `app` bisa ditolak; dispatcher
`ai_jobs` mencoba ulang 3× dengan backoff, jadi job tetap jalan — hanya
lebih lambat beberapa detik.

### `web`

| Variabel | Nilai |
|---|---|
| `RAILWAY_DOCKERFILE_PATH` | `infra/Dockerfile.web` |
| `NEXT_PUBLIC_DEMO_MODE` | `true` — **di-inline saat build** |
| `API_INTERNAL_URL` | `http://app.railway.internal:3001` — **dibekukan saat build** ke rewrite |
| `API_URL` | `http://app.railway.internal:3001` — runtime, untuk middleware konsol |
| `PORT` | `3000` |
| `HOSTNAME` | `0.0.0.0` |

`NEXT_PUBLIC_API_URL` **jangan disetel**: kosong di build produksi berarti
origin yang sama (`apps/web/lib/api-base.ts`).

Settings: **Generate Domain** → port `3000`. Healthcheck Path `/login`.
**Serverless nyala.**

> **Private domain ditulis langsung, bukan `${{x.RAILWAY_PRIVATE_DOMAIN}}`.**
> Reference itu bernilai KOSONG sampai service tujuannya pernah deploy sekali
> (endpoint jaringan privatnya baru dibuat saat deploy pertama). Di deploy
> pertama, `web` akan membekukan `http://:3001` ke rewrite-nya dan `app`
> memanggil `http://:8000`, tanpa galat apa pun saat build. Nama
> `<service>.railway.internal` mengikuti nama service, jadi nama persis di
> langkah 2 tetap wajib. Ditemukan saat setup pertama, 15 Des.

> Dua variabel `web` dibaca **saat build**. Mengubahnya tanpa deploy ulang
> tidak mengubah apa pun di site yang berjalan.

### `Redis`

Pastikan `maxmemory-policy` adalah `noeviction` (bawaan Redis). Redis
menyimpan antrean BullMQ; kunci yang diusir diam-diam adalah job yang
hilang diam-diam.

## 4 · GitHub (sekali)

> **Akun trial tidak bisa membuat project token** (diukur 15 Des 2026). Selama
> masih trial, workflow di langkah 5 tidak bisa dipakai; jalankan urutan yang
> sama dari mesinmu dengan Railway CLI yang login sebagai dirimu:
>
> ```bash
> railway login && railway link            # project strive-demo, env production
> export DATABASE_URL="$(railway variables --service Postgres --kv | sed -n 's/^DATABASE_PUBLIC_URL=//p')?sslmode=require&uselibpqcompat=true"
> pnpm db:migrate && node scripts/schema-check-readonly.mjs
> pnpm seed && pnpm seed:content db/seeds/content/contoh-track.json
> node scripts/schema-check-readonly.mjs --hitung-konten
> railway up --ci --service app && railway up --ci --service ai && railway up --ci --service web
> ```
>
> Lalu smoke yang sama dengan job `smoke` di workflow. Urutannya tidak boleh
> dibalik, alasannya sama dengan workflow.

1. Railway: Project Settings → Tokens → buat **project token** untuk
   environment `production`.
2. GitHub: Settings → Environments → buat **`railway-demo`**:

| Jenis | Nama | Isi |
|---|---|---|
| secret | `RAILWAY_TOKEN` | project token |
| secret | `RAILWAY_DATABASE_URL` | `DATABASE_PUBLIC_URL` dari service Postgres, ditambah `?sslmode=require&uselibpqcompat=true` |
| variable | `RAILWAY_WEB_HOST` | domain web tanpa `https://`, mis. `strive-demo.up.railway.app` |

`uselibpqcompat=true` wajib — tanpa itu driver `pg` memperlakukan
`sslmode=require` sebagai verifikasi penuh dan menolak sertifikat proxy
publik Railway (tabel jebakan CLAUDE.md, baris `sslmode`).

## 5 · Deploy

Actions → **Deploy Railway demo** → Run workflow (centang `semai` di deploy
pertama; aman dibiarkan menyala — seeder idempoten).

Urutannya: migrasi → cek skema hanya-baca → semai → `app` → `ai` → `web` →
smoke lewat domain web (`/health/ready`, `mode: all`, handshake WebSocket,
`/login`). Migrasi gagal = berhenti; tidak ada yang naik.

## 6 · Superadmin / mentor untuk konsol

Daftar lewat aplikasi, lalu dari mesinmu (pakai `DATABASE_PUBLIC_URL`):

```bash
psql "$RAILWAY_DATABASE_URL" -c "UPDATE users SET role='superadmin' WHERE email='…';"
```

Satu-satunya SQL tulis yang dibolehkan langsung ke database ini (sama dengan
instruksi `pnpm seed` di CLAUDE.md).

## 7 · Bukti pertama (wajib, manual)

Dari browser ponsel, di `https://<RAILWAY_WEB_HOST>`:

1. `/register` — spanduk "Mode demo" tampil. Daftar, selesaikan satu lesson,
   buka Hub.
2. Dompet → top-up → "Bayar (demo)" → saldo naik.
3. Klinik → unggah PDF → estimasi + biaya → skor muncul. **Ini sekaligus
   membuktikan Bucket**: galat unggah di sini hampir selalu berarti
   `S3_FORCE_PATH_STYLE` atau endpoint yang salah.
4. Karir → CV builder; Mastery → satu sesi wawancara. Permintaan pertama
   setelah `ai` tidur boleh lambat beberapa detik.
5. Squad → papan peringkat bergerak tanpa reload (WebSocket lewat rewrite).

Atau dari mesinmu:

```bash
E2E_BASE_URL=https://<RAILWAY_WEB_HOST> pnpm test:e2e
```

**Buktikan `TRUST_PROXY_HOPS=1`.** Buka log `app`, cari baris request dari
browsermu: `client_ip` harus alamat publikmu, `xff_count` ≥ 1. Kalau
`client_ip` berupa alamat privat (`10.…`, `100.…`, `fd…`), hitungan hop-nya
salah dan semua pengguna berbagi satu jatah rate limit. Diukur lokal: proxy
Next meneruskan `X-Forwarded-For` apa adanya tanpa menambah entri, jadi entri
paling kanan tetap milik edge Railway — **selama `app` tidak punya domain
publik**. Domain publik di `app` membuat klien bisa mengirim header itu
langsung.

## 8 · Pantau biaya — ini bagian dari operasi, bukan opsional

Jatah harian **$5 / 30 ≈ $0,17**. Kredit yang habis menghentikan **semua**
service tanpa peringatan — persis cara staging lama mati (#151).

- Hari ke-2/3: buka **Usage**. Di atas ±$0,50 pada hari ke-3 berarti tidak
  akan sampai hari ke-30.
- Periksa grafik memori `web` dan `ai`: keduanya harus turun ke nol di jam
  sepi. Yang tidak pernah tidur adalah tanda ada lalu lintas keluar yang
  menahannya.
- Tuas kalau boros: naik ke Hobby ($5/bulan sudah termasuk $5 pemakaian), atau
  pindah ke satu VM (`deploy-demo.md`).

**Setelah 30 hari** trial berakhir dan paket Free (3 service, 0,5 GB) tidak
sanggup menjalankan stack ini. Volume trial dihapus 30 hari setelah kredit
habis — kalau datanya mau disimpan, `pg_dump` sebelum itu.

## Rollback

Per service: Deployments → deployment sebelumnya → **Redeploy**. Migrasi
forward-only dan expand/contract (PRD §19.4), jadi kode lama tetap berjalan di
skema baru; rollback tidak pernah memundurkan migrasi.

## Yang SENGAJA tidak ada di sini

- **Bukan produksi.** `MODE=all` ditolak boot tanpa `DEMO_MODE=true`;
  produksi menjalankan api dan worker sebagai dua proses (PRD §8.1).
- **Database ini tidak boleh dipakai untuk produksi.** Ledger koin
  append-only — koin demo tertinggal selamanya.
- **Tidak ada `railway.json`.** Config-as-code Railway berhenti dibaca untuk
  service baru (`infra/railway/README.md`); Dockerfile dipilih lewat
  `RAILWAY_DOCKERFILE_PATH`, sisanya di Settings service.
- **Tidak ada pemicu otomatis.** Deploy hanya lewat tombol.
