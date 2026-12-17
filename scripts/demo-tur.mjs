#!/usr/bin/env node
// `pnpm demo:tur <url-web-atau-api>` — langkah kedua setelah `pnpm seed:demo`.
//
// Seeder menulis RIWAYAT (yang mustahil dibuat lewat API karena API selalu
// memakai "hari ini"). Skrip ini mengerjakan sisanya lewat API SUNGGUHAN,
// sebagai pengguna demo yang login dengan sandinya: top-up demo, pembelian
// store, scan klinik, Prompt Lab, CV ATS, dan Mastery. Jadi setiap baris
// order, scan, ai_job, dan entri ledger-nya lahir dari jalur yang sama dengan
// klik di browser — hold → settle, idempotensi, worker, semuanya.
//
// Aman dijalankan ulang: setiap aksi berbayar memakai Idempotency-Key tetap
// per akun, pembelian yang sudah ada dijawab ALREADY_PURCHASED dan
// dilewati, dan sesi Mastery hanya dibuka kalau akun itu belum punya.
//
// Contoh:
//   pnpm demo:tur https://web-production-ea19f68d.up.railway.app
//   pnpm demo:tur http://localhost:3001
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BASIS = (process.argv[2] ?? process.env.DEMO_TUR_URL ?? 'http://localhost:3001').replace(
  /\/$/,
  '',
);
const API = `${BASIS}/api/v1`;
const SANDI = 'demo123';

const log = (...a) => console.log('[demo:tur]', ...a);

class GalatApi extends Error {
  constructor(status, isi) {
    super(`${status} ${JSON.stringify(isi).slice(0, 300)}`);
    this.status = status;
    this.code = isi?.error?.code;
  }
}

async function panggil(token, metode, jalur, { body, kunci, form } = {}, percobaan = 0) {
  const headers = { origin: BASIS };
  if (token) headers.authorization = `Bearer ${token}`;
  if (kunci) headers['idempotency-key'] = kunci;
  if (body !== undefined) headers['content-type'] = 'application/json';
  const r = await fetch(`${API}${jalur}`, {
    method: metode,
    headers,
    body: form ?? (body !== undefined ? JSON.stringify(body) : undefined),
  });
  if (r.status === 429 && (percobaan ?? 0) < 4) {
    // Batas /auth/* 10/menit per IP (R-03): tur masuk sebagai beberapa akun
    // berturut-turut. Tunggu sesuai Retry-After, jangan menyerah.
    const detik = Number(r.headers.get('retry-after')) || 30;
    log(`  … dibatasi (429), menunggu ${detik} dtk`);
    await tunggu(detik * 1000);
    return panggil(token, metode, jalur, { body, kunci, form }, (percobaan ?? 0) + 1);
  }
  const teks = await r.text();
  const isi = teks ? JSON.parse(teks) : null;
  if (!r.ok) throw new GalatApi(r.status, isi);
  return isi;
}

async function masuk(email) {
  const r = await panggil(null, 'POST', '/auth/sign-in/email', {
    body: { email, password: SANDI },
  });
  return r.token;
}

const tunggu = (ms) => new Promise((ok) => setTimeout(ok, ms));

/** Satu langkah tur. Galat tidak menghentikan tur — dicatat, lalu lanjut. */
async function langkah(nama, fn) {
  try {
    const hasil = await fn();
    log(`  ✓ ${nama}${hasil ? ` — ${hasil}` : ''}`);
  } catch (e) {
    if (e instanceof GalatApi && e.code === 'ALREADY_PURCHASED')
      return log(`  · ${nama} — sudah dibeli`);
    log(`  ✗ ${nama} — ${e.message}`);
    gagal++;
  }
}
let gagal = 0;

async function topUp(token, email, paket, ke = 1) {
  const o = await panggil(token, 'POST', '/payments/checkout', {
    body: { package_id: paket },
    kunci: `demo-tur:${email}:topup:${paket}${ke > 1 ? `:${ke}` : ''}`,
  });
  if (o.status === 'paid') return `order ${paket} sudah lunas`;
  const r = await panggil(token, 'POST', `/payments/demo/${o.order_id}/complete`, {
    body: { outcome: 'settlement' },
  });
  return `${paket} +${o.coins} koin (${r.status})`;
}

