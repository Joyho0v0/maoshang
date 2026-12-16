import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { createMemoryHistory } from 'vue-router';

import { SessionRuntime } from './core/session-runtime';
import type { ContractAdapter, SessionIdentity, SessionUser } from './core/types';
import { createAppRouter } from './router';

const user: SessionUser = {
  id: 'user-1',
  organizationId: 'org-1',
  displayName: 'User 1',
};

function identity(capabilities: readonly string[]): SessionIdentity {
  return {
    userId: user.id,
    organizationId: user.organizationId,
    capabilities: [...capabilities],
    scopeSummary: {},
    authzVersion: 1,
    serverSessionEpoch: 1,
  };
}

function createAdapter(overrides: Partial<ContractAdapter> = {}): ContractAdapter {
  return {
    bootstrap: async () => ({ authenticated: false }),
    login: async () => ({ user, identity: identity(['inventory.read']), csrfToken: 'csrf-1' }),
    logout: async () => undefined,
    rotateCsrf: async () => ({ csrfToken: 'csrf-2' }),
    request: async () => ({ status: 200, data: {}, headers: {} }),
    ...overrides,
  };
}

describe('application router', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('lazy loads the workspace route and preserves an explicit loading route', async () => {
    const router = createAppRouter(createMemoryHistory());

    await router.push('/workspace');
    await router.isReady();
    expect(router.currentRoute.value.name).toBe('workspace');
    expect(router.currentRoute.value.matched[0]?.components?.default).toBeDefined();

    await router.push('/loading');
    expect(router.currentRoute.value.name).toBe('loading');
  });

  it('exposes the customers, catalog and orders vertical-slice routes', async () => {
    const router = createAppRouter(createMemoryHistory());

    await router.push('/customers');
    await router.isReady();
    expect(router.currentRoute.value.name).toBe('customers');

    await router.push('/catalog');
    expect(router.currentRoute.value.name).toBe('catalog');

    await router.push('/orders');
    expect(router.currentRoute.value.name).toBe('orders');
  });

  it('requires audit.read for both the Audit route and its direct URL', async () => {
    const allowed = createAppRouter(createMemoryHistory(), {
      snapshot: {
        status: 'authenticated',
        epoch: 3,
        identity: {
          userId: 'user-1',
          organizationId: 'org-1',
          capabilities: ['audit.read'],
          scopeSummary: {},
          authzVersion: 1,
          serverSessionEpoch: 3,
        },
      },
    });
    await allowed.push('/admin/audit');
    await allowed.isReady();
    expect(allowed.currentRoute.value.name).toBe('audit');

    const denied = createAppRouter(createMemoryHistory(), {
      snapshot: {
        status: 'authenticated',
        epoch: 3,
        identity: {
          userId: 'user-1',
          organizationId: 'org-1',
          capabilities: ['customer.read'],
          scopeSummary: {},
          authzVersion: 1,
          serverSessionEpoch: 3,
        },
      },
    });
    await denied.push('/admin/audit');
    await denied.isReady();
    expect(denied.currentRoute.value.fullPath).toBe('/workspace?forbidden=1');
  });

  it('requires task.read for the task detail route and its direct URL', async () => {
    vi.stubEnv('DEV', true);
    vi.stubEnv('VITE_STAGE9_MODE', 'fixture');
    const allowed = createAppRouter(createMemoryHistory(), {
      snapshot: {
        status: 'authenticated',
        epoch: 3,
        identity: {
          userId: 'user-1',
          organizationId: 'org-1',
          capabilities: ['task.read'],
          scopeSummary: {},
          authzVersion: 1,
          serverSessionEpoch: 3,
        },
      },
    });
    await allowed.push('/tasks/task-1');
    await allowed.isReady();
    expect(allowed.currentRoute.value.name).toBe('task-detail');
    expect(allowed.currentRoute.value.meta.requiredCapability).toBe('task.read');

    const denied = createAppRouter(createMemoryHistory(), {
      snapshot: {
        status: 'authenticated',
        epoch: 3,
        identity: {
          userId: 'user-1',
          organizationId: 'org-1',
          capabilities: ['customer.read'],
          scopeSummary: {},
          authzVersion: 1,
          serverSessionEpoch: 3,
        },
      },
    });
    await denied.push('/tasks/task-1');
    await denied.isReady();
    expect(denied.currentRoute.value.fullPath).toBe('/workspace?forbidden=1');
  });

  it.each(['fixture', 'api'] as const)('registers the Delivery list only in explicit %s mode and guards it with delivery.read', async (mode) => {
    vi.stubEnv('DEV', true);
    vi.stubEnv('VITE_STAGE9_MODE', mode);
    const allowed = createAppRouter(createMemoryHistory(), {
      snapshot: {
        status: 'authenticated',
        epoch: 5,
        identity: {
          userId: 'user-1',
          organizationId: 'org-1',
          capabilities: ['delivery.read'],
          scopeSummary: {},
          authzVersion: 1,
          serverSessionEpoch: 5,
        },
      },
    });
    await allowed.push('/deliveries');
    await allowed.isReady();
    expect(allowed.currentRoute.value.name).toBe('deliveries');
    expect(allowed.currentRoute.value.meta.requiredCapability).toBe('delivery.read');

    const denied = createAppRouter(createMemoryHistory(), {
      snapshot: {
        status: 'authenticated',
        epoch: 5,
        identity: {
          userId: 'user-1',
          organizationId: 'org-1',
          capabilities: ['customer.read'],
          scopeSummary: {},
          authzVersion: 1,
          serverSessionEpoch: 5,
        },
      },
    });
    await denied.push('/deliveries');
    await denied.isReady();
    expect(denied.currentRoute.value.fullPath).toBe('/workspace?forbidden=1');
  });

  it('does not register the Delivery list without an explicit Stage 9 mode', async () => {
    vi.stubEnv('DEV', true);
    vi.stubEnv('VITE_STAGE9_MODE', '');
    const router = createAppRouter(createMemoryHistory());

    await router.push('/deliveries');
    await router.isReady();

    expect(router.currentRoute.value.name).toBe('workspace');
  });

  it.each(['fixture', 'api'] as const)('exposes the Delivery detail route in explicit %s mode and guards it with delivery.read', async (mode) => {
    vi.stubEnv('DEV', true);
    vi.stubEnv('VITE_STAGE9_MODE', mode);
    const allowed = createAppRouter(createMemoryHistory(), {
      snapshot: {
        status: 'authenticated',
        epoch: 4,
        identity: {
          userId: 'user-1',
          organizationId: 'org-1',
          capabilities: ['delivery.read'],
          scopeSummary: {},
          authzVersion: 2,
          serverSessionEpoch: 4,
        },
      },
    });
    await allowed.push('/deliveries/00000000-0000-4000-8000-000000000950');
    await allowed.isReady();
    expect(allowed.currentRoute.value.name).toBe('delivery-detail');
    expect(allowed.currentRoute.value.meta.requiredCapability).toBe('delivery.read');

    const denied = createAppRouter(createMemoryHistory(), {
      snapshot: {
        status: 'authenticated',
        epoch: 4,
        identity: {
          userId: 'user-1',
          organizationId: 'org-1',
          capabilities: ['customer.read'],
          scopeSummary: {},
          authzVersion: 2,
          serverSessionEpoch: 4,
        },
      },
    });
    await denied.push('/deliveries/00000000-0000-4000-8000-000000000950');
    await denied.isReady();
    expect(denied.currentRoute.value.fullPath).toBe('/workspace?forbidden=1');
  });

  it.each(['fixture', 'api'] as const)('exposes the order Delivery context route in explicit %s mode and guards it with delivery.read', async (mode) => {
    vi.stubEnv('DEV', true);
    vi.stubEnv('VITE_STAGE9_MODE', mode);
    const allowed = createAppRouter(createMemoryHistory(), {
      snapshot: {
        status: 'authenticated',
        epoch: 6,
        identity: {
          userId: 'user-1',
          organizationId: 'org-1',
          capabilities: ['delivery.read'],
          scopeSummary: {},
          authzVersion: 3,
          serverSessionEpoch: 6,
        },
      },
    });
    await allowed.push('/orders/00000000-0000-4000-8000-000000000952/delivery');
    await allowed.isReady();
    expect(allowed.currentRoute.value.name).toBe('order-delivery');
    expect(allowed.currentRoute.value.meta.requiredCapability).toBe('delivery.read');

    const denied = createAppRouter(createMemoryHistory(), {
      snapshot: {
        status: 'authenticated',
        epoch: 6,
        identity: {
          userId: 'user-1',
          organizationId: 'org-1',
          capabilities: ['customer.read'],
          scopeSummary: {},
          authzVersion: 3,
          serverSessionEpoch: 6,
        },
      },
    });
    await denied.push('/orders/00000000-0000-4000-8000-000000000952/delivery');
    await denied.isReady();
    expect(denied.currentRoute.value.fullPath).toBe('/workspace?forbidden=1');
  });

  it('does not register the order Delivery context route without an explicit Stage 9 mode', async () => {
    vi.stubEnv('DEV', true);
    vi.stubEnv('VITE_STAGE9_MODE', '');
    const router = createAppRouter(createMemoryHistory());

    await router.push('/orders/00000000-0000-4000-8000-000000000952/delivery');
    await router.isReady();

    expect(router.currentRoute.value.name).toBe('workspace');
  });

  it('does not register the Delivery detail route without an explicit Stage 9 mode', async () => {
    vi.stubEnv('DEV', true);
    vi.stubEnv('VITE_STAGE9_MODE', '');
    const router = createAppRouter(createMemoryHistory());

    await router.push('/deliveries/00000000-0000-4000-8000-000000000950');
    await router.isReady();

    expect(router.currentRoute.value.name).toBe('workspace');
  });

  it('registers Documents routes only in local api mode and guards them with document.read', async () => {
    vi.stubEnv('DEV', true);
    vi.stubEnv('VITE_STAGE9_MODE', 'api');
    const allowed = createAppRouter(createMemoryHistory(), {
      snapshot: {
        status: 'authenticated',
        epoch: 7,
        identity: {
          userId: 'user-1',
          organizationId: 'org-1',
          capabilities: ['document.read'],
          scopeSummary: {},
          authzVersion: 1,
          serverSessionEpoch: 7,
        },
      },
    });
    await allowed.push('/documents');
    await allowed.isReady();
    expect(allowed.currentRoute.value.name).toBe('documents');
    expect(allowed.currentRoute.value.meta.requiredCapability).toBe('document.read');

    await allowed.push('/documents/document-1');
    expect(allowed.currentRoute.value.name).toBe('document-detail');
    expect(allowed.currentRoute.value.meta.requiredCapability).toBe('document.read');

    const denied = createAppRouter(createMemoryHistory(), {
      snapshot: {
        status: 'authenticated',
        epoch: 7,
        identity: {
          userId: 'user-1',
          organizationId: 'org-1',
          capabilities: ['delivery.read'],
          scopeSummary: {},
          authzVersion: 1,
          serverSessionEpoch: 7,
        },
      },
    });
    await denied.push('/documents/document-1');
    await denied.isReady();
    expect(denied.currentRoute.value.fullPath).toBe('/workspace?forbidden=1');
  });

  it('does not register Documents routes without explicit local api mode', async () => {
    vi.stubEnv('DEV', true);
    vi.stubEnv('VITE_STAGE9_MODE', 'fixture');
    const router = createAppRouter(createMemoryHistory());

    await router.push('/documents');
    await router.isReady();

    expect(router.currentRoute.value.name).toBe('workspace');
  });

  it('does not register Tasks for test mode without an explicit local mode', async () => {
    vi.stubEnv('MODE', 'test');
    vi.stubEnv('DEV', true);
    vi.stubEnv('VITE_STAGE9_MODE', '');
    const router = createAppRouter(createMemoryHistory(), {
      snapshot: {
        status: 'authenticated',
        epoch: 3,
        identity: {
          userId: 'user-1',
          organizationId: 'org-1',
          capabilities: ['task.read'],
          scopeSummary: {},
          authzVersion: 1,
          serverSessionEpoch: 1,
        },
      },
    });

    await router.push('/tasks/task-1');
    await router.isReady();

    expect(router.currentRoute.value.name).toBe('workspace');
  });

  it('only registers the Stage 9 task route for explicit local modes', async () => {
    vi.stubEnv('DEV', true);
    vi.stubEnv('MODE', 'development');
    vi.stubEnv('VITE_STAGE9_MODE', '');
    const noMode = createAppRouter(createMemoryHistory(), {
      snapshot: {
        status: 'authenticated',
        epoch: 3,
        identity: {
          userId: 'user-1',
          organizationId: 'org-1',
          capabilities: ['task.read'],
          scopeSummary: {},
          authzVersion: 1,
          serverSessionEpoch: 3,
        },
      },
    });
    await noMode.push('/tasks/task-1');
    await noMode.isReady();
    expect(noMode.currentRoute.value.name).toBe('workspace');

    vi.stubEnv('VITE_STAGE9_MODE', 'other');
    const invalidMode = createAppRouter(createMemoryHistory(), {
      snapshot: {
        status: 'authenticated',
        epoch: 3,
        identity: {
          userId: 'user-1',
          organizationId: 'org-1',
          capabilities: ['task.read'],
          scopeSummary: {},
          authzVersion: 1,
          serverSessionEpoch: 3,
        },
      },
    });
    await invalidMode.push('/tasks/task-1');
    await invalidMode.isReady();
    expect(invalidMode.currentRoute.value.name).toBe('workspace');

    for (const mode of ['fixture', 'api'] as const) {
      vi.stubEnv('VITE_STAGE9_MODE', mode);
      const router = createAppRouter(createMemoryHistory(), {
        snapshot: {
          status: 'authenticated',
          epoch: 3,
          identity: {
            userId: 'user-1',
            organizationId: 'org-1',
            capabilities: ['task.read'],
            scopeSummary: {},
            authzVersion: 1,
            serverSessionEpoch: 3,
          },
        },
      });
      await router.push('/tasks/task-1');
      await router.isReady();
      expect(router.currentRoute.value.name).toBe('task-detail');
      expect(router.currentRoute.value.meta.requiredCapability).toBe('task.read');
    }
  });

  it('registers manual task creation only in local api mode and requires task.create', async () => {
    vi.stubEnv('DEV', true);
    vi.stubEnv('MODE', 'development');
    vi.stubEnv('VITE_STAGE9_MODE', 'fixture');
    const fixture = createAppRouter(createMemoryHistory(), {
      snapshot: {
        status: 'authenticated', epoch: 3,
        identity: {
          userId: 'user-1', organizationId: 'org-1', capabilities: ['task.create'],
          scopeSummary: {}, authzVersion: 1, serverSessionEpoch: 3,
        },
      },
    });
    await fixture.push('/tasks/new');
    await fixture.isReady();
    expect(fixture.currentRoute.value.name).toBe('workspace');

    vi.stubEnv('VITE_STAGE9_MODE', 'api');
    const allowed = createAppRouter(createMemoryHistory(), {
      snapshot: {
        status: 'authenticated', epoch: 3,
        identity: {
          userId: 'user-1', organizationId: 'org-1', capabilities: ['task.create'],
          scopeSummary: {}, authzVersion: 1, serverSessionEpoch: 3,
        },
      },
    });
    await allowed.push('/tasks/new');
    await allowed.isReady();
    expect(allowed.currentRoute.value.name).toBe('task-create');
    expect(allowed.currentRoute.value.meta.requiredCapability).toBe('task.create');

    const denied = createAppRouter(createMemoryHistory(), {
      snapshot: {
        status: 'authenticated', epoch: 3,
        identity: {
          userId: 'user-1', organizationId: 'org-1', capabilities: ['task.read'],
          scopeSummary: {}, authzVersion: 1, serverSessionEpoch: 3,
        },
      },
    });
    await denied.push('/tasks/new');
    await denied.isReady();
    expect(denied.currentRoute.value.fullPath).toBe('/workspace?forbidden=1');
  });

  it('registers the two Admin read routes only in explicit local Stage 9 modes', async () => {
    vi.stubEnv('DEV', true);
    vi.stubEnv('MODE', 'test');
    vi.stubEnv('VITE_STAGE9_MODE', '');
    const noMode = createAppRouter(createMemoryHistory(), {
      snapshot: {
        status: 'authenticated',
        epoch: 3,
        identity: {
          userId: 'user-1',
          organizationId: 'org-1',
          capabilities: ['organization.tree.read', 'user.list'],
          scopeSummary: {},
          authzVersion: 1,
          serverSessionEpoch: 3,
        },
      },
    });
    await noMode.push('/admin/organization');
    await noMode.isReady();
    expect(noMode.currentRoute.value.name).toBe('workspace');
    expect(noMode.hasRoute('admin-users')).toBe(false);

    for (const mode of ['fixture', 'api'] as const) {
      vi.stubEnv('VITE_STAGE9_MODE', mode);
      const allowed = createAppRouter(createMemoryHistory(), {
        snapshot: {
          status: 'authenticated',
          epoch: 4,
          identity: {
            userId: 'user-1',
            organizationId: 'org-1',
            capabilities: ['organization.tree.read', 'user.list'],
            scopeSummary: {},
            authzVersion: 2,
            serverSessionEpoch: 4,
          },
        },
      });
      await allowed.push('/admin/organization');
      await allowed.isReady();
      expect(allowed.currentRoute.value.name).toBe('organization-tree');
      expect(allowed.currentRoute.value.meta.requiredCapability).toBe('organization.tree.read');
      await allowed.push('/admin/users');
      expect(allowed.currentRoute.value.name).toBe('admin-users');
      expect(allowed.currentRoute.value.meta.requiredCapability).toBe('user.list');

      const denied = createAppRouter(createMemoryHistory(), {
        snapshot: {
          status: 'authenticated',
          epoch: 4,
          identity: {
            userId: 'user-1',
            organizationId: 'org-1',
            capabilities: ['access.grantable.read'],
            scopeSummary: {},
            authzVersion: 2,
            serverSessionEpoch: 4,
          },
        },
      });
      await denied.push('/admin/users');
      await denied.isReady();
      expect(denied.currentRoute.value.fullPath).toBe('/workspace?forbidden=1');
    }
  });

  it('does not expose Audit while session bootstrap is still pending', async () => {
    const router = createAppRouter(createMemoryHistory(), {
      snapshot: { status: 'bootstrapping', epoch: 3 },
    });
    await router.push('/admin/audit');
    await router.isReady();
    expect(router.currentRoute.value.name).toBe('loading');
    expect(router.currentRoute.value.query.returnTo).toBe('/admin/audit');
  });

  it('keeps static v2 creation routes ahead of dynamic detail routes', async () => {
    const router = createAppRouter(createMemoryHistory());

    await router.push('/inventory/operations/new/receipt');
    await router.isReady();
    expect(router.currentRoute.value.name).toBe('inventory-operation-receipt');

    await router.push('/inventory/observations/new');
    expect(router.currentRoute.value.name).toBe('inventory-observation-create');

    await router.push('/payments/new');
    expect(router.currentRoute.value.name).toBe('payment-create');
  });

  it('blocks authenticated deep links when the bootstrap capability is absent', async () => {
    const router = createAppRouter(createMemoryHistory(), {
      snapshot: {
        status: 'authenticated',
        epoch: 3,
        identity: {
          userId: 'user-1',
          organizationId: 'org-1',
          capabilities: ['customer.read'],
          scopeSummary: { groupIds: ['group-1'] },
          authzVersion: 1,
          serverSessionEpoch: 3,
        },
      },
    });

    await router.push('/customers/new');
    await router.isReady();

    expect(router.currentRoute.value.name).toBe('workspace');
    expect(router.currentRoute.value.query).toEqual({ forbidden: '1' });
  });

  it.each([
    ['anonymous', 'workspace'],
    ['error', 'error'],
  ] as const)('fails closed for %s protected deep links', async (status, expectedRoute) => {
    const router = createAppRouter(createMemoryHistory(), {
      snapshot: {
        status,
        epoch: 3,
        ...(status === 'error' ? {
          problem: { type: 'about:blank', title: 'bootstrap failed', status: 503 },
        } : {}),
      },
    });

    await router.push('/inventory?tab=balances');
    await router.isReady();

    expect(router.currentRoute.value.name).toBe(expectedRoute);
    expect(router.currentRoute.value.matched.some((record) => record.name === 'inventory')).toBe(false);
  });

  it('re-evaluates the current protected route when the session capability changes', async () => {
    const runtime = new SessionRuntime(createAdapter());
    await runtime.login({ email: 'sales@example.test', password: 'password' });
    const router = createAppRouter(createMemoryHistory(), runtime);

    await router.push('/inventory?tab=balances');
    await router.isReady();
    expect(router.currentRoute.value.name).toBe('inventory');

    runtime.observeIdentity(identity(['payment.read']), user);
    await vi.waitFor(() => expect(router.currentRoute.value.fullPath).toBe('/workspace?forbidden=1'));
    expect(router.currentRoute.value.matched.some((record) => record.name === 'inventory')).toBe(false);
  });

  it('re-evaluates the current protected route after a 401 session invalidation', async () => {
    const runtime = new SessionRuntime(createAdapter({
      request: async () => {
        throw { type: 'about:blank', title: 'session expired', status: 401, code: 'SESSION_EXPIRED' };
      },
    }));
    await runtime.login({ email: 'sales@example.test', password: 'password' });
    const router = createAppRouter(createMemoryHistory(), runtime);

    await router.push('/inventory?tab=balances');
    await router.isReady();
    await expect(runtime.request({ method: 'GET', href: '/api/v1/inventory' })).rejects.toMatchObject({ status: 401 });

    await vi.waitFor(() => expect(router.currentRoute.value.fullPath).toBe('/workspace?forbidden=1'));
    expect(runtime.snapshot.status).toBe('anonymous');
  });

  it('guards the local UI harness route to dev and test builds', () => {
    const webRoot = process.cwd().endsWith('/apps/web') ? process.cwd() : join(process.cwd(), 'apps/web');
    const source = readFileSync(join(webRoot, 'src/router.ts'), 'utf8');

    expect(source).toContain("import.meta.env.DEV || import.meta.env.MODE === 'test'");
    expect(source).toContain("path: '/__ui-harness'");
    const boundarySource = readFileSync(join(webRoot, 'scripts/verify-production-boundary.mjs'), 'utf8');
    expect(boundarySource).toContain('UiHarnessPage');
  });
});
