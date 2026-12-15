import { describe, expect, it } from 'vitest';
import { Test } from '@nestjs/testing';

import { AllModule } from '../src/all.module';
import { HealthService } from '../src/modules/health';
import { PENYELESAI_JOB_AI, type PenyelesaiJobAi } from '../src/modules/ai';
import { AiDispatchService, OutboxWorkerService, PenjadwalService } from '../src/workers';

/**
 * `MODE=all` — modul akar KETIGA yang bisa di-boot sendiri (site demo).
 *
 * Aturan CLAUDE.md untuk isu #86: setiap modul akar wajib punya test yang
 * membangunnya dan MENGAMBIL provider, bukan cuma `compile()`. Di sini
 * provider diambil dari KEDUA sisi — rute API dan worker — karena kegagalan
 * yang paling mungkin justru satu sisi yang diam-diam hilang.
 */
describe('AllModule', () => {
  it('memuat sisi API dan sisi worker sekaligus', async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AllModule] }).compile();

    expect(moduleRef.get(HealthService)).toBeInstanceOf(HealthService);
    expect(moduleRef.get(PenjadwalService)).toBeInstanceOf(PenjadwalService);
    expect(moduleRef.get(AiDispatchService)).toBeInstanceOf(AiDispatchService);
    expect(moduleRef.get(OutboxWorkerService)).toBeInstanceOf(OutboxWorkerService);
    await moduleRef.close();
  });

  it('hook finalisasi AI tetap SATU set — modul bersama tidak berdiri dua kali', async () => {
    // Nest menyatukan modul berdasarkan kelas. Kalau CareerModule/MasteryModule
    // ikut berdiri dua kali, dispatcher bisa melihat penyedia ganda dan
    // men-settle hold yang sama dua kali.
    const moduleRef = await Test.createTestingModule({ imports: [AllModule] }).compile();
    const penyedia = moduleRef.get<PenyelesaiJobAi[]>(PENYELESAI_JOB_AI, { strict: false });
    expect(penyedia.map((p) => p.kind).sort()).toEqual([
      'ats_cv',
      'interview_feedback',
      'statement_review',
    ]);
    await moduleRef.close();
  });
});
