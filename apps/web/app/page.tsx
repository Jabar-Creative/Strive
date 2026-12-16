import { redirect } from 'next/navigation';

/**
 * `/` — pintu masuk. Dulu halaman ini peta rute pengembang (sekarang
 * `/_peta`), dan itu yang pertama dilihat pengunjung situs demo.
 * /login sendiri meneruskan ke /hub kalau sesi sudah ada.
 */
export default function IndexPage() {
  redirect('/login');
}
