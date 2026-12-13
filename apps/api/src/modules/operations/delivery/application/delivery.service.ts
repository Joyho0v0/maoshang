import { authorize, type AuthorizationPrincipal } from '../../../identity/domain/authz.js';
import { DomainProblemError } from '../../../../common/http/domain-error.js';
import {
  Delivery,
  DeliveryDomainError,
  type DeliveryMilestoneCode,
  type DeliverySnapshot,
} from '../domain/delivery.js';
import type {
  DeliveryCompleteMilestoneInput,
  DeliveryPreparationContext,
  DeliverySnapshotReader,
  DeliveryStartInput,
  PreparedDeliveryTransition,
} from './delivery.ports.js';

export class DeliveryApplicationService {
  constructor(private readonly reader: DeliverySnapshotReader) {
    if (reader === null || typeof reader !== 'object' || typeof reader.load !== 'function') {
      throw internalError();
    }
  }

  async prepareStart(context: DeliveryPreparationContext, input: DeliveryStartInput): Promise<PreparedDeliveryTransition> {
    const { delivery, snapshot, expectedVersion } = await this.loadAuthorized(context);
    try {
      return {
        operationId: 'startDeliveryV2',
        expectedVersion,
        transition: delivery.start(input),
      };
    } catch (error) {
      throw this.mapDomainError(error, 'startDeliveryV2', snapshot);
    }
  }

  async prepareCompleteMilestone(
    context: DeliveryPreparationContext,
    code: DeliveryMilestoneCode,
    input: DeliveryCompleteMilestoneInput,
  ): Promise<PreparedDeliveryTransition> {
    const { delivery, snapshot, expectedVersion } = await this.loadAuthorized(context);
    try {
      return {
        operationId: 'completeDeliveryMilestoneV2',
        expectedVersion,
        transition: delivery.completeMilestone(code, input),
      };
    } catch (error) {
      throw this.mapDomainError(error, 'completeDeliveryMilestoneV2', snapshot);
    }
  }

  private async loadAuthorized(context: DeliveryPreparationContext): Promise<{ delivery: Delivery; snapshot: DeliverySnapshot; expectedVersion: number }> {
    if (context === null || typeof context !== 'object') throw internalError();
    const principal = context.principal as AuthorizationPrincipal | undefined;
    if (principal === undefined || principal === null) throw new DomainProblemError('AUTHENTICATION_REQUIRED', 401);
    if (typeof context.deliveryId !== 'string' || context.deliveryId.trim() === '') throw internalError();
    if (principal.status !== 'ACTIVE' || !principal.permissions?.has('delivery.progress')) {
      throw new DomainProblemError('PERMISSION_DENIED', 403);
    }

    const grant = principal.scopes?.get('DELIVERY');
    if (grant === undefined || grant.resourceType !== 'DELIVERY') throw new DomainProblemError('PERMISSION_DENIED', 403);
    if (grant.scopeType === 'GROUP_SET' && grant.groupIds.length === 0) throw new DomainProblemError('RESOURCE_NOT_FOUND', 404);

    let snapshot: DeliverySnapshot | undefined;
    try {
      snapshot = await this.reader.load(principal.organizationId, context.deliveryId);
    } catch (error) {
      if (error instanceof DomainProblemError) throw error;
      throw internalError();
    }
    if (snapshot === undefined) {
      throw new DomainProblemError('RESOURCE_NOT_FOUND', 404);
    }
    if (snapshot === null || typeof snapshot !== 'object' || typeof snapshot.organizationId !== 'string' || typeof snapshot.id !== 'string') {
      throw internalError();
    }
    if (snapshot.organizationId !== principal.organizationId) {
      throw new DomainProblemError('RESOURCE_NOT_FOUND', 404);
    }
    if (snapshot.id !== context.deliveryId) throw internalError();

    const resource = {
      organizationId: snapshot.organizationId,
      resourceType: 'DELIVERY',
      ...(snapshot.ownerUserId === null ? {} : { ownerUserId: snapshot.ownerUserId }),
      ...(snapshot.ownerGroupId === null ? {} : { businessGroupId: snapshot.ownerGroupId }),
    };
    if (!authorize(principal, 'delivery.progress', resource)) throw new DomainProblemError('RESOURCE_NOT_FOUND', 404);

    let delivery: Delivery;
    try {
      delivery = Delivery.fromSnapshot(snapshot);
    } catch {
      throw internalError();
    }
    if (!Number.isInteger(context.expectedVersion) || context.expectedVersion < 1) throw internalError();
    if (snapshot.version !== context.expectedVersion) {
      throw new DomainProblemError('PRECONDITION_FAILED', 412, {
        kind: 'VERSION_CONFLICT',
        currentVersion: snapshot.version,
        currentEtag: `"v${snapshot.version}"`,
        resourceHref: `/api/v2/deliveries/${snapshot.id}`,
      });
    }
    return { delivery, snapshot, expectedVersion: context.expectedVersion };
  }

  private mapDomainError(error: unknown, operationId: 'startDeliveryV2' | 'completeDeliveryMilestoneV2', snapshot: DeliverySnapshot): DomainProblemError {
    if (!(error instanceof DeliveryDomainError)) return internalError();
    if (['INVALID_STATE', 'BLOCKING_EXCEPTION', 'MILESTONE_OUT_OF_ORDER', 'MILESTONE_ALREADY_COMPLETED'].includes(error.code)) {
      return new DomainProblemError('STATE_CONFLICT', 409, {
        kind: 'STATE_CONFLICT',
        resourceType: 'DELIVERY',
        resourceId: snapshot.id,
        reasonCode: error.code,
        currentState: snapshot.status,
      });
    }
    if (operationId === 'completeDeliveryMilestoneV2' && error.code === 'INVALID_ACTUAL_AT') {
      return new DomainProblemError('VALIDATION_FAILED', 400, {
        kind: 'VALIDATION',
        violations: [{ field: 'actualAt', code: 'INVALID_ACTUAL_AT', message: 'actualAt must be a valid timestamp.' }],
      });
    }
    return internalError();
  }
}

function internalError(): DomainProblemError {
  return new DomainProblemError('INTERNAL_ERROR', 500);
}
