import Link from 'next/link';

/**
 * 404 milik aplikasi. Tanpa berkas ini Next menampilkan halaman bawaannya:
 * berbahasa Inggris, hitam di mode gelap OS, dan tanpa jalan kembali.
 */
export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-[70vh] w-full max-w-sm flex-col items-center justify-center gap-3 px-6 text-center">
      <p className="font-mono text-label uppercase text-muted-foreground">404</p>
      <h1 className="font-display text-title text-foreground">Halaman tidak ditemukan</h1>
      <p className="text-body text-foreground/80">
        Tautannya mungkin salah ketik, atau halamannya sudah dipindah.
      </p>
      <Link
        href="/hub"
        className="mt-2 inline-flex min-h-11 items-center rounded-ctl bg-primary px-6 font-medium text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      >
        Kembali ke Hub
      </Link>
    </main>
  );
}
