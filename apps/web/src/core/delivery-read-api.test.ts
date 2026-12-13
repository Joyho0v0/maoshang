import { SessionRuntime } from './session-runtime';
import type { ApiRequest, HttpResponse } from './types';
// @ts-expect-error The accepted emitted validator has no declaration file by design.
import { createV2RuntimeValidator } from '../../../../packages/contracts/openapi/v2/review/2.2.0-review/runtime-validator.mjs';
import signedRuntimeDocument from '../../../../packages/contracts/openapi/v2/review/2.2.0-review-validation-r1/runtime-document.json';
import {
  createDeliveryReadApi,
  deliveryPageStateForError,
  deliveryReadQueryKey,
  deliveryReadSessionContext,
  type DeliveryReadSessionContext,
  type DeliveryV2,
} from './delivery-read-api';
import { createStage9FixtureAdapter } from './stage9-fixtures';
import { createStage9Request } from './stage9-contract';
import { DELIVERY_READ_FIXTURE_RESPONSES, deliveryDetailFixture } from './delivery-read-fixtures';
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
    await expect(createDeliveryReadApi(runtime).getDelivery(deliveryDetailFixture.id))
      .rejects.toMatchObject({ name: 'SessionEpochChangedError' });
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
