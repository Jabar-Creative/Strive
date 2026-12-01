import {
  BadRequestException,
  Body,
  Controller,
  HttpCode,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';

import { CurrentUserId, Roles, RolesGuard, SessionGuard } from '../../common/guards';
import { DemoPaymentService, type DemoPaymentResult } from './demo-payment.service';

/**
 * `POST /payments/demo/:orderId/complete` — tombol halaman bayar MODE DEMO.
 *
 * Peran sama dengan `POST /payments/checkout` (student, mentor): siapa pun
 * yang boleh membuat order boleh melunasi order demo MILIKNYA. Kepemilikan
 * dan "hanya di mode demo" ditegakkan di service, bukan di sini (PRD §2.5:
 * guard menjawab peran, service menjawab milik siapa).
 *
 * Tidak butuh `Idempotency-Key`: idempotensinya milik jalur webhook yang
 * dipanggilnya (`webhook:<order_id>` di ledger + `sudah_paid`), jadi menekan
 * tombol dua kali menghasilkan satu kredit — sama seperti Midtrans yang
 * mengirim notifikasi dua kali.
 */
@UseGuards(SessionGuard, RolesGuard)
@Roles('student', 'mentor')
@Controller('payments/demo')
export class DemoPaymentController {
  constructor(private readonly demo: DemoPaymentService) {}

  @Post(':orderId/complete')
  @HttpCode(200)
  async complete(
    @CurrentUserId() userId: string,
    @Param('orderId') orderId: string,
    @Body() body: { outcome?: unknown },
  ): Promise<DemoPaymentResult> {
    const outcome = body?.outcome;
    if (outcome !== 'settlement' && outcome !== 'deny') {
      throw new BadRequestException({
        error: {
          code: 'VALIDATION_ERROR',
          message: "outcome wajib 'settlement' atau 'deny'",
          details: { field: 'outcome' },
        },
      });
    }
    return this.demo.selesaikan(userId, orderId, outcome);
  }
}