async function beli(token, email, items, slug) {
  const item = items.find((i) => i.slug === slug);
  if (!item) throw new Error(`item ${slug} tidak ada`);
  const r = await panggil(token, 'POST', '/store/purchase', {
    body: { item_id: item.id },
    kunci: `demo-tur:${email}:store:${slug}`,
  });
  const unduh = await panggil(token, 'GET', `/store/purchases/${r.purchase_id}/download`);
  return `${slug} (-${r.price_coins}), unduhan ${unduh.url ? 'siap' : 'TIDAK ADA'}`;
}

async function scan(token, email, berkas, nama) {
  const form = new FormData();
  form.append('file', new Blob([readFileSync(berkas)], { type: 'application/pdf' }), nama);
  const s = await panggil(token, 'POST', '/scans', {
    form,
    kunci: `demo-tur:${email}:scan:${nama}`,
  });
  for (let i = 0; i < 30; i++) {
    const d = await panggil(token, 'GET', `/scans/${s.id}`);
    if (d.status === 'done') return `${nama}: kemiripan ${d.similarity_score}%`;
    if (d.status === 'failed' || d.status === 'released') return `${nama}: ${d.status}`;
    await tunggu(2000);
  }
  return `${nama}: masih ${s.status}`;
}

async function promptLab(token, email, n, sections) {
  // Run yang GAGAL (mis. 503 saat service ai tidur) tetap meninggalkan
  // kuncinya di coin_ledger yang append-only — hold-nya dilepas, tapi kunci
  // itu tidak bisa dipakai lagi dan API menjawab 409 KEY_CONFLICT. Jadi tur
  // mencoba akhiran berikutnya; run yang BERHASIL tetap dijawab ulang oleh
  // kunci pertamanya, sehingga pengulangan tidak menambah run baru.
  for (let ke = 0; ; ke++) {
    const kunci = `demo-tur:${email}:prompt:${n}${ke ? `:ulang${ke}` : ''}`;
    try {
      const r = await panggil(token, 'POST', '/career/prompt-lab/run', {
        body: { sections },
        kunci,
      });
      return `${r.output.length} karakter keluaran`;
    } catch (e) {
      if (!(e instanceof GalatApi && e.code === 'KEY_CONFLICT') || ke >= 3) throw e;
    }
  }
}

async function cv(token, email, profil, targetRole) {
  const r = await panggil(token, 'POST', '/career/cv', {
    body: { target_role: targetRole, language: 'id', source: 'profile', profile: profil },
    kunci: `demo-tur:${email}:cv:${targetRole}`,
  });
  for (let i = 0; i < 40; i++) {
    const j = await panggil(token, 'GET', `/career/cv/jobs/${r.job_id}`);
    if (j.status === 'done') return `skor ATS ${j.cv?.ats_score ?? '?'}`;
    if (j.status === 'failed') throw new Error(`job CV gagal: ${j.failure?.code ?? '?'}`);
    await tunggu(2000);
  }
  return 'masih diproses';
}

async function mastery(token, email, target, jawaban, statement) {
  // Disusun ulang dari daftar sesi supaya aman diulang: run sebelumnya bisa
  // berhenti SETELAH sesi wawancara dibuka (gratis) tapi SEBELUM jawabannya
  // dikirim (berbayar) — sesi `draft` itu yang dilanjutkan, bukan dilewati.
  const ada = await panggil(token, 'GET', '/mastery/sessions');
  const daftar = Array.isArray(ada) ? ada : (ada?.data ?? []);
  const hasil = [];

  let wawancara = daftar.find((x) => x.kind === 'interview' && x.target === target);
  if (!wawancara)
    wawancara = await panggil(token, 'POST', '/mastery/interview', { body: { target } });
  if (wawancara.status === 'draft') {
    await panggil(token, 'POST', `/mastery/interview/${wawancara.id}/submit`, {
      body: { answers: jawaban },
      kunci: `demo-tur:${email}:wawancara:${target}`,
    });
    hasil.push(`wawancara ${target} dikirim`);
  } else hasil.push(`wawancara ${target} sudah ${wawancara.status}`);

  if (statement && !daftar.some((x) => x.kind === 'statement' && x.target === target)) {
    await panggil(token, 'POST', '/mastery/statement', {
      body: { target, text: statement },
      kunci: `demo-tur:${email}:statement:${target}`,
    });
    hasil.push('personal statement dikirim');
  }
  return hasil.join(', ');
}

