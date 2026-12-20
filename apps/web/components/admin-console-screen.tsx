'use client';

import { useEffect, useMemo, useState } from 'react';

import {
  type AdminOverview,
  LABEL_AKSI,
  LABEL_STATUS,
  formatAngka,
  formatRupiah,
  formatWaktu,
  labelTanggal,
} from '@/lib/admin-console';
import { apiBase } from '@/lib/api-base';
import { createApiClient } from '@/lib/api-client';

import { Ikon } from './ikon';

const KARTU = 'rounded-card bg-surface p-4 ring-1 ring-line lg:p-5';
const WADAH = 'mx-auto flex w-full max-w-6xl flex-col gap-5 px-4 pb-8 pt-5 lg:px-8 lg:pt-8';

/**
 * Konsol superadmin read-only — pengganti sementara Retool di site demo
 * (`SA-04` terblokir lisensi). Hanya membaca `GET /admin/overview`; tidak ada
 * satu pun tombol yang mengubah data. Superadmin yang perlu mengubah peran
 * atau harga tetap memakai endpoint resminya.
 */
export function AdminConsoleScreen() {
  const api = useMemo(() => createApiClient({ baseUrl: apiBase() }), []);
  const [data, setData] = useState<AdminOverview | null>(null);
  const [gagal, setGagal] = useState(false);

  useEffect(() => {
    const batal = new AbortController();
    api
      .getAdminOverview({ signal: batal.signal })
      .then(setData)
      .catch((e: unknown) => {
        if (e instanceof DOMException && e.name === 'AbortError') return;
        setGagal(true);
      });
    return () => batal.abort();
  }, [api]);

  if (gagal) {
    return (
      <section className={WADAH}>
        <div className={`${KARTU} text-sm`}>
          Ringkasan admin tidak bisa dimuat. Muat ulang halaman.
        </div>
      </section>
    );
  }
  if (!data) {
    return (
      <div className={`${WADAH} text-sm text-ink-500`} aria-busy="true">
        Memuat ringkasan…
      </div>
    );
  }

  const r = data.ringkasan;
  const angka: Array<[string, string, string]> = [
    ['Pengguna aktif', formatAngka(r.pengguna), `${r.student} student · ${r.mentor} mentor`],
    [
      'Belajar hari ini',
      formatAngka(r.aktif_hari_ini),
      `${formatAngka(r.attempt_hari_ini)} lesson selesai`,
    ],
    ['Aktif 7 hari', formatAngka(r.aktif_7_hari), `dari ${formatAngka(r.student)} student`],
    ['Pendapatan top-up', formatRupiah(r.pendapatan_idr), `${r.order_lunas} order lunas`],
    ['Koin beredar', formatAngka(r.koin_beredar), 'jumlah saldo semua pengguna'],
    ['Scan & AI', `${r.scan_selesai} · ${r.ai_job_selesai}`, 'scan selesai · job AI selesai'],
  ];

  return (
    <section className={WADAH} data-testid="konsol-admin">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-[28px] font-extrabold leading-tight tracking-tight text-ink-900 lg:text-[34px]">
            Konsol superadmin
          </h1>
          <p className="mt-1 max-w-prose text-[15px] text-ink-500">
            Ringkasan read-only. Data hari ini memakai tanggal WIB.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-ctl bg-surface px-2.5 py-1.5 text-xs font-semibold text-ink-500 ring-1 ring-line">
          <Ikon nama="gembok" className="size-3.5" />
          Hanya baca
        </span>
      </div>

      <ul className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        {angka.map(([label, nilai, sub], i) => {
          // Angka pertama jadi panel sorotan, seperti kartu streak di Beranda.
          const sorot = i === 0;
          return (
            <li
              key={label}
              className={sorot ? 'rounded-card bg-panel p-4 text-on-panel lg:p-5' : KARTU}
            >
              <p className={`text-sm font-medium ${sorot ? 'text-on-panel/75' : 'text-ink-500'}`}>
                {label}
              </p>
              <p
                className={`mt-1 font-num text-[28px] font-extrabold leading-tight tracking-tight ${sorot ? 'text-lime-300' : ''}`}
              >
                {nilai}
              </p>
              <p className={`mt-0.5 text-sm ${sorot ? 'text-on-panel/75' : 'text-ink-500'}`}>
                {sub}
              </p>
            </li>
          );
        })}
      </ul>

      <GrafikAktivitas aktivitas={data.aktivitas} />

      <div className="grid gap-4 lg:grid-cols-2">
        <Tabel
          judul="Transaksi top-up terbaru"
          kolom={['Pengguna', 'Koin', 'Nominal', 'Status', 'Waktu']}
          baris={data.transaksi.map((t) => [
            t.display_name,
            formatAngka(t.coins),
            formatRupiah(t.amount_idr),
            LABEL_STATUS[t.status] ?? t.status,
            formatWaktu(t.created_at),
          ])}
          kosong="Belum ada transaksi."
        />
        <Tabel
          judul="Squad musim ini"
          kolom={['Squad', 'Liga', 'Mentor', 'Anggota', 'Poin']}
          baris={data.squad.map((s) => [
            s.name,
            s.tier[0]!.toUpperCase() + s.tier.slice(1),
            s.mentor ?? '—',
            String(s.anggota),
            formatAngka(s.poin_minggu_ini),
          ])}
          kosong="Belum ada squad musim ini."
        />
        <Tabel
          judul="Pengguna terbaru"
          kolom={['Nama', 'Email', 'Peran', 'Daftar']}
          baris={data.pengguna_baru.map((u) => [
            u.display_name,
            u.email,
            u.role,
            formatWaktu(u.created_at),
          ])}
          kosong="Belum ada pengguna."
        />
        <Tabel
          judul="Log audit"
          kolom={['Aksi', 'Pelaku', 'Waktu']}
          baris={data.audit.map((a) => [
            LABEL_AKSI[a.action] ?? a.action,
            a.actor_email ?? 'sistem',
            formatWaktu(a.created_at),
          ])}
          kosong="Belum ada entri audit."
        />
      </div>
    </section>
  );
}

