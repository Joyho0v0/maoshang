import { CanActivate, ExecutionContext, Inject, Injectable, Optional } from '@nestjs/common';
import type { FastifyRequest } from 'fastify';
import { RequestSafetyPipeline } from './request-safety-pipeline.js';
import { CsrfService } from '../../modules/auth/csrf/csrf.service.js';
import { EXPECTED_OPERATION_MANIFEST } from '../../../../../packages/contracts/openapi/contract-manifest.js';
import { buildProblem, normalizeRequestId, ProblemError } from '../http/problem.js';
import { operations, type OperationId } from '../../../../../packages/contracts/openapi/generated-client.js';
import type { ContractValidator } from '../../../../../packages/contracts/openapi/runtime-validator.js';
import { validateOperationRequest, type ClientCallInput } from '../../../../../packages/contracts/openapi/client.js';
import type { AuthorizationPrincipal } from '../../modules/identity/domain/authz.js';
import { SECURITY_AUDIT_FAILURE_REPORTER, type AuthenticationAuditInput, type SecurityAuditFailureReporter } from '../../modules/identity/application/session.service.js';
import type { RuntimeValidator as V2RuntimeValidator } from '../../../../../packages/contracts/openapi/v2/runtime-validator.js';
import { isV2Request, requiredSafetyHeader, validateV2Request, v2OperationForRequest } from '../../modules/v2/v2-contract.js';
import { localTaskOperationByRequest, type BusinessContractProfile } from '../../modules/v2/local-business-contract.js';

interface PrincipalRequest extends FastifyRequest {
  user?: AuthorizationPrincipal;
}

@Injectable()
export class RequestSafetyGuard implements CanActivate {
  constructor(
    @Inject(CsrfService) private readonly csrf: CsrfService,
    @Inject('CONTRACT_VALIDATOR') private readonly validator: ContractValidator,
    @Optional() @Inject('IDENTITY_STORE') private readonly securityAudit?: { recordAuthenticationAudit?(input: AuthenticationAuditInput): Promise<void> },
    @Optional() @Inject(SECURITY_AUDIT_FAILURE_REPORTER) private readonly reportAuditFailure: SecurityAuditFailureReporter = () => undefined,
    @Optional() @Inject('V2_CONTRACT_VALIDATOR') private readonly v2Validator?: V2RuntimeValidator,
    @Optional() @Inject('LOCAL_BUSINESS_CONTRACT') private readonly localBusinessContract?: BusinessContractProfile,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<PrincipalRequest>();
    const method = request.method.toUpperCase();
    if (isV2Request(request)) return this.canActivateV2(request);
    const path = request.url.split('?')[0]?.replace(/^\/api\/v1/, '') ?? request.url;
    const contractPath = (request.routeOptions.url ?? path).replace(/^\/api\/v1/, '').replace(/:([A-Za-z][A-Za-z0-9_]*)/g, '{$1}');
    const operation = EXPECTED_OPERATION_MANIFEST.find((candidate) => candidate.method === method.toLowerCase() && candidate.path === contractPath);
    const unsafe = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(method);
    if (operation === undefined && unsafe) {
      await this.recordSafetyRejection(request, 'UNSAFE_ROUTE');
      throw new ProblemError(buildProblem({ status: 500, code: 'INTERNAL_ERROR', title: 'Unsafe route is absent from the contract.', requestId: normalizeRequestId(request.headers['x-request-id']), retryable: false }));
    }
    if (operation === undefined) return true;
    const anonymousSessionBootstrap = operation.operationId === 'createSession';
    const principal = request.user;
    const sessionId = request.cookies?.session_id;
    const operationId = operation.operationId;
    const idempotencyKey = headerString(request.headers['idempotency-key']);
    const ifMatch = headerString(request.headers['if-match']);
    const csrfToken = headerString(request.headers['x-csrf-token']);
    const requestBody = request.body === undefined ? undefined : request.body;

    const operationContract = operations[operationId as OperationId];
    if (operationContract === undefined) {
      throw new ProblemError(buildProblem({ status: 500, code: 'INTERNAL_ERROR', title: 'Unsafe route is absent from generated contract metadata.', requestId: normalizeRequestId(request.headers['x-request-id']), retryable: false }));
    }
    const validateStructure = () => {
      try {
        validateOperationRequest(operationContract, {
          pathParams: asStringRecord(request.params),
          query: asQueryRecord(request.query),
          headers: asStringRecord(request.headers),
          ...(requestBody === undefined ? {} : { body: requestBody }),
        } satisfies ClientCallInput, this.validator);
      } catch (error) {
        throw new ProblemError(buildProblem({
          status: 400,
          code: 'VALIDATION_FAILED',
          title: 'Validation failed',
          requestId: normalizeRequestId(request.headers['x-request-id']),
          retryable: false,
          violations: [{ field: 'request', code: 'INVALID', message: error instanceof Error ? error.message : 'Request validation failed.' }],
        }));
      }
    };
    if (!unsafe) {
      if (principal === undefined && !['getCsrfToken'].includes(operationId)) {
        await this.recordSafetyRejection(request, 'AUTHENTICATION_REQUIRED');
        throw new ProblemError(buildProblem({ status: 401, code: 'AUTHENTICATION_REQUIRED', title: 'Authentication required', requestId: normalizeRequestId(request.headers['x-request-id']), retryable: false }));
      }
      validateStructure();
      return true;
    }
    const pipeline = new RequestSafetyPipeline({ validateStructure });
    try {
      pipeline.validate({
        method: method as 'POST' | 'PUT' | 'PATCH' | 'DELETE',
        operationId,
        authenticated: principal !== undefined,
        allowAnonymous: anonymousSessionBootstrap,
        ...(csrfToken === undefined ? {} : { csrfToken }),
        ...(sessionId === undefined || this.csrf.currentToken(`session:${sessionId}`) === undefined ? {} : { expectedCsrfToken: this.csrf.currentToken(`session:${sessionId}`) as string }),
        ...(idempotencyKey === undefined ? {} : { idempotencyKey }),
        ...(ifMatch === undefined ? {} : { ifMatch }),
        requiresIfMatch: operation.ifMatch,
        requiresIdempotencyKey: operation.idempotency,
        body: requestBody,
      });
    } catch (error) {
      await this.recordSafetyRejection(request, error instanceof ProblemError ? error.code : 'SAFETY_REJECTED');
      throw error;
    }
    return true;
  }

