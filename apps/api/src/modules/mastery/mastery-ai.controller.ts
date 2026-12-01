import {
  BadRequestException,
  Body,
  Controller,
  Headers,
  HttpCode,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';

import { CurrentUserId, Roles, RolesGuard, SessionGuard } from '../../common/guards';
import { MasteryAiService } from './mastery-ai.service';
import type { MasterySession } from './mastery.service';

/**
 * Rute Mastery Track yang memanggil AI — PRD §10.3, `MT-02`/`MT-03`.
 * Semuanya tercakup `POST /mastery/*` di `ACCESS_MATRIX` (student, mentor).
 */
@UseGuards(SessionGuard, RolesGuard)
@Roles('student', 'mentor')
@Controller('mastery')
export class MasteryAiController {
  constructor(private readonly mastery: MasteryAiService) {}

  /** Membuka sesi wawancara: lima pertanyaan, tanpa biaya (lihat service). */
  @Post('interview')
  @HttpCode(200)
  buka(@CurrentUserId() userId: string, @Body() body: { target?: unknown }) {
    return this.mastery.bukaWawancara(userId, body?.target);
  }

  @Post('interview/:id/submit')
  @HttpCode(202)
  kirim(
    @CurrentUserId() userId: string,
    @Param('id') id: string,
    @Body() body: { answers?: unknown },
    @Headers('idempotency-key') key?: string,
  ): Promise<MasterySession> {
    return this.mastery.kirimJawaban(userId, id, body?.answers, wajibKunci(key));
  }

  @Post('statement')
  @HttpCode(202)
  statement(
    @CurrentUserId() userId: string,
    @Body() body: { target?: unknown; text?: unknown },
    @Headers('idempotency-key') key?: string,
  ): Promise<MasterySession> {
    return this.mastery.kirimStatement(userId, body?.target, body?.text, wajibKunci(key));
  }
}

function wajibKunci(key: string | undefined): string {
  if (!key || key.trim().length === 0) {
    throw new BadRequestException({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Header Idempotency-Key wajib diisi',
        details: { header: 'Idempotency-Key' },
      },
    });
  }
  return key.trim();
}
