import { Module } from '@nestjs/common';
import { ClassPostsController } from './class-posts.controller';
import { ClassPostsService } from './class-posts.service';

@Module({
  controllers: [ClassPostsController],
  providers: [ClassPostsService],
  exports: [ClassPostsService],
})
export class ClassPostsModule {}
