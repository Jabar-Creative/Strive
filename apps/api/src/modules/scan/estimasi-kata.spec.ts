import { deflateRawSync, deflateSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';

import { MAKS_KATA_SCAN, estimasiKata, hitungKata } from './estimasi-kata';

/** ZIP minimal (satu atau lebih entri, deflate) — cukup untuk struktur DOCX. */
export function zip(entri: Record<string, string>): Buffer {
  const lokal: Buffer[] = [];
  const pusat: Buffer[] = [];
  let offset = 0;
  for (const [nama, isi] of Object.entries(entri)) {
    const namaBuf = Buffer.from(nama, 'utf8');
    const data = deflateRawSync(Buffer.from(isi, 'utf8'));
    const h = Buffer.alloc(30);
    h.writeUInt32LE(0x04034b50, 0);
    h.writeUInt16LE(8, 8);
    h.writeUInt32LE(data.length, 18);
    h.writeUInt32LE(Buffer.byteLength(isi), 22);
    h.writeUInt16LE(namaBuf.length, 26);
    lokal.push(h, namaBuf, data);
    const c = Buffer.alloc(46);
    c.writeUInt32LE(0x02014b50, 0);
    c.writeUInt16LE(8, 10);
    c.writeUInt32LE(data.length, 20);
    c.writeUInt32LE(Buffer.byteLength(isi), 24);
    c.writeUInt16LE(namaBuf.length, 28);
    c.writeUInt32LE(offset, 42);
    pusat.push(c, namaBuf);
    offset += h.length + namaBuf.length + data.length;
  }
  const cd = Buffer.concat(pusat);
  const e = Buffer.alloc(22);
  e.writeUInt32LE(0x06054b50, 0);
  e.writeUInt16LE(Object.keys(entri).length, 8);
  e.writeUInt16LE(Object.keys(entri).length, 10);
  e.writeUInt32LE(cd.length, 12);
  e.writeUInt32LE(offset, 16);
  return Buffer.concat([...lokal, cd, e]);
}

function docx(paragraf: string[]): Buffer {
  const body = paragraf.map((p) => `<w:p><w:r><w:t>${p}</w:t></w:r></w:p>`).join('');
  return zip({
    '[Content_Types].xml': '<Types/>',
    'word/document.xml': `<?xml version="1.0"?><w:document><w:body>${body}</w:body></w:document>`,
  });
}

function pdf(konten: string, flate = true): Buffer {
  const data = flate ? deflateSync(Buffer.from(konten, 'latin1')) : Buffer.from(konten, 'latin1');
  const kepala = `%PDF-1.7\n1 0 obj\n<< /Length ${data.length}${flate ? ' /Filter /FlateDecode' : ''} >>\nstream\n`;
  return Buffer.concat([
    Buffer.from(kepala, 'latin1'),
    data,
    Buffer.from('\nendstream\nendobj\n%%EOF\n', 'latin1'),
  ]);
}

describe('hitungKata', () => {
  it('kata huruf/angka, termasuk huruf beraksen dan kata bertanda hubung', () => {
    expect(hitungKata('Halo dunia, ini skripsi tahun 2026.')).toBe(6);
    expect(hitungKata('analisis-data   café   naïve')).toBe(3);
    expect(hitungKata('')).toBe(0);
  });
});

describe('estimasiKata — DOCX', () => {
  it('menghitung kata di word/document.xml, tag dan entitas dibuang', () => {
    // '&' bukan kata: Bab, satu, pendahuluan, Latar, tujuan.
    expect(estimasiKata(docx(['Bab satu pendahuluan', 'Latar &amp; tujuan']), 'docx')).toBe(5);
  });

  it('ZIP tanpa document.xml → 0, bukan melempar', () => {
    expect(estimasiKata(zip({ 'lain.xml': 'x' }), 'docx')).toBe(0);
  });

  it('berkas rusak → 0', () => {
    expect(estimasiKata(Buffer.from('PK bukan zip'), 'docx')).toBe(0);
  });
});

describe('estimasiKata — PDF', () => {
  it('stream FlateDecode: Tj terpisah diberi spasi', () => {
    const b = pdf('BT /F1 12 Tf (Halo dunia) Tj 0 -14 Td (ini kalimat kedua) Tj ET');
    expect(estimasiKata(b, 'pdf')).toBe(5);
  });

  it('array TJ dengan kerning disambung jadi satu kata', () => {
    const b = pdf('BT [(Ha) -20 (lo)] TJ (dunia) Tj ET');
    expect(estimasiKata(b, 'pdf')).toBe(2);
  });

  it('stream tanpa filter juga dibaca; teks di luar BT…ET diabaikan', () => {
    const b = pdf('(bukan teks) BT (satu dua tiga) Tj ET', false);
    expect(estimasiKata(b, 'pdf')).toBe(3);
  });

  it('PDF hasil pindai (tanpa operator teks) → 0', () => {
    expect(estimasiKata(pdf('q 100 0 0 100 0 0 cm /Im1 Do Q'), 'pdf')).toBe(0);
  });

  it('bom dekompresi: mengembang melewati batas per stream → berhenti, tidak meledak', () => {
    const bom = deflateSync(Buffer.alloc(64 * 1024 * 1024, 0x41));
    const b = Buffer.concat([
      Buffer.from(`%PDF-1.7\n1 0 obj\n<< /Filter /FlateDecode >>\nstream\n`, 'latin1'),
      bom,
      Buffer.from('\nendstream\nendobj\n%%EOF\n', 'latin1'),
    ]);
    expect(estimasiKata(b, 'pdf')).toBe(0);
  });

  it('dokumen di atas batas KL-1 terdeteksi', () => {
    const banyak = Array.from({ length: MAKS_KATA_SCAN + 10 }, (_, i) => `k${i}`).join(' ');
    expect(estimasiKata(pdf(`BT (${banyak}) Tj ET`), 'pdf')).toBeGreaterThan(MAKS_KATA_SCAN);
  });
});
