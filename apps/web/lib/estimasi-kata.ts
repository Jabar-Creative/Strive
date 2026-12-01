/**
 * Estimasi jumlah kata di BROWSER — PRD §7 E7 `KL-11`: biaya dan estimasi
 * kata tampil SEBELUM tombol kirim ditekan, jadi estimasinya harus ada
 * sebelum unggahan berbayar terjadi.
 *
 * Algoritma yang SAMA dengan `apps/api/src/modules/scan/estimasi-kata.ts`
 * (yang menegakkan batas KL-1 di server). Dua salinan karena `apps/api`
 * tidak boleh mengimpor nilai dari paket workspace (CLAUDE.md, jebakan
 * `@strive/contracts`). Salinan INI hanya untuk tampilan — server yang
 * memutuskan, dan pesan galatnya yang menang kalau keduanya berbeda.
 *
 * Inflate memakai `DecompressionStream` bawaan browser (dan Node 18+ untuk
 * test). Pagar bom dekompresi sama: berhenti membaca setelah batas muai.
 */

export const MAKS_KATA_SCAN = 15_000;
export const MAKS_UKURAN_SCAN = 25 * 1024 * 1024;

const MAKS_MUAI_PER_STREAM = 8 * 1024 * 1024;
const MAKS_MUAI_TOTAL = 64 * 1024 * 1024;

export type TipeDokumen = 'pdf' | 'docx';

export function deteksiTipe(b: Uint8Array): TipeDokumen | null {
  if (b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46) return 'pdf'; // %PDF
  if (b[0] === 0x50 && b[1] === 0x4b && cari(b, teksKeByte('word/document.xml')) >= 0) {
    return 'docx';
  }
  return null;
}

export function hitungKata(teks: string): number {
  const m = teks.match(/[\p{L}\p{N}]+(?:[''’-][\p{L}\p{N}]+)*/gu);
  return m ? m.length : 0;
}

/** `null` = tipe tidak dikenali; `0` = tidak bisa diperkirakan (mis. PDF pindaian). */
export async function estimasiKata(b: Uint8Array): Promise<number | null> {
  const tipe = deteksiTipe(b);
  if (!tipe) return null;
  try {
    return tipe === 'docx' ? await kataDocx(b) : await kataPdf(b);
  } catch {
    return 0;
  }
}

async function inflate(data: Uint8Array, format: 'deflate' | 'deflate-raw'): Promise<Uint8Array> {
  const ds = new DecompressionStream(format);
  const tulis = ds.writable.getWriter();
  // Salinan ber-ArrayBuffer: BufferSource tidak menerima view atas SharedArrayBuffer.
  void tulis.write(new Uint8Array(data)).catch(() => undefined);
  void tulis.close().catch(() => undefined);
  const baca = ds.readable.getReader();
  const potong: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await baca.read();
    if (done) break;
    total += value.length;
    if (total > MAKS_MUAI_PER_STREAM) {
      await baca.cancel().catch(() => undefined);
      throw new Error('mengembang melewati batas');
    }
    potong.push(value);
  }
  const keluar = new Uint8Array(total);
  let o = 0;
  for (const p of potong) {
    keluar.set(p, o);
    o += p.length;
  }
  return keluar;
}

