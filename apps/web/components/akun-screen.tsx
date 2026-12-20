'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useId, useState, type ReactNode } from 'react';

import {
  LABEL_PERAN,
  NAMA_MAKS,
  patchProfil,
  pesanGagalPassword,
  pesanGagalProfil,
  pilihanZona,
  validasiGantiPassword,
  validasiNama,
  type GantiPasswordErrors,
  type ProfilSaya,
} from '@/lib/akun';
import { ApiError, createApiClient } from '@/lib/api-client';
import { apiBase } from '@/lib/api-base';
import { authClient } from '@/lib/auth-client';
import { LABEL_TEMA, URUTAN_TEMA, type Tema } from '@/lib/tema';
import { useTema } from '@/lib/use-tema';

import { Ikon, type NamaIkon } from './ikon';
import { KARTU, KepalaHalaman, TOMBOL_KEDUA, TOMBOL_UTAMA, WADAH_SEMPIT } from './kepala-halaman';

const api = createApiClient({ baseUrl: apiBase() });

const INPUT =
  'h-12 w-full rounded-ctl border border-input bg-background px-3 text-[15px] text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:opacity-60';

const IKON_TEMA: Record<Tema, NamaIkon> = { sistem: 'layar', terang: 'matahari', gelap: 'bulan' };

/**
 * Halaman Akun (/akun) — satu tempat untuk profil, mode warna, password,
 * dan keluar, untuk SEMUA peran yang sudah masuk (20 Des 2026).
 *
 * Tidak ada endpoint baru: `GET/PATCH /me` (A-05) dan endpoint Better-Auth
 * yang sudah ada. Mode warna tetap preferensi per perangkat (localStorage,
 * lihat lib/tema.ts), bukan data akun — itu dikatakan apa adanya di layar.
 */
export function AkunScreen() {
  const [profil, setProfil] = useState<ProfilSaya | null>(null);
  const [gagalMuat, setGagalMuat] = useState(false);
  const router = useRouter();

  useEffect(() => {
    const ctrl = new AbortController();
    api
      .getProfilSaya({ signal: ctrl.signal })
      .then(setProfil)
      .catch((e: unknown) => {
        if (ctrl.signal.aborted) return;
        if (e instanceof ApiError && e.code === 'UNAUTHENTICATED') {
          router.replace('/login');
          return;
        }
        setGagalMuat(true);
      });
    return () => ctrl.abort();
  }, [router]);

  return (
    <div className={WADAH_SEMPIT} data-testid="layar-akun">
      <KepalaHalaman judul="Akun" sub="Profil, tampilan, keamanan, dan keluar." />

      {gagalMuat ? (
        <p
          className="rounded-2xl bg-destructive/10 px-4 py-3 text-sm text-destructive"
          role="alert"
        >
          Profil belum bisa dimuat. Muat ulang halaman sebentar lagi. Mode warna dan tombol keluar
          di bawah tetap bisa dipakai.
        </p>
      ) : null}

      {profil ? <BagianProfil profil={profil} onTersimpan={setProfil} /> : null}
      {!profil && !gagalMuat ? (
        <div className={`${KARTU} h-48 animate-pulse`} aria-busy="true">
          <span className="sr-only">Memuat profil…</span>
        </div>
      ) : null}

      <BagianTampilan />
      <BagianPassword />
      <BagianKeluar />
    </div>
  );
}

function Bagian({
  judul,
  sub,
  ikon,
  children,
  testid,
}: {
  judul: string;
  sub?: string;
  ikon: NamaIkon;
  children: ReactNode;
  testid: string;
}) {
  const id = useId();
  return (
    <section aria-labelledby={id} className={KARTU} data-testid={testid}>
      <div className="mb-4 flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-lime-300 text-on-lime">
          <Ikon nama={ikon} />
        </span>
        <div className="min-w-0">
          <h2 id={id} className="text-lg font-bold leading-tight text-ink-900">
            {judul}
          </h2>
          {sub ? <p className="mt-0.5 text-sm text-ink-500">{sub}</p> : null}
        </div>
      </div>
      {children}
    </section>
  );
}

function Pesan({ jenis, children }: { jenis: 'ok' | 'gagal'; children: ReactNode }) {
  return jenis === 'ok' ? (
    <p className="rounded-2xl bg-success/10 px-4 py-3 text-sm text-success" role="status">
      {children}
    </p>
  ) : (
    <p className="rounded-2xl bg-destructive/10 px-4 py-3 text-sm text-destructive" role="alert">
      {children}
    </p>
  );
}