/** Satu seri (lesson selesai per hari), jadi tanpa legenda; tabelnya di bawah grafik. */
function GrafikAktivitas({ aktivitas }: { aktivitas: AdminOverview['aktivitas'] }) {
  const maks = Math.max(1, ...aktivitas.map((a) => a.attempt));
  return (
    <div className={KARTU}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-bold">Lesson selesai, 14 hari terakhir</h2>
        <p className="flex items-center gap-1.5 text-sm text-ink-500">
          <span
            aria-hidden="true"
            className="inline-block size-2.5 rounded-sm bg-lime-300 ring-1 ring-ink-900/20"
          />
          hari ini
        </p>
      </div>
      <div className="mt-4 flex h-40 items-end gap-0.5 border-b border-line" aria-hidden="true">
        {aktivitas.map((a, i) => (
          <div
            key={a.tanggal}
            className="group relative flex h-full flex-1 items-end justify-center"
          >
            <div
              className={`w-full max-w-8 rounded-t transition-opacity group-hover:opacity-80 ${
                i === aktivitas.length - 1
                  ? 'bg-lime-300 ring-1 ring-inset ring-ink-900/20'
                  : 'bg-line-strong'
              }`}
              style={{ height: `${Math.max(2, (a.attempt / maks) * 100)}%` }}
            />
            <div className="pointer-events-none absolute bottom-full z-10 mb-1 hidden whitespace-nowrap rounded-ctl bg-ink-900 px-2 py-1 text-label text-surface group-hover:block">
              {labelTanggal(a.tanggal)}: {a.attempt} lesson · {a.pengguna_aktif} pengguna
            </div>
          </div>
        ))}
      </div>
      <div className="mt-1 flex gap-0.5 text-label text-ink-500" aria-hidden="true">
        {aktivitas.map((a, i) => (
          <span key={a.tanggal} className="flex-1 text-center">
            {i % 2 === 1 ? labelTanggal(a.tanggal) : ''}
          </span>
        ))}
      </div>
      <details className="mt-3 text-sm">
        <summary className="cursor-pointer text-ink-500">Lihat sebagai tabel</summary>
        <table className="mt-2 w-full text-left">
          <thead>
            <tr className="text-label text-ink-500">
              <th className="py-1 font-medium">Tanggal</th>
              <th className="py-1 font-medium">Lesson</th>
              <th className="py-1 font-medium">Pengguna aktif</th>
            </tr>
          </thead>
          <tbody>
            {aktivitas.map((a) => (
              <tr key={a.tanggal} className="border-t border-line">
                <td className="py-1">{labelTanggal(a.tanggal)}</td>
                <td className="font-num py-1">{a.attempt}</td>
                <td className="font-num py-1">{a.pengguna_aktif}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}

function Tabel({
  judul,
  kolom,
  baris,
  kosong,
}: {
  judul: string;
  kolom: string[];
  baris: string[][];
  kosong: string;
}) {
  return (
    <div className={`${KARTU} overflow-x-auto`}>
      <h2 className="text-lg font-bold">{judul}</h2>
      {baris.length === 0 ? (
        <p className="mt-2 text-sm text-ink-500">{kosong}</p>
      ) : (
        <table className="mt-2 w-full text-left text-sm">
          <thead>
            <tr className="text-xs uppercase tracking-wide text-ink-500">
              {kolom.map((k) => (
                <th key={k} className="whitespace-nowrap py-1.5 pr-3 font-medium">
                  {k}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {baris.map((b, i) => (
              <tr key={i} className="border-t border-line hover:bg-paper">
                {b.map((sel, j) => (
                  <td key={j} className="whitespace-nowrap py-1.5 pr-3">
                    {sel}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
