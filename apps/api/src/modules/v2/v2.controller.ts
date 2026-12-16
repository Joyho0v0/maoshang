import { Body, Controller, Get, HttpCode, Inject, Optional, Param, Patch, Post, Req, Res } from '@nestjs/common';
import { createHash, createHmac, randomUUID } from 'node:crypto';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { Pool, PoolClient, QueryResultRow } from 'pg';
import { CsrfService } from '../auth/csrf/csrf.service.js';
import { SessionService } from '../identity/application/session.service.js';
import type { AuthorizationPrincipal, DataScopeGrant } from '../identity/domain/authz.js';
import { normalizeRequestId, buildProblem, ProblemError, RecoverableProblemError } from '../../common/http/problem.js';
import { DomainProblemError } from '../../common/http/domain-error.js';
import { problemForBackend } from '../../common/http/backend-controller.js';
import { parseEtag, formatEtag } from '../../common/http/etag.js';
import { canonicalRequestHash } from '../../common/security/canonical-request.js';
import { userCommandActor } from '../../common/security/command-actor.js';
import { FilesService, problemForFileError } from '../files/application/files.service.js';
import { ReceivablesService } from '../receivables/application/receivables.service.js';
import { InventoryService } from '../inventory/application/inventory.service.js';
import { OrdersService } from '../orders/application/orders.service.js';
import { TasksService } from '../operations/tasks/application/tasks.service.js';
import { DeliveryPlanService } from '../operations/delivery/application/delivery-plan.service.js';
import { DeliveryExceptionService } from '../operations/delivery/application/delivery-exception.service.js';
import { DeliveryProgressService } from '../operations/delivery/application/delivery-progress.service.js';
import type { BusinessContractProfile } from './local-business-contract.js';
import { CommandFailureError, IdempotencyConflictError, type CommandStatus } from '../integration/idempotency/in-memory-idempotency-store.js';
import { IDEMPOTENCY_REPOSITORY, IdempotencyOwnershipLostError, isPostgresTimeoutError, type PostgresClaim, type PostgresIdempotencyRepository } from '../integration/idempotency/postgres-idempotency-repository.js';
import { projectOrderV2, validateV2LinePricing } from './v2-domain.js';
import { toV2Problem } from '../../common/http/v2-problem-projection.js';

type V2Request = FastifyRequest & { user?: AuthorizationPrincipal };
type JsonObject = Record<string, unknown>;
const TASK_COMMAND_OPERATION_IDS = new Set(['createTaskV2', 'updateTaskV2', 'startTaskV2', 'completeTaskV2', 'cancelTaskV2', 'reopenTaskV2', 'reassignTaskV2', 'addTaskDependencyV2', 'removeTaskDependencyV2', 'createTaskCommentV2', 'detachTaskCommentAttachmentV2']);
const TASK_SCOPED_WRITE_OPERATION_IDS = new Set(['addTaskDependencyV2', 'removeTaskDependencyV2', 'createTaskCommentV2', 'detachTaskCommentAttachmentV2']);
const DELIVERY_EXCEPTION_COMMAND_OPERATION_IDS = new Set(['reportDeliveryExceptionV2', 'resolveDeliveryExceptionV2']);
const DELIVERY_PROGRESS_COMMAND_OPERATION_IDS = new Set(['startDeliveryV2', 'completeDeliveryMilestoneV2', 'skipDeliveryMilestoneV2']);
type Stage = 'INITIAL_CONTACT' | 'QUOTING' | 'QUOTE_FOLLOW_UP' | 'DEPOSIT_PENDING' | 'DEPOSIT_CONFIRMED' | 'FULFILLMENT' | 'FOB_COMPLETED' | 'CLOSED';
type Status = 'DRAFT' | 'CONFIRMED' | 'FULFILLED' | 'CANCELLED';

interface ProductRow extends QueryResultRow { id: string; organization_id: string; version: number | string; created_at: Date; updated_at: Date; product_code: string; name: string; unit: string; description: string | null; category_id: string | null; status: 'ACTIVE' | 'INACTIVE'; metadata: JsonObject }
interface SkuRow extends QueryResultRow { id: string; organization_id: string; version: number | string; created_at: Date; updated_at: Date; product_id: string; sku_code: string; name: string; unit: string; base_unit: string; tracking_mode: 'NONE' | 'LOT' | 'SERIAL'; standardization_mode: 'STRICT' | 'SIMPLE' | 'NONE' | null; low_stock_threshold: string; price: string | null; status: 'ACTIVE' | 'INACTIVE'; metadata: JsonObject }
interface PolicyRow extends QueryResultRow { id: string; version: number | string; currency: string; unit_price: string; valid_from: Date; valid_to: Date | null; is_primary: boolean | null; risk_buffer_bps: number | null }
interface OrderRow extends QueryResultRow { id: string; organization_id: string; version: number | string; created_at: Date; updated_at: Date; customer_id: string; order_no: string; owner_user_id: string; business_group_id: string | null; currency: string; status: Status; stage: Stage; total_amount: string; metadata: JsonObject }
interface OrderItemRow extends QueryResultRow { id: string; order_id: string; line_id: string | null; item_kind: 'STANDARD' | 'NON_STANDARD'; sku_id: string | null; standardization_mode: 'STRICT' | 'SIMPLE' | 'NONE' | null; item_name: string; unit: string; quantity: string; unit_price: string; line_amount: string; currency: string; order_currency_v2: string | null; source_price_currency: string | null; source_unit_price: string | null; effective_unit_price_v2: string | null; line_amount_v2: string | null; price_source_kind: 'CATALOG_POLICY' | 'MANUAL_QUOTE' | null; price_captured_at: Date | null; image_file_id: string | null; price_snapshot_v2_id: string | null; fx_snapshot_v2_id: string | null; source_kind: 'CATALOG_POLICY' | 'MANUAL_QUOTE' | null; source_currency: string | null; source_unit_price_v2: string | null; snapshot_captured_at: Date | null; fx_base_currency: string | null; fx_quote_currency: string | null; fx_raw_market_rate: string | null; fx_risk_buffer_bps: number | null; fx_effective_rate: string | null; fx_source: string | null; fx_captured_at: Date | null }

interface LineContext { itemKind: 'STANDARD' | 'NON_STANDARD'; skuId: string | null; name: string; unit: string; quantity: string; sourceCurrency: string; sourceUnitPrice: string; effectiveUnitPrice: string; lineAmount: string; standardizationMode: 'STRICT' | 'SIMPLE' | 'NONE'; sourceKind: 'CATALOG_POLICY' | 'MANUAL_QUOTE'; policyId: string | null; fx: FxContext | null; imageFileId: string | null; lineId: string }
interface FxContext { baseCurrency: string; quoteCurrency: string; rawMarketRate: string; riskBufferBps: number; effectiveRate: string; source: string; capturedAt: string }

type SortResource = 'PRODUCT' | 'SKU' | 'ORDER' | 'INVENTORY_BALANCE' | 'INVENTORY_MOVEMENT' | 'INVENTORY_RESERVATION' | 'INVENTORY_OBSERVATION' | 'PAYMENT';
type SortValueType = 'text' | 'timestamp' | 'uuid';
interface SortPlan { expression: string; rowKey: string; valueType: SortValueType; direction: 'ASC' | 'DESC' }
interface CursorTuple { value: string; id: string }

const SORT_COLUMNS: Record<SortResource, Readonly<Record<string, { readonly sql: string; readonly rowKey: string; readonly valueType: SortValueType }>>> = {
  PRODUCT: {
    name: { sql: 'p.name COLLATE "C"', rowKey: 'name', valueType: 'text' }, status: { sql: 'p.status COLLATE "C"', rowKey: 'status', valueType: 'text' }, id: { sql: 'p.id', rowKey: 'id', valueType: 'uuid' },
    createdAt: { sql: 'p.created_at', rowKey: 'created_at', valueType: 'timestamp' }, updatedAt: { sql: 'p.updated_at', rowKey: 'updated_at', valueType: 'timestamp' },
  },
  SKU: {
    skuCode: { sql: 's.sku_code COLLATE "C"', rowKey: 'sku_code', valueType: 'text' }, name: { sql: 's.name COLLATE "C"', rowKey: 'name', valueType: 'text' }, status: { sql: 's.status COLLATE "C"', rowKey: 'status', valueType: 'text' }, id: { sql: 's.id', rowKey: 'id', valueType: 'uuid' },
    createdAt: { sql: 's.created_at', rowKey: 'created_at', valueType: 'timestamp' }, updatedAt: { sql: 's.updated_at', rowKey: 'updated_at', valueType: 'timestamp' },
  },
  ORDER: {
    orderNo: { sql: 'o.order_no COLLATE "C"', rowKey: 'order_no', valueType: 'text' }, status: { sql: 'o.status COLLATE "C"', rowKey: 'status', valueType: 'text' }, id: { sql: 'o.id', rowKey: 'id', valueType: 'uuid' },
    createdAt: { sql: 'o.created_at', rowKey: 'created_at', valueType: 'timestamp' }, updatedAt: { sql: 'o.updated_at', rowKey: 'updated_at', valueType: 'timestamp' },
  },
  INVENTORY_BALANCE: {
    createdAt: { sql: 'b.created_at', rowKey: 'created_at', valueType: 'timestamp' }, updatedAt: { sql: 'b.updated_at', rowKey: 'updated_at', valueType: 'timestamp' },
  },
  INVENTORY_MOVEMENT: {
    occurredAt: { sql: 'm.occurred_at', rowKey: 'occurred_at', valueType: 'timestamp' }, createdAt: { sql: 'm.created_at', rowKey: 'created_at', valueType: 'timestamp' },
  },
  INVENTORY_RESERVATION: {
    updatedAt: { sql: 'r.updated_at', rowKey: 'updated_at', valueType: 'timestamp' }, createdAt: { sql: 'r.created_at', rowKey: 'created_at', valueType: 'timestamp' },
  },
  INVENTORY_OBSERVATION: {
    observedAt: { sql: 'o.observed_at', rowKey: 'observed_at', valueType: 'timestamp' }, createdAt: { sql: 'o.created_at', rowKey: 'created_at', valueType: 'timestamp' },
  },
  PAYMENT: {
    updatedAt: { sql: 'p.updated_at', rowKey: 'updated_at', valueType: 'timestamp' }, createdAt: { sql: 'p.created_at', rowKey: 'created_at', valueType: 'timestamp' },
  },
};

@Controller('api/v2')
export class V2Controller {
  constructor(
    @Inject('DATABASE_POOL') private readonly pool: Pool,
    @Inject(IDEMPOTENCY_REPOSITORY) private readonly idempotency: PostgresIdempotencyRepository,
    private readonly csrf: CsrfService,
    private readonly sessions: SessionService,
    private readonly files: FilesService,
    private readonly receivables: ReceivablesService,
    private readonly inventory: InventoryService,
    private readonly orders: OrdersService,
    @Optional() private readonly tasks?: TasksService,
    @Optional() private readonly deliveryPlans?: DeliveryPlanService,
    @Optional() private readonly deliveryExceptions?: DeliveryExceptionService,
    @Optional() private readonly deliveryProgress?: DeliveryProgressService,
    @Optional() @Inject('LOCAL_BUSINESS_CONTRACT') private readonly localBusinessContract?: BusinessContractProfile,
  ) {}

  @Get('auth/csrf')
  getCsrf(@Req() request: V2Request, @Res({ passthrough: true }) reply: FastifyReply): JsonObject {
    const sessionId = request.cookies?.session_id ?? randomUUID();
    if (request.cookies?.session_id === undefined) reply.setCookie('session_id', sessionId, { httpOnly: true, sameSite: 'lax', path: '/' });
    reply.header('cache-control', 'no-store');
    return { ...this.csrf.bootstrap(`session:${sessionId}`) };
  }

  @Get('auth/sessions/current')
  async getCurrentSession(@Req() request: V2Request, @Res({ passthrough: true }) reply: FastifyReply): Promise<JsonObject> {
    const token = request.cookies?.session_id;
    if (typeof token !== 'string') throw this.problem(401, 'AUTHENTICATION_REQUIRED', 'Authentication required', request);
    const session = await this.sessions.getCurrentSession(token, requestId(request));
    reply.header('cache-control', 'no-store');
    return { userId: session.user.id, organizationId: session.organizationId, expiresAt: session.user.data.status === 'ACTIVE' ? new Date(Date.now() + 8 * 60 * 60 * 1000).toISOString() : new Date().toISOString() };
  }

  @Get('commands/status')
  async commandStatus(@Req() request: V2Request, @Res({ passthrough: true }) reply: FastifyReply): Promise<CommandStatus> {
    const principal = principalOf(request);
    const key = header(request, 'idempotency-key');
    const operationId = header(request, 'x-command-operation');
    if (key === undefined || operationId === undefined) throw this.problem(400, 'VALIDATION_FAILED', 'Idempotency-Key and X-Command-Operation are required', request);
    if ((operationId === 'updateDeliveryV2' || DELIVERY_EXCEPTION_COMMAND_OPERATION_IDS.has(operationId) || DELIVERY_PROGRESS_COMMAND_OPERATION_IDS.has(operationId))
      && this.localBusinessContract !== 'JOYHO40_LOCAL') {
      throw this.problem(404, 'COMMAND_NOT_FOUND', 'Command not found', request);
    }
    if (TASK_SCOPED_WRITE_OPERATION_IDS.has(operationId) && this.localBusinessContract !== 'JOYHO40_LOCAL') {
      throw this.problem(404, 'COMMAND_NOT_FOUND', 'Command not found', request);
    }
    let taskScopedWriteStatus: Awaited<ReturnType<PostgresIdempotencyRepository['statusByKeyV2ForAuthorization']>>;
    let status: CommandStatus | undefined;
    if (operationId === 'updateDeliveryV2') {
      if (this.deliveryPlans === undefined) throw this.problem(500, 'INTERNAL_ERROR', 'Local Delivery security provider is unavailable', request);
      const sessionToken = request.cookies?.session_id;
      if (typeof sessionToken !== 'string' || sessionToken.length === 0) throw this.problem(401, 'AUTHENTICATION_REQUIRED', 'Authentication required', request);
      let deliveryAuthorization: Awaited<ReturnType<PostgresIdempotencyRepository['statusByKeyV2ForAuthorization']>>;
      try {
        deliveryAuthorization = await this.idempotency.withTransaction(async (client) => {
          const found = await this.idempotency.statusByKeyV2ForAuthorization(client, { actorId: principal.userId, organizationId: principal.organizationId, operationId, idempotencyKey: key });
          if (found === undefined) return undefined;
          try {
            await this.deliveryPlans?.authorizeCommandStatus({
              client,
              principal,
              sessionToken,
              authorizationResource: found.authorizationResource,
            });
          } catch (error) {
            if (error instanceof DomainProblemError && (error.status === 403 || error.status === 404)) {
              throw this.problem(404, 'COMMAND_NOT_FOUND', 'Command not found', request);
            }
            throw error;
          }
          return found;
        });
      } catch (error) {
        if (!isPostgresTimeoutError(error)) {
          throw error;
        }
        reply.header('cache-control', 'no-store').header('content-location', '/api/v2/commands/status').header('retry-after', '1');
        throw new RecoverableProblemError(buildProblem({
          status: 503,
          code: 'DEPENDENCY_UNAVAILABLE',
          title: 'Command status temporarily unavailable',
          requestId: requestId(request),
          retryable: true,
        }));
      }
      if (deliveryAuthorization === undefined) throw this.problem(404, 'COMMAND_NOT_FOUND', 'Command not found', request);
      taskScopedWriteStatus = undefined;
      status = deliveryAuthorization.status;
    } else if (DELIVERY_EXCEPTION_COMMAND_OPERATION_IDS.has(operationId)) {
      if (this.deliveryExceptions === undefined) throw this.problem(500, 'INTERNAL_ERROR', 'Local Delivery security provider is unavailable', request);
      const sessionToken = request.cookies?.session_id;
      if (typeof sessionToken !== 'string' || sessionToken.length === 0) throw this.problem(401, 'AUTHENTICATION_REQUIRED', 'Authentication required', request);
      let deliveryAuthorization: Awaited<ReturnType<PostgresIdempotencyRepository['statusByKeyV2ForAuthorization']>>;
      try {
        deliveryAuthorization = await this.idempotency.withTransaction(async (client) => {
          const found = await this.idempotency.statusByKeyV2ForAuthorization(client, { actorId: principal.userId, organizationId: principal.organizationId, operationId, idempotencyKey: key });
          if (found === undefined) return undefined;
          try {
            await this.deliveryExceptions?.authorizeCommandStatus({
              client,
              principal,
              sessionToken,
              authorizationResource: found.authorizationResource,
            });
          } catch (error) {
            if (error instanceof DomainProblemError && (error.status === 403 || error.status === 404)) {
              throw this.problem(404, 'COMMAND_NOT_FOUND', 'Command not found', request);
            }
            throw error;
          }
          return found;
        });
      } catch (error) {
        if (!isPostgresTimeoutError(error)) throw error;
        reply.header('cache-control', 'no-store').header('content-location', '/api/v2/commands/status').header('retry-after', '1');
        throw new RecoverableProblemError(buildProblem({
          status: 503,
          code: 'DEPENDENCY_UNAVAILABLE',
          title: 'Command status temporarily unavailable',
          requestId: requestId(request),
          retryable: true,
        }));
      }
      if (deliveryAuthorization === undefined) throw this.problem(404, 'COMMAND_NOT_FOUND', 'Command not found', request);
      taskScopedWriteStatus = undefined;
      status = deliveryAuthorization.status;
    } else if (DELIVERY_PROGRESS_COMMAND_OPERATION_IDS.has(operationId)) {
      if (this.deliveryProgress === undefined) throw this.problem(500, 'INTERNAL_ERROR', 'Local Delivery security provider is unavailable', request);
      const sessionToken = request.cookies?.session_id;
      if (typeof sessionToken !== 'string' || sessionToken.length === 0) throw this.problem(401, 'AUTHENTICATION_REQUIRED', 'Authentication required', request);
      let deliveryAuthorization: Awaited<ReturnType<PostgresIdempotencyRepository['statusByKeyV2ForAuthorization']>>;
      try {
        deliveryAuthorization = await this.idempotency.withTransaction(async (client) => {
          const found = await this.idempotency.statusByKeyV2ForAuthorization(client, { actorId: principal.userId, organizationId: principal.organizationId, operationId, idempotencyKey: key });
          if (found === undefined) return undefined;
          try {
            await this.deliveryProgress?.authorizeCommandStatus({ client, principal, sessionToken, authorizationResource: found.authorizationResource });
          } catch (error) {
            if (error instanceof DomainProblemError && (error.status === 403 || error.status === 404)) throw this.problem(404, 'COMMAND_NOT_FOUND', 'Command not found', request);
            throw error;
          }
          return found;
        });
      } catch (error) {
        if (!isPostgresTimeoutError(error)) throw error;
        reply.header('cache-control', 'no-store').header('content-location', '/api/v2/commands/status').header('retry-after', '1');
        throw new RecoverableProblemError(buildProblem({ status: 503, code: 'DEPENDENCY_UNAVAILABLE', title: 'Command status temporarily unavailable', requestId: requestId(request), retryable: true }));
      }
      if (deliveryAuthorization === undefined) throw this.problem(404, 'COMMAND_NOT_FOUND', 'Command not found', request);
      taskScopedWriteStatus = undefined;
      status = deliveryAuthorization.status;
    } else if (TASK_SCOPED_WRITE_OPERATION_IDS.has(operationId)) {
      taskScopedWriteStatus = await this.idempotency.withTransaction((client) => this.idempotency.statusByKeyV2ForAuthorization(client, { actorId: principal.userId, organizationId: principal.organizationId, operationId, idempotencyKey: key }));
      status = taskScopedWriteStatus?.status;
    } else {
      status = await this.idempotency.withTransaction((client) => this.idempotency.statusByKeyV2(client, { actorId: principal.userId, organizationId: principal.organizationId, operationId, idempotencyKey: key }));
      taskScopedWriteStatus = undefined;
    }
    if (status === undefined) throw this.problem(404, 'COMMAND_NOT_FOUND', 'Command not found', request);
    if (this.localBusinessContract === 'JOYHO40_LOCAL' && TASK_COMMAND_OPERATION_IDS.has(operationId)) {
      if (this.tasks === undefined) throw this.problem(500, 'INTERNAL_ERROR', 'Local Tasks security provider is unavailable', request);
      try {
        await this.tasks.authorizeCommandStatus(principal, operationId, taskScopedWriteStatus === undefined ? status : { ...status, authorizationResource: taskScopedWriteStatus.authorizationResource }, this.pool);
      } catch (error) {
        if (error instanceof DomainProblemError && (error.status === 403 || error.status === 404)) throw this.problem(404, 'COMMAND_NOT_FOUND', 'Command not found', request);
        throw error;
      }
    }
    reply.header('cache-control', 'no-store').header('content-location', '/api/v2/commands/status');
    if (status.state === 'IN_PROGRESS' || status.state === 'RECOVERY_REQUIRED') reply.header('retry-after', String(Math.max(1, Math.ceil(status.retryAfterMs / 1000))));
    if (this.localBusinessContract === 'JOYHO40_LOCAL' && TASK_COMMAND_OPERATION_IDS.has(operationId) && status.state === 'FAILED' && status.problem !== null) {
      return { ...status, problem: toV2Problem(status.problem) };
    }
    return status;
  }

