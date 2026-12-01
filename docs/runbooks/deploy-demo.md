# Runbook — deploy SITE DEMO ke VM Oracle Cloud Always Free

Target: `docs/PLAN-RAMPUNG.md` §Fase 2. Satu VM ARM menjalankan seluruh stack
(`infra/demo/docker-compose.yml`) dalam **mode demo**: tanpa Midtrans,
Copyleaks, LLM, maupun Resend. Caddy menyajikan web dan `/api/*` dari **satu
host** dengan TLS otomatis.

> **Belum pernah dijalankan terhadap VM sungguhan.** Compose, Caddyfile, dan
> workflow ini divalidasi bentuknya (YAML), dan image-nya dibangun dari
> Dockerfile yang sama dengan job CI `image runtime`. Tapi build ARM64,
> TLS, dan boot di VM baru terbukti pada deploy pertama. Langkah 7 adalah
> pembuktiannya; jangan menganggap "workflow hijau" sebelum smoke di langkah
> itu lulus.

---

## 1 · Akun dan VM (sekali, manusia)

1. Daftar Oracle Cloud (butuh kartu untuk verifikasi, tidak ditagih).
2. **Upgrade akun ke Pay As You Go.** Sumber daya Always Free tetap gratis,
   dan ini yang mencegah instance dihentikan karena dianggap menganggur
   (CPU persentil ke-95 < 20% selama 7 hari — beta yang sepi masuk kriteria
   itu). Periksa kebijakan terbarunya di dokumen Oracle "Always Free Resources".
3. Buat instance **Ampere A1** (ARM), image **Ubuntu 24.04**, 2 OCPU / 12 GB
   (kuota Always Free 2026 dilaporkan 2 OCPU / 12 GB). Region Singapura
   sering kehabisan kapasitas ARM: coba lagi beberapa kali atau pilih region
   lain di Asia.
4. **Buka port 80 dan 443** di dua tempat — keduanya wajib:
   - Security List subnet VCN: ingress TCP 80 dan 443 dari `0.0.0.0/0`.
   - Firewall di dalam VM (image Ubuntu Oracle punya aturan iptables sendiri):
     ```bash
     sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 80 -j ACCEPT
     sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 443 -j ACCEPT
     sudo netfilter-persistent save
     ```
   Port 22 cukup untuk alamat yang kamu pakai. **Jangan** membuka 5432, 6379,
   atau 9000 — compose sengaja tidak mempublikasikannya.

## 2 · Siapkan VM (sekali)

```bash
sudo apt-get update && sudo apt-get install -y docker.io docker-compose-v2
sudo usermod -aG docker $USER   # keluar lalu masuk SSH lagi
sudo mkdir -p /opt/strive && sudo chown $USER /opt/strive
```

Salin `infra/demo/env.contoh` ke `/opt/strive/.env`, lalu isi:

```bash
openssl rand -base64 48   # AUTH_SECRET
openssl rand -hex 24      # POSTGRES_PASSWORD, MINIO_PASSWORD, AI_SERVICE_TOKEN
```

`DEMO_HOST`: domainmu (A record → IP publik VM), atau tanpa domain:
`<ip-dengan-tanda-hubung>.sslip.io`, misalnya `203-0-113-7.sslip.io`.
Caddy meminta sertifikat Let's Encrypt untuk nama itu.

## 3 · Kunci deploy

Di mesinmu (bukan di VM):

```bash
ssh-keygen -t ed25519 -f strive-demo-deploy -N '' -C deploy-demo
```

Tambahkan `strive-demo-deploy.pub` ke `~/.ssh/authorized_keys` di VM.
Ambil baris known_hosts VM **dari jaringan yang kamu percaya**:

```bash
ssh-keyscan -t ed25519 <ip-vm>
```

## 4 · GitHub (sekali)

Settings → Environments → buat **`demo`**:

| Jenis | Nama | Isi |
|---|---|---|
| variable | `DEMO_HOST` | sama dengan di `.env` |
| secret | `DEMO_SSH_HOST` | IP VM |
| secret | `DEMO_SSH_USER` | `ubuntu` |
| secret | `DEMO_SSH_KEY` | isi `strive-demo-deploy` (privat) |
| secret | `DEMO_SSH_KNOWN_HOSTS` | keluaran `ssh-keyscan` di atas |

## 5 · Image GHCR bisa ditarik VM

Setelah workflow pertama membangun image (langkah 6), buka Packages
`strive-api`, `strive-web`, `strive-ai`, dan `strive-migrate`, lalu
setel **visibility: public** (repo-nya publik, image tidak memuat rahasia).

Alternatif kalau ingin tetap privat: di VM, `docker login ghcr.io` dengan
personal access token ber-scope `read:packages` saja.

## 6 · Deploy

Actions → **Deploy demo** → Run workflow → `ref: main`.

Urutannya:
1. bangun 4 image ARM64 secara native;
2. kirim compose;
3. `TAG` di `.env` disetel ke sha commit;
4. buat bucket, jalankan migrasi, lalu semai;
5. naikkan stack;
6. smoke `/health/ready` + `/login` dari luar.

Migrasi gagal = berhenti, dan aplikasi lama tetap berjalan.

## 7 · Bukti pertama (wajib, manual)

Dari browser di ponsel:

1. Buka `https://<DEMO_HOST>/register`: spanduk "Mode demo" tampil.
2. Daftar, selesaikan satu lesson, lalu buka Hub.
3. Dompet → top-up → tab bayar demo → "Bayar (demo)" → saldo naik.
4. Klinik → unggah PDF → estimasi + biaya sebelum kirim → skor muncul.
5. Karir → CV builder; Mastery → satu sesi wawancara.

Atau jalankan E2E dari mesinmu terhadap host itu:

```bash
E2E_BASE_URL=https://<DEMO_HOST> pnpm test:e2e
```

Superadmin/mentor untuk konsol: daftar lewat aplikasi, lalu di VM:

```bash
docker compose exec postgres psql -U strive -d strive -c \
  "UPDATE users SET role='superadmin' WHERE email='…';"
```

(Satu-satunya SQL tulis yang dibolehkan langsung ke database ini, sama
dengan instruksi `pnpm seed` di CLAUDE.md.)

## 8 · Backup

Di VM, cron harian (02:15 WIB):

```bash
crontab -e
15 19 * * * /opt/strive/backup.sh >> /opt/strive/backup.log 2>&1
```

Uji sekali secara manual, lalu **uji restore** ke database sementara.
Backup yang belum pernah di-restore belum terbukti apa-apa.

## Rollback

Tanpa build ulang: setel tag lama lalu naikkan.

```bash
cd /opt/strive
sed -i 's/^TAG=.*/TAG=<sha-lama>/' .env
docker compose up -d
```

Migrasi bersifat forward-only dan expand/contract, jadi kode lama tetap
bisa berjalan di skema baru (PRD §19.4). Rollback tidak pernah memundurkan
migrasi.

## Yang SENGAJA tidak ada di sini

- **Bukan produksi.** Ini satu VM tanpa staging terpisah, dengan backup
  `pg_dump` (bukan PITR), dan semua vendor demo.
- **Database ini tidak boleh dipakai untuk produksi.** Ledger koin
  append-only, jadi koin demo akan tertinggal selamanya. Produksi mulai dari
  database kosong.
- API menolak **boot** kalau `DEMO_MODE=true` bersamaan dengan kunci
  Midtrans/Copyleaks asli. Itu disengaja, bukan bug.
