/**
 * Klien API terketik untuk web. Implementasi pertamanya datang bersama
 * endpoint pertama yang benar-benar dipakai UI — L-04: GET /lessons/:id/cards
 * (L-01) dan POST /attempts (L-03). Endpoint dompet menyusul di C-03.
 *
 * Dua aturan yang harus bertahan saat file ini diisi (dari F-08):
 *   1. Percabangan error SELALU pada `error.code`, tidak pernah pada `message`.
 *      `code` adalah kontrak, `message` bukan — docs/PRD.md §10.1.
 *   2. Setiap POST yang mengubah saldo atau memberi hadiah mengirim header
 *      `Idempotency-Key` — docs/PRD.md §10.3 (ditandai ⚡). Untuk POST
 *      /attempts kuncinya MILIK PEMANGGIL: retry attempt yang sama memakai
 *      kunci sama (server mengembalikan respons pertama, LE-8), percobaan
 *      baru membangkitkan kunci baru (LE-4).
 *
 * Autentikasi lewat cookie sesi httpOnly milik API — `credentials:
 * 'include'`, tidak ada token di JavaScript.
 */

// Tipe dompet hidup di @strive/contracts (satu definisi untuk dua sisi);
// diekspor ulang di sini supaya komponen cukup impor dari satu tempat.
// Batas limit juga dari sana — isu #182: angka harfiah di web diam-diam
// menjepit lebih ketat daripada API tanpa satu pun yang merah.
import { WALLET_LEDGER_LIMIT_MAX } from '@strive/contracts';
// Bentuk antrean + hasil submit review hidup di lib/review-queue (PR-03)
// — satu definisi untuk method klien dan layar, cermin bentuk server.
// Antrean mentor (PR-04) sama pola: hidup di lib/mentor-console.
import type { ProfilSaya } from './akun';
import type { AdminOverview } from './admin-console';
import type { AntreanMentorItem, HasilValidasi } from './mentor-console';
import type { AntreanItem, HasilSubmit } from './review-queue';
import type {
  CheckoutResponse,
  CvGenerateRequest,
  CvJobResponse,
  HubResponse,
  ListNotificationsResponse,
  MarkNotificationReadResponse,
  OrderResponse,
  PricingResponse,
  PurchaseStoreItemResponse,
  StoreItem,
  StorePurchaseDownloadResponse,
  WalletLedgerResponse,
  WalletResponse,
} from '@strive/contracts';

export type {
  CheckoutResponse,
  CoinEntryType,
  CoinLedgerEntry,
  CvGenerateRequest,
  CvJobResponse,
  HubResponse,
  ListNotificationsResponse,
  MarkNotificationReadResponse,
  Notification,
  OrderResponse,
  PricingResponse,
  PurchaseStoreItemResponse,
  StoreItem,
  StorePurchaseDownloadResponse,
  WalletLedgerResponse,
  WalletResponse,
} from '@strive/contracts';
import type { SesiMastery } from './mastery';

/** Bentuk error API yang dijanjikan docs/PRD.md §10.1. */
export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
    details?: Record<string, unknown>;
  };
}

