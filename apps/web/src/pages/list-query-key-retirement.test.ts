import { flushPromises, mount } from '@vue/test-utils';
import { VueQueryPlugin } from '@tanstack/vue-query';
import { DELIVERY_READ_API_KEY, type DeliveryReadApi } from '../core/delivery-read-api';
import { deliveryDetailFixture } from '../core/delivery-read-fixtures';
import { createMemoryHistory } from 'vue-router';

import { DOCUMENT_READ_API_KEY, type DocumentReadApi } from '../core/document-read-api';
import { SessionRuntime } from '../core/session-runtime';
import { createStage9ReviewAdapter } from '../core/stage9-review-adapter';
import type { ContractAdapter, SessionIdentity, SessionUser } from '../core/types';
import { createAppRouter } from '../router';

const user: SessionUser = { id: 'document-reader', organizationId: 'document-org', displayName: 'Document reader' };
const document = {
  id: '11111111-1111-4111-8111-111111111111',
  organizationId: '22222222-2222-4222-8222-222222222222',
  orderId: '33333333-3333-4333-8333-333333333333',
  documentType: 'QT' as const,
  status: 'DRAFT' as const,
  number: null,
  title: 'Fixture quotation',
  owner: null,
  currentVersion: {
    id: '44444444-4444-4444-8444-444444444444',
    documentId: '11111111-1111-4111-8111-111111111111',
    versionNo: 1,
    status: 'DRAFT' as const,
    title: 'Fixture quotation',
    snapshotHash: 'a'.repeat(64),
    render: { status: 'NOT_REQUESTED' as const, attemptNo: 0, file: null, failureCode: null },
    reviewOutcome: null,
    createdAt: '2026-11-21T00:00:00Z',
    createdBy: { visibility: 'REDACTED' as const, id: null, label: null },
  },
  render: { status: 'NOT_REQUESTED' as const, attemptNo: 0, file: null, failureCode: null },
  relations: [],
  capabilities: [],
  allowedTransitions: [],
  audit: {
    createdBy: { visibility: 'REDACTED' as const, id: null, label: null },
    createdAt: '2026-11-21T00:00:00Z',
    updatedBy: { visibility: 'REDACTED' as const, id: null, label: null },
    updatedAt: '2026-11-21T00:00:00Z',
  },
  version: 1,
};

function createRuntime(fetchImpl: typeof globalThis.fetch, capabilities: readonly string[] = ['document.read', 'document.readActivity']) {
  const identity: SessionIdentity = {
    userId: user.id,
    organizationId: user.organizationId,
    capabilities: [...capabilities],
    scopeSummary: { organizationId: user.organizationId },
    authzVersion: 1,
    serverSessionEpoch: 1,
  };
  const stage9 = createStage9ReviewAdapter({ mode: 'api', fetch: fetchImpl });
  const adapter: ContractAdapter = {
    bootstrap: async () => ({ authenticated: false }),
    login: async () => ({ user, identity, csrfToken: 'csrf-test' }),
    logout: async () => undefined,
    rotateCsrf: async () => ({ csrfToken: 'csrf-next' }),
    request: (request, signal) => stage9.request(request, signal),
  };
  const runtime = new SessionRuntime(adapter);
  runtime.observeIdentity(identity, user);
  return runtime;
}

async function mountDocumentsList(runtime: SessionRuntime, documentApi: DocumentReadApi, path = '/documents', deliveryApi?: DeliveryReadApi) {
  vi.stubEnv('DEV', true);
  vi.stubEnv('VITE_STAGE9_MODE', 'api');
  const router = createAppRouter(createMemoryHistory(), runtime);
  await router.push(path);
  await router.isReady();
  const wrapper = mount({ template: '<RouterView />' }, {
    attachTo: globalThis.document.body,
    global: {
      plugins: [router, [VueQueryPlugin, { queryClient: runtime.queryClient }]],
      provide: {
        'session-runtime': runtime,
        [DOCUMENT_READ_API_KEY]: documentApi,
        [DELIVERY_READ_API_KEY]: deliveryApi ?? {
          listDeliveries: vi.fn(async () => page([deliveryDetailFixture])),
          getDelivery: vi.fn(), getOrderDelivery: vi.fn(), listDeliveryActivity: vi.fn(),
        },
      },
    },
  });
  return { wrapper, router };
}

function page<T>(data: T[], nextCursor: string | null = null, hasNext = false) {
  return { data, page: { nextCursor, hasNext } };
}


afterEach(() => vi.unstubAllEnvs());


