import { Algorithm, hash as argonHash } from '@node-rs/argon2';
import { type Kysely, sql } from 'kysely';

import type { DB } from '../infra/kysely';
import { hitungKoin, hitungPoin } from '../modules/learning/attempts.service';
import { KOIN_VALIDASI_REVIEW } from '../modules/mentor/mentor.service';
import { RUBRIC_KRITERIA } from '../modules/review/review.service';
import type { SquadService } from '../modules/squad/squad.service';
import type { CoinLedgerService } from '../modules/wallet/coin-ledger.service';
import type { Trx } from '../modules/wallet/coin-ledger.types';
import { antara, geserHari, pembangkit, uuidDari } from './acak';
import {
  AKUN_UTAMA,
  JENDELA_HARI,
  PERSONA,
  POLA,
  SANDI_DEMO,
  SQUAD_DEMO,
  STREAK_AKUN_UTAMA,
  emailDari,
  type Persona,
} from './persona';

/**
 * Seeder site demo — `pnpm seed:demo`. Rencana di PR-nya; ringkasnya:
 *
 * **Kenapa menulis ke database, bukan lewat API.** API selalu memakai "hari
 * ini", jadi riwayat 30 hari (attempt, streak, poin squad) mustahil dibuat
 * lewat pintu depan. Yang bisa lewat API — top-up, pembelian store, scan, CV,
 * Mastery, Prompt Lab — TIDAK dikerjakan di sini, melainkan oleh
 * `scripts/demo-tur.mjs` terhadap API sungguhan.
 *
 * **Koin tetap lewat `CoinLedgerService`** (aturan keras 1–3). Seeder tidak
 * pernah meng-INSERT `coin_ledger` atau meng-UPDATE `users.coin_balance`
 * sendiri. Konsekuensinya disengaja: entri ledger bercap waktu saat seeder
 * dijalankan, bukan tanggal attempt-nya — ledger tidak bisa dipalsukan
 * tanggalnya, bahkan untuk demo.
 *
 * **Idempoten.** Setiap baris punya id deterministik (`uuidDari`) dan setiap
 * entri ledger punya kunci idempotensi, jadi jalan kedua di HARI YANG SAMA
 * tidak menambah apa pun. Dijalankan di hari lain, riwayatnya bergeser
 * mengikuti "hari ini" dan menambah hari baru — itu bukan kerusakan, tapi
 * jalankan sekali saja per database.
 */

type Db = Kysely<DB>;

interface Kartu {
  id: string;
  benar: string;
  salah: string;
}

interface Lesson {
  id: string;
  trackId: string;
  basePoints: number;
  baseCoins: number;
  kartu: Kartu[];
}

interface Pengguna {
  id: string;
  persona: Persona;
}

interface Attempt {
  id: string;
  userId: string;
  tanggal: string;
  points: number;
}

export interface HasilSeedDemo {
  pengguna: number;
  attempt: number;
  squad: number;
  review: number;
  notifikasi: number;
}

export class DemoSeeder {
  constructor(
    private readonly db: Db,
    private readonly coins: CoinLedgerService,
    private readonly squads: SquadService,
    private readonly catat: (pesan: string) => void = () => undefined,
  ) {}

  async jalankan(): Promise<HasilSeedDemo> {
    const pengguna = await this.pengguna();
    this.catat(`${pengguna.size} akun demo siap (sandi: ${SANDI_DEMO})`);

    const kurikulum = await this.kurikulum();
    if (kurikulum.length === 0) {
      throw new Error(
        'Tidak ada lesson terbit. Jalankan `pnpm seed` dan `pnpm seed:content` dulu.',
      );
    }

    const attempts: Attempt[] = [];
    for (const p of pengguna.values()) {
      if (p.persona.role !== 'student') continue;
      attempts.push(...(await this.riwayat(p, kurikulum)));
    }
    this.catat(`${attempts.length} attempt riwayat ditulis`);

    const squad = await this.squadDanLiga(pengguna, attempts);
    this.catat(`${squad} squad musim berjalan`);

    const review = await this.peerReview(pengguna, attempts);
    this.catat(`${review} peer review`);

    const notifikasi = await this.notifikasi(pengguna);

    return { pengguna: pengguna.size, attempt: attempts.length, squad, review, notifikasi };
  }