function BagianProfil({
  profil,
  onTersimpan,
}: {
  profil: ProfilSaya;
  onTersimpan: (p: ProfilSaya) => void;
}) {
  const [nama, setNama] = useState(profil.display_name);
  const [zona, setZona] = useState(profil.timezone);
  const [galatNama, setGalatNama] = useState<string | null>(null);
  const [hasil, setHasil] = useState<{ jenis: 'ok' | 'gagal'; teks: string } | null>(null);
  const [menyimpan, setMenyimpan] = useState(false);

  const patch = patchProfil(profil, { display_name: nama, timezone: zona });

  async function simpan(e: React.FormEvent) {
    e.preventDefault();
    setHasil(null);
    const galat = validasiNama(nama);
    setGalatNama(galat);
    if (galat || !patch || menyimpan) return;
    setMenyimpan(true);
    try {
      const baru = await api.updateProfilSaya(patch);
      onTersimpan(baru);
      setNama(baru.display_name);
      setZona(baru.timezone);
      setHasil({ jenis: 'ok', teks: 'Profil tersimpan.' });
    } catch (err) {
      setHasil({
        jenis: 'gagal',
        teks: pesanGagalProfil(err instanceof ApiError ? err.code : null),
      });
    } finally {
      setMenyimpan(false);
    }
  }

  return (
    <Bagian judul="Profil" ikon="orang" testid="akun-profil">
      <dl className="mb-5 grid gap-3 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-ink-500">Email</dt>
          <dd className="mt-0.5 flex flex-wrap items-center gap-2 break-all font-medium text-ink-900">
            {profil.email}
            <span
              className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                profil.email_verified
                  ? 'bg-success/10 text-success'
                  : 'bg-paper text-ink-500 ring-1 ring-line'
              }`}
            >
              {profil.email_verified ? 'Terverifikasi' : 'Belum diverifikasi'}
            </span>
          </dd>
        </div>
        <div>
          <dt className="text-ink-500">Peran</dt>
          <dd className="mt-0.5 font-medium text-ink-900" data-testid="akun-peran">
            {LABEL_PERAN[profil.role] ?? profil.role}
          </dd>
        </div>
      </dl>

      <form className="grid gap-4" noValidate onSubmit={simpan}>
        <div className="grid gap-2">
          <label className="text-sm font-medium" htmlFor="akun-nama">
            Nama tampilan
          </label>
          <input
            id="akun-nama"
            className={INPUT}
            autoComplete="name"
            maxLength={NAMA_MAKS}
            value={nama}
            onChange={(e) => setNama(e.target.value)}
            aria-invalid={galatNama ? true : undefined}
          />
          {galatNama ? (
            <p className="text-sm text-destructive" role="alert">
              {galatNama}
            </p>
          ) : (
            <p className="text-xs text-ink-500">Tampil di squad dan papan peringkat.</p>
          )}
        </div>

        <div className="grid gap-2">
          <label className="text-sm font-medium" htmlFor="akun-zona">
            Zona waktu
          </label>
          <select
            id="akun-zona"
            className={INPUT}
            value={zona}
            onChange={(e) => setZona(e.target.value)}
          >
            {pilihanZona(profil.timezone).map((z) => (
              <option key={z.nilai} value={z.nilai}>
                {z.label}
              </option>
            ))}
          </select>
          <p className="text-xs text-ink-500">
            Hari baru untuk streak, quest harian, dan kuota dihitung dari zona ini. Hari yang sudah
            tercatat tidak dihitung ulang.
          </p>
        </div>

        {hasil ? <Pesan jenis={hasil.jenis}>{hasil.teks}</Pesan> : null}

        <div>
          <button type="submit" className={TOMBOL_UTAMA} disabled={!patch || menyimpan}>
            {menyimpan ? 'Menyimpan…' : 'Simpan profil'}
          </button>
        </div>
      </form>
    </Bagian>
  );
}

function BagianTampilan() {
  const [tema, setTema] = useTema();
  return (
    <Bagian
      judul="Tampilan"
      sub="Disimpan di perangkat ini saja."
      ikon="bulan"
      testid="akun-tampilan"
    >
      <fieldset>
        <legend className="mb-2 text-sm font-medium">Mode warna</legend>
        <div className="grid gap-2 sm:grid-cols-3">
          {URUTAN_TEMA.map((t) => {
            const dipilih = tema === t;
            return (
              <label
                key={t}
                className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-card px-4 ring-1 transition-colors has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-primary ${
                  dipilih
                    ? 'bg-paper font-semibold text-ink-900 ring-ink-900'
                    : 'text-ink-500 ring-line hover:bg-paper hover:text-ink-900'
                }`}
              >
                <input
                  type="radio"
                  name="mode-warna"
                  value={t}
                  checked={dipilih}
                  onChange={() => setTema(t)}
                  className="sr-only"
                  data-testid={`tema-${t}`}
                />
                <span
                  className={`grid size-8 shrink-0 place-items-center rounded-full ${dipilih ? 'bg-lime-300 text-on-lime' : ''}`}
                >
                  <Ikon nama={IKON_TEMA[t]} />
                </span>
                {LABEL_TEMA[t]}
              </label>
            );
          })}
        </div>
        <p className="mt-2 text-xs text-ink-500">
          &ldquo;Ikuti sistem&rdquo; berganti otomatis mengikuti pengaturan terang/gelap
          perangkatmu.
        </p>
      </fieldset>
    </Bagian>
  );
}

const PASSWORD_KOSONG = { lama: '', baru: '', ulang: '' };