/** Dilempar untuk setiap respons non-2xx. Cabang pada `code`, bukan `message`. */
export class ApiError extends Error {
  constructor(
    readonly code: string,
    readonly status: number,
    message: string,
    readonly details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

/**
 * Satu scan klinik sebagaimana dijawab API (`ScanHistoryService`).
 * `similarity_score` datang sebagai STRING (kolom `numeric` PostgreSQL) —
 * pemanggil yang mengubahnya ke angka, tidak pernah diandaikan number.
 */
export interface ScanItem {
  id: string;
  filename: string;
  word_count: number | null;
  status: 'queued' | 'running' | 'done' | 'failed' | 'released';
  similarity_score: string | number | null;
  cost_coins: number;
  from_cache: boolean;
  error_message: string | null;
  created_at: string;
  completed_at: string | null;
  report_url?: string | null;
}

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  body?: unknown;
  /** Wajib untuk rute bertanda ⚡ di docs/PRD.md §10.3. */
  idempotencyKey?: string;
  signal?: AbortSignal;
}

export interface ApiClientConfig {
  baseUrl: string;
}

/**
 * Kartu versi PUBLIK hasil serializer L-01: tidak ada `correct`/`why` di
 * mana pun — bentuk ini adalah SATU-SATUNYA shape kartu yang boleh dilihat
 * sisi client (CLAUDE.md aturan 9). Didefinisikan ulang di sini, bukan
 * diimpor dari apps/api, karena itu batas deployable (PRD §8.1).
 */
export interface PublicCard {
  id: string;
  kind: string;
  prompt: string;
  content: { options: { id: string; text: string }[] };
  sortOrder: number;
}

export interface LessonCardsResponse {
  lessonId: string;
  title: string;
  estSeconds: number;
  cards: PublicCard[];
}

/** Respons POST /attempts — AttemptResult di apps/api (L-03), bentuk kontrak. */
export interface AttemptResult {
  attempt_id: string;
  rewarded: boolean;
  score: number;
  points: number;
  coins: number;
  balance: number;
  streak: { kind: string; current: number; longest: number; is_new_record: boolean };
  quest: { done_tasks: number; target_tasks: number; completed: boolean };
  feedback: { card_id: string; correct: boolean; why: string }[];
}

/** Body POST /attempts — bentuk createAttemptRequestSchema (F-08). */
export interface AttemptPayload {
  lesson_id: string;
  answers: { card_id: string; answer: string | boolean; ms: number }[];
  duration_ms: number;
}

/** Progres — dihitung SERVER dari lesson yang pernah diselesaikan (LE-9). */
export interface ProgressSummary {
  completedLessons: number;
  totalLessons: number;
  percent: number;
}

/** Track versi ringkas dari GET /tracks (L-01). */
export interface TrackSummaryResponse {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  category: string | null;
  sortOrder: number;
  progress: ProgressSummary;
}

export interface LessonSummaryResponse {
  id: string;
  title: string;
  estSeconds: number;
  basePoints: number;
  baseCoins: number;
  sortOrder: number;
  cardCount: number;
  /** Pernah diselesaikan pengguna ini, kapan pun (bukan "hari ini"). */
  completed: boolean;
}

export interface ModuleDetailResponse {
  id: string;
  title: string;
  sortOrder: number;
  lessons: LessonSummaryResponse[];
  progress: ProgressSummary;
}

export interface TrackDetailResponse extends Omit<TrackSummaryResponse, 'progress'> {
  modules: ModuleDetailResponse[];
  progress: ProgressSummary;
}

/** Baris papan squad — `SquadMemberView` Q-06, snake_case bentuk server. */
export interface SquadMember {
  user_id: string;
  display_name: string;
  avatar_url: string | null;
  weekly_points: number;
  rank: number;
}

/** Squad milik pemanggil dari GET /squads/me — `MySquad` Q-06. */
export interface SquadInfo {
  squad_id: string;
  name: string;
  tier: string;
  season: { id: string; code: string; ends_at: string };
  members: SquadMember[];
  /** Posisi si pemanggil — UI tidak perlu mencarinya di daftar. */
  me: { rank: number; weekly_points: number };
}

/**
 * Dibungkus `{ squad }` oleh server, TIDAK `null` telanjang — handler Nest
 * yang mengembalikan null mengirim body kosong dan `.json()` melempar
 * (catatan Q-06 di papan).
 */
export interface SquadMeResponse {
  squad: SquadInfo | null;
}

export function createApiClient(config: ApiClientConfig) {
  async function request<T>(path: string, opts: RequestOptions = {}): Promise<T> {
    const headers: Record<string, string> = {};
    // FormData (unggahan klinik) dikirim apa adanya: browser yang menyusun
    // `content-type: multipart/form-data; boundary=…`, dan menimpanya dengan
    // JSON — atau menyetelnya sendiri tanpa boundary — merusak unggahannya.
    const multipart = typeof FormData !== 'undefined' && opts.body instanceof FormData;
    if (opts.body !== undefined && !multipart) headers['content-type'] = 'application/json';
    if (opts.idempotencyKey) headers['idempotency-key'] = opts.idempotencyKey;

    const res = await fetch(`${config.baseUrl}/api/v1${path}`, {
      method: opts.method ?? 'GET',
      credentials: 'include',
      // Semua respons API adalah fakta yang bisa berubah (progres, saldo);
      // HTTP cache tidak boleh pernah menjawab untuk kita. Audit L-05
      // menemukan komentar ini menjanjikan no-store sejak L-04 tanpa
      // kodenya ada — AC "akurat setelah refresh" bergantung padanya.
      cache: 'no-store',
      headers,
      body:
        opts.body === undefined
          ? undefined
          : multipart
            ? (opts.body as FormData)
            : JSON.stringify(opts.body),
      signal: opts.signal,
    });

    let data: unknown = null;
    const teks = await res.text();
    if (teks) {
      try {
        data = JSON.parse(teks);
      } catch {
        data = null; // body bukan JSON — diperlakukan seperti kosong di bawah
      }
    }

    if (!res.ok) {
      const rumpuk = (data as ApiErrorBody | null)?.error;
      throw new ApiError(
        rumpuk?.code ?? 'INTERNAL_ERROR',
        res.status,
        rumpuk?.message ?? `Permintaan gagal (${res.status})`,
        rumpuk?.details,
      );
    }
    return data as T;
  }

  return {
    /** GET /lessons/:id/cards — student & mentor (PRD §2.4). */
    getLessonCards(lessonId: string, opts?: Pick<RequestOptions, 'signal'>) {
      return request<LessonCardsResponse>(`/lessons/${encodeURIComponent(lessonId)}/cards`, {
        signal: opts?.signal,
      });
    },

    /**
     * POST /attempts (⚡). Kunci idempoten MILIK PEMANGGIL, bukan klien:
     * retry atas attempt yang sama wajib memakai kunci yang SAMA (server
     * menjawab dengan hasil tersimpan, LE-8); percobaan baru membangkitkan
     * kunci baru (LE-4). Klien tidak tahu bedanya — pemanggil yang tahu.
     */
    createAttempt(
      payload: AttemptPayload,
      idempotencyKey: string,
      opts?: Pick<RequestOptions, 'signal'>,
    ) {
      return request<AttemptResult>('/attempts', {
        method: 'POST',
        body: payload,
        idempotencyKey,
        signal: opts?.signal,
      });
    },

    /** GET /wallet — saldo + 20 entri terakhir (C-03, PRD §10.3). */
    getWallet(opts?: Pick<RequestOptions, 'signal'>) {
      return request<WalletResponse>('/wallet', { signal: opts?.signal });
    },

    /** GET /hub — seluruh layar Hub dalam satu panggilan (S-02/S-03). */
    getHub(opts?: Pick<RequestOptions, 'signal'>) {
      return request<HubResponse>('/hub', { signal: opts?.signal });
    },

    /** GET /squads/me — squad milik pemanggil, atau `{ squad: null }` (Q-06). */
    getSquadMe(opts?: Pick<RequestOptions, 'signal'>) {
      return request<SquadMeResponse>('/squads/me', { signal: opts?.signal });
    },

    /**
     * GET /me — A-05. Bentuk lengkap `MyProfile` hidup di
     * `apps/api/src/modules/users/profile.service.ts`; web hanya menuntut
     * `id` (namespace draf review per pengguna — temuan audit PR-03) plus
     * `display_name` sejak AI-07 (prefill nama form profil CV) dan
     * sengaja tidak menyalin field lain, supaya kontrak tidak berganda di
     * dua tempat yang menua dengan kecepatan berbeda.
     */
    getMe(opts?: Pick<RequestOptions, 'signal'>) {
      return request<{ id: string; display_name: string; email: string; role: string }>('/me', {
        signal: opts?.signal,
      });
    },

    /**
     * GET /me dalam bentuk yang dibutuhkan halaman Akun (/akun). Dipisah dari
     * `getMe` supaya pemanggil lama tidak ikut menuntut field yang tidak
     * mereka pakai.
     */
    getProfilSaya(opts?: Pick<RequestOptions, 'signal'>) {
      return request<ProfilSaya>('/me', { signal: opts?.signal });
    },

    /**
     * PATCH /me — A-05. Server memakai daftar putih (`display_name`,
     * `timezone`, `avatar_url`); field lain diabaikan, dan zona waktu ditulis
     * ke `users` DAN `streaks` dalam satu transaksi.
     */
    updateProfilSaya(patch: { display_name?: string; timezone?: string }) {
      return request<ProfilSaya>('/me', { method: 'PATCH', body: patch });
    },

    /**
     * GET /squads/:id/leaderboard — papan dari ZSET Redis (Q-06). Dipanggil
     * ulang oleh mesin Q-05 tiap `score.updated` / tiap 30 dtk saat WS
     * mati; server menjawab `Cache-Control: private, max-age=30`, tapi
     * `request()` memakai no-store atas keputusan repo — polling Q-05
     * memang menembak Redis tiap kali, bukan cache HTTP.
     */
    getSquadLeaderboard(squadId: string, opts?: Pick<RequestOptions, 'signal'>) {
      return request<SquadMember[]>(`/squads/${encodeURIComponent(squadId)}/leaderboard`, {
        signal: opts?.signal,
      });
    },

    /**
     * GET /tracks — daftar track terbit beserta progres (L-01, LE-9).
     * Tanpa cache apa pun: progres adalah fakta yang berubah setiap kali
     * pengguna menyelesaikan lesson, dan `request()` memakai no-store.
     */
    listTracks(opts?: Pick<RequestOptions, 'signal'>) {
      return request<TrackSummaryResponse[]>('/tracks', { signal: opts?.signal });
    },

    /** GET /tracks/:id — modul, lesson, dan progres per modul (L-01). */
    getTrack(trackId: string, opts?: Pick<RequestOptions, 'signal'>) {
      return request<TrackDetailResponse>(`/tracks/${encodeURIComponent(trackId)}`, {
        signal: opts?.signal,
      });
    },

    /**
     * GET /wallet/ledger — riwayat lengkap, cursor pagination (C-03).
     * Query hanya memuat kunci yang nilainya ADA: tanpa cursor tidak ada
     * param cursor sama sekali. `limit` dijepit 1..50 sebagai lapis pertama;
     * server tetap menjepit ulang — client tidak pernah dipercaya.
     */
    getWalletLedger(
      params: { cursor?: string; limit?: number },
      opts?: Pick<RequestOptions, 'signal'>,
    ) {
      const qs = new URLSearchParams();
      if (params.cursor) qs.set('cursor', params.cursor);
      if (params.limit !== undefined) {
        qs.set(
          'limit',
          String(Math.min(WALLET_LEDGER_LIMIT_MAX, Math.max(1, Math.round(params.limit)))),
        );
      }
      const query = qs.toString() === '' ? '' : `?${qs.toString()}`;
      return request<WalletLedgerResponse>(`/wallet/ledger${query}`, { signal: opts?.signal });
    },

    /** GET /pricing — versi harga aktif + paket top-up (P-04, PRD §6.3). */
    getActivePricing(opts?: Pick<RequestOptions, 'signal'>) {
      return request<PricingResponse>('/pricing', { signal: opts?.signal });
    },

    /**
     * POST /payments/checkout (⚡) — PA-3: kunci idempoten MILIK PERCOBAAN,
     * bukan per klik: retry atas percobaan bayar yang sama memakai kunci SAMA
     * (server memulangkan order yang sama), percobaan baru kunci baru.
     * Rutenya ADA sejak #243 (isu #233 ditutup 20 Okt) — komentar lama di
     * sini menulis "belum punya controller", dan itu tidak lagi benar.
     * Penanganan galat bersihnya tetap dipertahankan: tanpa kredensial
     * Midtrans (#57) `SnapClient` menolak, jadi UI masih harus tahan
     * terhadap kegagalan di langkah ini.
     */
    checkoutTopup(
      packageCode: string,
      idempotencyKey: string,
      opts?: Pick<RequestOptions, 'signal'>,
    ) {
      return request<CheckoutResponse>('/payments/checkout', {
        method: 'POST',
        body: { package_id: packageCode },
        idempotencyKey,
        signal: opts?.signal,
      });
    },

    /** GET /store/items — etalase + owned + purchase_id (ST-02). */
    listStoreItems(opts?: Pick<RequestOptions, 'signal'>) {
      return request<StoreItem[]>('/store/items', { signal: opts?.signal });
    },

    /** POST /store/purchase (⚡) — kunci milik percobaan (pola P-04). */
    purchaseStoreItem(
      itemId: string,
      idempotencyKey: string,
      opts?: Pick<RequestOptions, 'signal'>,
    ) {
      return request<PurchaseStoreItemResponse>('/store/purchase', {
        method: 'POST',
        body: { item_id: itemId },
        idempotencyKey,
        signal: opts?.signal,
      });
    },

    /**
     * POST /career/prompt-lab/run (⚡) — PL-01, sinkron 30 dtk. Kunci
     * idempoten MILIK PERCOBAAN: retry run yang sama (mis. jaringan putus
     * sesaat) memakai kunci SAMA dan server memulangkan run tersimpan.
     */
    runPromptLab(
      sections: {
        role: string;
        context: string;
        task: string;
        format: string;
        constraints: string;
      },
      idempotencyKey: string,
      opts?: Pick<RequestOptions, 'signal'>,
    ) {
      return request<{ id: string; output: string; balance: number }>('/career/prompt-lab/run', {
        method: 'POST',
        body: { sections },
        idempotencyKey,
        signal: opts?.signal,
      });
    },

    /**
     * GET /career/prompt-lab/history — riwayat run berpasangan (PL-6).
     * Bentuknya HALAMAN F-14 `{data, next_cursor}` (meski kontrak
     * promptLabHistoryResponseSchema lama menulis array — sisi server yang
     * berdiri adalah HistoryPage; selaras ke sana, bukan sebaliknya).
     */
    promptLabHistory(opts?: Pick<RequestOptions, 'signal'>) {
      return request<{
        data: Array<{
          id: string;
          structure: {
            role: string;
            context: string;
            task: string;
            format: string;
            constraints: string;
          };
          output: string;
          self_rating: number | null;
          created_at: string;
        }>;
        next_cursor: string | null;
      }>('/career/prompt-lab/history', { signal: opts?.signal });
    },

    /**
     * POST /career/cv (⚡) — AI-07, ASINKRON: balasan `202 {job_id}`, hasil
     * datang lewat polling `cvJobStatus`. Kunci idempoten MILIK PERCOBAAN
     * (pola prompt-lab): retry atas percobaan yang sama memakai kunci SAMA;
     * percobaan baru setelah job gagal memakai kunci BARU (keputusan #245 —
     * kunci lama masih memegang hold job yang gagal).
     */
    generateCv(
      body: CvGenerateRequest,
      idempotencyKey: string,
      opts?: Pick<RequestOptions, 'signal'>,
    ) {
      return request<{ job_id: string }>('/career/cv', {
        method: 'POST',
        body,
        idempotencyKey,
        signal: opts?.signal,
      });
    },

    /** GET /career/cv/jobs/:id — status job untuk polling UI (AI-07). */
    cvJobStatus(jobId: string, opts?: Pick<RequestOptions, 'signal'>) {
      return request<CvJobResponse>(`/career/cv/jobs/${encodeURIComponent(jobId)}`, {
        signal: opts?.signal,
      });
    },

    /**
     * GET /reviews/queue — antrean review milik pemanggil (PR-03, PRD §10.3).
     * Respons TIDAK memuat identitas penulis di mana pun (PR-2): bentuk
     * `AntreanItem` memang tidak punya field-nya — dihilangkan di serializer
     * server, bukan disembunyikan di sini.
     */
    getReviewQueue(opts?: Pick<RequestOptions, 'signal'>) {
      return request<AntreanItem[]>('/reviews/queue', { signal: opts?.signal });
    },

    /**
     * POST /reviews/:id (⚡) — kirim penilaian rubrik. `:id` adalah
     * attempt_id. Kunci idempoten MILIK PERCOBAAN (pola checkout/prompt-lab):
     * ia ikut tersimpan di draf penilaian, jadi retry — termasuk setelah
     * halaman ditutup — memakai kunci yang sama dan tidak menulis dua review.
     */
    submitReview(
      attemptId: string,
      rubricScores: Record<string, number>,
      comment: string | undefined,
      idempotencyKey: string,
      opts?: Pick<RequestOptions, 'signal'>,
    ) {
      return request<HasilSubmit>(`/reviews/${encodeURIComponent(attemptId)}`, {
        method: 'POST',
        body: { rubric_scores: rubricScores, ...(comment ? { comment } : {}) },
        idempotencyKey,
        signal: opts?.signal,
      });
    },

    /**
     * GET /mentor/queue — antrean validasi review anggota squad binaan
     * pemanggil (PR-04, PRD §10.3). `:id` item = peer_reviews.id.
     * Respons TIDAK memuat identitas PENULIS attempt (semangat PR-2) —
     * dihilangkan di serializer server.
     */
    getMentorQueue(opts?: Pick<RequestOptions, 'signal'>) {
      return request<AntreanMentorItem[]>('/mentor/queue', { signal: opts?.signal });
    },

    /** GET /admin/overview — ringkasan read-only konsol superadmin (superadmin saja). */
    getAdminOverview(opts?: Pick<RequestOptions, 'signal'>) {
      return request<AdminOverview>('/admin/overview', { signal: opts?.signal });
    },

    /**
     * POST /mentor/reviews/:id/validate — setujui/tolak satu review (PR-6).
     * Tanpa Idempotency-Key: PRD §10.3 tidak menandai rute ini ⚡;
     * idempotensinya natural di server (mentor_checked + ref_uniq).
     */
    validateMentorReview(
      reviewId: string,
      decision: 'approve' | 'reject',
      note: string | undefined,
      opts?: Pick<RequestOptions, 'signal'>,
    ) {
      return request<HasilValidasi>(`/mentor/reviews/${encodeURIComponent(reviewId)}/validate`, {
        method: 'POST',
        body: { decision, ...(note ? { note } : {}) },
        signal: opts?.signal,
      });
    },

    /** GET /payments/orders/:id — status order untuk polling UI (PRD §10.3). */
    getOrder(orderId: string, opts?: Pick<RequestOptions, 'signal'>) {
      return request<OrderResponse>(`/payments/orders/${encodeURIComponent(orderId)}`, {
        signal: opts?.signal,
      });
    },

    /**
     * POST /payments/demo/:id/complete — MODE DEMO saja (docs/PLAN-RAMPUNG.md).
     * Klien hanya memilih HASIL; jumlah dan kreditnya ditentukan server lewat
     * jalur webhook bertanda tangan. Di luar demo rute ini menjawab 404.
     */
    selesaikanBayarDemo(
      orderId: string,
      outcome: 'settlement' | 'deny',
      opts?: Pick<RequestOptions, 'signal'>,
    ) {
      return request<{ order_id: string; status: string; credited: boolean }>(
        `/payments/demo/${encodeURIComponent(orderId)}/complete`,
        { method: 'POST', body: { outcome }, signal: opts?.signal },
      );
    },

    /**
     * POST /scans (⚡) — `multipart/form-data`, field `file` (PRD §10.3, K-04).
     * Kunci idempoten MILIK PERCOBAAN: satu berkas yang dipilih = satu kunci,
     * dikirim ulang apa adanya saat retry jaringan.
     */
    unggahScan(berkas: File, idempotencyKey: string, opts?: Pick<RequestOptions, 'signal'>) {
      const form = new FormData();
      form.append('file', berkas, berkas.name);
      return request<ScanItem>('/scans', {
        method: 'POST',
        body: form,
        idempotencyKey,
        signal: opts?.signal,
      });
    },

    /** GET /scans/:id — status + skor + URL laporan (signed, 15 menit). */
    getScan(scanId: string, opts?: Pick<RequestOptions, 'signal'>) {
      return request<ScanItem>(`/scans/${encodeURIComponent(scanId)}`, { signal: opts?.signal });
    },

    /** GET /scans?cursor= — riwayat scan milik sendiri (F-14). */
    listScans(cursor?: string, opts?: Pick<RequestOptions, 'signal'>) {
      const q = cursor ? `?cursor=${encodeURIComponent(cursor)}` : '';
      return request<{ data: ScanItem[]; next_cursor: string | null }>(`/scans${q}`, {
        signal: opts?.signal,
      });
    },

    /** POST /mastery/interview — buka sesi: lima pertanyaan, tanpa biaya (MT-02). */
    bukaWawancara(target: string, opts?: Pick<RequestOptions, 'signal'>) {
      return request<SesiMastery>('/mastery/interview', {
        method: 'POST',
        body: { target },
        signal: opts?.signal,
      });
    },

    /** POST /mastery/interview/:id/submit (⚡) — jawaban → feedback AI, hold koin. */
    kirimJawabanWawancara(
      sessionId: string,
      answers: string[],
      idempotencyKey: string,
      opts?: Pick<RequestOptions, 'signal'>,
    ) {
      return request<SesiMastery>(`/mastery/interview/${encodeURIComponent(sessionId)}/submit`, {
        method: 'POST',
        body: { answers },
        idempotencyKey,
        signal: opts?.signal,
      });
    },

    /** POST /mastery/statement (⚡) — draf → review terstruktur (MT-03). */
    kirimStatement(
      target: string,
      text: string,
      idempotencyKey: string,
      opts?: Pick<RequestOptions, 'signal'>,
    ) {
      return request<SesiMastery>('/mastery/statement', {
        method: 'POST',
        body: { target, text },
        idempotencyKey,
        signal: opts?.signal,
      });
    },

    /** GET /mastery/sessions/:id — membuka kembali sesi milik sendiri (MT-8). */
    getSesiMastery(sessionId: string, opts?: Pick<RequestOptions, 'signal'>) {
      return request<SesiMastery>(`/mastery/sessions/${encodeURIComponent(sessionId)}`, {
        signal: opts?.signal,
      });
    },

    /** GET /mastery/sessions?cursor= — riwayat sesi (tanpa transkrip). */
    listSesiMastery(cursor?: string, opts?: Pick<RequestOptions, 'signal'>) {
      const q = cursor ? `?cursor=${encodeURIComponent(cursor)}` : '';
      return request<{
        data: Omit<SesiMastery, 'turns'>[];
        next_cursor: string | null;
      }>(`/mastery/sessions${q}`, { signal: opts?.signal });
    },

    /** GET /store/purchases/:id/download — signed URL 15 menit (SR-5). */
    storeDownload(purchaseId: string, opts?: Pick<RequestOptions, 'signal'>) {
      return request<StorePurchaseDownloadResponse>(
        `/store/purchases/${encodeURIComponent(purchaseId)}/download`,
        { signal: opts?.signal },
      );
    },

    /** GET /notifications — riwayat milik sendiri + unread_count (N-02). */
    listNotifications(
      params: { cursor?: string; limit?: number } = {},
      opts?: Pick<RequestOptions, 'signal'>,
    ) {
      const qs = new URLSearchParams();
      if (params.cursor) qs.set('cursor', params.cursor);
      if (params.limit !== undefined) qs.set('limit', String(params.limit));
      const query = qs.toString() === '' ? '' : `?${qs.toString()}`;
      return request<ListNotificationsResponse>(`/notifications${query}`, { signal: opts?.signal });
    },

    /** PATCH /notifications/:id/read — idempoten (PRD §10.3, N-02). */
    markNotificationRead(id: string, opts?: Pick<RequestOptions, 'signal'>) {
      return request<MarkNotificationReadResponse>(
        `/notifications/${encodeURIComponent(id)}/read`,
        {
          method: 'PATCH',
          signal: opts?.signal,
        },
      );
    },
  };
}

export type ApiClient = ReturnType<typeof createApiClient>;
