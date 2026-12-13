import fixtures from '../../../../packages/contracts/openapi/v2/review/2.2.0-review/fixtures.json';
import {
  createGeneratedContractAdapter,
} from './contract-adapter';
import {
  STAGE9_MUTATION_IDS,
  createStage9Request,
} from './stage9-contract';
import { configureStage9FixtureResponses } from './stage9-fixtures';
import { stage9QueryKey } from './stage9-cache';
import { SessionRuntime } from './session-runtime';
import { resolveV2AuthoritativeRequest } from './v2-authoritative-descriptors';

describe('Stage 9 C-L1 R1 regressions', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('dispatches every candidate command status identity through the generated adapter', async () => {
    vi.stubEnv('VITE_STAGE9_MODE', 'api');
    const fetchImpl = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      expect(new Headers(init?.headers).get('Idempotency-Key')).toBe('r1-preserved-key');
      throw new Error('R1_FETCH_REACHED');
    });
    const adapter = createGeneratedContractAdapter({ fetch: fetchImpl });
    const errors: string[] = [];

    for (const operationId of STAGE9_MUTATION_IDS) {
      try {
        await adapter.request({
          apiVersion: 'v2',
          method: 'GET',
          href: '/api/v2/commands/status',
          operationId: 'getCommandStatusV2',
          requiresCsrf: false,
          headers: {
            'Idempotency-Key': 'r1-preserved-key',
            'X-Command-Operation': operationId,
          },
        }, new AbortController().signal);
      } catch (error) {
        if (!String(error).includes('R1_FETCH_REACHED')) errors.push(`${operationId}: ${String(error)}`);
      }
    }

    expect(errors).toEqual([]);
    expect(fetchImpl).toHaveBeenCalledTimes(STAGE9_MUTATION_IDS.length);
  });

  it('reads the pinned authorized-empty fixture through the generated fixture adapter without network', async () => {
    vi.stubEnv('VITE_STAGE9_MODE', 'fixture');
    const fetchImpl = vi.fn();
    const adapter = createGeneratedContractAdapter({ fetch: fetchImpl });
    const response = await adapter.request(createStage9Request('listTaskActivityV2', {
      pathParams: { taskId: '55555555-5555-4555-8555-555555555555' },
      query: { 'page[size]': 20, sort: '-occurredAt,-id' },
    }), new AbortController().signal);

    expect(response.data).toEqual(fixtures.joyho40.positive.find((fixture) => fixture.id === 'task-activity-empty-page')?.value);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it.each(['202', 'timeout', '502', '503'] as const)('keeps explicit fixture %s recovery on the same command identity', async (failureMode) => {
    vi.stubEnv('VITE_STAGE9_MODE', 'fixture');
    const fetchImpl = vi.fn();
    const operationId = 'createTaskCommentV2' as const;
    const commandId = '99999999-9999-4999-8999-999999999998';
    const resourceId = '77777777-7777-4777-8777-777777777777';
    const dispose = configureStage9FixtureResponses({
      [operationId]: () => {
        if (failureMode === 'timeout') throw new TypeError('controlled timeout');
        if (failureMode === '502' || failureMode === '503') {
          const status = Number(failureMode);
          throw {
            type: 'about:blank',
            title: status === 502 ? 'Dependency failure' : 'Dependency unavailable',
            status,
            code: status === 502 ? 'DEPENDENCY_FAILURE' : 'DEPENDENCY_UNAVAILABLE',
            retryable: true,
          };
        }
        return {
          status: 202,
          data: {
            commandId,
            operationId,
            state: 'IN_PROGRESS',
            startedAt: '2026-11-21T08:00:00Z',
            completedAt: null,
            expiresAt: '2099-01-01T00:00:00Z',
            retryAfterMs: 1,
            httpStatus: null,
            resource: null,
            resultHref: null,
            problem: null,
          },
          headers: {},
        };
      },
      getCommandStatusV2: (request) => ({
        status: 200,
        data: {
          commandId,
          operationId: request.headers?.['X-Command-Operation'],
          state: 'SUCCEEDED',
          startedAt: '2026-11-21T08:00:00Z',
          completedAt: '2026-11-21T08:00:01Z',
          expiresAt: '2099-01-01T00:00:00Z',
          retryAfterMs: 0,
          httpStatus: 201,
          resource: { resourceType: 'TASK_COMMENT', resourceId, href: `/api/v2/tasks/55555555-5555-4555-8555-555555555555/comments/${resourceId}` },
          resultHref: null,
          problem: null,
        },
        headers: {},
      }),
    });

    try {
      const runtime = new SessionRuntime(createGeneratedContractAdapter({ fetch: fetchImpl }));
      runtime.observeIdentity({
        userId: 'user-1', organizationId: 'org-1', capabilities: ['task.comment'],
        scopeSummary: {}, authzVersion: 1, serverSessionEpoch: 1,
      });
      let commandIdFromSubmit: string | undefined;
      try {
        const response = await runtime.executeCommand({
          apiVersion: 'v2', method: 'POST',
          href: '/api/v2/tasks/55555555-5555-4555-8555-555555555555/comments',
          operationId, body: { body: 'fixture comment' }, etag: '"v1"',
          idempotencyKey: 'r1-fixture-key', requiresCsrf: false,
        });
        expect(response.status).toBe(202);
        commandIdFromSubmit = response.commandId;
      } catch (error) {
        expect(failureMode).not.toBe('202');
        expect(error).toBeDefined();
        commandIdFromSubmit = runtime.pendingCommands.list()[0]?.id;
      }
      const pending = runtime.pendingCommands.get(commandIdFromSubmit ?? '');
      const recovered = await runtime.recoverPendingCommand(commandIdFromSubmit ?? '');

      expect(pending).toMatchObject({
        operationId, idempotencyKey: 'r1-fixture-key', etag: '"v1"',
        canonicalBody: '{"body":"fixture comment"}',
      });
      expect(recovered.data).toMatchObject({ kind: 'succeeded-receipt', operationId, resourceId, hydration: 'refresh-required' });
      expect(fetchImpl).not.toHaveBeenCalled();
    } finally {
      dispose();
    }
  });

  it('keeps source and task related query families in separate keys', () => {
    const context = {
      sourceId: 'visible-source',
      resourceId: 'visible-task',
      scopeFingerprint: 'scope',
      authzVersion: 1,
    };
    expect(stage9QueryKey('tasks:related', context)).not.toEqual(stage9QueryKey('source:related', context));
  });

  it.each([
    '/api/v2/documents',
    '/api/v2/tasks',
    '/api/v2/deliveries',
    '/api/v2/workbench/summary',
    '/api/v2/organizations/current/tree',
  ])('resolves the declared no-parameter authoritative href %s', (href) => {
    expect(() => resolveV2AuthoritativeRequest(href)).not.toThrow();
  });
});
