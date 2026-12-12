import { createMemoryHistory } from 'vue-router';

import { createAppRouter } from '../router';
import { SessionRuntime } from './session-runtime';
import type {
  ContractAdapter,
  SessionBootstrapResponse,
  SessionIdentity,
  SessionUser,
} from './types';
import { bootstrapSessionBeforeRouter, bootstrapSessionWithLoading } from './app-startup';

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((resolvePromise) => {
    resolve = resolvePromise;
  });
  return { promise, resolve };
}

const user: SessionUser = {
  id: 'user-1',
  organizationId: 'org-1',
  displayName: 'User 1',
};

const identity = (capabilities: readonly string[]): SessionIdentity => ({
  userId: user.id,
  organizationId: user.organizationId,
  capabilities: [...capabilities],
  scopeSummary: {},
  authzVersion: 1,
  serverSessionEpoch: 1,
});

function createColdStartRuntime(bootstrapResponse: Promise<SessionBootstrapResponse>) {
  const request = vi.fn<ContractAdapter['request']>(async () => ({ status: 200, data: {}, headers: {} }));
  const adapter: ContractAdapter = {
    bootstrap: async () => bootstrapResponse,
    login: async () => ({ user, identity: identity([]), csrfToken: 'csrf-1' }),
    logout: async () => undefined,
    rotateCsrf: async () => ({ csrfToken: 'csrf-2' }),
    request,
  };
  return { runtime: new SessionRuntime(adapter), request };
}

describe('cold-start capability routing', () => {
  const cases: Array<[string, string[], string, number]> = [
    ['/inventory?tab=balances', ['payment.read'], '/workspace?forbidden=1', 0],
    ['/payments', ['inventory.read'], '/workspace?forbidden=1', 0],
    ['/inventory?tab=balances', ['inventory.read'], '/inventory?tab=balances', 0],
    ['/payments', ['payment.read'], '/payments', 0],
  ];

  it.each(cases)('waits for authenticated capability bootstrap before consuming %s', async (path, capabilities, expectedUrl, expectedRequests) => {
    const bootstrap = deferred<SessionBootstrapResponse>();
    const { runtime, request } = createColdStartRuntime(bootstrap.promise);
    const router = createAppRouter(createMemoryHistory(), runtime);
    const lifecycle: string[] = [];

    const startup = bootstrapSessionBeforeRouter(runtime, {
      installRouter: async () => {
        lifecycle.push('router-installed');
        await router.push(path);
        await router.isReady();
      },
      mount: () => lifecycle.push('mounted'),
    });

    expect(runtime.snapshot.status).toBe('bootstrapping');
    expect(lifecycle).toEqual([]);

    bootstrap.resolve({ authenticated: true, user, identity: identity(capabilities), csrfToken: 'csrf-1' });
    await startup;

    expect(router.currentRoute.value.fullPath).toBe(expectedUrl);
    expect(router.currentRoute.value.name).toBe(expectedUrl.startsWith('/workspace') ? 'workspace' : capabilities.includes('inventory.read') ? 'inventory' : 'payments');
    expect(router.currentRoute.value.matched.some((record) => record.name === 'inventory')).toBe(capabilities.includes('inventory.read') && path.startsWith('/inventory'));
    expect(router.currentRoute.value.matched.some((record) => record.name === 'payments')).toBe(capabilities.includes('payment.read') && path === '/payments');
    expect(request).toHaveBeenCalledTimes(expectedRequests);
    expect(lifecycle).toEqual(['router-installed', 'mounted']);
  });

  it('mounts an accessible loading shell before a deferred bootstrap resolves', async () => {
    const bootstrap = deferred<SessionBootstrapResponse>();
    const { runtime } = createColdStartRuntime(bootstrap.promise);
    const lifecycle: string[] = [];

    const startup = bootstrapSessionWithLoading(runtime, {
      installRouter: () => { lifecycle.push('router-installed'); },
      mount: () => lifecycle.push('mounted'),
    });
    await Promise.resolve();

    expect(runtime.snapshot.status).toBe('bootstrapping');
    expect(lifecycle).toEqual(['router-installed', 'mounted']);

    bootstrap.resolve({ authenticated: false });
    await expect(startup).resolves.toMatchObject({ status: 'anonymous' });
  });
});
