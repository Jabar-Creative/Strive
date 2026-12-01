#!/bin/sh
# Backup harian PostgreSQL site demo — docs/runbooks/deploy-demo.md.
# Dipasang sebagai cron di VM:  15 19 * * *  /opt/strive/backup.sh
# (19:15 UTC = 02:15 WIB). Menyimpan backup 7 hari terakhir.
#
# Untuk data DEMO ini cukup. Ia BUKAN pengganti PITR (PRD §19.1) dan tidak
# boleh dibaca sebagai kesiapan produksi.
set -eu
cd "$(dirname "$0")"
mkdir -p backup
nama="backup/strive-$(date -u +%Y%m%dT%H%M%SZ).sql.gz"
docker compose exec -T postgres pg_dump -U strive -d strive | gzip > "$nama"
# Backup kosong = backup gagal yang terlihat berhasil.
[ "$(gzip -dc "$nama" | head -c 100 | wc -c)" -gt 0 ] || { echo "backup kosong: $nama" >&2; exit 1; }
# Rotasi: hanya berkas backup di folder ini, lebih tua dari 7 hari.
find ./backup -maxdepth 1 -type f -name 'strive-*.sql.gz' -mtime +7 -delete
echo "ok: $nama"
