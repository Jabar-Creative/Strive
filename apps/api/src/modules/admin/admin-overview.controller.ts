import { Controller, Get, UseGuards } from '@nestjs/common';

import { Roles, RolesGuard, SessionGuard } from '../../common/guards';
import { type AdminOverview, AdminOverviewService } from './admin-overview.service';

/**
 * `GET /admin/overview` — ringkasan read-only untuk halaman `/admin` di site
 * demo. **Superadmin saja** (`GET /admin/*` di ACCESS_MATRIX); mentor dan
 * student ditolak guard, bukan disaring di service.
 */
@UseGuards(SessionGuard, RolesGuard)
@Roles('superadmin')
@Controller('admin/overview')
export class AdminOverviewController {
  constructor(private readonly overview: AdminOverviewService) {}

  @Get()
  async get(): Promise<AdminOverview> {
    return this.overview.get();
  }
}
