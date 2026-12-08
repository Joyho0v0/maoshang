import candidateCatalog from '../../../../packages/contracts/openapi/v2/review/2.2.0-review/joyho-40-operations.json';
import { QueryClient } from '@tanstack/vue-query';

import {
  STAGE9_EFFECT_FAMILIES,
  applyStage9MutationEffects,
  createStage9FilesPort,
  stage9MutationEffects,
  stage9QueryKey,
  type EffectFamily,
} from './stage9-cache';

const cacheContext = {
  operation: 'completeTaskV2',
  sourceId: 'source-1',
  orderId: 'order-1',
  scopeFingerprint: 'scope-a',
  authzVersion: 7,
  asOf: '2026-12-08T00:00:00Z',
  timeZone: 'Asia/Shanghai',
} as const;

function queryState(queryClient: QueryClient, queryKey: readonly unknown[]) {
  return queryClient.getQueryCache().find({ queryKey, exact: true })?.state;
}

describe('Stage 9 query keys and mutation effects', () => {
  it('matches the accepted catalog inventory for every mutation', () => {
    const expected = new Map(
      candidateCatalog.operations
        .filter((operation) => operation.effects !== undefined)
        .map((operation) => [operation.operationId, operation.effects]),
    );

    for (const [operationId, effects] of expected) {
      expect(stage9MutationEffects(operationId as never)).toEqual(effects);
    }
    expect(expected.size).toBe(36);
    expect(stage9MutationEffects('completeTaskV2')).toContain('tasks:dependents');
    expect(stage9MutationEffects('reassignDeliveryV2')).toContain('files:authorization');
    expect(stage9MutationEffects('detachTaskCommentAttachmentV2')).toEqual([
      'tasks:detail', 'tasks:comments', 'tasks:activity', 'files:links', 'audit:events',
    ]);
  });

  it('keeps resource, filter, cursor, scope, as-of and timezone identity in distinct namespaces', () => {
    const context = {
      operation: 'listTasksV2',
      resourceId: 'task-1',
      sourceId: 'source-1',
      orderId: 'order-1',
      filters: { status: ['TODO', 'IN_PROGRESS'] },
      sort: 'dueAt,id',
      cursor: 'v2.cursor.next',
      pageSize: 20,
      scopeFingerprint: 'scope-a',
      authzVersion: 7,
      asOf: '2026-11-21T08:00:00Z',
      timeZone: 'Asia/Shanghai',
    } as const;
    const taskKey = stage9QueryKey('tasks:list', context);
    const changedScopeKey = stage9QueryKey('tasks:list', { ...context, scopeFingerprint: 'scope-b' });
    const auditKey = stage9QueryKey('audit:events' as EffectFamily, context);
    const detailKey = stage9QueryKey('documents:detail', { ...context, resourceId: 'document-1' });

    expect(taskKey).toEqual(['v2', 'tasks', 'list', expect.objectContaining({ operation: 'listTasksV2', filters: { status: ['IN_PROGRESS', 'TODO'] }, sort: 'dueAt,id', cursor: 'v2.cursor.next', pageSize: 20, scopeFingerprint: 'scope-a', authzVersion: 7, asOf: context.asOf, timeZone: context.timeZone })]);
    expect(changedScopeKey).not.toEqual(taskKey);
    expect(auditKey[0]).toBe('v1');
    expect(detailKey).toEqual(['v2', 'documents', 'detail', 'document-1', expect.objectContaining({ scopeFingerprint: 'scope-a', authzVersion: 7 })]);
  });

  it('invalidates the actual affected task detail query without touching another task, scope, or domain', async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const taskA = stage9QueryKey('tasks:detail', { ...cacheContext, resourceId: 'task-a' });
    const taskB = stage9QueryKey('tasks:detail', { ...cacheContext, resourceId: 'task-b' });
    const otherScope = stage9QueryKey('tasks:detail', { ...cacheContext, resourceId: 'task-a', scopeFingerprint: 'scope-b' });
    const inventory = ['v2', 'inventory', 'detail', 'task-a'] as const;
    queryClient.setQueryData(taskA, { id: 'task-a' });
    queryClient.setQueryData(taskB, { id: 'task-b' });
    queryClient.setQueryData(otherScope, { id: 'task-a', scope: 'scope-b' });
    queryClient.setQueryData(inventory, { id: 'inventory-a' });

    const result = await applyStage9MutationEffects(queryClient, {
      operationId: 'completeTaskV2', sessionEpoch: 3, currentEpoch: () => 3,
      scopeFingerprint: 'scope-a', authzVersion: 7, resourceId: 'task-a',
      dependentTaskIds: { kind: 'known', ids: ['task-a'] },
    });

    expect(result.errors).toEqual([]);
    expect(queryState(queryClient, taskA)?.isInvalidated).toBe(true);
    expect(queryState(queryClient, taskB)?.isInvalidated).toBe(false);
    expect(queryState(queryClient, otherScope)?.isInvalidated).toBe(false);
    expect(queryState(queryClient, inventory)?.isInvalidated).toBe(false);
    expect(queryClient.getQueryData(taskA)).toEqual({ id: 'task-a' });
  });

  it('falls back to all current-scope task details when dependent IDs are unknown without clearing the cache', async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const taskA = stage9QueryKey('tasks:detail', { ...cacheContext, resourceId: 'task-a' });
    const taskB = stage9QueryKey('tasks:detail', { ...cacheContext, resourceId: 'task-b' });
    const otherScope = stage9QueryKey('tasks:detail', { ...cacheContext, resourceId: 'task-a', scopeFingerprint: 'scope-b' });
    queryClient.setQueryData(taskA, { id: 'task-a' });
    queryClient.setQueryData(taskB, { id: 'task-b' });
    queryClient.setQueryData(otherScope, { id: 'task-a', scope: 'scope-b' });

    await applyStage9MutationEffects(queryClient, {
      operationId: 'completeTaskV2', sessionEpoch: 3, currentEpoch: () => 3,
      scopeFingerprint: 'scope-a', authzVersion: 7, resourceId: 'task-a',
      dependentTaskIds: { kind: 'redacted' },
    });

    expect(queryState(queryClient, taskA)?.isInvalidated).toBe(true);
    expect(queryState(queryClient, taskB)?.isInvalidated).toBe(true);
    expect(queryState(queryClient, otherScope)?.isInvalidated).toBe(false);
    expect(queryClient.getQueryData(taskA)).toEqual({ id: 'task-a' });
    expect(queryClient.getQueryData(taskB)).toEqual({ id: 'task-b' });
  });

  it('treats an omitted dependent ID field as unknown for operations with dependent effects', async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const taskA = stage9QueryKey('tasks:detail', { ...cacheContext, resourceId: 'task-a' });
    const taskB = stage9QueryKey('tasks:detail', { ...cacheContext, resourceId: 'task-b' });
    queryClient.setQueryData(taskA, { id: 'task-a' });
    queryClient.setQueryData(taskB, { id: 'task-b' });

    const result = await applyStage9MutationEffects(queryClient, {
      operationId: 'completeTaskV2', sessionEpoch: 3, currentEpoch: () => 3,
      scopeFingerprint: 'scope-a', authzVersion: 7, resourceId: 'task-a',
    });

    expect(result.fallbackDomains).toContain('tasks:detail');
    expect(queryState(queryClient, taskA)?.isInvalidated).toBe(true);
    expect(queryState(queryClient, taskB)?.isInvalidated).toBe(true);
  });

  it('keeps a known-empty dependent set limited to the main task detail', async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const taskA = stage9QueryKey('tasks:detail', { ...cacheContext, resourceId: 'task-a' });
    const taskB = stage9QueryKey('tasks:detail', { ...cacheContext, resourceId: 'task-b' });
    queryClient.setQueryData(taskA, { id: 'task-a' });
    queryClient.setQueryData(taskB, { id: 'task-b' });

    const result = await applyStage9MutationEffects(queryClient, {
      operationId: 'completeTaskV2', sessionEpoch: 3, currentEpoch: () => 3,
      scopeFingerprint: 'scope-a', authzVersion: 7, resourceId: 'task-a',
      dependentTaskIds: { kind: 'known', ids: [] },
    });

    expect(result.fallbackDomains).toEqual([]);
    expect(queryState(queryClient, taskA)?.isInvalidated).toBe(true);
    expect(queryState(queryClient, taskB)?.isInvalidated).toBe(false);
  });

  it('does not broaden a task detail mutation when it has no dependent relationship effect', async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const taskA = stage9QueryKey('tasks:detail', { ...cacheContext, resourceId: 'task-a' });
    const taskB = stage9QueryKey('tasks:detail', { ...cacheContext, resourceId: 'task-b' });
    queryClient.setQueryData(taskA, { id: 'task-a' });
    queryClient.setQueryData(taskB, { id: 'task-b' });

    await applyStage9MutationEffects(queryClient, {
      operationId: 'updateTaskV2', sessionEpoch: 3, currentEpoch: () => 3,
      scopeFingerprint: 'scope-a', authzVersion: 7, resourceId: 'task-a',
    });

    expect(queryState(queryClient, taskA)?.isInvalidated).toBe(true);
    expect(queryState(queryClient, taskB)?.isInvalidated).toBe(false);
  });

  it('keeps related families distinct while invalidating the real source-related query', async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const sourceRelated = stage9QueryKey('source:related', { ...cacheContext, resourceId: 'task-a' });
    const taskRelated = stage9QueryKey('tasks:related', { ...cacheContext, resourceId: 'task-a' });
    queryClient.setQueryData(sourceRelated, { sourceId: 'source-1' });
    queryClient.setQueryData(taskRelated, { taskId: 'task-a' });

    await applyStage9MutationEffects(queryClient, {
      operationId: 'createTaskV2', sessionEpoch: 3, currentEpoch: () => 3,
      scopeFingerprint: 'scope-a', authzVersion: 7, resourceId: 'task-a', sourceId: 'source-1',
    });

    expect(queryState(queryClient, sourceRelated)?.isInvalidated).toBe(true);
    expect(queryState(queryClient, taskRelated)?.isInvalidated).toBe(false);
  });

  it('uses the canonical sourceType filter array to prevent cross-source-family invalidation', async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const documentSource = stage9QueryKey('source:related', {
      ...cacheContext,
      resourceId: 'task-a',
      filters: { 'filter[sourceType]': ['DOCUMENT'] },
    });
    const deliverySource = stage9QueryKey('source:related', {
      ...cacheContext,
      resourceId: 'task-a',
      filters: { 'filter[sourceType]': ['DELIVERY'] },
    });
    const mixedSource = stage9QueryKey('source:related', {
      ...cacheContext,
      resourceId: 'task-a',
      filters: { 'filter[sourceType]': ['DELIVERY', 'DOCUMENT'] },
    });
    for (const queryKey of [documentSource, deliverySource, mixedSource]) queryClient.setQueryData(queryKey, { queryKey });

    await applyStage9MutationEffects(queryClient, {
      operationId: 'createTaskV2', sessionEpoch: 3, currentEpoch: () => 3,
      scopeFingerprint: 'scope-a', authzVersion: 7, resourceId: 'task-a', sourceId: 'source-1', sourceType: 'DOCUMENT',
    });

    expect(queryState(queryClient, documentSource)?.isInvalidated).toBe(true);
    expect(queryState(queryClient, deliverySource)?.isInvalidated).toBe(false);
    expect(queryState(queryClient, mixedSource)?.isInvalidated).toBe(true);
  });

  it('cancels registered Files work synchronously and blocks late intent writes on authorization effects', async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const filesAuthorization = stage9QueryKey('files:authorization', { ...cacheContext, resourceId: 'task-a' });
    queryClient.setQueryData(filesAuthorization, { authorized: true });
    const filesPort = createStage9FilesPort({
      getCurrentEpoch: () => 3,
      subscribeEpoch: () => () => undefined,
    });
    const controller = new AbortController();
    const clearIntent = vi.fn();
    const panel = filesPort.registerPanel({
      panelId: 'task-a-files', domain: 'tasks', epoch: 3, scopeFingerprint: 'scope-a', authzVersion: 7,
      resource: { organizationId: 'org-1', resourceType: 'TASK', resourceId: 'task-a', purpose: 'evidence', fileId: 'file-a' },
      controller, clearIntent,
    });

    const result = await applyStage9MutationEffects(queryClient, {
      operationId: 'reassignTaskV2', sessionEpoch: 3, currentEpoch: () => 3,
      scopeFingerprint: 'scope-a', authzVersion: 7, resourceId: 'task-a',
    }, filesPort);

    expect(result.cancelledPanels).toBe(1);
    expect(controller.signal.aborted).toBe(true);
    expect(clearIntent).toHaveBeenCalledOnce();
    expect(panel.isCurrent()).toBe(false);
    expect(queryState(queryClient, filesAuthorization)?.isInvalidated).toBe(true);
  });

  it('synchronously invalidates old Files handles when the subscribed live epoch changes', () => {
    let liveEpoch = 3;
    let epochListener: ((epoch: number) => void) | undefined;
    const clearIntent = vi.fn();
    const controller = new AbortController();
    const filesPort = createStage9FilesPort({
      getCurrentEpoch: () => liveEpoch,
      subscribeEpoch: (listener: (epoch: number) => void) => {
        epochListener = listener;
        return () => { epochListener = undefined; };
      },
    });
    const panel = filesPort.registerPanel({
      panelId: 'live-epoch-panel', domain: 'tasks', epoch: 3, scopeFingerprint: 'scope-a', authzVersion: 7,
      resource: { organizationId: 'org-1', resourceType: 'TASK', resourceId: 'task-a', purpose: 'evidence', fileId: 'file-a' },
      controller, clearIntent,
    });

    liveEpoch = 4;
    epochListener?.(4);

    expect(clearIntent).toHaveBeenCalledOnce();
    expect(controller.signal.aborted).toBe(true);
    expect(panel.isCurrent()).toBe(false);
  });

  it('exposes one-shot safe cleanup diagnostics for every Files cleanup source', () => {
    let liveEpoch = 2;
    let epochListener: ((epoch: number) => void) | undefined;
    const unsubscribe = vi.fn(() => { throw new Error('unsubscribe contains https://secret.invalid/token'); });
    const filesPort = createStage9FilesPort({
      getCurrentEpoch: () => liveEpoch,
      subscribeEpoch: (listener: (epoch: number) => void) => {
        epochListener = listener;
        return unsubscribe;
      },
    });
    const registration = (panelId: string, epoch: number) => {
      const controller = new AbortController();
      Object.assign(controller, { abort: () => { throw new Error('abort contains bearer-token'); } });
      return {
        panelId, domain: 'tasks' as const, epoch, scopeFingerprint: 'scope-a', authzVersion: 7,
        resource: { organizationId: 'org-1', resourceType: 'TASK', resourceId: 'task-a', purpose: 'evidence', fileId: 'file-a' },
        controller, clearIntent: () => { throw new Error('clear contains download-url'); },
      };
    };

    filesPort.registerPanel(registration('stale-register', 1));
    filesPort.registerPanel(registration('handle-dispose', 2)).dispose();
    filesPort.registerPanel(registration('cancel', 2));
    const cancelResult = filesPort.cancelPanels({ domain: 'tasks', epoch: 2, scopeFingerprint: 'scope-a', authzVersion: 7 });
    filesPort.registerPanel(registration('epoch', 2));
    liveEpoch = 3;
    epochListener?.(3);
    filesPort.registerPanel(registration('port-dispose', 3));
    filesPort.dispose();

    expect(cancelResult.errors.length).toBeGreaterThan(0);
    const diagnostics = filesPort.takeCleanupErrors();
    expect(diagnostics.filter((entry) => entry.startsWith('stale-register:'))).toHaveLength(2);
    expect(diagnostics.filter((entry) => entry.startsWith('handle-dispose:'))).toHaveLength(2);
    expect(diagnostics.filter((entry) => entry.startsWith('cancel:'))).toHaveLength(2);
    expect(diagnostics.filter((entry) => entry.startsWith('epoch:'))).toHaveLength(2);
    expect(diagnostics.filter((entry) => entry.startsWith('port-dispose:'))).toHaveLength(3);
    expect(diagnostics.join(' ')).not.toMatch(/https:\/\/|bearer-token|download-url/);
    expect(filesPort.takeCleanupErrors()).toEqual([]);
    expect(unsubscribe).toHaveBeenCalledOnce();
  });

  it('drives every catalog operation effect to an actual current-scope QueryClient query', async () => {
    const observedFamilies = new Set<EffectFamily>();
    for (const operation of candidateCatalog.operations.filter((candidate) => candidate.effects !== undefined)) {
      const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
      const effectFamilies = operation.effects as EffectFamily[];
      const queryKeys = effectFamilies.map((family) => stage9QueryKey(family, { ...cacheContext, resourceId: 'resource-1' }));
      for (const queryKey of queryKeys) queryClient.setQueryData(queryKey, { queryKey });

      const result = await applyStage9MutationEffects(queryClient, {
        operationId: operation.operationId as never,
        sessionEpoch: 3, currentEpoch: () => 3,
        scopeFingerprint: 'scope-a', authzVersion: 7, resourceId: 'resource-1', sourceId: 'source-1', orderId: 'order-1',
        ...(effectFamilies.includes('tasks:dependents') ? { dependentTaskIds: { kind: 'known', ids: ['resource-1'] as const } } : {}),
      });

      expect(result.families).toEqual(effectFamilies);
      expect(result.errors).toEqual([]);
      for (const [index, family] of effectFamilies.entries()) {
        observedFamilies.add(family);
        expect(queryState(queryClient, queryKeys[index] ?? [])?.isInvalidated).toBe(true);
      }
    }
    expect(observedFamilies).toEqual(new Set(STAGE9_EFFECT_FAMILIES));
  });
});