const PROFIL_NADIA = {
  nama: 'Nadia Putri',
  headline: 'Mahasiswa Statistika tingkat akhir | Analisis data dengan Python & SQL',
  ringkasan:
    'Mahasiswa Statistika semester 7 yang terbiasa membersihkan dan menganalisis data survei. Mencari magang data analyst untuk menerapkan Python, SQL, dan visualisasi data pada masalah bisnis nyata.',
  kontak: { email: 'demo@strive.demo', linkedin: 'linkedin.com/in/nadia-demo' },
  pengalaman: [
    {
      posisi: 'Asisten Riset',
      perusahaan: 'Laboratorium Statistika Sosial',
      mulai: '2025-08',
      deskripsi:
        'Membersihkan data survei 1.200 responden dengan Python dan menyusun dasbor ringkasan yang dipakai dosen untuk tiga makalah.',
    },
    {
      posisi: 'Kepala Divisi Media',
      perusahaan: 'Himpunan Mahasiswa Statistika',
      mulai: '2024-09',
      selesai: '2025-08',
      deskripsi:
        'Menaikkan pengikut Instagram himpunan 40% dalam 3 bulan lewat seri konten edukasi mingguan.',
    },
  ],
  pendidikan: [
    { gelar: 'S1', institusi: 'Universitas Padjadjaran', jurusan: 'Statistika', mulai: '2023' },
  ],
  keterampilan: ['Python', 'SQL', 'Excel', 'Tableau', 'Analisis regresi', 'Komunikasi'],
};

const JAWABAN_LPDP = [
  'Saya ingin melanjutkan studi magister statistika terapan karena selama menjadi asisten riset saya melihat banyak kebijakan daerah dibuat tanpa data yang memadai. Saya ingin pulang membawa kemampuan analisis yang bisa langsung dipakai pemerintah daerah.',
  'Kontribusi saya setelah lulus adalah membantu Bappeda di provinsi asal saya membangun dasbor indikator kemiskinan yang diperbarui tiap bulan, bukan tiap tahun, supaya bantuan sosial lebih tepat sasaran.',
  'Kegagalan terbesar saya adalah ketika survei pertama yang saya rancang menghasilkan data yang bias karena pertanyaannya mengarahkan. Saya belajar menguji kuesioner dengan uji coba kecil sebelum turun lapangan.',
  'Saya memilih kampus tujuan karena memiliki pusat studi kebijakan berbasis data dan dosen yang meneliti statistik area kecil, topik yang paling relevan dengan rencana tesis saya.',
  'Sebagai pemimpin, saya pernah mengoordinasikan 12 relawan untuk pendataan UMKM di desa. Saya membagi tugas berdasarkan kekuatan masing-masing dan memastikan setiap orang tahu tujuan akhirnya.',
];

const STATEMENT =
  'Ketika ibu saya kesulitan mendaftarkan usaha kecilnya untuk bantuan pemerintah karena datanya tidak tercatat, saya menyadari bahwa data bukan sekadar angka, melainkan pintu akses. Pengalaman itu membawa saya memilih Statistika dan menjadi asisten riset yang menangani survei kesejahteraan 1.200 rumah tangga. ' +
  'Di sana saya belajar bahwa analisis yang baik dimulai dari pertanyaan yang tepat dan pengumpulan data yang jujur. Saya ingin melanjutkan studi magister untuk mendalami statistik area kecil, sehingga kelak dapat membantu pemerintah daerah memetakan kebutuhan warganya sampai tingkat desa. ' +
  'Setelah lulus, saya berkomitmen kembali ke daerah asal dan membangun sistem pemantauan indikator sosial yang terbuka untuk publik.';