  // ── Akun ────────────────────────────────────────────────────────────────

  /**
   * Akun + kredensial Better-Auth. Hash-nya Argon2id dengan pustaka dan
   * parameter yang SAMA dengan `auth.config.ts`, jadi login berjalan lewat
   * jalur Better-Auth biasa — tidak ada pintu belakang.
   */
  private async pengguna(): Promise<Map<string, Pengguna>> {
    const hashSandi = await argonHash(SANDI_DEMO, { algorithm: Algorithm.Argon2id });
    const hasil = new Map<string, Pengguna>();

    for (const persona of PERSONA) {
      const email = emailDari(persona.lokal);
      await this.db
        .insertInto('users')
        .values({
          id: uuidDari(`user:${email}`),
          email,
          display_name: persona.nama,
          role: persona.role,
          timezone: persona.timezone,
          email_verified: true,
          created_at: sql`now() - make_interval(days => ${persona.daftarHariLalu}, hours => 3)`,
        })
        .onConflict((oc) => oc.column('email').doNothing())
        .execute();

      // Id dibaca ulang lewat email: kalau alamat ini pernah didaftarkan
      // orang lewat aplikasi, barisnya milik dia dan id-nya bukan id kita.
      const user = await this.db
        .selectFrom('users')
        .select('id')
        .where('email', '=', email)
        .executeTakeFirstOrThrow();

      await this.db
        .insertInto('auth_accounts')
        .values({
          id: uuidDari(`account:${email}`),
          account_id: user.id,
          provider_id: 'credential',
          user_id: user.id,
          password: hashSandi,
        })
        .onConflict((oc) => oc.columns(['provider_id', 'account_id']).doNothing())
        .execute();

      hasil.set(persona.lokal, { id: user.id, persona });
    }
    return hasil;
  }

  // ── Kurikulum ───────────────────────────────────────────────────────────

  private async kurikulum(): Promise<Lesson[]> {
    const rows = await this.db
      .selectFrom('lessons as l')
      .innerJoin('modules as m', 'm.id', 'l.module_id')
      .innerJoin('tracks as t', 't.id', 'm.track_id')
      .innerJoin('lesson_cards as c', 'c.lesson_id', 'l.id')
      .where('t.is_published', '=', true)
      .where('c.kind', 'in', ['multiple_choice', 'swipe_binary'])
      .select([
        'l.id as lesson_id',
        't.id as track_id',
        'l.base_points',
        'l.base_coins',
        'c.id as card_id',
        'c.content',
      ])
      .orderBy('t.sort_order')
      .orderBy('t.slug')
      .orderBy('m.sort_order')
      .orderBy('l.sort_order')
      .orderBy('c.sort_order')
      .execute();

    const urut: Lesson[] = [];
    const indeks = new Map<string, Lesson>();
    for (const r of rows) {
      let lesson = indeks.get(r.lesson_id);
      if (!lesson) {
        lesson = {
          id: r.lesson_id,
          trackId: r.track_id,
          basePoints: r.base_points,
          baseCoins: r.base_coins,
          kartu: [],
        };
        indeks.set(r.lesson_id, lesson);
        urut.push(lesson);
      }
      const opsi = ((r.content as { options?: Array<{ id: string; correct?: boolean }> }).options ??
        []) as Array<{ id: string; correct?: boolean }>;
      const benar = opsi.find((o) => o.correct)?.id;
      const salah = opsi.find((o) => !o.correct)?.id;
      if (benar && salah) lesson.kartu.push({ id: r.card_id, benar, salah });
    }
    return urut.filter((l) => l.kartu.length > 0);
  }

  // ── Riwayat belajar ─────────────────────────────────────────────────────

