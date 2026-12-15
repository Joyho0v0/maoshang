import type { components } from '../../../../packages/contracts/openapi/generated.js';

import { SessionRuntime } from './session-runtime';
import type { ContractAdapter, HttpResponse } from './types';
import { createAuditApi, type AuditEventPage } from './audit-api';

const event: components['schemas']['AuditEvent'] = {
  id: '00000000-0000-4000-8000-000000001001',
  organizationId: '00000000-0000-4000-8000-000000002001',
  version: 1,
  createdAt: '2026-11-23T01:02:03.000Z',
  updatedAt: '2026-11-23T01:02:03.000Z',
  actorUserId: '00000000-0000-4000-8000-000000003001',
  action: 'SESSION_LOGIN',
  resourceType: 'USER',
  resourceId: '00000000-0000-4000-8000-000000004001',
  details: { masked: '[REDACTED]' },
};

const page: AuditEventPage = {
  data: [event],
  page: { nextCursor: null, hasNext: false },
};

function createRuntime(request: ContractAdapter['request']): SessionRuntime {
  const adapter: ContractAdapter = {
    bootstrap: async () => ({ authenticated: false }),
    login: async () => {
      throw new Error('not used');
    },
    logout: async () => undefined,
    rotateCsrf: async () => ({ csrfToken: 'csrf-test' }),
    request,
  };
  return new SessionRuntime(adapter);
}

describe('audit v1 API façade', () => {
  it('uses listAuditEvents with repeated filters and no undeclared query fields', async () => {
    const request = vi.fn<ContractAdapter['request']>(async () => ({
      status: 200,
      data: page,
      headers: { 'X-Request-ID': 'request-audit-1' },
    } satisfies HttpResponse<AuditEventPage>));
    const api = createAuditApi(createRuntime(request));

    await api.listAuditEvents({
      cursor: 'opaque-cursor',
      pageSize: 50,
      sort: '-createdAt,-id',
      actorUserId: ['00000000-0000-4000-8000-000000003001'],
      action: ['SESSION_LOGIN', 'SESSION_LOGOUT'],
      resourceType: ['USER', 'ORGANIZATION'],
    });

    expect(request).toHaveBeenCalledTimes(1);
    const call = request.mock.calls[0]?.[0];
    expect(call).toMatchObject({
      method: 'GET',
      operationId: 'listAuditEvents',
      requiresCsrf: false,
    });
    const url = new URL(call?.href ?? '', 'http://audit.test');
    expect(url.pathname).toBe('/api/v1/audit-events');
    expect(url.searchParams.getAll('filter[action]')).toEqual(['SESSION_LOGIN', 'SESSION_LOGOUT']);
    expect(url.searchParams.getAll('filter[resourceType]')).toEqual(['USER', 'ORGANIZATION']);
    expect(url.searchParams.getAll('filter[actorUserId]')).toEqual(['00000000-0000-4000-8000-000000003001']);
    expect(url.searchParams.get('page[after]')).toBe('opaque-cursor');
    expect(url.searchParams.get('page[size]')).toBe('50');
    expect(url.searchParams.get('sort')).toBe('-createdAt,-id');
    expect([...url.searchParams.keys()]).not.toEqual(expect.arrayContaining(['time', 'outcome', 'export']));
  });

  it('returns the v1 response as-is without a second request for redacted details', async () => {
    const request = vi.fn<ContractAdapter['request']>(async () => ({
      status: 200,
      data: page,
      headers: { 'X-Request-ID': 'request-audit-2' },
    } satisfies HttpResponse<AuditEventPage>));
    const api = createAuditApi(createRuntime(request));

    const result = await api.listAuditEvents();

    expect(result.data[0]?.details).toEqual({ masked: '[REDACTED]' });
    expect(request).toHaveBeenCalledTimes(1);
  });

  it('preserves a server 403 when the current generated v1 operation table omits that response', async () => {
    const request = vi.fn<ContractAdapter['request']>(async () => {
      throw new Error('Unexpected HTTP 403 response.');
    });
    const api = createAuditApi(createRuntime(request));

    await expect(api.listAuditEvents()).rejects.toMatchObject({
      problem: { status: 403, code: 'FORBIDDEN' },
    });
  });

  it('rejects invalid UUID and resource enum filters before the runtime request', async () => {
    const request = vi.fn<ContractAdapter['request']>(async () => ({
      status: 200,
      data: page,
      headers: {},
    } satisfies HttpResponse<AuditEventPage>));
    const api = createAuditApi(createRuntime(request));

    await expect(api.listAuditEvents({ actorUserId: ['not-a-uuid'] })).rejects.toMatchObject({
      problem: {
        status: 400,
        code: 'VALIDATION_FAILED',
        violations: [{ field: 'filter[actorUserId]', code: 'INVALID_UUID' }],
      },
    });
    await expect(api.listAuditEvents({ resourceType: ['NOT_A_RESOURCE' as never] })).rejects.toMatchObject({
      problem: {
        status: 400,
        code: 'VALIDATION_FAILED',
        violations: [{ field: 'filter[resourceType]', code: 'INVALID_ENUM' }],
      },
    });
    expect(request).not.toHaveBeenCalled();
  });
});
