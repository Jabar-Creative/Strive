'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';

import { Button } from '@strive/ui';
import { Card, CardContent, CardDescription, CardHeader } from '@strive/ui';

import { apiBase } from '@/lib/api-base';
import { createApiClient } from '@/lib/api-client';
import { authClient } from '@/lib/auth-client';
import { berandaUntukPeran } from '@/lib/console-guard';
import { validateLogin, type LoginErrors } from '@/lib/auth-forms';

/**
 * Layar masuk (A-03). PRD §7 E1 + §10.3.
 *
 * Sesi berupa cookie httpOnly: setelah berhasil, TIDAK ada token yang perlu
 * disimpan JavaScript — reload halaman tetap terautentikasi (AC A-03).
 */
export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<LoginErrors>({});
  const [gagal, setGagal] = useState<string | null>(null);
  const [mengirim, setMengirim] = useState(false);

  // Sudah punya sesi? Layar masuk tidak untuk dia — AC "refresh halaman tidak
  // melempar keluar": pengguna yang sudah masuk DIARAHKAN ke depan, bukan
  // diminta kredensial ulang.
  const api = useMemo(() => createApiClient({ baseUrl: apiBase() }), []);
  const { data: sesi } = authClient.useSession();

  // Tujuan pertama menurut PERAN dari server (GET /me), bukan dari sesi
  // Better-Auth yang tidak memuat `role`. Superadmin dilarang di rute
  // student, jadi /hub baginya hanya layar FORBIDDEN_ROLE. /me gagal →
  // /hub: benar untuk mayoritas, dan API tetap penjaganya.
  const masukKeBeranda = useCallback(async () => {
    const peran = await api.getMe().then(
      (me) => me.role,
      () => undefined,
    );
    router.replace(berandaUntukPeran(peran));
  }, [api, router]);

  useEffect(() => {
    if (sesi) void masukKeBeranda();
  }, [sesi, masukKeBeranda]);

  async function kirim(e: React.FormEvent) {
    e.preventDefault();
    setGagal(null);
    const errors = validateLogin({ email, password });
    setErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setMengirim(true);
    // Cabang pada `code`, bukan `message` — kode adalah kontrak (PRD §10.1).
    const hasil = await authClient.signIn.email({ email, password });
    setMengirim(false);
    if (hasil.error) {
      setGagal(pesanGagal(hasil.error.code ?? null));
      return;
    }
    await masukKeBeranda();
  }

  return (
    <section className="mx-auto w-full max-w-md px-4 py-8 sm:py-14">
      <Card>
        <CardHeader>
          <h1 className="text-[28px] font-extrabold leading-tight tracking-tight text-ink-900">
            Masuk
          </h1>
          <CardDescription>Lanjutkan streak dan misi harianmu.</CardDescription>
        </CardHeader>
        <CardContent>
          <form className="grid gap-4" noValidate onSubmit={kirim}>
            <div className="grid gap-2">
              <label className="text-sm font-medium" htmlFor="email">
                Email
              </label>
              <input
                autoComplete="email"
                className="h-12 rounded-2xl border border-input bg-surface px-4 text-base outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                id="email"
                onChange={(e) => setEmail(e.target.value)}
                type="email"
                value={email}
              />
              {errors['email'] && (
                <p className="text-sm text-destructive" role="alert">
                  {errors['email']}
                </p>
              )}
            </div>

            <div className="grid gap-2">
              <label className="text-sm font-medium" htmlFor="password">
                Password
              </label>
              <input
                autoComplete="current-password"
                className="h-12 rounded-2xl border border-input bg-surface px-4 text-base outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                id="password"
                onChange={(e) => setPassword(e.target.value)}
                type="password"
                value={password}
              />
              {errors['password'] && (
                <p className="text-sm text-destructive" role="alert">
                  {errors['password']}
                </p>
              )}
            </div>

            {gagal && (
              <p
                className="rounded-2xl bg-destructive/10 px-4 py-3 text-sm text-destructive"
                role="alert"
              >
                {gagal}
              </p>
            )}

            <p className="sr-only" role="status">
              {mengirim ? 'Memeriksa email dan password…' : ''}
            </p>
            <Button disabled={mengirim} type="submit">
              {mengirim ? 'Memeriksa…' : 'Masuk'}
            </Button>

            <p className="text-center text-sm text-muted-foreground">
              Belum punya akun?{' '}
              <Link
                className="inline-flex min-h-11 items-center font-semibold text-primary underline-offset-4 hover:underline"
                href="/register"
              >
                Daftar
              </Link>
            </p>
            <p className="text-center text-sm text-muted-foreground">
              <Link
                className="inline-flex min-h-11 items-center underline-offset-4 hover:underline"
                href="/reset"
              >
                Lupa password?
              </Link>
            </p>
            <p className="text-center text-sm text-muted-foreground">
              <Link
                className="inline-flex min-h-11 items-center underline-offset-4 hover:underline"
                href="/docs"
              >
                Panduan cara pakai
              </Link>
            </p>
          </form>
        </CardContent>
      </Card>
    </section>
  );
}

/** Peta kode error kontrak → bahasa manusia. `message` server tidak dipakai. */
function pesanGagal(code: string | null): string {
  if (code === 'INVALID_EMAIL_OR_PASSWORD' || code === 'INVALID_PASSWORD') {
    return 'Email atau password salah.';
  }
  if (code === 'EMAIL_NOT_VERIFIED') {
    return 'Email belum diverifikasi. Cek kotak masukmu atau buka /verify.';
  }
  return 'Gagal masuk. Coba lagi sebentar.';
}
