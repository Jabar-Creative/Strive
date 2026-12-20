import Link from 'next/link';

/**
 * 404 milik aplikasi. Tanpa berkas ini Next menampilkan halaman bawaannya:
 * berbahasa Inggris, hitam di mode gelap OS, dan tanpa jalan kembali.
 * Revamp "Saku": dua jalan keluar, karena tamu tanpa akun tidak bisa masuk
 * ke Beranda.
 */
export default function NotFound() {
  return (
    <main
      id="konten"
      className="mx-auto flex min-h-[80vh] w-full max-w-md flex-col items-center justify-center gap-3 px-6 text-center"
    >
      <p className="font-num text-6xl font-extrabold tracking-tight text-ink-900">404</p>
      <h1 className="text-2xl font-bold text-ink-900">Halaman tidak ditemukan</h1>
      <p className="text-ink-500">Tautannya mungkin salah ketik, atau halamannya sudah dipindah.</p>
      <div className="mt-3 flex flex-wrap justify-center gap-2">
        <Link
          href="/hub"
          className="inline-flex min-h-12 items-center rounded-full bg-brand px-6 font-semibold text-on-brand transition-colors hover:bg-brand/85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          Ke Beranda
        </Link>
        <Link
          href="/"
          className="inline-flex min-h-12 items-center rounded-full bg-surface px-6 font-semibold ring-1 ring-inset ring-ink-900 hover:bg-paper focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          Halaman depan
        </Link>
      </div>
    </main>
  );
}
