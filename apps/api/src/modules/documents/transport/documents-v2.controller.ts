import { Controller, Get, Inject, Param, Query, Req, Res } from '@nestjs/common';
import type { FastifyReply } from 'fastify';
import { formatEtag } from '../../../common/http/etag.js';
import { principalOf, problemForBackend, requestIdOf, type BackendRequest } from '../../../common/http/backend-controller.js';
import { DocumentsReadService } from '../application/documents-read.js';

@Controller('api/v2')
export class DocumentsV2Controller {
  constructor(@Inject(DocumentsReadService) private readonly documents: DocumentsReadService) {}

  @Get('documents')
  async list(@Req() request: BackendRequest, @Query() query: Record<string, unknown>, @Res({ passthrough: true }) reply: FastifyReply): Promise<unknown> {
    try {
      const types = strings(query['filter[documentType]']); const statuses = strings(query['filter[status]']);
      const renderStatuses = strings(query['filter[renderStatus]']); const orderId = string(query['filter[orderId]']);
      const ownerId = string(query['filter[ownerId]']); const updatedFrom = string(query['filter[updatedFrom]']); const updatedTo = string(query['filter[updatedTo]']);
      const result = await this.documents.list(principalOf(request), {
        ...pageQuery(query),
        ...(types === undefined ? {} : { types }), ...(statuses === undefined ? {} : { statuses }), ...(renderStatuses === undefined ? {} : { renderStatuses }),
        ...(orderId === undefined ? {} : { orderIds: [orderId] }), ...(ownerId === undefined ? {} : { ownerIds: [ownerId] }),
        ...(updatedFrom === undefined ? {} : { updatedFrom }), ...(updatedTo === undefined ? {} : { updatedTo }),
      });
      readHeaders(reply, request); return result;
    } catch (error) { throw problemForBackend(error, request, '/api/v2/documents'); }
  }

  @Get('orders/:orderId/documents')
  async listForOrder(@Req() request: BackendRequest, @Param('orderId') orderId: string, @Query() query: Record<string, unknown>, @Res({ passthrough: true }) reply: FastifyReply): Promise<unknown> {
    try {
      const result = await this.documents.listForOrder(principalOf(request), orderId, {
        ...pageQuery(query), ...documentFilters(query),
      });
      readHeaders(reply, request); return result;
    } catch (error) { throw problemForBackend(error, request, `/api/v2/orders/${orderId}/documents`); }
  }

  @Get('documents/:documentId')
  async get(@Req() request: BackendRequest, @Param('documentId') documentId: string, @Res({ passthrough: true }) reply: FastifyReply): Promise<unknown> {
    try {
      const document = await this.documents.get(principalOf(request), documentId);
      readHeaders(reply, request); reply.header('etag', formatEtag(Number(document.version))); return document;
    } catch (error) { throw problemForBackend(error, request, `/api/v2/documents/${documentId}`); }
  }

  @Get('documents/:documentId/versions')
  async versions(@Req() request: BackendRequest, @Param('documentId') documentId: string, @Query() query: Record<string, unknown>, @Res({ passthrough: true }) reply: FastifyReply): Promise<unknown> {
    try { const result = await this.documents.versions(principalOf(request), documentId, pageQuery(query)); readHeaders(reply, request); return result; }
    catch (error) { throw problemForBackend(error, request, `/api/v2/documents/${documentId}/versions`); }
  }

  @Get('documents/:documentId/activity')
  async activity(@Req() request: BackendRequest, @Param('documentId') documentId: string, @Query() query: Record<string, unknown>, @Res({ passthrough: true }) reply: FastifyReply): Promise<unknown> {
    try { const result = await this.documents.activity(principalOf(request), documentId, pageQuery(query)); readHeaders(reply, request); return result; }
    catch (error) { throw problemForBackend(error, request, `/api/v2/documents/${documentId}/activity`); }
  }
}

function documentFilters(query: Record<string, unknown>) {
  const types = strings(query['filter[documentType]']); const statuses = strings(query['filter[status]']);
  const renderStatuses = strings(query['filter[renderStatus]']); const ownerId = string(query['filter[ownerId]']);
  const updatedFrom = string(query['filter[updatedFrom]']); const updatedTo = string(query['filter[updatedTo]']);
  return {
    ...(types === undefined ? {} : { types }), ...(statuses === undefined ? {} : { statuses }),
    ...(renderStatuses === undefined ? {} : { renderStatuses }), ...(ownerId === undefined ? {} : { ownerIds: [ownerId] }),
    ...(updatedFrom === undefined ? {} : { updatedFrom }), ...(updatedTo === undefined ? {} : { updatedTo }),
  };
}

function pageQuery(query: Record<string, unknown>): { after?: string; size?: number; sort?: string } {
  const after = string(query['page[after]']); const rawSize = string(query['page[size]']); const size = rawSize !== undefined && /^[0-9]+$/.test(rawSize) ? Number(rawSize) : typeof query['page[size]'] === 'number' ? query['page[size]'] as number : undefined; const sort = string(query.sort);
  return { ...(after === undefined ? {} : { after }), ...(size === undefined ? {} : { size }), ...(sort === undefined ? {} : { sort }) };
}
function string(value: unknown): string | undefined { return typeof value === 'string' ? value : undefined; }
function strings(value: unknown): string[] | undefined { if (value === undefined) return undefined; return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : typeof value === 'string' ? [value] : undefined; }
function readHeaders(reply: FastifyReply, request: BackendRequest): void { reply.header('x-request-id', requestIdOf(request)).header('cache-control', 'no-store'); }
