import { crc32 } from 'node:zlib';

/**
 * Berkas unduhan untuk 8 item store di site demo.
 *
 * `pnpm seed` menyemai `store_items.asset_key = store/<slug>.zip`, tapi tidak
 * pernah mengunggah berkasnya — unduhan di demo menjawab `NoSuchKey` (temuan
 * QA 15 Des). Isinya sengaja berguna sungguhan, bukan "lorem ipsum": orang
 * yang mencoba demo membuka zip-nya, dan zip kosong terbaca seperti fitur
 * yang rusak.
 */

const README = (judul: string): string =>
  `${judul}\n${'='.repeat(judul.length)}\n\nBerkas ini dari site DEMO Strive Academy.\nIsi di dalamnya contoh nyata yang boleh dipakai.\n`;

const PROMPT = (judul: string, butir: string[]): string =>
  `# ${judul}\n\nSetiap prompt memakai lima bagian Prompt Lab: peran, konteks, tugas, format, batasan.\n\n` +
  butir.map((b, i) => `## ${i + 1}. ${b}\n`).join('\n');

export const ISI_ASET: Record<string, { judul: string; berkas: Record<string, string> }> = {
  'prompt-riset-literatur': {
    judul: 'Pustaka Prompt: Riset Literatur',
    berkas: {
      'prompt-riset-literatur.md': PROMPT('Pustaka Prompt: Riset Literatur', [
        'Peran: pustakawan riset. Tugas: sarankan 10 kata kunci pencarian untuk topik [topik], dalam bahasa Indonesia dan Inggris. Format: tabel dua kolom.',
        'Peran: dosen metodologi. Tugas: kelompokkan ringkasan 5 abstrak berikut menurut metode dan temuan. Batasan: jangan menambah sumber baru.',
        'Peran: editor jurnal. Tugas: temukan celah penelitian dari sintesis berikut. Format: 3 poin, masing-masing satu kalimat.',
        'Peran: asisten riset. Tugas: ubah catatan bacaan ini jadi matriks literatur (penulis, tahun, metode, temuan, keterbatasan).',
      ]),
    },
  },
  'prompt-revisi-skripsi': {
    judul: 'Pustaka Prompt: Revisi Skripsi',
    berkas: {
      'prompt-revisi-skripsi.md': PROMPT('Pustaka Prompt: Revisi Skripsi', [
        'Peran: pembimbing skripsi. Tugas: periksa apakah rumusan masalah berikut sejalan dengan tujuan penelitian. Format: tabel temuan dan saran.',
        'Peran: penyunting bahasa. Tugas: rapikan paragraf ini tanpa mengubah makna. Batasan: tandai setiap perubahan dengan [ubah].',
        'Peran: penguji sidang. Tugas: ajukan 8 pertanyaan tersulit tentang Bab 3 berikut.',
        'Peran: dosen metodologi. Tugas: cek konsistensi istilah variabel di seluruh bab.',
      ]),
    },
  },
  'prompt-wawancara-kerja': {
    judul: 'Pustaka Prompt: Wawancara Kerja',
    berkas: {
      'prompt-wawancara-kerja.md': PROMPT('Pustaka Prompt: Wawancara Kerja', [
        'Peran: rekruter HR. Tugas: ajukan 5 pertanyaan perilaku untuk posisi [posisi] satu per satu, tunggu jawabanku.',
        'Peran: pelatih karier. Tugas: ubah ceritaku berikut ke format STAR. Batasan: maksimal 120 kata.',
        'Peran: hiring manager. Tugas: beri umpan balik jujur pada jawabanku, nilai 1–5 untuk kejelasan dan dampak.',
        'Peran: negosiator. Tugas: latih aku menjawab pertanyaan ekspektasi gaji untuk magang.',
      ]),
    },
  },
  'template-notion-skripsi': {
    judul: 'Template Notion: Pelacak Skripsi',
    berkas: {
      'pelacak-skripsi.md':
        '# Pelacak Skripsi\n\n## Tahapan\n- [ ] Judul disetujui\n- [ ] Bab 1 Pendahuluan\n- [ ] Bab 2 Tinjauan Pustaka\n- [ ] Bab 3 Metode\n- [ ] Pengambilan data\n- [ ] Bab 4 Hasil & Pembahasan\n- [ ] Bab 5 Simpulan\n- [ ] Cek plagiarisme\n- [ ] Sidang\n\n## Log bimbingan\n| Tanggal | Bab | Masukan dosen | Tindak lanjut | Status |\n|---|---|---|---|---|\n',
      'cara-impor.txt': 'Notion > Import > Markdown & CSV, lalu pilih pelacak-skripsi.md.\n',
    },
  },
  'template-notion-magang': {
    judul: 'Template Notion: Pencarian Magang',
    berkas: {
      'pencarian-magang.csv':
        'Perusahaan,Posisi,Tautan,Tanggal kirim,Status,Kontak,Catatan\nContoh Tech,Data Analyst Intern,https://contoh.test,2026-12-01,Wawancara HR,hr@contoh.test,Siapkan cerita STAR\n',
      'cara-impor.txt': 'Notion > Import > CSV, lalu ubah kolom Status menjadi Select.\n',
    },
  },
  'template-sheet-keuangan': {
    judul: 'Template Sheet: Keuangan Mahasiswa',
    berkas: {
      'keuangan-mahasiswa.csv':
        'Tanggal,Kategori,Keterangan,Masuk,Keluar\n2026-12-01,Kiriman,Uang bulanan,1500000,\n2026-12-02,Makan,Warteg,,18000\n2026-12-02,Transport,Ojek ke kampus,,15000\n2026-12-03,Kuliah,Fotokopi modul,,25000\n',
    },
  },
  'aset-slide-sidang': {
    judul: 'Aset Desain: Slide Sidang',
    berkas: {
      'kerangka-slide-sidang.md':
        '# Kerangka 12 Slide Sidang\n\n1. Judul, nama, pembimbing\n2. Latar belakang (satu masalah, satu angka)\n3. Rumusan masalah\n4. Tujuan\n5. Kerangka teori (satu diagram)\n6. Metode\n7. Data dan sampel\n8. Hasil utama (satu grafik per slide)\n9. Pembahasan\n10. Simpulan\n11. Saran\n12. Terima kasih + kontak\n\nAturan: maksimal 6 baris per slide, font minimal 24 pt.\n',
    },
  },
  'aset-cv-ats': {
    judul: 'Aset Desain: Template CV Ramah ATS',
    berkas: {
      'template-cv-ats.md':
        '# NAMA LENGKAP\nKota · email · LinkedIn\n\n## Ringkasan\nDua kalimat: siapa kamu, keahlian utama, posisi yang dicari.\n\n## Pengalaman\n**Posisi** — Organisasi (Bulan Tahun – Bulan Tahun)\n- Kata kerja + apa yang dilakukan + hasil terukur\n\n## Pendidikan\n**S1 Jurusan** — Universitas (Tahun – Tahun), IPK x,xx\n\n## Keterampilan\nPython · SQL · Excel · Komunikasi\n',
    },
  },
};

