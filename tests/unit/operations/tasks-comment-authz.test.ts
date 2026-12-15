import { describe, expect, it } from 'vitest';
import { TasksService } from '../../../apps/api/src/modules/operations/tasks/application/tasks.service.js';
import type { TaskCommentApi } from '../../../apps/api/src/modules/operations/tasks/application/tasks.ports.js';
import type { AuthorizationPrincipal } from '../../../apps/api/src/modules/identity/domain/authz.js';

const actorId = '00000000-0000-4000-8000-000000000001';
const organizationId = '00000000-0000-4000-8000-000000000002';
const taskId = '00000000-0000-4000-8000-000000000003';
const commentId = '00000000-0000-4000-8000-000000000004';
const taskHref = `/api/v2/tasks/${taskId}`;

const commentPrincipal: AuthorizationPrincipal = {
  userId: actorId,
  organizationId,
  status: 'ACTIVE',
  permissions: new Set(['task.comment']),
  scopes: new Map([['TASK', { resourceType: 'TASK', scopeType: 'ALL_ORG', groupIds: [] }]]),
  authzVersion: 3,
  sessionEpoch: 2,
};

const comment: TaskCommentApi = {
  id: commentId,
  taskId,
  body: 'text',
  author: { visibility: 'VISIBLE', id: actorId, label: 'Writer' },
  attachments: [],
  createdAt: '2026-12-14T00:00:00.000Z',
  version: 2,
};

describe('Tasks comment authorization', () => {
  it('allows create, replay, and command status with task.comment and live TASK scope only', async () => {
    const store = {
      createComment: async () => comment,
      getTaskForReplay: async () => ({ id: taskId }),
      projectReplayComment: async () => comment,
    };
    const service = new TasksService(store as never);

    await expect(service.createComment(commentPrincipal, taskId, 1, { body: 'text' }, 'request', {} as never, 'command')).resolves.toEqual(comment);
    await expect(service.replayComment(commentPrincipal, taskId, comment, {} as never)).resolves.toEqual(comment);
    await expect(service.authorizeCommandStatus(commentPrincipal, 'createTaskCommentV2', {
      authorizationResource: { type: 'TASK', id: taskId, href: taskHref },
      resource: null,
      resultHref: null,
      problem: null,
    }, {} as never)).resolves.toBeUndefined();
  });

  it('hides comment command status when live TASK scope no longer includes its parent', async () => {
    const service = new TasksService({ getTaskForReplay: async () => undefined } as never);
    await expect(service.authorizeCommandStatus(commentPrincipal, 'createTaskCommentV2', {
      authorizationResource: { type: 'TASK', id: taskId, href: taskHref },
      resource: null,
      resultHref: null,
      problem: null,
    }, {} as never)).rejects.toMatchObject({ status: 404, code: 'RESOURCE_NOT_FOUND' });
  });
});
