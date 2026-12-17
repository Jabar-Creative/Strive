import { createHash } from 'node:crypto';

/**
 * UUID deterministik dari sebuah label — jalan kedua seeder menghasilkan id
 * yang sama, jadi `ON CONFLICT DO NOTHING` dan kunci idempotensi ledger yang
 * membuatnya aman dijalankan ulang, bukan kehati-hatian.
 *
 * Bentuknya UUID versi 5 (SHA-1) supaya lolos validasi uuid di mana pun.
 */
export function uuidDari(label: string): string {
  const h = createHash('sha1').update(`strive-demo:${label}`).digest('hex');
  const versi = `5${h.slice(13, 16)}`;
  const varian = ((parseInt(h.slice(16, 18), 16) & 0x3f) | 0x80).toString(16).padStart(2, '0');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${versi}-${varian}${h.slice(18, 20)}-${h.slice(20, 32)}`;
}

/** PRNG kecil (mulberry32) — riwayat yang sama untuk benih yang sama. */
export function pembangkit(benih: string): () => number {
  let a = parseInt(createHash('sha1').update(benih).digest('hex').slice(0, 8), 16);
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const antara = (r: () => number, min: number, max: number): number =>
  min + Math.floor(r() * (max - min + 1));

/**
 * Aritmetika kalender atas `'YYYY-MM-DD'`. Tanggal awalnya SELALU dari
 * Postgres (`AT TIME ZONE users.timezone`, aturan keras 5); di sini hanya
 * digeser per hari, dengan jam UTC supaya zona proses Node tidak ikut campur.
 */
export function geserHari(tanggal: string, hari: number): string {
  const d = new Date(`${tanggal}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + hari);
  return d.toISOString().slice(0, 10);
}
