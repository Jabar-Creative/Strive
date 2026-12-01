/**
 * Logika murni Mastery Track — MT-04, PRD §7 E12 (MT-5, MT-6, MT-8).
 * Tanpa React dan tanpa jaringan; penyimpanan draf diberi dari luar supaya
 * bisa diuji tanpa browser.
 */

export const PROGRAM = [
  { id: 'chevening', label: 'Chevening (UK)' },
  { id: 'lpdp', label: 'LPDP (Indonesia)' },
  { id: 'fulbright', label: 'Fulbright (US)' },
] as const;
export type Program = (typeof PROGRAM)[number]['id'];

export const JUMLAH_JAWABAN = 5;
export const MAKS_JAWABAN = 3_000;
export const MIN_STATEMENT = 200;
export const MAKS_STATEMENT = 10_000;

export interface Giliran {
  role: 'question' | 'answer';
  text: string;
  at: string;
}

export interface SesiMastery {
  id: string;
  kind: 'interview' | 'statement';
  target: string | null;
  turns: Giliran[];
  feedback: unknown;
  status: 'draft' | 'submitted' | 'ai_reviewed' | 'failed';
  created_at: string;
}

export interface FeedbackWawancara {
  saran: true;
  per_jawaban: { kekuatan: string[]; perbaikan: string[] }[];
  ringkasan: string;
}

export interface AspekStatement {
  catatan: string;
  saran: string[];
}

export interface ReviewStatement {
  saran: true;
  struktur: AspekStatement;
  kejelasan: AspekStatement;
  bukti: AspekStatement;
  kesesuaian_program: AspekStatement;
}

export const ASPEK_STATEMENT: { kunci: keyof Omit<ReviewStatement, 'saran'>; label: string }[] = [
  { kunci: 'struktur', label: 'Struktur' },
  { kunci: 'kejelasan', label: 'Kejelasan' },
  { kunci: 'bukti', label: 'Bukti' },
  { kunci: 'kesesuaian_program', label: 'Kesesuaian program' },
];

export function pertanyaan(sesi: Pick<SesiMastery, 'turns'>): string[] {
  return sesi.turns.filter((t) => t.role === 'question').map((t) => t.text);
}

export function jawabanTersimpan(sesi: Pick<SesiMastery, 'turns'>): string[] {
  return sesi.turns.filter((t) => t.role === 'answer').map((t) => t.text);
}

/** Polling selama AI belum menjawab. */
export function menungguAi(s: SesiMastery['status']): boolean {
  return s === 'submitted';
}

/** Sesi yang BOLEH dikirim (ulang): draf, atau gagal (koin sudah kembali — AC-MT-3). */
export function bolehKirim(s: SesiMastery['status']): boolean {
  return s === 'draft' || s === 'failed';
}

export function labelStatus(s: SesiMastery['status']): string {
  return (
    { draft: 'Draf', submitted: 'Menunggu feedback', ai_reviewed: 'Selesai', failed: 'Gagal' }[s] ??
    s
  );
}

export function validasiJawaban(jawaban: string[]): string | null {
  if (jawaban.length !== JUMLAH_JAWABAN) return `Jawab kelima pertanyaan.`;
  const kosong = jawaban.findIndex((j) => j.trim().length === 0);
  if (kosong >= 0) return `Jawaban ${kosong + 1} masih kosong.`;
  const panjang = jawaban.findIndex((j) => j.length > MAKS_JAWABAN);
  if (panjang >= 0) return `Jawaban ${panjang + 1} melebihi ${MAKS_JAWABAN} karakter.`;
  return null;
}

export function validasiStatement(teks: string): string | null {
  if (teks.trim().length < MIN_STATEMENT) return `Draf minimal ${MIN_STATEMENT} karakter.`;
  if (teks.length > MAKS_STATEMENT) return `Draf maksimal ${MAKS_STATEMENT} karakter.`;
  return null;
}

/**
 * Feedback dibaca DEFENSIF: bentuknya berasal dari layanan AI, dan layar
 * yang meledak karena satu field hilang lebih buruk daripada layar yang
 * menampilkan sebagian. `saran !== true` = bukan feedback sah (MT-5).
 */
