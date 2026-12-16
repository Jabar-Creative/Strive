import type { Metadata } from 'next';

// Halamannya client component, jadi judul tab dipasang lewat layout segmen.
export const metadata: Metadata = { title: 'Reset password' };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