  /**
   * Hari-hari aktif seorang pengguna, tanggal LOKAL-nya, dari yang terlama.
   * Akun utama sengaja tidak aktif HARI INI: streak-nya berhenti kemarin,
   * jadi lesson pertama yang dicoba di demo langsung menaikkannya.
   */
  private hariAktif(p: Pengguna, hariIni: string): string[] {
    const r = pembangkit(`hari:${p.persona.lokal}`);
    const pola = POLA[p.persona.profil];
    const hari: string[] = [];
    const batas = Math.min(JENDELA_HARI - 1, p.persona.daftarHariLalu);

    for (let mundur = batas; mundur >= 0; mundur--) {
      if (p.persona.lokal === AKUN_UTAMA) {
        const dalamStreak = mundur >= 1 && mundur <= STREAK_AKUN_UTAMA;
        const sebelumnya = mundur >= STREAK_AKUN_UTAMA + 2 && r() < 0.7;
        if (dalamStreak || sebelumnya) hari.push(geserHari(hariIni, -mundur));
        continue;
      }
      if (r() < pola.peluang) hari.push(geserHari(hariIni, -mundur));
    }
    return hari;
  }

  private async riwayat(p: Pengguna, semua: Lesson[]): Promise<Attempt[]> {
    // Akun utama TIDAK menyentuh track terakhir: Hub menyarankan lesson yang
    // belum pernah dikerjakan, dan juara 30 hari akan menghabiskan seluruh
    // kurikulum — "Lanjut belajar" kosong di akun yang paling sering dibuka.
    const trackTerakhir = semua[semua.length - 1]?.trackId;
    const kurikulum =
      p.persona.lokal === AKUN_UTAMA && semua.some((l) => l.trackId !== trackTerakhir)
        ? semua.filter((l) => l.trackId !== trackTerakhir)
        : semua;
    const pola = POLA[p.persona.profil];
    const r = pembangkit(`attempt:${p.persona.lokal}`);

    return this.db.transaction().execute(async (trx) => {
      // "Hari ini" milik PENGGUNA, dihitung Postgres (aturan keras 5).
      const { hari_ini: hariIni } = await sql<{ hari_ini: string }>`
        SELECT (now() AT TIME ZONE ${p.persona.timezone})::date AS hari_ini
      `
        .execute(trx)
        .then((x) => x.rows[0]!);

      const hasil: Attempt[] = [];
      const perHari = new Map<string, number>();
      // Tiap pengguna mulai dari titik kurikulum yang berbeda — dua puluh orang
      // yang semuanya baru menyelesaikan "Apa itu parafrase" tidak terlihat hidup.
      let penunjuk = antara(r, 0, kurikulum.length - 1);

      for (const tanggal of this.hariAktif(p, hariIni)) {
        const jumlah = antara(r, pola.lesson[0], pola.lesson[1]);
        const dipakai = new Set<string>();
        for (let i = 0; i < jumlah; i++) {
          const lesson = kurikulum[penunjuk % kurikulum.length]!;
          penunjuk++;
          if (dipakai.has(lesson.id)) continue;
          dipakai.add(lesson.id);

          const target = antara(r, pola.skor[0], pola.skor[1]);
          const n = lesson.kartu.length;
          const jumlahBenar = Math.min(n, Math.round((target / 100) * n));
          // Skor = proporsi kartu benar, sama dengan penilaian server.
          const score = Math.round((jumlahBenar / n) * 100);
          const points = hitungPoin(lesson.basePoints, score);
          const coins = hitungKoin(lesson.baseCoins, score);
          const durasi = antara(r, 70, 210) * 1000;
          const jam = antara(r, 7, 22);
          const menit = antara(r, 0, 59);
          const id = uuidDari(`attempt:${p.id}:${lesson.id}:${tanggal}`);

          const hasilKartu = lesson.kartu.map((k, j) => ({
            card_id: k.id,
            answer: j < jumlahBenar ? k.benar : k.salah,
            correct: j < jumlahBenar,
            ms: Math.round(durasi / n),
          }));

          // Hari ini yang jamnya belum lewat digeser ke "satu jam lalu".
          const selesai = sql<Date>`LEAST(
            (${tanggal}::date + make_time(${jam}, ${menit}, 0)) AT TIME ZONE ${p.persona.timezone},
            now() - interval '1 hour'
          )`;

          await trx
            .insertInto('lesson_attempts')
            .values({
              id,
              user_id: p.id,
              lesson_id: lesson.id,
              attempt_date: tanggal,
              card_results: JSON.stringify(hasilKartu),
              score,
              points,
              coins,
              duration_ms: durasi,
              completed_at: selesai,
            })
            .onConflict((oc) => oc.columns(['user_id', 'lesson_id', 'attempt_date']).doNothing())
            .execute();

          await this.coins.write(trx, {
            userId: p.id,
            entryType: 'earn_lesson',
            amount: coins,
            refType: 'attempt',
            refId: id,
            idempotencyKey: `demo-seed:attempt:${id}`,
            note: `demo seed: lesson ${tanggal}`,
          });

          perHari.set(tanggal, (perHari.get(tanggal) ?? 0) + 1);
          hasil.push({ id, userId: p.id, tanggal, points });
        }
      }

      for (const [tanggal, selesai] of perHari) {
        await trx
          .insertInto('daily_quests')
          .values({
            user_id: p.id,
            quest_date: tanggal,
            target_tasks: 3,
            done_tasks: selesai,
            completed_at:
              selesai >= 3
                ? sql<Date>`LEAST((${tanggal}::date + time '21:00') AT TIME ZONE ${p.persona.timezone}, now())`
                : null,
          })
          .onConflict((oc) => oc.columns(['user_id', 'quest_date']).doNothing())
          .execute();
      }

      await this.streak(trx, p.id, [...perHari.keys()].sort(), hariIni);
      return hasil;
    });
  }

