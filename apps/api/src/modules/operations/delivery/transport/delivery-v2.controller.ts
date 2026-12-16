import { Body, Controller, Get, Inject, Optional, Param, Patch, Post, Query, Req, Res } from '@nestjs/common';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { PoolClient } from 'pg';
import { formatEtag, parseEtag } from '../../../../common/http/etag.js';
import { DomainProblemError } from '../../../../common/http/domain-error.js';
import { principalOf, problemForBackend, requestIdOf, type BackendRequest } from '../../../../common/http/backend-controller.js';
import { DeliveryReadService } from '../application/delivery-read.service.js';
import { DeliveryPlanService, type DeliveryPlanUpdateInput } from '../application/delivery-plan.service.js';
import { DeliveryExceptionService, type DeliveryExceptionCreateInput, type DeliveryExceptionResolveInput } from '../application/delivery-exception.service.js';
import { DeliveryProgressService, type DeliveryStartBody, type DeliveryCompleteBody, type DeliverySkipBody } from '../application/delivery-progress.service.js';
import type { DeliveryActivityQuery, DeliveryDetailApi } from '../application/delivery-read.ports.js';
import { IDEMPOTENCY_REPOSITORY, IdempotencyOutcomeUnavailableError, IdempotencyOwnershipLostError, isPostgresTimeoutError, type PostgresIdempotencyRepository } from '../../../integration/idempotency/postgres-idempotency-repository.js';
import { CommandFailureError, IdempotencyConflictError, type CommandStatus } from '../../../integration/idempotency/in-memory-idempotency-store.js';
import { canonicalRequestHash } from '../../../../common/security/canonical-request.js';
import { isRetryableTransactionError } from '../../../../common/transaction-retry.js';
import { normalizeRequestId, buildProblem, ProblemError, RecoverableProblemError } from '../../../../common/http/problem.js';
import { projectV2Problem } from '../../../v2/v2.controller.js';
import type { AuthorizationPrincipal } from '../../../identity/domain/authz.js';
import type { ResourceReference } from '../../../integration/idempotency/in-memory-idempotency-store.js';
import type { RuntimeValidator as V2RuntimeValidator } from '../../../../../../../packages/contracts/openapi/v2/runtime-validator.js';
import { validateV2Response, v2OperationForRequest, type V2Operation } from '../../../v2/v2-contract.js';
import { projectDeliveryReplayReceipt } from './delivery-replay-projection.js';

type DeliveryRequest = BackendRequest;
type ExceptionMutationContext = {
  readonly client: PoolClient;
  readonly principal: AuthorizationPrincipal;
  readonly sessionToken: string;
  readonly expectedVersion: number;
  readonly commandId: string;
};

@Controller('api/v2')
export class DeliveryV2Controller {
  constructor(
    @Inject(DeliveryReadService) private readonly deliveries: DeliveryReadService,
    @Inject(IDEMPOTENCY_REPOSITORY) private readonly idempotency: PostgresIdempotencyRepository,
    private readonly deliveryPlans: DeliveryPlanService,
    private readonly deliveryExceptions: DeliveryExceptionService,
    private readonly deliveryProgress: DeliveryProgressService,
    @Optional() @Inject('V2_CONTRACT_VALIDATOR') private readonly v2Validator?: V2RuntimeValidator,
  ) {}

