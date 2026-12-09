import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  type BulkImportUsersResultDto,
  type PublicUser,
  UserRole,
  type UsersListResponseDto,
} from '@lms/shared';
import type { Request } from 'express';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { CreateUserDto } from './dto/create-user.dto';
import { ImportUsersDto } from './dto/import-users.dto';
import { ListUsersQueryDto } from './dto/list-users-query.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { UsersService } from './users.service';

@Controller('users')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN)
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get()
  list(@Query() query: ListUsersQueryDto): Promise<UsersListResponseDto> {
    return this.usersService.list(query);
  }

  @Post()
  create(
    @Body() dto: CreateUserDto,
    @CurrentUser() actor: PublicUser,
    @Req() req: Request,
  ): Promise<PublicUser> {
    return this.usersService.create(dto, actor, req.ip);
  }

  @Patch(':id')
  update(
    @Param('id') id: string,
    @Body() dto: UpdateUserDto,
    @CurrentUser() actor: PublicUser,
    @Req() req: Request,
  ): Promise<PublicUser> {
    return this.usersService.update(id, dto, actor, req.ip);
  }

  @Post(':id/reset-password')
  @HttpCode(HttpStatus.OK)
  resetPassword(
    @Param('id') id: string,
    @Body() dto: ResetPasswordDto,
    @CurrentUser() actor: PublicUser,
    @Req() req: Request,
  ): Promise<{ reset: true }> {
    return this.usersService.resetPassword(id, dto, actor, req.ip);
  }

  @Post('import')
  @HttpCode(HttpStatus.OK)
  bulkImport(
    @Body() dto: ImportUsersDto,
    @CurrentUser() actor: PublicUser,
    @Req() req: Request,
  ): Promise<BulkImportUsersResultDto> {
    return this.usersService.bulkImport(dto, actor, req.ip);
  }
}