  @Get('products')
  async listProducts(@Req() request: V2Request, @Res({ passthrough: true }) reply: FastifyReply): Promise<JsonObject> {
    const principal = principalOf(request); requirePermission(principal, 'catalog.read', 'ORGANIZATION');
    const query = queryOf(request); const status = stringValue(query['filter[status]']); const sort = stringValue(query.sort) ?? '-updatedAt,-id'; const size = pageSize(query['page[size]']);
    const plan = sortPlan('PRODUCT', sort); const cursor = checkedCursor(request, stringValue(query['page[after]']), principal, 'listProductsV2', 'PRODUCT', sort, status === undefined ? {} : { status }, size);
    const values: unknown[] = [principal.organizationId]; const conditions = ['p.organization_id = $1'];
    if (status !== undefined) { values.push(status); conditions.push(`p.status = $${values.length}`); }
    if (cursor !== undefined) conditions.push(cursorPredicate(plan, 'p', cursor, values));
    values.push(size + 1);
    const result = await this.pool.query<ProductRow>(`SELECT p.id, p.organization_id, p.version, p.created_at, p.updated_at, p.product_code, p.name, p.unit, p.description, p.category_id, p.status, p.metadata,${cursorSelection(plan)} FROM catalog.product p WHERE ${conditions.join(' AND ')} ORDER BY ${plan.expression} ${plan.direction}, p.id ${plan.direction} LIMIT $${values.length}`, values);
    const rows = result.rows.slice(0, size); const last = rows.at(-1); const hasNext = result.rows.length > size;
    reply.header('cache-control', 'no-store');
    return { data: rows.map(productApi), page: { hasNext, nextCursor: hasNext && last !== undefined ? makeCursor(principal, 'listProductsV2', 'PRODUCT', sort, status === undefined ? {} : { status }, size, tupleFromRow(last, plan)) : null } };
  }

  @Post('products')
  async createProduct(@Req() request: V2Request, @Body() body: JsonObject, @Res({ passthrough: true }) reply: FastifyReply): Promise<unknown> {
    const principal = principalOf(request);
    return this.mutate(request, reply, 'createProductV2', 201, async (client) => {
      requirePermission(principal, 'catalog.write', 'ORGANIZATION');
      const id = randomUUID();
      await client.query(`INSERT INTO catalog.product (id, organization_id, product_code, name, unit, description, category_id, metadata) VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb)`, [id, principal.organizationId, stringRequired(body, 'productCode'), stringRequired(body, 'name'), stringRequired(body, 'unit'), stringOptional(body, 'description') ?? null, stringOptional(body, 'categoryId') ?? null, JSON.stringify(objectOptional(body, 'metadata') ?? {})]);
      await appendAudit(client, principal, 'catalog.product.created', 'PRODUCT', id, requestId(request));
      await appendOutbox(client, principal.organizationId, id, 'catalog.product.created', requestId(request));
      const row = await client.query<ProductRow>('SELECT id, organization_id, version, created_at, updated_at, product_code, name, unit, description, category_id, status, metadata FROM catalog.product WHERE organization_id=$1 AND id=$2', [principal.organizationId, id]);
      const value = productApi(row.rows[0]!); const href = `/api/v2/products/${id}`;
      return { body: value, resource: { type: 'PRODUCT', id, version: Number(row.rows[0]!.version), href }, headers: { location: href, 'cache-control': 'no-store', etag: formatEtag(Number(row.rows[0]!.version)) } };
    });
  }

  @Get('products/:id')
  async getProduct(@Req() request: V2Request, @Param('id') id: string, @Res({ passthrough: true }) reply: FastifyReply): Promise<JsonObject> {
    const principal = principalOf(request); requirePermission(principal, 'catalog.read', 'ORGANIZATION');
    const result = await this.pool.query<ProductRow>('SELECT id, organization_id, version, created_at, updated_at, product_code, name, unit, description, category_id, status, metadata FROM catalog.product WHERE organization_id=$1 AND id=$2', [principal.organizationId, id]);
    const row = result.rows[0]; if (row === undefined) throw this.problem(404, 'RESOURCE_NOT_FOUND', 'Resource not found', request);
    reply.header('cache-control', 'no-store').header('etag', formatEtag(Number(row.version))); return productApi(row);
  }

  @Patch('products/:id')
  async updateProduct(@Req() request: V2Request, @Param('id') id: string, @Body() body: JsonObject, @Res({ passthrough: true }) reply: FastifyReply): Promise<unknown> {
    const principal = principalOf(request); const expected = etag(request);
    return this.mutate(request, reply, 'updateProductV2', 200, async (client) => {
      requirePermission(principal, 'catalog.write', 'ORGANIZATION');
      const current = await client.query<ProductRow>('SELECT id, organization_id, version, created_at, updated_at, product_code, name, unit, description, category_id, status, metadata FROM catalog.product WHERE organization_id=$1 AND id=$2 FOR UPDATE', [principal.organizationId, id]);
      if (current.rows[0] === undefined) throw this.problem(404, 'RESOURCE_NOT_FOUND', 'Resource not found', request);
      if (Number(current.rows[0].version) !== expected) throw versionProblem(request, Number(current.rows[0].version), `/api/v2/products/${id}`);
      await client.query(`UPDATE catalog.product SET name=COALESCE($3,name), unit=COALESCE($4,unit), description=CASE WHEN $5::boolean THEN $6 ELSE description END, category_id=CASE WHEN $7::boolean THEN $8::uuid ELSE category_id END, metadata=CASE WHEN $9::boolean THEN $10::jsonb ELSE metadata END, version=version+1, updated_at=clock_timestamp() WHERE organization_id=$1 AND id=$2 AND version=$11`, [principal.organizationId, id, stringOptional(body, 'name'), stringOptional(body, 'unit'), Object.hasOwn(body, 'description'), stringOptional(body, 'description'), Object.hasOwn(body, 'categoryId'), stringOptional(body, 'categoryId'), Object.hasOwn(body, 'metadata'), JSON.stringify(objectOptional(body, 'metadata') ?? {}), expected]);
      await appendAudit(client, principal, 'catalog.product.updated', 'PRODUCT', id, requestId(request)); await appendOutbox(client, principal.organizationId, id, 'catalog.product.updated', requestId(request));
      const row = (await client.query<ProductRow>('SELECT id, organization_id, version, created_at, updated_at, product_code, name, unit, description, category_id, status, metadata FROM catalog.product WHERE organization_id=$1 AND id=$2', [principal.organizationId, id])).rows[0]!; const href = `/api/v2/products/${id}`; return { body: productApi(row), resource: { type: 'PRODUCT', id, version: Number(row.version), href }, headers: { 'cache-control': 'no-store', etag: formatEtag(Number(row.version)) } };
    });
  }

  @Get('skus')
  async listSkus(@Req() request: V2Request, @Res({ passthrough: true }) reply: FastifyReply): Promise<JsonObject> {
    const principal = principalOf(request); requirePermission(principal, 'catalog.read', 'ORGANIZATION'); const query = queryOf(request); const status = stringValue(query['filter[status]']); const sort = stringValue(query.sort) ?? '-updatedAt,-id'; const size = pageSize(query['page[size]']); const plan = sortPlan('SKU', sort); const cursor = checkedCursor(request, stringValue(query['page[after]']), principal, 'listSkusV2', 'SKU', sort, status === undefined ? {} : { status }, size);
    const values: unknown[] = [principal.organizationId]; const conditions = ['s.organization_id=$1']; if (status !== undefined) { values.push(status); conditions.push(`s.status=$${values.length}`); } if (cursor !== undefined) conditions.push(cursorPredicate(plan, 's', cursor, values)); values.push(size + 1);
    const result = await this.pool.query<SkuRow>(`SELECT s.id,s.organization_id,s.version,s.created_at,s.updated_at,s.product_id,s.sku_code,s.name,s.unit,s.base_unit,s.tracking_mode,s.standardization_mode,s.low_stock_threshold::text,s.price::text,s.status,s.metadata,${cursorSelection(plan)} FROM catalog.sku s WHERE ${conditions.join(' AND ')} ORDER BY ${plan.expression} ${plan.direction}, s.id ${plan.direction} LIMIT $${values.length}`, values); const rows = result.rows.slice(0, size); const last = rows.at(-1); const hasNext = result.rows.length > size;
    reply.header('cache-control', 'no-store'); return { data: await Promise.all(rows.map((row) => this.skuApi(row, this.pool))), page: { hasNext, nextCursor: hasNext && last !== undefined ? makeCursor(principal, 'listSkusV2', 'SKU', sort, status === undefined ? {} : { status }, size, tupleFromRow(last, plan)) : null } };
  }

  @Post('skus')
  async createSku(@Req() request: V2Request, @Body() body: JsonObject, @Res({ passthrough: true }) reply: FastifyReply): Promise<unknown> {
    const principal = principalOf(request); return this.mutate(request, reply, 'createSkuV2', 201, async (client) => { requirePermission(principal, 'catalog.write', 'ORGANIZATION'); const id = randomUUID(); const unit = stringRequired(body, 'unit'); const mode = stringRequired(body, 'standardizationMode'); const result = await client.query<SkuRow>(`INSERT INTO catalog.sku (id,organization_id,product_id,sku_code,name,unit,base_unit,tracking_mode,standardization_mode,low_stock_threshold,metadata) VALUES ($1,$2,$3,$4,$5,$6,COALESCE($7,$6),COALESCE($8,'NONE'),$9,COALESCE($10,'0')::numeric,$11::jsonb) RETURNING id,organization_id,version,created_at,updated_at,product_id,sku_code,name,unit,base_unit,tracking_mode,standardization_mode,low_stock_threshold::text,price::text,status,metadata`, [id, principal.organizationId, stringRequired(body, 'productId'), stringRequired(body, 'skuCode'), stringRequired(body, 'name'), unit, stringOptional(body, 'baseUnit'), stringOptional(body, 'trackingMode'), mode, stringOptional(body, 'lowStockThreshold'), JSON.stringify(objectOptional(body, 'metadata') ?? {})]); const row = result.rows[0]!; await appendAudit(client, principal, 'catalog.sku.created', 'SKU', id, requestId(request)); await appendOutbox(client, principal.organizationId, id, 'catalog.sku.created', requestId(request)); const href = `/api/v2/skus/${id}`; return { body: await this.skuApi(row, client), resource: { type: 'SKU', id, version: Number(row.version), href }, headers: { location: href, 'cache-control': 'no-store', etag: formatEtag(Number(row.version)) } }; });
  }

  @Get('skus/:id')
  async getSku(@Req() request: V2Request, @Param('id') id: string, @Res({ passthrough: true }) reply: FastifyReply): Promise<JsonObject> { const principal = principalOf(request); requirePermission(principal, 'catalog.read', 'ORGANIZATION'); const row = (await this.pool.query<SkuRow>('SELECT id,organization_id,version,created_at,updated_at,product_id,sku_code,name,unit,base_unit,tracking_mode,standardization_mode,low_stock_threshold::text,price::text,status,metadata FROM catalog.sku WHERE organization_id=$1 AND id=$2', [principal.organizationId, id])).rows[0]; if (row === undefined) throw this.problem(404, 'RESOURCE_NOT_FOUND', 'Resource not found', request); reply.header('cache-control', 'no-store').header('etag', formatEtag(Number(row.version))); return this.skuApi(row, this.pool); }

  @Patch('skus/:id')
  async updateSku(@Req() request: V2Request, @Param('id') id: string, @Body() body: JsonObject, @Res({ passthrough: true }) reply: FastifyReply): Promise<unknown> {
    const principal = principalOf(request);
    const expected = etag(request);
    return this.mutate(request, reply, 'updateSkuV2', 200, async (client) => {
      requirePermission(principal, 'catalog.write', 'ORGANIZATION');
      const current = (await client.query<SkuRow>('SELECT id,organization_id,version,created_at,updated_at,product_id,sku_code,name,unit,base_unit,tracking_mode,standardization_mode,low_stock_threshold::text,price::text,status,metadata FROM catalog.sku WHERE organization_id=$1 AND id=$2 FOR UPDATE', [principal.organizationId, id])).rows[0];
      if (current === undefined) throw this.problem(404, 'RESOURCE_NOT_FOUND', 'Resource not found', request);
      if (Number(current.version) !== expected) throw versionProblem(request, Number(current.version), `/api/v2/skus/${id}`);

      await client.query(`UPDATE catalog.sku SET name=COALESCE($3,name),unit=COALESCE($4,unit),base_unit=COALESCE($5,base_unit),tracking_mode=COALESCE($6,tracking_mode),standardization_mode=COALESCE($7,standardization_mode),low_stock_threshold=COALESCE($8::numeric,low_stock_threshold),metadata=COALESCE($9::jsonb,metadata),version=version+1,updated_at=clock_timestamp() WHERE organization_id=$1 AND id=$2 AND version=$10`, [principal.organizationId, id, stringOptional(body, 'name'), stringOptional(body, 'unit'), stringOptional(body, 'baseUnit'), stringOptional(body, 'trackingMode'), stringOptional(body, 'standardizationMode'), stringOptional(body, 'lowStockThreshold'), Object.hasOwn(body, 'metadata') ? JSON.stringify(objectOptional(body, 'metadata') ?? {}) : null, expected]);
      const policyMutation = objectOptional(body, 'pricePolicy');
      if (policyMutation !== undefined) await this.applyPricePolicy(client, principal.organizationId, id, policyMutation, request);
      await appendAudit(client, principal, policyMutation === undefined ? 'catalog.sku.updated' : 'catalog.price_policy.changed', 'SKU', id, requestId(request));
      await appendOutbox(client, principal.organizationId, id, policyMutation === undefined ? 'catalog.sku.updated' : 'catalog.price_policy.changed', requestId(request));
      const row = (await client.query<SkuRow>('SELECT id,organization_id,version,created_at,updated_at,product_id,sku_code,name,unit,base_unit,tracking_mode,standardization_mode,low_stock_threshold::text,price::text,status,metadata FROM catalog.sku WHERE organization_id=$1 AND id=$2', [principal.organizationId, id])).rows[0]!;
      const href = `/api/v2/skus/${id}`;
      return { body: await this.skuApi(row, client), resource: { type: 'SKU', id, version: Number(row.version), href }, headers: { 'cache-control': 'no-store', etag: formatEtag(Number(row.version)) } };
    });
  }

  @Get('orders')
  async listOrders(@Req() request: V2Request, @Res({ passthrough: true }) reply: FastifyReply): Promise<JsonObject> { const principal = principalOf(request); requirePermission(principal, 'order.read', 'ORDER'); const query = queryOf(request); const status = stringValue(query['filter[status]']); const sort = stringValue(query.sort) ?? '-updatedAt,-id'; const size = pageSize(query['page[size]']); const plan = sortPlan('ORDER', sort); const cursor = checkedCursor(request, stringValue(query['page[after]']), principal, 'listOrdersV2', 'ORDER', sort, status === undefined ? {} : { status }, size); const values: unknown[] = [principal.organizationId]; const conditions = ['o.organization_id=$1']; addScope(conditions, values, principal, 'o'); if (status !== undefined) { values.push(status); conditions.push(`o.status=$${values.length}`); } if (cursor !== undefined) conditions.push(cursorPredicate(plan, 'o', cursor, values)); values.push(size + 1); const result = await this.pool.query<OrderRow>(`SELECT o.id,o.organization_id,o.version,o.created_at,o.updated_at,o.customer_id,o.order_no,o.owner_user_id,o.business_group_id,o.currency,o.status,o.stage,o.total_amount::text,o.metadata,${cursorSelection(plan)} FROM orders.order_header o WHERE ${conditions.join(' AND ')} ORDER BY ${plan.expression} ${plan.direction}, o.id ${plan.direction} LIMIT $${values.length}`, values); const rows = result.rows.slice(0, size); const data = await Promise.all(rows.map((row) => this.orderApi(row, this.pool, principal))); const last = rows.at(-1); const hasNext = result.rows.length > size; reply.header('cache-control', 'no-store'); return { data, page: { hasNext, nextCursor: hasNext && last !== undefined ? makeCursor(principal, 'listOrdersV2', 'ORDER', sort, status === undefined ? {} : { status }, size, tupleFromRow(last, plan)) : null } }; }

