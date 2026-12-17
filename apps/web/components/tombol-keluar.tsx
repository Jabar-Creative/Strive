'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { authClient } from '@/lib/auth-client';

/**
 * Tombol "Keluar" — API `POST /auth/sign-out` sudah ada sejak A-01, tapi
 * tidak satu pun layar memanggilnya: pengguna di perangkat bersama tidak
 * punya cara keluar (temuan QA demo Railway, 15 Des 2026).
 *
 * Better-Auth mencabut sesi dari COOKIE (lihat jebakan sign-out di
 * CLAUDE.md), dan klien auth ini memakai cookie, jadi sesinya benar-benar
 * dicabut — bukan sekadar layar yang berpindah. Galat jaringan tetap
 * memulangkan ke /login: cookie yang mungkin masih hidup akan ditolak lagi
 * oleh tombol yang sama, bukan disembunyikan.
 */
export function TombolKeluar() {
  const router = useRouter();
  const [keluar, setKeluar] = useState(false);

  async function tekan() {
    if (keluar) return;
    setKeluar(true);
    try {
      await authClient.signOut();
    } finally {
      router.replace('/login');
      router.refresh();
    }
  }

  return (
    <button
      type="button"
      onClick={tekan}
      disabled={keluar}
      className="inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-sm font-medium text-ink-500 hover:bg-surface hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-50"
      data-testid="tombol-keluar"
    >
      {keluar ? 'Keluar…' : 'Keluar'}
    </button>
  );
}
