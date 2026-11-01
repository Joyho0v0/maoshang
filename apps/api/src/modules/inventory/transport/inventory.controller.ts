import { Body, Controller, Get, Param, Post, Req, Res } from '@nestjs/common';
import type { FastifyReply } from 'fastify';
import { formatEtag } from '../../../common/http/etag.js';
import { etagVersion, principalOf, problemForBackend, queryRecord, queryString, queryStrings, requestIdOf, transactionOf, type BackendRequest } from '../../../common/http/backend-controller.js';
import { InventoryService, type InventoryOperationInput, type InventoryObservationInput, type InventoryReservationInput, type InventoryReverseInput } from '../application/inventory.service.js';
import type { InventoryFilters } from '../infrastructure/postgres-inventory.store.js';

@Controller('inventory')
export class InventoryController {
  constructor(private readonly service: InventoryService) {}

  @Get('balances')
  async listBalances(@Req() request: BackendRequest): Promise<unknown> { try { return await this.page(request, (filters) => this.service.listBalances(principalOf(request), filters)); } catch (error) { throw problemForBackend(error, request); } }
  @Get('movements')
  async listMovements(@Req() request: BackendRequest): Promise<unknown> { try { return await this.page(request, (filters) => this.service.listMovements(principalOf(request), filters)); } catch (error) { throw problemForBackend(error, request); } }
  @Get('reservations')
  async listReservations(@Req() request: BackendRequest): Promise<unknown> { try { return await this.page(request, (filters) => this.service.listReservations(principalOf(request), filters)); } catch (error) { throw problemForBackend(error, request); } }
  @Get('reservations/:id')
  async getReservation(@Req() request: BackendRequest, @Param('id') id: string, @Res({ passthrough: true }) reply: FastifyReply): Promise<unknown> { try { const value = await this.service.getReservation(principalOf(request), id); reply.header('etag', formatEtag(value.version)).header('cache-control', 'no-store'); return value; } catch (error) { throw problemForBackend(error, request, '/api/v1/inventory/reservations/' + id); } }
  @Post('reservations')
  async createReservation(@Req() request: BackendRequest, @Body() body: InventoryReservationInput, @Res({ passthrough: true }) reply: FastifyReply): Promise<unknown> { try { const value = await this.service.createReservation(principalOf(request), body, requestIdOf(request), transactionOf(request)); const href = '/api/v1/inventory/reservations/' + value.id; reply.code(201).header('etag', formatEtag(value.version)).header('location', href).header('content-location', href).header('cache-control', 'no-store'); return value; } catch (error) { throw problemForBackend(error, request); } }
  @Post('reservations/:id/release')
  async releaseReservation(@Req() request: BackendRequest, @Param('id') id: string, @Res({ passthrough: true }) reply: FastifyReply): Promise<unknown> { try { const value = await this.service.releaseReservation(principalOf(request), id, etagVersion(request), requestIdOf(request), transactionOf(request)); const href = '/api/v1/inventory/operations/' + value.id; reply.code(200).header('etag', formatEtag(value.version)).header('content-location', href).header('cache-control', 'no-store'); return value; } catch (error) { throw problemForBackend(error, request, '/api/v1/inventory/reservations/' + id + '/release'); } }
  @Get('observations')
  async listObservations(@Req() request: BackendRequest): Promise<unknown> { try { return await this.page(request, (filters) => this.service.listObservations(principalOf(request), filters)); } catch (error) { throw problemForBackend(error, request); } }
  @Post('observations')
  async createObservation(@Req() request: BackendRequest, @Body() body: InventoryObservationInput, @Res({ passthrough: true }) reply: FastifyReply): Promise<unknown> { try { const value = await this.service.createObservation(principalOf(request), body, requestIdOf(request), transactionOf(request)); const href = '/api/v1/inventory/observations/' + value.id; reply.code(201).header('etag', formatEtag(value.version)).header('location', href).header('content-location', href).header('cache-control', 'no-store'); return value; } catch (error) { throw problemForBackend(error, request); } }
  @Get('operations/:id')
  async getOperation(@Req() request: BackendRequest, @Param('id') id: string, @Res({ passthrough: true }) reply: FastifyReply): Promise<unknown> { try { const value = await this.service.getOperation(principalOf(request), id); reply.header('etag', formatEtag(value.version)).header('cache-control', 'no-store'); return value; } catch (error) { throw problemForBackend(error, request, '/api/v1/inventory/operations/' + id); } }
  @Post('operations/:operationId/reverse')
  async reverseOperation(@Req() request: BackendRequest, @Param('operationId') operationId: string, @Body() body: InventoryReverseInput, @Res({ passthrough: true }) reply: FastifyReply): Promise<unknown> {
    try {
      const value = await this.service.reverseOperation(principalOf(request), operationId, etagVersion(request), body, requestIdOf(request), transactionOf(request));
      const href = '/api/v1/inventory/operations/' + value.id;
      reply.code(201).header('etag', formatEtag(value.version)).header('location', href).header('content-location', href).header('cache-control', 'no-store');
      return value;
    } catch (error) { throw problemForBackend(error, request, '/api/v1/inventory/operations/' + operationId + '/reverse'); }
  }
  @Post('initial-receipts')
  async initialReceipt(@Req() request: BackendRequest, @Body() body: InventoryOperationInput, @Res({ passthrough: true }) reply: FastifyReply): Promise<unknown> { return this.createOperation(request, { ...body, operationType: 'INITIAL_RECEIPT' }, reply); }
  @Post('receipts')
  async receipt(@Req() request: BackendRequest, @Body() body: InventoryOperationInput, @Res({ passthrough: true }) reply: FastifyReply): Promise<unknown> { return this.createOperation(request, { ...body, operationType: 'RECEIPT' }, reply); }
  @Post('adjustments')
  async adjustment(@Req() request: BackendRequest, @Body() body: InventoryOperationInput, @Res({ passthrough: true }) reply: FastifyReply): Promise<unknown> { return this.createOperation(request, { ...body, operationType: 'ADJUSTMENT' }, reply); }
  @Post('issues')
  async issue(@Req() request: BackendRequest, @Body() body: InventoryOperationInput, @Res({ passthrough: true }) reply: FastifyReply): Promise<unknown> { return this.createOperation(request, { ...body, operationType: 'ISSUE' }, reply); }