  @Post('orders')
  async createOrder(@Req() request: V2Request, @Body() body: JsonObject, @Res({ passthrough: true }) reply: FastifyReply): Promise<unknown> { const principal = principalOf(request); return this.mutate(request, reply, 'createOrderV2', 201, async (client, claim) => { requirePermission(principal, 'order.create', 'ORDER'); const orderId = randomUUID(); const currency = stringRequired(body, 'currency'); const lines = arrayRequired(body, 'lines'); const customerId = stringRequired(body, 'customerId'); const orderNo = stringRequired(body, 'orderNo'); const group = primaryGroup(principal); await client.query(`INSERT INTO orders.order_header (id,organization_id,customer_id,order_no,owner_user_id,business_group_id,currency,stage,total_amount,metadata) VALUES ($1,$2,$3,$4,$5,$6,$7,'INITIAL_CONTACT',0,$8::jsonb)`, [orderId, principal.organizationId, customerId, orderNo, principal.userId, group, currency, JSON.stringify(objectOptional(body, 'metadata') ?? {})]); const seenImages = new Set<string>(); let total = '0.0000'; for (const [index, raw] of lines.entries()) { const line = object(raw); const prepared = await this.prepareLine(client, principal, currency, line, seenImages, request); prepared.lineId = randomUUID(); total = addAmount(total, prepared.lineAmount); await this.insertPreparedLine(client, principal, orderId, index + 1, prepared, principal.userId, group, 'order.create', claim.commandId); } await client.query('UPDATE orders.order_header SET total_amount=$3::numeric WHERE organization_id=$1 AND id=$2', [principal.organizationId, orderId, total]); await appendAudit(client, principal, 'order.created', 'ORDER', orderId, requestId(request)); await appendOutbox(client, principal.organizationId, orderId, 'order.created', requestId(request)); const row = (await client.query<OrderRow>('SELECT id,organization_id,version,created_at,updated_at,customer_id,order_no,owner_user_id,business_group_id,currency,status,stage,total_amount::text,metadata FROM orders.order_header WHERE organization_id=$1 AND id=$2', [principal.organizationId, orderId])).rows[0]!; const href = `/api/v2/orders/${orderId}`; return { body: await this.orderApi(row, client, principal), resource: { type: 'ORDER', id: orderId, version: Number(row.version), href }, headers: { location: href, 'cache-control': 'no-store', etag: formatEtag(Number(row.version)) } }; }); }

  @Get('orders/:id')
  async getOrder(@Req() request: V2Request, @Param('id') id: string, @Res({ passthrough: true }) reply: FastifyReply): Promise<JsonObject> { const principal = principalOf(request); requirePermission(principal, 'order.read', 'ORDER'); const row = (await this.pool.query<OrderRow>('SELECT id,organization_id,version,created_at,updated_at,customer_id,order_no,owner_user_id,business_group_id,currency,status,stage,total_amount::text,metadata FROM orders.order_header WHERE organization_id=$1 AND id=$2', [principal.organizationId, id])).rows[0]; if (row === undefined || !visible(principal, row)) throw this.problem(404, 'RESOURCE_NOT_FOUND', 'Resource not found', request); reply.header('cache-control', 'no-store').header('etag', formatEtag(Number(row.version))); return this.orderApi(row, this.pool, principal); }

  @Patch('orders/:id')
  async updateOrder(@Req() request: V2Request, @Param('id') id: string, @Body() body: JsonObject, @Res({ passthrough: true }) reply: FastifyReply): Promise<unknown> { const principal = principalOf(request); const expected = etag(request); return this.mutate(request, reply, 'updateOrderV2', 200, async (client, claim) => { requirePermission(principal, 'order.update', 'ORDER'); const row = (await client.query<OrderRow>('SELECT id,organization_id,version,created_at,updated_at,customer_id,order_no,owner_user_id,business_group_id,currency,status,stage,total_amount::text,metadata FROM orders.order_header WHERE organization_id=$1 AND id=$2 FOR UPDATE', [principal.organizationId, id])).rows[0]; if (row === undefined || !visible(principal, row)) throw this.problem(404, 'RESOURCE_NOT_FOUND', 'Resource not found', request); if (Number(row.version) !== expected) throw versionProblem(request, Number(row.version), `/api/v2/orders/${id}`); if (row.status !== 'DRAFT' || !['INITIAL_CONTACT', 'QUOTING', 'QUOTE_FOLLOW_UP'].includes(row.stage)) throw stateProblem(request, id, row.status, 'ORDER'); if (Object.hasOwn(body, 'lines')) await this.replaceLines(client, principal, row, arrayRequired(body, 'lines'), request, claim.commandId); await client.query(`UPDATE orders.order_header SET metadata=CASE WHEN $3::boolean THEN $4::jsonb ELSE metadata END,total_amount=COALESCE((SELECT COALESCE(sum(line_amount_v2),0) FROM orders.order_item WHERE organization_id=$1 AND order_id=$2),total_amount),version=version+1,updated_at=clock_timestamp() WHERE organization_id=$1 AND id=$2 AND version=$5`, [principal.organizationId, id, Object.hasOwn(body, 'metadata'), JSON.stringify(objectOptional(body, 'metadata') ?? {}), expected]); await appendAudit(client, principal, 'order.updated', 'ORDER', id, requestId(request)); await appendOutbox(client, principal.organizationId, id, 'order.updated', requestId(request)); const updated = (await client.query<OrderRow>('SELECT id,organization_id,version,created_at,updated_at,customer_id,order_no,owner_user_id,business_group_id,currency,status,stage,total_amount::text,metadata FROM orders.order_header WHERE organization_id=$1 AND id=$2', [principal.organizationId, id])).rows[0]!; const href = `/api/v2/orders/${id}`; return { body: await this.orderApi(updated, client, principal), resource: { type: 'ORDER', id, version: Number(updated.version), href }, headers: { 'cache-control': 'no-store', etag: formatEtag(Number(updated.version)) } }; }); }

  @Post('orders/:id/transitions')
  async transitionOrder(@Req() request: V2Request, @Param('id') id: string, @Body() body: JsonObject, @Res({ passthrough: true }) reply: FastifyReply): Promise<unknown> { const principal = principalOf(request); const expected = etag(request); return this.mutate(request, reply, 'transitionOrderV2', 200, async (client) => { requirePermission(principal, 'order.transition', 'ORDER'); const row = (await client.query<OrderRow>('SELECT id,organization_id,version,created_at,updated_at,customer_id,order_no,owner_user_id,business_group_id,currency,status,stage,total_amount::text,metadata FROM orders.order_header WHERE organization_id=$1 AND id=$2 FOR UPDATE', [principal.organizationId, id])).rows[0]; if (row === undefined || !visible(principal, row)) throw this.problem(404, 'RESOURCE_NOT_FOUND', 'Resource not found', request); if (Number(row.version) !== expected) throw versionProblem(request, Number(row.version), `/api/v2/orders/${id}`); if (row.status === 'CANCELLED' || row.status === 'FULFILLED' || row.stage === 'CLOSED') throw this.problem(409, 'INVALID_TRANSITION', 'Order is terminal', request, { kind: 'STATE_CONFLICT', resourceType: 'ORDER', resourceId: id, currentState: row.status }); const action = stringRequired(body, 'action'); if (action === 'CANCEL') { await this.releaseOrderReservations(client, principal, id, request); await client.query(`UPDATE orders.order_header SET status='CANCELLED',version=version+1,updated_at=clock_timestamp() WHERE organization_id=$1 AND id=$2 AND version=$3`, [principal.organizationId, id, expected]); } else if (action === 'ADVANCE') { const next = stringRequired(body, 'toStage') as Stage; if (!isAdjacent(row.stage, next)) throw this.problem(409, 'INVALID_TRANSITION', 'Order transition is not adjacent', request, { kind: 'STATE_CONFLICT', resourceType: 'ORDER', resourceId: id, currentState: row.stage }); await client.query(`UPDATE orders.order_header SET stage=$4,status=$5,version=version+1,updated_at=clock_timestamp() WHERE organization_id=$1 AND id=$2 AND version=$3`, [principal.organizationId, id, expected, next, statusForStage(next)]); await client.query(`INSERT INTO orders.stage_history (id,organization_id,order_id,from_stage,to_stage,actor_user_id,reason) VALUES ($1,$2,$3,$4,$5,$6,$7)`, [randomUUID(), principal.organizationId, id, row.stage, next, principal.userId, stringOptional(body, 'reason') ?? null]); } else throw this.problem(400, 'VALIDATION_FAILED', 'Unknown transition action', request); await appendAudit(client, principal, action === 'CANCEL' ? 'order.cancelled' : 'order.transitioned', 'ORDER', id, requestId(request)); await appendOutbox(client, principal.organizationId, id, action === 'CANCEL' ? 'order.cancelled' : 'order.transitioned', requestId(request)); const updated = (await client.query<OrderRow>('SELECT id,organization_id,version,created_at,updated_at,customer_id,order_no,owner_user_id,business_group_id,currency,status,stage,total_amount::text,metadata FROM orders.order_header WHERE organization_id=$1 AND id=$2', [principal.organizationId, id])).rows[0]!; const href = `/api/v2/orders/${id}`; return { body: await this.orderApi(updated, client, principal), resource: { type: 'ORDER', id, version: Number(updated.version), href }, headers: { 'cache-control': 'no-store', etag: formatEtag(Number(updated.version)) } }; }); }

  @Get('inventory/balances')
  async listInventoryBalances(@Req() request: V2Request, @Res({ passthrough: true }) reply: FastifyReply): Promise<JsonObject> {
    const principal = principalOf(request); requireScopedPermission(principal, 'inventory.read', 'INVENTORY', request, true);
    const query = queryOf(request); const sort = stringValue(query.sort) ?? '-updatedAt,-id'; const size = pageSize(query['page[size]']);
    const filters = { skuId: stringValue(query['filter[skuId]']), locationId: stringValue(query['filter[locationId]']), belowThreshold: booleanValue(query['filter[belowThreshold]']) };
    const plan = sortPlan('INVENTORY_BALANCE', sort); const cursor = checkedCursor(request, stringValue(query['page[after]']), principal, 'listInventoryBalancesV2', 'INVENTORY_BALANCE', sort, filters, size);
    const values: unknown[] = [principal.organizationId]; const conditions = ['b.organization_id=$1']; addInventoryAggregateVisibility(conditions, values, principal, 'b');
    if (filters.skuId !== undefined) { values.push(filters.skuId); conditions.push(`b.sku_id=$${values.length}`); }
    if (filters.locationId !== undefined) { values.push(filters.locationId); conditions.push(`b.location_id=$${values.length}`); }
    if (filters.belowThreshold !== undefined) { values.push(filters.belowThreshold); conditions.push(`b.below_threshold=$${values.length}`); }
    if (cursor !== undefined) conditions.push(cursorPredicate(plan, 'b', cursor, values)); values.push(size + 1);
    const rows = (await this.pool.query<InventoryBalanceV2Row>(`SELECT b.id,b.organization_id,b.version,b.created_at,b.updated_at,b.sku_id,b.location_id,b.on_hand::text,b.reserved::text,b.below_threshold,s.unit,s.low_stock_threshold::text,${cursorSelection(plan)} FROM inventory.balance b JOIN catalog.sku s ON s.organization_id=b.organization_id AND s.id=b.sku_id WHERE ${conditions.join(' AND ')} ORDER BY ${plan.expression} ${plan.direction},b.id ${plan.direction} LIMIT $${values.length}`, values)).rows;
    const data = rows.slice(0, size).map(mapInventoryBalanceV2); const last = rows[size - 1]; reply.header('cache-control', 'no-store');
    return { data, page: pageMeta(rows.length > size, last === undefined ? null : makeCursor(principal, 'listInventoryBalancesV2', 'INVENTORY_BALANCE', sort, filters, size, tupleFromRow(last, plan))) };
  }

  @Get('inventory/movements')
  async listInventoryMovements(@Req() request: V2Request, @Res({ passthrough: true }) reply: FastifyReply): Promise<JsonObject> {
    const principal = principalOf(request);
    requireScopedPermission(principal, 'inventory.read', 'INVENTORY', request, true);
    const query = queryOf(request);
    const sort = stringValue(query.sort) ?? '-occurredAt,-id';
    const size = pageSize(query['page[size]']);
    const filters = { skuId: stringValue(query['filter[skuId]']), locationId: stringValue(query['filter[locationId]']), operationId: stringValue(query['filter[operationId]']), reservationId: stringValue(query['filter[reservationId]']), movementType: stringValue(query['filter[movementType]']) };
    const plan = sortPlan('INVENTORY_MOVEMENT', sort);
    const cursor = checkedCursor(request, stringValue(query['page[after]']), principal, 'listInventoryMovementsV2', 'INVENTORY_MOVEMENT', sort, filters, size);
    const values: unknown[] = [principal.organizationId];
    const conditions = ['m.organization_id=$1'];
    addInventoryAggregateVisibility(conditions, values, principal, 'm');
    for (const [key, column] of [['skuId', 'sku_id'], ['locationId', 'location_id'], ['operationId', 'operation_id'], ['reservationId', 'reservation_id'], ['movementType', 'movement_type']] as const) {
      const value = filters[key];
      if (value !== undefined) { values.push(value); conditions.push(`m.${column}=$${values.length}`); }
    }
    if (cursor !== undefined) conditions.push(cursorPredicate(plan, 'm', cursor, values));
    values.push(size + 1);
    const rows = (await this.pool.query<InventoryMovementV2Row>(`SELECT m.id,m.organization_id,m.operation_id,m.reservation_id,m.reservation_line_id,m.sku_id,m.location_id,m.movement_type,m.quantity::text,m.on_hand_delta::text,m.reserved_delta::text,m.unit,m.occurred_at,m.created_at,${cursorSelection(plan)} FROM inventory.movement m WHERE ${conditions.join(' AND ')} ORDER BY ${plan.expression} ${plan.direction},m.id ${plan.direction} LIMIT $${values.length}`, values)).rows;
    const data = rows.slice(0, size).map(mapInventoryMovementV2);
    const last = rows[size - 1];
    reply.header('cache-control', 'no-store');
    return { data, page: pageMeta(rows.length > size, last === undefined ? null : makeCursor(principal, 'listInventoryMovementsV2', 'INVENTORY_MOVEMENT', sort, filters, size, tupleFromRow(last, plan))) };
  }

  @Get('inventory/reservations')
  async listInventoryReservations(@Req() request: V2Request, @Res({ passthrough: true }) reply: FastifyReply): Promise<JsonObject> {
    const principal = principalOf(request); requireInventoryReservationPermission(principal, 'inventory.read', request, true); const query = queryOf(request); const sort = stringValue(query.sort) ?? '-updatedAt,-id'; const size = pageSize(query['page[size]']); const filters = { status: stringValue(query['filter[status]']), skuId: stringValue(query['filter[skuId]']), locationId: stringValue(query['filter[locationId]']), orderId: stringValue(query['filter[orderId]']), paymentId: stringValue(query['filter[paymentId]']) }; const plan = sortPlan('INVENTORY_RESERVATION', sort); const cursor = checkedCursor(request, stringValue(query['page[after]']), principal, 'listInventoryReservationsV2', 'INVENTORY_RESERVATION', sort, filters, size); const values: unknown[] = [principal.organizationId]; const conditions = ['r.organization_id=$1', 'r.order_id IS NOT NULL', 'r.payment_id IS NOT NULL']; addInventoryReservationVisibility(conditions, values, principal, 'o'); addOrderVisibility(conditions, values, principal, 'o'); for (const [key, column] of [['status', 'status'], ['orderId', 'order_id'], ['paymentId', 'payment_id']] as const) { const value = filters[key]; if (value !== undefined) { values.push(value); conditions.push(`r.${column}=$${values.length}`); } } if (filters.skuId !== undefined) { values.push(filters.skuId); conditions.push(`EXISTS (SELECT 1 FROM inventory.reservation_line rf WHERE rf.organization_id=r.organization_id AND rf.reservation_id=r.id AND rf.sku_id=$${values.length})`); } if (filters.locationId !== undefined) { values.push(filters.locationId); conditions.push(`EXISTS (SELECT 1 FROM inventory.reservation_line rf WHERE rf.organization_id=r.organization_id AND rf.reservation_id=r.id AND rf.location_id=$${values.length})`); } if (cursor !== undefined) conditions.push(cursorPredicate(plan, 'r', cursor, values)); values.push(size + 1); const rows = (await this.pool.query<InventoryReservationV2Row>(`SELECT r.id,r.organization_id,r.order_id,r.payment_id,r.version,r.status,r.expires_at,r.created_at,r.updated_at,${cursorSelection(plan)} FROM inventory.reservation r JOIN orders.order_header o ON o.organization_id=r.organization_id AND o.id=r.order_id WHERE ${conditions.join(' AND ')} ORDER BY ${plan.expression} ${plan.direction},r.id ${plan.direction} LIMIT $${values.length}`, values)).rows; const data = await Promise.all(rows.slice(0, size).map((row) => this.reservationApi(this.pool, principal.organizationId, row.id))); const last = rows[size - 1]; reply.header('cache-control', 'no-store'); return { data, page: pageMeta(rows.length > size, last === undefined ? null : makeCursor(principal, 'listInventoryReservationsV2', 'INVENTORY_RESERVATION', sort, filters, size, tupleFromRow(last, plan))) };
  }

  @Get('inventory/reservations/:reservationId')
  async getInventoryReservation(@Req() request: V2Request, @Param('reservationId') id: string, @Res({ passthrough: true }) reply: FastifyReply): Promise<JsonObject> { const principal = principalOf(request); requireInventoryReservationPermission(principal, 'inventory.read', request); const value = await this.reservationApi(this.pool, principal.organizationId, id, principal, request); reply.header('etag', formatEtag(Number(value.version))).header('cache-control', 'no-store'); return value; }

  @Post('inventory/reservations/:reservationId/release')
  async releaseInventoryReservation(@Req() request: V2Request, @Param('reservationId') id: string, @Body() body: JsonObject, @Res({ passthrough: true }) reply: FastifyReply): Promise<unknown> { const principal = principalOf(request); requireInventoryReservationPermission(principal, 'inventory.adjust', request); return this.mutate(request, reply, 'releaseInventoryReservationV2', 200, async (client) => this.changeReservation(client, request, principal, id, body, 'RELEASE')); }

  @Post('inventory/reservations/:reservationId/issue')
  async issueInventoryReservation(@Req() request: V2Request, @Param('reservationId') id: string, @Body() body: JsonObject, @Res({ passthrough: true }) reply: FastifyReply): Promise<unknown> { const principal = principalOf(request); requireInventoryReservationPermission(principal, 'inventory.adjust', request); return this.mutate(request, reply, 'issueInventoryReservationV2', 200, async (client) => this.changeReservation(client, request, principal, id, body, 'ISSUE')); }

