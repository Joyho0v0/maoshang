import type { components } from '../../../../packages/contracts/openapi/v2/review/2.2.0-review/types';

import { DomainApiError } from './domain-api';
import type { DeliveryPageV2, DeliveryV2 } from './delivery-read-api';
import type { Stage9FixtureResponses } from './stage9-fixtures';
import type { ApiRequest, HttpResponse } from './types';

export const deliveryDetailFixture: components['schemas']['DeliveryV2'] = {
  id: '00000000-0000-4000-8000-000000000950',
  organizationId: '00000000-0000-4000-8000-000000000951',
  order: {
    visibility: 'VISIBLE',
    type: 'ORDER',
    id: '00000000-0000-4000-8000-000000000952',
    label: '本地验证订单 950',
    href: '/api/v2/orders/00000000-0000-4000-8000-000000000952',
  },
  owner: { visibility: 'REDACTED', id: null, label: null },
  ownerGroup: { visibility: 'REDACTED', id: null, label: null },
  status: 'BLOCKED',
  currentMilestone: 'SHIPPED',
  milestones: [
    { code: 'FOB_COMPLETED', status: 'COMPLETED', plannedAt: null, actualAt: '2026-12-10T08:00:00Z', location: '上海', note: null },
    { code: 'SHIPPED', status: 'COMPLETED', plannedAt: '2026-12-11T08:00:00Z', actualAt: '2026-12-11T08:15:00Z', location: '上海港', note: '本地合成里程碑' },
    { code: 'ARRIVED_PORT', status: 'PENDING', plannedAt: '2026-12-20T08:00:00Z', actualAt: null, location: '鹿特丹', note: null },
    { code: 'RECEIVED', status: 'PENDING', plannedAt: null, actualAt: null, location: null, note: null },
  ],
  openExceptions: [],
  evidence: [],
  capabilities: [],
  allowedTransitions: [],
  audit: {
    createdBy: { visibility: 'REDACTED', id: null, label: null },
    createdAt: '2026-12-09T10:00:00Z',
    updatedBy: { visibility: 'REDACTED', id: null, label: null },
    updatedAt: '2026-12-11T08:15:00Z',
  },
  version: 1,
};

const orderDetailDeliveryFixture: DeliveryV2 = {
  ...deliveryDetailFixture,
  id: fixtureUuid(981),
  organizationId: fixtureUuid(1),
  order: {
    visibility: 'VISIBLE',
    type: 'ORDER',
    id: fixtureUuid(401),
    label: 'SO-20261030-001',
    href: `/api/v2/orders/${fixtureUuid(401)}`,
  },
};

const deliveryEvidenceFixture: DeliveryV2['evidence'][number] = {
  id: '00000000-0000-4000-8000-000010971000',
  targetType: 'MILESTONE',
  targetId: '00000000-0000-4000-8000-000010972000',
  file: {
    fileId: '00000000-0000-4000-8000-000010973000',
    resourceType: 'DELIVERY',
    purpose: 'MILESTONE_EVIDENCE',
    status: 'AVAILABLE',
    statusHref: '/api/v2/files/00000000-0000-4000-8000-000010973000',
    downloadIntentHref: '/api/v2/files/00000000-0000-4000-8000-000010973000/download-intents',
    authorizationMode: 'LIVE_RESOURCE_RESOLVER',
  },
};

export const deliveryListFixtures: readonly DeliveryV2[] = Object.freeze(
  Array.from({ length: 21 }, (_, index) => {
    const deliveryId = fixtureUuid(960 + index);
    const orderId = fixtureUuid(10990 + index);
    const updatedAt = new Date(Date.UTC(2026, 11, 13, 10, 20 - index)).toISOString();
    const row: DeliveryV2 = {
      ...deliveryDetailFixture,
      id: deliveryId,
      order: {
        visibility: 'VISIBLE',
        type: 'ORDER',
        id: orderId,
        label: `本地验证订单 ${960 + index}`,
        href: `/api/v2/orders/${orderId}`,
      },
      milestones: deliveryDetailFixture.milestones.map((milestone, milestoneIndex) => ({
        ...milestone,
        plannedAt: milestoneIndex === 2 ? new Date(Date.UTC(2026, 11, 20 + index, 8)).toISOString() : milestone.plannedAt,
      })),
      evidence: index === 0 ? [deliveryEvidenceFixture] : [],
      audit: {
        ...deliveryDetailFixture.audit,
        updatedAt,
      },
    };
    return row;
  }),
);

