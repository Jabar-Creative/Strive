import { deflateRawSync, deflateSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';

import { MAKS_KATA_SCAN, deteksiTipe, estimasiKata, hitungKata } from './estimasi-kata';

/**
 * Fixture dan angka yang SAMA dengan `apps/api/.../estimasi-kata.spec.ts` —
 * dua salinan algoritma harus memberi jawaban yang sama untuk dokumen yang
 * sama, dan cara murah memeriksanya adalah memakai kasus yang sama.
 */

function zip(entri: Record<string, string>): Uint8Array {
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
    h.writeUInt16LE(namaBuf.length, 26);
    lokal.push(h, namaBuf, data);
    const c = Buffer.alloc(46);
    c.writeUInt32LE(0x02014b50, 0);
    c.writeUInt16LE(8, 10);
    c.writeUInt32LE(data.length, 20);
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
  return new Uint8Array(Buffer.concat([...lokal, cd, e]));
}

function docx(paragraf: string[]): Uint8Array {
  const body = paragraf.map((p) => `<w:p><w:r><w:t>${p}</w:t></w:r></w:p>`).join('');
  return zip({ 'word/document.xml': `<w:document><w:body>${body}</w:body></w:document>` });
}

function pdf(konten: string, flate = true): Uint8Array {
  const data = flate ? deflateSync(Buffer.from(konten, 'latin1')) : Buffer.from(konten, 'latin1');
  return new Uint8Array(
    Buffer.concat([
      Buffer.from(
        `%PDF-1.7\n1 0 obj\n<<${flate ? ' /Filter /FlateDecode' : ''} >>\nstream\n`,
        'latin1',
      ),
      data,
      Buffer.from('\nendstream\nendobj\n%%EOF\n', 'latin1'),
    ]),
  );
}

describe('estimasiKata (browser) — sama dengan salinan server', () => {
  it('hitungKata', () => {
    expect(hitungKata('Halo dunia, ini skripsi tahun 2026.')).toBe(6);
  });

  it('DOCX', async () => {
    expect(await estimasiKata(docx(['Bab satu pendahuluan', 'Latar &amp; tujuan']))).toBe(5);
  });

  it('PDF: Tj terpisah berspasi, TJ berkerning disambung', async () => {
    expect(await estimasiKata(pdf('BT (Halo dunia) Tj 0 -14 Td (ini kalimat kedua) Tj ET'))).toBe(
      5,
    );
    expect(await estimasiKata(pdf('BT [(Ha) -20 (lo)] TJ (dunia) Tj ET'))).toBe(2);
    expect(await estimasiKata(pdf('(bukan teks) BT (satu dua tiga) Tj ET', false))).toBe(3);
  });

  it('data terkompresi yang BERAKHIR 0x0d sebelum \\n tetap terbaca (kasus ambigu)', async () => {
    const konten = 'BT /F1 12 Tf (Halo dunia) Tj 0 -14 Td (ini kalimat kedua) Tj ET';
    // Prasyarat fixture: byte terakhir data deflate memang 0x0d.
    expect(deflateSync(Buffer.from(konten, 'latin1')).at(-1)).toBe(0x0d);
    expect(await estimasiKata(pdf(konten))).toBe(5);
  });

  it('PDF pindaian → 0; bukan PDF/DOCX → null', async () => {
    expect(await estimasiKata(pdf('q /Im1 Do Q'))).toBe(0);
    expect(await estimasiKata(new TextEncoder().encode('teks biasa'))).toBeNull();
    expect(deteksiTipe(new TextEncoder().encode('%PDF-1.7'))).toBe('pdf');
  });

  it('bom dekompresi tidak meledak', async () => {
    const bom = deflateSync(Buffer.alloc(64 * 1024 * 1024, 0x41));
    const b = new Uint8Array(
      Buffer.concat([
        Buffer.from('%PDF-1.7\n<< /Filter /FlateDecode >>\nstream\n', 'latin1'),
        bom,
        Buffer.from('\nendstream\n', 'latin1'),
      ]),
    );
    expect(await estimasiKata(b)).toBe(0);
  });

  it('di atas batas KL-1 terdeteksi', async () => {
    const banyak = Array.from({ length: MAKS_KATA_SCAN + 10 }, (_, i) => `k${i}`).join(' ');
    expect(await estimasiKata(pdf(`BT (${banyak}) Tj ET`))).toBeGreaterThan(MAKS_KATA_SCAN);
  });
});
