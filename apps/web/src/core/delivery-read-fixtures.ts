import type { components } from '../../../../packages/contracts/openapi/v2/review/2.2.0-review/types';

import { DomainApiError } from './domain-api';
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
  status: 'IN_PROGRESS',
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

export const DELIVERY_READ_FIXTURE_RESPONSES = {
  getDeliveryV2: (request: ApiRequest) => deliveryReadFixtureResponse(request),
} satisfies Stage9FixtureResponses;

function deliveryReadFixtureResponse(request: ApiRequest): HttpResponse<unknown> {
  const pathname = new URL(request.href, 'http://localhost').pathname;
  const match = pathname.match(/^\/api\/v2\/deliveries\/([^/]+)$/);
  let requestedDeliveryId: string | undefined;
  try {
    requestedDeliveryId = match?.[1] === undefined ? undefined : decodeURIComponent(match[1]);
  } catch {
    requestedDeliveryId = undefined;
  }

  if (requestedDeliveryId !== deliveryDetailFixture.id) {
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

  return { status: 200, data: deliveryDetailFixture, headers: {} };
}
