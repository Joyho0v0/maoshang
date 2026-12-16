import type { components } from '../../../../packages/contracts/openapi/v2/review/2.2.0-review/types';

import { DomainApiError } from './domain-api';
import { deliveryDetailFixture } from './delivery-read-fixtures';
import type { Stage9FixtureResponses } from './stage9-fixtures';

type WorkbenchSummaryV2 = components['schemas']['WorkbenchSummaryV2'];
type WorkbenchDocumentsSection = NonNullable<WorkbenchSummaryV2['documents']>;
type WorkbenchDeliveriesSection = NonNullable<WorkbenchSummaryV2['deliveries']>;
type WorkbenchTasksSection = NonNullable<WorkbenchSummaryV2['tasks']>;

const fixtureTaskId = '00000000-0000-4000-8000-000000000901';
const fixtureDocumentId = '00000000-0000-4000-8000-000000000942';
const fixtureDeliveryMilestone = deliveryDetailFixture.milestones.find(
  ({ code }) => code === deliveryDetailFixture.currentMilestone,
);

function emptyBucket() {
  return { count: 0, items: [] };
}

function emptyDocuments(): WorkbenchDocumentsSection {
  return { reviewPending: emptyBucket(), renderFailed: emptyBucket(), recentlyIssued: emptyBucket() };
}

function emptyDeliveries(): WorkbenchDeliveriesSection {
  return { blocked: emptyBucket(), milestonesDue: emptyBucket(), openExceptions: emptyBucket() };
}

function emptyTasks(): WorkbenchTasksSection {
  return { today: emptyBucket(), upcoming: emptyBucket(), overdue: emptyBucket(), unassigned: emptyBucket() };
}

export const WORKBENCH_SUMMARY_FIXTURE: WorkbenchSummaryV2 = {
  generatedAt: '2026-12-12T08:00:00Z',
  asOf: '2026-12-12T07:59:00Z',
  timeZone: 'Asia/Shanghai',
  appliedScope: 'GROUP_SET',
  documents: {
    ...emptyDocuments(),
    reviewPending: {
      count: 3,
      items: [{
        id: fixtureDocumentId,
        type: 'QT',
        status: 'REVIEW_PENDING',
        title: '本地待审核报价',
        updatedAt: '2026-12-12T07:45:00Z',
        href: `/api/v2/documents/${fixtureDocumentId}`,
      }],
    },
  },
  deliveries: {
    ...emptyDeliveries(),
    blocked: {
      count: 2,
      items: [{
        id: deliveryDetailFixture.id,
        status: deliveryDetailFixture.status,
        milestone: deliveryDetailFixture.currentMilestone,
        plannedAt: fixtureDeliveryMilestone?.plannedAt ?? null,
        href: `/api/v2/deliveries/${deliveryDetailFixture.id}`,
      }],
    },
  },
  tasks: {
    ...emptyTasks(),
    today: {
      count: 4,
      items: [{
        id: fixtureTaskId,
        status: 'TODO',
        priority: 'HIGH',
        title: '确认本地任务资料',
        dueAt: '2026-12-12T16:00:00Z',
        href: `/api/v2/tasks/${fixtureTaskId}`,
      }],
    },
  },
};

export const WORKBENCH_AUTHORIZED_EMPTY_FIXTURE: WorkbenchSummaryV2 = {
  ...WORKBENCH_SUMMARY_FIXTURE,
  documents: emptyDocuments(),
  deliveries: emptyDeliveries(),
  tasks: emptyTasks(),
};

export const WORKBENCH_PARTIAL_FIXTURE: WorkbenchSummaryV2 = {
  ...WORKBENCH_AUTHORIZED_EMPTY_FIXTURE,
};

delete WORKBENCH_PARTIAL_FIXTURE.documents;
delete WORKBENCH_PARTIAL_FIXTURE.deliveries;

export const WORKBENCH_FIXTURE_RESPONSES = {
  getWorkbenchSummaryV2: () => workbenchFixtureResponse(),
} satisfies Stage9FixtureResponses;

function workbenchFixtureResponse() {
  const scenario = new URLSearchParams(globalThis.location.search).get('workbench');
  if (scenario === 'error') {
    throw new DomainApiError({
      problem: {
        type: 'urn:autoflow:problem:service-unavailable',
        title: 'Workbench fixture dependency failed',
        status: 503,
        code: 'SERVICE_UNAVAILABLE',
        requestId: '77777777-7777-4777-8777-777777777777',
        retryable: true,
      },
    });
  }
  const data = scenario === 'empty'
    ? WORKBENCH_AUTHORIZED_EMPTY_FIXTURE
    : scenario === 'partial'
      ? WORKBENCH_PARTIAL_FIXTURE
      : WORKBENCH_SUMMARY_FIXTURE;
  return { status: 200, data, headers: {} };
}
