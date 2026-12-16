import type { components } from '../../../../packages/contracts/openapi/generated.js';

import type { SessionRuntime } from './session-runtime';
import type { ProblemDetails } from './types';

export type AuditEvent = components['schemas']['AuditEvent'];
export type AuditEventPage = components['schemas']['AuditEventPage'];
export type AuditResourceType = components['schemas']['ResourceType'];

export interface AuditListOptions {
  readonly cursor?: string;
  readonly pageSize?: number;
  readonly sort?: string;
  readonly actorUserId?: readonly string[];
  readonly action?: readonly string[];
  readonly resourceType?: readonly AuditResourceType[];
}

export interface AuditApi {
  listAuditEvents(options?: AuditListOptions): Promise<AuditEventPage>;
}

export const AUDIT_API_KEY = Symbol('audit-api');

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const RESOURCE_TYPE_VALUES: readonly AuditResourceType[] = [
  'USER',
  'ORGANIZATION',
  'CUSTOMER',
  'PRODUCT',
  'SKU',
  'ORDER',
  'PAYMENT',
  'FILE',
  'DOCUMENT',
  'TASK',
  'INVENTORY_OPERATION',
  'INVENTORY_RESERVATION',
  'INVENTORY_OBSERVATION',
];

export interface AuditValidationViolation {
  readonly field: string;
  readonly code: string;
  readonly message: string;
}

export class AuditValidationError extends Error {
  readonly problem: ProblemDetails;

  constructor(violations: readonly AuditValidationViolation[]) {
    super('Audit filters failed schema validation.');
    this.name = 'AuditValidationError';
    this.problem = {
      type: 'urn:autoflow:problem:validation-failed',
      title: '筛选条件无效',
      status: 400,
      code: 'VALIDATION_FAILED',
      retryable: false,
      violations: [...violations],
    };
  }
}

export function validateAuditListOptions(options: AuditListOptions): void {
  const violations: AuditValidationViolation[] = [];
  if (options.pageSize !== undefined && (!Number.isInteger(options.pageSize) || options.pageSize < 1 || options.pageSize > 100)) {
    violations.push({ field: 'page[size]', code: 'INVALID_RANGE', message: '每页数量必须是 1 到 100 的整数。' });
  }
  for (const value of options.actorUserId ?? []) {
    if (!UUID_PATTERN.test(value)) {
      violations.push({ field: 'filter[actorUserId]', code: 'INVALID_UUID', message: '操作者 UUID 必须是合法 UUID。' });
    }
  }
  for (const value of options.resourceType ?? []) {
    if (!RESOURCE_TYPE_VALUES.includes(value)) {
      violations.push({ field: 'filter[resourceType]', code: 'INVALID_ENUM', message: '资源类型必须是受支持的资源类型。' });
    }
  }
  if (violations.length > 0) throw new AuditValidationError(violations);
}

export function createAuditApi(runtime: SessionRuntime): AuditApi {
  return {
    async listAuditEvents(options: AuditListOptions = {}): Promise<AuditEventPage> {
      validateAuditListOptions(options);
      const search = new URLSearchParams();
      appendScalar(search, 'page[after]', options.cursor);
      if (options.pageSize !== undefined) {
        search.set('page[size]', String(options.pageSize));
      }
      appendScalar(search, 'sort', options.sort);
      appendRepeated(search, 'filter[actorUserId]', options.actorUserId);
      appendRepeated(search, 'filter[action]', options.action);
      appendRepeated(search, 'filter[resourceType]', options.resourceType);

      const query = search.toString();
      try {
        const response = await runtime.request<AuditEventPage>({
          method: 'GET',
          href: `/api/v1/audit-events${query.length > 0 ? `?${query}` : ''}`,
          operationId: 'listAuditEvents',
          requiresCsrf: false,
        });
        return response.data;
      } catch (error) {
        // The accepted v1 generated operation table omits 403 for this read.
        // Preserve a server permission response so the page can fail closed
        // without changing the shared contract or session runtime.
        if (isUnexpectedForbidden(error)) {
          throw {
            problem: {
              type: 'urn:autoflow:problem:forbidden',
              title: '无权查看审计事件',
              status: 403,
              code: 'FORBIDDEN',
              retryable: false,
            },
          };
        }
        throw error;
      }
    },
  };
}

function isUnexpectedForbidden(error: unknown): boolean {
  return error instanceof Error && error.message === 'Unexpected HTTP 403 response.';
}

function appendScalar(search: URLSearchParams, key: string, value: string | undefined): void {
  if (value !== undefined && value.length > 0) search.set(key, value);
}

function appendRepeated(search: URLSearchParams, key: string, values: readonly string[] | undefined): void {
  for (const value of values ?? []) {
    if (value.length > 0) search.append(key, value);
  }
}