export const DELIVERY_READ_FIXTURE_RESPONSES = {
  getDeliveryV2: (request: ApiRequest) => deliveryReadFixtureResponse(request),
  getOrderDeliveryV2: (request: ApiRequest) => orderDeliveryFixtureResponse(request),
  listDeliveriesV2: (request: ApiRequest) => deliveryListFixtureResponse(request),
} satisfies Stage9FixtureResponses;

const deliveryFixturesById = new Map([
  [deliveryDetailFixture.id, deliveryDetailFixture],
  [orderDetailDeliveryFixture.id, orderDetailDeliveryFixture],
  ...deliveryListFixtures.map((delivery) => [delivery.id, delivery] as const),
]);

function deliveryReadFixtureResponse(request: ApiRequest): HttpResponse<unknown> {
  const pathname = new URL(request.href, 'http://localhost').pathname;
  const match = pathname.match(/^\/api\/v2\/deliveries\/([^/]+)$/);
  let requestedDeliveryId: string | undefined;
  try {
    requestedDeliveryId = match?.[1] === undefined ? undefined : decodeURIComponent(match[1]);
  } catch {
    requestedDeliveryId = undefined;
  }

  const delivery = requestedDeliveryId === undefined ? undefined : deliveryFixturesById.get(requestedDeliveryId);
  if (delivery === undefined) {
    throw new DomainApiError({
      problem: {
        type: 'urn:autoflow:problem:resource-not-found',
        title: 'Resource not found',
        status: 404,
        code: 'RESOURCE_NOT_FOUND',
        retryable: false,
      },
    });
  }

  return { status: 200, data: delivery, headers: {} };
}

function orderDeliveryFixtureResponse(request: ApiRequest): HttpResponse<unknown> {
  const pathname = new URL(request.href, 'http://localhost').pathname;
  const match = pathname.match(/^\/api\/v2\/orders\/([^/]+)\/delivery$/);
  let orderId: string | undefined;
  try {
    orderId = match?.[1] === undefined ? undefined : decodeURIComponent(match[1]);
  } catch {
    orderId = undefined;
  }
  const delivery = [deliveryDetailFixture, orderDetailDeliveryFixture, ...deliveryListFixtures].find((candidate) =>
    candidate.order.visibility === 'VISIBLE' && candidate.order.id === orderId);
  if (delivery === undefined) {
    throw new DomainApiError({
      problem: {
        type: 'urn:autoflow:problem:resource-not-found',
        title: 'Resource not found',
        status: 404,
        code: 'RESOURCE_NOT_FOUND',
        retryable: false,
      },
    });
  }
  return { status: 200, data: delivery, headers: {} };
}