  @Get('inventory/observations')
  async listSimpleInventoryObservations(@Req() request: V2Request, @Res({ passthrough: true }) reply: FastifyReply): Promise<JsonObject> {
    const principal = principalOf(request);
    requireScopedPermission(principal, 'inventory.read', 'INVENTORY', request, true);
    const query = queryOf(request);
    const sort = stringValue(query.sort) ?? '-observedAt,-id';
    const size = pageSize(query['page[size]']);
    const filters = { skuId: stringValue(query['filter[skuId]']), availabilityStatus: stringValue(query['filter[availabilityStatus]']) };
    const plan = sortPlan('INVENTORY_OBSERVATION', sort);
    const cursor = checkedCursor(request, stringValue(query['page[after]']), principal, 'listSimpleInventoryObservationsV2', 'INVENTORY_OBSERVATION', sort, filters, size);
    const values: unknown[] = [principal.organizationId];
    const conditions = ['o.organization_id=$1', 'o.note IS NOT NULL'];
    addInventoryAggregateVisibility(conditions, values, principal, 'o');
    if (filters.skuId !== undefined) { values.push(filters.skuId); conditions.push(`o.sku_id=$${values.length}`); }
    if (filters.availabilityStatus !== undefined) { values.push(filters.availabilityStatus); conditions.push(`o.metadata->>'availabilityStatus'=$${values.length}`); }
    if (cursor !== undefined) conditions.push(cursorPredicate(plan, 'o', cursor, values));
    values.push(size + 1);
    const rows = (await this.pool.query<InventoryObservationV2Row>(`SELECT o.id,o.organization_id,o.sku_id,o.observed_at,o.created_at,o.note,o.actor_user_id,o.metadata,${cursorSelection(plan)} FROM inventory.observation o WHERE ${conditions.join(' AND ')} ORDER BY ${plan.expression} ${plan.direction},o.id ${plan.direction} LIMIT $${values.length}`, values)).rows;
    const data = rows.slice(0, size).map(mapSimpleObservationV2);
    const last = rows[size - 1];
    reply.header('cache-control', 'no-store');
    return { data, page: pageMeta(rows.length > size, last === undefined ? null : makeCursor(principal, 'listSimpleInventoryObservationsV2', 'INVENTORY_OBSERVATION', sort, filters, size, tupleFromRow(last, plan))) };
  }

  @Post('inventory/observations')
  async createSimpleInventoryObservation(@Req() request: V2Request, @Body() body: JsonObject, @Res({ passthrough: true }) reply: FastifyReply): Promise<unknown> { const principal = principalOf(request); requireScopedPermission(principal, 'inventory.adjust', 'INVENTORY', request); requireInventoryAggregateRead(principal, request); return this.mutate(request, reply, 'createSimpleInventoryObservationV2', 201, async (client) => { const observation = await this.inventory.createSimpleObservation(principal, { skuId: stringRequired(body, 'skuId'), note: stringRequired(body, 'note').trim(), observedAt: stringRequired(body, 'observedAt'), availabilityStatus: stringRequired(body, 'availabilityStatus') as 'UNKNOWN' | 'AVAILABLE' | 'OUT_OF_STOCK' }, requestId(request), client); const row = (await client.query<InventoryObservationV2Row>('SELECT o.id,o.organization_id,o.sku_id,o.observed_at,o.created_at,o.note,o.actor_user_id,o.metadata FROM inventory.observation o WHERE o.organization_id=$1 AND o.id=$2', [principal.organizationId, observation.id])).rows[0]; if (row === undefined) throw new Error('Simple inventory observation disappeared after owner command.'); const href = `/api/v2/inventory/observations/${observation.id}`; return { body: mapSimpleObservationV2(row), resource: { type: 'INVENTORY_OBSERVATION', id: observation.id, version: 1, href }, headers: { location: href, etag: formatEtag(1) } }; }); }

  @Get('inventory/observations/:observationId')
  async getSimpleInventoryObservation(@Req() request: V2Request, @Param('observationId') id: string, @Res({ passthrough: true }) reply: FastifyReply): Promise<JsonObject> { const principal = principalOf(request); requireScopedPermission(principal, 'inventory.read', 'INVENTORY', request); requireInventoryAggregateRead(principal, request); const row = (await this.pool.query<InventoryObservationV2Row>('SELECT o.id,o.organization_id,o.sku_id,o.observed_at,o.created_at,o.note,o.actor_user_id,o.metadata FROM inventory.observation o WHERE o.organization_id=$1 AND o.id=$2 AND o.note IS NOT NULL', [principal.organizationId, id])).rows[0]; if (row === undefined) throw this.problem(404, 'RESOURCE_NOT_FOUND', 'Resource not found', request); reply.header('etag', formatEtag(1)).header('cache-control', 'no-store'); return mapSimpleObservationV2(row); }

  @Get('inventory/operations/:operationId')
  async getInventoryOperation(@Req() request: V2Request, @Param('operationId') id: string, @Res({ passthrough: true }) reply: FastifyReply): Promise<JsonObject> { const principal = principalOf(request); requireScopedPermission(principal, 'inventory.read', 'INVENTORY', request); requireInventoryAggregateRead(principal, request); const value = await this.operationApi(this.pool, principal.organizationId, id, request); reply.header('etag', formatEtag(Number(value.version))).header('cache-control', 'no-store'); return value; }

  @Post('inventory/initial-receipts')
  async createInitialReceipt(@Req() request: V2Request, @Body() body: JsonObject, @Res({ passthrough: true }) reply: FastifyReply): Promise<unknown> { return this.createInventoryOperation(request, reply, 'createInitialReceiptV2', 'INITIAL_RECEIPT', body); }
  @Post('inventory/receipts')
  async createInventoryReceipt(@Req() request: V2Request, @Body() body: JsonObject, @Res({ passthrough: true }) reply: FastifyReply): Promise<unknown> { return this.createInventoryOperation(request, reply, 'createInventoryReceiptV2', 'RECEIPT', body); }
  @Post('inventory/adjustments')
  async createInventoryAdjustment(@Req() request: V2Request, @Body() body: JsonObject, @Res({ passthrough: true }) reply: FastifyReply): Promise<unknown> { return this.createInventoryOperation(request, reply, 'createInventoryAdjustmentV2', 'ADJUSTMENT', body); }

  @Post('inventory/operations/:operationId/reverse')
  async reverseInventoryOperation(@Req() request: V2Request, @Param('operationId') id: string, @Body() body: JsonObject, @Res({ passthrough: true }) reply: FastifyReply): Promise<unknown> { const principal = principalOf(request); requireScopedPermission(principal, 'inventory.adjust', 'INVENTORY', request); const expected = etag(request); return this.mutate(request, reply, 'reverseInventoryOperationV2', 201, async (client) => { const result = await this.inventory.reverseOperation(principal, id, expected, { operationType: 'REVERSAL', lines: [], reasonCode: stringRequired(body, 'reasonCode'), note: stringRequired(body, 'note').trim() }, requestId(request), client, { v2: true }); const resultId = result.id; const value = await this.operationApi(client, principal.organizationId, resultId, request); const href = `/api/v2/inventory/operations/${resultId}`; return { body: value, resource: { type: 'INVENTORY_OPERATION', id: resultId, version: Number(value.version), href }, headers: { location: href, etag: formatEtag(Number(value.version)) } }; }); }

  @Get('payments')
  async listPayments(@Req() request: V2Request, @Res({ passthrough: true }) reply: FastifyReply): Promise<JsonObject> { const principal = principalOf(request); requirePaymentPermission(principal, 'payment.read', request, true); const query = queryOf(request); const sort = stringValue(query.sort) ?? '-updatedAt,-id'; const size = pageSize(query['page[size]']); const filters = { status: stringValue(query['filter[status]']), paymentType: stringValue(query['filter[paymentType]']), orderId: stringValue(query['filter[orderId]']) }; const plan = sortPlan('PAYMENT', sort); const cursor = checkedCursor(request, stringValue(query['page[after]']), principal, 'listPaymentsV2', 'PAYMENT', sort, filters, size); const values: unknown[] = [principal.organizationId]; const conditions = ['p.organization_id=$1','o.organization_id=$1']; addPaymentScope(conditions, values, principal, 'o'); for (const [key, column] of [['status', 'status'], ['paymentType', 'payment_type'], ['orderId', 'order_id']] as const) { const value = filters[key]; if (value !== undefined) { values.push(value === 'PENDING' ? ['PENDING','PENDING_REVIEW'] : value); conditions.push(column === 'status' && value === 'PENDING' ? `p.status=ANY($${values.length}::text[])` : `p.${column}=$${values.length}`); } } if (cursor !== undefined) conditions.push(cursorPredicate(plan, 'p', cursor, values)); values.push(size + 1); const rows = (await this.pool.query<PaymentV2Row>(`SELECT p.id,p.organization_id,p.order_id,p.payment_type,p.amount::text,p.currency,p.method,p.status,p.version,p.created_by,p.submitted_by,p.submitted_at,p.created_at,p.updated_at,${cursorSelection(plan)} FROM receivables.payment p JOIN orders.order_header o ON o.organization_id=p.organization_id AND o.id=p.order_id WHERE ${conditions.join(' AND ')} ORDER BY ${plan.expression} ${plan.direction},p.id ${plan.direction} LIMIT $${values.length}`, values)).rows; const data = await Promise.all(rows.slice(0, size).map((row) => this.paymentCore(this.pool, row))); const last = rows[size - 1]; reply.header('cache-control', 'no-store'); return { data, page: pageMeta(rows.length > size, last === undefined ? null : makeCursor(principal, 'listPaymentsV2', 'PAYMENT', sort, filters, size, tupleFromRow(last, plan))) }; }

  @Post('payments')
  async createPayment(@Req() request: V2Request, @Body() body: JsonObject, @Res({ passthrough: true }) reply: FastifyReply): Promise<unknown> { const principal = principalOf(request); requirePaymentPermission(principal, 'payment.create', request, true); return this.mutate(request, reply, 'createPaymentV2', 201, async (client) => { const amount = stringRequired(body, 'amount'); if (!/^\d+\.\d{4}$/.test(amount) || /^0+\.0{4}$/.test(amount)) throw this.problem(400, 'VALIDATION_FAILED', 'Payment amount must be a positive canonical four-decimal value', request); const payment = await this.receivables.createPayment(principal, { orderId: stringRequired(body, 'orderId'), amount, currency: stringRequired(body, 'currency'), method: stringRequired(body, 'method') as 'BANK_TRANSFER' | 'CASH' | 'CARD' | 'OTHER', paymentType: stringRequired(body, 'paymentType') as 'DEPOSIT' | 'BALANCE' | 'REFUND' }, requestId(request), client, { v2: true }); const value = await this.paymentApi(client, principal.organizationId, payment.id, request); const href = `/api/v2/payments/${payment.id}`; return { body: value, resource: { type: 'PAYMENT', id: payment.id, version: Number(value.version), href }, headers: { location: href, etag: formatEtag(Number(value.version)) } }; }); }

  @Get('payments/:paymentId')
  async getPayment(@Req() request: V2Request, @Param('paymentId') id: string, @Res({ passthrough: true }) reply: FastifyReply): Promise<JsonObject> { const principal = principalOf(request); requirePaymentPermission(principal, 'payment.read', request); const value = await this.paymentApi(this.pool, principal.organizationId, id, request, principal); reply.header('etag', formatEtag(Number(value.version))).header('cache-control', 'no-store'); return value; }

  @Post('payments/:paymentId/proofs')
  async attachPaymentProof(@Req() request: V2Request, @Param('paymentId') id: string, @Body() body: JsonObject, @Res({ passthrough: true }) reply: FastifyReply): Promise<unknown> { const principal = principalOf(request); requirePaymentPermission(principal, 'payment.create', request); const expected = etag(request); return this.mutate(request, reply, 'attachPaymentProofV2', 200, async (client) => { await this.assertPaymentVisible(client, principal, id, request); const value = await this.receivables.attachProof(principal, id, expected, { action: 'ATTACH_PROOF', metadata: { fileId: stringRequired(body, 'fileId') } }, requestId(request), client); const detail = await this.paymentApi(client, principal.organizationId, value.id, request); const href = `/api/v2/payments/${id}`; return { body: detail, resource: { type: 'PAYMENT', id, version: Number(detail.version), href }, headers: { 'content-location': href, etag: formatEtag(Number(detail.version)) } }; }); }

  @Post('payments/:paymentId/submit-review')
  async submitPaymentReview(@Req() request: V2Request, @Param('paymentId') id: string, @Body() _body: JsonObject, @Res({ passthrough: true }) reply: FastifyReply): Promise<unknown> { const principal = principalOf(request); requirePaymentPermission(principal, 'payment.create', request); const expected = etag(request); return this.mutate(request, reply, 'submitPaymentReviewV2', 200, async (client) => { await this.assertPaymentVisible(client, principal, id, request); const value = await this.receivables.submitReview(principal, id, expected, requestId(request), client, { v2: true }); const detail = await this.paymentApi(client, principal.organizationId, value.id, request); const href = `/api/v2/payments/${id}`; return { body: detail, resource: { type: 'PAYMENT', id, version: Number(detail.version), href }, headers: { 'content-location': href, etag: formatEtag(Number(detail.version)) } }; }); }

  @Post('payments/:paymentId/review')
  async reviewPayment(@Req() request: V2Request, @Param('paymentId') id: string, @Body() body: JsonObject, @Res({ passthrough: true }) reply: FastifyReply): Promise<unknown> { const principal = principalOf(request); requirePaymentPermission(principal, 'payment.review', request); const expected = etag(request); return this.mutate(request, reply, 'reviewPaymentV2', 200, async (client) => { await this.assertPaymentVisible(client, principal, id, request); const action = stringRequired(body, 'action') as 'APPROVE' | 'REJECT'; const reason = stringOptional(body, 'reason'); const note = stringOptional(body, 'note'); const value = await this.receivables.review(principal, id, expected, { action, ...(reason === undefined ? {} : { reason }), ...(note === undefined ? {} : { note }) }, requestId(request), client, { v2: true }); const detail = await this.paymentApi(client, principal.organizationId, value.id, request); const href = `/api/v2/payments/${id}`; return { body: detail, resource: { type: 'PAYMENT', id, version: Number(detail.version), href }, headers: { 'content-location': href, etag: formatEtag(Number(detail.version)) } }; }); }

  @Post('payments/:paymentId/reverse')
  async reversePayment(@Req() request: V2Request, @Param('paymentId') id: string, @Body() body: JsonObject, @Res({ passthrough: true }) reply: FastifyReply): Promise<unknown> { const principal = principalOf(request); requirePaymentPermission(principal, 'payment.review', request); const expected = etag(request); return this.mutate(request, reply, 'reversePaymentV2', 200, async (client) => { await this.assertPaymentVisible(client, principal, id, request); const value = await this.receivables.reverse(principal, id, expected, { action: 'REVERSE', reason: stringRequired(body, 'reason') }, requestId(request), client, { v2: true }); const detail = await this.paymentApi(client, principal.organizationId, value.id, request); const href = `/api/v2/payments/${id}`; return { body: detail, resource: { type: 'PAYMENT', id, version: Number(detail.version), href }, headers: { 'content-location': href, etag: formatEtag(Number(detail.version)) } }; }); }

  @Get('files/:fileId')
  async getFileStatus(@Req() request: V2Request, @Param('fileId') fileId: string, @Res({ passthrough: true }) reply: FastifyReply): Promise<JsonObject> { const principal = principalOf(request); requirePermission(principal, 'file.read', 'FILE'); try { const file = await this.files.getFile(principal, fileId); reply.header('cache-control', 'no-store'); return { id: file.id, version: file.version, status: file.status, updatedAt: file.updatedAt, href: `/api/v2/files/${file.id}`, metadata: file.metadata }; } catch (error) { throw this.fileProblem(error, request, fileId); } }

  @Post('files/:fileId/download-intents')
  @HttpCode(200)
  async downloadIntent(@Req() request: V2Request, @Param('fileId') fileId: string, @Res({ passthrough: true }) reply: FastifyReply): Promise<JsonObject> { const principal = principalOf(request); requirePermission(principal, 'file.read', 'FILE'); try { const result = await this.files.createDownloadIntent(principal, fileId, requestId(request)); reply.header('cache-control', 'no-store'); return { file: { id: result.file.id, version: result.file.version, status: 'AVAILABLE', updatedAt: result.file.updatedAt, metadata: result.file.metadata }, href: `/api/v2/files/${fileId}`, transfer: result.transfer }; } catch (error) { throw this.fileProblem(error, request, fileId); } }

  private async createInventoryOperation(request: V2Request, reply: FastifyReply, operationId: string, operationType: 'INITIAL_RECEIPT' | 'RECEIPT' | 'ADJUSTMENT', body: JsonObject): Promise<unknown> {
    const principal = principalOf(request); requireScopedPermission(principal, 'inventory.adjust', 'INVENTORY', request); requireInventoryAggregateRead(principal, request); return this.mutate(request, reply, operationId, 201, async (client) => { const result = await this.insertV2Operation(client, principal, operationType, body, request); const resultId = result.id as string; const href = `/api/v2/inventory/operations/${resultId}`; return { body: result, resource: { type: 'INVENTORY_OPERATION', id: resultId, version: Number(result.version), href }, headers: { location: href, etag: formatEtag(Number(result.version)) } }; });
  }

  private async insertV2Operation(client: PoolClient, principal: AuthorizationPrincipal, operationType: 'INITIAL_RECEIPT' | 'RECEIPT' | 'ADJUSTMENT', body: JsonObject, request: V2Request): Promise<JsonObject> {
    const rawLines = arrayRequired(body, 'lines');
    if (rawLines.length > 100) throw this.problem(400, 'VALIDATION_FAILED', 'At most 100 inventory lines are allowed', request);
    const seen = new Set<string>();
    const lines: { skuId: string; locationId: string; quantity: string; unit: string }[] = [];
    for (const raw of rawLines) {
      const line = object(raw);
      const skuId = stringRequired(line, 'skuId');
      const locationId = stringRequired(line, 'locationId');
      const key = `${locationId}:${skuId}`;
      if (seen.has(key)) throw this.problem(400, 'VALIDATION_FAILED', 'Duplicate SKU/location inventory line', request);
      seen.add(key);
      const quantity = operationType === 'ADJUSTMENT' ? stringRequired(line, 'quantityDelta') : stringRequired(line, 'quantity');
      if (!/^-?(?:0|[1-9][0-9]{0,11})\.[0-9]{6}$/.test(quantity) || (operationType !== 'ADJUSTMENT' && quantity.startsWith('-'))) throw this.problem(400, 'VALIDATION_FAILED', 'Quantity is not canonical', request);
      if (operationType === 'ADJUSTMENT' && /^-?0\.000000$/.test(quantity)) throw this.problem(400, 'VALIDATION_FAILED', 'Adjustment quantity must be non-zero', request);
      const sku = (await client.query<{ unit: string; status: string; standardization_mode: string | null }>('SELECT unit,status,standardization_mode FROM catalog.sku WHERE organization_id=$1 AND id=$2 FOR SHARE', [principal.organizationId, skuId])).rows[0];
      if (sku === undefined || sku.status !== 'ACTIVE') throw this.problem(404, 'RESOURCE_NOT_FOUND', 'Resource not found', request);
      if (sku.standardization_mode !== 'STRICT') throw this.problem(409, 'STATE_CONFLICT', 'Only STRICT inventory can change quantity ledger', request, { kind: 'STATE_CONFLICT', resourceType: 'SKU', resourceId: skuId, currentState: sku.standardization_mode ?? 'UNCLASSIFIED' });
      const location = (await client.query<{ id: string; status: string }>('SELECT id,status FROM inventory.location WHERE organization_id=$1 AND id=$2 FOR SHARE', [principal.organizationId, locationId])).rows[0];
      if (location === undefined) throw this.problem(404, 'RESOURCE_NOT_FOUND', 'Inventory location not found', request);
      if (location.status !== 'ACTIVE') throw stateProblem(request, skuId, 'LOCATION_INACTIVE');
      lines.push({ skuId, locationId, quantity, unit: sku.unit });
    }
    const reasonCode = operationType === 'ADJUSTMENT' ? stringRequired(body, 'reasonCode') : undefined;
    const note = operationType === 'ADJUSTMENT' ? stringRequired(body, 'note').trim() : undefined;
    const operation = await this.inventory.createV2Operation(principal, { operationType, lines, ...(reasonCode === undefined ? {} : { reasonCode }), ...(note === undefined ? {} : { note }) }, requestId(request), client);
    return this.operationApi(client, principal.organizationId, operation.id, request);
  }

