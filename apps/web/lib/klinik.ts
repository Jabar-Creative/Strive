import type { ScanItem } from './api-client';
import { MAKS_KATA_SCAN, MAKS_UKURAN_SCAN } from './estimasi-kata';

/**
 * Logika murni layar klinik — K-04, PRD §7 E7 (KL-1, KL-7, KL-11).
 * Tanpa React, tanpa jam, tanpa jaringan: semua yang bisa salah diuji di sini.
 */

/** Ringkasan biaya SEBELUM kirim (KL-11). Saldo `null` = belum termuat. */
export function ringkasanBiaya(biaya: number, saldo: number | null) {
  if (saldo === null) return { biaya, saldo, cukup: null as boolean | null, kurang: 0 };
  return { biaya, saldo, cukup: saldo >= biaya, kurang: Math.max(0, biaya - saldo) };
}

/**
 * Penolakan di KLIEN sebelum unggahan berbayar terjadi. Server tetap
 * memutuskan (KL-1 ditegakkan `DocumentUploadService`); ini supaya pengguna
 * tahu sebelum menekan tombol, bukan sesudahnya.
 */
export function tolakSebelumKirim(ukuran: number, estimasi: number | null): string | null {
  if (ukuran > MAKS_UKURAN_SCAN) return 'Berkas melebihi 25 MB.';
  if (estimasi === null) return 'Hanya PDF dan DOCX yang diterima.';
  if (estimasi > MAKS_KATA_SCAN) {
    return (
      `Dokumen sekitar ${estimasi.toLocaleString('id-ID')} kata, melebihi batas ` +
      `${MAKS_KATA_SCAN.toLocaleString('id-ID')}. Pecah per bab lalu periksa terpisah — ` +
      'dokumen tidak pernah dipotong diam-diam.'
    );
  }
  return null;
}

export function teksEstimasi(estimasi: number | null): string {
  if (estimasi === null) return '—';
  if (estimasi === 0) return 'tidak bisa diperkirakan (mis. PDF hasil pindai)';
  return `± ${estimasi.toLocaleString('id-ID')} kata`;
}

const LABEL: Record<ScanItem['status'], string> = {
  queued: 'Antre',
  running: 'Memindai',
  done: 'Selesai',
  failed: 'Gagal',
  released: 'Dibatalkan',
};

export function labelStatus(s: ScanItem['status']): string {
  return LABEL[s] ?? s;
}

/** Status yang masih berubah sendiri — layar mem-poll selama ini benar. */
export function masihBerjalan(s: ScanItem['status']): boolean {
  return s === 'queued' || s === 'running';
}

/** Gagal/dibatalkan selalu berarti koin kembali penuh (KL-7, KL-8). */
export function koinDikembalikan(s: ScanItem['status']): boolean {
  return s === 'failed' || s === 'released';
}

/** `similarity_score` datang sebagai string `numeric` — tidak pernah diandaikan number. */
export function skorAngka(item: Pick<ScanItem, 'similarity_score'>): number | null {
  if (item.similarity_score === null || item.similarity_score === undefined) return null;
  const n = Number(item.similarity_score);
  return Number.isFinite(n) ? n : null;
}

/**
 * Kategori TAMPILAN saja — PRD tidak menetapkan ambang kemiripan, dan
 * kampus berbeda memakai batas berbeda. Warnanya membantu membaca angka,
 * bukan menilai lulus/tidak.
 */
export function kategoriSkor(n: number): 'rendah' | 'sedang' | 'tinggi' {
  if (n < 15) return 'rendah';
  if (n < 30) return 'sedang';
  return 'tinggi';
}

/** Pesan per `code` §10.2 — tidak pernah mem-parsing `message` server. */
export function pesanGalat(code: string): string {
  switch (code) {
    case 'INSUFFICIENT_COINS':
      return 'Saldo koin tidak cukup.';
    case 'DOCUMENT_TOO_LONG':
      return 'Dokumen melebihi 15.000 kata. Pecah per bab lalu periksa terpisah.';
    case 'FILE_TOO_LARGE':
      return 'Berkas melebihi 25 MB.';
    case 'UNSUPPORTED_FILE_TYPE':
      return 'Hanya PDF dan DOCX yang diterima.';
    case 'ALREADY_PURCHASED':
      return 'Percobaan ini sudah dipakai untuk dokumen lain. Pilih ulang berkasnya.';
    case 'PRICING_NOT_CONFIGURED':
      return 'Harga belum tersedia. Coba lagi nanti.';
    case 'UNAUTHENTICATED':
      return 'Sesi berakhir. Masuk lagi untuk melanjutkan.';
    default:
      return 'Pemeriksaan tidak bisa dikirim. Coba lagi sebentar lagi.';
  }
}
