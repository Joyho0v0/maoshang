import { nextTick } from 'vue';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { VueQueryPlugin } from '@tanstack/vue-query';
import { createWebHistory } from 'vue-router';

import AppShell from '../ui/AppShell.vue';
import { DOMAIN_API_KEY } from './domain-api';
import { createProductionInventoryApi } from './inventory-api-production';
import { bootstrapSessionWithLoading } from './app-startup';
import { SessionRuntime } from './session-runtime';
import { createAppRouter } from '../router';
import type {
  ContractAdapter,
  HttpResponse,
  SessionBootstrapResponse,
  SessionIdentity,
  SessionUser,
} from './types';
import type { InventoryReceivablesApi } from './inventory-api';

const fixtureHarness = vi.hoisted(() => ({
  createApi: undefined as (() => InventoryReceivablesApi) | undefined,
}));
const mountedWrappers = new Set<VueWrapper>();

vi.mock('./inventory-fixtures', () => ({
  createFixtureInventoryApi: () => {
    if (fixtureHarness.createApi === undefined) throw new Error('The production-equivalent fixture API was not installed.');
    return fixtureHarness.createApi();
  },
}));

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, resolve, reject };
}

const user: SessionUser = {
  id: 'user-1',
  organizationId: 'org-1',
  displayName: 'User 1',
};

function identity(capabilities: readonly string[], userId = user.id): SessionIdentity {
  return {
    userId,
    organizationId: userId === user.id ? user.organizationId : 'org-2',
    capabilities: [...capabilities],
    scopeSummary: { organizationId: userId === user.id ? user.organizationId : 'org-2' },
    authzVersion: 1,
    serverSessionEpoch: 1,
  };
}

function pageResponse(operationId: string): HttpResponse<unknown> {
  if (operationId === 'listInventoryBalancesV2') {
    return {
      status: 200,
      data: {
        data: [{
          id: '00000000-0000-4000-8000-000000000501',
          organizationId: '00000000-0000-4000-8000-000000000001',
          skuId: '00000000-0000-4000-8000-000000000301',
          locationId: '00000000-0000-4000-8000-000000000601',
          unit: '件',
          lowStockThreshold: '100.000000',
          onHand: '120.000000',
          reserved: '20.000000',
          available: '100.000000',
          belowThreshold: false,
          createdAt: '2026-10-30T08:00:00.000Z',
          updatedAt: '2026-10-30T08:00:00.000Z',
        }],
        page: { nextCursor: null, hasNext: false },
      },
      headers: {},
    };
  }
  if (operationId === 'listPaymentsV2') {
    return {
      status: 200,
      data: {
        data: [{
          id: '00000000-0000-4000-8000-000000000701',
          organizationId: '00000000-0000-4000-8000-000000000001',
          orderId: '00000000-0000-4000-8000-000000000401',
          paymentType: 'DEPOSIT',
          amount: '1200.0000',
          currency: 'CNY',
          method: 'BANK_TRANSFER',
          status: 'PENDING_REVIEW',
          version: 2,
          proofCount: 1,
          reviewCount: 1,
          createdBy: '00000000-0000-4000-8000-000000000002',
          submittedBy: '00000000-0000-4000-8000-000000000002',
          submittedAt: '2026-10-30T08:00:00.000Z',
          createdAt: '2026-10-30T08:00:00.000Z',
          updatedAt: '2026-10-30T08:00:00.000Z',
        }],
        page: { nextCursor: null, hasNext: false },
      },
      headers: {},
    };
  }
  return { status: 200, data: {}, headers: {} };
}

interface StartedApplication {
  readonly runtime: SessionRuntime;
  readonly router: ReturnType<typeof createAppRouter>;
  readonly request: ReturnType<typeof vi.fn<ContractAdapter['request']>>;
  readonly wrapper: VueWrapper;
  readonly startup: Promise<unknown>;
}

