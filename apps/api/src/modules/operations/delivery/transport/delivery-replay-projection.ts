import type { DeliveryDetailApi } from '../application/delivery-read.ports.js';

type VisibleReference = {
  readonly visibility: 'VISIBLE' | 'REDACTED';
  readonly id: string | null;
  readonly label: string | null;
};

/** Preserve the accepted response facts while intersecting its sensitive fields with live visibility. */
export function projectDeliveryReplayReceipt(stored: DeliveryDetailApi, current: DeliveryDetailApi): DeliveryDetailApi {
  const currentlyVisibleFiles = new Set(current.evidence.map(({ id }) => id));
  return {
    ...stored,
    order: projectReference(stored.order, current.order),
    owner: stored.owner === null ? null : projectReference(stored.owner, current.owner),
    ownerGroup: projectReference(stored.ownerGroup, current.ownerGroup),
    audit: {
      ...stored.audit,
      createdBy: projectReference(stored.audit.createdBy, current.audit.createdBy),
      updatedBy: projectReference(stored.audit.updatedBy, current.audit.updatedBy),
    },
    evidence: stored.evidence.filter(({ id }) => currentlyVisibleFiles.has(id)),
  };
}

function projectReference<T extends VisibleReference>(stored: T, current: T | null | undefined): T {
  if (stored.visibility === 'VISIBLE' && stored.id !== null
    && current?.visibility === 'VISIBLE' && current.id === stored.id) return stored;
  return {
    ...stored,
    visibility: 'REDACTED',
    id: null,
    label: null,
    ...('href' in stored ? { href: null } : {}),
  } as T;
}