  /**
   * Streak yang KONSISTEN dengan attempt-nya: dihitung dari hari-hari aktif
   * yang baru ditulis, bukan dikarang. Baris `streaks` sudah dibuat trigger
   * registrasi (migrasi 005), jadi di sini hanya diperbarui.
   */
  private async streak(trx: Trx, userId: string, hari: string[], hariIni: string): Promise<void> {
    if (hari.length === 0) return;
    const ada = new Set(hari);

    let terpanjang = 0;
    let jalan = 0;
    let sebelumnya: string | null = null;
    for (const h of hari) {
      jalan = sebelumnya !== null && geserHari(sebelumnya, 1) === h ? jalan + 1 : 1;
      terpanjang = Math.max(terpanjang, jalan);
      sebelumnya = h;
    }

    let kini = 0;
    let titik = ada.has(hariIni) ? hariIni : geserHari(hariIni, -1);
    while (ada.has(titik)) {
      kini++;
      titik = geserHari(titik, -1);
    }

    await trx
      .updateTable('streaks')
      .set({
        current_streak: kini,
        longest_streak: Math.max(terpanjang, kini),
        last_activity_date: hari[hari.length - 1]!,
        updated_at: new Date(),
      })
      .where('user_id', '=', userId)
      .execute();
  }

  // ── Squad dan liga ──────────────────────────────────────────────────────

  /**
   * Musim minggu ini + empat squad. Keanggotaan lewat `SquadService.join()` —
   * jalur yang sama dengan aplikasi, termasuk kunci kapasitasnya. Bukan
   * `formSquads()`: job itu mengelompokkan SEMUA pengguna aktif tanpa squad,
   * termasuk akun mentor, admin, dan akun QA yang sudah ada di database demo.
   */
  private async squadDanLiga(
    pengguna: Map<string, Pengguna>,
    attempts: Attempt[],
  ): Promise<number> {
    return this.db.transaction().execute(async (trx) => {
      const musim = await sql<{ senin: string; kode: string }>`
        SELECT date_trunc('week', now() AT TIME ZONE 'Asia/Jakarta')::date AS senin,
               to_char(now() AT TIME ZONE 'Asia/Jakarta', 'IYYY-"W"IW') AS kode
      `
        .execute(trx)
        .then((x) => x.rows[0]!);

      await trx
        .insertInto('league_seasons')
        .values({
          id: uuidDari(`season:${musim.kode}`),
          code: musim.kode,
          starts_at: sql<Date>`${musim.senin}::timestamp AT TIME ZONE 'Asia/Jakarta'`,
          ends_at: sql<Date>`(${musim.senin}::date + 7)::timestamp AT TIME ZONE 'Asia/Jakarta'`,
        })
        .onConflict((oc) => oc.column('code').doNothing())
        .execute();
      const season = await trx
        .selectFrom('league_seasons')
        .select('id')
        .where('code', '=', musim.kode)
        .executeTakeFirstOrThrow();

      const poinMinggu = new Map<string, number>();
      for (const a of attempts) {
        if (a.tanggal >= musim.senin)
          poinMinggu.set(a.userId, (poinMinggu.get(a.userId) ?? 0) + a.points);
      }

      for (const sq of SQUAD_DEMO) {
        const squadId = uuidDari(`squad:${musim.kode}:${sq.kunci}`);
        await trx
          .insertInto('squads')
          .values({
            id: squadId,
            name: sq.nama,
            league_tier: sq.tier,
            mentor_id: pengguna.get(sq.mentor)!.id,
            season_id: season.id,
            max_members: 12,
          })
          .onConflict((oc) => oc.column('id').doNothing())
          .execute();

        for (const p of pengguna.values()) {
          if (p.persona.squad !== sq.kunci) continue;
          const aktif = await trx
            .selectFrom('squad_members')
            .select('squad_id')
            .where('user_id', '=', p.id)
            .where('left_at', 'is', null)
            .executeTakeFirst();
          if (!aktif) await this.squads.join(trx, p.id, squadId);
          if (aktif && aktif.squad_id !== squadId) continue;

          await trx
            .updateTable('squad_members')
            .set({ weekly_points: poinMinggu.get(p.id) ?? 0 })
            .where('user_id', '=', p.id)
            .where('squad_id', '=', squadId)
            .where('left_at', 'is', null)
            .execute();
        }
      }
      return SQUAD_DEMO.length;
    });
  }

