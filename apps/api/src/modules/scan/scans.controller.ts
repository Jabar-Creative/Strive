import {
  BadRequestException,
  Controller,
  Get,
  Headers,
  HttpCode,
  Param,
  Post,
  Query,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';

import { CurrentUserId, Roles, RolesGuard, SessionGuard } from '../../common/guards';
import type { HistoryPage } from '../../common/cursor';
import { MAX_UPLOAD_BYTES } from './document-upload.service';
import { type ScanHistoryItem, ScanHistoryService } from './scan-history.service';
import { ScanService } from './scan.service';

/** Bagian berkas multer yang dipakai — tanpa `@types/multer`. */
interface BerkasUnggah {
  originalname: string;
  buffer: Buffer;
  size: number;
}

/**
 * Rute klinik plagiarisme — PRD §10.3.
 *
 * `GET /scans` lahir di `F-14`. `POST /scans` dan `GET /scans/:id` tercatat
 * di `ACCESS_MATRIX` sejak `A-02` tapi tidak pernah punya controller —
 * `K-02` membangun `ScanService`, bukan rutenya. Ditambahkan untuk `K-04`
 * (UI klinik), yang tanpa keduanya tidak punya apa pun untuk dipanggil.
 */
@UseGuards(SessionGuard, RolesGuard)
@Roles('student', 'mentor')
@Controller('scans')
export class ScansController {
  constructor(
    private readonly riwayat: ScanHistoryService,
    private readonly scans: ScanService,
  ) {}

  @Get()
  async history(
    @CurrentUserId() userId: string,
    @Query('cursor') cursor?: string,
    @Query('limit') limit?: string,
  ): Promise<HistoryPage<ScanHistoryItem>> {
    return this.riwayat.historyFor(userId, { cursor, limit });
  }

  /**
   * `POST /scans` ⚡ — `multipart/form-data`, field `file`.
   *
   * Seluruh aturannya milik `ScanService.submit()` (KL-1..KL-6): ukuran, tipe
   * dari isi, batas kata, dedup, hold sebelum apa pun. Controller hanya
   * menegakkan dua hal yang bukan urusan service: `Idempotency-Key` wajib, dan
   * multer berhenti membaca di 25 MB + 1 byte — berkas sebesar apa pun tidak
   * pernah ditampung utuh di memori. Berkas tepat di atas batas tetap sampai
   * ke service dan ditolak dengan pesan `FILE_TOO_LARGE` miliknya.
   */
  @Post()
  @HttpCode(200)
  @UseInterceptors(
    FileInterceptor('file', { limits: { fileSize: MAX_UPLOAD_BYTES + 1, files: 1 } }),
  )
  async create(
    @CurrentUserId() userId: string,
    @UploadedFile() file?: BerkasUnggah,
    @Headers('idempotency-key') idempotencyKey?: string,
  ): Promise<ScanHistoryItem & { report_url: string | null }> {
    if (!idempotencyKey || idempotencyKey.trim().length === 0) {
      throw new BadRequestException({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Header Idempotency-Key wajib diisi',
          details: { header: 'Idempotency-Key' },
        },
      });
    }
    if (!file) {
      throw new BadRequestException({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Berkas wajib dikirim di field `file`',
          details: { field: 'file' },
        },
      });
    }
    const r = await this.scans.submit({
      userId,
      document: { filename: namaAman(file.originalname), buffer: file.buffer },
      idempotencyKey: idempotencyKey.trim(),
    });
    return this.riwayat.detailFor(userId, r.scanId);
  }

  @Get(':id')
  async detail(
    @CurrentUserId() userId: string,
    @Param('id') id: string,
  ): Promise<ScanHistoryItem & { report_url: string | null }> {
    return this.riwayat.detailFor(userId, id);
  }
}

/**
 * Nama berkas hanya untuk TAMPILAN (DocumentUploadService), tapi tetap
 * dibatasi: multer menerimanya apa adanya dari klien, dan kolom `filename`
 * dirender di riwayat. Path dibuang, karakter kontrol dibuang, 200 karakter.
 */
function namaAman(nama: string): string {
  const dasar = nama.split(/[\\/]/).pop() ?? '';
  // eslint-disable-next-line no-control-regex -- justru karakter kontrol yang dibuang
  const bersih = dasar.replace(/[\u0000-\u001f\u007f]/g, '').trim();
  return (bersih || 'dokumen').slice(0, 200);
}
