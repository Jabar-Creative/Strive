import { Inject, Injectable } from '@nestjs/common';
import { type Kysely, sql } from 'kysely';

import { DATABASE, type DB } from '../../infra/kysely';

/** Lebar grafik aktivitas, dalam hari. */
export const HARI_GRAFIK = 14;

/** Zona "hari ini" panel admin. Satu angka untuk satu layar; pengguna di WITA/WIT tetap dihitung di tanggal lokalnya sendiri lewat `attempt_date`. */
const ZONA_PANEL = 'Asia/Jakarta';

export interface AdminOverview {
  ringkasan: {
    pengguna: number;
    student: number;
    mentor: number;
    superadmin: number;
    aktif_hari_ini: number;
    aktif_7_hari: number;
    attempt_hari_ini: number;
    koin_beredar: number;
    pendapatan_idr: number;
    order_lunas: number;
    scan_selesai: number;
    ai_job_selesai: number;
    biaya_ai_usd: number;
  };
  aktivitas: Array<{ tanggal: string; attempt: number; pengguna_aktif: number }>;
  transaksi: Array<{
    order_id: string;
    display_name: string;
    email: string;
    coins: number;
    amount_idr: number;
    status: string;
    created_at: string;
  }>;
  pengguna_baru: Array<{ display_name: string; email: string; role: string; created_at: string }>;
  squad: Array<{
    name: string;
    tier: string;
    mentor: string | null;
    anggota: number;
    poin_minggu_ini: number;
  }>;
  audit: Array<{ action: string; actor_email: string | null; created_at: string }>;
}

/**
 * Ringkasan konsol superadmin — `GET /admin/overview`.
 *
 * **Pengganti sementara Retool di site demo** (`SA-04` terblokir lisensi).
 * Hanya MEMBACA, dan hanya angka agregat + daftar pendek: ia bukan alat
 * mengubah data (semua tulisan admin tetap lewat endpoint resminya), dan ia
 * tidak menampilkan isi dokumen, ledger per pengguna, atau payload pembayaran.
 *
 * Grafik 14 hari memakai `generate_series`, bukan baris yang kebetulan ada:
 * hari tanpa aktivitas harus tampil NOL (jebakan rata-rata `SA-03`).
 */
@Injectable()
export class AdminOverviewService {
  constructor(@Inject(DATABASE) private readonly db: Kysely<DB>) {}

  async get(): Promise<AdminOverview> {
    const [ringkasan, aktivitas, transaksi, penggunaBaru, squad, audit] = await Promise.all([
      this.ringkasan(),
      this.aktivitas(),
      this.transaksi(),
      this.penggunaBaru(),
      this.squad(),
      this.audit(),
    ]);
    return { ringkasan, aktivitas, transaksi, pengguna_baru: penggunaBaru, squad, audit };
  }

  private async ringkasan(): Promise<AdminOverview['ringkasan']> {
    const r = await sql<Record<keyof AdminOverview['ringkasan'], string | null>>`
      WITH hari AS (SELECT (now() AT TIME ZONE ${ZONA_PANEL})::date AS d)
      SELECT
        (SELECT count(*) FROM users WHERE status = 'active')                          AS pengguna,
        (SELECT count(*) FROM users WHERE status = 'active' AND role = 'student')     AS student,
        (SELECT count(*) FROM users WHERE status = 'active' AND role = 'mentor')      AS mentor,
        (SELECT count(*) FROM users WHERE status = 'active' AND role = 'superadmin')  AS superadmin,
        (SELECT count(DISTINCT user_id) FROM lesson_attempts, hari
          WHERE attempt_date = hari.d)                                                AS aktif_hari_ini,
        (SELECT count(DISTINCT user_id) FROM lesson_attempts, hari
          WHERE attempt_date > hari.d - 7)                                            AS aktif_7_hari,
        (SELECT count(*) FROM lesson_attempts, hari WHERE attempt_date = hari.d)      AS attempt_hari_ini,
        (SELECT COALESCE(sum(coin_balance), 0) FROM users)                            AS koin_beredar,
        (SELECT COALESCE(sum(amount_idr), 0) FROM orders WHERE status = 'paid')       AS pendapatan_idr,
        (SELECT count(*) FROM orders WHERE status = 'paid')                           AS order_lunas,
        (SELECT count(*) FROM plagiarism_scans WHERE status = 'done')                 AS scan_selesai,
        (SELECT count(*) FROM ai_jobs WHERE status = 'done')                          AS ai_job_selesai,
        (SELECT COALESCE(sum(cost_usd), 0) FROM ai_jobs)                              AS biaya_ai_usd
    `.execute(this.db);
    const b = r.rows[0]!;
    return Object.fromEntries(
      Object.entries(b).map(([k, v]) => [k, Number(v ?? 0)]),
    ) as AdminOverview['ringkasan'];
  }

