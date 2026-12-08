import { Body, Controller, Get, Param, Post, Req, Res } from '@nestjs/common';
import type { FastifyReply } from 'fastify';
import { etagVersion, principalOf, problemForBackend, queryRecord, queryString, queryStrings, requestIdOf, transactionOf, type BackendRequest } from '../../../common/http/backend-controller.js';
import { formatEtag } from '../../../common/http/etag.js';
import { ReceivablesService, type PaymentCommandInput } from '../application/receivables.service.js';
import type { PaymentCreateInput, PaymentFilters } from '../infrastructure/postgres-receivables.store.js';

@Controller('payments')
export class ReceivablesController {
  constructor(private readonly service: ReceivablesService) {}

  @Get()
  async list(@Req() request: BackendRequest): Promise<unknown> {
    try {
      const query = queryRecord(request); const filters: PaymentFilters = {};
      const after = queryString(query, 'page[after]'); const size = queryString(query, 'page[size]'); const sort = queryString(query, 'sort'); const statuses = queryStrings(query, 'filter[status]'); const orderIds = queryStrings(query, 'filter[orderId]');
      if (after !== undefined) filters.after = after; if (size !== undefined) filters.size = Number(size); if (sort !== undefined) filters.sort = sort; if (statuses !== undefined) filters.statuses = statuses; if (orderIds !== undefined) filters.orderIds = orderIds;
      return await this.service.listPayments(principalOf(request), filters);
    } catch (error) { throw problemForBackend(error, request); }
  }

  @Post()
  async create(@Req() request: BackendRequest, @Body() body: PaymentCreateInput, @Res({ passthrough: true }) reply: FastifyReply): Promise<unknown> {
    try { const value = await this.service.createPayment(principalOf(request), body, requestIdOf(request), transactionOf(request)); return this.write(value, reply, 201, '/api/v1/payments/' + value.id); } catch (error) { throw problemForBackend(error, request); }
  }

  @Get(':id')
  async get(@Req() request: BackendRequest, @Param('id') id: string, @Res({ passthrough: true }) reply: FastifyReply): Promise<unknown> {
    try { const value = await this.service.getPayment(principalOf(request), id); reply.header('etag', formatEtag(value.version)).header('cache-control', 'no-store'); return value; } catch (error) { throw problemForBackend(error, request, '/api/v1/payments/' + id); }
  }

  @Post(':id/proofs')
  async attachProof(@Req() request: BackendRequest, @Param('id') id: string, @Body() body: PaymentCommandInput, @Res({ passthrough: true }) reply: FastifyReply): Promise<unknown> {
    try { const value = await this.service.attachProof(principalOf(request), id, etagVersion(request), body, requestIdOf(request), transactionOf(request)); return this.write(value, reply, 200, '/api/v1/payments/' + id); } catch (error) { throw problemForBackend(error, request, '/api/v1/payments/' + id); }
  }

  @Post(':id/submit-review')
  async submitReview(@Req() request: BackendRequest, @Param('id') id: string, @Body() _body: PaymentCommandInput, @Res({ passthrough: true }) reply: FastifyReply): Promise<unknown> {
    try { const value = await this.service.submitReview(principalOf(request), id, etagVersion(request), requestIdOf(request), transactionOf(request)); return this.write(value, reply, 200, '/api/v1/payments/' + id); } catch (error) { throw problemForBackend(error, request, '/api/v1/payments/' + id); }
  }

  @Post(':id/review')
  async review(@Req() request: BackendRequest, @Param('id') id: string, @Body() body: PaymentCommandInput, @Res({ passthrough: true }) reply: FastifyReply): Promise<unknown> {
    try { const value = await this.service.review(principalOf(request), id, etagVersion(request), body, requestIdOf(request), transactionOf(request)); return this.write(value, reply, 200, '/api/v1/payments/' + id); } catch (error) { throw problemForBackend(error, request, '/api/v1/payments/' + id); }
  }

  @Post(':id/reverse')
  async reverse(@Req() request: BackendRequest, @Param('id') id: string, @Body() body: PaymentCommandInput, @Res({ passthrough: true }) reply: FastifyReply): Promise<unknown> {
    try { const value = await this.service.reverse(principalOf(request), id, etagVersion(request), body, requestIdOf(request), transactionOf(request)); return this.write(value, reply, 200, '/api/v1/payments/' + id); } catch (error) { throw problemForBackend(error, request, '/api/v1/payments/' + id); }
  }

  private write(value: { version: number }, reply: FastifyReply, status: number, href: string): unknown {
    reply.code(status).header('etag', formatEtag(value.version)).header('content-location', href).header('cache-control', 'no-store');
    if (status === 201) reply.header('location', href);
    return value;
  }
}
