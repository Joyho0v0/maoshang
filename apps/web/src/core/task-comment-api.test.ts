import type { SessionRuntime } from './session-runtime';
import { taskDetailFixture } from './task-read-fixtures';
import type { ApiRequest, SessionSnapshot } from './types';
import { createTaskCommentApi } from './task-comment-api';

const taskId = taskDetailFixture.id;
const commentId = '00000000-0000-4000-8000-000000000903';
const fileId = '00000000-0000-4000-8000-000000000904';

function snapshot(capabilities: string[]): SessionSnapshot {
  return {
    status: 'authenticated',
    epoch: 4,
    identity: {
      userId: '00000000-0000-4000-8000-000000000901', organizationId: 'org-1', capabilities,
      scopeSummary: { groupIds: ['group-1'] }, authzVersion: 3, serverSessionEpoch: 8,
    },
  };
}

const comment = {
  id: commentId,
  taskId,
  body: 'A plain text comment',
  author: { visibility: 'VISIBLE' as const, id: '00000000-0000-4000-8000-000000000901', label: 'User 1' },
  attachments: [],
  createdAt: '2026-12-15T00:00:00.000Z',
  version: 2,
};

describe('TaskCommentApi', () => {
  it('reads a signed comments page with its opaque cursor and stable newest-first sort', async () => {
    let request: ApiRequest | undefined;
    const page = { data: [comment], page: { nextCursor: 'opaque-next', hasNext: true } };
    const runtime = {
      snapshot: snapshot(['task.read']),
      request: vi.fn(async (value: ApiRequest) => {
        request = value;
        return { status: 200, data: page, headers: { 'X-Request-ID': 'request-1' } };
      }),
    } as unknown as SessionRuntime;

    await expect(createTaskCommentApi(runtime).listTaskComments(taskId, { cursor: 'opaque-after' }))
      .resolves.toEqual(page);
    expect(request).toMatchObject({
      apiVersion: 'v2', method: 'GET',
      href: `/api/v2/tasks/${taskId}/comments?page%5Bafter%5D=opaque-after&page%5Bsize%5D=20&sort=-createdAt%2C-id`,
      operationId: 'listTaskCommentsV2', requiresCsrf: false,
    });
  });

  it('publishes the exact plain text with strong ETag and one idempotency key', async () => {
    let request: ApiRequest | undefined;
    const runtime = {
      snapshot: snapshot(['task.comment']),
      executeCommand: vi.fn(async (value: ApiRequest) => {
        request = value;
        return { status: 201, data: comment, headers: { ETag: '"v2"', 'X-Request-ID': 'request-2' } };
      }),
      pendingCommands: { findByIdempotencyKey: vi.fn() },
    } as unknown as SessionRuntime;

    await expect(createTaskCommentApi(runtime).createTaskComment(taskId, '"v1"', '  exact text\n第二行  '))
      .resolves.toMatchObject({ kind: 'resource', data: comment, etag: '"v2"' });
    expect(request).toMatchObject({
      apiVersion: 'v2', method: 'POST', href: `/api/v2/tasks/${taskId}/comments`,
      operationId: 'createTaskCommentV2', requiresCsrf: true,
      body: { body: '  exact text\n第二行  ' }, etag: '"v1"', idempotencyKey: expect.any(String),
    });
  });

  it('associates existing files in the same atomic comment request', async () => {
    let request: ApiRequest | undefined;
    const runtime = {
      snapshot: snapshot(['task.comment']),
      executeCommand: vi.fn(async (value: ApiRequest) => {
        request = value;
        return { status: 201, data: comment, headers: { ETag: '"v2"' } };
      }),
      pendingCommands: { findByIdempotencyKey: vi.fn() },
    } as unknown as SessionRuntime;

    await createTaskCommentApi(runtime).createTaskComment(taskId, '"v1"', 'comment body', [fileId]);

    expect(request).toMatchObject({
      method: 'POST', operationId: 'createTaskCommentV2', requiresCsrf: true,
      etag: '"v1"', body: { body: 'comment body', fileIds: [fileId] },
    });
    expect(request?.idempotencyKey).toEqual(expect.any(String));
  });

  it('rejects invalid file IDs, duplicates, and more than 20 attachments before writing', async () => {
    const executeCommand = vi.fn();
    const runtime = {
      snapshot: snapshot(['task.comment']), executeCommand,
      pendingCommands: { findByIdempotencyKey: vi.fn() },
    } as unknown as SessionRuntime;
    const api = createTaskCommentApi(runtime);
    const tooMany = Array.from({ length: 21 }, (_, index) =>
      '00000000-0000-4000-8000-' + String(index + 1000).padStart(12, '0'));

    await expect(api.createTaskComment(taskId, '"v1"', 'comment', ['bad-id']))
      .rejects.toMatchObject({ name: 'TaskCommentRequestInvalidError' });
    await expect(api.createTaskComment(taskId, '"v1"', 'comment', [fileId, fileId]))
      .rejects.toMatchObject({ name: 'TaskCommentRequestInvalidError' });
    await expect(api.createTaskComment(taskId, '"v1"', 'comment', tooMany))
      .rejects.toMatchObject({ name: 'TaskCommentRequestInvalidError' });
    expect(executeCommand).not.toHaveBeenCalled();
  });

  it('detaches one attachment with a trimmed reason, CSRF, strong ETag, and one original key', async () => {
    let request: ApiRequest | undefined;
    const runtime = {
      snapshot: snapshot(['task.comment']),
      executeCommand: vi.fn(async (value: ApiRequest) => {
        request = value;
        return { status: 200, data: comment, headers: { ETag: '"v3"', 'X-Request-ID': 'detach-1' } };
      }),
      pendingCommands: { findByIdempotencyKey: vi.fn() },
    } as unknown as SessionRuntime;

    await expect(createTaskCommentApi(runtime).detachTaskCommentAttachment(
      taskId, commentId, fileId, '"v2"', '  source corrected  ',
    )).resolves.toMatchObject({ kind: 'resource', data: { id: commentId }, etag: '"v3"' });
    expect(request).toMatchObject({
      apiVersion: 'v2', method: 'DELETE',
      href: '/api/v2/tasks/' + taskId + '/comments/' + commentId + '/attachments/' + fileId,
      operationId: 'detachTaskCommentAttachmentV2', requiresCsrf: true,
      body: { reason: 'source corrected' }, etag: '"v2"', idempotencyKey: expect.any(String),
    });
  });

  it('gates detach by permission, IDs, reason, and strong ETag before sending', async () => {
    const executeCommand = vi.fn();
    const runtime = {
      snapshot: snapshot(['task.read']), executeCommand,
      pendingCommands: { findByIdempotencyKey: vi.fn() },
    } as unknown as SessionRuntime;
    const api = createTaskCommentApi(runtime);

    await expect(api.detachTaskCommentAttachment(taskId, commentId, fileId, '"v1"', 'remove'))
      .rejects.toMatchObject({ name: 'TaskCommentForbiddenError' });
    (runtime as unknown as { snapshot: SessionSnapshot }).snapshot = snapshot(['task.comment']);
    await expect(api.detachTaskCommentAttachment(taskId, commentId, fileId, 'W/"v1"', 'remove'))
      .rejects.toMatchObject({ name: 'TaskCommentEtagRequiredError' });
    await expect(api.detachTaskCommentAttachment(taskId, commentId, 'bad-id', '"v1"', 'remove'))
      .rejects.toMatchObject({ name: 'TaskCommentRequestInvalidError' });
    await expect(api.detachTaskCommentAttachment(taskId, commentId, fileId, '"v1"', '  '))
      .rejects.toMatchObject({ name: 'TaskCommentRequestInvalidError' });
    expect(executeCommand).not.toHaveBeenCalled();
  });

  it('recovers an accepted detach with the original command key and no second DELETE', async () => {
    const href = '/api/v2/tasks/' + taskId + '/comments/' + commentId + '/attachments/' + fileId;
    const command = {
      id: 'detach-command-1', idempotencyKey: 'same-detach-key', operationId: 'detachTaskCommentAttachmentV2',
      href, status: 'in-flight', state: 'querying-status', sessionEpoch: 4,
    };
    const runtime = {
      snapshot: snapshot(['task.comment']),
      executeCommand: vi.fn().mockResolvedValue({ status: 202, data: {}, headers: {}, commandId: command.id }),
      recoverPendingCommand: vi.fn().mockResolvedValue({ status: 200, data: comment, headers: { ETag: '"v3"' } }),
      pendingCommands: { findByIdempotencyKey: vi.fn(), get: vi.fn().mockReturnValue(command) },
    } as unknown as SessionRuntime;

    const pending = await createTaskCommentApi(runtime).detachTaskCommentAttachment(
      taskId, commentId, fileId, '"v2"', 'remove attachment',
    );
    if (pending.kind !== 'pending') throw new Error('Expected accepted detach to remain pending.');
    expect(pending.idempotencyKey).toBe('same-detach-key');
    await expect(pending.recover()).resolves.toMatchObject({
      kind: 'resource', data: { id: commentId }, etag: '"v3"',
    });
    expect(runtime.executeCommand).toHaveBeenCalledOnce();
    expect(runtime.recoverPendingCommand).toHaveBeenCalledWith(command.id, { shouldHydrateResult: expect.any(Function) });
  });

  it('creates a fresh Files download intent and transfers with only provider headers', async () => {
    const requests: ApiRequest[] = [];
    const transferFetch = vi.fn(async () => new Response('file-bytes', { status: 200 }));
    const runtime = {
      snapshot: snapshot(['task.read']),
      request: vi.fn(async (request: ApiRequest) => {
        requests.push(request);
        return {
          status: 200,
          data: {
            file: { id: fileId, version: 1, status: 'AVAILABLE', updatedAt: '2026-12-15T00:00:00.000Z' },
            href: '/api/v2/files/' + fileId,
            transfer: {
              kind: 'HTTP_GET', method: 'GET', locator: 'https://files.example.test/signed/one',
              expiresAt: '2027-01-01T00:00:00.000Z', headers: { 'X-Provider-Signature': 'signature' },
            },
          },
          headers: {},
        };
      }),
    } as unknown as SessionRuntime;

    const response = await createTaskCommentApi(runtime, {
      fetch: transferFetch as typeof fetch,
      now: () => new Date('2026-12-15T00:00:00.000Z'),
    }).downloadTaskCommentAttachment(fileId);

    expect(response.status).toBe(200);
    expect(requests).toHaveLength(1);
    expect(requests[0]).toMatchObject({
      method: 'POST', operationId: 'createFileDownloadIntentV2', requiresCsrf: true,
      href: '/api/v2/files/' + fileId + '/download-intents',
    });
    expect(requests[0]?.idempotencyKey).toBeUndefined();
    expect(requests[0]?.etag).toBeUndefined();
    expect(transferFetch).toHaveBeenCalledWith('https://files.example.test/signed/one', {
      method: 'GET', credentials: 'omit', referrerPolicy: 'no-referrer',
      headers: { 'X-Provider-Signature': 'signature' },
    });
  });

  it('rejects an expired download intent before transfer', async () => {
    const transferFetch = vi.fn();
    const runtime = {
      snapshot: snapshot(['task.read']),
      request: vi.fn(async () => ({
        status: 200,
        data: {
          file: { id: fileId, version: 1, status: 'AVAILABLE', updatedAt: '2026-12-15T00:00:00.000Z' },
          href: '/api/v2/files/' + fileId,
          transfer: {
            kind: 'HTTP_GET', method: 'GET', locator: 'https://files.example.test/signed/one',
            expiresAt: '2026-12-14T00:00:00.000Z', headers: { 'X-Provider-Signature': 'signature' },
          },
        },
        headers: {},
      })),
    } as unknown as SessionRuntime;

    await expect(createTaskCommentApi(runtime, {
      fetch: transferFetch as typeof fetch,
      now: () => new Date('2026-12-15T00:00:00.000Z'),
    }).downloadTaskCommentAttachment(fileId)).rejects.toThrow();
    expect(transferFetch).not.toHaveBeenCalled();
  });

  it('rejects missing permission, weak ETags, blank text, and more than 10,000 Unicode code points before writing', async () => {
    const executeCommand = vi.fn();
    const runtime = {
      snapshot: snapshot(['task.read']), executeCommand,
      pendingCommands: { findByIdempotencyKey: vi.fn() },
    } as unknown as SessionRuntime;
    const api = createTaskCommentApi(runtime);

    await expect(api.createTaskComment(taskId, '"v1"', 'text')).rejects.toMatchObject({ name: 'TaskCommentForbiddenError' });
    (runtime as unknown as { snapshot: SessionSnapshot }).snapshot = snapshot(['task.comment']);
    await expect(api.createTaskComment(taskId, 'W/"v1"', 'text')).rejects.toMatchObject({ name: 'TaskCommentEtagRequiredError' });
    await expect(api.createTaskComment(taskId, '"v1"', ' \n\t ')).rejects.toMatchObject({ name: 'TaskCommentRequestInvalidError' });
    await expect(api.createTaskComment(taskId, '"v1"', '😀'.repeat(10001)))
      .rejects.toMatchObject({ name: 'TaskCommentRequestInvalidError' });
    expect(executeCommand).not.toHaveBeenCalled();
  });

  it('recovers a 202 using the same retained command without another POST', async () => {
    const command = {
      id: 'comment-command-1', idempotencyKey: 'same-key', operationId: 'createTaskCommentV2',
      href: `/api/v2/tasks/${taskId}/comments`, status: 'in-flight', state: 'querying-status', sessionEpoch: 4,
    };
    const recoverPendingCommand = vi.fn().mockResolvedValue({
      status: 200,
      data: {
        kind: 'succeeded-receipt', operationId: 'createTaskCommentV2', resourceType: 'TASK_COMMENT',
        resourceId: commentId, resultHref: `/api/v2/tasks/${taskId}/comments/${commentId}`, hydration: 'refresh-required',
      },
      headers: {},
    });
    const executeCommand = vi.fn().mockResolvedValue({ status: 202, data: {}, headers: {}, commandId: command.id });
    const runtime = {
      snapshot: snapshot(['task.comment']), executeCommand, recoverPendingCommand,
      pendingCommands: { findByIdempotencyKey: vi.fn(), get: vi.fn().mockReturnValue(command) },
    } as unknown as SessionRuntime;
    const api = createTaskCommentApi(runtime);

    const pending = await api.createTaskComment(taskId, '"v1"', 'comment');
    if (pending.kind !== 'pending') throw new Error('Expected accepted comment to remain pending.');
    expect(pending.idempotencyKey).toBe('same-key');
    await expect(pending.recover()).resolves.toMatchObject({
      kind: 'succeeded-receipt', operationId: 'createTaskCommentV2', resourceId: commentId,
    });
    expect(executeCommand).toHaveBeenCalledOnce();
    expect(recoverPendingCommand).toHaveBeenCalledWith(command.id, { shouldHydrateResult: expect.any(Function) });
    const policy = recoverPendingCommand.mock.calls[0]?.[1] as { shouldHydrateResult: () => boolean };
    expect(policy.shouldHydrateResult()).toBe(false);
  });
});