async function main() {
  log(`API: ${API}`);
  const bab1 = path.join(root, 'apps', 'web', 'e2e', 'berkas', 'bab1.pdf');

  // ── Akun utama: semua fitur ──
  const email = 'demo@strive.demo';
  log(`${email}`);
  const t = await masuk(email).catch((e) => {
    throw new Error(
      `login ${email} gagal di ${API}: ${e.message}. Sudah menjalankan pnpm seed:demo?`,
    );
  });
  const items = await panggil(t, 'GET', '/store/items').then((x) =>
    Array.isArray(x) ? x : (x.data ?? x.items),
  );
  await langkah('top-up Skripsi', () => topUp(t, email, 'skripsi'));
  await langkah('top-up Reguler', () => topUp(t, email, 'reguler', 2));
  // Fitur AI dulu, belanja belakangan: Mastery (800 koin) gagal
  // INSUFFICIENT_COINS kalau saldo sudah habis untuk store.
  await langkah('Mastery LPDP', () => mastery(t, email, 'lpdp', JAWABAN_LPDP, STATEMENT));

  await langkah('prompt lab #1', () =>
    promptLab(t, email, 1, {
      role: 'Kamu dosen pembimbing metodologi yang teliti',
      context:
        'Saya mahasiswa Statistika semester 7 menyusun skripsi tentang durasi tidur dan IPK.',
      task: 'Periksa apakah rumusan masalah saya bisa diukur dan beri saran perbaikan.',
      format: 'Tiga poin bernomor, masing-masing satu kalimat.',
      constraints: 'Maksimal 120 kata, bahasa Indonesia formal.',
    }),
  );
  await langkah('prompt lab #2', () =>
    promptLab(t, email, 2, {
      role: 'Kamu rekruter HR di perusahaan teknologi',
      context: 'Saya melamar magang data analyst.',
      task: 'Ajukan lima pertanyaan wawancara perilaku yang paling mungkin muncul.',
      format: 'Daftar bernomor.',
      constraints: 'Tanpa pengantar dan penutup.',
    }),
  );
  await langkah('CV ATS', () => cv(t, email, PROFIL_NADIA, 'Data Analyst Intern'));
  await langkah('beli pustaka prompt', () => beli(t, email, items, 'prompt-revisi-skripsi'));
  await langkah('beli template CV', () => beli(t, email, items, 'aset-cv-ats'));
  await langkah('beli template Notion', () => beli(t, email, items, 'template-notion-skripsi'));
  await langkah('scan bab 1', () => scan(t, email, bab1, 'Bab-1-Pendahuluan.pdf'));

  // ── Beberapa akun lain, supaya admin melihat lebih dari satu pembeli ──
  const lain = [
    ['student1@strive.demo', 'reguler', ['prompt-riset-literatur', 'aset-slide-sidang'], true],
    [
      'student10@strive.demo',
      'skripsi',
      ['template-sheet-keuangan', 'prompt-wawancara-kerja'],
      true,
    ],
    ['student20@strive.demo', 'starter', ['template-notion-magang'], false],
    ['student11@strive.demo', 'reguler', ['aset-cv-ats'], false],
    ['student2@strive.demo', 'skripsi', [], true],
  ];
  for (const [e, paket, beliItem, pakaiScan] of lain) {
    log(e);
    const tk = await masuk(e);
    await langkah(`top-up ${paket}`, () => topUp(tk, e, paket));
    for (const s of beliItem) await langkah(`beli ${s}`, () => beli(tk, e, items, s));
    if (pakaiScan) await langkah('scan', () => scan(tk, e, bab1, 'Draf-Skripsi.pdf'));
  }

  log(gagal === 0 ? 'selesai tanpa galat' : `selesai dengan ${gagal} langkah gagal`);
  process.exit(gagal === 0 ? 0 : 1);
}

main().catch((e) => {
  console.error('[demo:tur]', e.message);
  process.exit(1);
});