  private async changeReservation(client: PoolClient, request: V2Request, principal: AuthorizationPrincipal, reservationId: string, body: JsonObject, action: 'RELEASE' | 'ISSUE'): Promise<{ body: JsonObject; resource: { type: string; id: string; version: number; href: string }; resultHref?: string; headers: Record<string, string> }> {
    const expected = etag(request);
    const before = (await client.query<InventoryReservationV2Row>('SELECT id,organization_id,order_id,payment_id,version,status,expires_at,created_at,updated_at FROM inventory.reservation WHERE organization_id=$1 AND id=$2', [principal.organizationId, reservationId])).rows[0];
    if (before === undefined || before.order_id === null || before.payment_id === null) throw this.problem(404, 'RESOURCE_NOT_FOUND', 'Resource not found', request);

    // Cross-aggregate commands use the same order -> payment -> balance ->
    // reservation lock order as payment approval. Scope is checked while the
    // order lock is held so an ownership change cannot race the command.
    const order = await this.orders.getOrderForPayment(client, principal.organizationId, before.order_id, principal);
    if (order === undefined || order.ownerUserId === undefined || !inventoryReservationVisible(principal, { organizationId: principal.organizationId, ownerUserId: order.ownerUserId, businessGroupId: order.businessGroupId ?? null })) throw this.problem(404, 'RESOURCE_NOT_FOUND', 'Resource not found', request);
    await this.receivables.assertApprovedDepositReservation(client, principal, before.payment_id, before.order_id);
    const deliveryId = stringOptional(body, 'deliveryId');
    if (deliveryId !== undefined) throw stateProblem(request, reservationId, 'DELIVERY_OWNER_UNAVAILABLE', 'INVENTORY_RESERVATION');
    const requested = arrayRequired(body, 'lines').map((raw) => { const item = object(raw); return { reservationLineId: stringRequired(item, 'reservationLineId'), quantity: stringRequired(item, 'quantity') }; });
    const command = action === 'ISSUE'
      ? await this.inventory.issueReservationCommand(client, { organizationId: principal.organizationId, actor: userCommandActor(principal.userId), requestId: requestId(request), reservationId, expectedVersion: expected, lines: requested })
      : await this.inventory.releaseReservationCommand(client, { organizationId: principal.organizationId, actor: userCommandActor(principal.userId), requestId: requestId(request), reservationId, expectedVersion: expected, reasonCode: stringRequired(body, 'reasonCode'), note: stringRequired(body, 'note').trim(), lines: requested });
    const operationId = command.operationId;
    const reservation = await this.reservationApi(client, principal.organizationId, reservationId);
    const operation = await this.operationApi(client, principal.organizationId, operationId, request);
    const href = `/api/v2/inventory/reservations/${reservationId}`;
    return { body: { reservation, operation }, resource: { type: 'INVENTORY_RESERVATION', id: reservationId, version: Number(reservation.version), href }, resultHref: `/api/v2/inventory/operations/${operationId}`, headers: { etag: formatEtag(Number(reservation.version)) } };
  }

  private async lockV2Balances(client: PoolClient, organizationId: string, lines: readonly ReservationLineV2Row[]): Promise<void> { for (const line of [...lines].sort((left, right) => `${left.location_id}:${left.sku_id}`.localeCompare(`${right.location_id}:${right.sku_id}`))) await client.query('SELECT id FROM inventory.balance WHERE organization_id=$1 AND sku_id=$2 AND location_id=$3 FOR UPDATE', [organizationId, line.sku_id, line.location_id]); }

  private async reservationApi(executor: Pool | PoolClient, organizationId: string, id: string, principal?: AuthorizationPrincipal, request?: V2Request): Promise<JsonObject> { const row = (await executor.query<InventoryReservationV2Row>('SELECT id,organization_id,order_id,payment_id,version,status,expires_at,created_at,updated_at FROM inventory.reservation WHERE organization_id=$1 AND id=$2', [organizationId, id])).rows[0]; if (row === undefined || row.order_id === null || row.payment_id === null) throw request === undefined ? new Error('Reservation is not v2-visible') : this.problem(404, 'RESOURCE_NOT_FOUND', 'Resource not found', request); if (principal !== undefined) { const order = (await executor.query<{ owner_user_id: string; business_group_id: string | null }>('SELECT owner_user_id,business_group_id FROM orders.order_header WHERE organization_id=$1 AND id=$2', [organizationId, row.order_id])).rows[0]; if (order === undefined || !inventoryReservationVisible(principal, { organizationId, ownerUserId: order.owner_user_id, businessGroupId: order.business_group_id })) throw this.problem(404, 'RESOURCE_NOT_FOUND', 'Resource not found', request!); } const lines = (await executor.query<ReservationLineV2Row>('SELECT id,reservation_id,sku_id,location_id,quantity::text,active_quantity::text,consumed_quantity::text,released_quantity::text,unit FROM inventory.reservation_line WHERE organization_id=$1 AND reservation_id=$2 ORDER BY location_id,sku_id,id', [organizationId, id])).rows; if (lines.length === 0) throw new Error('Reservation has no lines'); return { id: row.id, organizationId: row.organization_id, orderId: row.order_id, paymentId: row.payment_id, version: Number(row.version), status: row.status, expiresAt: row.expires_at?.toISOString() ?? null, createdAt: row.created_at.toISOString(), updatedAt: row.updated_at.toISOString(), lines: lines.map(mapReservationLineV2) }; }

  private async operationApi(executor: Pool | PoolClient, organizationId: string, id: string, request?: V2Request): Promise<JsonObject> { const row = (await executor.query<OperationV2Row>('SELECT id,organization_id,version,operation_type,status,reason_code,note,reservation_id,reversal_of_operation_id,created_at,updated_at FROM inventory.operation WHERE organization_id=$1 AND id=$2', [organizationId, id])).rows[0]; if (row === undefined) { if (request !== undefined) throw this.problem(404, 'RESOURCE_NOT_FOUND', 'Resource not found', request); throw new Error('Operation not found'); } const lines = (await executor.query<MovementV2Row>('SELECT id,operation_id,organization_id,reservation_id,reservation_line_id,sku_id,location_id,movement_type,abs(quantity)::text AS quantity,on_hand_delta::text,reserved_delta::text,unit,occurred_at,created_at FROM inventory.movement WHERE organization_id=$1 AND operation_id=$2 ORDER BY location_id,sku_id,id', [organizationId, id])).rows; return { id: row.id, organizationId: row.organization_id, version: Number(row.version), operationType: row.operation_type, status: row.status === 'POSTED' ? 'POSTED' : row.status, reasonCode: row.reason_code, note: row.note, reservationId: row.reservation_id, reversalOfOperationId: row.reversal_of_operation_id, createdAt: row.created_at.toISOString(), updatedAt: row.updated_at.toISOString(), lines: lines.map(mapOperationLineV2) }; }

  private async paymentApi(executor: Pool | PoolClient, organizationId: string, id: string, request?: V2Request, principal?: AuthorizationPrincipal): Promise<JsonObject> { const row = (await executor.query<PaymentV2Row>('SELECT p.id,p.organization_id,p.order_id,p.payment_type,p.amount::text,p.currency,p.method,p.status,p.version,p.created_by,p.submitted_by,p.submitted_at,p.created_at,p.updated_at FROM receivables.payment p JOIN orders.order_header o ON o.organization_id=p.organization_id AND o.id=p.order_id WHERE p.organization_id=$1 AND p.id=$2', [organizationId, id])).rows[0]; if (row === undefined) { if (request !== undefined) throw this.problem(404, 'RESOURCE_NOT_FOUND', 'Resource not found', request); throw new Error('Payment not found'); } if (principal !== undefined) { const order = (await executor.query<{ owner_user_id: string; business_group_id: string | null }>('SELECT owner_user_id,business_group_id FROM orders.order_header WHERE organization_id=$1 AND id=$2', [organizationId, row.order_id])).rows[0]; if (order === undefined || !visiblePayment(principal, { organization_id: organizationId, owner_user_id: order.owner_user_id, business_group_id: order.business_group_id })) throw this.problem(404, 'RESOURCE_NOT_FOUND', 'Resource not found', request!); } const core = await this.paymentCore(executor, row); const proofs = (await executor.query<{ id: string; file_id: string; attached_by: string; created_at: Date }>('SELECT pp.id,pp.file_id,pp.attached_by,pp.created_at FROM receivables.payment_proof pp WHERE pp.organization_id=$1 AND pp.payment_id=$2 ORDER BY pp.created_at DESC,pp.id DESC', [organizationId, id])).rows.map((proof) => ({ id: proof.id, fileId: proof.file_id, fileHref: `/api/v2/files/${proof.file_id}`, attachedBy: proof.attached_by, attachedAt: proof.created_at.toISOString() })); const history = (await executor.query<ReviewV2Row>('SELECT id,from_status,to_status,reviewer_user_id,reason,note,created_at FROM receivables.review WHERE organization_id=$1 AND payment_id=$2 ORDER BY created_at ASC,id ASC LIMIT 3', [organizationId, id])).rows.map(mapReviewV2); const summary = (await executor.query<{ currency: string; deposit: string; balance: string; refund: string; proofs: number; reviews: number }>(`SELECT p.currency,COALESCE(sum(CASE WHEN p.status='APPROVED' AND p.payment_type='DEPOSIT' THEN p.amount ELSE 0 END),0)::numeric(19,4)::text AS deposit,COALESCE(sum(CASE WHEN p.status='APPROVED' AND p.payment_type='BALANCE' THEN p.amount ELSE 0 END),0)::numeric(19,4)::text AS balance,COALESCE(sum(CASE WHEN p.status='APPROVED' AND p.payment_type='REFUND' THEN p.amount ELSE 0 END),0)::numeric(19,4)::text AS refund,COALESCE(sum((SELECT count(*) FROM receivables.payment_proof pp WHERE pp.organization_id=p.organization_id AND pp.payment_id=p.id)),0)::int AS proofs,COALESCE(sum((SELECT count(*) FROM receivables.review rv WHERE rv.organization_id=p.organization_id AND rv.payment_id=p.id)),0)::int AS reviews FROM receivables.payment p WHERE p.organization_id=$1 AND p.order_id=$2 GROUP BY p.currency`, [organizationId, row.order_id])).rows[0]; const deposit = summary?.deposit ?? '0.0000'; const balance = summary?.balance ?? '0.0000'; const refund = summary?.refund ?? '0.0000'; return { ...core, proofs, reviewHistory: history, summary: { currency: summary?.currency ?? row.currency, approvedDepositAmount: deposit, approvedBalanceAmount: balance, approvedRefundAmount: refund, netApprovedAmount: addFixedAmount(addFixedAmount(deposit, balance), `-${refund}`), proofCount: summary?.proofs ?? proofs.length, reviewCount: summary?.reviews ?? history.length } }; }

  private async paymentCore(executor: Pool | PoolClient, row: PaymentV2Row): Promise<JsonObject> { const counts = (await executor.query<{ proofs: number; reviews: number }>('SELECT (SELECT count(*)::int FROM receivables.payment_proof WHERE organization_id=$1 AND payment_id=$2) AS proofs,(SELECT count(*)::int FROM receivables.review WHERE organization_id=$1 AND payment_id=$2) AS reviews', [row.organization_id, row.id])).rows[0]; return { id: row.id, organizationId: row.organization_id, orderId: row.order_id, paymentType: row.payment_type, amount: row.amount, currency: row.currency, method: row.method, status: row.status, version: Number(row.version), proofCount: counts?.proofs ?? 0, reviewCount: counts?.reviews ?? 0, createdBy: row.created_by ?? row.submitted_by, submittedBy: row.submitted_by, submittedAt: row.submitted_at?.toISOString() ?? null, createdAt: row.created_at.toISOString(), updatedAt: row.updated_at.toISOString() }; }


  private async mutate(request: V2Request, reply: FastifyReply, operationId: string, status: 200 | 201, work: (client: PoolClient, claim: PostgresClaim) => Promise<{ body: unknown; resource: { type: string; id: string; version?: number; href: string }; resultHref?: string; headers?: Record<string, string> }>): Promise<unknown> {
    const principal = principalOf(request); const idempotencyKey = header(request, 'idempotency-key'); if (idempotencyKey === undefined) throw this.problem(428, 'PRECONDITION_REQUIRED', 'Idempotency-Key is required', request);
    const requestIfMatch = header(request, 'if-match');
    const input = { actorId: principal.userId, organizationId: principal.organizationId, operationId, idempotencyKey, requestHash: canonicalRequestHash({ method: request.method, path: request.url.split('?')[0] ?? request.url, query: canonicalQuery(request), body: request.body, ...(requestIfMatch === undefined ? {} : { ifMatch: requestIfMatch }) }) };
    try {
      const outcome = await this.idempotency.execute(input, async (client, claim) => { try { const result = await work(client, claim); return { status, body: result.body, resource: result.resource, resultHref: result.resultHref ?? result.resource.href, ...(result.headers === undefined ? {} : { responseHeaders: result.headers }) }; } catch (error) { if (isRetryableTransactionError(error)) throw error; const fileProblem = problemForFileError(error, requestId(request)); if (fileProblem !== undefined) throw projectV2Problem(new ProblemError(fileProblem), request); throw projectV2Problem(error, request); } });
      if (isCommandStatus(outcome)) {
        if (outcome.state === 'RECOVERY_REQUIRED') {
          throw this.recoveryProblem(request, reply, operationId);
        }
        reply.code(202).header('x-request-id', requestId(request)).header('cache-control', 'no-store').header('content-location', '/api/v2/commands/status').header('retry-after', String(Math.max(1, Math.ceil(outcome.retryAfterMs / 1000))));
        return publicCommandStatus(outcome, isV2RecoveryOperation(operationId));
      }
      for (const [name, value] of Object.entries(outcome.responseHeaders ?? {})) reply.header(name, value); if (outcome.replayed === true) reply.header('idempotent-replay', 'true'); reply.code(outcome.status).header('cache-control', 'no-store').header('x-request-id', requestId(request)); return outcome.body;
    } catch (error) {
      if (error instanceof IdempotencyConflictError) throw this.problem(409, 'IDEMPOTENCY_KEY_REUSED', 'Idempotency-Key was reused with a different request', request, { kind: 'IDEMPOTENCY', operationId, commandStatusHref: '/api/v2/commands/status' });
      if (error instanceof CommandFailureError) {
        if (error.replayed) reply.header('idempotent-replay', 'true');
        throw new ProblemError(error.problem);
      }
      if (error instanceof RecoverableProblemError) {
        throw this.recoveryProblem(request, reply, operationId);
      }
      if (error instanceof IdempotencyOwnershipLostError) {
        throw this.recoveryProblem(request, reply, operationId);
      }
      throw error;
    }
  }

  private recoveryProblem(request: V2Request, reply: FastifyReply, operationId: string): RecoverableProblemError {
    const requestIdValue = requestId(request);
    if (isV2RecoveryOperation(operationId)) {
      reply.header('x-request-id', requestIdValue).header('cache-control', 'no-store').header('content-location', '/api/v2/commands/status').header('retry-after', '1');
      return new RecoverableProblemError(buildProblem({ status: 503, code: 'DEPENDENCY_UNAVAILABLE', title: 'Mutation recovery required', requestId: requestIdValue, retryable: true, meta: { kind: 'IDEMPOTENCY', operationId, commandStatusHref: '/api/v2/commands/status' } }));
    }
    return new RecoverableProblemError(buildProblem({ status: 503, code: 'DEPENDENCY_UNAVAILABLE', title: 'Mutation dependency unavailable', requestId: requestIdValue, retryable: true }));
  }

  private async assertPaymentVisible(client: PoolClient, principal: AuthorizationPrincipal, id: string, request: V2Request): Promise<void> {
    const row = (await client.query<{ organization_id: string; owner_user_id: string; business_group_id: string | null }>('SELECT p.organization_id,o.owner_user_id,o.business_group_id FROM receivables.payment p JOIN orders.order_header o ON o.organization_id=p.organization_id AND o.id=p.order_id WHERE p.organization_id=$1 AND p.id=$2', [principal.organizationId, id])).rows[0];
    if (row === undefined || !visiblePayment(principal, row)) throw this.problem(404, 'RESOURCE_NOT_FOUND', 'Resource not found', request);
  }

  private async releaseOrderReservations(client: PoolClient, principal: AuthorizationPrincipal, orderId: string, request: V2Request): Promise<void> {
    await this.orders.releaseReservationsForCancel(client, { organizationId: principal.organizationId, orderId, actorUserId: principal.userId, requestId: requestId(request) });
  }

  private async skuApi(row: SkuRow, executor: Pool | PoolClient): Promise<JsonObject> { const policies = await executor.query<PolicyRow>('SELECT id,version,currency,unit_price::text,valid_from,valid_to,is_primary,risk_buffer_bps FROM catalog.price_policy WHERE organization_id=$1 AND sku_id=$2 ORDER BY valid_from DESC,id', [row.organization_id, row.id]); return { id: row.id, organizationId: row.organization_id, version: Number(row.version), createdAt: row.created_at.toISOString(), updatedAt: row.updated_at.toISOString(), productId: row.product_id, skuCode: row.sku_code, name: row.name, unit: row.unit, baseUnit: row.base_unit, trackingMode: row.tracking_mode, standardizationMode: row.standardization_mode, lowStockThreshold: row.low_stock_threshold, status: row.status, pricePolicies: policies.rows.map(policyApi), ...(row.metadata === undefined ? {} : { metadata: row.metadata }) }; }

