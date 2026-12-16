import { Nav } from '@/components/nav';

const LINKS = [
  { href: '/login', label: 'Masuk' },
  { href: '/register', label: 'Daftar' },
] as const;

/**
 * Layout (auth). Tanpa shell aplikasi — layar publik.
 * Reset dan Verifikasi sengaja tidak di navigasi: keduanya dicapai lewat
 * tautan di form atau email, bukan tujuan yang dipilih pengunjung.
 */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main>
      <Nav links={LINKS} />
      {children}
    </main>
  );
}
