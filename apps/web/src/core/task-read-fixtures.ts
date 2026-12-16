import type { components } from '../../../../packages/contracts/openapi/v2/review/2.2.0-review/types';

import { DomainApiError } from './domain-api';
import type { Stage9FixtureResponses } from './stage9-fixtures';
import type { ApiRequest, HttpResponse } from './types';

export const taskDetailFixture: components['schemas']['TaskV2'] = {
  id: '00000000-0000-4000-8000-000000000901',
  organizationId: '00000000-0000-4000-8000-000000000902',
  origin: 'MANUAL',
  taskType: 'DOCUMENT_PREPARATION',
  source: null,
  title: 'Fixture-only task detail',
  description: 'A local Stage 9 fixture for the read-only task detail route.',
  status: 'IN_PROGRESS',
  priority: 'HIGH',
  progress: 42,
  completionMode: 'MANUAL_ACTION',
  assignee: null,
  ownerGroup: {
    visibility: 'VISIBLE',
    id: '00000000-0000-4000-8000-000000000903',
    label: '本地验证组',
  },
  dueAt: '2026-12-20T00:00:00Z',
  timeZone: 'Asia/Shanghai',
  dependencies: [
    {
      visibility: 'VISIBLE',
      taskId: '00000000-0000-4000-8000-000000000904',
      title: '可见的前置任务',
      status: 'TODO',
      blocking: true,
    },
    { visibility: 'REDACTED', blocking: false },
  ],
  commentsCount: 1,
  capabilities: [],
  allowedTransitions: [],
  readonlyFields: [
    'title', 'description', 'taskType', 'source', 'ownerGroup', 'dueAt',
    'priority', 'assignee', 'dependencies', 'progress',
  ],
  audit: {
    createdBy: {
      visibility: 'VISIBLE',
      id: '00000000-0000-4000-8000-000000000905',
      label: '本地验证用户',
    },
    createdAt: '2026-12-10T09:00:00Z',
    updatedBy: {
      visibility: 'VISIBLE',
      id: '00000000-0000-4000-8000-000000000905',
      label: '本地验证用户',
    },
    updatedAt: '2026-12-10T09:30:00Z',
  },
  version: 1,
};

export const taskActivityFixture: components['schemas']['ActivityPageV2'] = {
  data: [{
    id: '00000000-0000-4000-8000-000000000906',
    action: 'TASK_STARTED',
    actor: {
      visibility: 'VISIBLE',
      id: '00000000-0000-4000-8000-000000000905',
      label: '本地验证用户',
    },
    reason: null,
    note: '仅本地任务活动',
    occurredAt: '2026-12-10T09:30:00Z',
    requestId: '00000000-0000-4000-8000-000000000907',
  }],
  page: { nextCursor: null, hasNext: false },
};

export const TASK_READ_FIXTURE_RESPONSES = {
  listTasksV2: (request: ApiRequest) => taskListFixtureResponse(request),
  getTaskV2: (request: ApiRequest) => taskReadFixtureResponse(request, 'getTaskV2'),
  listTaskActivityV2: (request: ApiRequest) => taskReadFixtureResponse(request, 'listTaskActivityV2'),
} satisfies Stage9FixtureResponses;

function taskListFixtureResponse(request: ApiRequest): HttpResponse<unknown> {
  const url = new URL(request.href, 'http://localhost');
  const requestedStatus = url.searchParams.getAll('filter[status]');
  const requestedDueBucket = url.searchParams.getAll('filter[dueBucket]');
  const included = (requestedStatus.length === 0 || requestedStatus.includes(taskDetailFixture.status))
    && (requestedDueBucket.length === 0 || requestedDueBucket.includes('UPCOMING'));
  return {
    status: 200,
    data: {
      data: included ? [taskDetailFixture] : [],
      page: { nextCursor: null, hasNext: false },
    },
    headers: {},
  };
}

function taskReadFixtureResponse(
  request: ApiRequest,
  operationId: 'getTaskV2' | 'listTaskActivityV2',
): HttpResponse<unknown> {
  const pathname = new URL(request.href, 'http://localhost').pathname;
  const pattern = operationId === 'getTaskV2'
    ? /^\/api\/v2\/tasks\/([^/]+)$/
    : /^\/api\/v2\/tasks\/([^/]+)\/activity$/;
  const match = pathname.match(pattern);
  let requestedTaskId: string | undefined;
  try {
    requestedTaskId = match?.[1] === undefined ? undefined : decodeURIComponent(match[1]);
  } catch {
    requestedTaskId = undefined;
  }

  if (requestedTaskId !== taskDetailFixture.id) {
    throw new DomainApiError({
      problem: {
        type: 'urn:autoflow:problem:resource-not-found',
        title: 'Resource not found',
        status: 404,
        code: 'RESOURCE_NOT_FOUND',
        requestId: '77777777-7777-4777-8777-777777777777',
        retryable: false,
      },
    });
  }

  return {
    status: 200,
    data: operationId === 'getTaskV2' ? taskDetailFixture : taskActivityFixture,
    headers: {},
  };
}
