import type { AuthorizationPrincipal } from '../../../identity/domain/authz.js';
import type {
  DeliveryMilestoneCode,
  DeliverySnapshot,
  DeliveryTransition,
} from '../domain/delivery.js';

export interface DeliverySnapshotReader {
  load(organizationId: string, deliveryId: string): Promise<DeliverySnapshot | undefined>;
}

export interface DeliveryPreparationContext {
  readonly principal: AuthorizationPrincipal;
  readonly deliveryId: string;
  readonly expectedVersion: number;
}

export interface PreparedDeliveryTransition {
  readonly operationId: 'startDeliveryV2' | 'completeDeliveryMilestoneV2';
  readonly expectedVersion: number;
  readonly transition: DeliveryTransition;
}

export interface DeliveryStartInput {
  readonly actualAt: string;
}

export interface DeliveryCompleteMilestoneInput {
  readonly actualAt: string;
  readonly location?: string | null;
  readonly note?: string | null;
}

export type DeliveryPrepareMilestoneCode = DeliveryMilestoneCode;
