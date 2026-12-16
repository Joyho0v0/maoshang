import { DomainApiError } from './domain-api';
import type { WorkbenchSummaryV2 } from './workspace-api';
import { createWorkspaceApi, workspaceSummaryQueryKey } from './workspace-api';
import type { ApiRequest, ContractAdapter, SessionIdentity, SessionUser } from './types';
import { SessionRuntime } from './session-runtime';

const taskId = '00000000-0000-4000-8000-000000000901';

function emptyBucket() {
  return { count: 0, items: [] };
}

function summary(): WorkbenchSummaryV2 {
  return {
    generatedAt: '2026-12-12T08:00:00Z',
    asOf: '2026-12-12T07:59:00Z',
    timeZone: 'Asia/Shanghai',
    appliedScope: 'GROUP_SET',
    documents: {
      reviewPending: emptyBucket(),
      renderFailed: emptyBucket(),
      recentlyIssued: emptyBucket(),
    },
    deliveries: {
      blocked: emptyBucket(),
      milestonesDue: emptyBucket(),
      openExceptions: emptyBucket(),
    },
    tasks: {
      today: {
        count: 4,
        items: [{
          id: taskId,
          status: 'TODO',
          priority: 'HIGH',
          title: 'Review this task',
          dueAt: null,
          href: `/api/v2/tasks/${taskId}`,
        }],
      },
      upcoming: emptyBucket(),
      overdue: emptyBucket(),
      unassigned: emptyBucket(),
    },
  };
}

function runtimeWithRequest(request: ContractAdapter['request']): SessionRuntime {
  const sessionIdentity: SessionIdentity = {
    userId: 'user-1',
    organizationId: 'org-1',
    capabilities: ['workbench.read'],
    scopeSummary: { organizationId: 'org-1', groupIds: ['group-1'] },
    authzVersion: 3,
    serverSessionEpoch: 2,
  };
  const user: SessionUser = { id: 'user-1', organizationId: 'org-1', displayName: '测试用户' };
  const adapter: ContractAdapter = {
    bootstrap: async () => ({ authenticated: true, user, identity: sessionIdentity, csrfToken: 'csrf' }),
    login: async () => ({ user, identity: sessionIdentity, csrfToken: 'csrf' }),
    logout: async () => undefined,
    rotateCsrf: async () => ({ csrfToken: 'csrf' }),
    request,
  };
  const runtime = new SessionRuntime(adapter);
  runtime.observeIdentity(sessionIdentity, user);
  return runtime;
}

describe('workspace summary API', () => {
  it('sends one atomic summary GET with optional asOf and timeZone query parameters', async () => {
    const request = vi.fn(async (requestInput: ApiRequest) => {
      void requestInput;
      return { status: 200, data: summary(), headers: {} };
    });
    const api = createWorkspaceApi(runtimeWithRequest(request));

    const result = await api.getWorkbenchSummaryV2({
      asOf: '2026-12-12T07:59:00Z',
      timeZone: 'Asia/Shanghai',
    });

    expect(request).toHaveBeenCalledTimes(1);
    expect(request.mock.calls[0]?.[0]).toEqual(expect.objectContaining({
      operationId: 'getWorkbenchSummaryV2',
      method: 'GET',
      href: 'http://localhost:3000/api/v2/workbench/summary?asOf=2026-12-12T07%3A59%3A00Z&timeZone=Asia%2FShanghai',
    }));
    expect(result.asOf).toBe('2026-12-12T07:59:00Z');
    expect(result.timeZone).toBe('Asia/Shanghai');
    expect(result.tasks?.today.count).toBe(4);
    expect(result.tasks?.today.items).toHaveLength(1);
  });

  it('supports omitted query values without adding guessed defaults', async () => {
    const request = vi.fn(async (requestInput: ApiRequest) => {
      void requestInput;
      return { status: 200, data: summary(), headers: {} };
    });
    const api = createWorkspaceApi(runtimeWithRequest(request));

    await api.getWorkbenchSummaryV2();

    expect(request.mock.calls[0]?.[0]).toEqual(expect.objectContaining({
      operationId: 'getWorkbenchSummaryV2',
      href: 'http://localhost:3000/api/v2/workbench/summary',
    }));
  });

  it('rejects a bucket whose preview exceeds the contract limit of 20 items', async () => {
    const invalidSummary = summary();
    invalidSummary.tasks!.today.items = Array.from({ length: 21 }, (_, index) => ({
      id: `00000000-0000-4000-8000-${String(index).padStart(12, '0')}`,
      status: 'TODO' as const,
      priority: 'HIGH' as const,
      title: `Task ${index}`,
      dueAt: null,
      href: `/api/v2/tasks/${taskId}`,
    }));
    const api = createWorkspaceApi(runtimeWithRequest(async () => ({ status: 200, data: invalidSummary, headers: {} })));

    await expect(api.getWorkbenchSummaryV2()).rejects.toThrow('Workbench summary bucket exceeds 20 items.');
  });

  it('keeps session scope, authorization version, epoch, and request options in its query key', () => {
    const key = workspaceSummaryQueryKey({
      sessionEpoch: 8,
      scopeFingerprint: 'scope-a',
      authzVersion: 5,
    }, { asOf: '2026-12-12T07:59:00Z', timeZone: 'Asia/Shanghai' });

    expect(key.slice(0, 3)).toEqual(['v2', 'workbench', 'summary']);
    expect(key[3]).toMatchObject({
      operation: 'getWorkbenchSummaryV2',
      scopeFingerprint: 'scope-a',
      authzVersion: 5,
      asOf: '2026-12-12T07:59:00Z',
      timeZone: 'Asia/Shanghai',
    });
    expect(key.at(-1)).toMatchObject({
        sessionEpoch: 8,
        scopeFingerprint: 'scope-a',
        authzVersion: 5,
        asOf: '2026-12-12T07:59:00Z',
        timeZone: 'Asia/Shanghai',
    });
  });

  it('preserves an authorized dependency failure as an error', async () => {
    const api = createWorkspaceApi(runtimeWithRequest(async () => {
      throw new DomainApiError({
        problem: { type: 'about:blank', title: 'Summary dependency failed', status: 503, code: 'SERVICE_UNAVAILABLE' },
      });
    }));

    await expect(api.getWorkbenchSummaryV2()).rejects.toMatchObject({
      problem: { status: 503, code: 'SERVICE_UNAVAILABLE' },
    });
  });
});