it.each([
  ['/documents', '按文档状态筛选', 'DRAFT', 'old success'],
  ['/documents', '按文档状态筛选', 'DRAFT', 'old failure'],
  ['/deliveries', '按交付状态筛选', 'PLANNED', 'old success'],
  ['/deliveries', '按交付状态筛选', 'PLANNED', 'old failure'],
] as const)('automatically reads the current view of %s after filter A→B→A and ignores %s', async (path, label, filter, oldOutcome) => {
  const isDocuments = path === '/documents';
  let releaseOldRead!: () => void;
  let failOldRead!: (error: Error) => void;
  const oldRead = new Promise<void>((resolve, reject) => {
    releaseOldRead = resolve;
    failOldRead = reject;
  });
  const readList = vi.fn(async (query: object) => {
    const status = Reflect.get(query, 'filter[status]');
    const call = readList.mock.calls.length;
    if (call === 1) await oldRead;
    const text = call === 1 ? 'Old A projection' : status === undefined ? 'Current A projection' : 'B projection';
    return page(isDocuments ? [{ ...document, title: text }] : [{
      ...deliveryDetailFixture, order: { ...deliveryDetailFixture.order, label: text },
    }]);
  });
  const runtime = createRuntime(vi.fn(), ['document.read', 'delivery.read']);
  const { wrapper } = await mountDocumentsList(runtime, {
    listDocuments: (isDocuments ? readList : vi.fn()) as DocumentReadApi['listDocuments'],
    getDocument: vi.fn(), listDocumentVersions: vi.fn(), listDocumentActivity: vi.fn(),
  }, path, {
    listDeliveries: (isDocuments ? vi.fn() : readList) as DeliveryReadApi['listDeliveries'],
    getDelivery: vi.fn(), getOrderDelivery: vi.fn(), listDeliveryActivity: vi.fn(),
  });
  const statusFilter = () => wrapper.get(`select[aria-label="${label}"]`);
  try {
    await vi.waitFor(() => expect(readList).toHaveBeenCalledTimes(1));
    await statusFilter().setValue(filter);
    await vi.waitFor(() => expect(wrapper.text()).toContain('B projection'));
    await statusFilter().setValue('');
    await vi.waitFor(() => expect(wrapper.text()).not.toContain('B projection'));
    await vi.waitFor(() => expect(readList).toHaveBeenCalledTimes(3));
    if (oldOutcome === 'old failure') failOldRead(new Error('stale read failure'));
    else releaseOldRead();
    await flushPromises();
    const retry = () => wrapper.find(`[aria-label="重试${isDocuments ? '文档' : '交付'}列表"]`);
    await vi.waitFor(() => expect(retry().exists() || wrapper.text().includes('Current A projection')).toBe(true));
    const beforeManualRetry = {
      calls: readList.mock.calls.length,
      offline: wrapper.text().includes('连接中断'),
      retry: retry().exists(),
      current: wrapper.text().includes('Current A projection'),
      stale: wrapper.text().includes('Old A projection'),
    };
    if (retry().exists()) {
      await retry().trigger('click');
      await vi.waitFor(() => expect(wrapper.text()).toContain('Current A projection'));
      expect(readList).toHaveBeenCalledTimes(3);
    }
    expect(beforeManualRetry).toEqual({ calls: 3, offline: false, retry: false, current: true, stale: false });
  } finally {
    releaseOldRead();
    wrapper.unmount();
  }
});

it.each([
  ['/documents'],
  ['/deliveries'],
] as const)('retires an old cursor read for %s when returning to the previous page', async (path) => {
  const isDocuments = path === '/documents';
  let releaseOldCursor!: () => void;
  let failOldCursor!: (error: Error) => void;
  const oldCursorRead = new Promise<void>((resolve, reject) => {
    releaseOldCursor = resolve;
    failOldCursor = reject;
  });
  const readList = vi.fn(async (query: object) => {
    const cursor = Reflect.get(query, 'page[after]');
    if (cursor === 'cursor-1') {
      await oldCursorRead;
      throw new Error('stale cursor read failure');
    }
    const title = readList.mock.calls.length === 1 ? 'Page A' : 'Current page A';
    if (isDocuments) return page([{ ...document, title }], 'cursor-1', true);
    return page([{
      ...deliveryDetailFixture,
      order: { ...deliveryDetailFixture.order, label: title },
    }], 'cursor-1', true);
  });
  const runtime = createRuntime(vi.fn(), ['document.read', 'delivery.read']);
  const { wrapper } = await mountDocumentsList(runtime, {
    listDocuments: (isDocuments ? readList : vi.fn()) as DocumentReadApi['listDocuments'],
    getDocument: vi.fn(), listDocumentVersions: vi.fn(), listDocumentActivity: vi.fn(),
  }, path, {
    listDeliveries: (isDocuments ? vi.fn() : readList) as DeliveryReadApi['listDeliveries'],
    getDelivery: vi.fn(), getOrderDelivery: vi.fn(), listDeliveryActivity: vi.fn(),
  });
  try {
    await vi.waitFor(() => expect(wrapper.text()).toContain('Page A'));
    await wrapper.get('button[aria-label="下一页"]').trigger('click');
    await vi.waitFor(() => expect(readList).toHaveBeenCalledTimes(2));
    await wrapper.get('button[aria-label="上一页"]').trigger('click');
    await vi.waitFor(() => expect(readList).toHaveBeenCalledTimes(3));
    await vi.waitFor(() => expect(wrapper.text()).toContain('Current page A'));
    failOldCursor(new Error('late failure'));
    await flushPromises();
    expect(wrapper.text()).toContain('Current page A');
    expect(wrapper.text()).not.toContain('连接中断');
    expect(wrapper.text()).not.toContain('stale cursor read failure');
  } finally {
    releaseOldCursor();
    wrapper.unmount();
  }
});
