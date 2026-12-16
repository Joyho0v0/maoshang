import { SessionRuntime } from './session-runtime';
import type { ApiRequest, HttpResponse } from './types';
// @ts-expect-error The accepted emitted validator has no declaration file by design.
import { createV2RuntimeValidator } from '../../../../packages/contracts/openapi/v2/review/2.2.0-review/runtime-validator.mjs';
import signedRuntimeDocument from '../../../../packages/contracts/openapi/v2/review/2.2.0-review-validation-r1/runtime-document.json';
import {
  createDeliveryReadApi,
  deliveryPageStateForError,
  deliveryListQueryKey,
  deliveryReadQueryKey,
  deliveryReadSessionContext,
  type DeliveryReadSessionContext,
  type DeliveryListQuery,
  type DeliveryPageV2,
  type DeliveryV2,
} from './delivery-read-api';
import { createStage9FixtureAdapter } from './stage9-fixtures';
import { createStage9Request } from './stage9-contract';
import { DELIVERY_READ_FIXTURE_RESPONSES, deliveryDetailFixture, deliveryListFixtures } from './delivery-read-fixtures';
import { createStage9ReviewAdapter } from './stage9-review-adapter';
import { WORKBENCH_SUMMARY_FIXTURE } from './workspace-fixtures';
import type { ContractAdapter, SessionIdentity, SessionUser } from './types';

const sessionUser: SessionUser = { id: 'delivery-reader', organizationId: 'org-delivery', displayName: 'Delivery reader' };
const sessionIdentity: SessionIdentity = {
  userId: sessionUser.id,
  organizationId: sessionUser.organizationId,
  capabilities: ['delivery.read'],
  scopeSummary: {},
  authzVersion: 1,
  serverSessionEpoch: 1,
};

