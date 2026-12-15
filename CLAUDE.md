# CLAUDE.md — Strive Academy

Repo knowledge. Dibaca otomatis oleh Claude Code di setiap sesi.

> **Sumber kebenaran:** `docs/PRD.md` (perilaku) · `docs/BACKLOG.md` (estimasi & ID) · `docs/DELIVERY-PLAN.md` (jadwal) · file ini (konvensi kode).
> Kalau ada pertentangan, PRD menang untuk perilaku, file ini menang untuk cara menulis kode.

---

## Apa ini

Platform belajar-karir B2C untuk mahasiswa Indonesia. Dua mesin: **retensi** (streak, kartu bite-sized, squad, liga, koin) dan **monetisasi** (klinik plagiarisme, ATS CV, Mastery Track, store). Keduanya terhubung lewat Strive Coins.

**Bukan** produk B2B. Tidak ada multi-tenancy, blockchain, atau hardware. Jangan pernah menyarankannya.

---

## Sepuluh aturan yang tidak boleh dilanggar

Kalau sebuah perubahan melanggar salah satu ini, **hentikan dan tanya** — jangan cari jalan pintas.

### 1. `coin_ledger` append-only

Tidak pernah `UPDATE`, tidak pernah `DELETE`. Trigger database menolaknya. Koreksi ditulis sebagai entri `adjust` baru.

### 2. `users.coin_balance` adalah cache, bukan kebenaran

Kebenarannya `SUM(coin_ledger.amount)`. Kalau menulis saldo tanpa menulis ledger di transaksi yang sama, itu bug.

### 3. Semua perpindahan koin lewat `CoinLedgerService`

Tidak ada kode lain yang boleh `INSERT INTO coin_ledger` atau `UPDATE users.coin_balance`. Store, scan, payment, attempt — semuanya memanggil service.

### 4. Setiap efek samping berbayar memakai hold → settle | release

Tidak pernah "debit lalu refund manual". Refund manual berarti ada manusia yang harus tahu bahwa refund dibutuhkan, dan itu tidak terjadi.

### 5. "Hari ini" selalu zona waktu pengguna

```sql
(now() AT TIME ZONE users.timezone)::date
```

Jangan pernah `::date` atas timestamptz UTC untuk urusan streak, quest, atau kuota harian. Dihitung di Postgres, bukan di Node — agar tidak bergantung pada TZ proses.

### 6. Tidak ada penulisan Redis di dalam transaksi Postgres

Cache yang berisi nilai dari transaksi yang di-rollback lebih berbahaya daripada cache kosong. Pakai `outbox_events`.

### 7. Redis adalah turunan, selalu bisa dibangun ulang

Setiap struktur di Redis harus punya fungsi rebuild dari Postgres. Kalau menambah kunci Redis baru tanpa fungsi rebuild-nya, itu belum selesai.

### 8. Node tidak pernah memanggil LLM langsung

Selalu lewat `ai_jobs` + AI service. Batas ini yang membuat biaya bisa diaudit di satu tempat.

### 9. Penilaian selalu di server

Skor lesson, skor ATS, poin — client tidak pernah dipercaya. Kunci jawaban dibuang di serializer sebelum dikirim.

### 10. Enqueue setelah commit

`queue.add()` tidak pernah di dalam `db.transaction()`. Job yang berjalan sebelum commit akan membaca data yang belum ada.

---

## Struktur repo

```
strive-academy/
├─ apps/
│  ├─ web/                     Next.js 15 · App Router · Tailwind · Shadcn · Framer Motion
│  │  ├─ app/
│  │  │  ├─ (auth)/            login, register, reset, verify
│  │  │  ├─ (student)/
│  │  │  │  ├─ hub/            streak, quest harian, ringkasan squad
│  │  │  │  ├─ learn/          track, modul, kartu bite-sized
│  │  │  │  ├─ squad/          anggota, leaderboard, antrean review
│  │  │  │  ├─ clinic/         unggah & riwayat scan
│  │  │  │  ├─ career/         ATS CV builder, prompt lab
│  │  │  │  ├─ mastery/        wawancara, personal statement
│  │  │  │  ├─ store/          etalase penukaran koin
│  │  │  │  └─ wallet/         saldo, ledger, top-up
│  │  │  └─ (console)/         mentor + superadmin, layout padat
│  │  ├─ components/           komposisi; primitif ada di packages/ui
│  │  ├─ lib/                  api client (typed), ws client, hooks
│  │  └─ public/
│  │
│  └─ api/                     NestJS · REST + WebSocket · MODE=api|worker|all
│                              (`all` = api+worker satu proses, HANYA bersama
│                              DEMO_MODE=true — site demo Railway)
│     └─ src/
│        ├─ main.ts
│        ├─ common/            guards (SessionGuard · RolesGuard · ACCESS_MATRIX),
│        │                     interceptor idempotency, filter, zod pipe
│        ├─ infra/             kysely, redis, bullmq, storage, http clients
│        ├─ modules/
│        │  ├─ ai/                     ai_jobs + klien layanan AI (AI-06).
│        │  │                          SATU-SATUNYA penulis ai_jobs — itu yang
│        │  │                          membuat aturan 8 benar secara konstruksi
│        │  ├─ auth/ users/ learning/ streak/ squad/ league/
│        │  ├─ wallet/ payment/ store/ scan/
│        │  ├─ career/ mastery/       (proxy tipis ke AI service)
│        │  └─ mentor/ admin/ notification/
│        ├─ realtime/          ws gateway + redis pub/sub adapter
│        └─ workers/           penjadwal (yang MENYALAKAN sisanya — #203)
│                              outbox · scan · ai-dispatch · notify
│                              league-rollup · reconcile-balance · reaper
├─ services/ai/                Python 3.12 · FastAPI
│  ├─ requirements.txt         RUNTIME saja — yang masuk image (#215)
│  ├─ requirements-dev.txt     `-r requirements.txt` + pytest + pypdf
│  └─ app/
│     ├─ main.py
│     ├─ routers/              cv.py · prompt.py · interview.py · statement.py
│     ├─ pipelines/            extract.py · ats_score.py · llm.py · render.py
│     ├─ prompts/              template berversi, diuji terpisah
│     └─ core/                 config, auth service-to-service, cache
├─ packages/
│  ├─ contracts/               skema zod + tipe TS, dipakai web & api
│  └─ ui/                      token design system + primitif Shadcn
├─ db/
│  ├─ migrations/              SQL murni, berurut, forward-only
│  │                           001 = 31 tabel · 002 = trigger kapasitas squad
│  │                           003 = peer_reviews FK · 004 = Better-Auth (33)
│  │                           005 = trigger AU-6
│  │                           006 = view admin_* + role strive_readonly
│  │                           007 = contract auth (buang password_hash,
│  │                                 email_verified_at, refresh_tokens)
│  │                           008 = squads.season_id NOT NULL
│  │                           009 = ai_jobs.error_code (#190)
│  │                           010 = idempotensi coin_ledger PER PENGGUNA (#200)
│  └─ seeds/                   seed-dev.mjs (F-13) · seed-content.mjs (F-11)
│                              + content/ contoh
├─ scripts/                    perkakas lintas-OS, Node murni, nol dependensi
│                              dev-web · dev-api · dev-ai · db-migrate · db-types
│                              resolve-bin · not-implemented (placeholder exit 0)
│                              load-test (R-02, open-loop — lihat docs/reports/R-02)
├─ docs/                       PRD.md · BACKLOG.md · DELIVERY-PLAN.md
└─ infra/                      docker-compose dev, Dockerfile, CI
```

### Kepemilikan file

> **Sejak 1 Des 2026 Dev A memegang SELURUH repo** — keputusan Dev A (isu #266,
> `docs/PLAN-RAMPUNG.md`). Baris "Dev B saja" dan "Dev B menulis" di bawah
> dipertahankan sebagai sejarah pembagian, tapi tidak lagi menahan siapa pun:
> `packages/ui`, `packages/contracts`, `apps/web`, dan `services/ai` kini boleh
> diubah Dev A langsung.
>
> **Yang hilang karenanya:** tidak ada lagi PR yang punya reviewer manusia —
> arah review satu-satunya (Dev A me-review Dev B) ikut habis. Penggantinya
> tetap yang tiga di bagian DoD (CI, test integrasi terhadap DB sungguhan,
> membaca ulang secara bermusuhan), ditambah `/code-review` sebelum merge dan
> sabotase penjaga di setiap jalur uang. Itu lebih lemah daripada mata kedua,
> dan itu harga yang diketahui.

| Path | Pemilik | Aturan |
|---|---|---|
| `db/migrations/` | **Dev A saja** | Dev B mengajukan kebutuhan skema sebagai isu, bukan migrasi tandingan |
| `packages/ui/` | **Dev B saja** | Dev A memakai apa adanya; kalau kurang, minta |
| `packages/contracts/` | Dev B menulis, Dev A memakai | Perubahan breaking = PR terpisah |
| `apps/api/src/modules/learning/attempts.service.ts` | **Dev A saja** | Satu transaksi, satu pemilik |
| `db/migrations/001_init.sql` | **tidak ada pemilik** | Sudah diterapkan. Forward-only: koreksi = migrasi baru, bukan edit |
| `apps/api/src/infra/kysely/database.d.ts` | **hasil generate** | Jangan diedit tangan. `pnpm db:types`, lalu commit |
| `scripts/` | Dev A | Perkakas lintas-OS. Dev B memakai; kalau kurang, minta |

---

## Perintah

```bash
pnpm i                    # pasang seluruh workspace
docker compose up -d      # PostgreSQL, Redis, MinIO (port 55432/56379/59000)
cp .env.example .env      # WAJIB, lalu isi AUTH_SECRET: openssl rand -base64 48

pnpm db:migrate           # forward-only, satu transaksi per file, checksum diperiksa
pnpm db:types             # generate tipe Kysely DARI SKEMA SUNGGUHAN, lalu prettier
pnpm seed                 # data dev: harga, 1 track lengkap, 8 item store. Idempoten
pnpm seed:content <file>  # ADA (F-11, #41). Impor kartu dari CSV/JSON, idempoten

pnpm dev                  # web + api + ai bersamaan
pnpm dev:web              # hanya Next.js
pnpm dev:api              # hanya NestJS (MODE=api)
pnpm dev:worker           # NestJS mode worker
pnpm dev:ai               # FastAPI

pnpm lint                 # ESLint seluruh workspace
pnpm typecheck            # tsc --noEmit seluruh workspace
pnpm test                 # Vitest unit + integrasi
pnpm test:e2e             # R-01: Playwright, butuh stack mode demo menyala — apps/web/e2e/README.md
pnpm build                # workspace TypeScript. services/ai lewat pytest

cd services/ai && ./.venv/bin/python -m pytest        # macOS / Linux
cd services/ai && ./.venv/Scripts/python -m pytest    # Windows
```

Sebelum membuka PR:

```bash
pnpm lint && pnpm typecheck && pnpm test && pnpm build && node scripts/audit-deps.mjs
```

