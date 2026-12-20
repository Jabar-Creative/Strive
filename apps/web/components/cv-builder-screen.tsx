'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { ApiError, createApiClient } from '@/lib/api-client';
import {
  LABEL_SEVERITY,
  MAKS_BERKAS_BYTE,
  bacaBerkas,
  cvGagal,
  cvSiap,
  generateGagal,
  isiProfil,
  isiTargetRole,
  jobDiterima,
  kunciPercobaanBaru,
  mulaiCv,
  mulaiGenerate,
  pesanGalatCv,
  pilihSumber,
  pollingBerhenti,
  profilKeBody,
  statusTiba,
  temuanDari,
  ulangiPercobaan,
  type CvState,
} from '@/lib/cv-builder';
import { apiBase } from '@/lib/api-base';
import { Ikon } from './ikon';

/**
 * Layar ATS CV — AI-07 (Dev B), PRD §7 E8 + wireframe p06. Asinkron penuh:
 * `202 {job_id}` lalu polling sampai hasil tiba (CV-2). Semua pesan galat
 * bercabang pada `error.code`, bukan `message` (§10.1); skor dan temuan
 * hanya dirender dari server (aturan keras 9 — tidak ada hitungan skor di
 * klien). Temuan dirender TEKS POLOS, satu item per baris.
 */

/** Polling tiap 2,5 dtk, maksimum 5 menit — job mengendap disapu server 30 menit. */
const SELANG_POLL_MS = 2500;
const MAKS_POLL = 120;

