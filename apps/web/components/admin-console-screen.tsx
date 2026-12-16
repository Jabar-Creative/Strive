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

const KARTU = 'rounded-card bg-surface p-4 ring-1 ring-line';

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
      <section className="mx-auto w-full max-w-6xl px-4 pb-8 pt-6">
        <div className={`${KARTU} text-sm`}>
          Ringkasan admin tidak bisa dimuat. Muat ulang halaman.
        </div>
      </section>
    );
  }
  if (!data) {
    return (
      <div className="mx-auto w-full max-w-6xl px-4 pb-8 pt-6 text-sm text-ink-500">Memuat…</div>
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
    <section
      className="mx-auto flex w-full max-w-6xl flex-col gap-4 px-4 pb-8 pt-6"
      data-testid="konsol-admin"
    >
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight">Konsol superadmin</h1>
        <p className="mt-1 text-sm text-ink-500">
          Ringkasan read-only. Data hari ini memakai tanggal WIB.
        </p>
      </div>

      <ul className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        {angka.map(([label, nilai, sub]) => (
          <li key={label} className={KARTU}>
            <p className="text-label text-ink-500">{label}</p>
            <p className="font-num mt-1 text-2xl font-bold">{nilai}</p>
            <p className="mt-0.5 text-label text-ink-500">{sub}</p>
          </li>
        ))}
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
      <p className="font-medium">Lesson selesai, 14 hari terakhir</p>
      <div className="mt-4 flex h-40 items-end gap-0.5 border-b border-line" aria-hidden="true">
        {aktivitas.map((a) => (
          <div
            key={a.tanggal}
            className="group relative flex h-full flex-1 items-end justify-center"
          >
            <div
              className="w-full max-w-8 rounded-t bg-brand transition-opacity group-hover:opacity-80"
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
      <p className="font-medium">{judul}</p>
      {baris.length === 0 ? (
        <p className="mt-2 text-sm text-ink-500">{kosong}</p>
      ) : (
        <table className="mt-2 w-full text-left text-sm">
          <thead>
            <tr className="text-label text-ink-500">
              {kolom.map((k) => (
                <th key={k} className="whitespace-nowrap py-1.5 pr-3 font-medium">
                  {k}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {baris.map((b, i) => (
              <tr key={i} className="border-t border-line">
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