/** Zip minimal tanpa kompresi (STORED). Cukup untuk berkas teks kecil, nol dependensi. */
export function buatZip(berkas: Record<string, string>): Buffer {
  const lokal: Buffer[] = [];
  const pusat: Buffer[] = [];
  let offset = 0;

  for (const [nama, isi] of Object.entries(berkas)) {
    const n = Buffer.from(nama, 'utf8');
    const data = Buffer.from(isi, 'utf8');
    const crc = crc32(data);

    const h = Buffer.alloc(30);
    h.writeUInt32LE(0x04034b50, 0);
    h.writeUInt16LE(20, 4);
    h.writeUInt16LE(0x0800, 6); // nama UTF-8
    h.writeUInt16LE(0, 8);
    h.writeUInt32LE(0, 10);
    h.writeUInt32LE(crc, 14);
    h.writeUInt32LE(data.length, 18);
    h.writeUInt32LE(data.length, 22);
    h.writeUInt16LE(n.length, 26);
    h.writeUInt16LE(0, 28);
    lokal.push(h, n, data);

    const c = Buffer.alloc(46);
    c.writeUInt32LE(0x02014b50, 0);
    c.writeUInt16LE(20, 4);
    c.writeUInt16LE(20, 6);
    c.writeUInt16LE(0x0800, 8);
    c.writeUInt16LE(0, 10);
    c.writeUInt32LE(0, 12);
    c.writeUInt32LE(crc, 16);
    c.writeUInt32LE(data.length, 20);
    c.writeUInt32LE(data.length, 24);
    c.writeUInt16LE(n.length, 28);
    c.writeUInt32LE(offset, 42);
    pusat.push(c, n);

    offset += h.length + n.length + data.length;
  }

  const ukuranPusat = pusat.reduce((x, b) => x + b.length, 0);
  const akhir = Buffer.alloc(22);
  akhir.writeUInt32LE(0x06054b50, 0);
  const jumlah = Object.keys(berkas).length;
  akhir.writeUInt16LE(jumlah, 8);
  akhir.writeUInt16LE(jumlah, 10);
  akhir.writeUInt32LE(ukuranPusat, 12);
  akhir.writeUInt32LE(offset, 16);
  return Buffer.concat([...lokal, ...pusat, akhir]);
}

/** Isi zip satu item, termasuk README. `null` kalau slug-nya tidak dikenal. */
export function zipAset(slug: string): Buffer | null {
  const aset = ISI_ASET[slug];
  if (!aset) return null;
  return buatZip({ 'BACA-SAYA.txt': README(aset.judul), ...aset.berkas });
}