export function CvBuilderScreen() {
  const api = useMemo(() => createApiClient({ baseUrl: apiBase() }), []);

  const [state, setState] = useState<CvState>(mulaiCv);
  const kunciRef = useRef<string | null>(null);

  useEffect(() => {
    const batal = new AbortController();
    Promise.all([
      api.getActivePricing({ signal: batal.signal }),
      api.getMe({ signal: batal.signal }),
    ])
      .then(([harga, aku]) =>
        setState((s) => cvSiap(s, harga.cv_cost_coins, aku.display_name, aku.email)),
      )
      .catch(() => setState(cvGagal('NETWORK')));
    return () => batal.abort();
  }, [api]);

  // ── Polling job: hidup hanya saat menunggu dengan jobId di tangan ──
  useEffect(() => {
    if (state.faseJob !== 'menunggu' || !state.jobId) return;
    // Narrowing `state.jobId` tidak bertahan masuk closure interval —
    // ditangkap sekali di sini.
    const jobId = state.jobId;
    let nyala = true;
    let percobaan = 0;
    const timer = setInterval(async () => {
      if (!nyala) return;
      percobaan += 1;
      if (percobaan > MAKS_POLL) {
        nyala = false;
        clearInterval(timer);
        setState((s) => pollingBerhenti(s));
        return;
      }
      try {
        const job = await api.cvJobStatus(jobId);
        if (!nyala) return;
        setState((s) => statusTiba(s, job));
        if (job.status === 'done' || job.status === 'failed') {
          nyala = false;
          clearInterval(timer);
        }
      } catch {
        // Galat jaringan sesaat diabaikan — polling berikutnya mencoba lagi.
        // Galat definitif (404 dsb.) akan terus terjadi dan berakhir di batas
        // percobaan; biarkan state "menunggu" tetap jujur, jangan setengah gagal.
      }
    }, SELANG_POLL_MS);
    return () => {
      nyala = false;
      clearInterval(timer);
    };
  }, [api, state.faseJob, state.jobId]);

  const pilihBerkas = useCallback(async (berkas: File | null) => {
    if (!berkas) return;
    if (berkas.size > MAKS_BERKAS_BYTE) {
      setState((s) => ({ ...bacaBerkas(s, null), galat: { code: 'FILE_TOO_LARGE' } }));
      return;
    }
    const base64 = await berkasKeBase64(berkas);
    setState((s) => bacaBerkas(s, { nama: berkas.name, base64 }));
  }, []);

  const generate = useCallback(() => {
    kunciRef.current = kunciPercobaanBaru(state.faseJob, kunciRef.current);
    setState((s) => mulaiGenerate(s));
    const body =
      state.sumber === 'upload'
        ? {
            target_role: state.targetRole.trim(),
            language: 'id' as const,
            source: 'upload' as const,
            document_base64: state.berkas?.base64 ?? '',
          }
        : {
            target_role: state.targetRole.trim(),
            language: 'id' as const,
            source: 'profile' as const,
            profile: profilKeBody(state.profil),
          };
    api
      .generateCv(body, kunciRef.current)
      .then((res) => setState((s) => jobDiterima(s, res.job_id)))
      .catch((e: unknown) =>
        setState((s) => generateGagal(s, e instanceof ApiError ? e.code : 'NETWORK')),
      );
    // Kunci TIDAK di-nol-kan di finally: percobaan ini masih berjalan di
    // server. Kunci baru lahir lewat rotasi di atas saat percobaan berikutnya
    // dimulai dari hasil terminal, atau lewat `ulangiPercobaan`.
  }, [api, state.faseJob, state.sumber, state.targetRole, state.berkas, state.profil]);

  const ulangi = useCallback(() => {
    kunciRef.current = crypto.randomUUID(); // percobaan baru = kunci baru (#245)
    setState((s) => ulangiPercobaan(s));
  }, []);

  if (state.fase === 'memuat') return <Pesan teks="Memuat CV Builder…" />;
  if (state.fase === 'gagal')
    return <Pesan teks="CV Builder gagal dimuat. Muat ulang halaman untuk mencoba lagi." />;

  const siapGenerate =
    state.targetRole.trim() !== '' &&
    (state.sumber === 'upload' ? state.berkas !== null : state.profil.nama.trim() !== '');

  const temuan = state.hasil ? temuanDari(state.hasil.ats_findings) : [];

  return (
    <div className="flex w-full flex-col gap-4" data-testid="cv-builder">
      <header>
        <h2 className="text-xl font-bold">CV ramah ATS</h2>
        <p className="mt-1 text-sm text-ink-500">
          Skor ATS dihitung dengan aturan tetap dari dokumen atau profilmu. {state.biaya ?? 400}{' '}
          koin per generate, kuota 10 run AI/hari (bergabung dengan Prompt Lab dan Mastery).
        </p>
      </header>

      <section className="rounded-card bg-surface p-5 ring-1 ring-line">
        <fieldset>
          <legend className="text-sm font-medium">Sumber CV</legend>
          <div className="mt-2 flex flex-col gap-2">
            <label
              className="flex cursor-pointer items-start gap-2 rounded-ctl border border-line px-3 py-2 text-sm"
              data-testid="label-sumber-upload"
            >
              <input
                type="radio"
                name="sumber-cv"
                value="upload"
                className="mt-0.5"
                checked={state.sumber === 'upload'}
                onChange={() => setState((s) => pilihSumber(s, 'upload'))}
                data-testid="cv-sumber-upload"
              />
              <span>
                Unggah CV lama (PDF/DOCX, maks 8 MB)
                <span className="block text-label text-ink-500">
                  {state.berkas ? `Terpilih: ${state.berkas.nama}` : 'Belum ada berkas'}
                </span>
              </span>
            </label>
            <label
              className="flex cursor-pointer items-start gap-2 rounded-ctl border border-line px-3 py-2 text-sm"
              data-testid="label-sumber-profil"
            >
              <input
                type="radio"
                name="sumber-cv"
                value="profile"
                className="mt-0.5"
                checked={state.sumber === 'profile'}
                onChange={() => setState((s) => pilihSumber(s, 'profile'))}
                data-testid="cv-sumber-profil"
              />
              <span>Pakai profil Strive Academy</span>
            </label>
          </div>
        </fieldset>

        {state.sumber === 'upload' ? (
          <div className="mt-3">
            <input
              id="berkas-cv"
              type="file"
              accept=".pdf,.docx,application/pdf"
              className="peer sr-only"
              onChange={(e) => void pilihBerkas(e.target.files?.[0] ?? null)}
              data-testid="cv-berkas"
            />
            <label
              htmlFor="berkas-cv"
              className="flex min-h-14 cursor-pointer items-center gap-3 rounded-2xl border-2 border-dashed border-line-strong bg-paper px-4 py-3 text-[15px] font-semibold transition-colors hover:bg-line peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-primary"
            >
              <Ikon nama="unggah" />
              Pilih berkas CV (PDF atau DOCX)
            </label>
          </div>
        ) : (
          <div className="mt-3 flex flex-col gap-3">
            <div>
              <label className="text-sm font-medium" htmlFor="cv-nama">
                Nama lengkap
              </label>
              <input
                id="cv-nama"
                type="text"
                className="mt-1 w-full rounded-2xl border border-input bg-surface px-4 py-3 text-base outline-none focus-visible:ring-2 focus-visible:ring-ring"
                maxLength={200}
                value={state.profil.nama}
                onChange={(e) => setState((s) => isiProfil(s, 'nama', e.target.value))}
                data-testid="cv-nama"
              />
            </div>
            <div>
              <label className="text-sm font-medium" htmlFor="cv-headline">
                Headline <span className="font-normal text-ink-500">· opsional</span>
              </label>
              <input
                id="cv-headline"
                type="text"
                className="mt-1 w-full rounded-2xl border border-input bg-surface px-4 py-3 text-base outline-none focus-visible:ring-2 focus-visible:ring-ring"
                maxLength={200}
                value={state.profil.headline}
                onChange={(e) => setState((s) => isiProfil(s, 'headline', e.target.value))}
                data-testid="cv-headline"
              />
            </div>
            <div>
              <label className="text-sm font-medium" htmlFor="cv-ringkasan">
                Ringkasan singkat <span className="font-normal text-ink-500">· opsional</span>
              </label>
              <textarea
                id="cv-ringkasan"
                className="mt-1 w-full rounded-2xl border border-input bg-surface px-4 py-3 text-base outline-none focus-visible:ring-2 focus-visible:ring-ring"
                rows={3}
                maxLength={2000}
                value={state.profil.ringkasan}
                onChange={(e) => setState((s) => isiProfil(s, 'ringkasan', e.target.value))}
                data-testid="cv-ringkasan"
              />
            </div>
            <div>
              <label className="text-sm font-medium" htmlFor="cv-keterampilan">
                Keterampilan{' '}
                <span className="font-normal text-ink-500">· pisahkan dengan koma</span>
              </label>
              <input
                id="cv-keterampilan"
                type="text"
                className="mt-1 w-full rounded-2xl border border-input bg-surface px-4 py-3 text-base outline-none focus-visible:ring-2 focus-visible:ring-ring"
                placeholder="SQL, Python, Menulis riset"
                value={state.profil.keterampilan}
                onChange={(e) => setState((s) => isiProfil(s, 'keterampilan', e.target.value))}
                data-testid="cv-keterampilan"
              />
            </div>
            <fieldset className="flex flex-col gap-3">
              <legend className="text-sm font-semibold">Kontak</legend>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="text-sm font-medium" htmlFor="cv-email">
                    Email
                  </label>
                  <input
                    id="cv-email"
                    type="email"
                    className="mt-1 w-full rounded-2xl border border-input bg-surface px-4 py-3 text-base outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    autoComplete="email"
                    maxLength={320}
                    value={state.profil.email}
                    onChange={(e) => setState((s) => isiProfil(s, 'email', e.target.value))}
                    data-testid="cv-email"
                  />
                </div>
                <div>
                  <label className="text-sm font-medium" htmlFor="cv-telepon">
                    Nomor telepon
                  </label>
                  <input
                    id="cv-telepon"
                    type="tel"
                    className="mt-1 w-full rounded-2xl border border-input bg-surface px-4 py-3 text-base outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    placeholder="0812-3456-7890"
                    autoComplete="tel"
                    maxLength={40}
                    value={state.profil.telepon}
                    onChange={(e) => setState((s) => isiProfil(s, 'telepon', e.target.value))}
                    data-testid="cv-telepon"
                  />
                </div>
              </div>
            </fieldset>
            <fieldset className="flex flex-col gap-3">
              <legend className="text-sm font-semibold">
                Pengalaman terakhir{' '}
                <span className="font-normal text-ink-500">
                  · magang, organisasi, atau kerja paruh waktu
                </span>
              </legend>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="text-sm font-medium" htmlFor="cv-posisi">
                    Posisi
                  </label>
                  <input
                    id="cv-posisi"
                    type="text"
                    className="mt-1 w-full rounded-2xl border border-input bg-surface px-4 py-3 text-base outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    placeholder="mis. Staf Riset BEM"
                    maxLength={200}
                    value={state.profil.posisi}
                    onChange={(e) => setState((s) => isiProfil(s, 'posisi', e.target.value))}
                    data-testid="cv-posisi"
                  />
                </div>
                <div>
                  <label className="text-sm font-medium" htmlFor="cv-perusahaan">
                    Organisasi atau perusahaan
                  </label>
                  <input
                    id="cv-perusahaan"
                    type="text"
                    className="mt-1 w-full rounded-2xl border border-input bg-surface px-4 py-3 text-base outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    maxLength={200}
                    value={state.profil.perusahaan}
                    onChange={(e) => setState((s) => isiProfil(s, 'perusahaan', e.target.value))}
                    data-testid="cv-perusahaan"
                  />
                </div>
                <div>
                  <label className="text-sm font-medium" htmlFor="cv-mulai-kerja">
                    Mulai
                  </label>
                  <input
                    id="cv-mulai-kerja"
                    type="month"
                    className="mt-1 w-full rounded-2xl border border-input bg-surface px-4 py-3 text-base outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    value={state.profil.mulaiKerja}
                    onChange={(e) => setState((s) => isiProfil(s, 'mulaiKerja', e.target.value))}
                    data-testid="cv-mulai-kerja"
                  />
                </div>
                <div>
                  <label className="text-sm font-medium" htmlFor="cv-selesai-kerja">
                    Selesai <span className="font-normal text-ink-500">· opsional</span>
                  </label>
                  <input
                    id="cv-selesai-kerja"
                    type="month"
                    className="mt-1 w-full rounded-2xl border border-input bg-surface px-4 py-3 text-base outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    value={state.profil.selesaiKerja}
                    onChange={(e) => setState((s) => isiProfil(s, 'selesaiKerja', e.target.value))}
                    data-testid="cv-selesai-kerja"
                  />
                </div>
              </div>
              <div>
                <label className="text-sm font-medium" htmlFor="cv-deskripsi-kerja">
                  Capaian{' '}
                  <span className="font-normal text-ink-500">· satu per baris, sertakan angka</span>
                </label>
                <textarea
                  id="cv-deskripsi-kerja"
                  className="mt-1 w-full rounded-2xl border border-input bg-surface px-4 py-3 text-base outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  rows={3}
                  maxLength={2000}
                  placeholder="Menyusun survei untuk 300 responden"
                  value={state.profil.deskripsiKerja}
                  onChange={(e) => setState((s) => isiProfil(s, 'deskripsiKerja', e.target.value))}
                  data-testid="cv-deskripsi-kerja"
                />
              </div>
            </fieldset>
            <fieldset className="flex flex-col gap-3">
              <legend className="text-sm font-semibold">Pendidikan</legend>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="text-sm font-medium" htmlFor="cv-gelar">
                    Jenjang atau gelar
                  </label>
                  <input
                    id="cv-gelar"
                    type="text"
                    className="mt-1 w-full rounded-2xl border border-input bg-surface px-4 py-3 text-base outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    placeholder="mis. S1"
                    maxLength={200}
                    value={state.profil.gelar}
                    onChange={(e) => setState((s) => isiProfil(s, 'gelar', e.target.value))}
                    data-testid="cv-gelar"
                  />
                </div>
                <div>
                  <label className="text-sm font-medium" htmlFor="cv-jurusan">
                    Jurusan <span className="font-normal text-ink-500">· opsional</span>
                  </label>
                  <input
                    id="cv-jurusan"
                    type="text"
                    className="mt-1 w-full rounded-2xl border border-input bg-surface px-4 py-3 text-base outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    maxLength={200}
                    value={state.profil.jurusan}
                    onChange={(e) => setState((s) => isiProfil(s, 'jurusan', e.target.value))}
                    data-testid="cv-jurusan"
                  />
                </div>
                <div>
                  <label className="text-sm font-medium" htmlFor="cv-institusi">
                    Kampus
                  </label>
                  <input
                    id="cv-institusi"
                    type="text"
                    className="mt-1 w-full rounded-2xl border border-input bg-surface px-4 py-3 text-base outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    maxLength={200}
                    value={state.profil.institusi}
                    onChange={(e) => setState((s) => isiProfil(s, 'institusi', e.target.value))}
                    data-testid="cv-institusi"
                  />
                </div>
                <div>
                  <label className="text-sm font-medium" htmlFor="cv-mulai-studi">
                    Mulai
                  </label>
                  <input
                    id="cv-mulai-studi"
                    type="month"
                    className="mt-1 w-full rounded-2xl border border-input bg-surface px-4 py-3 text-base outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    value={state.profil.mulaiStudi}
                    onChange={(e) => setState((s) => isiProfil(s, 'mulaiStudi', e.target.value))}
                    data-testid="cv-mulai-studi"
                  />
                </div>
                <div>
                  <label className="text-sm font-medium" htmlFor="cv-selesai-studi">
                    Lulus <span className="font-normal text-ink-500">· opsional</span>
                  </label>
                  <input
                    id="cv-selesai-studi"
                    type="month"
                    className="mt-1 w-full rounded-2xl border border-input bg-surface px-4 py-3 text-base outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    value={state.profil.selesaiStudi}
                    onChange={(e) => setState((s) => isiProfil(s, 'selesaiStudi', e.target.value))}
                    data-testid="cv-selesai-studi"
                  />
                </div>
              </div>
            </fieldset>
          </div>
        )}

        <div className="mt-3">
          <label className="text-sm font-medium" htmlFor="cv-target-role">
            Target role
          </label>
          <input
            id="cv-target-role"
            type="text"
            className="mt-1 w-full rounded-2xl border border-input bg-surface px-4 py-3 text-base outline-none focus-visible:ring-2 focus-visible:ring-ring"
            placeholder="mis. Data Analyst"
            maxLength={120}
            value={state.targetRole}
            onChange={(e) => setState((s) => isiTargetRole(s, e.target.value))}
            data-testid="cv-target-role"
          />
        </div>

        {state.galat ? (
          <div className="mt-2 text-sm text-flame-600" role="alert" data-testid="cv-galat">
            <p>{pesanGalatCv(state.galat.code, state.biaya)}</p>
            {state.galat.code === 'INSUFFICIENT_COINS' ? (
              <a
                className="mt-1 inline-block underline"
                href="/wallet"
                data-testid="tautan-isi-koin"
              >
                Isi koin
              </a>
            ) : null}
          </div>
        ) : null}

        <button
          type="button"
          className="mt-3 inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-brand px-6 font-semibold text-on-brand transition-colors hover:bg-brand/85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:bg-line disabled:text-ink-500"
          disabled={!siapGenerate || state.faseJob === 'menunggu'}
          onClick={generate}
          data-testid="tombol-generate"
        >
          {state.faseJob === 'menunggu'
            ? 'Sedang diproses…'
            : `Generate CV ATS (${state.biaya ?? 400} koin)`}
        </button>
      </section>

      {state.faseJob === 'menunggu' ? (
        <section
          className="rounded-card bg-surface p-5 ring-1 ring-line"
          role="status"
          data-testid="cv-menunggu"
        >
          <p className="font-medium">Sedang diproses</p>
          <p className="mt-1 text-sm text-ink-500">
            {state.statusServer === 'running' ? 'Dikerjakan layanan AI' : 'Antre'}. Status diperiksa
            otomatis sampai hasil tiba.
          </p>
        </section>
      ) : null}

      {state.faseJob === 'gagalJob' && state.galatJob ? (
        <section
          className="rounded-card bg-surface p-5 ring-1 ring-line"
          role="alert"
          data-testid="cv-galat-job"
        >
          <p className="font-medium">Generate gagal</p>
          <p className="mt-1 text-sm text-flame-600">
            {pesanGalatCv(state.galatJob.code, state.biaya)}{' '}
            <span className="font-num text-label text-ink-500">{state.galatJob.code}</span>
          </p>
          <button
            type="button"
            className="mt-3 inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-surface px-5 text-sm font-semibold text-ink-900 ring-1 ring-inset ring-ink-900 transition-colors hover:bg-paper focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:text-ink-500 disabled:ring-line"
            onClick={ulangi}
            data-testid="tombol-ulangi"
          >
            Buat percobaan baru
          </button>
        </section>
      ) : null}

      {state.faseJob === 'selesai' && state.hasil ? (
        <section className="rounded-card bg-surface p-5 ring-1 ring-line" data-testid="cv-hasil">
          <p className="font-medium">Skor ATS</p>
          <p className="mt-1 text-3xl font-medium">
            {state.hasil.ats_score ?? '-'}
            <span className="text-base font-normal text-ink-500">/100</span>
          </p>
          <p className="mt-1 text-label text-ink-500">
            dengan aturan tetap, jadi sama untuk dokumen yang sama
          </p>

          {temuan.length > 0 ? (
            <ul className="mt-3 flex flex-col gap-2" data-testid="cv-temuan">
              {temuan.map((t, i) => (
                <li
                  key={`${t.aturan}-${i}`}
                  className="rounded-ctl border border-line px-3 py-2 text-sm"
                  data-testid={`cv-temuan-${i}`}
                >
                  <span
                    className={
                      t.severity === 'error'
                        ? 'text-label text-flame-600'
                        : 'text-label text-ink-500'
                    }
                  >
                    {LABEL_SEVERITY[t.severity]}
                  </span>
                  <span className="ml-2">{t.pesan}</span>
                  {t.penalti > 0 ? <span className="ml-1 text-ink-500">(-{t.penalti})</span> : null}
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-sm text-ink-500">Tidak ada temuan.</p>
          )}

          {state.hasil.pdf_url ? (
            <a
              className="mt-3 inline-block rounded-ctl border border-line px-4 py-2 text-sm hover:bg-line"
              href={state.hasil.pdf_url}
              target="_blank"
              rel="noopener noreferrer"
              data-testid="cv-unduh"
            >
              Unduh PDF
            </a>
          ) : null}
          <p className="mt-2 text-label text-ink-500">
            Hasil CV satu kolom, tanpa tabel dan ikon, supaya terbaca sistem ATS.
          </p>
        </section>
      ) : null}
    </div>
  );
}

function Pesan({ teks }: { teks: string }) {
  return (
    <div className="mx-auto w-full max-w-md px-4 py-10 text-center text-sm text-ink-500">
      {teks}
    </div>
  );
}

/** File → base64 tanpa prefiks data-URL (bentuk yang diminta `document_base64`). */
function berkasKeBase64(berkas: File): Promise<string> {
  return new Promise((selesai, gagal) => {
    const pembaca = new FileReader();
    pembaca.onerror = () => gagal(new Error('gagal membaca berkas'));
    pembaca.onload = () => {
      const hasil = String(pembaca.result ?? '');
      selesai(hasil.slice(hasil.indexOf(',') + 1));
    };
    pembaca.readAsDataURL(berkas);
  });
}
