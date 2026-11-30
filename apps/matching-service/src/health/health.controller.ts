import { Controller, Get } from '@nestjs/common';
import type { HealthResponse } from '@quickride/contracts';

@Controller('health')
export class HealthController {
  @Get()
  check(): HealthResponse {
    return { status: 'ok', service: 'matching-service' };
  }
}
