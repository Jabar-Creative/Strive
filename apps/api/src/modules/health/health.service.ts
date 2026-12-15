import { Injectable } from '@nestjs/common';
import type { HealthResponse } from '@strive/contracts';

import { envTeks } from '../../common/env';

/**
 * Service satu-satunya yang lengkap di sesi fondasi ini.
 *
 * Ada bukan karena /health penting, tapi karena developer berikutnya perlu
 * melihat BENTUK yang diharapkan: service memegang logika, controller hanya
 * memetakan HTTP, tipe datang dari `@strive/contracts`, dan ada test-nya.
 */
@Injectable()
export class HealthService {
  check(): HealthResponse {
    return {
      status: 'ok',
      service: 'api',
      mode: modeDilaporkan(),
      timestamp: new Date().toISOString(),
    };
  }
}

/**
 * Pelaporan saja — TIDAK memvalidasi. `modeProses()` sudah menolak nilai asing
 * saat boot (`main.ts`); health check yang melempar justru mematikan probe
 * untuk proses yang sehat. (Vitest sendiri menyetel `MODE=test`.)
 */
function modeDilaporkan(): HealthResponse['mode'] {
  const m = envTeks('MODE');
  return m === 'worker' || m === 'all' ? m : 'api';
}