  // ── Peer review ─────────────────────────────────────────────────────────

  /**
   * Review lintas squad (PR-1: reviewer dari squad lain). Yang lebih lama
   * sudah divalidasi mentor dan membayar `earn_review` lewat ledger — persis
   * yang ditulis `MentorService.validate()`; yang terbaru menunggu, supaya
   * konsol mentor punya antrean.
   */
  private async peerReview(pengguna: Map<string, Pengguna>, attempts: Attempt[]): Promise<number> {
    const r = pembangkit('review');
    const KOMENTAR = [
      'Penjelasannya runtut, tapi contoh sitasinya masih kurang satu.',
      'Jawabannya tepat. Coba tambahkan alasan kenapa opsi lain keliru.',
      'Sudah jelas dan ringkas, mantap!',
      'Bagian akhirnya agak terburu-buru, sisanya rapi.',
      'Sitasinya sudah benar formatnya, kejelasannya bisa ditingkatkan.',
      'Kelengkapan bagus, tapi ada istilah yang belum dijelaskan.',
    ];

    const squadDari = new Map<string, string>();
    for (const p of pengguna.values()) if (p.persona.squad) squadDari.set(p.id, p.persona.squad);
    const mentorDari = new Map(SQUAD_DEMO.map((s) => [s.kunci, pengguna.get(s.mentor)!.id]));
    const hariIni = await sql<{ d: string }>`SELECT (now() AT TIME ZONE 'Asia/Jakarta')::date AS d`
      .execute(this.db)
      .then((x) => x.rows[0]!.d);

    const reviewer = [...pengguna.values()].filter(
      (p) => p.persona.squad && ['juara', 'rajin'].includes(p.persona.profil),
    );
    let jumlah = 0;

    for (const rv of reviewer) {
      const banyak = rv.persona.lokal === AKUN_UTAMA ? 3 : antara(r, 1, 2);
      const calon = attempts.filter(
        (a) =>
          squadDari.has(a.userId) &&
          squadDari.get(a.userId) !== rv.persona.squad &&
          a.tanggal < hariIni &&
          a.tanggal >= geserHari(hariIni, -7),
      );
      for (let i = 0; i < banyak && calon.length > 0; i++) {
        const a = calon.splice(antara(r, 0, calon.length - 1), 1)[0]!;
        const umur = Math.round((Date.parse(hariIni) - Date.parse(a.tanggal)) / 86_400_000);
        // Akun utama: dua yang lama tervalidasi, satu terbaru menunggu.
        const tervalidasi = rv.persona.lokal === AKUN_UTAMA ? i < 2 : umur >= 3;
        const rubrik = Object.fromEntries(RUBRIC_KRITERIA.map((k) => [k, antara(r, 3, 5)]));
        const total = Object.values(rubrik).reduce((x, y) => x + y, 0);
        const id = uuidDari(`review:${a.id}:${rv.id}`);

        const baru = await this.db.transaction().execute(async (trx) => {
          const masuk = await trx
            .insertInto('peer_reviews')
            .values({
              id,
              attempt_id: a.id,
              attempt_date: a.tanggal,
              reviewer_id: rv.id,
              author_id: a.userId,
              rubric_scores: JSON.stringify(rubrik),
              comment: KOMENTAR[antara(r, 0, KOMENTAR.length - 1)]!,
              weighted_points: total,
              mentor_checked: tervalidasi,
              created_at: sql<Date>`LEAST(
                (${a.tanggal}::date + 1 + make_time(${antara(r, 8, 20)}, ${antara(r, 0, 59)}, 0))
                  AT TIME ZONE 'Asia/Jakarta',
                now() - make_interval(hours => ${antara(r, 1, 6)})
              )`,
            })
            .onConflict((oc) => oc.doNothing())
            .returning('id')
            .executeTakeFirst();
          if (!masuk || !tervalidasi) return Boolean(masuk);

          await this.coins.write(trx, {
            userId: rv.id,
            entryType: 'earn_review',
            amount: KOIN_VALIDASI_REVIEW,
            refType: 'review',
            refId: id,
            idempotencyKey: `demo-seed:review:${id}`,
            note: 'demo seed: review divalidasi mentor',
          });
          await trx
            .insertInto('audit_log')
            .values({
              actor_id: mentorDari.get(rv.persona.squad!) ?? null,
              action: 'mentor.review.validate',
              subject_type: 'review',
              subject_id: id,
              before: JSON.stringify({ mentor_checked: false }),
              after: JSON.stringify({
                decision: 'approve',
                note: null,
                coins: KOIN_VALIDASI_REVIEW,
              }),
            })
            .execute();
          return true;
        });
        if (baru) jumlah++;
      }
    }
    return jumlah;
  }

