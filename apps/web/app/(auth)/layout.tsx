import Link from 'next/link';

import { SaklarTema } from '@/components/saklar-tema';

/**
 * Layout (auth). Layar publik tanpa kerangka aplikasi — revamp "Saku":
 * logo kembali ke halaman depan, bukan dua tab Masuk/Daftar. Perpindahan
 * Masuk ↔ Daftar ada di dalam form masing-masing.
 */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-background">
      <header className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 lg:px-8">
        <Link
          href="/"
          className="flex min-h-11 items-center text-2xl font-extrabold tracking-tight text-ink-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          Strive
        </Link>
        <SaklarTema />
      </header>
      <main id="konten">{children}</main>
    </div>
  );
}
