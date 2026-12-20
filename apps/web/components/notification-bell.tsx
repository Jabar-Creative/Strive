'use client';

import { useState } from 'react';

import { useNotifications } from '@/components/notification-provider';
import { labelJenis, waktuRelatif } from '@/lib/notification-bell';
import { Ikon } from './ikon';

/**
 * Lonceng notifikasi — N-02 (PRD §7 E16 NO-2 kanal in-app). Hanya RENDER:
 * state dan aksi datang dari NotificationProvider bersama (satu sumber untuk
 * lonceng + banner), mesin transisinya teruji di `lib/notification-bell`.
 * Tamu (`UNAUTHENTICATED`) tidak melihat lonceng sama sekali — bukan error.
 */

const KINI = () => new Date().toISOString();

export function NotificationBell() {
  const { state, tandai, muat } = useNotifications();
  const [terbuka, setTerbuka] = useState(false);

  // Tamu dan saat memuat pertama: tidak ada lonceng yang perlu dilihat.
  if (state.fase === 'tanpaSesi' || state.fase === 'memuat') return null;
  if (state.fase === 'gagal') {
    // Jaringan galat bukan alasan menyembunyikan selamanya: tampil versi
    // bisu yang bisa dicoba lagi, bukan error merah di navigasi.
    return (
      <button
        type="button"
        className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-full text-ink-500 hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        aria-label="Notifikasi gagal dimuat, coba lagi"
        onClick={() => muat()}
      >
        <Ikon nama="lonceng" />
        <span aria-hidden="true">?</span>
      </button>
    );
  }

  // Kegagalan PATCH tidak butuh pesan terpisah: pemulihan NO-7 sudah
  // terlihat apa adanya — item kembali "Belum dibaca" dan lencana naik
  // kembali. Layar tidak pernah berbohong, dan itu cukup.
  const klikItem = (id: string) => tandai(id);

  // Di HP wadahnya TIDAK `relative`: panel menempel ke header (sticky, jadi
  // ikut jadi containing block) selebar layar dikurangi tepi. Menempel ke
  // lonceng membuatnya terpotong di kiri pada 320–390 px, karena tombol
  // Keluar ada di kanan lonceng (QA 15 Des #13).
  return (
    <div className="sm:relative">
      <button
        type="button"
        className="relative inline-flex min-h-11 min-w-11 items-center justify-center rounded-full border border-line bg-surface text-ink-900 hover:bg-paper focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        aria-expanded={terbuka}
        aria-haspopup="dialog"
        aria-label={
          state.belumDibaca > 0 ? `Notifikasi, ${state.belumDibaca} belum dibaca` : 'Notifikasi'
        }
        onClick={() => {
          // Membuka panel = ingin melihat keadaan SEKARANG, bukan saat
          // halaman terakhir dimuat.
          if (!terbuka) muat();
          setTerbuka((v) => !v);
        }}
        data-testid="tombol-lonceng"
      >
        <Ikon nama="lonceng" />
        {state.belumDibaca > 0 ? (
          <span
            className="absolute -right-1 -top-1 min-w-5 rounded-full bg-brand px-1.5 text-center font-num text-xs font-semibold leading-5 text-on-brand"
            data-testid="lencana-belum-dibaca"
          >
            {state.belumDibaca > 99 ? '99+' : state.belumDibaca}
          </span>
        ) : null}
      </button>

      {terbuka ? (
        <div
          role="dialog"
          aria-label="Daftar notifikasi"
          className="absolute inset-x-4 top-full z-10 mt-2 rounded-card sm:inset-x-auto sm:right-0 sm:top-auto sm:w-80 bg-surface ring-1 ring-line p-2 shadow-lg"
          data-testid="panel-notifikasi"
        >
          {state.notifikasi.length === 0 ? (
            <p className="px-2 py-3 text-sm text-ink-500">
              Belum ada notifikasi. Pengingat streak, hasil review, dan kabar squad akan muncul di
              sini.
            </p>
          ) : (
            <ul className="flex max-h-80 flex-col gap-1 overflow-y-auto">
              {state.notifikasi.map((n) => (
                <li key={n.id}>
                  <button
                    type="button"
                    className="w-full rounded-ctl px-2 py-2 text-left hover:bg-line disabled:opacity-60"
                    onClick={() => klikItem(n.id)}
                    disabled={n.read_at !== null || state.sedangDitandai.includes(n.id)}
                    data-testid={`notifikasi-${n.id}`}
                    data-belum-dibaca={n.read_at === null}
                  >
                    <span className="text-label text-ink-500">{labelJenis[n.kind]}</span>
                    <span className="block font-medium">{n.title}</span>
                    <span className="block text-sm text-ink-500">{n.body}</span>
                    <span className="block text-label text-ink-500">
                      {n.read_at === null
                        ? 'Belum dibaca'
                        : `Dibaca ${waktuRelatif(n.read_at, KINI())}`}
                      {' · '}
                      {waktuRelatif(n.created_at, KINI())}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : null}
    </div>
  );
}
