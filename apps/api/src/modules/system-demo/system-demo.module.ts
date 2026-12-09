import { Module } from '@nestjs/common';
import { SystemDemoController } from './system-demo.controller';
import { SystemDemoService } from './system-demo.service';

@Module({
  controllers: [SystemDemoController],
  providers: [SystemDemoService],
  exports: [SystemDemoService],
})
export class SystemDemoModule {}