async function startApplication(
  path: string,
  bootstrap: Promise<SessionBootstrapResponse> | (() => Promise<SessionBootstrapResponse>),
  requestImplementation?: ContractAdapter['request'],
): Promise<StartedApplication> {
  const request = vi.fn<ContractAdapter['request']>(requestImplementation ?? (async (input) => pageResponse(input.operationId ?? '')));
  const adapter: ContractAdapter = {
    bootstrap: async () => typeof bootstrap === 'function' ? bootstrap() : bootstrap,
    login: async () => ({ user, identity: identity(['inventory.read', 'payment.read']), csrfToken: 'csrf-1' }),
    logout: async () => undefined,
    rotateCsrf: async () => ({ csrfToken: 'csrf-2' }),
    request,
  };
  const runtime = new SessionRuntime(adapter, { requestTimeoutMs: 100 });
  const router = createAppRouter(createWebHistory(), runtime);
  const mounted = deferred<VueWrapper>();
  fixtureHarness.createApi = () => createProductionInventoryApi(runtime);
  const startup = bootstrapSessionWithLoading(runtime, {
    installRouter: async () => {
      await router.push(path);
      await router.isReady();
    },
    mount: () => {
      const wrapper = mount(AppShell, {
        attachTo: document.body,
        global: {
          plugins: [router, [VueQueryPlugin, { queryClient: runtime.queryClient }]],
          provide: {
            'session-runtime': runtime,
            [DOMAIN_API_KEY]: { capabilities: [] },
          },
        },
      });
      mountedWrappers.add(wrapper);
      mounted.resolve(wrapper);
    },
    afterBootstrap: async () => {
      if (router.currentRoute.value.name === 'loading') await router.replace(path);
    },
  });
  const wrapper = await mounted.promise;
  return { runtime, router, request, wrapper, startup };
}

async function settleApplication(started: StartedApplication): Promise<void> {
  await started.startup;
  await flushPromises();
  await nextTick();
}

afterEach(() => {
  for (const wrapper of mountedWrappers) wrapper.unmount();
  mountedWrappers.clear();
  fixtureHarness.createApi = undefined;
  window.history.replaceState({}, '', '/');
});

