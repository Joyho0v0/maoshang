import { inject } from 'vue';
import { mount } from '@vue/test-utils';
import { createMemoryHistory, createRouter } from 'vue-router';

import { INVENTORY_API_KEY } from '../core/inventory-api';
import AppShell from './AppShell.vue';

describe('AppShell', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('provides accessible navigation and renders the routed shell content', async () => {
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        {
          path: '/',
          component: {
            setup() {
              return { hasInventoryApi: inject(INVENTORY_API_KEY) !== undefined };
            },
            template: '<p data-testid="route-content">工作台内容</p><p data-testid="inventory-provider">{{ hasInventoryApi }}</p>',
          },
        },
        { path: '/workspace', component: { template: '<p>工作台</p>' } },
        { path: '/empty', component: { template: '<p>待办中心</p>' } },
        { path: '/loading', component: { template: '<p>同步状态</p>' } },
      ],
    });
    await router.push('/');
    await router.isReady();

    const wrapper = mount(AppShell, {
      global: { plugins: [router] },
    });

    expect(wrapper.get('a.skip-link').text()).toContain('跳到主要内容');
    expect(wrapper.get('nav[aria-label="主导航"]')).toBeTruthy();
    expect(wrapper.get('.nav-links').findAll('a')).toHaveLength(9);
    expect(wrapper.get('.nav-links').text()).toContain('客户');
    expect(wrapper.get('.nav-links').text()).toContain('商品');
    expect(wrapper.get('.nav-links').text()).toContain('订单');
    expect(wrapper.get('.nav-links').text()).toContain('审计');
    expect(wrapper.get('[data-testid="route-content"]').text()).toBe('工作台内容');
    expect(wrapper.get('[data-testid="inventory-provider"]').text()).toBe('true');
    expect(wrapper.get('main').attributes('id')).toBe('main-content');
    expect(wrapper.text()).toContain('契约接入准备中');
    expect(wrapper.text()).not.toContain('安全连接已建立');
  });

  it('hides the Audit menu before bootstrap has produced capabilities', async () => {
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: '/', component: { template: '<p>工作台内容</p>' } }],
    });
    await router.push('/');
    await router.isReady();

    const wrapper = mount(AppShell, {
      global: {
        plugins: [router],
        provide: {
          'session-runtime': { snapshot: { status: 'bootstrapping', epoch: 0 }, subscribe: () => () => undefined },
        },
      },
    });

    expect(wrapper.find('a[href="/admin/audit"]').exists()).toBe(false);
  });

  it('shows Admin navigation links only for their fine read capabilities in explicit local mode', async () => {
    vi.stubEnv('DEV', true);
    vi.stubEnv('VITE_STAGE9_MODE', 'fixture');
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/', component: { template: '<p>首页</p>' } },
        { path: '/admin/organization', component: { template: '<p>组织</p>' } },
        { path: '/admin/users', component: { template: '<p>用户</p>' } },
      ],
    });
    await router.push('/');
    await router.isReady();

    const wrapper = mount(AppShell, {
      global: {
        plugins: [router],
        provide: {
          'session-runtime': {
            snapshot: {
              status: 'authenticated',
              epoch: 2,
              identity: {
                userId: 'user-1',
                organizationId: 'org-1',
                capabilities: ['organization.tree.read', 'access.grantable.read'],
                scopeSummary: {},
                authzVersion: 1,
                serverSessionEpoch: 2,
              },
            },
            subscribe: () => () => undefined,
          },
        },
      },
    });

    expect(wrapper.find('a[href="/admin/organization"]').exists()).toBe(true);
    expect(wrapper.find('a[href="/admin/users"]').exists()).toBe(false);
    expect(wrapper.text()).not.toContain('可授予目录');
  });

  it('shows the Delivery list link only for delivery.read in explicit local mode', async () => {
    vi.stubEnv('DEV', true);
    vi.stubEnv('VITE_STAGE9_MODE', 'fixture');
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/', component: { template: '<p>首页</p>' } },
        { path: '/deliveries', component: { template: '<p>交付</p>' } },
      ],
    });
    await router.push('/');
    await router.isReady();

    const wrapper = mount(AppShell, {
      global: {
        plugins: [router],
        provide: {
          'session-runtime': {
            snapshot: {
              status: 'authenticated',
              epoch: 2,
              identity: {
                userId: 'user-1',
                organizationId: 'org-1',
                capabilities: ['delivery.read'],
                scopeSummary: {},
                authzVersion: 1,
                serverSessionEpoch: 2,
              },
            },
            subscribe: () => () => undefined,
          },
        },
      },
    });

    expect(wrapper.find('a[href="/deliveries"]').exists()).toBe(true);

    const withoutDeliveryReadRouter = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: '/', component: { template: '<p>首页</p>' } }],
    });
    await withoutDeliveryReadRouter.push('/');
    await withoutDeliveryReadRouter.isReady();
    const withoutDeliveryRead = mount(AppShell, {
      global: {
        plugins: [withoutDeliveryReadRouter],
        provide: {
          'session-runtime': {
            snapshot: {
              status: 'authenticated',
              epoch: 2,
              identity: {
                userId: 'user-1',
                organizationId: 'org-1',
                capabilities: ['task.read'],
                scopeSummary: {},
                authzVersion: 1,
                serverSessionEpoch: 2,
              },
            },
            subscribe: () => () => undefined,
          },
        },
      },
    });

    expect(withoutDeliveryRead.find('a[href="/deliveries"]').exists()).toBe(false);
    wrapper.unmount();
    withoutDeliveryRead.unmount();
  });

  it('shows the Documents list link only for document.read in explicit local api mode', async () => {
    vi.stubEnv('DEV', true);
    vi.stubEnv('VITE_STAGE9_MODE', 'api');
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/', component: { template: '<p>首页</p>' } },
        { path: '/documents', component: { template: '<p>文档</p>' } },
      ],
    });
    await router.push('/');
    await router.isReady();

    const withDocumentRead = mount(AppShell, {
      global: {
        plugins: [router],
        provide: {
          'session-runtime': {
            snapshot: {
              status: 'authenticated',
              epoch: 2,
              identity: {
                userId: 'user-1',
                organizationId: 'org-1',
                capabilities: ['document.read'],
                scopeSummary: {},
                authzVersion: 1,
                serverSessionEpoch: 2,
              },
            },
            subscribe: () => () => undefined,
          },
        },
      },
    });

    expect(withDocumentRead.find('a[href="/documents"]').exists()).toBe(true);
    withDocumentRead.unmount();

    const withoutDocumentReadRouter = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: '/', component: { template: '<p>首页</p>' } }],
    });
    await withoutDocumentReadRouter.push('/');
    await withoutDocumentReadRouter.isReady();
    const withoutDocumentRead = mount(AppShell, {
      global: {
        plugins: [withoutDocumentReadRouter],
        provide: {
          'session-runtime': {
            snapshot: {
              status: 'authenticated',
              epoch: 2,
              identity: {
                userId: 'user-1',
                organizationId: 'org-1',
                capabilities: ['delivery.read'],
                scopeSummary: {},
                authzVersion: 1,
                serverSessionEpoch: 2,
              },
            },
            subscribe: () => () => undefined,
          },
        },
      },
    });

    expect(withoutDocumentRead.find('a[href="/documents"]').exists()).toBe(false);
    withoutDocumentRead.unmount();
  });
});
