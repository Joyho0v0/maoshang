import { flushPromises, mount } from '@vue/test-utils';
import { focusManager, VueQueryPlugin } from '@tanstack/vue-query';
import { createMemoryHistory, createRouter } from 'vue-router';
import { afterEach } from 'vitest';

import { DomainApiError } from '../core/domain-api';
import { SessionRuntime } from '../core/session-runtime';
import { createTaskCommentApi, TASK_COMMENT_API_KEY } from '../core/task-comment-api';
import { createTaskReadApi, TASK_READ_API_KEY } from '../core/task-read-api';
import { taskActivityFixture, taskDetailFixture } from '../core/task-read-fixtures';
import type { ApiRequest, ContractAdapter, SessionIdentity, SessionUser } from '../core/types';
import TaskDetailRoute from './TaskDetailRoute.vue';

const taskId = taskDetailFixture.id;
const otherTaskId = '00000000-0000-4000-8000-000000000913';
const firstCommentId = '00000000-0000-4000-8000-000000000911';
const secondCommentId = '00000000-0000-4000-8000-000000000912';
const firstFileId = '00000000-0000-4000-8000-000000000914';
const secondFileId = '00000000-0000-4000-8000-000000000915';

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, resolve, reject };
}

function apiProblem(status: number, code: string) {
  return new DomainApiError({ problem: {
    type: `urn:autoflow:problem:${code.toLowerCase()}`,
    title: status === 403 ? 'Forbidden' : status === 503 ? 'Service unavailable' : 'Validation failed',
    status,
    code,
    requestId: `comment-${status}`,
    retryable: status >= 500,
  } });
}

function identity(capabilities: string[]): SessionIdentity {
  return {
    userId: 'comment-user', organizationId: 'org-1', capabilities,
    scopeSummary: { groupIds: ['group-1'] }, authzVersion: 1, serverSessionEpoch: 1,
  };
}

function taskWithCommentCapability(capabilities = ['task.comment'], id = taskId) {
  return { ...taskDetailFixture, id, capabilities, readonlyFields: [] };
}

function comment(id: string, body: string, visibility: 'VISIBLE' | 'REDACTED' = 'VISIBLE') {
  return {
    id,
    taskId,
    body,
    author: visibility === 'VISIBLE'
      ? { visibility, id: 'comment-user', label: '评论作者' }
      : { visibility, id: null, label: null },
    attachments: [],
    createdAt: '2026-12-15T10:00:00.000Z',
    version: 1,
  };
}

function commentWithAuthor(id: string, body: string, label: string) {
  return { ...comment(id, body), author: { visibility: 'VISIBLE' as const, id: `${id}-author`, label } };
}

function commentWithAttachments(id: string, body: string, attachments: readonly { readonly fileId: string; readonly status: string }[]) {
  return {
    ...comment(id, body),
    attachments: attachments.map(({ fileId, status }) => ({
      fileId,
      resourceType: 'TASK' as const,
      purpose: 'COMMENT_ATTACHMENT' as const,
      status,
      statusHref: `/api/v2/files/${fileId}`,
      downloadIntentHref: `/api/v2/files/${fileId}/download-intents`,
      authorizationMode: 'LIVE_RESOURCE_RESOLVER' as const,
    })),
  };
}

async function mountTaskRoute(
  request: ContractAdapter['request'],
  sessionCapabilities = ['task.read', 'task.comment'],
  transferFetch?: typeof fetch,
) {
  const currentIdentity = identity(sessionCapabilities);
  const user: SessionUser = {
    id: currentIdentity.userId,
    organizationId: currentIdentity.organizationId,
    displayName: '评论作者',
  };
  const adapter: ContractAdapter = {
    bootstrap: async () => ({ authenticated: true, user, identity: currentIdentity, csrfToken: 'csrf-token-123456789' }),
    login: async () => ({ user, identity: currentIdentity, csrfToken: 'csrf-token-123456789' }),
    logout: async () => undefined,
    rotateCsrf: async () => ({ csrfToken: 'csrf-token-123456789' }),
    rotateCsrfV2: async () => ({ csrfToken: 'csrf-token-v2-123456789' }),
    request,
  };
  const runtime = new SessionRuntime(adapter);
  runtime.queryClient.setDefaultOptions({ queries: { retry: false } });
  await runtime.bootstrap();
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/tasks/:taskId', component: TaskDetailRoute },
      { path: '/away', component: { template: '<div>离开任务详情</div>' } },
    ],
  });
  await router.push(`/tasks/${taskId}`);
  await router.isReady();
  const wrapper = mount({ template: '<RouterView />' }, {
    global: {
      plugins: [router, [VueQueryPlugin, { queryClient: runtime.queryClient }]],
      provide: {
        'session-runtime': runtime,
        [TASK_READ_API_KEY]: createTaskReadApi(runtime),
        [TASK_COMMENT_API_KEY]: createTaskCommentApi(runtime, transferFetch === undefined ? {} : { fetch: transferFetch }),
      },
    },
  });
  await flushPromises();
  return { wrapper, runtime, router };
}

function button(wrapper: ReturnType<typeof mount>, label: string) {
  const found = wrapper.findAll('button').find((candidate) => candidate.text().trim() === label);
  if (found === undefined) throw new Error(`Missing button: ${label}`);
  return found;
}

async function submitComment(wrapper: ReturnType<typeof mount>): Promise<void> {
  await wrapper.find('form.task-comments__composer').trigger('submit');
  await flushPromises();
}