async function kataDocx(b: Uint8Array): Promise<number> {
  const xml = await entriZip(b, 'word/document.xml');
  if (!xml) return 0;
  const teks = new TextDecoder('utf-8')
    .decode(xml)
    .replace(/<\/w:p>|<w:tab\/>|<w:br\/>/g, ' ')
    .replace(/<[^>]+>/g, '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
  return hitungKata(teks);
}

async function entriZip(b: Uint8Array, nama: string): Promise<Uint8Array | null> {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  let eocd = -1;
  for (let i = b.length - 22; i >= Math.max(0, b.length - 65_557); i--) {
    if (v.getUint32(i, true) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) return null;
  const jumlah = v.getUint16(eocd + 10, true);
  let p = v.getUint32(eocd + 16, true);
  const dekoder = new TextDecoder('utf-8');
  for (let n = 0; n < jumlah && p + 46 <= b.length; n++) {
    if (v.getUint32(p, true) !== 0x02014b50) return null;
    const metode = v.getUint16(p + 10, true);
    const ukuran = v.getUint32(p + 20, true);
    const panjangNama = v.getUint16(p + 28, true);
    const panjangEkstra = v.getUint16(p + 30, true);
    const panjangKomentar = v.getUint16(p + 32, true);
    const offsetLokal = v.getUint32(p + 42, true);
    if (dekoder.decode(b.subarray(p + 46, p + 46 + panjangNama)) === nama) {
      const mulai =
        offsetLokal +
        30 +
        v.getUint16(offsetLokal + 26, true) +
        v.getUint16(offsetLokal + 28, true);
      const data = b.subarray(mulai, mulai + ukuran);
      if (metode === 0) return data;
      if (metode === 8) return inflate(data, 'deflate-raw');
      return null;
    }
    p += 46 + panjangNama + panjangEkstra + panjangKomentar;
  }
  return null;
}

async function kataPdf(b: Uint8Array): Promise<number> {
  // latin1: satu byte = satu karakter, jadi indeks teks = indeks byte.
  const teks = Array.from(b, (x) => String.fromCharCode(x)).join('');
  let total = 0;
  let muai = 0;
  const re = /stream\r?\n/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(teks)) !== null) {
    const mulai = m.index + m[0].length;
    const akhir = teks.indexOf('endstream', mulai);
    if (akhir < 0) break;
    const kamus = teks.slice(Math.max(0, m.index - 300), m.index);
    let isi = b.subarray(mulai, akhir);
    if (/\/FlateDecode/.test(kamus)) {
      if (muai >= MAKS_MUAI_TOTAL) break;
      const hasil = await inflateStream(b, mulai, akhir);
      if (!hasil) {
        re.lastIndex = akhir;
        continue;
      }
      isi = hasil;
      muai += isi.length;
    }
    total += kataDariOperatorTeks(Array.from(isi, (x) => String.fromCharCode(x)).join(''));
    re.lastIndex = akhir;
  }
  return total;
}

/**
 * Inflate satu stream PDF dengan mencoba panjang kandidat.
 *
 * Penanda akhir baris sebelum `endstream` (`\n`, `\r\n`, atau `\r`) bukan
 * bagian data, dan `DecompressionStream` MENOLAK sisa byte (zlib Node
 * mengabaikannya — salinan server tidak memangkas). Memangkas "semua
 * baris baru di ujung" salah: data terkompresi sendiri boleh berakhir dengan
 * 0x0a/0x0d, dan `…0d 0a` tidak bisa dibedakan antara "data + \n" dan
 * "data + \r\n" dari byte-nya. Jadi dicoba berurutan: hanya panjang yang
 * benar yang bisa di-inflate (memotong data = "unexpected end", menyisakan
 * sampah = ditolak).
 */
async function inflateStream(
  b: Uint8Array,
  mulai: number,
  akhir: number,
): Promise<Uint8Array | null> {
  const kandidat = new Set<number>();
  if (b[akhir - 1] === 0x0a) kandidat.add(akhir - 1);
  if (b[akhir - 1] === 0x0a && b[akhir - 2] === 0x0d) kandidat.add(akhir - 2);
  if (b[akhir - 1] === 0x0d) kandidat.add(akhir - 1);
  kandidat.add(akhir);
  for (const ujung of kandidat) {
    if (ujung <= mulai) continue;
    try {
      return await inflate(b.subarray(mulai, ujung), 'deflate');
    } catch {
      // kandidat berikutnya
    }
  }
  return null;
}

function kataDariOperatorTeks(konten: string): number {
  let total = 0;
  const blok = konten.match(/BT[\s\S]*?ET/g) ?? [];
  const literal = /\((?:\\.|[^\\)])*\)/g;
  const isiLiteral = (x: string) => x.slice(1, -1).replace(/\\(.)/g, '$1');
  for (const bl of blok) {
    const potongan: string[] = [];
    const op = /\[((?:\\.|\((?:\\.|[^\\)])*\)|[^\]])*)\]\s*TJ|(\((?:\\.|[^\\)])*\))\s*(?:Tj|'|")/g;
    let m: RegExpExecArray | null;
    while ((m = op.exec(bl)) !== null) {
      if (m[1] !== undefined) potongan.push((m[1].match(literal) ?? []).map(isiLiteral).join(''));
      else if (m[2] !== undefined) potongan.push(isiLiteral(m[2]));
    }
    total += hitungKata(potongan.join(' '));
  }
  return total;
}

function teksKeByte(s: string): Uint8Array {
  return new TextEncoder().encode(s);
}

function cari(b: Uint8Array, jarum: Uint8Array): number {
  luar: for (let i = 0; i <= b.length - jarum.length; i++) {
    for (let j = 0; j < jarum.length; j++) if (b[i + j] !== jarum[j]) continue luar;
    return i;
  }
  return -1;
}