  private async orderApi(row: OrderRow, executor: Pool | PoolClient, principal: AuthorizationPrincipal): Promise<JsonObject> { const lines = await this.loadLines(executor, row.organization_id, row.id); const state = projectOrderV2({ status: row.status, stage: row.stage, permissions: principal.permissions }); return { id: row.id, organizationId: row.organization_id, version: Number(row.version), createdAt: row.created_at.toISOString(), updatedAt: row.updated_at.toISOString(), customerId: row.customer_id, orderNo: row.order_no, currency: row.currency, status: row.status, stage: row.stage, lines, totalAmount: row.total_amount, capabilities: state.capabilities, allowedTransitions: state.allowedTransitions, metadata: row.metadata }; }

  private async loadLines(executor: Pool | PoolClient, organizationId: string, orderId: string): Promise<JsonObject[]> { const result = await executor.query<OrderItemRow>(`SELECT oi.id,oi.order_id,oi.line_id,oi.item_kind,oi.sku_id,oi.standardization_mode,oi.item_name,oi.unit,oi.quantity::text,oi.unit_price::text,oi.line_amount::text,oi.currency,oi.order_currency_v2,oi.source_price_currency,oi.source_unit_price::text,oi.effective_unit_price_v2::text,oi.line_amount_v2::text,oi.price_source_kind,oi.price_captured_at,oi.image_file_id,oi.price_snapshot_v2_id,oi.fx_snapshot_v2_id,ps.source_kind,ps.source_currency,ps.source_unit_price AS source_unit_price_v2,ps.captured_at AS snapshot_captured_at,fx.base_currency AS fx_base_currency,fx.quote_currency AS fx_quote_currency,fx.raw_market_rate::text AS fx_raw_market_rate,fx.risk_buffer_bps AS fx_risk_buffer_bps,fx.effective_rate::text AS fx_effective_rate,fx.source AS fx_source,fx.captured_at AS fx_captured_at FROM orders.order_item oi LEFT JOIN catalog.price_snapshot_v2 ps ON ps.organization_id=oi.organization_id AND ps.id=oi.price_snapshot_v2_id LEFT JOIN orders.fx_snapshot_v2 fx ON fx.organization_id=oi.organization_id AND fx.id=oi.fx_snapshot_v2_id WHERE oi.organization_id=$1 AND oi.order_id=$2 ORDER BY oi.line_no,oi.id`, [organizationId, orderId]); return result.rows.map((line) => { const sourceCurrency = line.source_price_currency ?? line.source_currency ?? line.currency; const sourcePrice = line.source_unit_price ?? line.source_unit_price_v2 ?? line.unit_price; const kind = line.item_kind; const fx = sourceCurrency === line.currency ? null : line.fx_base_currency === null || line.fx_quote_currency === null ? null : { baseCurrency: line.fx_base_currency, quoteCurrency: line.fx_quote_currency, rawMarketRate: line.fx_raw_market_rate!, riskBufferBps: line.fx_risk_buffer_bps!, effectiveRate: line.fx_effective_rate!, source: line.fx_source!, capturedAt: line.fx_captured_at!.toISOString() }; validateV2LinePricing({ itemKind: kind, orderCurrency: line.currency, sourceCurrency, sourceKind: line.price_source_kind ?? (kind === 'STANDARD' ? 'CATALOG_POLICY' : 'MANUAL_QUOTE'), fxSnapshot: fx }); return { lineId: line.line_id ?? line.id, itemKind: kind, ...(kind === 'STANDARD' ? { skuId: line.sku_id!, standardizationMode: line.standardization_mode!, priceSnapshot: { sourceKind: 'CATALOG_POLICY', sourceCurrency, sourceUnitPrice: sourcePrice, capturedAt: (line.price_captured_at ?? line.snapshot_captured_at ?? new Date()).toISOString() } } : { standardizationMode: line.standardization_mode as 'SIMPLE' | 'NONE', priceSnapshot: { sourceKind: 'MANUAL_QUOTE', sourceCurrency, sourceUnitPrice: sourcePrice, capturedAt: (line.price_captured_at ?? line.snapshot_captured_at ?? new Date()).toISOString() } }), name: line.item_name, unit: line.unit, quantity: line.quantity, effectiveUnitPrice: line.effective_unit_price_v2 ?? line.unit_price, lineAmount: line.line_amount_v2 ?? line.line_amount, currency: line.currency, fxSnapshot: fx, imageFileId: line.image_file_id }; }); }

  private async prepareLine(client: PoolClient, principal: AuthorizationPrincipal, currency: string, line: JsonObject, seenImages: Set<string>, request: V2Request): Promise<LineContext> { const itemKind = stringRequired(line, 'itemKind') as 'STANDARD' | 'NON_STANDARD'; const quantity = stringRequired(line, 'quantity'); const imageFileId = stringOptional(line, 'imageFileId') ?? null; if (imageFileId !== null) { if (seenImages.has(imageFileId)) throw this.problem(400, 'VALIDATION_FAILED', 'An image file cannot be reused by multiple lines', request); seenImages.add(imageFileId); await this.assertImage(client, principal, imageFileId, request); } if (itemKind === 'NON_STANDARD') { const name = stringRequired(line, 'name'); const unit = stringRequired(line, 'unit'); const quote = stringRequired(line, 'quotedUnitPrice'); const mode = stringRequired(line, 'standardizationMode') as 'SIMPLE' | 'NONE'; const effective = amount(quote); const result: LineContext = { itemKind, skuId: null, name, unit, quantity, sourceCurrency: currency, sourceUnitPrice: effective, effectiveUnitPrice: effective, lineAmount: multiplyAmount(quantity, effective), standardizationMode: mode, sourceKind: 'MANUAL_QUOTE', policyId: null, fx: null, imageFileId, lineId: randomUUID() }; validateV2LinePricing({ itemKind, orderCurrency: currency, sourceCurrency: currency, sourceKind: 'MANUAL_QUOTE', fxSnapshot: null }); return result; } const skuId = stringRequired(line, 'skuId'); const sku = (await client.query<SkuRow>('SELECT id,organization_id,version,created_at,updated_at,product_id,sku_code,name,unit,base_unit,tracking_mode,standardization_mode,low_stock_threshold::text,price::text,status,metadata FROM catalog.sku WHERE organization_id=$1 AND id=$2 FOR SHARE', [principal.organizationId, skuId])).rows[0]; if (sku === undefined) throw this.problem(404, 'RESOURCE_NOT_FOUND', 'Resource not found', request); if (sku.status !== 'ACTIVE') throw stateProblem(request, skuId, 'INACTIVE'); if (sku.standardization_mode === null) throw stateProblem(request, skuId, 'UNCLASSIFIED'); const policy = await this.selectPolicy(client, principal.organizationId, skuId, currency); if (policy === undefined) throw stateProblem(request, skuId, 'PRICE_POLICY_UNAVAILABLE'); let fx: FxContext | null = null; if (policy.currency !== currency) { const rate = (await client.query<{ rate: string; source: string; captured_at: Date }>('SELECT rate::text,source,captured_at FROM catalog.exchange_rate_snapshot WHERE organization_id=$1 AND base_currency=$2 AND quote_currency=$3 ORDER BY captured_at DESC,id DESC LIMIT 1', [principal.organizationId, policy.currency, currency])).rows[0]; if (rate === undefined) throw new RecoverableProblemError(buildProblem({ status: 503, code: 'DEPENDENCY_UNAVAILABLE', title: 'Exchange rate unavailable', requestId: requestId(request), retryable: true })); const effectiveRate = rateHalfUp(rate.rate, policy.risk_buffer_bps ?? 0); fx = { baseCurrency: policy.currency, quoteCurrency: currency, rawMarketRate: rate.rate, riskBufferBps: policy.risk_buffer_bps ?? 0, effectiveRate, source: rate.source, capturedAt: rate.captured_at.toISOString() }; } const effective = fx === null ? policy.unit_price : amount(multiplyRate(policy.unit_price, fx.effectiveRate)); const result: LineContext = { itemKind, skuId, name: sku.name, unit: sku.unit, quantity, sourceCurrency: policy.currency, sourceUnitPrice: policy.unit_price, effectiveUnitPrice: effective, lineAmount: multiplyAmount(quantity, effective), standardizationMode: sku.standardization_mode, sourceKind: 'CATALOG_POLICY', policyId: policy.id, fx, imageFileId, lineId: randomUUID() }; validateV2LinePricing({ itemKind, orderCurrency: currency, sourceCurrency: policy.currency, sourceKind: 'CATALOG_POLICY', fxSnapshot: fx }); return result; }

  private async applyPricePolicy(client: PoolClient, organizationId: string, skuId: string, mutation: JsonObject, request: V2Request): Promise<void> {
    const action = stringRequired(mutation, 'action');
    const hasValidTo = Object.hasOwn(mutation, 'validTo');
    const validTo = mutation.validTo === null ? null : typeof mutation.validTo === 'string' ? mutation.validTo : undefined;
    if ((action === 'CREATE' || action === 'REPLACE') && !hasValidTo) throw this.problem(400, 'VALIDATION_FAILED', 'Price policy validTo is required', request);
    if ((action === 'CREATE' || action === 'REPLACE') && validTo === undefined) throw this.problem(400, 'VALIDATION_FAILED', 'Price policy validTo must be a date or null', request);
    try {
      if (action === 'CREATE') {
        await client.query(`INSERT INTO catalog.price_policy (id,organization_id,sku_id,currency,unit_price,valid_from,valid_to,is_primary,risk_buffer_bps) VALUES ($1,$2,$3,$4,$5::numeric,$6::timestamptz,$7::timestamptz,$8,$9)`, [randomUUID(), organizationId, skuId, stringRequired(mutation, 'currency'), stringRequired(mutation, 'unitPrice'), stringRequired(mutation, 'validFrom'), validTo, booleanRequired(mutation, 'isPrimary'), integerRequired(mutation, 'riskBufferBps')]);
        return;
      }
      const policyId = stringRequired(mutation, 'policyId');
      const expectedVersion = integerRequired(mutation, 'version');
      const current = (await client.query<PolicyRow>('SELECT id,version,currency,unit_price::text,valid_from,valid_to,is_primary,risk_buffer_bps FROM catalog.price_policy WHERE organization_id=$1 AND sku_id=$2 AND id=$3 FOR UPDATE', [organizationId, skuId, policyId])).rows[0];
      if (current === undefined) throw this.problem(404, 'RESOURCE_NOT_FOUND', 'Price policy not found', request);
      if (Number(current.version) !== expectedVersion) throw versionProblem(request, Number(current.version), `/api/v2/skus/${skuId}`);
      if (action === 'REPLACE') {
        await client.query(`UPDATE catalog.price_policy SET currency=$4,unit_price=$5::numeric,valid_from=$6::timestamptz,valid_to=$7::timestamptz,is_primary=$8,risk_buffer_bps=$9,version=version+1 WHERE organization_id=$1 AND sku_id=$2 AND id=$3 AND version=$10`, [organizationId, skuId, policyId, stringRequired(mutation, 'currency'), stringRequired(mutation, 'unitPrice'), stringRequired(mutation, 'validFrom'), validTo, booleanRequired(mutation, 'isPrimary'), integerRequired(mutation, 'riskBufferBps'), expectedVersion]);
        return;
      }
      if (action === 'END') {
        if (mutation.validTo === undefined || typeof mutation.validTo !== 'string') throw this.problem(400, 'VALIDATION_FAILED', 'Price policy end validTo is required', request);
        await client.query(`UPDATE catalog.price_policy SET valid_to=$4::timestamptz,version=version+1 WHERE organization_id=$1 AND sku_id=$2 AND id=$3 AND version=$5`, [organizationId, skuId, policyId, mutation.validTo, expectedVersion]);
        return;
      }
      throw this.problem(400, 'VALIDATION_FAILED', 'Unknown price policy action', request);
    } catch (error) {
      if (isPgCode(error, '23P01')) throw this.problem(409, 'STATE_CONFLICT', 'Price policy window conflicts with an active primary policy', request, { kind: 'STATE_CONFLICT', resourceType: 'SKU', resourceId: skuId, currentState: 'PRICE_POLICY_WINDOW_CONFLICT' });
      throw error;
    }
  }

  private async selectPolicy(client: PoolClient, organizationId: string, skuId: string, currency: string): Promise<PolicyRow | undefined> { const same = await client.query<PolicyRow>(`SELECT id,version,currency,unit_price::text,valid_from,valid_to,is_primary,risk_buffer_bps FROM catalog.price_policy WHERE organization_id=$1 AND sku_id=$2 AND currency=$3 AND valid_from<=clock_timestamp() AND (valid_to IS NULL OR valid_to>clock_timestamp()) ORDER BY is_primary DESC NULLS LAST,valid_from DESC,id LIMIT 1 FOR SHARE`, [organizationId, skuId, currency]); if (same.rows[0] !== undefined) return same.rows[0]; const primary = await client.query<PolicyRow>(`SELECT id,version,currency,unit_price::text,valid_from,valid_to,is_primary,risk_buffer_bps FROM catalog.price_policy WHERE organization_id=$1 AND sku_id=$2 AND is_primary IS TRUE AND valid_from<=clock_timestamp() AND (valid_to IS NULL OR valid_to>clock_timestamp()) ORDER BY id FOR SHARE`, [organizationId, skuId]); return primary.rows.length === 1 ? primary.rows[0] : undefined; }

  private async assertImage(client: PoolClient, principal: AuthorizationPrincipal, fileId: string, request: V2Request): Promise<void> { requirePermission(principal, 'file.read', 'FILE'); const row = await this.files.findAvailableFileForUse({ client, principal, fileId }); if (row === undefined) throw this.problem(404, 'RESOURCE_NOT_FOUND', 'Resource not found', request); if (row.status !== 'AVAILABLE') throw this.problem(409, 'FILE_NOT_READY', 'File is not ready', request, { kind: 'FILE_NOT_READY', fileId, state: row.status, statusHref: `/api/v2/files/${fileId}` }); }

  private async insertPreparedLine(client: PoolClient, principal: AuthorizationPrincipal, orderId: string, lineNo: number, line: LineContext, ownerUserId: string, businessGroupId: string | null, requiredPermission: 'order.create' | 'order.update', commandId: string): Promise<void> {
    const provenance = { organizationId: principal.organizationId, orderId, lineId: line.lineId, commandId };
    const capturedAt = new Date(Date.now()).toISOString();
    const priceFingerprint = sha(JSON.stringify({ ...provenance, itemKind: line.itemKind, skuId: line.skuId, standardizationMode: line.standardizationMode, itemName: line.name, unit: line.unit, sourceKind: line.sourceKind, sourceCurrency: line.sourceCurrency, sourceUnitPrice: line.sourceUnitPrice, sourcePolicyId: line.policyId, capturedAt }));
    const priceInsert = await client.query<{ id: string }>(`INSERT INTO catalog.price_snapshot_v2 (id,organization_id,item_kind,sku_id,standardization_mode,item_name,unit,source_kind,source_currency,source_unit_price,source_policy_id,captured_at,fingerprint) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::numeric,$11,$12,$13) ON CONFLICT (organization_id,fingerprint) DO NOTHING RETURNING id`, [randomUUID(), principal.organizationId, line.itemKind, line.skuId, line.standardizationMode, line.name, line.unit, line.sourceKind, line.sourceCurrency, line.sourceUnitPrice, line.policyId, capturedAt, priceFingerprint]);
    const priceSnapshotId = priceInsert.rows[0]?.id ?? (await client.query<{ id: string }>('SELECT id FROM catalog.price_snapshot_v2 WHERE organization_id=$1 AND fingerprint=$2', [principal.organizationId, priceFingerprint])).rows[0]?.id;
    if (priceSnapshotId === undefined) throw new Error('price snapshot insert did not produce an id');
    let fxId: string | null = null;
    if (line.fx !== null) {
      const fxFingerprint = sha(JSON.stringify({ ...provenance, baseCurrency: line.fx.baseCurrency, quoteCurrency: line.fx.quoteCurrency, rawMarketRate: line.fx.rawMarketRate, riskBufferBps: line.fx.riskBufferBps, effectiveRate: line.fx.effectiveRate, source: line.fx.source, capturedAt: line.fx.capturedAt }));
      const fxInsert = await client.query<{ id: string }>(`INSERT INTO orders.fx_snapshot_v2 (id,organization_id,base_currency,quote_currency,raw_market_rate,risk_buffer_bps,effective_rate,source,captured_at,fingerprint) VALUES ($1,$2,$3,$4,$5::numeric,$6,$7::numeric,$8,$9,$10) ON CONFLICT (organization_id,fingerprint) DO NOTHING RETURNING id`, [randomUUID(), principal.organizationId, line.fx.baseCurrency, line.fx.quoteCurrency, line.fx.rawMarketRate, line.fx.riskBufferBps, line.fx.effectiveRate, line.fx.source, line.fx.capturedAt, fxFingerprint]);
      fxId = fxInsert.rows[0]?.id ?? (await client.query<{ id: string }>('SELECT id FROM orders.fx_snapshot_v2 WHERE organization_id=$1 AND fingerprint=$2', [principal.organizationId, fxFingerprint])).rows[0]?.id ?? null;
      if (fxId === null) throw new Error('FX snapshot insert did not produce an id');
    }
    const orderCurrency = line.fx?.quoteCurrency ?? line.sourceCurrency;
    await client.query(`INSERT INTO orders.order_item (id,organization_id,order_id,line_no,item_kind,sku_id,item_name,unit,quantity,unit_price,line_amount,currency,product_snapshot,line_id,v2_snapshot_version,standardization_mode,order_currency_v2,source_price_currency,source_unit_price,effective_unit_price_v2,line_amount_v2,price_snapshot_v2_id,fx_snapshot_v2_id,price_source_kind,price_captured_at,image_file_id) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::numeric,$10::numeric,$11::numeric,$12,'{}'::jsonb,$13,1,$14,$12,$15,$16::numeric,$17::numeric,$18::numeric,$19,$20,$21,clock_timestamp(),$22)`, [randomUUID(), principal.organizationId, orderId, lineNo, line.itemKind, line.skuId, line.name, line.unit, line.quantity, line.effectiveUnitPrice, line.lineAmount, orderCurrency, line.lineId, line.standardizationMode, line.sourceCurrency, line.sourceUnitPrice, line.effectiveUnitPrice, line.lineAmount, priceSnapshotId, fxId, line.sourceKind, line.imageFileId]);
    if (line.imageFileId !== null) await this.files.linkOrderImage(client, { principal, fileId: line.imageFileId, orderId, ownerUserId, businessGroupId, requiredPermission });
  }

