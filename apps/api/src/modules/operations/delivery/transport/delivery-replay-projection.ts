import type { DeliveryDetailApi } from '../application/delivery-read.ports.js';

type VisibleReference = {
  readonly visibility: 'VISIBLE' | 'REDACTED';
  readonly id: string | null;
  readonly label: string | null;
};

/** Preserve the accepted response facts while intersecting its sensitive fields with live visibility. */
export function projectDeliveryReplayReceipt(stored: DeliveryDetailApi, current: DeliveryDetailApi, visibleIdentityIds: ReadonlySet<string>): DeliveryDetailApi {
  const currentlyVisibleFiles = new Set(current.evidence.map(({ id }) => id));
  return {
    ...stored,
    order: projectReference(stored.order, current.order),
    owner: projectIdentityReference(stored.owner, visibleIdentityIds),
    ownerGroup: projectReference(stored.ownerGroup, current.ownerGroup),
    audit: {
      ...stored.audit,
      createdBy: projectIdentityReference(stored.audit.createdBy, visibleIdentityIds),
      updatedBy: projectIdentityReference(stored.audit.updatedBy, visibleIdentityIds),
    },
    capabilities: stored.capabilities.filter((capability) => current.capabilities.includes(capability)),
    allowedTransitions: stored.allowedTransitions.filter((transition) => current.allowedTransitions.some((live) =>
      live.action === transition.action
      && live.operationId === transition.operationId
      && live.targetStatus === transition.targetStatus
      && live.targetMilestone === transition.targetMilestone)),
    evidence: stored.evidence.filter(({ id }) => currentlyVisibleFiles.has(id)),
  };
}

function projectIdentityReference<T extends VisibleReference>(stored: T, visibleIdentityIds: ReadonlySet<string>): T;
function projectIdentityReference<T extends VisibleReference>(stored: T | null, visibleIdentityIds: ReadonlySet<string>): T | null;
function projectIdentityReference<T extends VisibleReference>(stored: T | null, visibleIdentityIds: ReadonlySet<string>): T | null {
  if (stored === null) return null;
  return stored.visibility === 'VISIBLE' && stored.id !== null && visibleIdentityIds.has(stored.id)
    ? stored
    : redact(stored);
}

function projectReference<T extends VisibleReference>(stored: T, current: T | null | undefined): T {
  if (stored.visibility === 'VISIBLE' && stored.id !== null
    && current?.visibility === 'VISIBLE' && current.id === stored.id) return stored;
  return redact(stored);
}

function redact<T extends VisibleReference>(stored: T): T {
  return {
    ...stored,
    visibility: 'REDACTED',
    id: null,
    label: null,
    ...('href' in stored ? { href: null } : {}),
  } as T;
}