  @Patch('deliveries/:deliveryId')
  async updatePlan(
    @Req() request: DeliveryRequest,
    @Param('deliveryId') deliveryId: string,
    @Body() body: DeliveryPlanUpdateInput,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<unknown> {
    const principal = principalOf(request);
    const normalizedId = deliveryId.toLowerCase();
    try {
      assertUpdatePermission(principal);
    } catch (error) {
      throw projectV2Problem(error, request);
    }
    const token = request.cookies?.session_id;
    if (typeof token !== 'string' || token.length === 0) throw problem(request, 401, 'AUTHENTICATION_REQUIRED', 'Authentication required');
    const key = header(request, 'idempotency-key');
    if (key === undefined) throw problem(request, 428, 'PRECONDITION_REQUIRED', 'Idempotency-Key is required');
    const expectedVersion = parseEtag(header(request, 'if-match'));
    if (expectedVersion === undefined || !Number.isSafeInteger(expectedVersion)) throw problem(request, 428, 'PRECONDITION_REQUIRED', 'A valid If-Match is required');
    const operationId = 'updateDeliveryV2';
    const href = `/api/v2/deliveries/${normalizedId}`;
    const authorizationResource: ResourceReference = { type: 'DELIVERY', id: normalizedId, href };
    const successOperation = v2OperationForRequest(request, 'JOYHO40_LOCAL');
    const successContentType = successOperation?.responses['200']?.contentType;
    if (this.v2Validator === undefined || successOperation === undefined
      || String(successOperation.operationId) !== operationId || successContentType === undefined) {
      throw problem(request, 500, 'INTERNAL_ERROR', 'Delivery success contract is unavailable');
    }
    reply.header('content-type', successContentType);
    setMutationHeaders(reply, request);

    let outcome: Awaited<ReturnType<PostgresIdempotencyRepository['execute']>>;
    try {
      outcome = await this.idempotency.execute<DeliveryDetailApi>(
        {
          actorId: principal.userId,
          organizationId: principal.organizationId,
          operationId,
          idempotencyKey: key,
          authorizationResource,
          requestHash: canonicalRequestHash({
            method: request.method,
            path: href,
            query: canonicalQuery(request),
            body: request.body,
            ...(header(request, 'if-match') === undefined ? {} : { ifMatch: header(request, 'if-match') as string }),
          }),
        },
        async (client, claim) => {
          try {
            const detail = await this.deliveryPlans.updatePlan({
              client,
              principal,
              sessionToken: token,
              deliveryId: normalizedId,
              expectedVersion,
              body,
              requestId: requestIdOf(request),
              commandId: claim.commandId,
            });
            const etag = formatEtag(detail.version);
            this.validateSuccessReceipt(successOperation, detail, etag, reply, request);
            return {
              status: 200,
              body: detail,
              resource: authorizationResource,
              resultHref: href,
              responseHeaders: { etag },
            };
          } catch (error) {
            if (isRetryableTransactionError(error) || isPostgresTimeoutError(error)) throw error;
            throw projectV2Problem(error, request);
          }
        },
        async (stored) => {
          const storedReceipt = stored.body;
          if (!isDeliveryReceipt(storedReceipt) || stored.status !== 200 || !isDeliveryResource(stored.resource, normalizedId, href)) {
            throw problem(request, 500, 'INTERNAL_ERROR', 'Stored Delivery receipt is inconsistent');
          }
          const current = await this.idempotency.withTransaction((client) => this.deliveryPlans.readCurrentAuthorized({
            client,
            principal,
            sessionToken: token,
            deliveryId: normalizedId,
            identityIds: deliveryReceiptIdentityIds(storedReceipt),
          }));
          return { ...stored, body: projectDeliveryReplayReceipt(storedReceipt, current.detail, current.visibleIdentityIds) };
        },
      );
    } catch (error) {
      if (error instanceof IdempotencyOutcomeUnavailableError || isPostgresTimeoutError(error)) {
        throw recoveryUnavailableProblem(request, reply);
      }
      if (error instanceof IdempotencyConflictError) {
        await this.authorizeDisclosure(principal, token, key, normalizedId, request, reply);
        throw projectV2Problem(new ProblemError(buildProblem({ status: 409, code: 'IDEMPOTENCY_KEY_REUSED', title: 'Idempotency-Key was reused with a different request', requestId: requestIdOf(request), retryable: false, meta: { kind: 'IDEMPOTENCY', operationId, commandStatusHref: '/api/v2/commands/status' } })), request);
      }
      if (error instanceof CommandFailureError) {
        await this.authorizeDisclosure(principal, token, key, normalizedId, request, reply);
        if (error.replayed) reply.header('idempotent-replay', 'true');
        throw new ProblemError({ ...projectV2Problem(new ProblemError(error.problem), request).problem, requestId: requestIdOf(request) });
      }
      if ((error instanceof ProblemError && error.disposition === 'RECOVERABLE') || error instanceof IdempotencyOwnershipLostError) {
        await this.authorizeDisclosure(principal, token, key, normalizedId, request, reply);
        setMutationHeaders(reply, request);
        reply.header('content-location', '/api/v2/commands/status').header('retry-after', '1');
        throw new RecoverableProblemError(buildProblem({ status: 503, code: 'DEPENDENCY_UNAVAILABLE', title: 'Mutation recovery required', requestId: requestIdOf(request), retryable: true, meta: { kind: 'IDEMPOTENCY', operationId, commandStatusHref: '/api/v2/commands/status' } }));
      }
      if (error instanceof DomainProblemError || error instanceof ProblemError) throw projectV2Problem(error, request);
      throw error;
    }

    if ('state' in outcome) {
      await this.authorizeDisclosure(principal, token, key, normalizedId, request, reply);
      if (outcome.state === 'RECOVERY_REQUIRED') {
        setMutationHeaders(reply, request);
        reply.header('content-location', '/api/v2/commands/status').header('retry-after', '1');
        throw new RecoverableProblemError(buildProblem({ status: 503, code: 'DEPENDENCY_UNAVAILABLE', title: 'Mutation recovery required', requestId: requestIdOf(request), retryable: true, meta: { kind: 'IDEMPOTENCY', operationId, commandStatusHref: '/api/v2/commands/status' } }));
      }
      reply.code(202).header('content-location', '/api/v2/commands/status').header('retry-after', String(Math.max(1, Math.ceil(outcome.retryAfterMs / 1000))));
      setMutationHeaders(reply, request);
      return publicCommandStatus(outcome);
    }
    for (const [name, value] of Object.entries(outcome.responseHeaders ?? {})) reply.header(name, value);
    if (outcome.replayed === true) reply.header('idempotent-replay', 'true');
    reply.code(outcome.status);
    setMutationHeaders(reply, request);
    return outcome.body;
  }

  @Post('deliveries/:deliveryId/start')
  async startDelivery(
    @Req() request: DeliveryRequest,
    @Param('deliveryId') deliveryId: string,
    @Body() body: DeliveryStartBody,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<unknown> {
    return this.executeDeliveryCommand(request, reply, deliveryId, undefined, 'startDeliveryV2', body,
      (context) => this.deliveryProgress.start({ ...context, body, requestId: requestIdOf(request) }), '/start', true);
  }

  @Post('deliveries/:deliveryId/milestones/:milestoneCode/complete')
  async completeDeliveryMilestone(
    @Req() request: DeliveryRequest,
    @Param('deliveryId') deliveryId: string,
    @Param('milestoneCode') milestoneCode: string,
    @Body() body: DeliveryCompleteBody,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<unknown> {
    return this.executeDeliveryCommand(request, reply, deliveryId, undefined, 'completeDeliveryMilestoneV2', body,
      (context) => this.deliveryProgress.complete({ ...context, milestoneCode, body, requestId: requestIdOf(request) }), `/milestones/${milestoneCode}/complete`, true);
  }

  @Post('deliveries/:deliveryId/milestones/:milestoneCode/skip')
  async skipDeliveryMilestone(
    @Req() request: DeliveryRequest,
    @Param('deliveryId') deliveryId: string,
    @Param('milestoneCode') milestoneCode: string,
    @Body() body: DeliverySkipBody,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<unknown> {
    return this.executeDeliveryCommand(request, reply, deliveryId, undefined, 'skipDeliveryMilestoneV2', body,
      (context) => this.deliveryProgress.skip({ ...context, milestoneCode, body, requestId: requestIdOf(request) }), `/milestones/${milestoneCode}/skip`, true);
  }

  @Post('deliveries/:deliveryId/exceptions')
  async reportException(
    @Req() request: DeliveryRequest,
    @Param('deliveryId') deliveryId: string,
    @Body() body: DeliveryExceptionCreateInput,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<unknown> {
    return this.executeDeliveryCommand(
      request,
      reply,
      deliveryId,
      undefined,
      'reportDeliveryExceptionV2',
      body,
      (context) => this.deliveryExceptions.reportException({
        ...context,
        deliveryId: context.deliveryId,
        body,
        requestId: requestIdOf(request),
      }),
    );
  }

  @Post('deliveries/:deliveryId/exceptions/:exceptionId/resolve')
  async resolveException(
    @Req() request: DeliveryRequest,
    @Param('deliveryId') deliveryId: string,
    @Param('exceptionId') exceptionId: string,
    @Body() body: DeliveryExceptionResolveInput,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<unknown> {
    return this.executeDeliveryCommand(
      request,
      reply,
      deliveryId,
      exceptionId,
      'resolveDeliveryExceptionV2',
      body,
      (context) => this.deliveryExceptions.resolveException({
        ...context,
        deliveryId: context.deliveryId,
        exceptionId: context.exceptionId as string,
        body,
        requestId: requestIdOf(request),
      }),
    );
  }

  private async executeDeliveryCommand(
    request: DeliveryRequest,
    reply: FastifyReply,
    deliveryId: string,
    exceptionId: string | undefined,
    operationId: 'reportDeliveryExceptionV2' | 'resolveDeliveryExceptionV2' | 'startDeliveryV2' | 'completeDeliveryMilestoneV2' | 'skipDeliveryMilestoneV2',
    body: DeliveryExceptionCreateInput | DeliveryExceptionResolveInput | DeliveryStartBody | DeliveryCompleteBody | DeliverySkipBody,
    mutate: (context: ExceptionMutationContext & { readonly deliveryId: string; readonly exceptionId?: string }) => Promise<DeliveryDetailApi>,
    mutationPathSuffix?: string,
    progress = false,
  ): Promise<unknown> {
    const principal = principalOf(request);
    const normalizedDeliveryId = deliveryId.toLowerCase();
    try {
      if (progress) assertDeliveryProgressPermission(principal);
      else assertDeliveryExceptionPermission(principal);
    } catch (error) {
      throw projectV2Problem(error, request);
    }
    const token = request.cookies?.session_id;
    if (typeof token !== 'string' || token.length === 0) throw problem(request, 401, 'AUTHENTICATION_REQUIRED', 'Authentication required');
    const key = header(request, 'idempotency-key');
    if (key === undefined) throw problem(request, 428, 'PRECONDITION_REQUIRED', 'Idempotency-Key is required');
    const expectedVersion = parseEtag(header(request, 'if-match'));
    if (expectedVersion === undefined || !Number.isSafeInteger(expectedVersion)) throw problem(request, 428, 'PRECONDITION_REQUIRED', 'A valid If-Match is required');

    const operation = v2OperationForRequest(request, 'JOYHO40_LOCAL');
    const successContentType = operation?.responses['200']?.contentType;
    if (this.v2Validator === undefined || operation === undefined
      || String(operation.operationId) !== operationId || successContentType === undefined) {
      throw problem(request, 500, 'INTERNAL_ERROR', 'Delivery exception success contract is unavailable');
    }
    const normalizedExceptionId = exceptionId?.toLowerCase();
    const href = `/api/v2/deliveries/${normalizedDeliveryId}`;
    const mutationPath = mutationPathSuffix === undefined
      ? normalizedExceptionId === undefined ? `${href}/exceptions` : `${href}/exceptions/${normalizedExceptionId}/resolve`
      : `${href}${mutationPathSuffix}`;
    const authorizationResource: ResourceReference = { type: 'DELIVERY', id: normalizedDeliveryId, href };
    reply.header('content-type', successContentType);
    setMutationHeaders(reply, request);

    let outcome: Awaited<ReturnType<PostgresIdempotencyRepository['execute']>>;
    try {
      outcome = await this.idempotency.execute<DeliveryDetailApi>(
        {
          actorId: principal.userId,
          organizationId: principal.organizationId,
          operationId,
          idempotencyKey: key,
          authorizationResource,
          requestHash: canonicalRequestHash({
            method: request.method,
            path: mutationPath,
            query: canonicalQuery(request),
            body,
            ...(header(request, 'if-match') === undefined ? {} : { ifMatch: header(request, 'if-match') as string }),
          }),
        },
        async (client, claim) => {
          try {
            const detail = await mutate({
              client,
              principal,
              sessionToken: token,
              expectedVersion,
              commandId: claim.commandId,
              deliveryId: normalizedDeliveryId,
              ...(normalizedExceptionId === undefined ? {} : { exceptionId: normalizedExceptionId }),
            });
            const etag = formatEtag(detail.version);
            this.validateSuccessReceipt(operation, detail, etag, reply, request);
            return {
              status: 200,
              body: detail,
              resource: authorizationResource,
              resultHref: href,
              responseHeaders: { etag },
            };
          } catch (error) {
            if (isRetryableTransactionError(error) || isPostgresTimeoutError(error)) throw error;
            throw projectV2Problem(error, request);
          }
        },
        async (stored) => {
          if (!isDeliveryReceipt(stored.body) || stored.status !== 200
            || !isDeliveryResource(stored.resource, normalizedDeliveryId, href)) {
            throw problem(request, 500, 'INTERNAL_ERROR', 'Stored Delivery exception receipt is inconsistent');
          }
          const readCurrent = progress ? this.deliveryProgress.readCurrentAuthorized.bind(this.deliveryProgress) : this.deliveryExceptions.readCurrentAuthorized.bind(this.deliveryExceptions);
          const current = await this.idempotency.withTransaction((client) => readCurrent({
            client,
            principal,
            sessionToken: token,
            deliveryId: normalizedDeliveryId,
            identityIds: deliveryReceiptIdentityIds(stored.body as DeliveryDetailApi),
          }));
          return { ...stored, body: projectDeliveryReplayReceipt(stored.body as DeliveryDetailApi, current.detail, current.visibleIdentityIds) };
        },
      );
    } catch (error) {
      if (error instanceof IdempotencyOutcomeUnavailableError || isPostgresTimeoutError(error)) {
        throw recoveryUnavailableProblem(request, reply, operationId);
      }
      if (error instanceof IdempotencyConflictError) {
        await this.authorizeDisclosure(principal, token, key, normalizedDeliveryId, request, reply, operationId);
        throw projectV2Problem(new ProblemError(buildProblem({ status: 409, code: 'IDEMPOTENCY_KEY_REUSED', title: 'Idempotency-Key was reused with a different request', requestId: requestIdOf(request), retryable: false, meta: { kind: 'IDEMPOTENCY', operationId, commandStatusHref: '/api/v2/commands/status' } })), request);
      }
      if (error instanceof CommandFailureError) {
        await this.authorizeDisclosure(principal, token, key, normalizedDeliveryId, request, reply, operationId);
        if (error.replayed) reply.header('idempotent-replay', 'true');
        throw new ProblemError({ ...projectV2Problem(new ProblemError(error.problem), request).problem, requestId: requestIdOf(request) });
      }
      if ((error instanceof ProblemError && error.disposition === 'RECOVERABLE') || error instanceof IdempotencyOwnershipLostError) {
        await this.authorizeDisclosure(principal, token, key, normalizedDeliveryId, request, reply, operationId);
        setMutationHeaders(reply, request);
        reply.header('content-location', '/api/v2/commands/status').header('retry-after', '1');
        throw new RecoverableProblemError(buildProblem({ status: 503, code: 'DEPENDENCY_UNAVAILABLE', title: 'Mutation recovery required', requestId: requestIdOf(request), retryable: true, meta: { kind: 'IDEMPOTENCY', operationId, commandStatusHref: '/api/v2/commands/status' } }));
      }
      if (error instanceof DomainProblemError || error instanceof ProblemError) throw projectV2Problem(error, request);
      throw error;
    }

    if ('state' in outcome) {
      await this.authorizeDisclosure(principal, token, key, normalizedDeliveryId, request, reply, operationId);
      if (outcome.state === 'RECOVERY_REQUIRED') {
        setMutationHeaders(reply, request);
        reply.header('content-location', '/api/v2/commands/status').header('retry-after', '1');
        throw new RecoverableProblemError(buildProblem({ status: 503, code: 'DEPENDENCY_UNAVAILABLE', title: 'Mutation recovery required', requestId: requestIdOf(request), retryable: true, meta: { kind: 'IDEMPOTENCY', operationId, commandStatusHref: '/api/v2/commands/status' } }));
      }
      reply.code(202).header('content-location', '/api/v2/commands/status').header('retry-after', String(Math.max(1, Math.ceil(outcome.retryAfterMs / 1000))));
      setMutationHeaders(reply, request);
      return publicCommandStatus(outcome);
    }
    for (const [name, value] of Object.entries(outcome.responseHeaders ?? {})) reply.header(name, value);
    if (outcome.replayed === true) reply.header('idempotent-replay', 'true');
    reply.code(outcome.status);
    setMutationHeaders(reply, request);
    return outcome.body;
  }

  private async authorizeDisclosure(
    principal: AuthorizationPrincipal,
    token: string,
    key: string,
    deliveryId: string,
    request: FastifyRequest,
    reply: FastifyReply,
    operationId = 'updateDeliveryV2',
  ): Promise<void> {
    try {
      const authorization = await this.idempotency.withTransaction((client) => this.idempotency.statusByKeyV2ForAuthorization(client, {
        actorId: principal.userId,
        organizationId: principal.organizationId,
        operationId,
        idempotencyKey: key,
      }));
      const expectedHref = `/api/v2/deliveries/${deliveryId}`;
      if (authorization === undefined || !isDeliveryResource(authorization.authorizationResource, deliveryId, expectedHref)) {
        throw problem(request, 404, 'COMMAND_NOT_FOUND', 'Command not found');
      }
      await this.idempotency.withTransaction((client) => operationId === 'updateDeliveryV2'
        ? this.deliveryPlans.authorizeCommandStatus({
          client,
          principal,
          sessionToken: token,
          authorizationResource: authorization.authorizationResource,
        })
        : isDeliveryProgressOperation(operationId)
          ? this.deliveryProgress.authorizeCommandStatus({
            client,
            principal,
            sessionToken: token,
            authorizationResource: authorization.authorizationResource,
          })
          : this.deliveryExceptions.authorizeCommandStatus({
          client,
          principal,
          sessionToken: token,
          authorizationResource: authorization.authorizationResource,
        }));
    } catch (error) {
      if (error instanceof IdempotencyOutcomeUnavailableError || isPostgresTimeoutError(error)) {
        throw recoveryUnavailableProblem(request, reply, operationId);
      }
      if (error instanceof DomainProblemError && (error.status === 403 || error.status === 404)) throw problem(request, 404, 'COMMAND_NOT_FOUND', 'Command not found');
      throw error;
    }
  }

  private validateSuccessReceipt(operation: V2Operation, body: DeliveryDetailApi, etag: string, reply: FastifyReply, request: FastifyRequest): void {
    try {
      const contentType = headerValue(reply.getHeader('content-type'));
      const declaredContentType = operation.responses['200']?.contentType;
      if (contentType === undefined || declaredContentType === undefined || contentType.split(';', 1)[0] !== declaredContentType) {
        throw new Error('Delivery success response content type violates the selected contract.');
      }
      const headers = new Map([
        ['x-request-id', headerValue(reply.getHeader('x-request-id'))],
        ['cache-control', headerValue(reply.getHeader('cache-control'))],
        ['etag', etag],
        ['content-type', contentType],
      ]);
      validateV2Response(operation, 200, body, { get: (name) => headers.get(name.toLowerCase()) ?? null }, this.v2Validator as V2RuntimeValidator);
    } catch {
      throw new ProblemError(buildProblem({
        status: 500,
        code: 'INTERNAL_ERROR',
        title: 'Delivery success response violates the selected contract',
        requestId: requestIdOf(request),
        retryable: false,
      }), 'TERMINAL');
    }
  }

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

function assertUpdatePermission(principal: AuthorizationPrincipal): void {
  if (principal.status !== 'ACTIVE' || !principal.permissions.has('delivery.update')
    || principal.scopes.get('DELIVERY')?.resourceType !== 'DELIVERY') {
    throw new DomainProblemError('PERMISSION_DENIED', 403);
  }
  const scope = principal.scopes.get('DELIVERY');
  if (scope?.scopeType === 'GROUP_SET' && scope.groupIds.length === 0) throw new DomainProblemError('RESOURCE_NOT_FOUND', 404);
}

function assertDeliveryExceptionPermission(principal: AuthorizationPrincipal): void {
  if (principal.status !== 'ACTIVE' || !principal.permissions.has('delivery.exception')
    || principal.scopes.get('DELIVERY')?.resourceType !== 'DELIVERY') {
    throw new DomainProblemError('PERMISSION_DENIED', 403);
  }
  const scope = principal.scopes.get('DELIVERY');
  if (scope?.scopeType === 'GROUP_SET' && scope.groupIds.length === 0) throw new DomainProblemError('RESOURCE_NOT_FOUND', 404);
}

function assertDeliveryProgressPermission(principal: AuthorizationPrincipal): void {
  if (principal.status !== 'ACTIVE' || !principal.permissions.has('delivery.progress')
    || principal.scopes.get('DELIVERY')?.resourceType !== 'DELIVERY') {
    throw new DomainProblemError('PERMISSION_DENIED', 403);
  }
  const scope = principal.scopes.get('DELIVERY');
  if (scope?.scopeType === 'GROUP_SET' && scope.groupIds.length === 0) throw new DomainProblemError('RESOURCE_NOT_FOUND', 404);
}

function isDeliveryProgressOperation(operationId: string): boolean {
  return operationId === 'startDeliveryV2' || operationId === 'completeDeliveryMilestoneV2' || operationId === 'skipDeliveryMilestoneV2';
}

function header(request: FastifyRequest, name: string): string | undefined {
  const value = request.headers[name.toLowerCase()];
  return Array.isArray(value) ? value[0] : value;
}

function headerValue(value: string | string[] | number | undefined): string | undefined {
  if (Array.isArray(value)) return value[0];
  return typeof value === 'number' ? String(value) : value;
}

function canonicalQuery(request: FastifyRequest): Record<string, string | string[] | undefined> {
  const query = request.query;
  return Object.fromEntries(Object.entries(typeof query === 'object' && query !== null ? query : {}).map(([key, value]) => [
    key,
    Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : typeof value === 'string' ? value : undefined,
  ]));
}

function requestId(request: FastifyRequest): string { return normalizeRequestId(request.headers['x-request-id']); }

function problem(request: FastifyRequest, status: number, code: string, title: string): ProblemError {
  return new ProblemError(buildProblem({ status, code, title, requestId: requestId(request), retryable: status >= 500 }));
}

function recoveryUnavailableProblem(request: FastifyRequest, reply: FastifyReply, operationId = 'updateDeliveryV2'): RecoverableProblemError {
  setMutationHeaders(reply, request);
  reply.header('content-location', '/api/v2/commands/status').header('retry-after', '1');
  return new RecoverableProblemError(buildProblem({
    status: 503,
    code: 'DEPENDENCY_UNAVAILABLE',
    title: 'Mutation recovery temporarily unavailable',
    requestId: requestId(request),
    retryable: true,
    meta: { kind: 'IDEMPOTENCY', operationId, commandStatusHref: '/api/v2/commands/status' },
  }));
}

function setMutationHeaders(reply: FastifyReply, request: FastifyRequest): void {
  reply.header('x-request-id', requestId(request)).header('cache-control', 'no-store');
}

function publicCommandStatus(value: CommandStatus): Record<string, unknown> {
  return {
    commandId: value.commandId,
    operationId: value.operationId,
    state: value.state,
    startedAt: value.startedAt,
    completedAt: value.completedAt,
    expiresAt: value.expiresAt,
    retryAfterMs: value.retryAfterMs,
    httpStatus: value.httpStatus,
    resource: null,
    resultHref: value.resultHref,
    problem: value.problem,
  };
}

function isDeliveryResource(value: ResourceReference | null | undefined, id: string, href: string): value is ResourceReference {
  return value?.type === 'DELIVERY' && value.id === id && value.href === href;
}

function isDeliveryReceipt(value: unknown): value is DeliveryDetailApi {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const receipt = value as Record<string, unknown>;
  return typeof receipt.id === 'string' && typeof receipt.organizationId === 'string'
    && typeof receipt.version === 'number' && Array.isArray(receipt.milestones)
    && Array.isArray(receipt.evidence) && typeof receipt.audit === 'object' && receipt.audit !== null;
}

function deliveryReceiptIdentityIds(receipt: DeliveryDetailApi): string[] {
  const ids = [receipt.owner?.id, receipt.audit.createdBy.id, receipt.audit.updatedBy.id];
  return ids.filter((id): id is string => typeof id === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id));
}