  private async canActivateV2(request: PrincipalRequest): Promise<boolean> {
    const operation = v2OperationForRequest(request, this.localBusinessContract ?? 'FORMAL_V2');
    const unsafe = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(request.method.toUpperCase());
    if (operation === undefined) {
      const route = (request.routeOptions.url ?? request.url.split('?')[0] ?? '').replace(/^\/api\/v2/, '').replace(/:([A-Za-z][A-Za-z0-9_]*)/g, '{$1}');
      const localOnlyRoute = localTaskOperationByRequest(request.method, route) !== undefined;
      if (unsafe || localOnlyRoute) {
        await this.recordSafetyRejection(request, 'UNSAFE_ROUTE');
        throw new ProblemError(buildProblem({ status: 500, code: 'INTERNAL_ERROR', title: 'Unsafe v2 route is absent from the contract.', requestId: normalizeRequestId(request.headers['x-request-id']), retryable: false }));
      }
      return true;
    }
    if (this.v2Validator === undefined) throw new ProblemError(buildProblem({ status: 500, code: 'INTERNAL_ERROR', title: 'V2 contract validator is unavailable.', requestId: normalizeRequestId(request.headers['x-request-id']), retryable: false }));
    const principal = request.user;
    const sessionId = request.cookies?.session_id;
    const validateStructure = () => validateV2Request(request, operation, this.v2Validator as V2RuntimeValidator);
    if (!unsafe) {
      if (principal === undefined && operation.operationId !== 'getCsrfTokenV2') {
        await this.recordSafetyRejection(request, 'AUTHENTICATION_REQUIRED');
        throw new ProblemError(buildProblem({ status: 401, code: 'AUTHENTICATION_REQUIRED', title: 'Authentication required', requestId: normalizeRequestId(request.headers['x-request-id']), retryable: false }));
      }
      validateStructure();
      return true;
    }
    const csrfToken = headerString(request.headers['x-csrf-token']);
    const idempotencyKey = headerString(request.headers['idempotency-key']);
    const ifMatch = headerString(request.headers['if-match']);
    try {
      const expectedCsrfToken = sessionId === undefined ? undefined : this.csrf.currentToken(`session:${sessionId}`);
      new RequestSafetyPipeline({ validateStructure }).validate({
        method: request.method.toUpperCase() as 'POST' | 'PUT' | 'PATCH' | 'DELETE',
        operationId: operation.operationId,
        authenticated: principal !== undefined,
        requestId: normalizeRequestId(request.headers['x-request-id']),
        csrfRefreshHref: '/api/v2/auth/csrf',
        ...(csrfToken === undefined ? {} : { csrfToken }),
        ...(expectedCsrfToken === undefined ? {} : { expectedCsrfToken }),
        ...(idempotencyKey === undefined ? {} : { idempotencyKey }),
        ...(ifMatch === undefined ? {} : { ifMatch }),
        requiresIfMatch: requiredSafetyHeader(operation, 'If-Match'),
        requiresIdempotencyKey: requiredSafetyHeader(operation, 'Idempotency-Key'),
        body: request.body,
      });
    } catch (error) {
      await this.recordSafetyRejection(request, error instanceof ProblemError ? error.code : 'SAFETY_REJECTED');
      throw error;
    }
    return true;
  }

  private async recordSafetyRejection(request: PrincipalRequest, reason: string): Promise<void> {
    try {
      await this.securityAudit?.recordAuthenticationAudit?.({
        provider: 'REQUEST_SAFETY',
        outcome: 'DENIED',
        requestId: normalizeRequestId(request.headers['x-request-id']),
        ...(request.user === undefined ? {} : { organizationId: request.user.organizationId, actorUserId: request.user.userId }),
        reason,
      });
    } catch {
      // Preserve the original safety problem and avoid leaking audit storage
      // details. The database-backed sink is still the authoritative path
      // whenever the security audit boundary is available.
      try {
        this.reportAuditFailure({ provider: 'REQUEST_SAFETY', outcome: 'DENIED', requestId: normalizeRequestId(request.headers['x-request-id']), reason });
      } catch {
        // Reporting remains best effort so the original safety decision wins.
      }
    }
  }
}

function headerString(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function asStringRecord(value: unknown): Record<string, string> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return {};
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, headerString(typeof item === 'string' || Array.isArray(item) ? item : undefined) ?? ''])) as Record<string, string>;
}

function asQueryRecord(value: unknown): Record<string, string | number | boolean | readonly (string | number | boolean)[] | undefined> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return {};
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, normalizeQueryValue(key, item)])) as Record<string, string | number | boolean | readonly (string | number | boolean)[] | undefined>;
}

function normalizeQueryValue(key: string, value: unknown): unknown {
  if (key === 'page[size]' && typeof value === 'string' && /^[0-9]+$/.test(value)) return Number(value);
  return value;
}
