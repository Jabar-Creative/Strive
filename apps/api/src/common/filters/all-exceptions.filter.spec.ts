import type { ArgumentsHost } from '@nestjs/common';
import { NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';

import { AllExceptionsFilter } from './all-exceptions.filter';

/**
 * Galat body-parser = salah KLIEN, bukan galat server.
 *
 * Sebelum ini `{ status: 413, type: 'entity.too.large' }` dari body-parser
 * jatuh ke cabang 500 `INTERNAL_ERROR` DAN dilaporkan ke pelacak galat —
 * diukur terhadap `dist/main.js` dengan JSON 1 MB ke `/auth/sign-in/email`.
 */

function jalankan(exception: unknown) {
  const pelacak = { name: 'uji', tangkap: vi.fn() };
  const filter = new AllExceptionsFilter(pelacak);
  let status = 0;
  let body: unknown;
  const res = {
    getHeader: () => undefined,
    status(code: number) {
      status = code;
      return {
        json(b: unknown) {
          body = b;
        },
      };
    },
  };
  const host = {
    getType: () => 'http',
    switchToHttp: () => ({ getRequest: () => ({ path: '/x' }), getResponse: () => res }),
  } as unknown as ArgumentsHost;
  filter.catch(exception, host);
  return { status, body, pelacak };
}

/** Bentuk galat yang dilempar body-parser 1.x (http-errors). */
function galatBodyParser(status: number, type: string): Error {
  return Object.assign(new Error('dari body-parser'), { status, statusCode: status, type });
}

describe('AllExceptionsFilter — galat body-parser', () => {
  it('body terlalu besar → 413 FILE_TOO_LARGE, TIDAK dilaporkan sebagai insiden', () => {
    const r = jalankan(galatBodyParser(413, 'entity.too.large'));
    expect(r.status).toBe(413);
    expect(r.body).toEqual({
      error: { code: 'FILE_TOO_LARGE', message: 'Badan permintaan terlalu besar', details: {} },
    });
    expect(r.pelacak.tangkap).not.toHaveBeenCalled();
  });

  it('JSON rusak → 400 VALIDATION_ERROR', () => {
    const r = jalankan(galatBodyParser(400, 'entity.parse.failed'));
    expect(r.status).toBe(400);
    expect((r.body as { error: { code: string } }).error.code).toBe('VALIDATION_ERROR');
    expect(r.pelacak.tangkap).not.toHaveBeenCalled();
  });

  it('objek sembarang yang membawa `status` TANPA type body-parser tetap 500 dan dilaporkan', () => {
    const r = jalankan(Object.assign(new Error('liar'), { status: 404 }));
    expect(r.status).toBe(500);
    expect((r.body as { error: { code: string } }).error.code).toBe('INTERNAL_ERROR');
    expect(r.pelacak.tangkap).toHaveBeenCalledOnce();
  });

  it('pesan asli body-parser tidak bocor ke klien', () => {
    const r = jalankan(galatBodyParser(413, 'entity.too.large'));
    expect(JSON.stringify(r.body)).not.toContain('dari body-parser');
  });

  it('HttpException tetap dipetakan seperti sebelumnya', () => {
    const r = jalankan(new NotFoundException());
    expect(r.status).toBe(404);
    expect((r.body as { error: { code: string } }).error.code).toBe('NOT_FOUND');
  });
});
