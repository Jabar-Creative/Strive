/**
 * Bentuk respons `GET /admin/overview` — konsol superadmin read-only di site
 * demo (pengganti sementara Retool, `SA-04`). Ditulis ulang di sini, bukan
 * diimpor dari `apps/api`: web tidak bergantung pada kode server.
 */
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

const angka = new Intl.NumberFormat('id-ID');
export const formatAngka = (n: number): string => angka.format(n);
export const formatRupiah = (n: number): string => `Rp${angka.format(n)}`;

const waktu = new Intl.DateTimeFormat('id-ID', {
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'Asia/Jakarta',
});
export const formatWaktu = (iso: string): string => (iso ? waktu.format(new Date(iso)) : '—');

/** `'2026-12-16'` → `'16/12'`. Tanggal kalender, tanpa zona waktu. */
export const labelTanggal = (t: string): string => `${t.slice(8, 10)}/${t.slice(5, 7)}`;

export const LABEL_STATUS: Record<string, string> = {
  paid: 'Lunas',
  pending: 'Menunggu',
  failed: 'Gagal',
  expired: 'Kedaluwarsa',
};

export const LABEL_AKSI: Record<string, string> = {
  'mentor.review.validate': 'Validasi review',
  'user.role.change': 'Ubah peran',
  'pricing.publish': 'Terbitkan harga',
  'auth.session_created': 'Login',
  'auth.session_revoked': 'Logout',
  'auth.sessions_revoked': 'Cabut semua sesi',
  'coin.settle': 'Koin dilunasi',
  'coin.release': 'Koin dikembalikan',
  'coin.reconcile': 'Rekonsiliasi koin',
  'notification.email_failed': 'Email gagal',
  'outbox.dead_letter': 'Event gagal permanen',
};