  // ── Notifikasi ──────────────────────────────────────────────────────────

  private async notifikasi(pengguna: Map<string, Pengguna>): Promise<number> {
    const utama = pengguna.get(AKUN_UTAMA)!.id;
    const isi: Array<{
      k: string;
      kind: string;
      title: string;
      body: string;
      jam: number;
      dibaca: boolean;
    }> = [
      {
        k: 'liga',
        kind: 'league_change',
        title: 'Squad kamu naik ke Silver 🎉',
        body: 'Pejuang Skripsi finis peringkat 2 di Bronze minggu lalu dan promosi ke liga Silver.',
        jam: 70,
        dibaca: true,
      },
      {
        k: 'review1',
        kind: 'review_validated',
        title: 'Review kamu divalidasi mentor',
        body: `Dimas Prasetyo menyetujui review-mu. +${KOIN_VALIDASI_REVIEW} koin masuk ke dompet.`,
        jam: 30,
        dibaca: true,
      },
      {
        k: 'review2',
        kind: 'review_validated',
        title: 'Review kamu divalidasi mentor',
        body: `Satu lagi review-mu disetujui. +${KOIN_VALIDASI_REVIEW} koin.`,
        jam: 9,
        dibaca: false,
      },
      {
        k: 'streak',
        kind: 'streak_warning',
        title: `Streak ${STREAK_AKUN_UTAMA} hari menunggu kamu`,
        body: 'Selesaikan satu lesson hari ini supaya streak-mu tidak putus.',
        jam: 1,
        dibaca: false,
      },
    ];

    let n = 0;
    for (const x of isi) {
      const r = await this.db
        .insertInto('notifications')
        .values({
          id: uuidDari(`notif:${utama}:${x.k}`),
          user_id: utama,
          kind: x.kind,
          title: x.title,
          body: x.body,
          created_at: sql<Date>`now() - make_interval(hours => ${x.jam})`,
          sent_at: sql<Date>`now() - make_interval(hours => ${x.jam})`,
          read_at: x.dibaca
            ? sql<Date>`now() - make_interval(hours => ${Math.max(0, x.jam - 1)})`
            : null,
        })
        .onConflict((oc) => oc.column('id').doNothing())
        .executeTakeFirst();
      n += Number(r.numInsertedOrUpdatedRows ?? 0);
    }
    return n;
  }
}
