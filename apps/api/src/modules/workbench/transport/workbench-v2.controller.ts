import { Controller, Get, Inject, Query, Req, Res } from '@nestjs/common';
import type { FastifyReply } from 'fastify';
import { principalOf, problemForBackend, requestIdOf, type BackendRequest } from '../../../common/http/backend-controller.js';
import { WorkbenchQueryService } from '../application/workbench-query.service.js';

@Controller('api/v2')
export class WorkbenchV2Controller {
  constructor(@Inject(WorkbenchQueryService) private readonly workbench: WorkbenchQueryService) {}

  @Get('workbench/summary')
  async getSummary(
    @Req() request: BackendRequest,
    @Query() query: Record<string, unknown>,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<unknown> {
    try {
      const summary = await this.workbench.getSummary(principalOf(request), {
        ...(typeof query.asOf === 'string' ? { asOf: query.asOf } : {}),
        ...(typeof query.timeZone === 'string' ? { timeZone: query.timeZone } : {}),
      });
      reply.header('cache-control', 'no-store').header('x-request-id', requestIdOf(request));
      return summary;
    } catch (error) {
      throw problemForBackend(error, request, '/api/v2/workbench/summary');
    }
  }
}
