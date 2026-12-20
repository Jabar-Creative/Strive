/**
 * Mode warna — audit mode gelap 20 Des 2026.
 *
 * Token gelap sudah ada sejak F-06 (`.dark` di app/globals.css), tapi tidak
 * satu pun kode pernah memasang `.dark` di <html>: mode gelap hanya hidup di
 * /_kit dan /_specimen. Sekarang:
 *
 * - bawaannya `sistem` (ikut `prefers-color-scheme`), bisa dipatok `terang`
 *   atau `gelap` lewat saklar, disimpan di localStorage — preferensi
 *   tampilan per perangkat, bukan data akun, jadi tidak ke server;
 * - kelasnya dipasang oleh SKRIP SEBARIS di <head> sebelum halaman dilukis,
 *   supaya pengguna mode gelap tidak melihat kilatan putih tiap navigasi.
 *   Itu satu-satunya alasan skrip ini tidak ditulis sebagai efek React.
 */
export type Tema = 'sistem' | 'terang' | 'gelap';

export const KUNCI_TEMA = 'strive-tema';

export const URUTAN_TEMA: readonly Tema[] = ['sistem', 'terang', 'gelap'];

export const LABEL_TEMA: Record<Tema, string> = {
  sistem: 'Ikuti sistem',
  terang: 'Terang',
  gelap: 'Gelap',
};

export function bacaTema(nilai: string | null | undefined): Tema {
  return nilai === 'terang' || nilai === 'gelap' ? nilai : 'sistem';
}

/** Apakah `.dark` harus terpasang untuk pilihan ini dan preferensi sistem ini. */
export function pakaiGelap(tema: Tema, sistemGelap: boolean): boolean {
  return tema === 'gelap' || (tema === 'sistem' && sistemGelap);
}

/**
 * Skrip untuk <head>. Ditulis sebagai string karena ia harus berjalan
 * SEBELUM React hidrasi. Dijaga sekecil mungkin dan tanpa dependensi;
 * localStorage yang diblokir (mode privat Safari lama) jatuh ke `sistem`.
 */
export const SKRIP_TEMA = `(function(){try{var t=localStorage.getItem('${KUNCI_TEMA}');var m=window.matchMedia('(prefers-color-scheme: dark)');var g=t==='gelap'||(t!=='terang'&&m.matches);document.documentElement.classList.toggle('dark',g);}catch(e){}})();`;
