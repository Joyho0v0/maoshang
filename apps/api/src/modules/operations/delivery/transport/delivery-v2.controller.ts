import { Controller, Get, Inject, Param, Query, Req, Res } from '@nestjs/common';
import type { FastifyReply } from 'fastify';
import { formatEtag } from '../../../../common/http/etag.js';
import { DomainProblemError } from '../../../../common/http/domain-error.js';
import { principalOf, problemForBackend, requestIdOf, type BackendRequest } from '../../../../common/http/backend-controller.js';
import { DeliveryReadService } from '../application/delivery-read.service.js';
import type { DeliveryActivityQuery } from '../application/delivery-read.ports.js';

@Controller('api/v2')
export class DeliveryV2Controller {
  constructor(@Inject(DeliveryReadService) private readonly deliveries: DeliveryReadService) {}

  @Get('deliveries')
  async list(
    @Req() request: BackendRequest,
    @Query() query: Record<string, unknown>,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<unknown> {
    try {
      const after = asString(query['page[after]']);
      const rawSize = query['page[size]'];
      const size = typeof rawSize === 'number' ? rawSize : asString(rawSize) === undefined ? undefined : Number(asString(rawSize));
      const statuses = asStrings(query['filter[status]']);
      const orderId = asString(query['filter[orderId]']);
      const ownerId = asString(query['filter[ownerId]']);
      const groupIds = asStrings(query['filter[groupId]']);
      const milestones = asStrings(query['filter[milestone]']);
      const exceptionSeverities = asStrings(query['filter[exceptionSeverity]']);
      const plannedFrom = asString(query['filter[plannedFrom]']);
      const plannedTo = asString(query['filter[plannedTo]']);
      const sort = asString(query.sort);
      const page = await this.deliveries.listDeliveries(principalOf(request), {
        ...(after === undefined ? {} : { after }),
        ...(size === undefined ? {} : { size }),
        ...(statuses === undefined ? {} : { statuses }),
        ...(orderId === undefined ? {} : { orderId }),
        ...(ownerId === undefined ? {} : { ownerId }),
        ...(groupIds === undefined ? {} : { groupIds }),
        ...(milestones === undefined ? {} : { milestones }),
        ...(exceptionSeverities === undefined ? {} : { exceptionSeverities }),
        ...(plannedFrom === undefined ? {} : { plannedFrom }),
        ...(plannedTo === undefined ? {} : { plannedTo }),
        ...(sort === undefined ? {} : { sort }),
      });
      reply.header('cache-control', 'no-store').header('x-request-id', requestIdOf(request));
      return page;
    } catch (error) {
      throw problemForBackend(error, request, '/api/v2/deliveries');
    }
  }

  @Get('deliveries/:deliveryId')
  async get(
    @Req() request: BackendRequest,
    @Param('deliveryId') deliveryId: string,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<unknown> {
    try {
      const delivery = await this.deliveries.getDelivery(principalOf(request), deliveryId);
      reply
        .header('etag', formatEtag(delivery.version))
        .header('cache-control', 'no-store')
        .header('x-request-id', requestIdOf(request));
      return delivery;
    } catch (error) {
      throw problemForBackend(error, request, `/api/v2/deliveries/${deliveryId}`);
    }
  }

  @Get('orders/:orderId/delivery')
  async getOrderDelivery(
    @Req() request: BackendRequest,
    @Param('orderId') orderId: string,
    @Query() query: Record<string, unknown>,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<unknown> {
    try {
      rejectUnknownQuery(query, []);
      const delivery = await this.deliveries.getOrderDelivery(principalOf(request), orderId);
      reply
        .header('etag', formatEtag(delivery.version))
        .header('cache-control', 'no-store')
        .header('x-request-id', requestIdOf(request));
      return delivery;
    } catch (error) {
      throw problemForBackend(error, request, `/api/v2/orders/${orderId}/delivery`);
    }
  }

  @Get('deliveries/:deliveryId/activity')
  async activity(
    @Req() request: BackendRequest,
    @Param('deliveryId') deliveryId: string,
    @Query() query: Record<string, unknown>,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<unknown> {
    try {
      rejectUnknownQuery(query, ['page[after]', 'page[size]', 'sort']);
      const after = queryString(query, 'page[after]');
      const rawSize = query['page[size]'];
      const rawSort = queryString(query, 'sort');
      const size = rawSize === undefined ? undefined : parsePageSize(rawSize);
      const activityQuery: DeliveryActivityQuery = {
        ...(after === undefined ? {} : { after }),
        ...(size === undefined ? {} : { size }),
        ...(rawSort === undefined ? {} : { sort: rawSort }),
      };
      const page = await this.deliveries.listDeliveryActivity(principalOf(request), deliveryId, activityQuery);
      reply.header('cache-control', 'no-store').header('x-request-id', requestIdOf(request));
      return page;
    } catch (error) {
      throw problemForBackend(error, request, `/api/v2/deliveries/${deliveryId}/activity`);
    }
  }
}

function asString(value: unknown): string | undefined { return typeof value === 'string' ? value : undefined; }
function asStrings(value: unknown): readonly string[] | undefined {
  if (typeof value === 'string') return [value];
  return Array.isArray(value) && value.every((item) => typeof item === 'string') ? value : undefined;
}

function rejectUnknownQuery(query: Record<string, unknown>, allowed: readonly string[]): void {
  const keys = new Set(allowed);
  if (Object.keys(query).some((key) => !keys.has(key))) throw new DomainProblemError('VALIDATION_FAILED', 400);
}

function queryString(query: Record<string, unknown>, key: string): string | undefined {
  const value = query[key];
  if (value === undefined) return undefined;
  if (typeof value !== 'string') throw new DomainProblemError('VALIDATION_FAILED', 400);
  return value;
}

function parsePageSize(value: unknown): number {
  if (typeof value === 'number' && Number.isInteger(value)) return value;
  if (typeof value === 'string' && /^\d+$/.test(value)) return Number(value);
  throw new DomainProblemError('VALIDATION_FAILED', 400);
}
