import candidateCatalog from '../../../../packages/contracts/openapi/v2/review/2.2.0-review/joyho-40-operations.json';

import {
  stage9MutationEffects,
  stage9QueryKey,
  type EffectFamily,
} from './stage9-cache';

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
});