describe('TaskDetailRoute task comments', () => {
  afterEach(() => {
    focusManager.setFocused(undefined);
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('reads cursor pages and renders comment bodies as plain text with redacted authors', async () => {
    const requests: ApiRequest[] = [];
    const firstBody = '<img src=x onerror=alert(1)>\n第一条';
    const { wrapper } = await mountTaskRoute(async (request) => {
      requests.push(request);
      if (request.operationId === 'getTaskV2') {
        return { status: 200, data: taskWithCommentCapability(), headers: { ETag: '"v1"' } };
      }
      if (request.operationId === 'listTaskActivityV2') return { status: 200, data: taskActivityFixture, headers: {} };
      if (request.operationId === 'listTaskCommentsV2') {
        const cursor = new URL(request.href, 'http://localhost').searchParams.get('page[after]');
        return cursor === null
          ? {
            status: 200,
            data: { data: [comment(firstCommentId, firstBody, 'REDACTED')], page: { nextCursor: 'opaque-cursor', hasNext: true } },
            headers: {},
          }
          : {
            status: 200,
            data: { data: [comment(secondCommentId, '第二条')], page: { nextCursor: null, hasNext: false } },
            headers: {},
          };
      }
      throw new Error(`Unexpected operation ${request.operationId}`);
    });

    await vi.waitFor(() => expect(wrapper.text()).toContain(firstBody));
    expect(wrapper.find('img[onerror]').exists()).toBe(false);
    expect(wrapper.text()).toContain('受限用户');
    expect(wrapper.text()).not.toContain('评论作者');
    await button(wrapper, '加载更多评论').trigger('click');
    await vi.waitFor(() => expect(wrapper.text()).toContain('第二条'));

    const commentReads = requests.filter((request) => request.operationId === 'listTaskCommentsV2');
    expect(commentReads).toHaveLength(2);
    expect(new URL(commentReads[0]!.href, 'http://localhost').searchParams.get('page[size]')).toBe('20');
    expect(new URL(commentReads[0]!.href, 'http://localhost').searchParams.get('sort')).toBe('-createdAt,-id');
    expect(new URL(commentReads[1]!.href, 'http://localhost').searchParams.get('page[after]')).toBe('opaque-cursor');
  });

  it('requires explicit confirmation and refreshes detail, comments, and activity after one publish', async () => {
    const requests: ApiRequest[] = [];
    const body = '原文 <b>保留为文本</b>\n第二行';
    const published = commentWithAttachments(firstCommentId, body, [{ fileId: firstFileId, status: 'AVAILABLE' }]);
    const updatedActivity = {
      ...taskActivityFixture,
      data: [{ ...taskActivityFixture.data[0]!, action: 'TASK_UPDATED', note: '评论已新增' }],
    };
    let detailReads = 0;
    let commentReads = 0;
    let activityReads = 0;
    const { wrapper } = await mountTaskRoute(async (request) => {
      requests.push(request);
      if (request.operationId === 'getTaskV2') {
        detailReads += 1;
        return { status: 200, data: taskWithCommentCapability(), headers: { ETag: detailReads === 1 ? '"v1"' : '"v2"' } };
      }
      if (request.operationId === 'listTaskCommentsV2') {
        commentReads += 1;
        return { status: 200, data: { data: commentReads === 1 ? [] : [published], page: { nextCursor: null, hasNext: false } }, headers: {} };
      }
      if (request.operationId === 'listTaskActivityV2') {
        activityReads += 1;
        return { status: 200, data: activityReads === 1 ? { data: [], page: { nextCursor: null, hasNext: false } } : updatedActivity, headers: {} };
      }
      if (request.operationId === 'createTaskCommentV2') {
        return { status: 201, data: published, headers: { ETag: '"v2"' } };
      }
      throw new Error(`Unexpected operation ${request.operationId}`);
    });

    await vi.waitFor(() => expect(wrapper.find('[aria-label="评论正文"]').exists()).toBe(true));
    const editor = wrapper.get('[aria-label="评论正文"]');
    await wrapper.get('[aria-label="评论附件文件 ID"]').setValue(firstFileId);
    await editor.setValue(body);
    await submitComment(wrapper);
    expect(requests.filter((request) => request.operationId === 'createTaskCommentV2')).toHaveLength(0);
    await submitComment(wrapper);
    await vi.waitFor(() => expect(wrapper.text()).toContain('评论发布已确认'));

    const writes = requests.filter((request) => request.operationId === 'createTaskCommentV2');
    expect(writes).toHaveLength(1);
    expect(writes[0]).toMatchObject({ method: 'POST', etag: '"v1"', requiresCsrf: true });
    expect(typeof writes[0]?.body === 'string' ? JSON.parse(writes[0].body) : writes[0]?.body).toEqual({ body, fileIds: [firstFileId] });
    expect(writes[0]?.headers?.['Idempotency-Key']).toBeTruthy();
    await vi.waitFor(() => expect(wrapper.text()).toContain('TASK_UPDATED'));
    expect(wrapper.text()).toContain(body);
    expect(wrapper.find('b').exists()).toBe(false);
    expect(detailReads).toBe(2);
    expect(commentReads).toBe(2);
    expect(activityReads).toBe(2);
    expect(wrapper.text()).toContain(firstFileId);
  });

  it('downloads only a server-projected AVAILABLE attachment through a fresh Files intent', async () => {
    const requests: ApiRequest[] = [];
    const transferFetch = vi.fn(async () => new Response('file-bytes', { status: 200 }));
    vi.spyOn(window.HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    vi.spyOn(window.URL, 'createObjectURL').mockReturnValue('blob:task-comment-attachment');
    const projected = commentWithAttachments(secondCommentId, '带附件的评论', [
      { fileId: firstFileId, status: 'AVAILABLE' },
      { fileId: secondFileId, status: 'SCANNING' },
    ]);
    const { wrapper } = await mountTaskRoute(async (request) => {
      requests.push(request);
      if (request.operationId === 'getTaskV2') return { status: 200, data: taskWithCommentCapability(), headers: { ETag: '"v1"' } };
      if (request.operationId === 'listTaskActivityV2') return { status: 200, data: taskActivityFixture, headers: {} };
      if (request.operationId === 'listTaskCommentsV2') return { status: 200, data: { data: [projected], page: { nextCursor: null, hasNext: false } }, headers: {} };
      if (request.operationId === 'createFileDownloadIntentV2') return {
        status: 200,
        data: {
          file: { id: firstFileId, version: 1, status: 'AVAILABLE', updatedAt: '2026-12-15T00:00:00.000Z' },
          href: `/api/v2/files/${firstFileId}`,
          transfer: {
            kind: 'HTTP_GET', method: 'GET', locator: 'https://files.example.test/signed/task-comment',
            expiresAt: '2099-01-01T00:00:00.000Z', headers: { 'X-Provider-Signature': 'signed' },
          },
        },
        headers: {},
      };
      throw new Error(`Unexpected operation ${request.operationId}`);
    }, ['task.read', 'task.comment'], transferFetch as typeof fetch);

    await vi.waitFor(() => expect(wrapper.text()).toContain('带附件的评论'));
    expect(wrapper.text()).toContain(`${firstFileId} · AVAILABLE`);
    expect(wrapper.text()).toContain(`${secondFileId} · SCANNING`);
    expect(wrapper.findAll('button').filter((candidate) => candidate.text().trim() === '下载附件')).toHaveLength(1);

    await button(wrapper, '下载附件').trigger('click');
    await vi.waitFor(() => expect(requests.some((request) => request.operationId === 'createFileDownloadIntentV2')).toBe(true));
    await vi.waitFor(() => expect(transferFetch).toHaveBeenCalledOnce());
    await vi.waitFor(() => expect(wrapper.text()).toContain('附件下载已开始。'));
    const intentRequest = requests.find((request) => request.operationId === 'createFileDownloadIntentV2');
    expect(intentRequest?.method).toBe('POST');
    expect(new URL(intentRequest?.href ?? '', 'http://localhost').pathname).toBe(`/api/v2/files/${firstFileId}/download-intents`);
    expect(intentRequest?.requiresCsrf).toBe(true);
    expect(transferFetch).toHaveBeenCalledWith('https://files.example.test/signed/task-comment', {
      method: 'GET', credentials: 'omit', referrerPolicy: 'no-referrer',
      headers: { 'X-Provider-Signature': 'signed' },
    });
  });

  it.each(['task navigation', 'session rotation'] as const)(
    'drops a completed attachment blob after %s before creating a download',
    async (transition) => {
      const requests: ApiRequest[] = [];
      const blobRead = deferred<Blob>();
      const transferResponse = new Response('file-bytes', { status: 200 });
      const blobSpy = vi.spyOn(transferResponse, 'blob').mockReturnValue(blobRead.promise);
      const transferFetch = vi.fn(async () => transferResponse);
      const createObjectUrl = vi.spyOn(window.URL, 'createObjectURL').mockReturnValue('blob:stale-task-comment');
      const click = vi.spyOn(window.HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
      const projected = commentWithAttachments(secondCommentId, '切换前的附件评论', [
        { fileId: firstFileId, status: 'AVAILABLE' },
      ]);
      let commentReads = 0;
      const { wrapper, router, runtime } = await mountTaskRoute(async (request) => {
        requests.push(request);
        if (request.operationId === 'getTaskV2') {
          return { status: 200, data: taskWithCommentCapability(), headers: { ETag: '"v1"' } };
        }
        if (request.operationId === 'listTaskActivityV2') return { status: 200, data: taskActivityFixture, headers: {} };
        if (request.operationId === 'listTaskCommentsV2') {
          commentReads += 1;
          return {
            status: 200,
            data: { data: commentReads === 1 ? [projected] : [], page: { nextCursor: null, hasNext: false } },
            headers: {},
          };
        }
        if (request.operationId === 'createFileDownloadIntentV2') return {
          status: 200,
          data: {
            file: { id: firstFileId, version: 1, status: 'AVAILABLE', updatedAt: '2026-12-15T00:00:00.000Z' },
            href: `/api/v2/files/${firstFileId}`,
            transfer: {
              kind: 'HTTP_GET', method: 'GET', locator: 'https://files.example.test/signed/task-comment',
              expiresAt: '2099-01-01T00:00:00.000Z', headers: { 'X-Provider-Signature': 'signed' },
            },
          },
          headers: {},
        };
        throw new Error(`Unexpected operation ${request.operationId}`);
      }, ['task.read', 'task.comment'], transferFetch as typeof fetch);

      await vi.waitFor(() => expect(wrapper.text()).toContain('切换前的附件评论'));
      await button(wrapper, '下载附件').trigger('click');
      await vi.waitFor(() => expect(blobSpy).toHaveBeenCalledOnce());

      if (transition === 'task navigation') {
        await router.push(`/tasks/${otherTaskId}`);
        await vi.waitFor(() => expect(router.currentRoute.value.params.taskId).toBe(otherTaskId));
      } else {
        await runtime.logout();
        await runtime.login({ email: 'comment-user@example.test', password: 'synthetic-password' });
      }
      blobRead.resolve(new Blob(['file-bytes']));
      await flushPromises();

      expect(createObjectUrl).not.toHaveBeenCalled();
      expect(click).not.toHaveBeenCalled();
      expect(wrapper.text()).not.toContain('附件下载已开始。');
      expect(requests.filter((request) => request.operationId === 'createFileDownloadIntentV2')).toHaveLength(1);
    },
  );

  it('reconfirms an attachment detach after 412 with the same target and reason and the new task ETag', async () => {
    const requests: ApiRequest[] = [];
    const detachWrites: ApiRequest[] = [];
    const visibleComment = commentWithAttachments(secondCommentId, '需解除的评论', [{ fileId: firstFileId, status: 'AVAILABLE' }]);
    const detachedComment = { ...visibleComment, attachments: [], version: 2 };
    let detailReads = 0;
    let commentReads = 0;
    let activityReads = 0;
    const { wrapper } = await mountTaskRoute(async (request) => {
      requests.push(request);
      if (request.operationId === 'getTaskV2') {
        detailReads += 1;
        return {
          status: 200,
          data: taskWithCommentCapability(['task.comment', 'task.detachCommentAttachment'], taskId),
          headers: { ETag: detailReads === 1 ? '"v1"' : '"v2"' },
        };
      }
      if (request.operationId === 'listTaskActivityV2') {
        activityReads += 1;
        return { status: 200, data: taskActivityFixture, headers: {} };
      }
      if (request.operationId === 'listTaskCommentsV2') {
        commentReads += 1;
        return { status: 200, data: { data: [detachWrites.length >= 2 ? detachedComment : visibleComment], page: { nextCursor: null, hasNext: false } }, headers: {} };
      }
      if (request.operationId === 'detachTaskCommentAttachmentV2') {
        detachWrites.push(request);
        if (detachWrites.length === 1) throw apiProblem(412, 'PRECONDITION_FAILED');
        return { status: 200, data: detachedComment, headers: { ETag: '"v3"' } };
      }
      throw new Error(`Unexpected operation ${request.operationId}`);
    });

    await vi.waitFor(() => expect(wrapper.text()).toContain('需解除的评论'));
    await button(wrapper, '解除关联').trigger('click');
    await wrapper.get('[aria-label="解除附件关联原因"]').setValue('确认解除原因');
    const submitDetach = async () => {
      const form = wrapper.findAll('form').find((candidate) => candidate.find('[aria-label="解除附件关联原因"]').exists());
      if (form === undefined) throw new Error('Missing attachment detach confirmation form.');
      await form.trigger('submit');
      await flushPromises();
    };
    await submitDetach();
    expect(detachWrites).toHaveLength(0);
    await submitDetach();
    await vi.waitFor(() => expect(detachWrites).toHaveLength(1));
    await vi.waitFor(() => expect(detailReads).toBeGreaterThan(1));
    expect(detachWrites[0]?.method).toBe('DELETE');
    expect(detachWrites[0]?.etag).toBe('"v1"');
    expect(detachWrites[0]?.requiresCsrf).toBe(true);
    expect(new URL(detachWrites[0]?.href ?? '', 'http://localhost').pathname)
      .toBe(`/api/v2/tasks/${taskId}/comments/${secondCommentId}/attachments/${firstFileId}`);
    expect(typeof detachWrites[0]?.body === 'string' ? JSON.parse(detachWrites[0].body) : detachWrites[0]?.body)
      .toEqual({ reason: '确认解除原因' });
    expect(wrapper.findAll('button').some((candidate) => candidate.text().trim() === '确认解除附件关联')).toBe(false);

    await submitDetach();
    expect(detachWrites).toHaveLength(1);
    await vi.waitFor(() => expect(commentReads).toBe(2));
    await submitDetach();
    await vi.waitFor(() => expect(detachWrites).toHaveLength(2));
    expect(detachWrites[1]?.method).toBe('DELETE');
    expect(detachWrites[1]?.etag).toBe('"v2"');
    expect(detachWrites[1]?.requiresCsrf).toBe(true);
    expect(new URL(detachWrites[1]?.href ?? '', 'http://localhost').pathname)
      .toBe(`/api/v2/tasks/${taskId}/comments/${secondCommentId}/attachments/${firstFileId}`);
    expect(typeof detachWrites[1]?.body === 'string' ? JSON.parse(detachWrites[1].body) : detachWrites[1]?.body)
      .toEqual({ reason: '确认解除原因' });
    expect(detachWrites[1]?.idempotencyKey).not.toBe(detachWrites[0]?.idempotencyKey);
    await vi.waitFor(() => expect(commentReads).toBe(3));
    await vi.waitFor(() => expect(activityReads).toBe(3));
    await vi.waitFor(() => expect(wrapper.text()).toContain('附件关联已解除，任务详情、评论和活动已重新读取'));
    expect(wrapper.text()).not.toContain(firstFileId);
    expect(wrapper.text()).not.toContain('解除关联');
  });

  it.each([409, 412])('clears a detach draft when the fresh comment projection removes its target (%i)', async (status) => {
    const requests: ApiRequest[] = [];
    const writes: ApiRequest[] = [];
    let detailReads = 0;
    let commentReads = 0;
    const visibleComment = commentWithAttachments(secondCommentId, '冲突前的评论', [
      { fileId: firstFileId, status: 'AVAILABLE' },
    ]);
    const { wrapper } = await mountTaskRoute(async (request) => {
      requests.push(request);
      if (request.operationId === 'getTaskV2') {
        detailReads += 1;
        return {
          status: 200,
          data: taskWithCommentCapability(['task.comment', 'task.detachCommentAttachment'], taskId),
          headers: { ETag: detailReads === 1 ? '"v1"' : '"v2"' },
        };
      }
      if (request.operationId === 'listTaskActivityV2') return { status: 200, data: taskActivityFixture, headers: {} };
      if (request.operationId === 'listTaskCommentsV2') {
        commentReads += 1;
        return {
          status: 200,
          data: { data: commentReads === 1 ? [visibleComment] : [], page: { nextCursor: null, hasNext: false } },
          headers: {},
        };
      }
      if (request.operationId === 'detachTaskCommentAttachmentV2') {
        writes.push(request);
        throw apiProblem(status, status === 409 ? 'CONFLICT' : 'PRECONDITION_FAILED');
      }
      throw new Error(`Unexpected operation ${request.operationId}`);
    });

    await vi.waitFor(() => expect(wrapper.text()).toContain('冲突前的评论'));
    await button(wrapper, '解除关联').trigger('click');
    await wrapper.get('[aria-label="解除附件关联原因"]').setValue('冲突后的原因不得复用');
    const confirmDetach = async () => {
      const form = wrapper.findAll('form').find((candidate) => candidate.find('[aria-label="解除附件关联原因"]').exists());
      if (form === undefined) throw new Error('Missing attachment detach confirmation form.');
      await form.trigger('submit');
      await flushPromises();
    };
    await confirmDetach();
    await confirmDetach();
    await vi.waitFor(() => expect(writes).toHaveLength(1));
    await vi.waitFor(() => expect(commentReads).toBe(2));

    expect(detailReads).toBeGreaterThan(1);
    expect(wrapper.find('[aria-label="解除附件关联原因"]').exists()).toBe(false);
    expect(wrapper.text()).not.toContain(firstFileId);
    expect(wrapper.text()).toContain('已清除解绑草稿');
    expect(writes).toHaveLength(1);
    expect(requests.filter((request) => request.method === 'DELETE')).toHaveLength(1);
  });

  it.each([409, 412])('does not accept a focus comments read started before detach conflict (%i)', async (status) => {
    const requests: ApiRequest[] = [];
    const writes: ApiRequest[] = [];
    const staleCommentsRead = deferred<{
      status: number;
      data: { data: ReturnType<typeof commentWithAttachments>[]; page: { nextCursor: null; hasNext: false } };
      headers: Record<string, string>;
    }>();
    const freshDetailRead = deferred<{
      status: number;
      data: ReturnType<typeof taskWithCommentCapability>;
      headers: Record<string, string>;
    }>();
    const freshCommentsRead = deferred<{
      status: number;
      data: { data: ReturnType<typeof commentWithAttachments>[]; page: { nextCursor: null; hasNext: false } };
      headers: Record<string, string>;
    }>();
    const visibleComment = commentWithAttachments(secondCommentId, '冲突前附件评论', [
      { fileId: firstFileId, status: 'AVAILABLE' },
    ]);
    const currentComment = commentWithAttachments(secondCommentId, '冲突后现权评论', []);
    let detailReads = 0;
    let commentReads = 0;
    const { wrapper } = await mountTaskRoute(async (request) => {
      requests.push(request);
      if (request.operationId === 'getTaskV2') {
        detailReads += 1;
        if (detailReads === 3) return freshDetailRead.promise;
        return {
          status: 200,
          data: taskWithCommentCapability(['task.comment', 'task.detachCommentAttachment'], taskId),
          headers: { ETag: '"v1"' },
        };
      }
      if (request.operationId === 'listTaskActivityV2') return { status: 200, data: taskActivityFixture, headers: {} };
      if (request.operationId === 'listTaskCommentsV2') {
        commentReads += 1;
        if (commentReads === 1) return {
          status: 200,
          data: { data: [visibleComment], page: { nextCursor: null, hasNext: false } },
          headers: {},
        };
        if (commentReads === 2) return staleCommentsRead.promise;
        if (commentReads === 3) return freshCommentsRead.promise;
      }
      if (request.operationId === 'detachTaskCommentAttachmentV2') {
        writes.push(request);
        throw apiProblem(status, status === 409 ? 'CONFLICT' : 'PRECONDITION_FAILED');
      }
      throw new Error(`Unexpected operation ${request.operationId}`);
    });

    await vi.waitFor(() => expect(wrapper.text()).toContain('冲突前附件评论'));
    await button(wrapper, '解除关联').trigger('click');
    await wrapper.get('[aria-label="解除附件关联原因"]').setValue('并发冲突后不可沿用');
    const submitDetach = async () => {
      const form = wrapper.findAll('form').find((candidate) => candidate.find('[aria-label="解除附件关联原因"]').exists());
      if (form === undefined) throw new Error('Missing attachment detach confirmation form.');
      await form.trigger('submit');
      await flushPromises();
    };
    const expectOldAttachmentActionsHidden = () => {
      expect(wrapper.text()).not.toContain(firstFileId);
      expect(wrapper.find('[aria-label="解除附件关联原因"]').exists()).toBe(false);
      for (const label of ['下载附件', '解除关联']) {
        expect(wrapper.findAll('button').filter((candidate) => candidate.text().trim() === label)).toHaveLength(0);
      }
    };
    focusManager.setFocused(false);
    focusManager.setFocused(true);
    await vi.waitFor(() => expect(commentReads).toBe(2));
    await vi.waitFor(() => expect(detailReads).toBe(2));
    await submitDetach();
    await submitDetach();
    await vi.waitFor(() => expect(writes).toHaveLength(1));
    await vi.waitFor(() => expect(detailReads).toBe(3));
    expectOldAttachmentActionsHidden();

    staleCommentsRead.resolve({
      status: 200,
      data: { data: [visibleComment], page: { nextCursor: null, hasNext: false } },
      headers: {},
    });
    await flushPromises();
    expectOldAttachmentActionsHidden();
    expect(writes).toHaveLength(1);
    expect(requests.filter((request) => request.method === 'DELETE')).toHaveLength(1);

    freshDetailRead.resolve({
      status: 200,
      data: taskWithCommentCapability(['task.comment', 'task.detachCommentAttachment'], taskId),
      headers: { ETag: '"v2"' },
    });
    await vi.waitFor(() => expect(commentReads).toBe(3));
    expectOldAttachmentActionsHidden();

    freshCommentsRead.resolve({
      status: 200,
      data: { data: [currentComment], page: { nextCursor: null, hasNext: false } },
      headers: {},
    });
    await vi.waitFor(() => expect(wrapper.text()).toContain('附件已不在当前评论投影中，已清除解绑草稿。'));
    expect(wrapper.text()).toContain('冲突后现权评论');
    expectOldAttachmentActionsHidden();
    expect(writes).toHaveLength(1);
    expect(requests.filter((request) => request.method === 'DELETE')).toHaveLength(1);
  });

  it.each([409, 412])('ignores a pre-conflict comments 403 and keeps the detach draft for explicit reconfirmation (%i)', async (status) => {
    const requests: ApiRequest[] = [];
    const writes: ApiRequest[] = [];
    const staleCommentsRead = deferred<{
      status: number;
      data: { data: ReturnType<typeof commentWithAttachments>[]; page: { nextCursor: null; hasNext: false } };
      headers: Record<string, string>;
    }>();
    const freshDetailRead = deferred<{
      status: number;
      data: ReturnType<typeof taskWithCommentCapability>;
      headers: Record<string, string>;
    }>();
    const freshCommentsRead = deferred<{
      status: number;
      data: { data: ReturnType<typeof commentWithAttachments>[]; page: { nextCursor: null; hasNext: false } };
      headers: Record<string, string>;
    }>();
    const visibleComment = commentWithAttachments(secondCommentId, '仍可解绑的现权评论', [
      { fileId: firstFileId, status: 'AVAILABLE' },
    ]);
    let detailReads = 0;
    let commentReads = 0;
    const { wrapper } = await mountTaskRoute(async (request) => {
      requests.push(request);
      if (request.operationId === 'getTaskV2') {
        detailReads += 1;
        if (detailReads === 3) return freshDetailRead.promise;
        return {
          status: 200,
          data: taskWithCommentCapability(['task.comment', 'task.detachCommentAttachment'], taskId),
          headers: { ETag: detailReads < 3 ? '"v1"' : '"v3"' },
        };
      }
      if (request.operationId === 'listTaskActivityV2') return { status: 200, data: taskActivityFixture, headers: {} };
      if (request.operationId === 'listTaskCommentsV2') {
        commentReads += 1;
        if (commentReads === 1) return {
          status: 200,
          data: { data: [visibleComment], page: { nextCursor: null, hasNext: false } },
          headers: {},
        };
        if (commentReads === 2) return staleCommentsRead.promise;
        if (commentReads === 3) return freshCommentsRead.promise;
        return {
          status: 200,
          data: { data: [visibleComment], page: { nextCursor: null, hasNext: false } },
          headers: {},
        };
      }
      if (request.operationId === 'detachTaskCommentAttachmentV2') {
        writes.push(request);
        if (writes.length === 1) throw apiProblem(status, status === 409 ? 'CONFLICT' : 'PRECONDITION_FAILED');
        return { status: 200, data: visibleComment, headers: { ETag: '"v3"' } };
      }
      throw new Error(`Unexpected operation ${request.operationId}`);
    });

    await vi.waitFor(() => expect(wrapper.text()).toContain('仍可解绑的现权评论'));
    await button(wrapper, '解除关联').trigger('click');
    await wrapper.get('[aria-label="解除附件关联原因"]').setValue('并发冲突后保留的原因');
    const submitDetach = async () => {
      const form = wrapper.findAll('form').find((candidate) => candidate.find('[aria-label="解除附件关联原因"]').exists());
      if (form === undefined) throw new Error('Missing attachment detach confirmation form.');
      await form.trigger('submit');
      await flushPromises();
    };
    focusManager.setFocused(false);
    focusManager.setFocused(true);
    await vi.waitFor(() => expect(commentReads).toBe(2));
    await vi.waitFor(() => expect(detailReads).toBe(2));
    await submitDetach();
    await submitDetach();
    await vi.waitFor(() => expect(writes).toHaveLength(1));
    await vi.waitFor(() => expect(detailReads).toBe(3));
    expect(writes).toHaveLength(1);
    expect(wrapper.text()).not.toContain(firstFileId);
    expect(wrapper.find('[aria-label="解除附件关联原因"]').exists()).toBe(false);

    staleCommentsRead.reject(apiProblem(403, 'FORBIDDEN'));
    await flushPromises();
    expect(wrapper.text()).not.toContain('Forbidden');
    expect(wrapper.text()).not.toContain('comment-403');
    expect(writes).toHaveLength(1);
    expect(requests.filter((request) => request.method === 'DELETE')).toHaveLength(1);

    freshDetailRead.resolve({
      status: 200,
      data: taskWithCommentCapability(['task.comment', 'task.detachCommentAttachment'], taskId),
      headers: { ETag: '"v2"' },
    });
    await vi.waitFor(() => expect(commentReads).toBe(3));
    expect(wrapper.text()).not.toContain(firstFileId);
    expect(wrapper.find('[aria-label="解除附件关联原因"]').exists()).toBe(false);

    freshCommentsRead.resolve({
      status: 200,
      data: { data: [visibleComment], page: { nextCursor: null, hasNext: false } },
      headers: {},
    });
    await vi.waitFor(() => expect(wrapper.text()).toContain('仍可解绑的现权评论'));
    const reasonInput = wrapper.get('[aria-label="解除附件关联原因"]');
    expect((reasonInput.element as HTMLTextAreaElement).value).toBe('并发冲突后保留的原因');
    expect(wrapper.text()).not.toContain('Forbidden');
    expect(wrapper.text()).not.toContain('comment-403');
    expect(writes).toHaveLength(1);

    await submitDetach();
    expect(writes).toHaveLength(1);
    await submitDetach();
    await vi.waitFor(() => expect(writes).toHaveLength(2));
    expect(writes[1]?.method).toBe('DELETE');
    expect(writes[1]?.etag).toBe('"v2"');
    expect(typeof writes[1]?.body === 'string' ? JSON.parse(writes[1].body) : writes[1]?.body)
      .toEqual({ reason: '并发冲突后保留的原因' });
    expect(requests.filter((request) => request.method === 'DELETE')).toHaveLength(2);
  });

  it.each([409, 412])('does not refetch comments on focus while waiting for the conflict detail (%i)', async (status) => {
    const requests: ApiRequest[] = [];
    const writes: ApiRequest[] = [];
    const freshDetailRead = deferred<{
      status: number;
      data: ReturnType<typeof taskWithCommentCapability>;
      headers: Record<string, string>;
    }>();
    const freshCommentsRead = deferred<{
      status: number;
      data: { data: ReturnType<typeof commentWithAttachments>[]; page: { nextCursor: null; hasNext: false } };
      headers: Record<string, string>;
    }>();
    const visibleComment = commentWithAttachments(secondCommentId, '获焦等待期间仍可解绑的评论', [
      { fileId: firstFileId, status: 'AVAILABLE' },
    ]);
    let detailReads = 0;
    let commentReads = 0;
    let freshDetailResolved = false;
    const { wrapper } = await mountTaskRoute(async (request) => {
      requests.push(request);
      if (request.operationId === 'getTaskV2') {
        detailReads += 1;
        if (detailReads === 2) return freshDetailRead.promise;
        return {
          status: 200,
          data: taskWithCommentCapability(['task.comment', 'task.detachCommentAttachment'], taskId),
          headers: { ETag: detailReads === 1 ? '"v1"' : '"v3"' },
        };
      }
      if (request.operationId === 'listTaskActivityV2') return { status: 200, data: taskActivityFixture, headers: {} };
      if (request.operationId === 'listTaskCommentsV2') {
        commentReads += 1;
        if (commentReads === 1) return {
          status: 200,
          data: { data: [visibleComment], page: { nextCursor: null, hasNext: false } },
          headers: {},
        };
        if (!freshDetailResolved) throw apiProblem(403, 'FORBIDDEN');
        return freshCommentsRead.promise;
      }
      if (request.operationId === 'detachTaskCommentAttachmentV2') {
        writes.push(request);
        if (writes.length === 1) throw apiProblem(status, status === 409 ? 'CONFLICT' : 'PRECONDITION_FAILED');
        return { status: 200, data: visibleComment, headers: { ETag: '"v3"' } };
      }
      throw new Error(`Unexpected operation ${request.operationId}`);
    });

    await vi.waitFor(() => expect(wrapper.text()).toContain('获焦等待期间仍可解绑的评论'));
    await button(wrapper, '解除关联').trigger('click');
    await wrapper.get('[aria-label="解除附件关联原因"]').setValue('获焦期间保留的原因');
    const submitDetach = async () => {
      const form = wrapper.findAll('form').find((candidate) => candidate.find('[aria-label="解除附件关联原因"]').exists());
      if (form === undefined) throw new Error('Missing attachment detach confirmation form.');
      await form.trigger('submit');
      await flushPromises();
    };
    await submitDetach();
    await submitDetach();
    await vi.waitFor(() => expect(writes).toHaveLength(1));
    await vi.waitFor(() => expect(detailReads).toBe(2));

    focusManager.setFocused(false);
    focusManager.setFocused(true);
    await flushPromises();
    await new Promise((resolve) => setTimeout(resolve, 0));
    await flushPromises();
    expect(commentReads).toBe(1);
    expect(wrapper.text()).not.toContain('Forbidden');
    expect(wrapper.text()).not.toContain('comment-403');
    expect(wrapper.text()).toContain('任务版本已变化；正在刷新详情。检查后请显式重新确认原附件和原因。');
    expect(wrapper.text()).not.toContain(firstFileId);
    expect(wrapper.find('[aria-label="解除附件关联原因"]').exists()).toBe(false);
    expect(writes).toHaveLength(1);
    expect(requests.filter((request) => request.method === 'DELETE')).toHaveLength(1);

    freshDetailResolved = true;
    freshDetailRead.resolve({
      status: 200,
      data: taskWithCommentCapability(['task.comment', 'task.detachCommentAttachment'], taskId),
      headers: { ETag: '"v2"' },
    });
    await vi.waitFor(() => expect(commentReads).toBe(2));
    expect(wrapper.text()).not.toContain(firstFileId);

    freshCommentsRead.resolve({
      status: 200,
      data: { data: [visibleComment], page: { nextCursor: null, hasNext: false } },
      headers: {},
    });
    await vi.waitFor(() => expect(wrapper.text()).toContain('获焦等待期间仍可解绑的评论'));
    expect((wrapper.get('[aria-label="解除附件关联原因"]').element as HTMLTextAreaElement).value)
      .toBe('获焦期间保留的原因');
    await submitDetach();
    expect(writes).toHaveLength(1);
    await submitDetach();
    await vi.waitFor(() => expect(writes).toHaveLength(2));
    expect(writes[1]?.etag).toBe('"v2"');
    expect(typeof writes[1]?.body === 'string' ? JSON.parse(writes[1].body) : writes[1]?.body)
      .toEqual({ reason: '获焦期间保留的原因' });
    expect(requests.filter((request) => request.method === 'DELETE')).toHaveLength(2);
  });

  it.each([409, 412])('waits for the fresh detail before a manual comments retry after detach conflict (%i)', async (status) => {
    const requests: ApiRequest[] = [];
    const writes: ApiRequest[] = [];
    const freshDetailRead = deferred<{
      status: number;
      data: ReturnType<typeof taskWithCommentCapability>;
      headers: Record<string, string>;
    }>();
    const freshCommentsRead = deferred<{
      status: number;
      data: { data: ReturnType<typeof commentWithAttachments>[]; page: { nextCursor: null; hasNext: false } };
      headers: Record<string, string>;
    }>();
    const visibleComment = commentWithAttachments(secondCommentId, '详情刷新后仍可解绑的评论', [
      { fileId: firstFileId, status: 'AVAILABLE' },
    ]);
    let detailReads = 0;
    let commentReads = 0;
    let freshDetailResolved = false;
    const { wrapper } = await mountTaskRoute(async (request) => {
      requests.push(request);
      if (request.operationId === 'getTaskV2') {
        detailReads += 1;
        if (detailReads === 2) return freshDetailRead.promise;
        return {
          status: 200,
          data: taskWithCommentCapability(['task.comment', 'task.detachCommentAttachment'], taskId),
          headers: { ETag: detailReads === 1 ? '"v1"' : '"v3"' },
        };
      }
      if (request.operationId === 'listTaskActivityV2') return { status: 200, data: taskActivityFixture, headers: {} };
      if (request.operationId === 'listTaskCommentsV2') {
        commentReads += 1;
        if (commentReads === 1) return {
          status: 200,
          data: { data: [visibleComment], page: { nextCursor: null, hasNext: false } },
          headers: {},
        };
        if (!freshDetailResolved) throw apiProblem(403, 'FORBIDDEN');
        return freshCommentsRead.promise;
      }
      if (request.operationId === 'detachTaskCommentAttachmentV2') {
        writes.push(request);
        if (writes.length === 1) throw apiProblem(status, status === 409 ? 'CONFLICT' : 'PRECONDITION_FAILED');
        return { status: 200, data: visibleComment, headers: { ETag: '"v3"' } };
      }
      throw new Error(`Unexpected operation ${request.operationId}`);
    });

    await vi.waitFor(() => expect(wrapper.text()).toContain('详情刷新后仍可解绑的评论'));
    await button(wrapper, '解除关联').trigger('click');
    await wrapper.get('[aria-label="解除附件关联原因"]').setValue('详情刷新期间保留的原因');
    const submitDetach = async () => {
      const form = wrapper.findAll('form').find((candidate) => candidate.find('[aria-label="解除附件关联原因"]').exists());
      if (form === undefined) throw new Error('Missing attachment detach confirmation form.');
      await form.trigger('submit');
      await flushPromises();
    };
    await submitDetach();
    await submitDetach();
    await vi.waitFor(() => expect(writes).toHaveLength(1));
    await vi.waitFor(() => expect(detailReads).toBe(2));

    expect(wrapper.findAll('button').some((candidate) => candidate.text().includes('重试读取评论'))).toBe(false);
    expect(commentReads).toBe(1);
    expect(wrapper.text()).not.toContain('Forbidden');
    expect(writes).toHaveLength(1);

    freshDetailResolved = true;
    freshDetailRead.resolve({
      status: 200,
      data: taskWithCommentCapability(['task.comment', 'task.detachCommentAttachment'], taskId),
      headers: { ETag: '"v2"' },
    });
    await vi.waitFor(() => expect(commentReads).toBe(2));
    expect(wrapper.text()).not.toContain(firstFileId);
    expect(wrapper.find('[aria-label="解除附件关联原因"]').exists()).toBe(false);

    freshCommentsRead.resolve({
      status: 200,
      data: { data: [visibleComment], page: { nextCursor: null, hasNext: false } },
      headers: {},
    });
    await vi.waitFor(() => expect(wrapper.find('[aria-label="解除附件关联原因"]').exists()).toBe(true));
    expect((wrapper.get('[aria-label="解除附件关联原因"]').element as HTMLTextAreaElement).value)
      .toBe('详情刷新期间保留的原因');
    expect(wrapper.text()).not.toContain('Forbidden');
    expect(writes).toHaveLength(1);
    expect(requests.filter((request) => request.method === 'DELETE')).toHaveLength(1);

    await submitDetach();
    expect(writes).toHaveLength(1);
    await submitDetach();
    await vi.waitFor(() => expect(writes).toHaveLength(2));
    expect(writes[1]?.etag).toBe('"v2"');
    expect(typeof writes[1]?.body === 'string' ? JSON.parse(writes[1].body) : writes[1]?.body)
      .toEqual({ reason: '详情刷新期间保留的原因' });
  });

  it.each([409, 412])('ignores a manual comments retry error that becomes stale during detach conflict (%i)', async (status) => {
    const requests: ApiRequest[] = [];
    const writes: ApiRequest[] = [];
    const staleRetryRead = deferred<{
      status: number;
      data: { data: ReturnType<typeof commentWithAttachments>[]; page: { nextCursor: null; hasNext: false } };
      headers: Record<string, string>;
    }>();
    const freshDetailRead = deferred<{
      status: number;
      data: ReturnType<typeof taskWithCommentCapability>;
      headers: Record<string, string>;
    }>();
    const visibleComment = commentWithAttachments(secondCommentId, '仍可解绑的现权评论', [
      { fileId: firstFileId, status: 'AVAILABLE' },
    ]);
    let detailReads = 0;
    let commentReads = 0;
    let detachConflictStarted = false;
    let conflictDetailReadStarted = false;
    const { wrapper } = await mountTaskRoute(async (request) => {
      requests.push(request);
      if (request.operationId === 'getTaskV2') {
        detailReads += 1;
        if (detachConflictStarted && !conflictDetailReadStarted) {
          conflictDetailReadStarted = true;
          return freshDetailRead.promise;
        }
        return {
          status: 200,
          data: taskWithCommentCapability(['task.comment', 'task.detachCommentAttachment'], taskId),
          headers: { ETag: detailReads === 1 ? '"v1"' : '"v3"' },
        };
      }
      if (request.operationId === 'listTaskActivityV2') return { status: 200, data: taskActivityFixture, headers: {} };
      if (request.operationId === 'listTaskCommentsV2') {
        commentReads += 1;
        if (commentReads === 1) return {
          status: 200,
          data: { data: [visibleComment], page: { nextCursor: null, hasNext: false } },
          headers: {},
        };
        if (commentReads === 2) throw apiProblem(503, 'SERVICE_UNAVAILABLE');
        if (commentReads === 3) return staleRetryRead.promise;
        return {
          status: 200,
          data: { data: [visibleComment], page: { nextCursor: null, hasNext: false } },
          headers: {},
        };
      }
      if (request.operationId === 'detachTaskCommentAttachmentV2') {
        writes.push(request);
        if (writes.length === 1) {
          detachConflictStarted = true;
          throw apiProblem(status, status === 409 ? 'CONFLICT' : 'PRECONDITION_FAILED');
        }
        return { status: 200, data: visibleComment, headers: { ETag: '"v3"' } };
      }
      throw new Error(`Unexpected operation ${request.operationId}`);
    });

    await vi.waitFor(() => expect(wrapper.text()).toContain('仍可解绑的现权评论'));
    focusManager.setFocused(false);
    focusManager.setFocused(true);
    await vi.waitFor(() => expect(commentReads).toBe(2));
    await vi.waitFor(() => expect(button(wrapper, '重试读取评论').exists()).toBe(true));
    await button(wrapper, '重试读取评论').trigger('click');
    await vi.waitFor(() => expect(commentReads).toBe(3));

    await button(wrapper, '解除关联').trigger('click');
    await wrapper.get('[aria-label="解除附件关联原因"]').setValue('迟到重试后保留的原因');
    const submitDetach = async () => {
      const form = wrapper.findAll('form').find((candidate) => candidate.find('[aria-label="解除附件关联原因"]').exists());
      if (form === undefined) throw new Error('Missing attachment detach confirmation form.');
      await form.trigger('submit');
      await flushPromises();
    };
    await submitDetach();
    await submitDetach();
    await vi.waitFor(() => expect(writes).toHaveLength(1));
    await vi.waitFor(() => expect(conflictDetailReadStarted).toBe(true));

    staleRetryRead.reject(apiProblem(403, 'FORBIDDEN'));
    await flushPromises();
    expect(wrapper.findAll('button').some((candidate) => candidate.text().includes('重试读取评论'))).toBe(false);
    await new Promise((resolve) => setTimeout(resolve, 0));
    await flushPromises();
    expect(wrapper.text()).not.toContain('暂时无法连接业务服务');
    expect(wrapper.text()).not.toContain('Service unavailable');
    expect(wrapper.text()).not.toContain('Forbidden');
    expect(wrapper.text()).not.toContain('comment-403');
    expect(writes).toHaveLength(1);
    expect(requests.filter((request) => request.method === 'DELETE')).toHaveLength(1);

    freshDetailRead.resolve({
      status: 200,
      data: taskWithCommentCapability(['task.comment', 'task.detachCommentAttachment'], taskId),
      headers: { ETag: '"v2"' },
    });
    await vi.waitFor(() => expect(commentReads).toBe(4));
    await vi.waitFor(() => expect(wrapper.find('[aria-label="解除附件关联原因"]').exists()).toBe(true));
    expect((wrapper.get('[aria-label="解除附件关联原因"]').element as HTMLTextAreaElement).value)
      .toBe('迟到重试后保留的原因');
    expect(wrapper.text()).not.toContain('Service unavailable');
    expect(wrapper.text()).not.toContain('Forbidden');
    expect(writes).toHaveLength(1);

    await submitDetach();
    expect(writes).toHaveLength(1);
    await submitDetach();
    await vi.waitFor(() => expect(writes).toHaveLength(2));
    expect(writes[1]?.etag).toBe('"v2"');
    expect(typeof writes[1]?.body === 'string' ? JSON.parse(writes[1].body) : writes[1]?.body)
      .toEqual({ reason: '迟到重试后保留的原因' });
  });

  it('uses the original detach key and hides cached attachments after a hidden status 404', async () => {
    const requests: ApiRequest[] = [];
    const visibleComment = commentWithAttachments(secondCommentId, '隐藏结果前不可回填的评论', [
      { fileId: firstFileId, status: 'AVAILABLE' },
    ]);
    const currentProjection = commentWithAttachments(secondCommentId, '现权读取的评论', []);
    let deletes = 0;
    let commentReads = 0;
    const { wrapper } = await mountTaskRoute(async (request) => {
      requests.push(request);
      if (request.operationId === 'getTaskV2') {
        return {
          status: 200,
          data: taskWithCommentCapability(['task.comment', 'task.detachCommentAttachment'], taskId),
          headers: { ETag: '"v1"' },
        };
      }
      if (request.operationId === 'listTaskActivityV2') return { status: 200, data: taskActivityFixture, headers: {} };
      if (request.operationId === 'listTaskCommentsV2') {
        commentReads += 1;
        return {
          status: 200,
          data: { data: [commentReads === 1 ? visibleComment : currentProjection], page: { nextCursor: null, hasNext: false } },
          headers: {},
        };
      }
      if (request.operationId === 'detachTaskCommentAttachmentV2') {
        deletes += 1;
        return { status: 202, data: {}, headers: {} };
      }
      if (request.operationId === 'getCommandStatusV2') throw new DomainApiError({ problem: {
        type: 'urn:autoflow:problem:resource-not-found', title: 'Resource not found', status: 404,
        code: 'RESOURCE_NOT_FOUND', requestId: 'detach-hidden-status', retryable: false,
      } });
      throw new Error(`Unexpected operation ${request.operationId}`);
    });

    await vi.waitFor(() => expect(wrapper.text()).toContain('隐藏结果前不可回填的评论'));
    await button(wrapper, '解除关联').trigger('click');
    await wrapper.get('[aria-label="解除附件关联原因"]').setValue('核实附件结果');
    const submitDetach = async () => {
      const form = wrapper.findAll('form').find((candidate) => candidate.find('[aria-label="解除附件关联原因"]').exists());
      if (form === undefined) throw new Error('Missing attachment detach confirmation form.');
      await form.trigger('submit');
      await flushPromises();
    };
    await submitDetach();
    await submitDetach();
    await vi.waitFor(() => expect(button(wrapper, '查询附件解绑结果').exists()).toBe(true));
    const deleteRequest = requests.find((request) => request.operationId === 'detachTaskCommentAttachmentV2');
    await button(wrapper, '查询附件解绑结果').trigger('click');
    await vi.waitFor(() => expect(wrapper.text()).toContain('附件当前不可见'));

    const statusRequest = requests.find((request) => request.operationId === 'getCommandStatusV2');
    expect(deletes).toBe(1);
    expect(statusRequest?.idempotencyKey).toBe(deleteRequest?.idempotencyKey);
    expect(statusRequest?.headers?.['X-Command-Operation']).toBe('detachTaskCommentAttachmentV2');
    await vi.waitFor(() => expect(commentReads).toBe(2));
    expect(wrapper.text()).toContain('现权读取的评论');
    expect(wrapper.text()).not.toContain('隐藏结果前不可回填的评论');
    expect(wrapper.text()).not.toContain(firstFileId);
    expect(wrapper.find('[aria-label="解除附件关联原因"]').exists()).toBe(false);
    expect(requests.filter((request) => request.operationId === 'detachTaskCommentAttachmentV2')).toHaveLength(1);
  });

  it('keeps a hidden Files 404 attachment isolated through a failed comments read and restores only a fresh projection', async () => {
    const requests: ApiRequest[] = [];
    const createObjectUrl = vi.spyOn(window.URL, 'createObjectURL').mockReturnValue('blob:should-not-exist');
    const click = vi.spyOn(window.HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    const projected = commentWithAttachments(secondCommentId, '附件仍在评论里', [
      { fileId: firstFileId, status: 'AVAILABLE' },
    ]);
    let commentReads = 0;
    let intentReads = 0;
    const { wrapper } = await mountTaskRoute(async (request) => {
      requests.push(request);
      if (request.operationId === 'getTaskV2') return { status: 200, data: taskWithCommentCapability(), headers: { ETag: '"v1"' } };
      if (request.operationId === 'listTaskActivityV2') return { status: 200, data: taskActivityFixture, headers: {} };
      if (request.operationId === 'listTaskCommentsV2') {
        commentReads += 1;
        if (commentReads === 2) throw apiProblem(503, 'SERVICE_UNAVAILABLE');
        return { status: 200, data: { data: [projected], page: { nextCursor: null, hasNext: false } }, headers: {} };
      }
      if (request.operationId === 'createFileDownloadIntentV2') {
        intentReads += 1;
        throw apiProblem(404, 'RESOURCE_NOT_FOUND');
      }
      throw new Error(`Unexpected operation ${request.operationId}`);
    });

    await vi.waitFor(() => expect(wrapper.text()).toContain('附件仍在评论里'));
    await button(wrapper, '下载附件').trigger('click');
    await vi.waitFor(() => expect(commentReads).toBe(2));
    await vi.waitFor(() => expect(button(wrapper, '重试读取评论').exists()).toBe(true));
    expect(wrapper.text()).not.toContain(firstFileId);
    expect(wrapper.findAll('button').filter((candidate) => candidate.text().trim() === '下载附件')).toHaveLength(0);
    expect(wrapper.text()).toContain('Service unavailable');

    await button(wrapper, '重试读取评论').trigger('click');
    await vi.waitFor(() => expect(commentReads).toBe(3));
    await vi.waitFor(() => expect(wrapper.text()).toContain(`${firstFileId} · AVAILABLE`));
    expect(wrapper.findAll('button').filter((candidate) => candidate.text().trim() === '下载附件')).toHaveLength(1);
    expect(intentReads).toBe(1);
    expect(createObjectUrl).not.toHaveBeenCalled();
    expect(click).not.toHaveBeenCalled();
    expect(requests.filter((request) => request.operationId === 'createTaskCommentV2')).toHaveLength(0);
  });

  it('does not let a comments read already in flight before Files 404 restore the hidden attachment', async () => {
    const requests: ApiRequest[] = [];
    const staleRead = deferred<{ data: { data: ReturnType<typeof commentWithAttachments>[]; page: { nextCursor: null; hasNext: false } }; headers: Record<string, string>; status: number }>();
    const currentRead = deferred<{ data: { data: ReturnType<typeof commentWithAttachments>[]; page: { nextCursor: null; hasNext: false } }; headers: Record<string, string>; status: number }>();
    const projected = commentWithAttachments(secondCommentId, '等待新授权投影的附件', [
      { fileId: firstFileId, status: 'AVAILABLE' },
    ]);
    let commentReads = 0;
    const { wrapper } = await mountTaskRoute(async (request) => {
      requests.push(request);
      if (request.operationId === 'getTaskV2') return { status: 200, data: taskWithCommentCapability(), headers: { ETag: '"v1"' } };
      if (request.operationId === 'listTaskActivityV2') return { status: 200, data: taskActivityFixture, headers: {} };
      if (request.operationId === 'listTaskCommentsV2') {
        commentReads += 1;
        if (commentReads === 1) return { status: 200, data: { data: [projected], page: { nextCursor: null, hasNext: false } }, headers: {} };
        if (commentReads === 2) return staleRead.promise;
        if (commentReads === 3) return currentRead.promise;
      }
      if (request.operationId === 'createFileDownloadIntentV2') throw apiProblem(404, 'RESOURCE_NOT_FOUND');
      throw new Error(`Unexpected operation ${request.operationId}`);
    });

    await vi.waitFor(() => expect(wrapper.text()).toContain('等待新授权投影的附件'));
    focusManager.setFocused(false);
    focusManager.setFocused(true);
    await vi.waitFor(() => expect(commentReads).toBe(2));
    await button(wrapper, '下载附件').trigger('click');
    await vi.waitFor(() => expect(wrapper.text()).toContain('附件当前不可见'));
    await vi.waitFor(() => expect(wrapper.text()).not.toContain(firstFileId));

    staleRead.resolve({ status: 200, data: { data: [projected], page: { nextCursor: null, hasNext: false } }, headers: {} });
    await flushPromises();
    expect(wrapper.text()).not.toContain(firstFileId);
    expect(wrapper.findAll('button').filter((candidate) => candidate.text().trim() === '下载附件')).toHaveLength(0);

    await vi.waitFor(() => expect(commentReads).toBe(3));
    currentRead.resolve({ status: 200, data: { data: [projected], page: { nextCursor: null, hasNext: false } }, headers: {} });
    await vi.waitFor(() => expect(wrapper.text()).toContain(`${firstFileId} · AVAILABLE`));
    expect(wrapper.findAll('button').filter((candidate) => candidate.text().trim() === '下载附件')).toHaveLength(1);
    expect(requests.filter((request) => request.operationId === 'detachTaskCommentAttachmentV2')).toHaveLength(0);
    expect(requests.filter((request) => request.operationId === 'createTaskCommentV2')).toHaveLength(0);
  });

  it('binds the post-detach refresh completion to the next text-only comment publish', async () => {
    const requests: ApiRequest[] = [];
    const writes: ApiRequest[] = [];
    const initialComment = commentWithAttachments(secondCommentId, '先解除附件', [
      { fileId: firstFileId, status: 'AVAILABLE' },
    ]);
    const detachedComment = commentWithAttachments(secondCommentId, '先解除附件', []);
    const published = comment(firstCommentId, '随后发布的纯文本评论');
    let detailReads = 0;
    let commentReads = 0;
    let activityReads = 0;
    const { wrapper } = await mountTaskRoute(async (request) => {
      requests.push(request);
      if (request.operationId === 'getTaskV2') {
        detailReads += 1;
        return {
          status: 200,
          data: taskWithCommentCapability(['task.comment', 'task.detachCommentAttachment'], taskId),
          headers: { ETag: detailReads === 1 ? '"v1"' : '"v2"' },
        };
      }
      if (request.operationId === 'listTaskCommentsV2') {
        commentReads += 1;
        return {
          status: 200,
          data: { data: commentReads === 1 ? [initialComment] : commentReads === 2 ? [detachedComment] : [detachedComment, published], page: { nextCursor: null, hasNext: false } },
          headers: {},
        };
      }
      if (request.operationId === 'listTaskActivityV2') {
        activityReads += 1;
        return { status: 200, data: taskActivityFixture, headers: {} };
      }
      if (request.operationId === 'detachTaskCommentAttachmentV2') {
        writes.push(request);
        return { status: 200, data: detachedComment, headers: { ETag: '"v2"' } };
      }
      if (request.operationId === 'createTaskCommentV2') {
        writes.push(request);
        return { status: 201, data: published, headers: { ETag: '"v3"' } };
      }
      throw new Error(`Unexpected operation ${request.operationId}`);
    });

    await vi.waitFor(() => expect(wrapper.text()).toContain('先解除附件'));
    await button(wrapper, '解除关联').trigger('click');
    await wrapper.get('[aria-label="解除附件关联原因"]').setValue('只解除本条关联');
    const detach = async () => {
      const form = wrapper.findAll('form').find((candidate) => candidate.find('[aria-label="解除附件关联原因"]').exists());
      if (form === undefined) throw new Error('Missing attachment detach form.');
      await form.trigger('submit');
      await flushPromises();
    };
    await detach();
    await detach();
    await vi.waitFor(() => expect(wrapper.text()).toContain('附件关联已解除，任务详情、评论和活动已重新读取'));
    await vi.waitFor(() => expect(wrapper.find('[aria-label="评论正文"]').exists()).toBe(true));

    await wrapper.get('[aria-label="评论正文"]').setValue('随后发布的纯文本评论');
    await submitComment(wrapper);
    await submitComment(wrapper);
    await vi.waitFor(() => expect(wrapper.text()).toContain('评论发布已确认，任务详情、评论和活动已重新读取'));

    expect(wrapper.text()).toContain('随后发布的纯文本评论');
    expect(commentReads).toBe(3);
    expect(activityReads).toBe(3);
    expect(writes.filter((request) => request.operationId === 'detachTaskCommentAttachmentV2')).toHaveLength(1);
    expect(writes.filter((request) => request.operationId === 'createTaskCommentV2')).toHaveLength(1);
    expect(requests.filter((request) => request.method === 'POST' && request.operationId === 'createTaskCommentV2')).toHaveLength(1);
  });

  it('preserves the draft after 412 and requires a fresh explicit confirmation with the new ETag', async () => {
    const writes: ApiRequest[] = [];
    let detailReads = 0;
    const { wrapper } = await mountTaskRoute(async (request) => {
      if (request.operationId === 'getTaskV2') {
        detailReads += 1;
        const task = detailReads === 1
          ? taskWithCommentCapability()
          : { ...taskWithCommentCapability(), title: '并发更新后的任务标题', version: 2 };
        return { status: 200, data: task, headers: { ETag: detailReads === 1 ? '"v1"' : '"v2"' } };
      }
      if (request.operationId === 'listTaskActivityV2') return { status: 200, data: taskActivityFixture, headers: {} };
      if (request.operationId === 'listTaskCommentsV2') return { status: 200, data: { data: [], page: { nextCursor: null, hasNext: false } }, headers: {} };
      if (request.operationId === 'createTaskCommentV2') {
        writes.push(request);
        if (writes.length === 1) {
          throw new DomainApiError({ problem: {
            type: 'urn:autoflow:problem:precondition-failed', title: 'Precondition failed', status: 412,
            code: 'PRECONDITION_FAILED', requestId: 'comment-412', retryable: false,
          } });
        }
        return { status: 201, data: comment(firstCommentId, '保留的草稿'), headers: { ETag: '"v3"' } };
      }
      throw new Error(`Unexpected operation ${request.operationId}`);
    });

    await vi.waitFor(() => expect(wrapper.find('[aria-label="评论正文"]').exists()).toBe(true));
    await wrapper.get('[aria-label="评论正文"]').setValue('保留的草稿');
    await submitComment(wrapper);
    await submitComment(wrapper);
    await vi.waitFor(() => expect(wrapper.text()).toContain('并发更新后的任务标题'));
    expect(writes).toHaveLength(1);
    expect(writes[0]?.etag).toBe('"v1"');
    expect((wrapper.get('[aria-label="评论正文"]').element as HTMLTextAreaElement).value).toBe('保留的草稿');
    expect(wrapper.text()).toContain('并发更新后的任务标题');

    await submitComment(wrapper);
    expect(writes).toHaveLength(1);
    await submitComment(wrapper);
    await vi.waitFor(() => expect(writes).toHaveLength(2));
    expect(writes[1]?.etag).toBe('"v2"');
    expect(writes[1]?.idempotencyKey).not.toBe(writes[0]?.idempotencyKey);
  });

  it('keeps the read-only comments available but does not expose a composer without task.comment', async () => {
    const writes: ApiRequest[] = [];
    const { wrapper } = await mountTaskRoute(async (request) => {
      if (request.operationId === 'getTaskV2') return { status: 200, data: taskWithCommentCapability(), headers: { ETag: '"v1"' } };
      if (request.operationId === 'listTaskActivityV2') return { status: 200, data: taskActivityFixture, headers: {} };
      if (request.operationId === 'listTaskCommentsV2') return { status: 200, data: { data: [], page: { nextCursor: null, hasNext: false } }, headers: {} };
      writes.push(request);
      throw new Error(`Unexpected write ${request.operationId}`);
    }, ['task.read']);

    await vi.waitFor(() => expect(wrapper.text()).toContain('暂无评论'));
    expect(wrapper.find('[aria-label="评论正文"]').exists()).toBe(false);
    expect(writes).toHaveLength(0);
  });

  it('recovers an accepted 202 with the original idempotency key and no second POST', async () => {
    const requests: ApiRequest[] = [];
    const published = comment(secondCommentId, '由原命令恢复的评论');
    const { wrapper } = await mountTaskRoute(async (request) => {
      requests.push(request);
      if (request.operationId === 'getTaskV2') return { status: 200, data: taskWithCommentCapability(), headers: { ETag: '"v1"' } };
      if (request.operationId === 'listTaskActivityV2') return { status: 200, data: taskActivityFixture, headers: {} };
      if (request.operationId === 'listTaskCommentsV2') return { status: 200, data: { data: [published], page: { nextCursor: null, hasNext: false } }, headers: {} };
      if (request.operationId === 'createTaskCommentV2') return { status: 202, data: {}, headers: {} };
      if (request.operationId === 'getCommandStatusV2') return {
        status: 200,
        data: {
          commandId: 'comment-command', operationId: 'createTaskCommentV2', state: 'SUCCEEDED',
          startedAt: '2026-12-15T10:00:00.000Z', completedAt: '2026-12-15T10:00:01.000Z',
          expiresAt: '2026-12-15T10:05:00.000Z', retryAfterMs: 0, httpStatus: 201,
          resource: { resourceType: 'TASK_COMMENT', resourceId: secondCommentId, href: `/api/v2/tasks/${taskId}/comments/${secondCommentId}` },
          resultHref: `/api/v2/tasks/${taskId}/comments/${secondCommentId}`, problem: null,
        },
        headers: {},
      };
      throw new Error(`Unexpected operation ${request.operationId}`);
    });

    await vi.waitFor(() => expect(wrapper.find('[aria-label="评论正文"]').exists()).toBe(true));
    await wrapper.get('[aria-label="评论正文"]').setValue('待确认评论');
    await submitComment(wrapper);
    await submitComment(wrapper);
    await vi.waitFor(() => expect(button(wrapper, '查询评论发布结果').exists()).toBe(true));
    await button(wrapper, '查询评论发布结果').trigger('click');
    await vi.waitFor(() => expect(wrapper.text()).toContain('由原命令恢复的评论'));

    const post = requests.find((request) => request.operationId === 'createTaskCommentV2');
    const status = requests.find((request) => request.operationId === 'getCommandStatusV2');
    expect(requests.filter((request) => request.operationId === 'createTaskCommentV2')).toHaveLength(1);
    expect(status?.idempotencyKey).toBe(post?.idempotencyKey);
    expect(status?.headers?.['X-Command-Operation']).toBe('createTaskCommentV2');
  });

  it('keeps the old task, comments, and activity hidden after an accepted command status returns hidden 404', async () => {
    const requests: ApiRequest[] = [];
    let detailReads = 0;
    const { wrapper } = await mountTaskRoute(async (request) => {
      requests.push(request);
      if (request.operationId === 'getTaskV2') {
        detailReads += 1;
        if (detailReads > 1) throw new DomainApiError({ problem: {
          type: 'urn:autoflow:problem:resource-not-found', title: 'Resource not found', status: 404,
          code: 'RESOURCE_NOT_FOUND', requestId: 'comment-hidden-detail', retryable: false,
        } });
        return { status: 200, data: taskWithCommentCapability(), headers: { ETag: '"v1"' } };
      }
      if (request.operationId === 'listTaskActivityV2') return {
        status: 200,
        data: { ...taskActivityFixture, data: [{ ...taskActivityFixture.data[0]!, note: '旧活动不得回显' }] },
        headers: {},
      };
      if (request.operationId === 'listTaskCommentsV2') return {
        status: 200,
        data: { data: [comment(firstCommentId, '旧评论不得回显')], page: { nextCursor: null, hasNext: false } },
        headers: {},
      };
      if (request.operationId === 'createTaskCommentV2') return { status: 202, data: {}, headers: {} };
      if (request.operationId === 'getCommandStatusV2') throw new DomainApiError({ problem: {
        type: 'urn:autoflow:problem:resource-not-found', title: 'Resource not found', status: 404,
        code: 'RESOURCE_NOT_FOUND', requestId: 'comment-hidden-status', retryable: false,
      } });
      throw new Error(`Unexpected operation ${request.operationId}`);
    });

    await vi.waitFor(() => expect(wrapper.find('[aria-label="评论正文"]').exists()).toBe(true));
    await wrapper.get('[aria-label="评论正文"]').setValue('待确认评论');
    await submitComment(wrapper);
    await submitComment(wrapper);
    await vi.waitFor(() => expect(button(wrapper, '查询评论发布结果').exists()).toBe(true));
    await button(wrapper, '查询评论发布结果').trigger('click');
    await vi.waitFor(() => expect(wrapper.text()).toContain('无法确认评论发布结果'));

    const post = requests.find((request) => request.operationId === 'createTaskCommentV2');
    const status = requests.find((request) => request.operationId === 'getCommandStatusV2');
    expect(requests.filter((request) => request.operationId === 'createTaskCommentV2')).toHaveLength(1);
    expect(status?.idempotencyKey).toBe(post?.idempotencyKey);
    expect(status?.headers?.['X-Command-Operation']).toBe('createTaskCommentV2');
    expect(wrapper.text()).not.toContain(taskDetailFixture.title);
    expect(wrapper.text()).not.toContain('旧评论不得回显');
    expect(wrapper.text()).not.toContain('旧活动不得回显');
  });

  it('hides cached comments and the composer after a same-session comments 403 until a fresh read succeeds', async () => {
    const requests: ApiRequest[] = [];
    let commentReads = 0;
    const { wrapper, runtime } = await mountTaskRoute(async (request) => {
      requests.push(request);
      if (request.operationId === 'getTaskV2') return { status: 200, data: taskWithCommentCapability(), headers: { ETag: '"v1"' } };
      if (request.operationId === 'listTaskActivityV2') return { status: 200, data: taskActivityFixture, headers: {} };
      if (request.operationId === 'listTaskCommentsV2') {
        commentReads += 1;
        if (commentReads === 1) return {
          status: 200,
          data: { data: [{ ...comment(firstCommentId, '旧正文'), author: { visibility: 'VISIBLE', id: 'old-author', label: '旧评论作者' } }], page: { nextCursor: null, hasNext: false } },
          headers: {},
        };
        if (commentReads === 2) throw apiProblem(403, 'FORBIDDEN');
        return {
          status: 200,
          data: { data: [comment(secondCommentId, '现权读取的新正文')], page: { nextCursor: null, hasNext: false } },
          headers: {},
        };
      }
      throw new Error(`Unexpected operation ${request.operationId}`);
    });

    await vi.waitFor(() => expect(wrapper.text()).toContain('旧正文'));
    const commentsQuery = runtime.queryClient.getQueryCache().getAll()
      .find((query) => JSON.stringify(query.queryKey).includes('listTaskCommentsV2'));
    expect(commentsQuery).toBeDefined();
    await runtime.queryClient.refetchQueries({ queryKey: commentsQuery!.queryKey, exact: true });
    await vi.waitFor(() => expect(wrapper.text()).toContain('Forbidden'));
    expect(wrapper.text()).not.toContain('旧正文');
    expect(wrapper.text()).not.toContain('旧评论作者');
    expect(wrapper.find('[aria-label="评论正文"]').exists()).toBe(false);
    expect(requests.filter((request) => request.operationId === 'createTaskCommentV2')).toHaveLength(0);

    await button(wrapper, '重试读取评论').trigger('click');
    await vi.waitFor(() => expect(wrapper.text()).toContain('现权读取的新正文'));
    expect(wrapper.text()).not.toContain('旧正文');
    expect(requests.filter((request) => request.operationId === 'createTaskCommentV2')).toHaveLength(0);
    expect(commentReads).toBe(3);
  });

  it('clears a same-route 403 after a successful focus refetch restores current comments', async () => {
    const requests: ApiRequest[] = [];
    let commentReads = 0;
    const { wrapper, runtime } = await mountTaskRoute(async (request) => {
      requests.push(request);
      if (request.operationId === 'getTaskV2') return { status: 200, data: taskWithCommentCapability(), headers: { ETag: '"v1"' } };
      if (request.operationId === 'listTaskActivityV2') return { status: 200, data: taskActivityFixture, headers: {} };
      if (request.operationId === 'listTaskCommentsV2') {
        commentReads += 1;
        if (commentReads === 1) return {
          status: 200,
          data: { data: [commentWithAuthor(firstCommentId, '获焦前的旧正文', '获焦前的旧作者')], page: { nextCursor: null, hasNext: false } },
          headers: {},
        };
        if (commentReads === 2) throw apiProblem(403, 'FORBIDDEN');
        return {
          status: 200,
          data: { data: [commentWithAuthor(secondCommentId, '获焦后的现权正文', '获焦后的现权作者')], page: { nextCursor: null, hasNext: false } },
          headers: {},
        };
      }
      throw new Error(`Unexpected operation ${request.operationId}`);
    });

    await vi.waitFor(() => expect(wrapper.text()).toContain('获焦前的旧正文'));
    const commentsQuery = runtime.queryClient.getQueryCache().getAll()
      .find((query) => JSON.stringify(query.queryKey).includes('listTaskCommentsV2'));
    expect(commentsQuery).toBeDefined();
    await runtime.queryClient.refetchQueries({ queryKey: commentsQuery!.queryKey, exact: true });
    await vi.waitFor(() => expect(wrapper.text()).toContain('Forbidden'));
    expect(wrapper.text()).toContain('comment-403');
    expect(wrapper.text()).not.toContain('获焦前的旧正文');
    expect(wrapper.text()).not.toContain('获焦前的旧作者');
    expect(wrapper.find('[aria-label="评论正文"]').exists()).toBe(false);

    focusManager.setFocused(false);
    focusManager.setFocused(true);
    await vi.waitFor(() => expect(commentReads).toBe(3));
    await vi.waitFor(() => expect(wrapper.text()).toContain('获焦后的现权正文'));

    expect(wrapper.text()).toContain('获焦后的现权作者');
    expect(wrapper.text()).not.toContain('获焦前的旧正文');
    expect(wrapper.text()).not.toContain('获焦前的旧作者');
    expect(wrapper.text()).not.toContain('请求未完成');
    expect(wrapper.text()).not.toContain('Forbidden');
    expect(wrapper.text()).not.toContain('comment-403');
    expect(wrapper.find('[aria-label="评论正文"]').exists()).toBe(true);
    expect(requests.filter((request) => request.operationId === 'createTaskCommentV2')).toHaveLength(0);
  });

  it('restores current comments and the composer after returning to an isolated task and its automatic read succeeds', async () => {
    const requests: ApiRequest[] = [];
    let taskAReads = 0;
    const { wrapper, runtime, router } = await mountTaskRoute(async (request) => {
      requests.push(request);
      if (request.operationId === 'getTaskV2') {
        const requestedTaskId = new URL(request.href, 'http://localhost').pathname.split('/').at(-1);
        return {
          status: 200,
          data: taskWithCommentCapability(['task.comment'], requestedTaskId ?? taskId),
          headers: { ETag: '"v1"' },
        };
      }
      if (request.operationId === 'listTaskActivityV2') return { status: 200, data: taskActivityFixture, headers: {} };
      if (request.operationId === 'listTaskCommentsV2') {
        const requestedPath = new URL(request.href, 'http://localhost').pathname;
        if (!requestedPath.includes(taskId)) {
          return { status: 200, data: { data: [], page: { nextCursor: null, hasNext: false } }, headers: {} };
        }
        taskAReads += 1;
        if (taskAReads === 1) return {
          status: 200,
          data: {
            data: [{ ...comment(firstCommentId, 'A 的旧评论'), author: { visibility: 'VISIBLE', id: 'old-author', label: 'A 的旧作者' } }],
            page: { nextCursor: null, hasNext: false },
          },
          headers: {},
        };
        if (taskAReads === 2) throw apiProblem(403, 'FORBIDDEN');
        return {
          status: 200,
          data: {
            data: [{ ...comment(secondCommentId, 'A 的现权评论'), author: { visibility: 'VISIBLE', id: 'current-author', label: 'A 的现权作者' } }],
            page: { nextCursor: null, hasNext: false },
          },
          headers: {},
        };
      }
      throw new Error(`Unexpected operation ${request.operationId}`);
    });

    await vi.waitFor(() => expect(wrapper.text()).toContain('A 的旧评论'));
    const taskAQuery = runtime.queryClient.getQueryCache().getAll()
      .find((query) => JSON.stringify(query.queryKey).includes('listTaskCommentsV2')
        && JSON.stringify(query.queryKey).includes(taskId));
    expect(taskAQuery).toBeDefined();
    await runtime.queryClient.refetchQueries({ queryKey: taskAQuery!.queryKey, exact: true });
    await vi.waitFor(() => expect(wrapper.text()).toContain('Forbidden'));
    expect(wrapper.text()).not.toContain('A 的旧评论');
    expect(wrapper.text()).not.toContain('A 的旧作者');
    expect(wrapper.find('[aria-label="评论正文"]').exists()).toBe(false);

    await router.push(`/tasks/${otherTaskId}`);
    await vi.waitFor(() => expect(wrapper.text()).toContain('暂无评论'));
    expect(wrapper.text()).not.toContain('A 的旧评论');
    expect(wrapper.text()).not.toContain('A 的现权评论');
    await router.push(`/tasks/${taskId}`);
    await vi.waitFor(() => expect(taskAReads).toBe(3));
    await vi.waitFor(() => expect(wrapper.text()).toContain('A 的现权评论'));

    expect(wrapper.text()).toContain('A 的现权作者');
    expect(wrapper.find('[aria-label="评论正文"]').exists()).toBe(true);
    expect(wrapper.text()).not.toContain('A 的旧评论');
    expect(wrapper.text()).not.toContain('A 的旧作者');
    expect(requests.filter((request) => request.operationId === 'createTaskCommentV2')).toHaveLength(0);
  });

  it('restores a successful latest-comments cursor reset after a prior 403 without another retry click', async () => {
    const requests: ApiRequest[] = [];
    let homepageReads = 0;
    let cursorReads = 0;
    const { wrapper } = await mountTaskRoute(async (request) => {
      requests.push(request);
      if (request.operationId === 'getTaskV2') return { status: 200, data: taskWithCommentCapability(), headers: { ETag: '"v1"' } };
      if (request.operationId === 'listTaskActivityV2') return { status: 200, data: taskActivityFixture, headers: {} };
      if (request.operationId === 'listTaskCommentsV2') {
        const cursor = new URL(request.href, 'http://localhost').searchParams.get('page[after]');
        if (cursor === null) {
          homepageReads += 1;
          return {
            status: 200,
            data: {
              data: [comment(homepageReads === 1 ? firstCommentId : secondCommentId, homepageReads === 1 ? '旧首页评论' : '重置后的现权评论')],
              page: { nextCursor: homepageReads === 1 ? 'expired-after-403' : null, hasNext: homepageReads === 1 },
            },
            headers: {},
          };
        }
        cursorReads += 1;
        throw apiProblem(cursorReads === 1 ? 403 : 400, cursorReads === 1 ? 'FORBIDDEN' : 'VALIDATION_FAILED');
      }
      throw new Error(`Unexpected operation ${request.operationId}`);
    });

    await vi.waitFor(() => expect(wrapper.text()).toContain('旧首页评论'));
    await button(wrapper, '加载更多评论').trigger('click');
    await vi.waitFor(() => expect(wrapper.text()).toContain('Forbidden'));
    expect(wrapper.text()).not.toContain('旧首页评论');
    expect(wrapper.find('[aria-label="评论正文"]').exists()).toBe(false);

    await button(wrapper, '加载更多评论').trigger('click');
    await vi.waitFor(() => expect(wrapper.text()).toContain('评论游标已失效'));
    await button(wrapper, '重新加载最新评论').trigger('click');
    await vi.waitFor(() => expect(wrapper.text()).toContain('已从最新评论重新读取'));
    await vi.waitFor(() => expect(homepageReads).toBe(2));
    await vi.waitFor(() => expect(wrapper.text()).toContain('重置后的现权评论'));

    expect(wrapper.find('[aria-label="评论正文"]').exists()).toBe(true);
    expect(wrapper.text()).not.toContain('旧首页评论');
    expect(cursorReads).toBe(2);
    expect(requests.filter((request) => request.operationId === 'createTaskCommentV2')).toHaveLength(0);
  });

  it('keeps all previously loaded pages isolated while a multi-page 403 retry is pending or fails', async () => {
    const requests: ApiRequest[] = [];
    const retrySecondPage = deferred<{
      status: number;
      data: { data: ReturnType<typeof comment>[]; page: { nextCursor: string | null; hasNext: boolean } };
      headers: Record<string, string>;
    }>();
    let homepageReads = 0;
    let secondPageReads = 0;
    let thirdPageReads = 0;
    const { wrapper } = await mountTaskRoute(async (request) => {
      requests.push(request);
      if (request.operationId === 'getTaskV2') return { status: 200, data: taskWithCommentCapability(), headers: { ETag: '"v1"' } };
      if (request.operationId === 'listTaskActivityV2') return { status: 200, data: taskActivityFixture, headers: {} };
      if (request.operationId === 'listTaskCommentsV2') {
        const cursor = new URL(request.href, 'http://localhost').searchParams.get('page[after]');
        if (cursor === null) {
          homepageReads += 1;
          return {
            status: 200,
            data: { data: [commentWithAuthor(firstCommentId, homepageReads === 1 ? '旧首页正文' : '现权首页正文', homepageReads === 1 ? '旧首页作者' : '现权首页作者')], page: { nextCursor: 'cursor-second', hasNext: true } },
            headers: {},
          };
        }
        if (cursor === 'cursor-second') {
          secondPageReads += 1;
          if (secondPageReads === 1) return {
            status: 200,
            data: { data: [commentWithAuthor(secondCommentId, '旧第二页正文', '旧第二页作者')], page: { nextCursor: 'cursor-third', hasNext: true } },
            headers: {},
          };
          if (secondPageReads === 2) return retrySecondPage.promise;
          return {
            status: 200,
            data: { data: [commentWithAuthor(secondCommentId, '现权第二页正文', '现权第二页作者')], page: { nextCursor: null, hasNext: false } },
            headers: {},
          };
        }
        thirdPageReads += 1;
        throw apiProblem(thirdPageReads === 1 ? 403 : 503, thirdPageReads === 1 ? 'FORBIDDEN' : 'SERVICE_UNAVAILABLE');
      }
      throw new Error(`Unexpected operation ${request.operationId}`);
    });

    await vi.waitFor(() => expect(wrapper.text()).toContain('旧首页正文'));
    await button(wrapper, '加载更多评论').trigger('click');
    await vi.waitFor(() => expect(wrapper.text()).toContain('旧第二页正文'));
    await button(wrapper, '加载更多评论').trigger('click');
    await vi.waitFor(() => expect(wrapper.text()).toContain('Forbidden'));
    expect(wrapper.text()).not.toContain('旧首页正文');
    expect(wrapper.text()).not.toContain('旧第二页正文');
    expect(wrapper.text()).not.toContain('旧首页作者');
    expect(wrapper.text()).not.toContain('旧第二页作者');
    expect(wrapper.find('[aria-label="评论正文"]').exists()).toBe(false);

    await button(wrapper, '重试读取评论').trigger('click');
    await vi.waitFor(() => expect(secondPageReads).toBe(2));
    expect(wrapper.text()).not.toContain('旧首页正文');
    expect(wrapper.text()).not.toContain('旧第二页正文');
    expect(wrapper.text()).not.toContain('旧首页作者');
    expect(wrapper.text()).not.toContain('旧第二页作者');
    expect(wrapper.find('[aria-label="评论正文"]').exists()).toBe(false);

    retrySecondPage.reject(apiProblem(503, 'SERVICE_UNAVAILABLE'));
    await vi.waitFor(() => expect(wrapper.text()).toContain('Service unavailable'));
    expect(wrapper.text()).not.toContain('旧首页正文');
    expect(wrapper.text()).not.toContain('旧第二页正文');
    expect(wrapper.text()).not.toContain('旧首页作者');
    expect(wrapper.text()).not.toContain('旧第二页作者');
    expect(wrapper.find('[aria-label="评论正文"]').exists()).toBe(false);

    await button(wrapper, '重试读取评论').trigger('click');
    await vi.waitFor(() => expect(wrapper.text()).toContain('现权第二页正文'));
    expect(wrapper.text()).toContain('现权首页正文');
    expect(wrapper.text()).toContain('现权首页作者');
    expect(wrapper.text()).toContain('现权第二页作者');
    expect(wrapper.text()).not.toContain('旧首页正文');
    expect(wrapper.text()).not.toContain('旧第二页正文');
    expect(requests.filter((request) => request.operationId === 'createTaskCommentV2')).toHaveLength(0);
    expect(homepageReads).toBe(3);
    expect(secondPageReads).toBe(3);
  });

  it('applies a late 201 to the same task after leaving and re-entering without another POST', async () => {
    const requests: ApiRequest[] = [];
    const publishResponse = deferred<{ status: number; data: ReturnType<typeof comment>; headers: Record<string, string> }>();
    const published = comment(firstCommentId, '离开期间已发布的评论');
    let publishHasSettled = false;
    const { wrapper, router } = await mountTaskRoute(async (request) => {
      requests.push(request);
      if (request.operationId === 'getTaskV2') {
        const requestedTaskId = new URL(request.href, 'http://localhost').pathname.split('/').at(-1);
        return {
          status: 200,
          data: taskWithCommentCapability(['task.comment'], requestedTaskId ?? taskId),
          headers: { ETag: '"v1"' },
        };
      }
      if (request.operationId === 'listTaskActivityV2') return { status: 200, data: taskActivityFixture, headers: {} };
      if (request.operationId === 'listTaskCommentsV2') return {
        status: 200,
        data: {
          data: publishHasSettled && new URL(request.href, 'http://localhost').pathname.includes(taskId)
            ? [published]
            : [],
          page: { nextCursor: null, hasNext: false },
        },
        headers: {},
      };
      if (request.operationId === 'createTaskCommentV2') return publishResponse.promise;
      throw new Error(`Unexpected operation ${request.operationId}`);
    });

    await vi.waitFor(() => expect(wrapper.find('[aria-label="评论正文"]').exists()).toBe(true));
    await wrapper.get('[aria-label="评论正文"]').setValue('待发布评论');
    await submitComment(wrapper);
    await submitComment(wrapper);
    await vi.waitFor(() => expect(requests.filter((request) => request.operationId === 'createTaskCommentV2')).toHaveLength(1));

    await router.push('/away');
    await flushPromises();
    await router.push(`/tasks/${otherTaskId}`);
    await flushPromises();
    await router.push('/away');
    await flushPromises();
    await router.push(`/tasks/${taskId}`);
    await flushPromises();

    publishHasSettled = true;
    publishResponse.resolve({ status: 201, data: published, headers: { ETag: '"v2"' } });
    await vi.waitFor(() => expect(wrapper.text()).toContain('离开期间已发布的评论'));
    expect(wrapper.text()).toContain('评论发布已确认');
    expect(wrapper.find('[aria-label="评论正文"]').exists()).toBe(true);
    expect(requests.filter((request) => request.operationId === 'createTaskCommentV2')).toHaveLength(1);
    expect(requests.filter((request) => request.operationId === 'getCommandStatusV2')).toHaveLength(0);
    expect(wrapper.text()).not.toContain('离开任务详情');

    await router.push(`/tasks/${otherTaskId}`);
    await vi.waitFor(() => expect(wrapper.text()).toContain('暂无评论'));
    expect(wrapper.text()).not.toContain('离开期间已发布的评论');
  });

  it('retains a late 201 received on task B and refreshes A after returning', async () => {
    const requests: ApiRequest[] = [];
    const publishResponse = deferred<{ status: number; data: ReturnType<typeof comment>; headers: Record<string, string> }>();
    const published = comment(firstCommentId, '在 B 收到回执后 A 重新读取的评论');
    let publishHasSettled = false;
    const { wrapper, router } = await mountTaskRoute(async (request) => {
      requests.push(request);
      if (request.operationId === 'getTaskV2') {
        const requestedTaskId = new URL(request.href, 'http://localhost').pathname.split('/').at(-1);
        return { status: 200, data: taskWithCommentCapability(['task.comment'], requestedTaskId ?? taskId), headers: { ETag: '"v1"' } };
      }
      if (request.operationId === 'listTaskActivityV2') return { status: 200, data: taskActivityFixture, headers: {} };
      if (request.operationId === 'listTaskCommentsV2') {
        const requestedPath = new URL(request.href, 'http://localhost').pathname;
        return {
          status: 200,
          data: { data: publishHasSettled && requestedPath.includes(taskId) ? [published] : [], page: { nextCursor: null, hasNext: false } },
          headers: {},
        };
      }
      if (request.operationId === 'createTaskCommentV2') return publishResponse.promise;
      throw new Error(`Unexpected operation ${request.operationId}`);
    });

    await vi.waitFor(() => expect(wrapper.find('[aria-label="评论正文"]').exists()).toBe(true));
    await wrapper.get('[aria-label="评论正文"]').setValue('待发布评论');
    await submitComment(wrapper);
    await submitComment(wrapper);
    await vi.waitFor(() => expect(requests.filter((request) => request.operationId === 'createTaskCommentV2')).toHaveLength(1));

    await router.push(`/tasks/${otherTaskId}`);
    await vi.waitFor(() => expect(wrapper.text()).toContain('暂无评论'));
    publishHasSettled = true;
    publishResponse.resolve({ status: 201, data: published, headers: { ETag: '"v2"' } });
    await flushPromises();
    expect(wrapper.text()).not.toContain('在 B 收到回执后 A 重新读取的评论');
    expect(wrapper.text()).not.toContain('评论发布已确认');

    await router.push(`/tasks/${taskId}`);
    await vi.waitFor(() => expect(wrapper.text()).toContain('在 B 收到回执后 A 重新读取的评论'));
    expect(wrapper.text()).toContain('评论发布已确认');
    expect(requests.filter((request) => request.operationId === 'createTaskCommentV2')).toHaveLength(1);
    expect(requests.filter((request) => request.operationId === 'getCommandStatusV2')).toHaveLength(0);

    await router.push(`/tasks/${otherTaskId}`);
    await vi.waitFor(() => expect(wrapper.text()).toContain('暂无评论'));
    expect(wrapper.text()).not.toContain('在 B 收到回执后 A 重新读取的评论');
  });

  it('keeps the current authorized A comments read when a late 201 arrives after returning from B', async () => {
    const requests: ApiRequest[] = [];
    const publishResponse = deferred<{ status: number; data: ReturnType<typeof comment>; headers: Record<string, string> }>();
    const returningARead = deferred<{
      status: number;
      data: { data: ReturnType<typeof comment>[]; page: { nextCursor: string | null; hasNext: boolean } };
      headers: Record<string, string>;
    }>();
    const published = comment(firstCommentId, '返回 A 后读取到的已发布评论');
    let aCommentReads = 0;
    const { wrapper, runtime, router } = await mountTaskRoute(async (request) => {
      requests.push(request);
      if (request.operationId === 'getTaskV2') {
        const requestedTaskId = new URL(request.href, 'http://localhost').pathname.split('/').at(-1);
        return { status: 200, data: taskWithCommentCapability(['task.comment'], requestedTaskId ?? taskId), headers: { ETag: '"v1"' } };
      }
      if (request.operationId === 'listTaskActivityV2') return { status: 200, data: taskActivityFixture, headers: {} };
      if (request.operationId === 'listTaskCommentsV2') {
        const requestedPath = new URL(request.href, 'http://localhost').pathname;
        if (requestedPath.includes(taskId)) {
          aCommentReads += 1;
          if (aCommentReads === 2) return returningARead.promise;
          return { status: 200, data: { data: aCommentReads > 2 ? [published] : [], page: { nextCursor: null, hasNext: false } }, headers: {} };
        }
        return { status: 200, data: { data: [], page: { nextCursor: null, hasNext: false } }, headers: {} };
      }
      if (request.operationId === 'createTaskCommentV2') return publishResponse.promise;
      throw new Error(`Unexpected operation ${request.operationId}`);
    });

    await vi.waitFor(() => expect(wrapper.find('[aria-label="评论正文"]').exists()).toBe(true));
    await wrapper.get('[aria-label="评论正文"]').setValue('待发布评论');
    await submitComment(wrapper);
    await submitComment(wrapper);
    await vi.waitFor(() => expect(requests.filter((request) => request.operationId === 'createTaskCommentV2')).toHaveLength(1));

    await router.push(`/tasks/${otherTaskId}`);
    await vi.waitFor(() => expect(wrapper.text()).toContain('暂无评论'));
    await router.push(`/tasks/${taskId}`);
    await vi.waitFor(() => expect(aCommentReads).toBe(2));
    const activeACommentRead = runtime.queryClient.getQueryCache().getAll()
      .find((query) => JSON.stringify(query.queryKey).includes('listTaskCommentsV2')
        && JSON.stringify(query.queryKey).includes(taskId)
        && query.state.fetchStatus === 'fetching');
    expect(activeACommentRead).toBeDefined();
    publishResponse.resolve({ status: 201, data: published, headers: { ETag: '"v2"' } });
    await vi.waitFor(() => expect(wrapper.text()).toContain('评论发布已确认'));
    expect(activeACommentRead!.state.fetchStatus).toBe('fetching');
    returningARead.resolve({ status: 200, data: { data: [published], page: { nextCursor: null, hasNext: false } }, headers: {} });
    await vi.waitFor(() => expect(wrapper.text()).toContain('返回 A 后读取到的已发布评论'));

    expect(wrapper.find('[aria-label="评论正文"]').exists()).toBe(true);
    expect(wrapper.text()).not.toContain('离开期间已发布的评论');
    expect(requests.filter((request) => request.operationId === 'createTaskCommentV2')).toHaveLength(1);
    expect(requests.filter((request) => request.operationId === 'listTaskCommentsV2'
      && new URL(request.href, 'http://localhost').pathname.includes(taskId)).length).toBeGreaterThanOrEqual(3);
    const taskACommentErrors = runtime.queryClient.getQueryCache().getAll()
      .filter((query) => JSON.stringify(query.queryKey).includes('listTaskCommentsV2')
        && JSON.stringify(query.queryKey).includes(taskId))
      .map((query) => query.state.error)
      .filter((error): error is Error => error instanceof Error);
    expect(taskACommentErrors.some((error) => error.name === 'CancelledError')).toBe(false);

    await router.push(`/tasks/${otherTaskId}`);
    await vi.waitFor(() => expect(wrapper.text()).toContain('暂无评论'));
    expect(wrapper.text()).not.toContain('返回 A 后读取到的已发布评论');
  });

  it('does not apply a late publish result after the session has been replaced', async () => {
    const requests: ApiRequest[] = [];
    const publishResponse = deferred<{ status: number; data: ReturnType<typeof comment>; headers: Record<string, string> }>();
    const published = comment(firstCommentId, '旧会话的迟到评论');
    const { wrapper, runtime } = await mountTaskRoute(async (request) => {
      requests.push(request);
      if (request.operationId === 'getTaskV2') return { status: 200, data: taskWithCommentCapability(), headers: { ETag: '"v1"' } };
      if (request.operationId === 'listTaskActivityV2') return { status: 200, data: taskActivityFixture, headers: {} };
      if (request.operationId === 'listTaskCommentsV2') return { status: 200, data: { data: [], page: { nextCursor: null, hasNext: false } }, headers: {} };
      if (request.operationId === 'createTaskCommentV2') return publishResponse.promise;
      throw new Error(`Unexpected operation ${request.operationId}`);
    });

    await vi.waitFor(() => expect(wrapper.find('[aria-label="评论正文"]').exists()).toBe(true));
    await wrapper.get('[aria-label="评论正文"]').setValue('旧会话待发布评论');
    await submitComment(wrapper);
    await submitComment(wrapper);
    await vi.waitFor(() => expect(requests.filter((request) => request.operationId === 'createTaskCommentV2')).toHaveLength(1));

    await runtime.logout();
    await runtime.login({ email: 'comment-user@example.test', password: 'synthetic-password' });
    await vi.waitFor(() => expect(wrapper.find('[aria-label="评论正文"]').exists()).toBe(true));
    publishResponse.resolve({ status: 201, data: published, headers: { ETag: '"v2"' } });
    await flushPromises();

    expect(wrapper.text()).not.toContain('旧会话的迟到评论');
    expect(wrapper.text()).not.toContain('评论发布已确认');
    expect(wrapper.find('[aria-label="评论正文"]').exists()).toBe(true);
    expect(requests.filter((request) => request.operationId === 'createTaskCommentV2')).toHaveLength(1);
  });

  it('keeps an expired-cursor homepage 503 as an error until a fresh homepage read succeeds', async () => {
    const requests: ApiRequest[] = [];
    let cursorReads = 0;
    let homepageReads = 0;
    const { wrapper } = await mountTaskRoute(async (request) => {
      requests.push(request);
      if (request.operationId === 'getTaskV2') return { status: 200, data: taskWithCommentCapability(), headers: { ETag: '"v1"' } };
      if (request.operationId === 'listTaskActivityV2') return { status: 200, data: taskActivityFixture, headers: {} };
      if (request.operationId === 'listTaskCommentsV2') {
        const cursor = new URL(request.href, 'http://localhost').searchParams.get('page[after]');
        if (cursor !== null) {
          cursorReads += 1;
          throw apiProblem(400, 'VALIDATION_FAILED');
        }
        homepageReads += 1;
        if (homepageReads === 2) throw apiProblem(503, 'SERVICE_UNAVAILABLE');
        return {
          status: 200,
          data: { data: homepageReads === 1 ? [comment(firstCommentId, '旧首页评论')] : [], page: { nextCursor: homepageReads === 1 ? 'expired-cursor' : null, hasNext: homepageReads === 1 } },
          headers: {},
        };
      }
      throw new Error(`Unexpected operation ${request.operationId}`);
    });

    await vi.waitFor(() => expect(wrapper.text()).toContain('旧首页评论'));
    await button(wrapper, '加载更多评论').trigger('click');
    await vi.waitFor(() => expect(cursorReads).toBe(1));
    await vi.waitFor(() => expect(wrapper.text()).toContain('评论游标已失效'));
    await button(wrapper, '重新加载最新评论').trigger('click');
    await vi.waitFor(() => expect(wrapper.text()).toContain('Service unavailable'));
    expect(wrapper.text()).not.toContain('已从最新评论重新读取');
    expect(wrapper.text()).not.toContain('暂无评论');
    expect(button(wrapper, '重试读取评论').exists()).toBe(true);

    await button(wrapper, '重试读取评论').trigger('click');
    await vi.waitFor(() => expect(wrapper.text()).toContain('暂无评论'));
    expect(wrapper.text()).toContain('已从最新评论重新读取');
    expect(cursorReads).toBe(1);
    expect(homepageReads).toBe(3);
    expect(requests.filter((request) => request.operationId === 'createTaskCommentV2')).toHaveLength(0);
  });

  it.each(['comments', 'activity'] as const)(
    'keeps the publish receipt and exposes the retry action when the %s refresh fails',
    async (failedRead) => {
    const requests: ApiRequest[] = [];
    const published = comment(firstCommentId, '已确认发布，刷新暂不可用');
    let detailReads = 0;
    let commentReads = 0;
    let activityReads = 0;
    const { wrapper } = await mountTaskRoute(async (request) => {
      requests.push(request);
      if (request.operationId === 'getTaskV2') {
        detailReads += 1;
        return { status: 200, data: taskWithCommentCapability(), headers: { ETag: detailReads === 1 ? '"v1"' : '"v2"' } };
      }
      if (request.operationId === 'listTaskCommentsV2') {
        commentReads += 1;
        if (commentReads === 1 || commentReads >= 3 || failedRead !== 'comments') {
          return { status: 200, data: { data: commentReads === 1 ? [] : [published], page: { nextCursor: null, hasNext: false } }, headers: {} };
        }
        throw apiProblem(503, 'SERVICE_UNAVAILABLE');
      }
      if (request.operationId === 'listTaskActivityV2') {
        activityReads += 1;
        if (activityReads === 1 || activityReads >= 3 || failedRead !== 'activity') {
          return { status: 200, data: taskActivityFixture, headers: {} };
        }
        throw apiProblem(503, 'SERVICE_UNAVAILABLE');
      }
      if (request.operationId === 'createTaskCommentV2') return { status: 201, data: published, headers: { ETag: '"v2"' } };
      throw new Error(`Unexpected operation ${request.operationId}`);
    });

    await vi.waitFor(() => expect(wrapper.find('[aria-label="评论正文"]').exists()).toBe(true));
    await wrapper.get('[aria-label="评论正文"]').setValue('刷新失败时仍保留成功回执');
    await submitComment(wrapper);
    await submitComment(wrapper);
    const retryButton = failedRead === 'comments' ? '重试读取评论' : '重试读取活动';
    await vi.waitFor(() => expect(button(wrapper, retryButton).exists()).toBe(true));

    expect(wrapper.text()).toContain('评论发布已确认');
    expect(wrapper.text()).not.toContain('评论和活动已重新读取');
    const hasRetryButton = (label: string) => wrapper.findAll('button')
      .some((candidate) => candidate.text().trim() === label);
    if (failedRead === 'comments') {
      expect(wrapper.text()).toContain('Service unavailable');
      expect(hasRetryButton('重试读取活动')).toBe(false);
    } else {
      expect(wrapper.text()).toContain('任务活动服务暂时不可用');
      expect(hasRetryButton('重试读取评论')).toBe(false);
    }
    expect(requests.filter((request) => request.operationId === 'createTaskCommentV2')).toHaveLength(1);

    await button(wrapper, retryButton).trigger('click');
    await vi.waitFor(() => expect(wrapper.text()).toContain('评论发布已确认，任务详情、评论和活动已重新读取'));
    expect(wrapper.text()).toContain('已确认发布，刷新暂不可用');
    expect(requests.filter((request) => request.operationId === 'createTaskCommentV2')).toHaveLength(1);
    expect(commentReads).toBe(failedRead === 'comments' ? 3 : 2);
    expect(activityReads).toBe(failedRead === 'activity' ? 3 : 2);
  });

  it('does not let the initial comments failure overwrite a successful retry while activity is pending', async () => {
    const requests: ApiRequest[] = [];
    const activityRefresh = deferred<{ status: number; data: typeof taskActivityFixture; headers: Record<string, string> }>();
    const published = comment(firstCommentId, '评论重读成功后的回执');
    let commentReads = 0;
    let activityReads = 0;
    let detailReads = 0;
    const { wrapper } = await mountTaskRoute(async (request) => {
      requests.push(request);
      if (request.operationId === 'getTaskV2') {
        detailReads += 1;
        return { status: 200, data: taskWithCommentCapability(), headers: { ETag: detailReads === 1 ? '"v1"' : '"v2"' } };
      }
      if (request.operationId === 'listTaskCommentsV2') {
        commentReads += 1;
        if (commentReads === 1 || commentReads >= 3) {
          return { status: 200, data: { data: commentReads === 1 ? [] : [published], page: { nextCursor: null, hasNext: false } }, headers: {} };
        }
        throw apiProblem(503, 'SERVICE_UNAVAILABLE');
      }
      if (request.operationId === 'listTaskActivityV2') {
        activityReads += 1;
        if (activityReads === 1) return { status: 200, data: taskActivityFixture, headers: {} };
        if (activityReads === 2) return activityRefresh.promise;
        return { status: 200, data: taskActivityFixture, headers: {} };
      }
      if (request.operationId === 'createTaskCommentV2') return { status: 201, data: published, headers: { ETag: '"v2"' } };
      throw new Error(`Unexpected operation ${request.operationId}`);
    });

    await vi.waitFor(() => expect(wrapper.find('[aria-label="评论正文"]').exists()).toBe(true));
    await wrapper.get('[aria-label="评论正文"]').setValue('触发并发刷新');
    await submitComment(wrapper);
    await submitComment(wrapper);
    await vi.waitFor(() => expect(commentReads).toBe(2));
    await vi.waitFor(() => expect(button(wrapper, '重试读取评论').exists()).toBe(true));
    expect(wrapper.text()).toContain('Service unavailable');

    await button(wrapper, '重试读取评论').trigger('click');
    await vi.waitFor(() => expect(commentReads).toBe(3));
    await vi.waitFor(() => expect(wrapper.text()).toContain('评论重读成功后的回执'));
    activityRefresh.resolve({ status: 200, data: taskActivityFixture, headers: {} });
    await vi.waitFor(() => expect(wrapper.text()).toContain('任务详情、评论和活动已重新读取'));

    expect(wrapper.text()).not.toContain('Service unavailable');
    expect(wrapper.findAll('button').some((candidate) => candidate.text().trim() === '重试读取评论')).toBe(false);
    expect(requests.filter((request) => request.operationId === 'createTaskCommentV2')).toHaveLength(1);
  });
});