  private async replaceLines(client: PoolClient, principal: AuthorizationPrincipal, order: OrderRow, replacements: readonly unknown[], request: V2Request, commandId: string): Promise<void> { const current = (await client.query<{ id: string; line_id: string | null; item_kind: 'STANDARD' | 'NON_STANDARD' }>('SELECT id,line_id,item_kind FROM orders.order_item WHERE organization_id=$1 AND order_id=$2 FOR UPDATE', [principal.organizationId, order.id])).rows; const byLine = new Map(current.map((row) => [row.line_id ?? row.id, row])); const seen = new Set<string>(); const images = new Set<string>(); const prepared: { row: (typeof current)[number] | undefined; line: LineContext }[] = []; for (const raw of replacements) { const value = object(raw); const id = stringOptional(value, 'lineId'); if (id !== undefined && seen.has(id)) throw this.problem(400, 'VALIDATION_FAILED', 'Duplicate lineId', request); if (id !== undefined) seen.add(id); const old = id === undefined ? undefined : byLine.get(id); if (id !== undefined && old === undefined) throw this.problem(409, 'VERSION_CONFLICT', 'Order line no longer exists', request); const kind = stringRequired(value, 'itemKind'); if (old !== undefined && old.item_kind !== kind) throw this.problem(409, 'STATE_CONFLICT', 'Order line kind cannot change in place', request, { kind: 'STATE_CONFLICT', resourceType: 'ORDER', resourceId: order.id, currentState: 'LINE_KIND_CONFLICT' }); const line = await this.prepareLine(client, principal, order.currency, value, images, request); line.lineId = id ?? randomUUID(); prepared.push({ row: old, line }); } for (const old of current) if (!seen.has(old.line_id ?? old.id)) await client.query('DELETE FROM orders.order_item WHERE organization_id=$1 AND id=$2', [principal.organizationId, old.id]); for (const [index, item] of prepared.entries()) { if (item.row !== undefined) await client.query('DELETE FROM orders.order_item WHERE organization_id=$1 AND id=$2', [principal.organizationId, item.row.id]); await this.insertPreparedLine(client, principal, order.id, index + 1, item.line, order.owner_user_id, order.business_group_id, 'order.update', commandId); } const finalImageIds = prepared.map(({ line }) => line.imageFileId).filter((fileId): fileId is string => fileId !== null); if (finalImageIds.length === 0) await client.query(`DELETE FROM files.file_link WHERE organization_id=$1 AND resource_type='ORDER' AND resource_id=$2 AND purpose='IMAGE'`, [principal.organizationId, order.id]); else await client.query(`DELETE FROM files.file_link WHERE organization_id=$1 AND resource_type='ORDER' AND resource_id=$2 AND purpose='IMAGE' AND file_id <> ALL($3::uuid[])`, [principal.organizationId, order.id, finalImageIds]); }

  private fileProblem(error: unknown, request: V2Request, fileId: string): ProblemError { const problem = problemForFileError(error, requestId(request), fileId); if (problem !== undefined) return projectV2Problem(new ProblemError(problem), request); return projectV2Problem(problemForBackend(error, request), request); }
  private problem(status: number, code: string, title: string, request: V2Request, meta?: JsonObject): ProblemError { return new ProblemError(buildProblem({ status, code, title, requestId: requestId(request), retryable: code === 'FILE_NOT_READY' || status >= 500, ...(meta === undefined ? {} : { meta }) })); }
}

const principalRequestIds = new WeakMap<object, string>();
function principalOf(request: V2Request): AuthorizationPrincipal { if (request.user === undefined) throw new ProblemError(buildProblem({ status: 401, code: 'AUTHENTICATION_REQUIRED', title: 'Authentication required', requestId: requestId(request), retryable: false })); const principal = request.user; principalRequestIds.set(principal, requestId(request)); return principal; }
function requestId(request: FastifyRequest): string { return normalizeRequestId(request.headers['x-request-id']); }
function header(request: FastifyRequest, name: string): string | undefined { const value = request.headers[name.toLowerCase()]; return Array.isArray(value) ? value[0] : value; }
function queryOf(request: FastifyRequest): JsonObject { return typeof request.query === 'object' && request.query !== null && !Array.isArray(request.query) ? request.query as JsonObject : {}; }
function canonicalQuery(request: FastifyRequest): Record<string, string | string[] | undefined> { return Object.fromEntries(Object.entries(queryOf(request)).map(([key, value]) => [key, Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : typeof value === 'string' ? value : undefined])); }
function object(value: unknown): JsonObject { if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new Error('Expected object'); return value as JsonObject; }
function objectOptional(value: JsonObject, key: string): JsonObject | undefined { const item = value[key]; return item === undefined ? undefined : object(item); }
function arrayRequired(value: JsonObject, key: string): unknown[] { const item = value[key]; if (!Array.isArray(item) || item.length === 0) throw new Error(`${key} must be a non-empty array`); return item; }
function stringRequired(value: JsonObject, key: string): string { const item = value[key]; if (typeof item !== 'string' || item.length === 0) throw new Error(`${key} is required`); return item; }
function stringOptional(value: JsonObject, key: string): string | undefined { return typeof value[key] === 'string' ? value[key] as string : undefined; }
function booleanRequired(value: JsonObject, key: string): boolean { if (typeof value[key] !== 'boolean') throw new Error(`${key} is required`); return value[key] as boolean; }
function integerRequired(value: JsonObject, key: string): number { if (typeof value[key] !== 'number' || !Number.isInteger(value[key])) throw new Error(`${key} is required`); return value[key] as number; }
function stringValue(value: unknown): string | undefined { return typeof value === 'string' ? value : Array.isArray(value) && typeof value[0] === 'string' ? value[0] : undefined; }
function productApi(row: ProductRow): JsonObject { return { id: row.id, organizationId: row.organization_id, version: Number(row.version), createdAt: row.created_at.toISOString(), updatedAt: row.updated_at.toISOString(), productCode: row.product_code, name: row.name, unit: row.unit, ...(row.description === null ? {} : { description: row.description }), ...(row.category_id === null ? { categoryId: null } : { categoryId: row.category_id }), status: row.status, metadata: row.metadata }; }
function policyApi(row: PolicyRow): JsonObject { return { policyId: row.id, version: Number(row.version), lifecycle: row.valid_to === null ? 'ACTIVE' : 'ENDED', currency: row.currency, unitPrice: row.unit_price, validFrom: row.valid_from.toISOString(), validTo: row.valid_to?.toISOString() ?? null, isPrimary: row.is_primary === true, riskBufferBps: row.risk_buffer_bps ?? 0 }; }
function requirePermission(principal: AuthorizationPrincipal, permission: string, resourceType: string): void { const scope = principal.scopes.get(resourceType); if (principal.status !== 'ACTIVE' || !principal.permissions.has(permission) || scope === undefined || (scope.scopeType === 'GROUP_SET' && scope.groupIds.length === 0)) throw new ProblemError(buildProblem({ status: 403, code: 'PERMISSION_DENIED', title: 'Permission denied', requestId: principalRequestIds.get(principal) ?? randomUUID(), retryable: false })); }
function visible(principal: AuthorizationPrincipal, row: Pick<OrderRow, 'organization_id' | 'owner_user_id' | 'business_group_id'>): boolean { const scope = principal.scopes.get('ORDER'); if (row.organization_id !== principal.organizationId || scope === undefined) return false; if (scope.scopeType === 'ALL_ORG') return true; if (scope.scopeType === 'OWN') return row.owner_user_id === principal.userId; return row.business_group_id !== null && scope.groupIds.includes(row.business_group_id); }
function primaryGroup(principal: AuthorizationPrincipal): string | null { const scope = principal.scopes.get('ORDER'); return scope?.scopeType === 'GROUP_SET' ? scope.groupIds[0] ?? null : null; }
function addScope(conditions: string[], values: unknown[], principal: AuthorizationPrincipal, alias: string): void { const scope = principal.scopes.get('ORDER'); if (scope?.scopeType === 'OWN') { values.push(principal.userId); conditions.push(`${alias}.owner_user_id=$${values.length}`); } else if (scope?.scopeType === 'GROUP_SET') { values.push(scope.groupIds); conditions.push(`${alias}.business_group_id=ANY($${values.length}::uuid[])`); } }
function etag(request: FastifyRequest): number { const parsed = parseEtag(header(request, 'if-match')); if (parsed === undefined) throw new ProblemError(buildProblem({ status: 428, code: 'PRECONDITION_REQUIRED', title: 'If-Match is required', requestId: requestId(request), retryable: false })); return parsed; }
function versionProblem(request: V2Request, version: number, href: string): ProblemError { return new ProblemError(buildProblem({ status: 409, code: 'VERSION_CONFLICT', title: 'Resource version conflict', requestId: requestId(request), retryable: false, meta: { kind: 'VERSION_CONFLICT', currentVersion: version, currentEtag: formatEtag(version), resourceHref: href } })); }
function stateProblem(request: V2Request, resourceId: string, currentState: string, resourceType: V2StateResource = 'SKU'): ProblemError { return new ProblemError(buildProblem({ status: 409, code: 'STATE_CONFLICT', title: 'State conflict', requestId: requestId(request), retryable: false, meta: { kind: 'STATE_CONFLICT', resourceType, resourceId, currentState } })); }
function isAdjacent(from: Stage, to: Stage): boolean { return ({ INITIAL_CONTACT: 'QUOTING', QUOTING: 'QUOTE_FOLLOW_UP', QUOTE_FOLLOW_UP: 'DEPOSIT_PENDING', DEPOSIT_PENDING: 'DEPOSIT_CONFIRMED', DEPOSIT_CONFIRMED: 'FULFILLMENT', FULFILLMENT: 'FOB_COMPLETED', FOB_COMPLETED: 'CLOSED' } as Partial<Record<Stage, Stage>>)[from] === to; }
function statusForStage(stage: Stage): Status { return stage === 'CLOSED' ? 'FULFILLED' : ['INITIAL_CONTACT', 'QUOTING', 'QUOTE_FOLLOW_UP'].includes(stage) ? 'DRAFT' : 'CONFIRMED'; }
async function appendAudit(client: PoolClient, principal: AuthorizationPrincipal, action: string, type: string, id: string, requestId: string): Promise<void> { await client.query(`INSERT INTO audit.audit_event (id,organization_id,actor_user_id,action,resource_type,resource_id,outcome,request_id) VALUES ($1,$2,$3,$4,$5,$6,'SUCCEEDED',$7)`, [randomUUID(), principal.organizationId, principal.userId, action, type, id, requestId]); }
async function appendOutbox(client: PoolClient, organizationId: string, id: string, eventType: string, requestId: string): Promise<void> { const aggregateType = eventType.startsWith('catalog') ? 'CATALOG' : eventType.startsWith('inventory') ? 'INVENTORY' : eventType.startsWith('payment') ? 'PAYMENT' : 'ORDER'; await client.query(`INSERT INTO integration.outbox_event (id,organization_id,aggregate_type,aggregate_id,event_type,payload) VALUES ($1,$2,$3,$4,$5,$6::jsonb)`, [randomUUID(), organizationId, aggregateType, id, eventType, JSON.stringify({ requestId })]); }
function isCommandStatus(value: unknown): value is CommandStatus { return typeof value === 'object' && value !== null && 'state' in value && 'commandId' in value; }

export function projectV2Problem(error: unknown, request: V2Request): ProblemError {
  const mapped = problemForBackend(error, request);
  const original = mapped.problem;
  const meta = original.meta;
  const projected = { ...(meta ?? {}) };
  for (const key of ['resourceHref', 'reversalHref', 'statusHref'] as const) {
    const value = projected[key];
    if (typeof value === 'string' && value.startsWith('/api/v1/')) projected[key] = value.replace('/api/v1/', '/api/v2/');
  }
  if (original.code === 'INVENTORY_INSUFFICIENT' && Array.isArray(projected.shortages)) {
    projected.kind = 'INVENTORY_INSUFFICIENT';
    projected.shortages = projected.shortages.map((value) => {
      if (typeof value !== 'object' || value === null || Array.isArray(value)) return value;
      const shortage = { ...(value as Record<string, unknown>) };
      if (shortage.kind === 'DEPOSIT') shortage.kind = 'DEPOSIT_APPROVAL';
      return shortage;
    });
    return new ProblemError({ ...original, retryable: false, meta: projected });
  }
  if (original.code === 'VERSION_CONFLICT') return new ProblemError({ ...original, retryable: false, meta: { ...projected, kind: 'VERSION_CONFLICT' } });
  if (original.code === 'RESOURCE_NOT_FOUND' && typeof projected.resourceHref === 'string') {
    const problem = { ...original };
    delete problem.meta;
    problem.instance = projected.resourceHref;
    return new ProblemError(problem);
  }
  if (original.code === 'VALIDATION_FAILED' && typeof projected.resourceHref === 'string') {
    return new ProblemError({ ...original, instance: projected.resourceHref, meta: { ...(Array.isArray(projected.violations) ? { violations: projected.violations } : {}) } });
  }
  if (original.code === 'FILE_NOT_READY') {
    const fileId = typeof projected.fileId === 'string' ? projected.fileId : pathParam(request, 'fileId');
    return new ProblemError({ ...original, retryable: true, meta: { ...projected, kind: 'FILE_NOT_READY', ...(fileId === undefined ? {} : { statusHref: `/api/v2/files/${fileId}` }) } });
  }
  if (original.code === 'IDEMPOTENCY_KEY_REUSED') return new ProblemError({ ...original, retryable: false, meta: { ...projected, kind: 'IDEMPOTENCY' } });
  if (original.status === 409 && original.code !== 'DUPLICATE_BUSINESS_KEY') {
    const resourceId = uuidValue(projected.resourceId) ? String(projected.resourceId) : undefined;
    const resourceType = validV2StateResource(projected.resourceType) ? projected.resourceType : undefined;
    if (resourceId !== undefined && resourceType !== undefined) return new ProblemError({ ...original, type: 'urn:autoflow:problem:state-conflict', title: 'State conflict', code: 'STATE_CONFLICT', retryable: false, meta: { kind: 'STATE_CONFLICT', resourceType, resourceId, ...(typeof projected.reasonCode === 'string' ? { reasonCode: projected.reasonCode } : {}), currentState: typeof projected.currentState === 'string' ? projected.currentState : original.code } });
  }
  return new ProblemError({ ...original, ...(Object.keys(projected).length === 0 ? {} : { meta: projected }) }, mapped.disposition);
}

type V2StateResource = 'SKU' | 'FILE' | 'ORDER' | 'INVENTORY_RESERVATION' | 'INVENTORY_OPERATION' | 'INVENTORY_OBSERVATION' | 'PAYMENT' | 'TASK';
function validV2StateResource(value: unknown): value is V2StateResource { return value === 'SKU' || value === 'FILE' || value === 'ORDER' || value === 'INVENTORY_RESERVATION' || value === 'INVENTORY_OPERATION' || value === 'INVENTORY_OBSERVATION' || value === 'PAYMENT' || value === 'TASK'; }
function uuidValue(value: unknown): value is string { return typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value); }
function pathParam(request: V2Request, name: string): string | undefined { const params = request.params; return isRecord(params) && typeof params[name] === 'string' ? params[name] : undefined; }

function publicCommandStatus(value: CommandStatus, v2Resource: boolean): JsonObject {
  const status = value as CommandStatus & { resource?: unknown; attemptCount?: unknown; claimRole?: unknown };
  const resource = status.resource;
  const publicResource = v2Resource && resource !== null && typeof resource === 'object' && !Array.isArray(resource)
    ? (() => {
      const candidate = resource as Record<string, unknown>;
      if (typeof candidate.type !== 'string' || typeof candidate.id !== 'string' || typeof candidate.href !== 'string') return resource;
      return { resourceType: candidate.type, resourceId: candidate.id, href: candidate.href };
    })()
    : resource;
  return {
    commandId: status.commandId,
    operationId: status.operationId,
    state: status.state,
    startedAt: status.startedAt,
    completedAt: status.completedAt,
    expiresAt: status.expiresAt,
    retryAfterMs: status.retryAfterMs,
    httpStatus: status.httpStatus,
    resource: publicResource,
    resultHref: status.resultHref,
    problem: status.problem,
  };
}

