'use client';

import Link from 'next/link';
import { useState } from 'react';

import { CvBuilderScreen } from '@/components/cv-builder-screen';
import { Ikon } from '@/components/ikon';
import { KepalaHalaman, WADAH_SEMPIT } from '@/components/kepala-halaman';
import { PromptLabScreen } from '@/components/prompt-lab-screen';

/**
 * /career — dua alat dalam satu halaman lewat tab (AI-07, wireframe p06):
 * ATS CV builder (asinkron, polling) dan Prompt Lab (sinkron). KEDUA panel
 * tetap terpasang dan hanya disembunyikan, bukan dilepas — job CV yang sedang
 * dipoll tidak boleh berhenti hanya karena pengguna mengintip tab sebelah.
 *
 * Revamp "Saku": tab Karier di HP juga mewakili Klinik dan Mastery, jadi
 * keduanya ditautkan dari sini.
 */
export default function Page() {
  const [tab, setTab] = useState<'cv' | 'lab'>('cv');

  return (
    <div className={WADAH_SEMPIT}>
      <KepalaHalaman judul="Karier" sub="Alat untuk CV, prompt, wawancara, dan skripsimu." />

      <nav aria-label="Alat lain" className="grid grid-cols-2 gap-3 lg:hidden">
        {[
          { href: '/clinic', ikon: 'klinik' as const, label: 'Klinik kemiripan' },
          { href: '/mastery', ikon: 'mastery' as const, label: 'Mastery' },
        ].map((a) => (
          <Link
            key={a.href}
            href={a.href}
            className="flex min-h-14 items-center gap-3 rounded-2xl bg-surface px-4 font-semibold ring-1 ring-line hover:bg-paper"
          >
            <Ikon nama={a.ikon} />
            {a.label}
          </Link>
        ))}
      </nav>

      <div
        role="tablist"
        aria-label="Alat karier"
        className="inline-flex gap-1 self-start rounded-full bg-surface p-1 ring-1 ring-line"
      >
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'cv'}
          className={`min-h-11 rounded-full px-5 text-sm font-semibold ${
            tab === 'cv' ? 'bg-brand text-on-brand' : 'text-ink-500 hover:text-ink-900'
          }`}
          onClick={() => setTab('cv')}
          data-testid="tab-cv"
        >
          CV ramah ATS
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'lab'}
          className={`min-h-11 rounded-full px-5 text-sm font-semibold ${
            tab === 'lab' ? 'bg-brand text-on-brand' : 'text-ink-500 hover:text-ink-900'
          }`}
          onClick={() => setTab('lab')}
          data-testid="tab-lab"
        >
          Prompt Lab
        </button>
      </div>

      <div role="tabpanel" hidden={tab !== 'cv'}>
        <CvBuilderScreen />
      </div>
      <div role="tabpanel" hidden={tab !== 'lab'}>
        <PromptLabScreen />
      </div>
    </div>
  );
}