function deliveryListFixtureResponse(request: ApiRequest): HttpResponse<unknown> {
  const url = new URL(request.href, 'http://localhost');
  const statusFilters = url.searchParams.getAll('filter[status]');
  const milestoneFilters = url.searchParams.getAll('filter[milestone]');
  const exceptionFilters = url.searchParams.getAll('filter[exceptionSeverity]');
  const orderId = url.searchParams.get('filter[orderId]');
  const ownerId = url.searchParams.get('filter[ownerId]');
  const groupIds = url.searchParams.getAll('filter[groupId]');
  const plannedFrom = url.searchParams.get('filter[plannedFrom]');
  const plannedTo = url.searchParams.get('filter[plannedTo]');
  const filtered = deliveryListFixtures.filter((delivery) => {
    if (statusFilters.length > 0 && !statusFilters.includes(delivery.status)) return false;
    if (milestoneFilters.length > 0 && !milestoneFilters.includes(delivery.currentMilestone)) return false;
    if (orderId !== null && (delivery.order.visibility !== 'VISIBLE' || delivery.order.id !== orderId)) return false;
    if (ownerId !== null && (delivery.owner?.visibility !== 'VISIBLE' || delivery.owner.id !== ownerId)) return false;
    if (groupIds.length > 0 && (delivery.ownerGroup.visibility !== 'VISIBLE' || !groupIds.includes(delivery.ownerGroup.id))) return false;
    if (exceptionFilters.length > 0 && !delivery.openExceptions.some(({ severity }) => exceptionFilters.includes(severity))) return false;
    const currentMilestone = delivery.milestones.find(({ code }) => code === delivery.currentMilestone);
    if (plannedFrom !== null && (currentMilestone?.plannedAt === null || currentMilestone?.plannedAt === undefined || currentMilestone.plannedAt < plannedFrom)) return false;
    if (plannedTo !== null && (currentMilestone?.plannedAt === null || currentMilestone?.plannedAt === undefined || currentMilestone.plannedAt >= plannedTo)) return false;
    return true;
  });
  const sort = url.searchParams.get('sort') ?? '-updatedAt,-id';
  filtered.sort((left, right) => compareDelivery(left, right, sort));

  const pageSize = Number(url.searchParams.get('page[size]') ?? 20);
  if (!Number.isInteger(pageSize) || pageSize < 1 || pageSize > 100) {
    throw deliveryFixtureProblem(400, 'INVALID_QUERY', 'Invalid query');
  }
  const cursor = url.searchParams.get('page[after]');
  const offset = cursor === null ? 0 : decodeFixtureCursor(cursor);
  if (offset === undefined || offset > filtered.length) {
    throw deliveryFixtureProblem(400, 'INVALID_CURSOR', 'Invalid cursor');
  }
  const data: DeliveryPageV2['data'] = filtered.slice(offset, offset + pageSize);
  const nextOffset = offset + data.length;
  const hasNext = nextOffset < filtered.length;
  return {
    status: 200,
    data: {
      data,
      page: {
        nextCursor: hasNext ? encodeFixtureCursor(nextOffset) : null,
        hasNext,
      },
    },
    headers: {},
  };
}

function compareDelivery(left: DeliveryV2, right: DeliveryV2, sort: string): number {
  if (sort === 'status,id') return left.status.localeCompare(right.status) || left.id.localeCompare(right.id);
  if (sort === 'updatedAt,id') return left.audit.updatedAt.localeCompare(right.audit.updatedAt) || left.id.localeCompare(right.id);
  if (sort === 'plannedAt,id' || sort === '-plannedAt,-id') {
    const leftAt = left.milestones.find(({ code }) => code === left.currentMilestone)?.plannedAt ?? '';
    const rightAt = right.milestones.find(({ code }) => code === right.currentMilestone)?.plannedAt ?? '';
    const byTime = leftAt.localeCompare(rightAt);
    return sort === 'plannedAt,id' ? byTime || left.id.localeCompare(right.id) : -byTime || right.id.localeCompare(left.id);
  }
  return right.audit.updatedAt.localeCompare(left.audit.updatedAt) || right.id.localeCompare(left.id);
}

function encodeFixtureCursor(offset: number): string {
  return `v2.fixture.${offset.toString(36)}`;
}

function decodeFixtureCursor(value: string): number | undefined {
  const match = value.match(/^v2\.fixture\.([A-Za-z0-9_-]+)$/);
  if (match === null) return undefined;
  const offset = Number.parseInt(match[1] ?? '', 36);
  return Number.isSafeInteger(offset) ? offset : undefined;
}

function fixtureUuid(value: number): string {
  return `00000000-0000-4000-8000-${String(value).padStart(12, '0')}`;
}

function deliveryFixtureProblem(status: number, code: string, title: string): DomainApiError {
  return new DomainApiError({
    problem: {
      type: 'about:blank',
      title,
      status,
      code,
      retryable: false,
    },
  });
}
