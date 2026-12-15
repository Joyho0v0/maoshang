import type { AuthorizationPrincipal } from '../../../identity/domain/authz.js';
import type { DeliverySnapshot } from '../domain/delivery.js';
import type { components } from '../../../../../../../packages/contracts/openapi/v2/review/2.2.3-review/types.js';

export type DeliveryPageApi = components['schemas']['DeliveryPageV2'];
export type DeliveryActivityPageApi = components['schemas']['ActivityPageV2'];

export interface DeliveryActivityQuery {
  readonly after?: string;
  readonly size?: number;
  readonly sort?: string;
}

export interface DeliveryListQuery {
  readonly after?: string;
  readonly size?: number;
  readonly statuses?: readonly string[];
  readonly orderId?: string;
  readonly ownerId?: string;
  readonly groupIds?: readonly string[];
  readonly milestones?: readonly string[];
  readonly exceptionSeverities?: readonly string[];
  readonly plannedFrom?: string;
  readonly plannedTo?: string;
  readonly sort?: string;
}

export type DeliveryMilestoneApi = Pick<DeliverySnapshot['milestones'][number], 'code' | 'status' | 'plannedAt' | 'actualAt' | 'location' | 'note'>;

export interface DeliveryOpenExceptionApi {
  readonly id: string;
  readonly category: 'DELAY' | 'DAMAGE' | 'CUSTOMS' | 'DOCUMENTATION' | 'CARRIER' | 'OTHER';
  readonly severity: DeliverySnapshot['exceptions'][number]['severity'];
  readonly summary: string;
  readonly details: string | null;
  readonly status: 'OPEN';
  readonly resolution: string | null;
  readonly openedAt: string;
  readonly resolvedAt: string | null;
}

export interface ScopedPrincipalReferenceApi {
  readonly visibility: 'VISIBLE' | 'REDACTED';
  readonly id: string | null;
  readonly label: string | null;
}

export interface DeliveryDetailApi {
  readonly id: string;
  readonly organizationId: string;
  readonly order: {
    readonly visibility: 'VISIBLE' | 'REDACTED';
    readonly type: 'ORDER';
    readonly id: string | null;
    readonly label: string | null;
    readonly href: string | null;
  };
  readonly owner: ScopedPrincipalReferenceApi | null;
  readonly ownerGroup: ScopedPrincipalReferenceApi;
  readonly status: DeliverySnapshot['status'];
  readonly currentMilestone: DeliverySnapshot['currentMilestone'];
  readonly milestones: readonly DeliveryMilestoneApi[];
  readonly openExceptions: readonly DeliveryOpenExceptionApi[];
  readonly evidence: readonly never[];
  readonly capabilities: readonly components['schemas']['DeliveryCapabilityV2'][];
  readonly allowedTransitions: readonly never[];
  readonly audit: {
    readonly createdBy: ScopedPrincipalReferenceApi;
    readonly createdAt: string;
    readonly updatedBy: ScopedPrincipalReferenceApi;
    readonly updatedAt: string;
  };
  readonly version: number;
}

export interface DeliveryReadStore {
  /** Returns only a same-organization Delivery inside the principal's live DELIVERY scope. */
  getDelivery(principal: AuthorizationPrincipal, deliveryId: string): Promise<DeliveryDetailApi | undefined>;
  getOrderDelivery?(principal: AuthorizationPrincipal, orderId: string): Promise<DeliveryDetailApi | undefined>;
  listDeliveryActivity?(principal: AuthorizationPrincipal, deliveryId: string, query: DeliveryActivityQuery): Promise<DeliveryActivityPageApi | undefined>;
  listDeliveries?(principal: AuthorizationPrincipal, query: DeliveryListQuery): Promise<DeliveryPageApi>;
}