function isV2RecoveryOperation(operationId: string): boolean {
  return new Set([
    'releaseInventoryReservationV2', 'issueInventoryReservationV2', 'createSimpleInventoryObservationV2',
    'createInitialReceiptV2', 'createInventoryReceiptV2', 'createInventoryAdjustmentV2', 'reverseInventoryOperationV2',
    'createPaymentV2', 'attachPaymentProofV2', 'submitPaymentReviewV2', 'reviewPaymentV2', 'reversePaymentV2',
  ]).has(operationId);
}
interface InventoryBalanceV2Row extends QueryResultRow { id: string; organization_id: string; version: number | string; created_at: Date; updated_at: Date; sku_id: string; location_id: string; on_hand: string; reserved: string; below_threshold: boolean; unit: string; low_stock_threshold: string; __cursor_value?: string | Date; }
interface InventoryMovementV2Row extends QueryResultRow { id: string; operation_id: string; organization_id: string; reservation_id: string | null; reservation_line_id: string | null; sku_id: string; location_id: string; movement_type: 'RECEIPT' | 'ISSUE' | 'ADJUSTMENT' | 'RESERVATION' | 'RELEASE' | 'EXPIRY_RELEASE' | 'REVERSAL'; quantity: string; on_hand_delta: string; reserved_delta: string; unit: string; occurred_at: Date; created_at: Date; __cursor_value?: string | Date; }
type MovementV2Row = InventoryMovementV2Row;
interface ReservationLineV2Row extends QueryResultRow { id: string; reservation_id: string; sku_id: string; location_id: string; quantity: string; active_quantity: string; consumed_quantity: string; released_quantity: string; unit: string; }
interface InventoryReservationV2Row extends QueryResultRow { id: string; organization_id: string; order_id: string | null; payment_id: string | null; version: number | string; status: 'ACTIVE' | 'PARTIALLY_CONSUMED' | 'CONSUMED' | 'RELEASED' | 'EXPIRED'; expires_at: Date | null; created_at: Date; updated_at: Date; __cursor_value?: string | Date; }
interface InventoryObservationV2Row extends QueryResultRow { id: string; organization_id: string; sku_id: string; observed_at: Date; created_at: Date; note: string; actor_user_id: string; metadata: JsonObject; __cursor_value?: string | Date; }
interface OperationV2Row extends QueryResultRow { id: string; organization_id: string; version: number | string; operation_type: 'INITIAL_RECEIPT' | 'RECEIPT' | 'ADJUSTMENT' | 'RESERVATION' | 'RELEASE' | 'EXPIRY_RELEASE' | 'ISSUE' | 'REVERSAL'; status: 'POSTED' | 'REVERSED'; reason_code: string | null; note: string | null; reservation_id: string | null; reversal_of_operation_id: string | null; created_at: Date; updated_at: Date; }
interface PaymentV2Row extends QueryResultRow { id: string; organization_id: string; order_id: string; payment_type: 'DEPOSIT' | 'BALANCE' | 'REFUND'; amount: string; currency: string; method: 'BANK_TRANSFER' | 'CASH' | 'CARD' | 'OTHER'; status: 'PENDING' | 'PENDING_REVIEW' | 'APPROVED' | 'REJECTED' | 'REVERSED'; version: number | string; created_by: string; submitted_by: string | null; submitted_at: Date | null; created_at: Date; updated_at: Date; __cursor_value?: string | Date; }
interface ReviewV2Row extends QueryResultRow { id: string; from_status: PaymentV2Row['status']; to_status: PaymentV2Row['status']; reviewer_user_id: string; reason: string | null; note: string | null; created_at: Date; }
function pageMeta(hasNext: boolean, nextCursor: string | null): JsonObject { return { hasNext, nextCursor }; }
function booleanValue(value: unknown): boolean | undefined { if (value === true || value === 'true') return true; if (value === false || value === 'false') return false; return undefined; }
function mapInventoryBalanceV2(row: InventoryBalanceV2Row): JsonObject { return { id: row.id, organizationId: row.organization_id, version: Number(row.version), skuId: row.sku_id, locationId: row.location_id, unit: row.unit, lowStockThreshold: row.low_stock_threshold, onHand: row.on_hand, reserved: row.reserved, available: addDecimal(row.on_hand, `-${row.reserved}`), belowThreshold: row.below_threshold, createdAt: row.created_at.toISOString(), updatedAt: row.updated_at.toISOString() }; }
function mapInventoryMovementV2(row: InventoryMovementV2Row): JsonObject { return { id: row.id, organizationId: row.organization_id, operationId: row.operation_id, reservationId: row.reservation_id, reservationLineId: row.reservation_line_id, skuId: row.sku_id, locationId: row.location_id, movementType: row.movement_type, quantity: absoluteDecimal(row.quantity), onHandDelta: row.on_hand_delta, reservedDelta: row.reserved_delta, unit: row.unit, occurredAt: row.occurred_at.toISOString(), createdAt: row.created_at.toISOString() }; }
function mapReservationLineV2(row: ReservationLineV2Row): JsonObject { return { id: row.id, skuId: row.sku_id, locationId: row.location_id, quantity: row.quantity, activeQuantity: row.active_quantity, consumedQuantity: row.consumed_quantity, releasedQuantity: row.released_quantity, unit: row.unit }; }
function mapOperationLineV2(row: MovementV2Row): JsonObject { return { id: row.id, skuId: row.sku_id, locationId: row.location_id, unit: row.unit, movementType: row.movement_type, quantity: absoluteDecimal(row.quantity), reservationLineId: row.reservation_line_id, onHandDelta: row.on_hand_delta, reservedDelta: row.reserved_delta }; }
function mapSimpleObservationV2(row: InventoryObservationV2Row): JsonObject { return { id: row.id, organizationId: row.organization_id, version: 1, skuId: row.sku_id, availabilityStatus: stringValue(row.metadata?.availabilityStatus) ?? 'UNKNOWN', note: row.note, observedAt: row.observed_at.toISOString(), observedBy: row.actor_user_id, createdAt: row.created_at.toISOString() }; }
function mapReviewV2(row: ReviewV2Row): JsonObject { const action = row.from_status === 'PENDING' && row.to_status === 'PENDING_REVIEW' ? 'SUBMIT_REVIEW' : row.from_status === 'PENDING_REVIEW' && row.to_status === 'APPROVED' ? 'APPROVE' : row.from_status === 'PENDING_REVIEW' && row.to_status === 'REJECTED' ? 'REJECT' : 'REVERSE'; return { id: row.id, action, fromStatus: row.from_status, toStatus: row.to_status, reason: action === 'REJECT' || action === 'REVERSE' ? row.reason : null, note: action === 'APPROVE' ? row.note : null, actorUserId: row.reviewer_user_id, occurredAt: row.created_at.toISOString() }; }
function requireScopedPermission(principal: AuthorizationPrincipal, permission: string, resourceType: string, request: V2Request, allowMissingScope = false): void { const scope = principal.scopes.get(resourceType) ?? principal.scopes.get('ORGANIZATION'); if (principal.status !== 'ACTIVE' || !principal.permissions.has(permission)) throw new ProblemError(buildProblem({ status: 403, code: 'PERMISSION_DENIED', title: 'Permission denied', requestId: requestId(request), retryable: false })); if (scope === undefined || (scope.scopeType === 'GROUP_SET' && scope.groupIds.length === 0)) { if (allowMissingScope) return; throw new ProblemError(buildProblem({ status: 404, code: 'RESOURCE_NOT_FOUND', title: 'Resource not found', requestId: requestId(request), retryable: false })); } }
function requireInventoryReservationPermission(principal: AuthorizationPrincipal, permission: string, request: V2Request, allowMissingScope = false): void { const scope = principal.scopes.get('INVENTORY'); if (principal.status !== 'ACTIVE' || !principal.permissions.has(permission)) throw new ProblemError(buildProblem({ status: 403, code: 'PERMISSION_DENIED', title: 'Permission denied', requestId: requestId(request), retryable: false })); if (scope === undefined || (scope.scopeType === 'GROUP_SET' && scope.groupIds.length === 0)) { if (allowMissingScope) return; throw new ProblemError(buildProblem({ status: 404, code: 'RESOURCE_NOT_FOUND', title: 'Resource not found', requestId: requestId(request), retryable: false })); } }
function requireInventoryAggregateRead(principal: AuthorizationPrincipal, request: V2Request): void { const scope = principal.scopes.get('INVENTORY') ?? principal.scopes.get('ORGANIZATION'); if (scope === undefined || scope.scopeType !== 'ALL_ORG') throw new ProblemError(buildProblem({ status: 404, code: 'RESOURCE_NOT_FOUND', title: 'Resource not found', requestId: requestId(request), retryable: false })); }
function paymentScope(principal: AuthorizationPrincipal): DataScopeGrant | undefined { return principal.scopes.get('PAYMENT') ?? principal.scopes.get('ORDER') ?? principal.scopes.get('ORGANIZATION'); }
function requirePaymentPermission(principal: AuthorizationPrincipal, permission: string, request: V2Request, allowMissingScope = false): void { const scope = paymentScope(principal); if (principal.status !== 'ACTIVE' || !principal.permissions.has(permission)) throw new ProblemError(buildProblem({ status: 403, code: 'PERMISSION_DENIED', title: 'Permission denied', requestId: requestId(request), retryable: false })); if (scope === undefined || (scope.scopeType === 'GROUP_SET' && scope.groupIds.length === 0)) { if (allowMissingScope) return; throw new ProblemError(buildProblem({ status: 404, code: 'RESOURCE_NOT_FOUND', title: 'Resource not found', requestId: requestId(request), retryable: false })); } }
function addPaymentScope(conditions: string[], values: unknown[], principal: AuthorizationPrincipal, alias: string): void { const scope = paymentScope(principal); if (scope === undefined || (scope.scopeType === 'GROUP_SET' && scope.groupIds.length === 0)) { conditions.push('1=0'); return; } if (scope.scopeType === 'OWN') { values.push(principal.userId); conditions.push(`${alias}.owner_user_id=$${values.length}`); } else if (scope.scopeType === 'GROUP_SET') { values.push(scope.groupIds); conditions.push(`${alias}.business_group_id=ANY($${values.length}::uuid[])`); } }
function addOrderVisibility(conditions: string[], values: unknown[], principal: AuthorizationPrincipal, alias: string): void { const scope = principal.scopes.get('ORDER') ?? principal.scopes.get('ORGANIZATION'); if (scope === undefined || (scope.scopeType === 'GROUP_SET' && scope.groupIds.length === 0)) { conditions.push('1=0'); return; } if (scope.scopeType === 'OWN') { values.push(principal.userId); conditions.push(`${alias}.owner_user_id=$${values.length}`); } else if (scope.scopeType === 'GROUP_SET') { values.push(scope.groupIds); conditions.push(`${alias}.business_group_id=ANY($${values.length}::uuid[])`); } }
function addInventoryReservationVisibility(conditions: string[], values: unknown[], principal: AuthorizationPrincipal, alias: string): void { const scope = principal.scopes.get('INVENTORY'); if (scope === undefined || (scope.scopeType === 'GROUP_SET' && scope.groupIds.length === 0)) { conditions.push('1=0'); return; } if (scope.scopeType === 'OWN') { values.push(principal.userId); conditions.push(`${alias}.owner_user_id=$${values.length}`); } else if (scope.scopeType === 'GROUP_SET') { values.push(scope.groupIds); conditions.push(`${alias}.business_group_id=ANY($${values.length}::uuid[])`); } }
function addInventoryAggregateVisibility(conditions: string[], _values: unknown[], principal: AuthorizationPrincipal, alias: string): void {
  void alias;
  // Balances and movements have no order owner/group foreign key. Only an
  // ALL_ORG inventory grant can safely observe these aggregates; fail closed
  // for OWN/GROUP_SET rather than leaking organization-wide ledger facts.
  const scope = principal.scopes.get('INVENTORY') ?? principal.scopes.get('ORGANIZATION');
  if (scope === undefined || scope.scopeType !== 'ALL_ORG') conditions.push('1=0');
}
export function inventoryReservationVisible(principal: AuthorizationPrincipal, row: { organizationId: string; ownerUserId: string; businessGroupId: string | null }): boolean {
  if (row.organizationId !== principal.organizationId) return false;
  const inventory = principal.scopes.get('INVENTORY');
  if (inventory === undefined || !scopeAllowsLinkedOrder(inventory, principal, row)) return false;
  const order = principal.scopes.get('ORDER') ?? principal.scopes.get('ORGANIZATION');
  if (order === undefined || !scopeAllowsLinkedOrder(order, principal, row)) return false;
  const payment = paymentScope(principal);
  return payment !== undefined && scopeAllowsLinkedOrder(payment, principal, row);
}
function scopeAllowsLinkedOrder(scope: DataScopeGrant, principal: AuthorizationPrincipal, row: { ownerUserId: string; businessGroupId: string | null }): boolean { if (scope.scopeType === 'ALL_ORG') return true; if (scope.scopeType === 'OWN') return row.ownerUserId === principal.userId; return scope.groupIds.length > 0 && row.businessGroupId !== null && scope.groupIds.includes(row.businessGroupId); }
function visiblePayment(principal: AuthorizationPrincipal, row: { organization_id: string; owner_user_id: string; business_group_id: string | null }): boolean { const scope = paymentScope(principal); if (row.organization_id !== principal.organizationId || scope === undefined || (scope.scopeType === 'GROUP_SET' && scope.groupIds.length === 0)) return false; if (scope.scopeType === 'ALL_ORG') return true; if (scope.scopeType === 'OWN') return row.owner_user_id === principal.userId; return row.business_group_id !== null && scope.groupIds.includes(row.business_group_id); }
function parseFixed(value: string, scale: number): bigint { const negative = value.startsWith('-'); const raw = negative ? value.slice(1) : value; const [whole, fraction = ''] = raw.split('.'); const result = BigInt(whole || '0') * (10n ** BigInt(scale)) + BigInt((fraction + '0'.repeat(scale)).slice(0, scale)); return negative ? -result : result; }
function fixed(value: bigint, scale: number): string { const negative = value < 0n; const absolute = negative ? -value : value; const base = 10n ** BigInt(scale); return `${negative ? '-' : ''}${absolute / base}.${(absolute % base).toString().padStart(scale, '0')}`; }
function addDecimal(left: string, right: string): string { return fixed(parseFixed(left, 6) + parseFixed(right, 6), 6); }
function absoluteDecimal(value: string): string { const parsed = parseFixed(value, 6); return fixed(parsed < 0n ? -parsed : parsed, 6); }
function addFixedAmount(left: string, right: string): string { return fixed(parseFixed(left, 4) + parseFixed(right, 4), 4); }
function pageSize(value: unknown): number { const number = typeof value === 'string' ? Number(value) : typeof value === 'number' ? value : 20; if (!Number.isInteger(number) || number < 1 || number > 100) throw new Error('INVALID_PAGE_SIZE'); return number; }
function sortPlan(resource: SortResource, sort: string): SortPlan { const defaultKey = resource === 'INVENTORY_MOVEMENT' ? 'occurredAt' : resource === 'INVENTORY_OBSERVATION' ? 'observedAt' : 'updatedAt'; if (sort === `-${defaultKey},-id`) { const column = SORT_COLUMNS[resource][defaultKey]!; return { expression: column.sql, rowKey: column.rowKey, valueType: column.valueType, direction: 'DESC' }; } const descending = sort.startsWith('-'); const compound = descending ? sort.slice(1) : sort; const token = compound.endsWith(',-id') ? compound.slice(0, -4) : compound.endsWith(',id') ? compound.slice(0, -3) : compound; const column = SORT_COLUMNS[resource][token]; if (column === undefined) throw new Error('INVALID_SORT'); return { expression: column.sql, rowKey: column.rowKey, valueType: column.valueType, direction: descending ? 'DESC' : 'ASC' }; }
function cursorSelection(plan: SortPlan): string { return plan.valueType === 'timestamp' ? `to_char(${plan.expression}, 'YYYY-MM-DD"T"HH24:MI:SS.USOF') AS "__cursor_value"` : `${plan.expression} AS "__cursor_value"`; }
function tupleFromRow(row: QueryResultRow, plan: SortPlan): CursorTuple { const record = row as Record<string, unknown>; const raw = record.__cursor_value ?? record[plan.rowKey]; const value = raw instanceof Date ? raw.toISOString() : String(raw); return { value, id: String(record.id) }; }
function cursorPredicate(plan: SortPlan, alias: string, cursor: CursorTuple, values: unknown[]): string { const valuePosition = values.length + 1; const idPosition = values.length + 2; values.push(cursor.value, cursor.id); const operator = plan.direction === 'DESC' ? '<' : '>'; const valueCast = plan.valueType === 'timestamp' ? `timestamptz` : plan.valueType === 'uuid' ? 'uuid' : 'text'; const rightValue = plan.valueType === 'text' ? `$${valuePosition}::text COLLATE "C"` : `$${valuePosition}::${valueCast}`; return `(${plan.expression}, ${alias}.id) ${operator} (${rightValue}, $${idPosition}::uuid)`; }
function makeCursor(principal: AuthorizationPrincipal, operation: string, resource: string, sort: string, filters: JsonObject, pageSizeValue: number, lastTuple: CursorTuple): string { const payload = JSON.stringify({ version: 'v2', operation, resource, organization: principal.organizationId, scopeFingerprint: scopeFingerprint(principal), authzVersion: principal.authzVersion, sort, filters, pageSize: pageSizeValue, lastTuple }); const encoded = Buffer.from(payload).toString('base64url'); const signature = createHmac('sha256', cursorSecret()).update(encoded).digest('base64url'); return `v2.${encoded}.${signature}`; }
function verifyCursor(raw: string | undefined, principal: AuthorizationPrincipal, operation: string, resource: string, sort: string, filters: JsonObject, pageSizeValue: number): CursorTuple | undefined { if (raw === undefined) return undefined; const parts = raw.split('.'); if (parts.length !== 3 || parts[0] !== 'v2') throw new Error('INVALID_CURSOR'); const signature = createHmac('sha256', cursorSecret()).update(parts[1]!).digest('base64url'); if (signature !== parts[2]) throw new Error('INVALID_CURSOR'); let value: JsonObject; try { value = JSON.parse(Buffer.from(parts[1]!, 'base64url').toString('utf8')) as JsonObject; } catch { throw new Error('INVALID_CURSOR'); } const tuple = value.lastTuple; if (!isRecord(tuple) || typeof tuple.value !== 'string' || typeof tuple.id !== 'string' || !/^[0-9a-f-]{36}$/i.test(tuple.id)) throw new Error('INVALID_CURSOR'); if (value.version !== 'v2' || value.operation !== operation || value.resource !== resource || value.organization !== principal.organizationId || value.scopeFingerprint !== scopeFingerprint(principal) || value.authzVersion !== principal.authzVersion || value.sort !== sort || JSON.stringify(value.filters) !== JSON.stringify(filters) || value.pageSize !== pageSizeValue) throw new Error('INVALID_CURSOR'); return { value: tuple.value, id: tuple.id }; }
function checkedCursor(request: V2Request, raw: string | undefined, principal: AuthorizationPrincipal, operation: string, resource: SortResource, sort: string, filters: JsonObject, pageSizeValue: number): CursorTuple | undefined { try { return verifyCursor(raw, principal, operation, resource, sort, filters, pageSizeValue); } catch { throw new ProblemError(buildProblem({ status: 400, code: 'VALIDATION_FAILED', title: 'Validation failed', requestId: requestId(request), retryable: false, violations: [{ field: 'page[after]', code: 'INVALID_CURSOR', message: 'The cursor is invalid for this operation, resource, scope, sort, filter, or page size.' }] })); } }
function isRecord(value: unknown): value is Record<string, unknown> { return typeof value === 'object' && value !== null && !Array.isArray(value); }
function cursorSecret(): string { return process.env.V2_CURSOR_SECRET ?? 'local-v2-cursor-secret'; }
function scopeFingerprint(principal: AuthorizationPrincipal): string { return createHash('sha256').update(JSON.stringify([...principal.scopes.entries()])).digest('hex'); }
function sha(value: string): string { return createHash('sha256').update(value).digest('hex'); }
function amount(value: string): string { return formatScaled(parseScaled(value, 4), 4); }
function addAmount(left: string, right: string): string { return formatScaled(parseScaled(left, 4) + parseScaled(right, 4), 4); }
function multiplyAmount(quantity: string, unitPrice: string): string { return formatScaled((parseScaled(quantity, 6) * parseScaled(unitPrice, 4) + 500000n) / 1000000n, 4); }
function multiplyRate(unitPrice: string, rate: string): string { return formatScaled((parseScaled(unitPrice, 4) * parseScaled(rate, 12) + 5000000000n) / 10000000000n, 4); }
function rateHalfUp(raw: string, risk: number): string { return formatScaled((parseScaled(raw, 12) * BigInt(10000 + risk) + 5000n) / 10000n, 12); }
function parseScaled(value: string, scale: number): bigint { const parts = value.split('.'); const whole = parts[0] ?? '0'; const fraction = parts[1] ?? ''; return BigInt(whole) * 10n ** BigInt(scale) + BigInt((fraction + '0'.repeat(scale)).slice(0, scale)); }
function formatScaled(value: bigint, scale: number): string { const sign = value < 0n ? '-' : ''; const abs = value < 0n ? -value : value; const divisor = 10n ** BigInt(scale); return `${sign}${abs / divisor}.${(abs % divisor).toString().padStart(scale, '0')}`; }
function isPgCode(value: unknown, code: string): boolean { return typeof value === 'object' && value !== null && 'code' in value && (value as { code?: unknown }).code === code; }
function isRetryableTransactionError(value: unknown): boolean { return isPgCode(value, '40P01') || isPgCode(value, '40001'); }