function BagianPassword() {
  const [form, setForm] = useState(PASSWORD_KOSONG);
  const [keluarkanLain, setKeluarkanLain] = useState(true);
  const [errors, setErrors] = useState<GantiPasswordErrors>({});
  const [hasil, setHasil] = useState<{ jenis: 'ok' | 'gagal'; teks: string } | null>(null);
  const [mengirim, setMengirim] = useState(false);

  const ubah = (f: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((s) => ({ ...s, [f]: e.target.value }));

  async function kirim(e: React.FormEvent) {
    e.preventDefault();
    setHasil(null);
    const galat = validasiGantiPassword(form);
    setErrors(galat);
    if (Object.keys(galat).length > 0 || mengirim) return;
    setMengirim(true);
    try {
      const r = await authClient.changePassword({
        currentPassword: form.lama,
        newPassword: form.baru,
        revokeOtherSessions: keluarkanLain,
      });
      if (r.error) {
        setHasil({ jenis: 'gagal', teks: pesanGagalPassword(r.error.code, r.error.status) });
        return;
      }
      setForm(PASSWORD_KOSONG);
      setHasil({
        jenis: 'ok',
        teks: keluarkanLain
          ? 'Password diganti. Perangkat lain sudah dikeluarkan.'
          : 'Password diganti.',
      });
    } catch {
      setHasil({ jenis: 'gagal', teks: pesanGagalPassword(null) });
    } finally {
      setMengirim(false);
    }
  }

  const kolom = (
    f: keyof typeof form,
    label: string,
    autoComplete: 'current-password' | 'new-password',
  ) => (
    <div className="grid gap-2">
      <label className="text-sm font-medium" htmlFor={`akun-pw-${f}`}>
        {label}
      </label>
      <input
        id={`akun-pw-${f}`}
        type="password"
        className={INPUT}
        autoComplete={autoComplete}
        value={form[f]}
        onChange={ubah(f)}
        aria-invalid={errors[f] ? true : undefined}
      />
      {errors[f] ? (
        <p className="text-sm text-destructive" role="alert">
          {errors[f]}
        </p>
      ) : null}
    </div>
  );

  return (
    <Bagian judul="Ganti password" ikon="gembok" testid="akun-password">
      <form className="grid gap-4" noValidate onSubmit={kirim}>
        {kolom('lama', 'Password sekarang', 'current-password')}
        {kolom('baru', 'Password baru', 'new-password')}
        {kolom('ulang', 'Ulangi password baru', 'new-password')}

        <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
          <input
            type="checkbox"
            className="size-5 accent-primary"
            checked={keluarkanLain}
            onChange={(e) => setKeluarkanLain(e.target.checked)}
          />
          Keluarkan akun ini dari perangkat lain
        </label>

        {hasil ? <Pesan jenis={hasil.jenis}>{hasil.teks}</Pesan> : null}

        <div>
          <button type="submit" className={TOMBOL_UTAMA} disabled={mengirim}>
            {mengirim ? 'Mengganti…' : 'Ganti password'}
          </button>
        </div>
      </form>
    </Bagian>
  );
}

function BagianKeluar() {
  const router = useRouter();
  const [proses, setProses] = useState<'ini' | 'lain' | null>(null);
  const [hasil, setHasil] = useState<{ jenis: 'ok' | 'gagal'; teks: string } | null>(null);

  /**
   * Better-Auth mencabut sesi dari COOKIE (jebakan sign-out di CLAUDE.md),
   * dan klien ini memakai cookie, jadi sesinya benar-benar dicabut. Galat
   * jaringan tetap memulangkan ke /login — sama dengan tombol Keluar lama.
   */
  async function keluar() {
    if (proses) return;
    setProses('ini');
    try {
      await authClient.signOut();
    } finally {
      router.replace('/login');
      router.refresh();
    }
  }

  async function keluarLain() {
    if (proses) return;
    setProses('lain');
    setHasil(null);
    try {
      const r = await authClient.revokeOtherSessions();
      setHasil(
        r.error
          ? { jenis: 'gagal', teks: 'Belum berhasil. Coba lagi sebentar lagi.' }
          : { jenis: 'ok', teks: 'Semua perangkat lain sudah dikeluarkan.' },
      );
    } catch {
      setHasil({ jenis: 'gagal', teks: 'Belum berhasil. Coba lagi sebentar lagi.' });
    } finally {
      setProses(null);
    }
  }

  return (
    <Bagian
      judul="Keluar"
      sub="Pakai ini di perangkat bersama atau kalau merasa ada yang masuk tanpa izin."
      ikon="keluar"
      testid="akun-keluar"
    >
      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          className={TOMBOL_UTAMA}
          onClick={keluar}
          disabled={proses !== null}
          data-testid="tombol-keluar"
        >
          {proses === 'ini' ? 'Keluar…' : 'Keluar dari perangkat ini'}
        </button>
        <button
          type="button"
          className={TOMBOL_KEDUA}
          onClick={keluarLain}
          disabled={proses !== null}
        >
          {proses === 'lain' ? 'Memproses…' : 'Keluar dari perangkat lain'}
        </button>
      </div>
      {hasil ? (
        <div className="mt-4">
          <Pesan jenis={hasil.jenis}>{hasil.teks}</Pesan>
        </div>
      ) : null}
    </Bagian>
  );
}
