import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { type AuditLogsListResponseDto, UserRole } from '@lms/shared';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { AuditService } from './audit.service';
import { ListAuditLogsDto } from './dto/list-audit-logs.dto';

/**
 * Strictly read-only audit log endpoint (UC17, NFR-SEC-07).
 * No POST/PATCH/PUT/DELETE routes are permitted on audit logs.
 */
@Controller('audit-logs')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN)
export class AuditController {
  constructor(private readonly auditService: AuditService) {}

  @Get()
  list(@Query() query: ListAuditLogsDto): Promise<AuditLogsListResponseDto> {
    return this.auditService.queryLogs(query);
  }
}
