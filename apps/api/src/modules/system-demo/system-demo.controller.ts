import { Body, Controller, Get, Patch, Post } from '@nestjs/common';
import type { DemoSnapshotPayload, SystemStateDto } from '@lms/shared';
import { SyncSnapshotDto } from './dto/sync-snapshot.dto';
import { UpdateSystemConfigDto } from './dto/update-system-config.dto';
import { SystemDemoService } from './system-demo.service';

@Controller()
export class SystemDemoController {
  constructor(private readonly systemDemoService: SystemDemoService) {}

  @Get('system/state')
  getState(): Promise<SystemStateDto> {
    return this.systemDemoService.getState();
  }

  @Patch('system/config')
  updateConfig(@Body() dto: UpdateSystemConfigDto): Promise<SystemStateDto> {
    return this.systemDemoService.updateConfig(dto);
  }

  @Get('demo/snapshot')
  getSnapshot(): Promise<DemoSnapshotPayload> {
    return this.systemDemoService.getSnapshot();
  }

  @Post('demo/sync')
  syncSnapshot(@Body() dto: SyncSnapshotDto): Promise<SystemStateDto> {
    return this.systemDemoService.syncSnapshot(dto);
  }

  @Post('demo/seed')
  seedBaseline(): Promise<SystemStateDto> {
    return this.systemDemoService.seedBaseline();
  }

  @Post('demo/reset')
  resetData(): Promise<SystemStateDto> {
    return this.systemDemoService.resetData();
  }
}
