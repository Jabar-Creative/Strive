import { inflateRawSync, inflateSync } from 'node:zlib';

import type { DocumentType } from './document-upload.service';

/**
 * Estimasi jumlah kata dokumen — PRD §7 E7 `KL-1` (maks 15.000 kata) dan
 * `KL-11` (estimasi ditampilkan sebelum kirim).
 *
 * ESTIMASI, bukan ekstraksi: tanpa dependensi, cukup untuk menegakkan batas
 * dan memberi tahu pengguna kira-kira seberapa panjang dokumennya. Ekstraksi
 * sungguhan (tata letak, dua kolom) milik layanan AI (`extract.py`).
 *
 * - DOCX: isi `word/document.xml` di dalam ZIP, tag dibuang.
 * - PDF: setiap stream (di-inflate kalau FlateDecode), lalu string literal
 *   `( … )` di dalam operator teks. PDF hasil pindai (gambar) memang tidak
 *   punya teks — hasilnya 0, dan itu jawaban yang jujur.
 *
 * Batas kerja eksplisit: dokumen 25 MB yang mengembang tanpa batas adalah
 * bom dekompresi (#207 di sisi Python). Inflate di sini dibatasi per stream
 * dan total, dan yang melewatinya berhenti menghitung — estimasi yang sudah
 * terkumpul tetap dipakai.
 *
 * Algoritma yang SAMA hidup di `apps/web/lib/estimasi-kata.ts` (browser,
 * `DecompressionStream`). Dua salinan karena `apps/api` tidak boleh
 * mengimpor nilai dari paket workspace (jebakan `@strive/contracts` di
 * CLAUDE.md). Yang menegakkan batas hanya salinan server ini.
 */

/** KL-1. */
export const MAKS_KATA_SCAN = 15_000;

/** Batas mengembang per stream dan total — pagar bom dekompresi. */
const MAKS_MUAI_PER_STREAM = 8 * 1024 * 1024;
const MAKS_MUAI_TOTAL = 64 * 1024 * 1024;

export function estimasiKata(buf: Buffer, tipe: DocumentType): number {
  try {
    return tipe === 'docx' ? kataDocx(buf) : kataPdf(buf);
  } catch {
    // Dokumen yang tidak bisa diperkirakan tidak boleh menggagalkan unggahan
    // yang tipenya sudah sah — vendor yang menilainya. 0 = "tidak diketahui".
    return 0;
  }
}

export function hitungKata(teks: string): number {
  const m = teks.match(/[\p{L}\p{N}]+(?:[''’-][\p{L}\p{N}]+)*/gu);
  return m ? m.length : 0;
}

function kataDocx(buf: Buffer): number {
  const xml = entriZip(buf, 'word/document.xml');
  if (!xml) return 0;
  const teks = xml
    .toString('utf8')
    .replace(/<\/w:p>|<w:tab\/>|<w:br\/>/g, ' ')
    .replace(/<[^>]+>/g, '');
  return hitungKata(dekodeEntitas(teks));
}

/** Satu entri ZIP lewat central directory — cukup untuk DOCX. */
function entriZip(buf: Buffer, nama: string): Buffer | null {
  // End of central directory: 0x06054b50, dicari dari belakang.
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65_557); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) return null;
  const jumlah = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  for (let n = 0; n < jumlah && p + 46 <= buf.length; n++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) return null;
    const metode = buf.readUInt16LE(p + 10);
    const ukuranTerkompres = buf.readUInt32LE(p + 20);
    const panjangNama = buf.readUInt16LE(p + 28);
    const panjangEkstra = buf.readUInt16LE(p + 30);
    const panjangKomentar = buf.readUInt16LE(p + 32);
    const offsetLokal = buf.readUInt32LE(p + 42);
    const namaEntri = buf.toString('utf8', p + 46, p + 46 + panjangNama);
    if (namaEntri === nama) {
      const lokalNama = buf.readUInt16LE(offsetLokal + 26);
      const lokalEkstra = buf.readUInt16LE(offsetLokal + 28);
      const mulai = offsetLokal + 30 + lokalNama + lokalEkstra;
      const data = buf.subarray(mulai, mulai + ukuranTerkompres);
      if (metode === 0) return data;
      if (metode === 8) return inflateRawSync(data, { maxOutputLength: MAKS_MUAI_PER_STREAM });
      return null;
    }
    p += 46 + panjangNama + panjangEkstra + panjangKomentar;
  }
  return null;
}

function kataPdf(buf: Buffer): number {
  const teksMentah = buf.toString('latin1');
  let total = 0;
  let muai = 0;
  const re = /stream\r?\n/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(teksMentah)) !== null) {
    const mulai = m.index + m[0].length;
    const akhir = teksMentah.indexOf('endstream', mulai);
    if (akhir < 0) break;
    const kamus = teksMentah.slice(Math.max(0, m.index - 300), m.index);
    // TIDAK dipangkas: zlib Node mengabaikan sisa byte (penanda akhir baris
    // sebelum `endstream`). Salinan browser yang harus mencoba kandidat —
    // lihat catatan di sana.
    let isi: Buffer = buf.subarray(mulai, akhir);
    if (/\/FlateDecode/.test(kamus)) {
      if (muai >= MAKS_MUAI_TOTAL) break;
      try {
        isi = inflateSync(isi, { maxOutputLength: MAKS_MUAI_PER_STREAM });
      } catch {
        re.lastIndex = akhir;
        continue;
      }
      muai += isi.length;
    }
    total += kataDariOperatorTeks(isi.toString('latin1'));
    re.lastIndex = akhir;
  }
  return total;
}

/**
 * Teks dari operator di dalam blok BT … ET.
 *
 * Isi satu array `TJ` disambung TANPA spasi — potongannya satu kata yang
 * dipisah kerning (`[(Hal) -20 (o)] TJ` = "Halo"). Operator `Tj`/`'`/`"`
 * yang berbeda disambung DENGAN spasi.
 */
function kataDariOperatorTeks(konten: string): number {
  let total = 0;
  const blok = konten.match(/BT[\s\S]*?ET/g) ?? [];
  const literal = /\((?:\\.|[^\\)])*\)/g;
  const isiLiteral = (x: string) => x.slice(1, -1).replace(/\\(.)/g, '$1');
  for (const b of blok) {
    const potongan: string[] = [];
    const op = /\[((?:\\.|\((?:\\.|[^\\)])*\)|[^\]])*)\]\s*TJ|(\((?:\\.|[^\\)])*\))\s*(?:Tj|'|")/g;
    let m: RegExpExecArray | null;
    while ((m = op.exec(b)) !== null) {
      if (m[1] !== undefined) {
        potongan.push((m[1].match(literal) ?? []).map(isiLiteral).join(''));
      } else if (m[2] !== undefined) {
        potongan.push(isiLiteral(m[2]));
      }
    }
    total += hitungKata(potongan.join(' '));
  }
  return total;
}

function dekodeEntitas(s: string): string {
  return s
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}
