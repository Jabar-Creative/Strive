import { randomInt } from 'node:crypto';

/**
 * Bank soal wawancara STATIS — PRD §7 E12 `MT-2`: minimal 30 pertanyaan
 * untuk 3 program target. Dua belas per program (36).
 *
 * Statis, bukan dibuat LLM: `MT-3` menetapkan satu putaran tanya-jawab tanpa
 * pertanyaan adaptif, dan pertanyaan yang sama untuk semua orang adalah yang
 * membuat latihan ini bisa dibandingkan dari waktu ke waktu.
 *
 * Bahasa mengikuti kebiasaan wawancaranya: Chevening dan Fulbright dalam
 * bahasa Inggris, LPDP dalam bahasa Indonesia.
 */
export const PROGRAM = ['chevening', 'lpdp', 'fulbright'] as const;
export type Program = (typeof PROGRAM)[number];

/** `MT-3`: lima pertanyaan per sesi. */
export const PERTANYAAN_PER_SESI = 5;

export const BANK_SOAL: Readonly<Record<Program, readonly string[]>> = {
  chevening: [
    'Tell us about a time you led a group through a difficult situation. What did you do, and what changed because of it?',
    'Chevening looks for future leaders. Describe a decision you made that others initially disagreed with.',
    'How have you built and used a professional network to achieve something you could not have achieved alone?',
    'Why do you want to study in the United Kingdom rather than in another country?',
    'Explain how your three chosen UK courses connect to your career plan.',
    'What do you plan to do in the first two years after returning home?',
    'Describe the long-term change you want to make in your sector, and how you will measure it.',
    'Give an example of how you influenced a policy, process, or practice at your workplace or community.',
    'What is the biggest challenge facing your field in your country, and what is your role in addressing it?',
    'Tell us about a professional failure and what you learned from it.',
    'How will you contribute to the Chevening community and maintain links with the UK after your studies?',
    'Which UK organisation or person would you most like to meet during your scholarship, and why?',
  ],
  lpdp: [
    'Ceritakan latar belakang Anda dan alasan memilih bidang studi ini.',
    'Apa kontribusi konkret yang akan Anda berikan untuk Indonesia setelah lulus?',
    'Mengapa Anda memilih kampus dan negara tujuan tersebut, bukan yang lain?',
    'Jelaskan rencana studi Anda: mata kuliah, riset, dan target selama masa studi.',
    'Ceritakan pengalaman organisasi atau kepemimpinan yang paling berpengaruh bagi Anda.',
    'Bagaimana Anda memaknai nasionalisme sebagai penerima beasiswa yang dibiayai negara?',
    'Apa rencana Anda jika di tengah studi menghadapi kesulitan akademik atau finansial?',
    'Sebutkan satu masalah di daerah atau bidang Anda dan bagaimana ilmu yang Anda pelajari akan menyelesaikannya.',
    'Apa yang akan Anda lakukan dalam lima tahun pertama setelah kembali ke Indonesia?',
    'Ceritakan kegagalan terbesar Anda dan apa yang Anda pelajari darinya.',
    'Bagaimana Anda akan menjaga komitmen kembali dan mengabdi di Indonesia?',
    'Mengapa LPDP harus memilih Anda dibandingkan kandidat lain dengan prestasi serupa?',
  ],
  fulbright: [
    'Fulbright is a cultural exchange program. How will you share your culture with Americans during your studies?',
    'Why is studying in the United States important for your academic and professional goals?',
    'Describe your proposed field of study and why you chose these universities.',
    'Tell us about an experience working with people from very different backgrounds.',
    'How will you act as an informal ambassador for your country while in the US?',
    'What will you bring back from the US to your home institution or community?',
    'Describe a research question or project you want to pursue, and why it matters.',
    'How have your previous studies or work prepared you for graduate study in the US?',
    'Tell us about a time you adapted to an unfamiliar environment. What helped you succeed?',
    'Where do you see yourself ten years after completing your Fulbright program?',
    'How do you plan to stay engaged with the Fulbright alumni network after you return?',
    'What do you expect will be the most challenging part of living in the US, and how will you handle it?',
  ],
};

/**
 * Lima pertanyaan berbeda, acak per sesi. Acak (bukan lima pertama) supaya
 * latihan ulang tidak selalu menampilkan soal yang sama; `randomInt` dari
 * `node:crypto` karena `Math.random` tidak perlu dipertimbangkan sama sekali
 * di repo yang punya jalur uang.
 */
export function pilihPertanyaan(program: Program, jumlah = PERTANYAAN_PER_SESI): string[] {
  const kolam = [...BANK_SOAL[program]];
  for (let i = kolam.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [kolam[i], kolam[j]] = [kolam[j]!, kolam[i]!];
  }
  return kolam.slice(0, jumlah);
}

export function programSah(x: unknown): x is Program {
  return typeof x === 'string' && (PROGRAM as readonly string[]).includes(x);
}