describe('Delivery read API', () => {
  it('keeps the local detail fixture valid under the signed DeliveryV2 schema', () => {
    const validator = createV2RuntimeValidator(signedRuntimeDocument as Record<string, unknown>);

    expect(validator.validate('DeliveryV2', deliveryDetailFixture), JSON.stringify(validator.errors)).toBe(true);
  });

  it('returns signed-schema list pages and supports the opaque fixture cursor', async () => {
    const adapter = createStage9FixtureAdapter({ mode: 'fixture', responses: DELIVERY_READ_FIXTURE_RESPONSES });
    const readPage = (query: DeliveryListQuery) => adapter.request(createStage9Request('listDeliveriesV2', { query }));
    const validator = createV2RuntimeValidator(signedRuntimeDocument as Record<string, unknown>);

    const first = await readPage({ 'page[size]': 20, sort: '-updatedAt,-id' });
    expect(validator.validate('DeliveryPageV2', first.data), JSON.stringify(validator.errors)).toBe(true);
    expect((first.data as DeliveryPageV2).data).toHaveLength(20);
    expect((first.data as DeliveryPageV2).page).toEqual({ nextCursor: 'v2.fixture.k', hasNext: true });

    const second = await readPage({ 'page[size]': 20, 'page[after]': 'v2.fixture.k', sort: '-updatedAt,-id' });
    expect(validator.validate('DeliveryPageV2', second.data), JSON.stringify(validator.errors)).toBe(true);
    expect((second.data as DeliveryPageV2).data).toHaveLength(1);
    expect((second.data as DeliveryPageV2).page).toEqual({ nextCursor: null, hasNext: false });
    expect((second.data as DeliveryPageV2).data[0]?.id).not.toBe((first.data as DeliveryPageV2).data[0]?.id);

    const withStatus = await readPage({ 'page[size]': 20, 'filter[status]': ['BLOCKED'] });
    expect((withStatus.data as DeliveryPageV2).data.length).toBeGreaterThan(0);
    const withoutStatusMatch = await readPage({ 'page[size]': 20, 'filter[status]': ['IN_PROGRESS'] });
    expect((withoutStatusMatch.data as DeliveryPageV2).data).toEqual([]);
  });

  it('returns the same fixture detail for each listed ID and exposes no unknown detail', async () => {
    const adapter = createStage9FixtureAdapter({ mode: 'fixture', responses: DELIVERY_READ_FIXTURE_RESPONSES });
    const listed = deliveryListFixtures[0];
    if (listed === undefined) throw new Error('Expected a delivery list fixture.');

    const response = await adapter.request(createStage9Request('getDeliveryV2', { pathParams: { deliveryId: listed.id } }));

    expect(response.data).toEqual(listed);
    expect(listed.evidence).toHaveLength(1);
    await expect(adapter.request(createStage9Request('getDeliveryV2', {
      pathParams: { deliveryId: '00000000-0000-4000-8000-000000000999' },
    }))).rejects.toMatchObject({ status: 404, problem: { code: 'RESOURCE_NOT_FOUND' } });
  });

  it('resolves the order detail fixture to its associated local Delivery', async () => {
    const adapter = createStage9FixtureAdapter({ mode: 'fixture', responses: DELIVERY_READ_FIXTURE_RESPONSES });
    const orderId = '00000000-0000-4000-8000-000000000401';

    const response = await adapter.request(createStage9Request('getOrderDeliveryV2', { pathParams: { orderId } }));

    expect(response.data).toMatchObject({
      id: '00000000-0000-4000-8000-000000000981',
      organizationId: '00000000-0000-4000-8000-000000000001',
      order: { id: orderId, label: 'SO-20261030-001', visibility: 'VISIBLE' },
    });
  });

  it('sends only the frozen delivery detail GET request', async () => {
    const requests: ApiRequest[] = [];
    const runtime: Pick<SessionRuntime, 'snapshot' | 'request'> = {
      get snapshot() {
        return { status: 'authenticated' as const, epoch: 1, user: sessionUser, identity: sessionIdentity };
      },
      async request<T>(request: ApiRequest): Promise<HttpResponse<T>> {
        requests.push(request);
        return { status: 200, data: {} as T, headers: {} };
      },
    };
    const api = createDeliveryReadApi(runtime);
    const deliveryId = '00000000-0000-4000-8000-000000000950';

    await api.getDelivery(deliveryId);

    expect(requests).toEqual([{
      apiVersion: 'v2',
      method: 'GET',
      href: `/api/v2/deliveries/${deliveryId}`,
      operationId: 'getDeliveryV2',
      requiresCsrf: false,
    }]);
  });

  it('returns the strong ETag from the direct delivery detail response', async () => {
    const runtime: Pick<SessionRuntime, 'snapshot' | 'request'> = {
      get snapshot() {
        return { status: 'authenticated' as const, epoch: 1, user: sessionUser, identity: sessionIdentity };
      },
      async request<T>(): Promise<HttpResponse<T>> {
        return { status: 200, data: deliveryDetailFixture as T, headers: { ETag: '"v7"' } };
      },
    };

    await expect(createDeliveryReadApi(runtime).getDeliveryWithEtag?.(deliveryDetailFixture.id))
      .resolves.toEqual({ data: deliveryDetailFixture, etag: '"v7"' });
  });

  it('reads the signed order delivery context and cursor activity operations', async () => {
    const requests: ApiRequest[] = [];
    const activityPage = { data: [], page: { nextCursor: null, hasNext: false } };
    const runtime: Pick<SessionRuntime, 'snapshot' | 'request'> = {
      get snapshot() {
        return { status: 'authenticated' as const, epoch: 1, user: sessionUser, identity: sessionIdentity };
      },
      async request<T>(request: ApiRequest): Promise<HttpResponse<T>> {
        requests.push(request);
        return {
          status: 200,
          data: (request.operationId === 'getOrderDeliveryV2' ? deliveryDetailFixture : activityPage) as T,
          headers: {},
        };
      },
    };
    const api = createDeliveryReadApi(runtime);
    const orderId = '00000000-0000-4000-8000-000000000952';
    const activityDelivery = { ...deliveryDetailFixture, capabilities: ['delivery.readActivity'] as DeliveryV2['capabilities'] };
    const activityQuery = {
      'page[size]': 20,
      'page[after]': 'activity-next-page',
      sort: '-occurredAt,-id' as const,
    };

    await expect(api.getOrderDelivery(orderId)).resolves.toEqual(deliveryDetailFixture);
    await expect(api.listDeliveryActivity(activityDelivery, activityQuery)).resolves.toEqual(activityPage);

    expect(requests).toEqual([
      {
        apiVersion: 'v2',
        method: 'GET',
        href: `/api/v2/orders/${orderId}/delivery`,
        operationId: 'getOrderDeliveryV2',
        requiresCsrf: false,
      },
      {
        apiVersion: 'v2',
        method: 'GET',
        href: `/api/v2/deliveries/${deliveryDetailFixture.id}/activity?page%5Bafter%5D=activity-next-page&page%5Bsize%5D=20&sort=-occurredAt%2C-id`,
        operationId: 'listDeliveryActivityV2',
        requiresCsrf: false,
      },
    ]);
  });

  it('does not dispatch delivery activity without its current resource capability', async () => {
    const requests: ApiRequest[] = [];
    const runtime: Pick<SessionRuntime, 'snapshot' | 'request'> = {
      get snapshot() {
        return { status: 'authenticated' as const, epoch: 1, user: sessionUser, identity: sessionIdentity };
      },
      async request<T>(request: ApiRequest): Promise<HttpResponse<T>> {
        requests.push(request);
        return { status: 200, data: {} as T, headers: {} };
      },
    };

    await expect(createDeliveryReadApi(runtime).listDeliveryActivity(deliveryDetailFixture, {}))
      .rejects.toMatchObject({ name: 'SessionEpochChangedError' });
    expect(requests).toHaveLength(0);
  });

  it('sends the signed Delivery list filters, cursor and sort as one read request', async () => {
    const requests: ApiRequest[] = [];
    const page: DeliveryPageV2 = { data: [], page: { nextCursor: null, hasNext: false } };
    const runtime: Pick<SessionRuntime, 'snapshot' | 'request'> = {
      get snapshot() {
        return { status: 'authenticated' as const, epoch: 1, user: sessionUser, identity: sessionIdentity };
      },
      async request<T>(request: ApiRequest): Promise<HttpResponse<T>> {
        requests.push(request);
        return { status: 200, data: page as T, headers: {} };
      },
    };
    const query: DeliveryListQuery = {
      'page[size]': 20,
      'page[after]': 'opaque-after-20',
      'filter[status]': ['BLOCKED', 'IN_PROGRESS'],
      'filter[milestone]': ['SHIPPED'],
      sort: '-updatedAt,-id',
    };

    await expect(createDeliveryReadApi(runtime).listDeliveries(query)).resolves.toEqual(page);

    expect(requests).toHaveLength(1);
    expect(requests[0]).toMatchObject({
      apiVersion: 'v2',
      method: 'GET',
      href: '/api/v2/deliveries?page%5Bafter%5D=opaque-after-20&page%5Bsize%5D=20&filter%5Bstatus%5D=BLOCKED&filter%5Bstatus%5D=IN_PROGRESS&filter%5Bmilestone%5D=SHIPPED&sort=-updatedAt%2C-id',
      operationId: 'listDeliveriesV2',
      requiresCsrf: false,
    });
  });

  it('does not dispatch a delivery read without the current capability', async () => {
    const requests: ApiRequest[] = [];
    const runtime = new SessionRuntime({
      bootstrap: async () => ({ authenticated: false }),
      login: async () => ({ user: sessionUser, identity: sessionIdentity, csrfToken: 'csrf-test' }),
      logout: async () => undefined,
      rotateCsrf: async () => ({ csrfToken: 'csrf-next' }),
      async request<T>(request: ApiRequest): Promise<HttpResponse<T>> {
        requests.push(request);
        return { status: 200, data: {} as T, headers: {} };
      },
    });
    runtime.observeIdentity({ ...sessionIdentity, capabilities: [] }, sessionUser);

    expect(deliveryReadSessionContext(runtime.snapshot)).toBeUndefined();
    const api = createDeliveryReadApi(runtime);
    await expect(api.getDelivery(deliveryDetailFixture.id))
      .rejects.toMatchObject({ name: 'SessionEpochChangedError' });
    await expect(api.listDeliveries()).rejects.toMatchObject({ name: 'SessionEpochChangedError' });
    expect(requests).toHaveLength(0);
  });

  it('discards a delivery response when delivery.read is revoked while the GET is pending', async () => {
    let resolveRequest!: (response: HttpResponse<DeliveryV2>) => void;
    const requestPromise = new Promise<HttpResponse<DeliveryV2>>((resolve) => { resolveRequest = resolve; });
    const runtime = new SessionRuntime({
      bootstrap: async () => ({ authenticated: false }),
      login: async () => ({ user: sessionUser, identity: sessionIdentity, csrfToken: 'csrf-test' }),
      logout: async () => undefined,
      rotateCsrf: async () => ({ csrfToken: 'csrf-next' }),
      request: async () => requestPromise,
    });
    runtime.observeIdentity(sessionIdentity, sessionUser);
    const pending = createDeliveryReadApi(runtime).getDelivery(deliveryDetailFixture.id);

    await vi.waitFor(() => expect(runtime.snapshot.status).toBe('authenticated'));
    runtime.observeIdentity({ ...sessionIdentity, authzVersion: 2, capabilities: [] }, sessionUser);
    resolveRequest({ status: 200, data: deliveryDetailFixture, headers: {} });

    await expect(pending).rejects.toMatchObject({ name: 'SessionEpochChangedError' });
  });

  it('uses the generated delivery operation with cookie credentials and no mutation headers', async () => {
    const fetchCalls: Array<{ input: RequestInfo | URL; init?: RequestInit }> = [];
    const generated = createStage9ReviewAdapter({
      mode: 'api',
      fetch: vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        fetchCalls.push({ input, ...(init === undefined ? {} : { init }) });
        return new Response(JSON.stringify(deliveryDetailFixture), {
          status: 200,
          headers: {
            'Content-Type': 'application/json',
            'X-Request-ID': '00000000-0000-4000-8000-000000000953',
            'Cache-Control': 'no-store',
            ETag: '"v1"',
          },
        });
      }),
    });
    const adapter: ContractAdapter = {
      bootstrap: async () => ({ authenticated: false }),
      login: async () => ({ user: sessionUser, identity: sessionIdentity, csrfToken: 'csrf-test' }),
      logout: async () => undefined,
      rotateCsrf: async () => ({ csrfToken: 'csrf-next' }),
      request: (request, signal) => generated.request(request, signal),
    };
    const runtime = new SessionRuntime(adapter);
    runtime.observeIdentity(sessionIdentity, sessionUser);

    const delivery = await createDeliveryReadApi(runtime).getDelivery(deliveryDetailFixture.id);

    expect(delivery).toEqual(deliveryDetailFixture);
    expect(fetchCalls).toHaveLength(1);
    expect(String(fetchCalls[0]?.input)).toContain('/api/v2/deliveries/' + deliveryDetailFixture.id);
    expect(fetchCalls[0]?.init?.method).toBe('GET');
    expect(fetchCalls[0]?.init?.credentials).toBe('include');
    const headers = new Headers(fetchCalls[0]?.init?.headers);
    expect(headers.get('x-request-id')).toMatch(/^[0-9a-f-]{36}$/i);
    expect(headers.get('x-csrf-token')).toBeNull();
    expect(headers.get('if-match')).toBeNull();
    expect(headers.get('idempotency-key')).toBeNull();
  });

  it('uses the generated list operation with only the signed query and normal session headers', async () => {
    const fetchCalls: Array<{ input: RequestInfo | URL; init?: RequestInit }> = [];
    const page: DeliveryPageV2 = { data: [], page: { nextCursor: null, hasNext: false } };
    const generated = createStage9ReviewAdapter({
      mode: 'api',
      fetch: vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        fetchCalls.push({ input, ...(init === undefined ? {} : { init }) });
        return new Response(JSON.stringify(page), {
          status: 200,
          headers: {
            'Content-Type': 'application/json',
            'X-Request-ID': '00000000-0000-4000-8000-000000000954',
            'Cache-Control': 'no-store',
          },
        });
      }),
    });
    const adapter: ContractAdapter = {
      bootstrap: async () => ({ authenticated: false }),
      login: async () => ({ user: sessionUser, identity: sessionIdentity, csrfToken: 'csrf-test' }),
      logout: async () => undefined,
      rotateCsrf: async () => ({ csrfToken: 'csrf-next' }),
      request: (request, signal) => generated.request(request, signal),
    };
    const runtime = new SessionRuntime(adapter);
    runtime.observeIdentity(sessionIdentity, sessionUser);

    await expect(createDeliveryReadApi(runtime).listDeliveries({
      'page[size]': 20,
      'filter[status]': ['BLOCKED'],
      'filter[milestone]': ['SHIPPED'],
      sort: '-updatedAt,-id',
    })).resolves.toEqual(page);

    expect(fetchCalls).toHaveLength(1);
    const requestUrl = new URL(String(fetchCalls[0]?.input), 'http://localhost');
    expect(requestUrl.pathname).toBe('/api/v2/deliveries');
    expect(requestUrl.searchParams.get('page[size]')).toBe('20');
    expect(requestUrl.searchParams.getAll('filter[status]')).toEqual(['BLOCKED']);
    expect(requestUrl.searchParams.getAll('filter[milestone]')).toEqual(['SHIPPED']);
    expect(requestUrl.searchParams.get('sort')).toBe('-updatedAt,-id');
    expect(fetchCalls[0]?.init?.method).toBe('GET');
    expect(fetchCalls[0]?.init?.credentials).toBe('include');
    const headers = new Headers(fetchCalls[0]?.init?.headers);
    expect(headers.get('x-request-id')).toMatch(/^[0-9a-f-]{36}$/i);
    expect(headers.get('x-csrf-token')).toBeNull();
    expect(headers.get('if-match')).toBeNull();
    expect(headers.get('idempotency-key')).toBeNull();
  });

  it('partitions detail cache by resource, session epoch, scope, and authorization version', () => {
    const context: DeliveryReadSessionContext = {
      sessionEpoch: 8,
      scopeFingerprint: '{"organizationId":"org-1"}',
      authzVersion: 4,
    };

    const original = deliveryReadQueryKey('delivery-1', context);

    expect(deliveryReadQueryKey('delivery-2', context)).not.toEqual(original);
    expect(deliveryReadQueryKey('delivery-1', { ...context, sessionEpoch: 9 })).not.toEqual(original);
    expect(deliveryReadQueryKey('delivery-1', { ...context, scopeFingerprint: '{"organizationId":"org-2"}' })).not.toEqual(original);
    expect(deliveryReadQueryKey('delivery-1', { ...context, authzVersion: 5 })).not.toEqual(original);
  });

  it('partitions list cache by filters, cursor, session epoch, scope, and authorization version', () => {
    const context: DeliveryReadSessionContext = {
      sessionEpoch: 8,
      scopeFingerprint: '{"organizationId":"org-1"}',
      authzVersion: 4,
    };
    const query: DeliveryListQuery = { 'page[size]': 20, sort: '-updatedAt,-id' };
    const key = deliveryListQueryKey(query, context);

    expect(deliveryListQueryKey({ ...query, 'page[after]': 'cursor-2' }, context)).not.toEqual(key);
    expect(deliveryListQueryKey({ ...query, 'filter[status]': ['BLOCKED'] }, context)).not.toEqual(key);
    expect(deliveryListQueryKey(query, { ...context, sessionEpoch: 9 })).not.toEqual(key);
    expect(deliveryListQueryKey(query, { ...context, scopeFingerprint: '{"organizationId":"org-2"}' })).not.toEqual(key);
    expect(deliveryListQueryKey(query, { ...context, authzVersion: 5 })).not.toEqual(key);
  });

  it.each([
    [403, 'forbidden'],
    [404, 'empty'],
    [503, 'offline'],
  ] as const)('maps a %i read response to the safe %s page state', (status, expected) => {
    expect(deliveryPageStateForError({
      type: 'about:blank', title: 'Delivery read failed', status,
    })).toBe(expected);
  });

  it('returns the local delivery fixture only for its requested ID and hides unknown IDs', async () => {
    const adapter = createStage9FixtureAdapter({ mode: 'fixture', responses: DELIVERY_READ_FIXTURE_RESPONSES });
    const readDelivery = (deliveryId: string) => adapter.request(createStage9Request('getDeliveryV2', {
      pathParams: { deliveryId },
    }));

    const known = await readDelivery(deliveryDetailFixture.id);
    expect(known.status).toBe(200);
    expect(known.data).toEqual(deliveryDetailFixture);
    expect(deliveryDetailFixture.evidence).toEqual([]);
    expect(deliveryDetailFixture.capabilities).toEqual([]);
    expect(deliveryDetailFixture.allowedTransitions).toEqual([]);

    await expect(readDelivery('00000000-0000-4000-8000-000000000999')).rejects.toMatchObject({
      status: 404,
      problem: { code: 'RESOURCE_NOT_FOUND', title: 'Resource not found' },
    });
  });

  it('uses the same synthetic delivery ID, status, and milestone in the Workbench card', () => {
    const card = WORKBENCH_SUMMARY_FIXTURE.deliveries?.blocked.items[0];

    expect(card).toMatchObject({
      id: deliveryDetailFixture.id,
      status: deliveryDetailFixture.status,
      milestone: deliveryDetailFixture.currentMilestone,
      plannedAt: deliveryDetailFixture.milestones.find(({ code }) => code === deliveryDetailFixture.currentMilestone)?.plannedAt ?? null,
      href: `/api/v2/deliveries/${deliveryDetailFixture.id}`,
    });
  });
});