> **`audit-deps.mjs` ADA di baris itu sejak 5 Okt, dan dulu tidak.** Job CI
> bernama `lint · typecheck · test · build` menjalankan **lima** langkah, bukan
> empat — langkah kelimanya `audit:kebijakan`. Jadi gerbang lokal bisa `EXIT=0`
> sementara job CI dengan nama IDENTIK merah, dan itu benar-benar terjadi: dua
> PR (#199, #201) ketahuan setelah di-push, bukan sebelum. Nama yang sama untuk
> dua isi yang berbeda adalah jenis kekeliruan yang tidak akan pernah terlihat
> dari salah satu sisinya.

> **`.env` WAJIB, dan baris di atas dulu menulis sebaliknya.** Klaim lama
> *"opsional: stack jalan tanpa .env, semua punya default"* salah di dua
> tempatnya: `DATABASE_URL` tidak punya default (dan memang TIDAK boleh punya
> — default yang menunjuk dev adalah jebakan yang sama dengan `createS3FromEnv`),
> dan `.env.example` sengaja mengosongkan `AUTH_SECRET` karena repo ini publik.
> Pembungkus di `scripts/` sekarang **memuat `.env`** (`scripts/env-berkas.mjs`),
> dengan shell tetap menang atas berkas. Ditemukan Dev B saat onboarding (#178).

> **`pnpm seed` dan `pnpm seed:content` adalah dua hal yang BERBEDA — jangan tertukar.**
> `pnpm seed` (`F-13`) membuat data dev supaya stack bisa dipakai: satu `pricing_config`
> aktif dengan angka `docs/PRD.md` §6 yang TERKUNCI, satu track lengkap sampai kartu, dan
> 8 `store_items`. `pnpm seed:content <file>` (`F-11`) mengimpor konten belajar dari
> CSV/JSON. Keduanya idempoten dan **tidak pernah UPDATE atau DELETE** — hanya
> `INSERT … ON CONFLICT DO NOTHING`, yang membuat "data pengguna tidak pernah ditimpa"
> benar secara konstruksi, bukan karena hati-hati.
>
> Pengguna jangkar yang dibuat `pnpm seed` **tidak bisa login** dan itu disengaja: repo ini
> publik. Untuk superadmin yang bisa dipakai, daftar lewat aplikasi lalu
> `UPDATE users SET role='superadmin' WHERE email='…'`.

**Port bisa ditimpa** lewat `.env`: `WEB_PORT`, `API_PORT`, `AI_SERVICE_PORT`.
Port PostgreSQL/Redis/MinIO sengaja digeser dan **terikat ke `127.0.0.1`** — repo ini
publik dan password dev-nya ada di dalamnya.

---

## Stack & versi

| Lapisan | Teknologi |
|---|---|
| Frontend | Next.js 15 (App Router), React, TypeScript strict |
| Styling | Tailwind 3.4, Shadcn/UI, Framer Motion |
| Backend | Node 22, NestJS 10, TypeScript strict |
| Query | **Kysely** (bukan ORM penuh) |
| AI | Python 3.12, FastAPI, Pydantic v2 |
| DB | PostgreSQL 16 |
| Cache/queue | Redis 7, BullMQ |
| Auth | **Better-Auth** — jangan tulis logika auth sendiri |
| Payment | **Midtrans Snap hosted** — jangan buat halaman checkout sendiri |
| Admin | **Retool** — jangan buat UI admin React sendiri |
| Email | Resend |
| Test | Vitest, Playwright, pytest |

### Yang dibeli, bukan dibangun

Kalau muncul dorongan membangun salah satu ini dari nol, **berhenti** — sudah diputuskan untuk dibeli, dan penghematannya sudah masuk jadwal:

- Auth → Better-Auth
- Halaman checkout → Midtrans Snap hosted
- Panel admin → Retool di atas view SQL read-only
- Komponen UI dasar → Shadcn blocks apa adanya
- Pengiriman email → Resend

---

## Pola wajib

### Transaksi penyelesaian micro-task

Satu transaksi menulis **enam** hal. Jangan pernah memecahnya.

```ts
await db.transaction().execute(async (trx) => {
  const attemptDate = await localDate(trx, userId);      // tanggal LOKAL pengguna
  const attempt = await insertAttempt(trx, { ..., attemptDate });
  const streak  = await streaks.recordActivity(trx, userId);
  const wallet  = await coins.write(trx, { entryType: 'earn_lesson', ... });
  const quest   = await bumpDailyQuest(trx, userId);
  await bumpSquadPoints(trx, userId, points);
  await trx.insertInto('outbox_events').values({ topic: 'points.awarded', ... }).execute();
});
// queue.add() DI SINI, setelah commit — tidak pernah di dalam transaksi
```

### Menulis koin

```ts
// SELALU begini
await coins.write(trx, {
  userId, entryType: 'spend_scan', amount: -2400,
  refType: 'scan', refId: scan.id, idempotencyKey,
});

// JANGAN PERNAH begini
await trx.updateTable('users').set({ coin_balance: newBalance })...
await trx.insertInto('coin_ledger').values(...)...
```

### Hold → settle | release

```ts
const hold = await coins.hold(trx, { userId, amount: 2400, refType: 'scan', refId });
// ... pekerjaan berjalan ...
await coins.settle(trx, { userId, refType: 'scan', refId });   // berhasil
await coins.release(trx, { userId, refType: 'scan', refId, reason }); // gagal
// Reaper melepas hold menggantung > 30 menit
```

### Outbox, bukan penulisan langsung

```ts
// DI DALAM transaksi
await trx.insertInto('outbox_events').values({ topic: 'points.awarded', payload }).execute();

// Worker terpisah, SETELAH commit
await redis.zincrby(key, points, userId);
rt.toSquad(squadId, 'score.updated', payload);
```

### Idempotensi

Setiap `POST` yang mengubah saldo atau memberi hadiah wajib `Idempotency-Key`. Dua lapis perlindungan, **keduanya PER PENGGUNA sejak migrasi 010** (isu #200):

1. `coin_ledger_user_idem_uniq` — `(user_id, idempotency_key)`
2. `coin_ledger_ref_uniq` — `(user_id, ref_type, ref_id, entry_type) WHERE ref_id IS NOT NULL`

> **Keduanya dulu GLOBAL, dan itu bukan detail sejarah.** `idempotency_key`
> dikirim KLIEN, jadi ruang nama global berarti kunci satu pengguna bisa
> mencocokkan baris pengguna lain — lihat baris `findExisting` di tabel jebakan.
> Dan `(ref_type, ref_id, entry_type)` tanpa `user_id` akan **menolak pembayaran
> reviewer KEDUA**: `PR-1` mengalokasikan dua reviewer per attempt, dan `PR-6`
> menjanjikan `earn_review` "tepat sekali" untuk masing-masing. Diputuskan
> sebelum `PR-02` menyentuh koin, saat nol baris perlu di-backfill.

### Serializer membuang kunci jawaban

```ts
// lesson_cards.content memuat { options: [{ id, text, correct, why }] }
// Serializer WAJIB membuang `correct` dan `why` sebelum respons.
// Diuji dengan snapshot test atas respons mentah.
```

### Guard vs kepemilikan

```ts
@Roles('mentor')            // guard: "peran ini boleh masuk rute ini?"
async getSquad(@Param('id') id: string, @User() actor) {
  const squad = await this.squads.byId(id);
  owns.mentorOfSquad(actor, squad.mentor_id);   // service: "ini milik siapa?"
}
```

Guard **tidak** menjawab kepemilikan. Superadmin **tidak** otomatis lolos rute student.

---

## Konvensi kode

### Umum

- TypeScript `strict: true`. Tidak ada `any` tanpa komentar yang menjelaskan kenapa.
- Tidak ada `console.log` di kode produksi — pakai logger terstruktur.
- Komentar menjelaskan **kenapa**, bukan **apa**. Kode yang butuh komentar "apa" biasanya perlu nama yang lebih baik.
- Nama dalam bahasa Inggris; komentar boleh bahasa Indonesia.
- Uang dan koin selalu **integer**, tidak pernah float.

### Penamaan

| Hal | Gaya | Contoh |
|---|---|---|
| Tabel & kolom | `snake_case` | `lesson_attempts`, `attempt_date` |
| Tipe TS & class | `PascalCase` | `CoinLedgerService`, `StructuredCV` |
| Fungsi & variabel | `camelCase` | `recordActivity`, `attemptDate` |
| Konstanta | `SCREAMING_SNAKE` | `MILESTONES`, `PROMPT_VERSION` |
| File TS | `kebab-case.role.ts` | `coin-ledger.service.ts` |
| File Python | `snake_case.py` | `ats_score.py` |
| Kode error API | `SCREAMING_SNAKE` | `INSUFFICIENT_COINS` |

### Error

```ts
// Kode error adalah KONTRAK. Pesan bukan.
throw new BadRequestException({
  code: 'INSUFFICIENT_COINS',
  message: 'Saldo koin tidak cukup',
  details: { balance: 1000, required: 2400 },
});
```

Jangan pernah parsing `message` di client. Selalu cabang pada `code`.

### Migrasi

- SQL murni, berurut, **forward-only**
- Aman dijalankan saat versi lama masih berjalan (expand/contract)
- **Tidak ada `DROP COLUMN`** dalam deploy yang sama dengan kode yang berhenti memakainya

### Test

- Setiap formula punya unit test
- Setiap jalur uang punya test integrasi dengan database nyata
- Perhitungan streak diuji di **tiga zona waktu** dan lintas tengah malam
- Matriks akses RBAC diuji untuk setiap peran salah di setiap rute

---

## Definition of Done

Item belum selesai sampai **semua** baris ini benar:

> **DILONGGARKAN SEMENTARA — 2026-09-15.** Baris "ter-deploy ke staging" **dinonaktifkan**
> atas keputusan Dev A (isu #29). `F-05` ditunda sampai Dev A mengumumkan staging siap;
> sampai saat itu, tidak ada staging untuk di-deploy, dan DoD yang mensyaratkannya membuat
> **nol item bisa `done`** — termasuk item yang sudah ter-merge dan ter-review.
>
> **Staging berdiri 25 Sep 2026 dan MATI 26 Okt 2026 (isu #151), dan baris DoD ini
> tetap dilonggarkan — sekarang tanpa pilihan lain.** `F-05` berstatus `blocked`:
> **dua belas dari tiga belas V terbukti**, dan satu-satunya yang tersisa (V13,
> rollback terukur) mustahil tanpa deployment yang hidup. Jangan membaca "URL web
> masih 200" sebagai "staging ada" — Vercel hidup tanpa backend. Lihat bagian
> **Staging** di bawah.
>
> Blok ini sebelumnya menulis "V1–V13 belum terbukti", dan itu basi sejak akhir
> September.
>
> **Saat Dev A bilang "staging ready": kembalikan baris pertama menjadi**
> `Ter-merge ke `main` **dan ter-deploy ke staging**`, hapus blok catatan ini, lalu
> periksa ulang item yang sudah `done` — sebagian mungkin belum pernah menyentuh staging.

- [ ] Ter-merge ke `main` ~~dan ter-deploy ke staging~~ *(staging ditunda — lihat catatan di atas)*
- [ ] **PR dari Dev B** di-review Dev A. **PR dari Dev A tidak butuh reviewer** — Dev A pemilik kode dan pemutus (keputusan Dev A, 2026-09-16, isu #34)
- [ ] Acceptance criteria di `docs/BACKLOG.md` **terbukti**, bukan diasumsikan
- [ ] Ada test untuk jalur yang bisa gagal: uang, idempotensi, otorisasi, batas tanggal
- [ ] `pnpm lint && pnpm typecheck && pnpm test && pnpm build` hijau
- [ ] Tidak menambah peringatan TypeScript atau lint baru
- [ ] Kalau menyentuh uang atau skema: ada catatan di PR tentang apa yang bisa rusak

> **Kenapa reviewnya satu arah, dan apa yang hilang karenanya.**
>
> Proyek ini dua orang. Aturan "setiap PR punya reviewer" berarti satu orang yang tidak
> sempat review menghentikan seluruh pekerjaan berikutnya — bukan memperlambat,
> **menghentikan**: delapan PR menumpuk dan nomor migrasi mengunci setiap item skema
> di belakangnya. Dev A memutuskan arus lebih penting daripada simetri.
>
> **Yang hilang nyata:** PR Dev A tidak lagi punya mata kedua, termasuk yang menyentuh
> `coin_ledger` dan migrasi. Gantinya cuma tiga: CI yang menolak lebih dulu, test
> integrasi terhadap database sungguhan, dan kebiasaan membaca ulang PR sendiri secara
> bermusuhan sebelum merge. Ketiganya lebih lemah daripada manusia kedua. Itu harga
> yang sudah diketahui, bukan yang terlewat.
>
> **PR bertumpuk tidak perlu approval berlapis.** Approval di puncak stack berlaku untuk
> seluruh isinya; jangan mengulang approval tiap lapis dibongkar.

### Branch protection `main` — keadaan sebenarnya

Setelan ini **tidak terlihat dari isi repo**, jadi ditulis di sini. Terakhir diubah 2026-09-16.

| Setelan | Nilai | Artinya |
|---|---|---|
| Approval dibutuhkan | **1** | Hanya menggigit PR Dev B — Dev A admin dan `enforce_admins: false` |
| `enforce_admins` | **false** | Dev A bisa merge tanpa approval. Itu yang membuat aturan keras 13 mungkin |
| `dismiss_stale_reviews` | **false** | Diubah dari `true`. Approval **tidak lagi gugur** saat ada push baru |
| `strict` status checks | **true** | Branch wajib mutakhir terhadap `main` sebelum merge |
| Status check wajib | **3** | `lint · typecheck · test · build` · `ai service · test` · `migrasi kering` |
| `image runtime` | **belum wajib** | Disetujui jadi wajib (keputusan Dev A, 5 Okt) dan **belum dipasang** — ia setelan GitHub, bukan isi repo. Ia penjaga jebakan "hijau tapi rusak" KELIMA dan lulus di setiap PR; sampai dipasang, yang menahannya hanya kebiasaan |
| Force push & penghapusan `main` | **dilarang** | — |
| `required_conversation_resolution` | **true** | Komentar review wajib diselesaikan |

**Kenapa `dismiss_stale_reviews` dimatikan, dan apa yang hilang karenanya.**

Dengan `true`, approval gugur setiap kali ada commit baru — termasuk ketika yang mendorong
adalah **reviewer-nya sendiri** dan yang didorong **bukan kode**. Itu benar-benar terjadi:
rekonsiliasi papan di PR #36 hanya menyentuh `docs/BACKLOG.md`, dan approval-nya tetap gugur.

**Yang hilang nyata:** approval sekarang **bertahan melewati perubahan kode**. Seseorang
bisa mendapat approval, lalu mendorong kode yang sama sekali berbeda, dan approval lama
tetap berlaku. Di repo dua orang dengan satu arah review, itu berarti **PR Dev B bisa
berubah isi setelah disetujui**.

Yang menahannya tinggal dua: `strict` status checks (CI wajib hijau pada commit terakhir)
dan kebiasaan melihat ulang diff sebelum merge. **Periksa `git log` PR Dev B sejak approval
sebelum me-merge-nya** — tidak ada lagi yang melakukannya untukmu.

---

## Staging — berdiri 25 September 2026, MATI 26 Oktober 2026

Ringkasan hidupnya ada di **isu #151**. `F-05` berstatus **`blocked`** sejak
28 Okt 2026, bukan `review` dan bukan `done` — lihat di bawah.

> ## ⚠ Staging Railway MATI sekitar 26 Oktober 2026
>
> Diukur 28 Okt: `api` dan `ai` menjawab **`404 Application not found`** dari
> edge Railway. Itu bukan 502 dari service yang sakit — service-nya **sudah
> tidak ada**. Kredit trial habis seperti yang dijadwalkan kalender sejak awal.
> Web di Vercel tetap 200, **tanpa backend**.
>
> **Pemicu otomatis `deploy-staging.yml` DIMATIKAN**, `workflow_dispatch`
> dipertahankan. Sebelum dimatikan, enam run berturut-turut gagal di job
> `migrasi` (`read ECONNRESET`) — dan urutannya menahan dengan benar: migrasi
> gagal sebelum apa pun ter-deploy, `web` tidak pernah naik mendahului API-nya,
> `tandai` tidak memajukan penanda. Yang rusak bukan pipeline.
>
> Deploy sukses terakhir `a56cb96` (20 Okt); tag `staging-live` masih di situ.
>
> **Jangan membaca bagian di bawah sebagai keadaan hari ini.** Alamat, perilaku,
> dan temuan di situ berlaku untuk instance yang sudah mati; ia dipertahankan
> karena ia yang menjelaskan bagaimana staging dibangun dan apa yang sudah
> terbukti di atasnya.

**Dua belas dari tiga belas V TERBUKTI** (`docs/reports/F-05/README.md`): V1–V6,
V9, V10, V12 (25 Sep), **V7** (27 Sep, setelah #152), **V11** (28 Sep, setelah
job semai #168), **V8** (30 Sep, setelah router `AI-01` #183). Pipeline deploy
sendiri terbukti bekerja ujung ke ujung.

> **Blok ini sebelumnya menulis "sepuluh dari tiga belas" dan menyebut V11 serta
> V8 masih menahan.** Keduanya lulus akhir September dan kalimat ini tidak ikut
> berubah selama sebulan — persis pola yang tabel jebakan di bawah namai:
> catatan yang benar saat ditulis, berhenti benar, dan tidak ada apa pun yang
> memerahkannya. Dikoreksi 28 Okt.

**Yang menahan `F-05` tinggal SATU: V13 (rollback terukur) — dan ia sekarang
MUSTAHIL.** Rollback hanya bisa diukur terhadap deployment yang hidup. Baris itu
bukan tertunda; ia hilang bersama instance-nya, dan peringatannya tertulis tiga
kali (13, 17, 20 Okt) dengan kalimat yang sama. `blocked`, bukan `review`, karena
yang menahannya berpindah dari "akses" ke **keputusan biaya** — sejenis dengan
`P-02`/`K-03`/`SA-04` yang menunggu vendor.

| Proses | Tempat | Catatan |
|---|---|---|
| web | **Vercel** (`strive-staging-web`), tanpa koneksi Git | `infra/Dockerfile.web` TIDAK dipakai staging — hanya percobaan Docker lokal |
| api | Railway `strive-staging`, region Singapura | `infra/Dockerfile.api`, `MODE=api` |
| worker | Railway, image **yang sama**, tanpa domain | Tanpa healthcheck HTTP — ia memang tidak mendengarkan HTTP |
| ai | Railway | Baru punya `/health` (#132) |
| PostgreSQL 16 · Redis 7 | Railway terkelola | Redis `maxmemory-policy noeviction`, tidak diekspos publik |
| objek | Cloudflare R2 | Tiga bucket privat |

**Web di Vercel bukan pilihan arsitektur, melainkan batas trial Railway** —
lima service per project sudah habis oleh postgres, redis, api, worker, ai.
Akibatnya nyata dan bukan detail: web dan API jadi **dua situs berbeda**, dan
dari situlah seluruh urusan cookie di bawah berasal.

Alurnya: push ke `main` → CI → workflow `Deploy staging` (`workflow_run`, hanya
kalau CI sukses) → migrasi → cek skema hanya-baca → api, worker, ai berurutan →
Vercel → smoke. Berkasnya `.github/workflows/deploy-staging.yml`,
`infra/railway/*.json`, `scripts/schema-check-readonly.mjs`, rollback di
`docs/runbooks/rollback-staging.md`.

**Empat hal yang jangan dilakukan:**

1. **Jangan menyambungkan integrasi Git Vercel atau Railway GitHub App.**
   Keduanya men-deploy langsung dari push, melewati CI **dan** melewati urutan
   migrasi→deploy. Seluruh gerbang repo ini jadi hiasan dalam satu klik.
2. **Jangan menulis SQL ke database staging.** Data demo lewat API sungguhan —
   alasan yang sama dengan aturan keras 1–3. Pemeriksaan skema di staging
   sengaja HANYA BACA, dan perilaku trigger tetap diuji di CI `migrasi kering`
   (yang boleh meng-INSERT karena databasenya sekali pakai).
3. **Jangan mengubah `sslmode` di `STAGING_DATABASE_URL`**, dan jangan
   menambahkannya ke `DATABASE_URL` privat. Lihat baris `sslmode` di tabel
   jebakan.
4. **Jangan mengembalikan baris DoD "ter-deploy ke staging"** hanya karena
   staging hidup kembali. Itu menunggu pengumuman Dev A, dan pengumuman itu
   menuntut **V13** terbukti lebih dulu — dua belas V lain sudah terbukti di
   instance yang mati, dan bukti itu TIDAK otomatis berlaku untuk instance
   baru. Staging baru di penyedia lain berarti V1–V12 perlu dijalankan ulang,
   karena yang dibuktikan kebanyakan baris itu adalah perilaku
   infrastrukturnya, bukan perilaku kodenya.

**Yang mati di staging, dan sebabnya** — supaya tidak dikira bug baru:
tidak ada email (`RESEND_API_KEY` kosong, jadi reset password mustahil dan
`email_verified` tidak pernah `true`); tidak ada kunci LLM; scan dan top-up
mati karena kredensial vendor kosong, **bukan** karena feature flag; dan
`/mentor` serta `/admin` memulangkan siapa pun ke `/login` karena **dua
domain** (#176 — seam Bearer↔cookie sendiri sudah selesai lewat #154 opsi b).

**Baris "papan peringatan tidak bergerak karena tidak ada penjadwal" DICABUT
5 Okt** — bukan karena gejalanya hilang, melainkan karena sebabnya ditutup
(#203). Sampai hari itu `bootstrapWorker()` hanya membangun konteks aplikasi
lalu mencatat "Worker pool hidup": **tujuh** job berkala berdiri lengkap,
teruji, dan ditandai `done` di papan tanpa satu pun pernah dipanggil di
produksi. `PenjadwalService` sekarang menyalakan ketujuhnya.

**Railway trial: kredit US$5, tanpa metode bayar — dan tenggatnya SUDAH LEWAT.**
Perkiraan pemakaian ±US$6–7/bulan, jadi seluruh service Railway akan berhenti
sekitar 20–25 hari sejak 25 Sep tanpa peringatan tagihan. Ini ditulis sebagai
tenggat kalender, bukan risiko — dan ia terjadi seperti itu.

> **Riwayat pengukurannya, karena ia pelajaran tentang membaca "masih hidup":**
>
> | Tanggal | Hari ke- | Hasil |
> |---|---:|---|
> | 13 Okt | 18 | HIDUP · `database: ok, redis: ok` |
> | 17 Okt | 22 | HIDUP · sama |
> | 20 Okt | 25 | HIDUP · sama — **deploy sukses terakhir, `a56cb96`** |
> | 28 Okt | 33 | **MATI** · `404 Application not found` |
>
> Tiga pengukuran "masih hidup" berturut-turut, dan tidak satu pun dari
> ketiganya memberi informasi tentang kapan ia akan mati — yang mereka ukur
> keadaan hari itu, bukan sisa kreditnya. Itu sebabnya catatan 13 Okt menolak
> membaca "hidup di hari ke-18" sebagai "perkiraan 20–25 hari sudah terlewati",
> dan penolakan itu ternyata benar.
>
> **Dan V13 hilang persis seperti yang diperingatkan tiga kali:** rollback
> terukur hanya mungkin terhadap deployment yang hidup. Peringatan yang benar
> tapi tidak ditindaklanjuti tetap berakhir dengan hal yang diperingatkannya.

---

## Git

```
Branch:  <id-lowercase>-<slug>        c-01-coin-ledger-service
Commit:  <ID>: <perubahan>            C-01: tambah trigger immutable pada coin_ledger
PR:      <ID> — <judul item>          C-01 — CoinLedgerService: write, hold, settle, release
```

Deskripsi PR memuat acceptance criteria sebagai checklist, dan — kalau menyentuh uang atau skema — satu paragraf tentang apa yang bisa rusak.

---

## Kapan harus berhenti dan bertanya

Jangan menebak. Lima situasi ini wajib dikonfirmasi ke manusia:

1. **Perubahan menyentuh `coin_ledger`, `streaks`, atau transaksi `POST /attempts`** dengan cara yang tidak dijelaskan PRD
2. **Perlu menambah tabel atau kolom** yang tidak ada di `docs/PRD.md` §9
3. **Perlu memanggil vendor baru** yang tidak ada di `docs/PRD.md` §12
4. **Acceptance criteria di backlog terasa bertentangan** dengan PRD
5. **Muncul dorongan membangun sesuatu yang sudah diputuskan untuk dibeli** (auth, checkout, panel admin)

Kalau sebuah kebutuhan tidak tercakup PRD, **tulis pertanyaannya**, jangan diam-diam memutuskan sendiri.

---

## Yang sering salah di proyek ini

Daftar ini dikumpulkan dari analisis rancangan. Semuanya sudah pernah hampir terjadi.

| Jebakan | Akibat | Pencegahan |
|---|---|---|
| `completed_at::date` untuk streak | Streak pengguna WIB putus pukul 07.00 pagi | Selalu `AT TIME ZONE users.timezone` |
| Unique index harian di tabel terpartisi tanpa kolom partisi | Migrasi ditolak PostgreSQL | Kunci partisi = `attempt_date` (tanggal lokal) |
| `UPDATE users.coin_balance` langsung | Saldo menyimpang tanpa jejak | Selalu lewat `CoinLedgerService` |
| ZINCRBY di dalam transaksi | Poin dari transaksi yang di-rollback | Pakai outbox |
| `queue.add()` sebelum commit | Worker membaca baris yang belum ada | Enqueue setelah commit |
| PK `(squad_id, user_id)` di `squad_members` | Pengguna tidak bisa bergabung ulang | PK surrogate + partial unique index |
| Menambah koin dari redirect client | Koin gratis untuk siapa pun yang tahu URL-nya | Hanya dari webhook bertanda tangan |
| Skor ATS dari LLM | Skor berubah-ubah untuk dokumen yang sama | Penilaian deterministik, tanpa LLM |
| Superadmin lolos semua rute | Panel admin jadi lubang keamanan | Guard memeriksa peran yang tepat, bukan "minimal" |
| Reviewer bisa melihat penulis | Kolusi antar-teman | Identitas dibuang di serializer |

### Yang benar-benar terjadi, W1 2026

Yang di bawah ini bukan analisis rancangan — semuanya **sudah terjadi di repo ini** dan
memakan waktu nyata. Jangan diulang.

> Daftarnya bertambah, jadi **jangan menulis jumlahnya di sini** — angka yang ditulis tangan
> akan meleset diam-diam, dan daftar jebakan yang isinya sendiri sudah salah adalah lelucon
> yang buruk.

| Jebakan | Akibat | Pencegahan |
|---|---|---|
| Sintaks shell POSIX di script `package.json` (`MODE=api ...`, `${PORT:-3000}`) | **Repo tidak bisa dipakai di Windows sama sekali** — ketiga layanan gagal. pnpm di Windows menjalankan script lewat `cmd.exe` | Pembungkus Node di `scripts/*.mjs`. Jangan pernah menaruh sintaks shell di `package.json` |
| Tidak ada `.gitattributes` | Script ter-checkout CRLF di Windows, gagal dengan pesan menyesatkan `\r: command not found` | `* text=auto eol=lf` |
| Vitest memakai transform esbuild | esbuild **tidak mengemisi `design:paramtypes`**, jadi modul yang kabel DI-nya salah tetap lulus test dan baru meledak saat dijalankan | `apps/api` memakai `unplugin-swc`. Jangan dikembalikan ke esbuild |
| `incremental: true` di `apps/api/tsconfig.json` | `tsc --noEmit` (typecheck) menulis `.tsbuildinfo`, lalu `nest build` melapor **sukses tanpa menghasilkan `dist/` apa pun** | Sengaja tidak dipakai. Build API < 2 detik |
| Menguji trigger `FOR EACH ROW` pada tabel **kosong** | `UPDATE` menyentuh nol baris, trigger tidak menyala, perintah keluar 0 — **test lulus karena salah** | Sisipkan baris sungguhan dulu, verifikasi jumlahnya, baru coba UPDATE/DELETE |
| `pull_request: branches: [main]` di CI | PR bertumpuk **tidak mendapat status check sama sekali** — bukan merah, tapi kosong, dan tetap terlihat bisa di-merge | `pull_request:` tanpa filter |
| Port compose ditulis `'55432:5432'` | Bind ke `0.0.0.0` — siapa pun satu Wi-Fi bisa menyambung ke DB dev, dan passwordnya ada di repo publik | Selalu `'127.0.0.1:55432:5432'` |
| `date - $1` di SQL dengan parameter bind | PostgreSQL punya `date - int → date` DAN `date - date → int`; parameter tanpa tipe membuatnya memilih **yang kedua**, lalu menolak hasilnya dengan `column is of type date but expression is of type integer` | Selalu cast eksplisit: `- ${sql.lit(n)}::int` |
| `advanced.database.generateId: false` di Better-Auth | Terasa seperti "biar database yang bikin lewat DEFAULT gen_random_uuid()". Resolvernya mengembalikan `false`, tapi pemanggilnya menulis `generateId(...) \|\| generateId()` — jadi ia **jatuh kembali ke id base62 32 karakter** tanpa error, dan itu tidak muat di kolom `uuid` | Hanya `'uuid'` yang benar-benar memanggil `crypto.randomUUID()` |
| Mengandaikan Better-Auth memakai Argon2id | Bawaannya **scrypt**. AU-3 mewajibkan Argon2id, dan yang membuktikannya bentuk hash tersimpan, bukan konfigurasinya | `emailAndPassword.password.hash/verify` ditimpa `@node-rs/argon2`. Diuji dengan mencocokkan `^\$argon2id\$` di kolomnya |
| Mengandalkan hook `after` Better-Auth untuk AU-6 | Hook berjalan SETELAH transaksinya commit, jadi tidak bisa memenuhi "dalam transaksi yang sama". Registrasi berhasil, `streaks` nol baris | Trigger `users_registration_rows` (migrasi 005). Berlaku untuk siapa pun yang meng-INSERT, bukan cuma satu jalur kode |
| Kolom `inet` untuk alamat dari header request | `X-Forwarded-For` boleh berisi rantai: `'1.2.3.4, 5.6.7.8'::inet` ditolak. Pengguna di belakang proxy berantai **gagal login**, dan pesannya menunjuk ke tipe kolom | `sessions.ip` dilebarkan ke `text` (004). `audit_log.ip` tetap `inet`, jadi alamat dari request masuk ke `after` jsonb |
| Berkas test integrasi yang mengandaikan database kosong | `formSquads` memang membaca SELURUH pengguna aktif tanpa squad — itu perilakunya sebagai job mingguan. Sisa pengguna dari tiga berkas test lain ikut terbentuk jadi squad, dan hitungannya meleset tepat +9 | Berkas yang menguji operasi berlingkup-global **wajib** `TRUNCATE` di `beforeEach`. Aman karena `fileParallelism: false` |
| Menembak N operasi sekaligus lalu menyebutnya "test konkurensi" | Tiap koneksi baru berdiri pada waktu berbeda, jadi transaksinya praktis **berurutan** — test AC-2 squad lulus bahkan setelah `SELECT … FOR UPDATE` dicabut dari service | Paksa tumpang tindihnya: transaksi lain menahan kunci barisnya, para penantang menumpuk, baru dilepas bersamaan. Lalu **cabut penjaganya dan pastikan test merah** |
| Test `SKIP LOCKED` yang memeriksa hasil SETELAH semua worker selesai | Lulus untuk `FOR UPDATE` **tanpa** `SKIP LOCKED`. Worker kedua memang tetap maju — ia menunggu kunci worker pertama dilepas, lalu PostgreSQL memeriksa ulang baris yang sudah diproses, melewatinya, dan melanjutkan ke baris berikutnya. Nol pemrosesan ganda, jadi test "tidak memproses event yang sama" hijau — padahal dua instance itu **berurutan, bukan paralel**, dan acceptance criteria `Q-03` meminta yang kedua | Ukur kemajuan worker kedua **selagi yang pertama masih memegang kuncinya** (handler ditahan gerbang), bukan sesudahnya. Lalu cabut `SKIP LOCKED` saja — bukan seluruh kuncinya — dan pastikan test merah |
| Nilai contoh yang bisa dipakai di `.env.example` | `AUTH_SECRET` contoh lolos ambang 32 byte, jadi pengecekan panjang naif meloloskannya | Kunci dan token **dikosongkan**, bukan diisi contoh |
| `apps/api` mengimpor NILAI (bukan `import type`) dari `packages/contracts` | `packages/contracts` mengirim `.ts` mentah sebagai `main`/`exports` — `nest build` **sukses**, tapi `node dist/main.js` (produksi sungguhan, perintah yang sama di `infra/Dockerfile.api`) **crash saat boot** dengan `ERR_UNSUPPORTED_DIR_IMPORT`, karena Node tidak bisa mem-parsing `.ts` mentah. Pola "build hijau tapi rusak" yang sama seperti `tsc --incremental` di atas. Baru ketahuan begitu ada modul yang mengimpor skema zod sebagai nilai (mis. untuk `.safeParse()`) — sebelumnya seluruh impor dari paket itu ke `apps/api` kebetulan `import type`, jadi terhapus total saat kompilasi dan lubangnya tidak pernah tersentuh | Sampai `packages/contracts` benar-benar dikompilasi ke JS (bukan `tsc --noEmit`) atau `apps/api` pindah ke builder webpack Nest yang tidak meng-eksternalisasi dependency workspace — keduanya perubahan config bersama, belum diputuskan tim — `apps/api` HANYA boleh `import type` dari `@strive/contracts`, tidak pernah nilai (skema, konstanta, fungsi) |
| `@Global()` dikira "terdaftar otomatis" | Ia berarti **"sekali diimpor, terlihat di mana-mana"** — bukan terdaftar sendiri. `AppModule` mengimpor `KyselyModule`, jadi `MODE=api` sehat; `WorkerModule` tidak, dan **`MODE=worker` gagal boot TOTAL** dengan `Nest can't resolve dependencies of the WalletService (?)`. Pipeline penuh tetap hijau berminggu-minggu: `app.module.spec.ts` menguji AppModule, dan tidak ada apa pun yang pernah membangun `WorkerModule` — separuh deployment (PRD §8.1 "satu image, dua peran") tidak pernah diperiksa. Pola "build hijau tapi rusak saat dijalankan" yang KETIGA di repo ini | Setiap modul akar yang bisa di-boot sendiri WAJIB punya test yang membangunnya dan MENGAMBIL satu provider — `app.module.spec.ts`, `worker.module.spec.ts`, dan `all.module.spec.ts` (`MODE=all`, sejak 15 Des). Mengambil provider, bukan cuma `compile()`: kompilasi bisa lolos sementara resolusi baru gagal saat provider dipakai (isu #86) |
| Pola `if (!reachable) return` tanpa satu test yang meng-assert `reachable` | Berkasnya melaporkan **semua hijau terhadap database mati** — nol cakupan, nol tanda. `grading.integration.spec.ts` melakukannya persis: empat test "lulus" dalam **lima milidetik** terhadap `postgres://…:1/tidak_ada`, dan yang diujinya aturan keras 9 (penilaian selalu di server). Kejadian KEDUA dari kelas yang sama — yang pertama `pricing-config.service.spec.ts` (isu #128), yang tidak pernah dijalankan CI di job mana pun. Dua kali berarti bukan kelalaian satu orang, melainkan pola yang butuh penjaga | Setiap `*.integration.spec.ts` wajib punya satu test yang meng-assert `reachable`. Ditegakkan `test/penjaga-spec-integrasi.spec.ts`, yang SENGAJA bernama `*.spec.ts` (bukan `*.integration.spec.ts`) supaya ia jalan di job CI yang TIDAK punya database — kalau ia ikut suite integrasi, ia jadi contoh dari masalah yang dijaganya |
| Exception filter global yang `throw` ulang untuk konteks non-HTTP | `AllExceptionsFilter` (`R-04`) melempar ulang di `host.getType() !== 'http'`. Untuk handler WebSocket, lemparan itu **tidak pernah menjadi balasan**: `emitWithAck` klien menggantung SELAMANYA. Terjadi di `subscribe` saat `canRead` melempar (mis. Postgres tersendat) — layar squad diam tanpa galat, tanpa retry, dan **tanpa memicu fallback polling `RT-5`**, karena klien tidak pernah tahu ada yang gagal. Diam yang tidak bisa dibedakan dari "sedang lambat" lebih buruk daripada galat: yang pertama tidak punya jalan keluar | Handler WS membungkus dirinya sendiri dan membalas ber-`code`; jangan mengandalkan filter global yang memang tidak dirancang untuk konteks itu. Diuji dengan meng-override provider-nya supaya melempar, lalu `Promise.race` melawan timeout — assert-nya "dapat balasan", bukan "balasannya benar" |
| Penyaring rahasia yang punya batas kedalaman lalu **melewatkan** | `saring()` mengembalikan nilai apa adanya begitu melewati kedalaman 6 — jadi fungsi yang seluruh gunanya menjamin "tidak pernah bocor" punya lubang berbentuk kedalaman. Yang membuatnya bertahan: test yang menyentuh kasus itu membungkus dua puluh lapis di sekeliling `{ token }` dan hanya meng-assert **tidak melempar**. Test yang berhenti tepat sebelum pertanyaan yang penting | Batas kedalaman MEMOTONG (`'[terlalu dalam]'`), tidak melewatkan. Dan setiap test penyaring rahasia wajib meng-assert **nilainya tidak ada di keluaran**, bukan sekadar bahwa fungsinya selesai |
| Membandingkan kolom `uuid` dengan id dari pihak luar | `orders.id` bertipe uuid, dan `order_id` Midtrans bebas bentuknya bagi merchant. Satu notifikasi bertanda tangan SAH dari integrasi lain yang memakai `MIDTRANS_SERVER_KEY` yang sama (aplikasi lain di akun yang sama, atau kunci sandbox tertukar) membuat Postgres melempar `invalid input syntax for type uuid` — di dalam transaksi, SETELAH gerbang tanda tangan lolos. Hasilnya 500, dan Midtrans mengulang notifikasi yang dijawab bukan-200 sampai menyerah | Periksa bentuknya di Node sebelum menyentuh query. Yang diserahkan ke Postgres bukan jawaban "tidak ada", melainkan exception yang membatalkan seluruh transaksi |
| Memeriksa izin SEKALI pada koneksi yang hidup lama | REST memeriksa ulang di setiap request; WebSocket tidak. `RT-01` memeriksa `canRead` saat `subscribe` lalu tidak pernah lagi — pengguna yang KELUAR dari squad, ditangguhkan, atau sesinya dicabut tetap memegang soketnya dan tetap menerima event squad itu selama soketnya hidup. Komentar gateway-nya sendiri menjanjikan "aturan yang SAMA dengan papan REST", dan itu hanya benar pada detik pertama. Test `anggota yang sudah KELUAR tidak bisa subscribe lagi` juga hijau — ia menguji langganan BARU, bukan yang sudah berjalan | Izin pada koneksi panjang wajib punya pemeriksaan ULANG berkala (`verifikasiUlang()`, tiap 5 menit): sesi dicek lagi, tiap ruang dicek lagi, yang gagal dikeluarkan dari ruangnya dan yang sesinya mati diputus. Dipisah dari timer-nya supaya bisa diuji tanpa menunggu — pola yang sama dengan `runOnce()` di worker |
| Pembatas yang `return` lebih awal untuk konteks non-HTTP | `RateLimitInterceptor` keluar di `context.getType() !== 'http'`. Itu benar untuk dirinya, dan meninggalkan pintu di sebelahnya tanpa penjaga: satu soket WS yang sah bisa memanggil `subscribe` ribuan kali per detik, dan tiap panggilan menembak query `canRead` ke Postgres. Pembatas yang melindungi REST tidak otomatis melindungi WS, dan ketiadaannya tidak terlihat dari mana pun | Tiap pintu masuk punya jatahnya sendiri. Untuk WS cukup di memori soket (`socket.data`) — yang dibatasi SATU soket, dan soket itu hidup di satu instance, jadi Redis hanya menambah perjalanan jaringan tanpa menutup apa pun |
| Merata-rata deret waktu dengan membagi "jumlah baris yang ADA" | Hari tanpa baris berarti nilainya NOL, dan nol itu harus ikut menurunkan rata-rata. `SA-03` membagi total dengan `sebelumnya.length`, jadi hari sepi tidak pernah masuk hitungan dan garis dasarnya melambung — persis membalik guna alarmnya, dan paling parah saat produknya masih sepi: lima hari nol + satu hari $6 menghasilkan dasar $6 (bukan $1), jadi hari ini $12 terbaca **2×** dan tidak berbunyi, padahal sebenarnya 12×. Bonusnya, `slice(0, -1)` untuk membuang "hari ini" salah kalau hari ini belum punya baris sama sekali | Bagi dengan panjang JENDELA (`HARI_DASAR`), bukan dengan jumlah baris yang kembali dari query. Dan saring hari ini lewat TANGGALNYA — tanggal itu pun diambil dari Postgres, sumber yang sama dengan tanggal di barisnya, supaya keduanya tidak meleset di tengah malam |
| Memakai `X-Forwarded-For` sebagai identitas rate limit | Header itu **dikirim klien**. Tanpa reverse proxy yang menimpanya — dan repo ini belum punya proxy sama sekali — penyerang cukup mengirim nilai acak tiap request untuk mendapat ember baru setiap kali, dan batas 10/menit di `/auth/*` yang menjaga brute force login lewat begitu saja. Versi pertama `R-03` melakukannya persis, **dan** mengambil entri paling KIRI — yang tetap milik klien bahkan setelah proxy berdiri, karena proxy hanya MENAMBAHKAN alamat yang dilihatnya di ujung kanan. Jadi pembatas yang sudah dibuktikan merah lewat sabotase tetap ornamental untuk lalu lintas tak terautentikasi. Test-nya sendiri memakai `X-Forwarded-For` untuk memisahkan ember per test — spoofability-nya terlihat di depan mata dan terbaca sebagai fitur | Header diabaikan TOTAL kecuali `TRUST_PROXY_HOPS > 0`, dan saat dipercaya dihitung dari **KANAN** sebanyak hop. Bawaannya `0`. Penjaganya dua test: satu membuktikan dua XFF berbeda dari satu soket berbagi SATU ember saat hop=0, satu lagi membuktikan entri kiri diabaikan saat hop=1 |
| Provider worker yang berdiri sempurna tapi **tidak pernah disuruh mulai** | `worker.module.spec.ts` membuktikan modulnya bisa dirakit dan providernya bisa diambil — itu menangkap isu #86 (gagal boot total) dan **tidak** menangkap kelas berikutnya. `AiDispatchService` (`AI-06`) punya `start()` yang teruji dan tidak dipanggil siapa pun: `bootstrapWorker()` hanya membangun konteks aplikasi, jadi antrean `ai` berdiri tanpa satu pun konsumen dan setiap `ai_jobs` mengendap `queued` **selamanya, tanpa galat**. Test integrasinya lulus karena ia membuat `Worker` BullMQ-nya sendiri. Pola "hijau tapi rusak saat dijalankan" yang KEEMPAT di repo ini, dan yang pertama ditemukan satu hari setelah kodenya ditulis | Konsumen yang harus hidup menyalakan dirinya lewat `onApplicationBootstrap`, bukan lewat baris di `main.ts` yang bisa lupa ditulis. Penjaganya `worker-boot.integration.spec.ts`: ia mem-`init()` `WorkerModule` (bukan `compile()` saja — hook lifecycle hanya jalan di `init()`), mengantrekan job, dan **tidak membuat Worker sendiri**. Ia juga memastikan `close()` benar-benar menghentikannya, supaya tidak ada worker yang selamat dari shutdown dan menumpuk satu per restart |
| Memakai `Intl.supportedValuesOf('timeZone')` sebagai daftar izin zona waktu apa adanya | Daftar itu **TIDAK memuat `'UTC'`** — 418 nama kanonik, dan zona waktu paling umum di dunia bukan salah satunya. Validasi yang memakainya polos akan menolak `UTC` dengan pesan "zona waktu tidak dikenal", untuk nilai yang jelas-jelas dikenal PostgreSQL | Daftar izin = nama kanonik ICU **+ `'UTC'`**. Diverifikasi terhadap `pg_timezone_names` (599 nama) di PostgreSQL 16 repo ini: dari 419 nama itu, **nol** yang ditolak `AT TIME ZONE`. Lihat `apps/api/src/modules/auth/timezone.ts` |
| Mengandaikan token Better-Auth ada di query string | Tautan reset password berbentuk `/api/v1/auth/reset-password/<token>?callbackURL=…` — tokennya **segmen path**, `callbackURL` yang jadi query. Tautan di email juga menunjuk **API**, bukan web: ia mengalihkan ke `${APP_URL}/reset/finish?token=…`. Kode yang mencari `?token=` di tautan email mendapat `null`, dan gejalanya baru terlihat oleh pengguna sungguhan yang lupa password | Baca tokennya dari segmen path terakhir, atau ikuti alihannya dulu. Diuji end-to-end di `apps/api/test/auth-email-timezone.integration.spec.ts` |
| Mengandaikan `additionalFields` Better-Auth opsional untuk field yang sudah ada kolomnya | Better-Auth **membuang field yang tidak terdaftar** di `user.additionalFields` — diam-diam, tanpa error. `users.timezone` punya kolom, punya DEFAULT, dan punya trigger yang menyalinnya ke `streaks` — tapi selama field-nya tak terdaftar, SEMUA pendaftar jatuh ke default apa pun yang mereka kirim. Bukan validasi yang menolak: nilainya tidak pernah sampai | Setiap field registrasi di luar `email`/`password`/`name`/`image` WAJIB terdaftar di `additionalFields` dengan `input: true` |
| Membaca kolom yang ditandai USANG karena ia masih bisa di-`SELECT` | `A-05` (`GET /me`) membaca `users.email_verified_at`, kolom yang di-backfill **sekali** di migrasi 004 lalu tidak pernah ditulis siapa pun — Better-Auth menulis `email_verified`. Migrasi 004 bahkan menuliskannya harfiah (*"Sampai saat itu, YANG DIBACA HANYA `email_verified`"*), dan komentar kolomnya juga. Tidak satu pun terbaca, karena yang dibuka saat menulis query adalah **`\d users`** — dan `COMMENT` tidak muncul di sana. Akibatnya pengguna yang memverifikasi emailnya tetap terbaca BELUM terverifikasi selamanya, dan AU-8 memblokir top-upnya | Kolom usang yang masih bisa di-`SELECT` **akan** di-`SELECT`. Expand/contract bukan opsional: sisi contract-nya wajib punya item sejak sisi expand-nya di-merge. Diselesaikan migrasi 007 (isu #47) |
| `git stash` dikira memindahkan SEMUA pekerjaan saat memecah PR | Ia **tidak menyertakan berkas yang belum di-track**. Terjadi saat memisahkan PR PRD-saja (`INTERNAL_ERROR`, #135) dari PR kodenya: lima berkas baru tetap tinggal di working tree, `git add -A` menyapunya, dan PR yang seharusnya "nol perubahan kode" berisi 408 baris TypeScript. Repo ini memecah PR justru supaya urutannya bisa diperiksa — PRD dulu, kode belakangan — dan gabungan itu menghapus seluruh gunanya. CI tetap hijau, jadi tidak ada yang menangkapnya | `git stash -u`, atau periksa `git show --stat HEAD` **sebelum** push. Untuk PR yang klaimnya "hanya dokumen", klaim itu sendiri yang wajib diverifikasi: `gh pr view <n> --json files` |
| `{ error: … }` dikira sudah berarti bentuk §10.1 | Exception bawaan Nest memakai `{ statusCode, message, error: 'Not Found' }` — `error`-nya **string**, bukan objek ber-`code`. Pemeriksaan `'error' in isi` meloloskannya apa adanya, jadi setiap 404/403 dari framework keluar dalam bentuk Nest sementara 500 keluar dalam bentuk §10.1: satu API, dua bentuk galat, dan klien yang mencabang pada `error.code` mendapat `undefined` pada separuhnya | Periksa BENTUKNYA, bukan keberadaan kuncinya: `error` harus objek dengan `code` bertipe string. Diuji untuk 404 router DAN rute yang tidak ada sama sekali — 500 saja tidak menangkapnya |
| Menyebut gerbang hijau berdasarkan run yang DIMULAI sebelum perubahan terakhir | Suite integrasi berjalan 70–90 detik di latar; perubahan yang dibuat sementara ia berjalan **tidak ada di dalamnya**. Terjadi di PR #130: satu fixture diubah saat suite sedang jalan, hasilnya tetap dibaca sebagai bukti, dan gerbang berikutnya (lint/typecheck/unit/build) tidak memuat integrasi — jadi tidak ada yang menangkapnya sampai CI. Versi lain dari jebakan yang sama: menjalankan `pnpm test` dan `pnpm test:integration` **bersamaan** di database dev yang sama; suite integrasi mem-`TRUNCATE users` dan spec lain kehilangan barisnya di tengah jalan, yang terlihat persis seperti kegagalan test sungguhan | Run yang jadi bukti harus DIMULAI setelah perubahan terakhir. Dan hanya satu suite yang menyentuh database dev boleh berjalan pada satu waktu |
| `process.env['X'] ?? bawaan` dikira menangkap nilai kosong | `??` hanya menangkap `undefined`/`null`. Untuk `APP_URL` itu bukan kekeliruan kecil: paket `cors` membaca origin **falsy sebagai `*`**, jadi `APP_URL=` yang di-set tapi kosong menghasilkan `Access-Control-Allow-Origin: *` di REST **dan** WebSocket sekaligus, tanpa satu galat pun. Dan template env produksi di PRD §17 memang mengirim `APP_URL=` kosong dengan contohnya di komentar, jadi siapa pun yang menyalinnya untuk deploy mendapatkannya. Ekspresi yang sama tersalin di TIGA berkas, jadi lubangnya ikut tersalin | Env yang menentukan keamanan dibaca lewat SATU fungsi yang memperlakukan kosong sebagai tidak disetel, dan **gagal tertutup** (jatuh ke origin dev — di produksi itu berarti frontend ditolak CORS: keras dan terlihat). Lihat `apps/api/src/common/app-origin.ts` |
| Mengira rate limit "sudah ada dari Better-Auth" | Ada, dan bukan yang dijanjikan PRD: **mati** kecuali `NODE_ENV=production`, **600 req/menit** (100 per 10 detik — lima kali lebih longgar dari 120/menit yang dijanjikan §16.1), storage **`memory`** sehingga counter tidak dibagi antar-instance dan hilang tiap deploy, dan hanya menutup rute Better-Auth — seluruh endpoint bisnis terbuka penuh. Kunci `rl:` yang didaftarkan PRD §9.4 tidak pernah ditulis siapa pun. Temuan `R-03` | Pembatas milik sendiri di Redis (`RateLimitInterceptor`). **Interceptor, bukan guard**: guard global berjalan sebelum `SessionGuard` jadi belum tahu penggunanya, dan middleware yang me-resolve sesi sendiri menambah satu query Postgres per request — penguat serangan, bukan pembatas. Saat Redis mati ia MEMBIARKAN LEWAT (aturan keras 7) |
| Menahan kunci baris lalu memastikan transaksi lain menunggu, dan menyebutnya bukti `SELECT … FOR UPDATE` | Transaksi yang nantinya meng-`UPDATE` baris itu **mengambil kunci yang sama**, hanya lebih lambat. Jadi test "ia menunggu" tetap HIJAU setelah `.forUpdate()` dicabut — yang diuji ternyata hanya "ada sesuatu di transaksi ini yang mengunci barisnya", dan itu selalu benar. Terjadi di `P-03`: komentarnya menuliskan klaim yang salah dengan percaya diri, dan yang membantahnya cuma sabotase, bukan pembacaan ulang | Kalau yang dijaga `FOR UPDATE`, penjaganya adalah test **dua penulis bersamaan**: tanpa kunci pembacaan, keduanya membaca keadaan lama lalu satu menabrak unique index — bedanya di BENTUK KEGAGALAN (satu request 500 lalu dikirim ulang), bukan di angkanya. Ukur dulu penjaga mana yang memerahkan test mana; jangan menulis pembagian tugasnya dari dugaan |
| `@socket.io/redis-emitter` dipakai apa adanya di atas klien `createRedis()` | Pustakanya memanggil `redisClient.publish(channel, msg)` dan **MEMBUANG Promise-nya**. Klien repo ini memakai `enableOfflineQueue: false`, jadi `publish` saat koneksi belum siap atau sudah putus **menolak**, bukan mengantre — dan Promise tertolak tanpa `.catch()` menjadi `unhandledRejection`, yang diakhiri Node 22 dengan mematikan proses. Artinya Redis realtime yang bermasalah **mematikan seluruh worker**, termasuk `syncMember` dan pembukuan outbox yang tidak ada hubungannya dengan WebSocket. Komentar di berkasnya sendiri sudah menjanjikan kebalikannya (*"kegagalan realtime tidak ikut menjatuhkan penulisan papan peringkat"*) — janji yang tidak ditegakkan apa pun | Yang diberikan ke `Emitter` adalah pembungkus `{ publish }`, bukan klien ioredis-nya (tipe parameternya `any`, jadi tidak ada cast). **Menangkap saja tidak cukup dan sempat membuatnya lebih buruk:** penyebab penolakan yang paling sering bukan Redis mati melainkan Redis BELUM SIAP, dan `.catch()` sendirian mengubah crash menjadi event yang hilang tanpa suara — test RT-4 merah karenanya. Penerbitan dirantai pada kesiapan pertama dengan batas waktu, lalu menolak cepat seperti biasa. Lihat `apps/api/src/realtime/realtime.emitter.ts`. **Berlaku untuk SETIAP pemakai `createRedis()`**: perintah pertama setelah membuat klien wajib menunggu `redisSiap()` — jebakan ini sudah menggigit tiga kali (adapter WS, emitter, test keamanan `R-03`) |
| Berkas di `apps/api/test/` dikira ikut `pnpm typecheck` | Tidak. `apps/api/tsconfig.json` memakai `include: ["src/**/*.ts"]`, dan Vitest mentranspilasi lewat swc **tanpa** memeriksa tipe. Jadi test adalah satu-satunya tempat di repo ini yang TypeScript-nya tidak pernah diperiksa siapa pun. Saat `OutboxWorkerService` mendapat parameter ketiga (`RealtimeEmitter`), empat pemanggilan di `outbox.integration.spec.ts` tetap mengirim dua argumen: `tsc` diam, dan gejalanya bukan galat tipe melainkan `this.realtime` bernilai `undefined` — `TypeError` di dalam `try/catch` handler, yang membuat event dihitung **gagal** alih-alih meledak. Kegagalan test yang menunjuk ke tempat yang salah | **Sudah ditutup (isu #120).** `apps/api/tsconfig.test.json` mencakup `src` + `test` dan ikut dijalankan `pnpm typecheck`; konfigurasinya TERPISAH dan `noEmit`, karena `include` yang memuat `test/` akan mengubah `rootDir` dan repo ini sudah pernah kehilangan isi `dist/` karena perubahan sejenis. Saat dinyalakan ia langsung menemukan **14 galat nyata** di enam berkas — termasuk `r.rows` pada array Kysely (cabang yang tidak pernah tercapai), `refType: 'lesson'` yang bukan `RefType` sah, dan tiruan `CoinLedgerService` bertanda tangan `never` yang berhenti ikut berubah. Dugaan awal "paling cuma config" meleset |
| `betterAuth({…}) as SomeType` | Objek literalnya menghasilkan tipe generik yang jauh lebih sempit daripada `Auth<BetterAuthOptions>`, jadi cast-nya berhenti bisa dikompilasi begitu ada opsi baru. Godaannya menambah `as unknown as` — yang menutup gejalanya **sekaligus mematikan pengecekan tipe atas seluruh objek konfigurasi**, termasuk salah ketik nama opsi yang lalu diabaikan diam-diam | Anotasi variabelnya `BetterAuthOptions` lalu `return betterAuth(opsi)` tanpa cast sama sekali. Dibuktikan menangkap salah ketik dengan `TS2353` |
| Memindahkan `dist` di image tanpa memindahkan modulnya | pnpm isolated TIDAK mengangkat paket ke `node_modules` root — yang dipakai proses adalah symlink yang relatif terhadap kedalaman repo (`apps/api/node_modules/reflect-metadata -> ../../../node_modules/.pnpm/…`). `infra/Dockerfile.api` menaruh `dist` di `/app/dist` sementara modulnya di `/app/apps/api/node_modules`, jadi Node yang berjalan dari `/app/dist/main.js` hanya mencari `/app/node_modules` — di situ cuma ada toko `.pnpm`. Container staging **crash-loop `Cannot find module 'reflect-metadata'` sebelum `/health` pernah menjawab sekali pun**, dan `docker build` hijau sempurna. Pola "build hijau tapi rusak saat dijalankan" yang KELIMA | cwd runtime = `apps/api`, dengan `node_modules` dan `packages/` tetap di kedalaman yang sama seperti repo. Penjaganya job CI `image runtime` (#150): ia membangun image api/ai, memeriksa resolusi modul, lalu benar-benar mem-boot api + worker + ai. **Job itu belum jadi required status check** — lihat #151 |
| `sslmode=require` dikira "TLS, apa adanya" oleh `pg` | libpq memperlakukan `require` sebagai *terenkripsi tanpa verifikasi*; driver `pg` memperlakukannya sebagai **verifikasi penuh**. Sertifikat proxy publik Railway self-signed, jadi job migrasi gagal `SELF_SIGNED_CERT_IN_CHAIN` — dan godaannya mematikan TLS atau memakai `sslmode=no-verify`, yang dua-duanya menurunkan keamanan untuk memperbaiki ketidakcocokan semantik | `uselibpqcompat=true` bersama `sslmode=require`: semantiknya jadi sama dengan `psql`. Dan `DATABASE_URL` privat di service Railway justru **tidak boleh** punya `sslmode` sama sekali — jaringan privatnya sudah terenkripsi, dan menambahkannya memicu persoalan sertifikat yang sama saat runtime |
| `/health` yang tidak menyentuh apa pun dipakai sebagai healthcheck orkestrator | `HealthService.check()` hanya mengembalikan status, service, mode, dan timestamp — nol koneksi ke Postgres maupun Redis. Healthcheck platform yang hijau karenanya berarti **"proses Node masih hidup"**, bukan "aplikasi bisa melayani". Database mati total akan meninggalkan seluruh probe hijau, dan yang pertama tahu adalah pengguna. Worker malah tidak punya health sama sekali | Probe kesiapan wajib menyentuh dependensi yang benar-benar dibutuhkan, dan dipisahkan dari probe keaktifan. Sampai itu ada, **jangan membaca "healthcheck hijau" sebagai bukti apa pun di laporan** |
| Variabel env yang terdokumentasi rapi tapi tidak dibaca satu baris kode pun | Ditemukan sekaligus empat saat deploy F-05: `LOG_LEVEL` ada di PRD §19.2 dan `.env.example` (yang dibaca logger justru `LOG_FORMAT`, yang tidak terdokumentasi di mana pun); `S3_BUCKET_ASSETS` ada di `.env.example` tapi `StorageService` hanya membaca `S3_BUCKET_DOCUMENTS`; dan **keempat kill switch `FEATURE_*` PRD §19.3 nol yang dibaca** — `grep -rn "FEATURE_" apps/api/src apps/web` hanya menemukan satu komentar. Akibatnya bukan sepele: §19.3 menjanjikan fitur bisa dimatikan TANPA deploy, dan di staging scan serta top-up ternyata mati karena kredensialnya kosong — kebetulan, bukan karena tombolnya | Variabel yang ditulis di PRD atau `.env.example` adalah JANJI. Sebelum mengandalkan satu pun, `grep` dulu apakah ada yang membacanya; tombol mati yang terlihat menyala lebih berbahaya daripada tombol yang jelas-jelas tidak ada |
| Dua lapis auth yang masing-masing benar dan tidak pernah bertemu | `SessionGuard` (dipakai **18 controller**) hanya menerima `Authorization: Bearer`; `apps/web/middleware.ts` meneruskan **cookie** ke `GET /api/v1/me`. Tidak ada plugin bearer di Better-Auth dan tidak ada jembatan cookie→sesi di rute bisnis mana pun, jadi `/me` selalu 401 dan `putusAksesConsole(401, …)` memulangkan `mentor` maupun `superadmin` ke `/login` — selamanya, juga di lokal. Yang membuatnya bertahan: unit test A-04 menyuapkan `200` sebagai angka harfiah ke fungsi murninya, jadi ia menguji KEPUTUSANNYA dan tidak pernah menyentuh panggilan yang menghasilkan angka itu. `createApiClient()` **sudah terimplementasi sejak `L-04` (#137, 28 Sep)** — dan ia memakai `credentials: 'include'`, jadi sisi web sudah ditulis untuk dunia cookie sementara sisi API menuntut Bearer. Dibuktikan ke staging dengan cookie sesi bertanda tangan yang sah: `GET /lessons/:id/cards` dan `POST /attempts` dua-duanya **401**. Papan menulis A-04 "terbukti di browser sungguhan: mentor → 200" — klaim yang tidak bisa direproduksi terhadap kode hari ini **DISELESAIKAN 28 Sep, keputusan #154 opsi (b):** `SessionGuard` menerima cookie DAN Bearer lewat `tokenSesiDari()`. Harganya dibayar di tempat yang sama — cookie hanya dipercaya kalau `Origin` tidak asing, jadi request lintas-situs palsu jatuh ke `UNAUTHENTICATED` tanpa perlu kode error baru (daftar §10.2 tertutup). | Satu keputusan otorisasi = satu test yang melewati SELURUH jalurnya, bukan fungsi murni yang diberi angka. Dan saat dua lapis dipisah dua pemilik (guard milik Dev A, middleware milik Dev B), yang wajib punya test bersama adalah SEAM-nya — bukan masing-masing sisi |
| Antrean `concurrency` dikira bisa memuat lebih dari satu | `cancel-in-progress: false` menjaga run yang SEDANG BERJALAN, dan komentar di `deploy-staging.yml` menyimpulkan sisanya akan mengantre. GitHub hanya menyimpan **satu** run `pending` per grup: run pending yang baru **membatalkan** yang lama. Saat satu `railway up` menggantung 50 menit, tiga merge berikutnya masuk-keluar antrean dan **dua perbaikan tidak pernah ter-deploy** — riwayatnya cuma tertulis `cancelled`, yang terbaca seperti "seseorang membatalkannya", bukan seperti kegagalan. Tidak ada yang merah, dan pertanyaan "apakah perbaikan X sudah hidup?" tidak bisa dijawab dari riwayat Actions — `railway up` juga tidak membawa info commit | Jangan membaca `cancelled` sebagai tindakan manusia. Deploy yang menggantung memblokir seluruh pipeline sampai batas waktunya (90 menit), jadi batas itu perlu sepadan dengan deploy sehat (6–7 menit), bukan dengan kesabaran. Isu #165 |
| Sign-out yang menjawab 200 tanpa mencabut apa pun | Better-Auth mengenali sesi yang akan dicabut **hanya dari cookie**. Rute bisnis repo ini memakai `Authorization: Bearer`, jadi `POST /auth/sign-out` dengan Bearer menjawab **200 dan sesinya tetap hidup 30 hari**. Dibuktikan di staging: sign-out via Bearer → `GET /me` masih 200; sign-out via cookie bertanda tangan → `GET /me` 401. Bentuk terburuk dari kegagalan diam — pengguna menekan "keluar", layar berubah, dan ia tidak keluar. Satu jebakan kecil di dalamnya: cookie Better-Auth **bertanda tangan** (116 karakter), bukan token mentah (32); mengirim token mentah sebagai cookie juga menjawab 200 tanpa mencabut apa pun, dan itu BUKAN bug melainkan cookie tidak sah yang sengaja dijawab sama supaya tidak jadi alat pencacah | Logout adalah bagian dari keputusan "Bearer atau cookie" (#154), bukan detail yang menyusul. Kalau Bearer yang dipilih, pencabutan sesi harus dibangun sendiri — dan diuji dengan meng-assert permintaan BERIKUTNYA gagal, bukan bahwa sign-out menjawab 200 |
| Pesan galat yang menyuruh melakukan sesuatu yang TIDAK menolong | `pnpm dev:api` mati dengan *"DATABASE_URL belum diset. **Salin .env.example ke .env**, atau set variabelnya di shell"* — dan menyalin `.env` tidak mengubah apa pun, karena tidak satu pun pembungkus di `scripts/` pernah membacanya. Orang yang mengikuti petunjuk dari galatnya sendiri sampai di tempat yang sama lalu mencari sebabnya di tempat yang salah. CLAUDE.md memperburuknya dengan menyebut `.env` "opsional" karena "semua punya default", padahal `DATABASE_URL` tidak punya dan `AUTH_SECRET` sengaja dikosongkan. Ditemukan Dev B saat onboarding, bukan oleh siapa pun yang sudah punya `.env` di shell-nya | Petunjuk di pesan galat adalah JANJI: buat ia benar, atau ubah pesannya. Di sini yang dipilih membuatnya benar — `scripts/env-berkas.mjs` memuat `.env`, shell menang atas berkas. Penjaganya `apps/api/test/env-berkas.spec.ts`: setiap `scripts/dev-*.mjs` dan setiap skrip yang menyebut `.env` atau membaca `DATABASE_URL` wajib memanggil `muatEnv()`. **Parser `.env` bukan hal sepele**: versi pertama hanya melewati `#` di AWAL baris, sementara `.env.example` memakai komentar di UJUNG hampir setiap baris — Better-Auth mati `ERR_INVALID_URL` dengan URL berisi teks komentar. Yang menemukannya bukan test, melainkan menjalankan alur yang tertulis di dokumen |
| Test yang menulis SATU dari dua baris yang menyimpan satu fakta | `users.timezone` dan `streaks.timezone` adalah satu fakta di dua tempat. Test `quest memakai tanggal LOKAL pengguna` hanya meng-`UPDATE` **`users`** — jadi ia lulus **hanya** terhadap implementasi yang membaca sumber yang salah, dan ia merah (`expected '2026-10-02' to be '2026-10-03'`) begitu sumbernya dibetulkan. Itu bukan test yang kebetulan lemah; itu test yang **menegakkan aturan yang salah**, selama dua minggu. Yang disembunyikannya nyata: `hub.service.ts` membaca `u.timezone` untuk mencari `quest_date` sementara penulisnya (`attempts.service.ts`) memakai `s.timezone` — pembaca dan penulis satu kolom, dua sumber. Tidak ada gejala selama keduanya sama; begitu menyimpang, Hub menampilkan quest **0/3** kepada orang yang sudah menyelesaikan tugasnya, tanpa satu galat pun | Kalau satu fakta hidup di dua baris, test yang menyetelnya WAJIB menyetel keduanya — lewat satu helper, bukan dua `UPDATE` yang bisa lupa salah satu. Dan untuk membuktikan **sumber mana** yang dibaca, perlu satu test yang sengaja MENYIMPANGKAN keduanya; itu keadaan yang tidak bisa dicapai lewat API, dan justru itu gunanya. Ditemukan saat me-review PR orang lain (#191 → #193), bukan oleh CI |
| Backtick di dalam komentar SQL, di dalam `` sql`…` `` | Template literal berakhir di backtick itu. swc melapor **`Syntax Error`** yang menunjuk ke baris **puluhan baris di bawahnya** (`` `.execute(this.db) ``), dan berkas spec yang mengimpornya gagal DIMUAT — yang terbaca sebagai "2 test files failed" dengan **nol test gagal**, bukan sebagai kesalahan tulis. Terjadi saat menulis komentar SQL yang merujuk nama tabel dengan gaya markdown (`` -- Berjangkar di `users` ``) | Di dalam `` sql`…` ``, nama tabel dan berkas ditulis **tanpa** backtick. Dan "test file gagal dimuat" bukan "test gagal": periksa apakah suite-nya benar-benar MENJALANKAN sesuatu sebelum membaca hasilnya sebagai bukti |
| Test multi-nilai yang satu-satunya penjaga, bersama saudara satu-nilai yang terlihat sama kuat | AC `S-03` ("sisa N jam benar di zona waktu pengguna, bukan UTC") punya empat test sisa-jam. Tiga memakai `Asia/Jakarta`; satu memakai Jayapura/UTC/Los Angeles pada satu instan yang sama. Sabotase ke `new Date().getHours()` (zona PROSES) memerahkan **4 dari 4** di `TZ=UTC` — tapi di `TZ=Asia/Jakarta`, mesin yang dipakai kedua dev, implementasi yang salah itu **LULUS 7 dari 8**. Jadi tiga test itu ornamental di mesin tim, dan satu test memikul seluruh AC | Sabotase dijalankan di `TZ` yang **menguntungkan** implementasi salah, bukan cuma `TZ=UTC`. Test yang lulus terhadap sabotase bukan bukti; ia hanya belum pernah ditanya. Dan sebelum "menyederhanakan" test multi-nilai jadi satu nilai, periksa dulu apakah ia satu-satunya yang merah |
| Komentar di satu sisi jahitan yang menjanjikan perilaku sisi LAIN | `services/ai/app/core/errors.py` menulis bahwa bentuk §10.1 dipakai "supaya sisi Node **mencabang pada `code`**". Sisi Node tidak pernah mem-parse badannya: ia membaca `res.status` lalu menjejalkan 300 karakter pertama ke dalam string pesan, dan `ai_jobs` cuma punya `error_message text`. Jadi satu-satunya cara mengetahui galat apa yang terjadi adalah mem-parsing teks — hal yang dilarang eksplisit beberapa baris di atas file ini. Janji itu akan tetap terbaca benar **selamanya**, karena yang membacanya hanya orang yang sedang berada di sisi yang menulisnya (isu #190) | Komentar hanya boleh menjanjikan perilaku berkas tempat ia tinggal. Perilaku sisi lain adalah hal yang di-**test**, bukan di-komentar — dan kalau jahitannya dimiliki dua orang, test-nya milik jahitan itu, bukan milik salah satu sisi |
| Satu query lintas-pengguna di CHOKEPOINT, dan isunya melaporkan tempat yang salah | Isu #143 melaporkan `attempts.service.ts` dan menyebut dampaknya *"info leak saldo, severity Low"*. Keduanya benar untuk tempat yang dilaporkan, dan keduanya menutupi sumbernya: `CoinLedgerService.findExisting()` — query yang SAMA tanpa filter `user_id`, di dalam service yang dilewati SELURUH perpindahan koin (aturan keras 3). Jadi radius ledakannya bukan `POST /attempts` melainkan store, scan, payment, dan pembelian kredit freeze. Dan akibatnya bukan bocor saja: `write()` memulangkan entri lama lalu BERHENTI, jadi nol baris ditulis dan saldonya tidak bergerak sementara responsnya melapor berhasil — diukur di test, `{ rewarded: true, balance: 7797, attempt_id: '' }` dengan 7797 milik orang lain. Untuk `earn_*` itu bekerja tanpa dibayar; untuk `spend_*` itu barang tanpa bayar. Dua lubang, masing-masing menahan sendiri: cabut salah satu dan test tetap merah | Kalau sebuah tabel lintas-pengguna dicari dengan kunci yang DIKIRIM KLIEN, `user_id` bukan kerapian. Dan saat sebuah isu menunjuk satu baris, cari dulu apakah baris itu satu-satunya pemakai pola tersebut — isu ditulis dari tempat ia ditemukan, bukan dari tempat ia berasal. Keduanya sekarang dijaga index per-pengguna (migrasi 010, #200), jadi ia aman dari jalur mana pun, bukan cuma dari jalur kode |
| Gerbang lokal dan job CI yang NAMANYA SAMA tapi isinya berbeda | CLAUDE.md menyuruh menjalankan `lint && typecheck && test && build` sebelum membuka PR. Job CI bernama `lint · typecheck · test · build` menjalankan **lima** langkah — yang kelima `audit:kebijakan`. Jadi gerbang lokal `EXIT=0` sementara job CI bernama identik MERAH, dan itu terjadi pada dua PR sekaligus (#199, #201): ketahuan setelah di-push, bukan sebelum. Penyebab merahnya pun bukan kode PR-nya — advisory `braces` terbit di antara CI terakhir yang hijau dan hari itu, **tanpa satu commit pun**. Kejadian KEDUA dari kelas itu setelah `brace-expansion` (#185), dari keluarga paket yang sama | Baris gerbang di CLAUDE.md sekarang memuat `node scripts/audit-deps.mjs`. Dan saat sebuah job CI merah sementara gerbang lokal hijau, pertanyaan pertamanya bukan "apa yang kurusak" melainkan **"apakah keduanya menjalankan hal yang sama"**. Untuk advisory tanpa versi perbaikan (`tambal_ke: <0.0.0`), override pnpm mustahil — yang benar pengecualian tertulis dengan `tinjau_ulang`, dan `pnpm why <paket> --prod` yang membuktikan ia tidak ikut ke image produksi |
| Rewrite Next `/api/:path*` dikira meneruskan request apa adanya | Ia **membuang garis miring di ujung** — `/api/v1/ws/?EIO=4` tiba di API sebagai `/api/v1/ws?EIO=4`, dan engine.io hanya mengenali path berakhiran `/`, jadi handshake WebSocket 404 tanpa satu galat pun di web. Dan selama `middleware.ts` ada, Next **menyangga body setiap request yang diteruskan dan memotongnya di 10 MB** — matcher yang tidak menyentuh `/api` tidak menolong — sehingga unggahan klinik 10–25 MB berakhir `socket hang up` dan 500 polos dari Next, bukan `413 FILE_TOO_LARGE` dari API. Keduanya ditemukan dengan server penggema di belakang build standalone (site demo Railway, 15 Des), bukan dari dokumentasi | Rute WebSocket ditulis tersendiri dan pertama, `skipTrailingSlashRedirect`, dan `experimental.middlewareClientMaxBodySize` di atas `MAX_UPLOAD_BYTES` — dijaga `apps/web/rute-satu-origin.spec.ts`, yang membandingkan batasnya dengan berkas API. Proxy Next juga **tidak menambah** entri `X-Forwarded-For`, jadi `TRUST_PROXY_HOPS` tetap menghitung edge saja |
| Tujuh job berkala yang berdiri sempurna dan tidak pernah DIJADWALKAN | Jebakan #4 (`AiDispatchService.start()` tidak dipanggil siapa pun) ditutup #138 — dan penjaga yang ditulis untuknya, `worker-boot.integration.spec.ts`, hanya menutup antrean `ai`. Enam worker sisanya **plus** `ScanService.releaseStale()` tetap nol pemicu selama tiga minggu: `bootstrapWorker()` hanya membangun konteks aplikasi lalu mencatat "Worker pool hidup". Akibatnya bukan "satu fitur belum jalan" — `outbox` yang tidak terkuras membuat **aturan keras 6 jadi hiasan** (poin squad tidak sampai ke ZSET, `score.updated` tidak terbit, notifikasi tidak terkirim), `reaper` yang tidak jalan membuat **jaring aturan keras 4 tidak ada**, dan `partition` yang tidak jalan punya TANGGAL (2027-03-01). Yang membuatnya bertahan: catatan modul `workers/index.ts` berbunyi `ReconcileBalanceService` "**sengaja** TIDAK dijadwalkan" karena staging ditunda — alasan yang benar saat ditulis, berhenti benar saat staging hidup, dan kalimatnya tidak ikut berubah. Selama tiga minggu ketiadaan penjadwal terbaca sebagai keputusan alih-alih utang | Setiap `runOnce()` butuh satu test yang membuktikan **BOOT** memanggilnya — bukan test yang memanggilnya sendiri. Test pertamaku melakukan yang kedua, dan itu persis kekeliruan yang membuat `AI-06` lulus sementara antreannya tidak punya konsumen. Dan komentar yang menjelaskan KENAPA sesuatu belum dikerjakan wajib menyebut **kondisi yang membatalkannya** ("sampai staging hidup"), kalau tidak ia jadi pembenaran permanen |

---

## Perkakas yang sudah berdiri

Jangan bangun ulang; baca dulu.

| Perkakas | Di mana | Aturan yang dijaganya |
|---|---|---|
| Runner migrasi | `scripts/db-migrate.mjs` | Forward-only, satu transaksi per file. **Checksum diperiksa** — mengubah migrasi yang sudah jalan ditolak |
| Codegen tipe | `scripts/db-types.mjs` | Tipe diturunkan dari skema sungguhan, lalu diformat prettier. **SQL sumber kebenaran, TypeScript turunannya.** Satu cacat diketahui: kolom `date` — lihat poin 4 di bawah |
| Test integrasi | `pnpm --filter @strive/api test:integration` | Berjalan terhadap **PostgreSQL sungguhan** lewat `vitest.integration.config.mts`, `fileParallelism: false`. Dipanggil job CI `migrasi kering`, BUKAN job `node` — job itu tidak punya database |
| Pembungkus dev | `scripts/dev-{web,api,ai}.mjs` | Lintas-OS, `spawn` tanpa `shell: true`, port divalidasi angka |
| Impor konten | `db/seeds/seed-content.mjs` | `F-11`. Idempoten — batasnya saat lesson sudah dikerjakan orang ada di `db/seeds/README.md`, baca sebelum mengimpor ulang |
| **Penjadwal job berkala** | `apps/api/src/workers/penjadwal.service.ts` | **#203.** BullMQ Job Scheduler, didaftarkan `onApplicationBootstrap` — SATU tempat untuk ketujuh irama, dan tiap entri `JADWAL` wajib punya `alasan` (test meng-assert panjangnya, karena angka tanpa alasan akan disetel ulang orang berikutnya dengan alasan yang juga tidak tertulis). `Record<IdJadwal, …>` membuat job baru tanpa handler **memerahkan `tsc`**. Jadwal basi dibuang tiap boot: `upsert` idempoten tidak menghapus entri yang namanya sudah berubah, dan entri itu tetap berjalan sebagai job hantu |
| Job partisi | `apps/api/src/workers/partition.service.ts` | `F-12`. Idempoten. Lihat poin 3 di bawah — job bulanan yang gagal saat dijalankan dua kali membuat orang ragu menjalankannya ulang setelah insiden |
| View admin + role read-only | `db/migrations/006_admin_views.sql` | `SA-01`. `admin_transactions` merangkai order→user→payment→ledger dalam satu baris; `admin_audit` membawa email pelaku. Role `strive_readonly` **tidak bisa menulis apa pun** dan **tidak bisa membaca tabel mentah** |

**Empat hal yang mudah salah dipahami soal skema:**

1. **`public` memuat tepat 32 tabel domain.** Ledger migrasi tinggal di skema
   `strive_meta`, dan `pnpm db:types` mengecualikannya. CI menolak kalau jumlahnya bukan 32.
   **33 → 32 sejak migrasi 007** membuang `refresh_tokens` (isu #47). Angka ini ditulis
   tangan di TIGA tempat — `.github/workflows/ci.yml`, `admin-views.integration.spec.ts`,
   dan baris ini. Mengubah satu tanpa dua lainnya akan menyimpang diam-diam.
2. **`apps/api/src/infra/kysely/database.d.ts` ikut di-commit** dan **tidak boleh diedit tangan**.
   Job CI `node` tidak punya PostgreSQL, jadi typecheck butuh berkas itu ada di repo.
   CI menjalankan ulang codegen lalu `git diff --exit-code` — ubah skema tanpa
   `pnpm db:types` = PR merah.
3. **Partisi `lesson_attempts` habis 2027-03-01.** Insert di luar rentang **gagal**, bukan
   jatuh ke partisi default. Job bulanan pembuatnya **sudah ada**: `PartitionService`
   (`apps/api/src/workers/partition.service.ts`, `F-12` lewat #62). Ia menjamin bulan
   berjalan + `MONTHS_AHEAD` bulan ke depan dan menyalakan alarm di bawah `WARN_DAYS`.
   Dua hal yang jangan diubah tanpa membaca kodenya: batas bulan dihitung **Postgres**
   (`date_trunc`), karena aritmetika bulan JavaScript salah di akhir bulan; dan batas
   partisi dibaca dari **ekspresi partisinya** (`pg_get_expr(relpartbound)`), bukan ditebak
   dari namanya — partisi yang namanya benar tapi batasnya salah tetap menolak insert.
   Diverifikasi bahwa FK baru di `peer_reviews` **tidak** menghalangi `CREATE TABLE … PARTITION OF`
   maupun `DETACH PARTITION`.
4. **Kolom `date` bertipe `string`, bukan `Date`** — dan itu memang disengaja.
   `database.ts` memasang `setTypeParser(1082)` supaya tanggal kalender tidak berubah
   jadi `Date` pada tengah malam zona waktu proses Node, dan `scripts/db-types.mjs`
   meneruskan `--date-parser string` supaya tipenya ikut tahu (keduanya dari `S-01`).
   Kalau salah satu dilepas, yang lain jadi berbohong: tipe bilang `Date`, runtime
   memberi `'YYYY-MM-DD'`, dan `attempt_date.getFullYear()` lolos `tsc` lalu meledak
   saat dijalankan. **Jangan cabut salah satunya sendirian.**

**Retool membaca lewat role, bukan lewat kepercayaan.** Dua hal yang mudah salah soal
migrasi 006:

- **View bukan tabel.** Assert CI "tepat 32 tabel" menghitung `BASE TABLE` saja, jadi
  menambah view tidak membuatnya merah. Menambah **tabel** tetap merah — itu memang
  pembedaan yang diinginkan.
- **View yang dibuat SETELAH migrasi 006 tidak otomatis terbaca Retool.** Ada
  `ALTER DEFAULT PRIVILEGES … REVOKE ALL ON TABLES FROM strive_readonly`, jadi setiap
  view baru butuh `GRANT SELECT` eksplisit. Itu disengaja: menambah view ke Retool
  adalah tindakan yang pantas terasa. Kalau Retool tiba-tiba "tidak melihat" view baru,
  ini sebabnya — bukan bug koneksi.

**Dua batas yang ditegakkan di tingkat berbeda — jangan disamakan.**

| Batas | Ditegakkan oleh | Artinya |
|---|---|---|
| Satu squad aktif per pengguna | Partial unique index `squad_members_one_active` | Aman dari **jalur mana pun** — Retool, psql manual, skrip perbaikan data |
| Setiap squad punya musim | `squads.season_id NOT NULL` (migrasi 008) | Aman dari jalur mana pun **sejak isu #84**. Sebelumnya hanya dijaga `Q-01` (`formSquads`), dan `Q-06` menahan gejalanya dengan galat eksplisit |
| Anggota squad <= `max_members` | Trigger `squad_members_capacity` (migrasi 002) | Aman dari jalur mana pun **sejak isu #26**. Sebelumnya hanya dijaga `SquadService.join()` |

`squads_max_members_range` **tidak** menjaga apa yang namanya janjikan: ia membatasi
**nilai kolom** `max_members` ke 8–12, bukan jumlah anggota sungguhan. PostgreSQL tidak
bisa menyatakan "jumlah baris terkait <= nilai kolom" sebagai CHECK. Constraint itu
dipertahankan karena tetap berguna untuk apa yang memang dijaganya — bukan karena ia
menjaga kapasitas.

**`peer_reviews` sekarang punya FK ke `lesson_attempts`** — `(attempt_id, attempt_date)`,
`ON DELETE CASCADE` (isu #15, migrasi 003). FK pada `attempt_id` saja mustahil: PK-nya
`(id, attempt_date)` karena terpartisi, dan PostgreSQL mewajibkan FK menunjuk seluruh PK.

`attempt_date` **WAJIB diambil dari baris `lesson_attempts` itu sendiri**, tidak pernah
dibentuk di Node — itu tanggal LOKAL pengguna (aturan 5), dan `Date` milik proses Node
akan meleset satu hari untuk sebagian pengguna. FK-nya akan menolak dengan pesan yang
tidak menunjuk ke penyebab sebenarnya.