  private async aktivitas(): Promise<AdminOverview['aktivitas']> {
    const r = await sql<{ tanggal: string; attempt: string; pengguna_aktif: string }>`
      WITH hari AS (
        SELECT generate_series(
          (now() AT TIME ZONE ${ZONA_PANEL})::date - ${sql.lit(HARI_GRAFIK - 1)}::int,
          (now() AT TIME ZONE ${ZONA_PANEL})::date,
          interval '1 day'
        )::date AS d
      )
      SELECT hari.d AS tanggal,
             count(a.id) AS attempt,
             count(DISTINCT a.user_id) AS pengguna_aktif
      FROM hari
      LEFT JOIN lesson_attempts a ON a.attempt_date = hari.d
      GROUP BY hari.d
      ORDER BY hari.d
    `.execute(this.db);
    return r.rows.map((x) => ({
      tanggal: x.tanggal,
      attempt: Number(x.attempt),
      pengguna_aktif: Number(x.pengguna_aktif),
    }));
  }

  private async transaksi(): Promise<AdminOverview['transaksi']> {
    const rows = await this.db
      .selectFrom('orders as o')
      .innerJoin('users as u', 'u.id', 'o.user_id')
      .select([
        'o.id as order_id',
        'u.display_name',
        'u.email',
        'o.coins',
        'o.amount_idr',
        'o.status',
        'o.created_at',
      ])
      .orderBy('o.created_at', 'desc')
      .limit(8)
      .execute();
    return rows.map((x) => ({ ...x, created_at: x.created_at.toISOString() }));
  }

  private async penggunaBaru(): Promise<AdminOverview['pengguna_baru']> {
    const rows = await this.db
      .selectFrom('users')
      .select(['display_name', 'email', 'role', 'created_at'])
      .orderBy('created_at', 'desc')
      .limit(8)
      .execute();
    return rows.map((x) => ({ ...x, created_at: x.created_at.toISOString() }));
  }

  private async squad(): Promise<AdminOverview['squad']> {
    const r = await sql<{
      name: string;
      tier: string;
      mentor: string | null;
      anggota: string;
      poin_minggu_ini: string;
    }>`
      SELECT s.name, s.league_tier AS tier, mu.display_name AS mentor,
             count(m.id) AS anggota, COALESCE(sum(m.weekly_points), 0) AS poin_minggu_ini
      FROM squads s
      JOIN league_seasons ls ON ls.id = s.season_id AND ls.closed_at IS NULL
      LEFT JOIN users mu ON mu.id = s.mentor_id
      LEFT JOIN squad_members m ON m.squad_id = s.id AND m.left_at IS NULL
      GROUP BY s.id, mu.display_name
      ORDER BY poin_minggu_ini DESC
      LIMIT 12
    `.execute(this.db);
    return r.rows.map((x) => ({
      ...x,
      anggota: Number(x.anggota),
      poin_minggu_ini: Number(x.poin_minggu_ini),
    }));
  }

  private async audit(): Promise<AdminOverview['audit']> {
    const rows = await this.db
      .selectFrom('admin_audit')
      .select(['action', 'actor_email', 'created_at'])
      .orderBy('created_at', 'desc')
      .limit(8)
      .execute();
    return rows.map((x) => ({
      action: x.action ?? '',
      actor_email: x.actor_email,
      created_at: x.created_at ? x.created_at.toISOString() : '',
    }));
  }
}