  private async createOperation(request: BackendRequest, body: InventoryOperationInput, reply: FastifyReply): Promise<unknown> {
    try { const value = await this.service.createOperation(principalOf(request), body, requestIdOf(request), transactionOf(request)); const href = '/api/v1/inventory/operations/' + value.id; reply.code(201).header('etag', formatEtag(value.version)).header('location', href).header('content-location', href).header('cache-control', 'no-store'); return value; } catch (error) { throw problemForBackend(error, request); }
  }

  private async page(request: BackendRequest, run: (filters: InventoryFilters) => Promise<{ data: readonly unknown[]; page: unknown }>): Promise<unknown> {
    const query = queryRecord(request);
    const filters: InventoryFilters = {};
    const after = queryString(query, 'page[after]'); const size = queryString(query, 'page[size]'); const sort = queryString(query, 'sort'); const statuses = queryStrings(query, 'filter[status]'); const skuIds = queryStrings(query, 'filter[skuId]'); const locationIds = queryStrings(query, 'filter[locationId]');
    if (after !== undefined) filters.after = after; if (size !== undefined) filters.size = Number(size); if (sort !== undefined) filters.sort = sort; if (statuses !== undefined) filters.statuses = statuses; if (skuIds !== undefined) filters.skuIds = skuIds; if (locationIds !== undefined) filters.locationIds = locationIds;
    const result = await run(filters); return { data: result.data, page: result.page };
  }
}
