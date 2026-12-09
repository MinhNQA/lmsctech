import { Global, Module } from '@nestjs/common';
import { DatabaseConnectionService } from './database-connection.service';
import { PersistenceRouterService } from './persistence-router.service';

@Global()
@Module({
  providers: [DatabaseConnectionService, PersistenceRouterService],
  exports: [DatabaseConnectionService, PersistenceRouterService],
})
export class DatabaseModule {}
