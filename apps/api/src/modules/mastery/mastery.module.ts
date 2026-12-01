import { Module } from '@nestjs/common';

import { KyselyModule } from '../../infra/kysely';
import { AiModule } from '../ai';
import { PaymentModule } from '../payment';
import { WalletModule } from '../wallet';
import { MasteryAiController } from './mastery-ai.controller';
import { MasteryAiService } from './mastery-ai.service';
import { InterviewFinalizeService, StatementFinalizeService } from './mastery-finalize.service';
import { MasteryController } from './mastery.controller';
import { MasteryService } from './mastery.service';

/**
 * E12 · Mastery Track — PRD §7 E12.
 *
 * Node TIDAK memanggil LLM langsung (aturan 8). Umpan balik AI datang lewat
 * `ai_jobs` + AI service, dan itu item `MT-02`.
 */
@Module({
  imports: [KyselyModule, WalletModule, PaymentModule, AiModule],
  controllers: [MasteryController, MasteryAiController],
  providers: [MasteryService, MasteryAiService, InterviewFinalizeService, StatementFinalizeService],
  // Finalizer diekspor untuk factory `PENYELESAI_JOB_AI` di CareerModule.
  exports: [MasteryService, InterviewFinalizeService, StatementFinalizeService],
})
export class MasteryModule {}
