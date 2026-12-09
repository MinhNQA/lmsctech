import { Controller, Get } from '@nestjs/common';
import type { RuntimeMode } from '@lms/shared';
import { PersistenceRouterService } from './database/persistence-router.service';

export interface HealthResponse {
  status: 'ok';
  timestamp: string;
  dbEnabled: boolean;
  runtimeMode: RuntimeMode;
}

export interface ApiIndexResponse {
  name: string;
  version: string;
  status: 'ok';
  endpoints: {
    health: string;
    systemState: string;
    authLogin: string;
    webApp: string;
  };
}

@Controller()
export class AppController {
  constructor(private readonly persistence: PersistenceRouterService) {}

  @Get()
  getIndex(): ApiIndexResponse {
    return {
      name: 'LMS CTech API',
      version: '0.1.0',
      status: 'ok',
      endpoints: {
        health: '/api/health',
        systemState: '/api/system/state',
        authLogin: '/api/auth/login',
        webApp: 'http://localhost:3000/auth/login',
      },
    };
  }

  @Get('health')
  getHealth(): HealthResponse {
    return {
      status: 'ok',
      timestamp: new Date().toISOString(),
      dbEnabled: this.persistence.isDbEnabled(),
      runtimeMode: this.persistence.getRuntimeMode(),
    };
  }
}