export function bacaFeedbackWawancara(f: unknown): FeedbackWawancara | null {
  if (typeof f !== 'object' || f === null) return null;
  const o = f as Partial<FeedbackWawancara>;
  if (o.saran !== true || !Array.isArray(o.per_jawaban)) return null;
  return {
    saran: true,
    ringkasan: typeof o.ringkasan === 'string' ? o.ringkasan : '',
    per_jawaban: o.per_jawaban.map((x) => ({
      kekuatan: Array.isArray(x?.kekuatan) ? x.kekuatan.filter((y) => typeof y === 'string') : [],
      perbaikan: Array.isArray(x?.perbaikan)
        ? x.perbaikan.filter((y) => typeof y === 'string')
        : [],
    })),
  };
}

export function bacaReviewStatement(f: unknown): ReviewStatement | null {
  if (typeof f !== 'object' || f === null) return null;
  const o = f as Record<string, unknown>;
  if (o['saran'] !== true) return null;
  const aspek = (k: string): AspekStatement => {
    const a = o[k] as Partial<AspekStatement> | undefined;
    return {
      catatan: typeof a?.catatan === 'string' ? a.catatan : '',
      saran: Array.isArray(a?.saran) ? a.saran.filter((y) => typeof y === 'string') : [],
    };
  };
  return {
    saran: true,
    struktur: aspek('struktur'),
    kejelasan: aspek('kejelasan'),
    bukti: aspek('bukti'),
    kesesuaian_program: aspek('kesesuaian_program'),
  };
}

export function pesanGalat(code: string): string {
  switch (code) {
    case 'INSUFFICIENT_COINS':
      return 'Saldo koin tidak cukup.';
    case 'DAILY_AI_QUOTA_EXCEEDED':
      return 'Kuota 10 run AI hari ini sudah habis. Coba lagi besok.';
    case 'ALREADY_PURCHASED':
      return 'Sesi ini sudah dikirim.';
    case 'KEY_CONFLICT':
      return 'Pengiriman sebelumnya masih diproses. Tunggu sebentar.';
    case 'VALIDATION_ERROR':
      return 'Isian belum lengkap atau terlalu panjang.';
    case 'NOT_FOUND':
      return 'Sesi tidak ditemukan.';
    default:
      return 'Gagal mengirim. Coba lagi sebentar lagi.';
  }
}

// ── Autosave draf (MT-6) ─────────────────────────────────────────────────

/** Bentuk minimal penyimpanan — `localStorage` di browser, Map di test. */
export interface Penyimpan {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
}

const kunciDraf = (sesiAtauModul: string) => `strive:mastery:draf:${sesiAtauModul}`;

/**
 * Draf hidup di browser pengguna, bukan di server: autosave per ketikan ke
 * server berarti satu request per beberapa detik per pengguna untuk teks yang
 * belum tentu dikirim. Semua akses dibungkus try/catch — penyimpanan bisa
 * penuh, dimatikan, atau melempar di mode privat, dan itu tidak boleh
 * menghentikan pengguna mengetik.
 */
export function simpanDraf(p: Penyimpan | null, id: string, isi: unknown): void {
  try {
    p?.setItem(kunciDraf(id), JSON.stringify(isi));
  } catch {
    // penyimpanan penuh/dimatikan — draf tidak tersimpan, mengetik tetap jalan
  }
}

export function muatDraf<T>(
  p: Penyimpan | null,
  id: string,
  cek: (x: unknown) => x is T,
): T | null {
  try {
    const mentah = p?.getItem(kunciDraf(id));
    if (!mentah) return null;
    const x: unknown = JSON.parse(mentah);
    return cek(x) ? x : null;
  } catch {
    return null;
  }
}

export function hapusDraf(p: Penyimpan | null, id: string): void {
  try {
    p?.removeItem(kunciDraf(id));
  } catch {
    // tidak apa-apa
  }
}

export function adalahDaftarTeks(x: unknown): x is string[] {
  return Array.isArray(x) && x.every((y) => typeof y === 'string');
}

export function adalahTeks(x: unknown): x is string {
  return typeof x === 'string';
}