describe('production-equivalent authenticated capability startup', () => {
  it('mounts the loading shell and consumes only the authorized Inventory page after bootstrap', async () => {
    const bootstrap = deferred<SessionBootstrapResponse>();
    const started = await startApplication('/inventory?tab=balances', bootstrap.promise);

    await nextTick();
    expect(started.router.currentRoute.value.name).toBe('loading');
    expect(started.wrapper.get('h1').text()).toBe('正在准备同步');
    expect(started.wrapper.text()).not.toContain('库存');
    expect(started.wrapper.text()).not.toContain('收款');
    expect(started.request).not.toHaveBeenCalled();

    bootstrap.resolve({ authenticated: true, user, identity: identity(['inventory.read']), csrfToken: 'csrf-1' });
    await settleApplication(started);

    expect(started.router.currentRoute.value.fullPath).toBe('/inventory?tab=balances');
    expect(started.wrapper.get('h1').text()).toBe('库存');
    expect(started.wrapper.get('.nav-links').text()).toContain('库存');
    expect(started.wrapper.get('.nav-links').text()).not.toContain('收款');
    expect(started.request.mock.calls.map(([request]) => request.operationId)).toEqual(['listInventoryBalancesV2']);
  });

  it('keeps the Payments deep link symmetrical and consumes only its authorized page', async () => {
    const started = await startApplication(
      '/payments',
      Promise.resolve({ authenticated: true, user, identity: identity(['payment.read']), csrfToken: 'csrf-1' }),
    );
    await settleApplication(started);

    expect(started.router.currentRoute.value.fullPath).toBe('/payments');
    expect(started.wrapper.get('h1').text()).toBe('收款');
    expect(started.wrapper.get('.nav-links').text()).toContain('收款');
    expect(started.wrapper.get('.nav-links').text()).not.toContain('库存');
    expect(started.request.mock.calls.map(([request]) => request.operationId)).toEqual(['listPaymentsV2']);
  });

  it.each([
    ['/inventory?tab=balances', '库存', 'listInventoryBalancesV2'],
    ['/payments', '收款', 'listPaymentsV2'],
  ] as const)('does not render or request %s for an anonymous cold start', async (path, heading, operationId) => {
    const started = await startApplication(path, Promise.resolve({ authenticated: false }));
    await settleApplication(started);

    expect(started.runtime.snapshot.status).toBe('anonymous');
    expect(started.router.currentRoute.value.fullPath).toBe('/workspace?forbidden=1');
    expect(started.wrapper.text()).not.toContain(heading);
    expect(started.wrapper.get('.nav-links').text()).not.toContain(heading);
    expect(started.request.mock.calls.filter(([request]) => request.operationId === operationId)).toHaveLength(0);
  });

  it.each([
    ['/inventory?tab=balances', '库存'],
    ['/payments', '收款'],
  ] as const)('keeps %s out of the DOM and API lifecycle for a bootstrap service error', async (path, heading) => {
    const started = await startApplication(path, async () => {
      throw { type: 'urn:autoflow:problem:dependency-unavailable', title: '服务暂时不可用', status: 503, code: 'DEPENDENCY_UNAVAILABLE' };
    });
    await settleApplication(started);

    expect(started.runtime.snapshot.status).toBe('error');
    expect(started.router.currentRoute.value.name).toBe('error');
    expect(started.wrapper.get('h1').text()).toBe('同步暂时没有完成');
    expect(started.wrapper.get('button').text()).toBe('重新加载');
    expect(started.wrapper.text()).not.toContain(heading);
    expect(started.wrapper.get('.nav-links').text()).not.toContain(heading);
    expect(started.request).not.toHaveBeenCalled();
  });

  it('bounds a stalled production bootstrap, keeps restricted modules cold, and retries the authorized Payments route', async () => {
    const bootstrap = deferred<SessionBootstrapResponse>();
    let bootstrapAttempts = 0;
    const started = await startApplication('/payments', async () => {
      bootstrapAttempts += 1;
      if (bootstrapAttempts === 1) return bootstrap.promise;
      return { authenticated: true, user, identity: identity(['payment.read']), csrfToken: 'csrf-1' };
    });

    await settleApplication(started);

    expect(started.runtime.snapshot.status).toBe('error');
    expect(started.router.currentRoute.value.name).toBe('error');
    expect(started.wrapper.get('h1').text()).toBe('同步暂时没有完成');
    expect(started.request).not.toHaveBeenCalled();

    await started.wrapper.get('button').trigger('click');
    await vi.waitFor(() => expect(started.router.currentRoute.value.fullPath).toBe('/payments'));
    await flushPromises();
    await nextTick();

    expect(started.runtime.snapshot.status).toBe('authenticated');
    expect(started.wrapper.get('h1').text()).toBe('收款');
    expect(started.request.mock.calls.map(([request]) => request.operationId)).toEqual(['listPaymentsV2']);
  });

  it.each([
    ['/inventory?tab=balances', '库存', 'listInventoryBalancesV2'],
    ['/payments', '收款', 'listPaymentsV2'],
  ] as const)('re-evaluates a mounted %s page after post-bootstrap 401 and removes its API/navigation surface', async (path, heading, operationId) => {
    const failedRequest = deferred<HttpResponse<unknown>>();
    const started = await startApplication(
      path,
      Promise.resolve({ authenticated: true, user, identity: identity([operationId === 'listInventoryBalancesV2' ? 'inventory.read' : 'payment.read']), csrfToken: 'csrf-1' }),
      async () => failedRequest.promise,
    );
    await settleApplication(started);
    started.runtime.queryCache.set(`${operationId}-page`, { stale: true }, started.runtime.snapshot.epoch);
    started.runtime.pendingCommands.add({ id: `pending-${operationId}`, idempotencyKey: `idem-${operationId}`, sessionEpoch: started.runtime.snapshot.epoch, status: 'in-flight', createdAt: 1 });
    failedRequest.reject({ type: 'urn:autoflow:problem:authentication-required', title: '会话已失效', status: 401, code: 'SESSION_EXPIRED' });

    await vi.waitFor(() => expect(started.router.currentRoute.value.fullPath).toBe('/workspace?forbidden=1'));
    await nextTick();

    expect(started.runtime.snapshot.status).toBe('anonymous');
    expect(started.wrapper.get('h1').text()).toBe('工作台骨架已就绪');
    expect(started.wrapper.text()).not.toContain(heading);
    expect(started.wrapper.get('.nav-links').text()).not.toContain(heading);
    expect(started.runtime.queryCache.get(`${operationId}-page`)).toBeUndefined();
    expect(started.runtime.pendingCommands.list()).toHaveLength(0);
    expect(started.request.mock.calls.filter(([request]) => request.operationId === operationId)).toHaveLength(1);
  });

  it('keeps route, AppShell, cache, and pending commands aligned through logout and identity capability changes', async () => {
    const started = await startApplication(
      '/inventory?tab=balances',
      Promise.resolve({ authenticated: true, user, identity: identity(['inventory.read', 'payment.read']), csrfToken: 'csrf-1' }),
    );
    await settleApplication(started);
    const initialRequests = started.request.mock.calls.length;
    started.runtime.queryCache.set('inventory-page', { stale: true }, started.runtime.snapshot.epoch);
    started.runtime.pendingCommands.add({ id: 'pending-epoch', idempotencyKey: 'idem-epoch', sessionEpoch: started.runtime.snapshot.epoch, status: 'in-flight', createdAt: 1 });

    started.runtime.observeIdentity(identity(['payment.read'], 'user-2'), { id: 'user-2', organizationId: 'org-2', displayName: 'User 2' });
    await vi.waitFor(() => expect(started.router.currentRoute.value.fullPath).toBe('/workspace?forbidden=1'));
    await nextTick();

    expect(started.wrapper.get('h1').text()).toBe('工作台骨架已就绪');
    expect(started.wrapper.get('.nav-links').text()).toContain('收款');
    expect(started.wrapper.get('.nav-links').text()).not.toContain('库存');
    expect(started.runtime.queryCache.get('inventory-page')).toBeUndefined();
    expect(started.runtime.pendingCommands.list()).toHaveLength(0);
    expect(started.request.mock.calls.length).toBe(initialRequests);

    started.runtime.observeIdentity(identity(['inventory.read'], 'user-3'), { id: 'user-3', organizationId: 'org-3', displayName: 'User 3' });
    await nextTick();
    expect(started.wrapper.get('.nav-links').text()).toContain('库存');
    expect(started.wrapper.get('.nav-links').text()).not.toContain('收款');

    await started.router.push('/inventory?tab=balances');
    await flushPromises();
    await nextTick();
    expect(started.router.currentRoute.value.fullPath).toBe('/inventory?tab=balances');
    expect(started.wrapper.get('h1').text()).toBe('库存');
    expect(started.request.mock.calls.filter(([request]) => request.operationId === 'listInventoryBalancesV2')).toHaveLength(2);

    await started.runtime.logout();
    await vi.waitFor(() => expect(started.router.currentRoute.value.fullPath).toBe('/workspace?forbidden=1'));
    await nextTick();
    expect(started.runtime.snapshot.status).toBe('anonymous');
    expect(started.wrapper.get('.nav-links').text()).not.toContain('库存');
    expect(started.wrapper.get('.nav-links').text()).not.toContain('收款');
    expect(started.request.mock.calls.length).toBe(initialRequests + 1);
  });
});
