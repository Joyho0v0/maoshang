export type V2AuthoritativeOperationId =
  | 'getInventoryReservationV2'
  | 'getInventoryOperationV2'
  | 'getSimpleInventoryObservationV2'
  | 'getPaymentV2'
  | 'listDocumentsV2'
  | 'listOrderDocumentsV2'
  | 'getDocumentV2'
  | 'listDocumentVersionsV2'
  | 'getDocumentVersionV2'
  | 'listDocumentActivityV2'
  | 'listDeliveriesV2'
  | 'getOrderDeliveryV2'
  | 'getDeliveryV2'
  | 'listDeliveryActivityV2'
  | 'listTasksV2'
  | 'getTaskV2'
  | 'listTaskActivityV2'
  | 'listTaskCommentsV2'
  | 'getWorkbenchSummaryV2'
  | 'getCurrentOrganizationTreeV2'
  | 'listOrganizationUsersV2'
  | 'getGrantableAccessCatalogV2';

interface AuthoritativeDescriptor {
  readonly operationId: V2AuthoritativeOperationId;
  readonly pattern: RegExp;
  readonly pathParameter: string;
}

const AUTHORITATIVE_DESCRIPTORS: readonly AuthoritativeDescriptor[] = [
  { operationId: 'getInventoryReservationV2', pattern: /^\/api\/v2\/inventory\/reservations\/([^/]+)$/, pathParameter: 'reservationId' },
  { operationId: 'getInventoryOperationV2', pattern: /^\/api\/v2\/inventory\/operations\/([^/]+)$/, pathParameter: 'operationId' },
  { operationId: 'getSimpleInventoryObservationV2', pattern: /^\/api\/v2\/inventory\/observations\/([^/]+)$/, pathParameter: 'observationId' },
  { operationId: 'getPaymentV2', pattern: /^\/api\/v2\/payments\/([^/]+)$/, pathParameter: 'paymentId' },
  { operationId: 'getDocumentVersionV2', pattern: /^\/api\/v2\/documents\/([^/]+)\/versions\/([^/]+)$/, pathParameter: 'versionId' },
  { operationId: 'listDocumentVersionsV2', pattern: /^\/api\/v2\/documents\/([^/]+)\/versions$/, pathParameter: 'documentId' },
  { operationId: 'listDocumentActivityV2', pattern: /^\/api\/v2\/documents\/([^/]+)\/activity$/, pathParameter: 'documentId' },
  { operationId: 'listOrderDocumentsV2', pattern: /^\/api\/v2\/orders\/([^/]+)\/documents$/, pathParameter: 'orderId' },
  { operationId: 'getDocumentV2', pattern: /^\/api\/v2\/documents\/([^/]+)$/, pathParameter: 'documentId' },
  { operationId: 'listDocumentsV2', pattern: /^\/api\/v2\/documents$/, pathParameter: '' },
  { operationId: 'listDeliveryActivityV2', pattern: /^\/api\/v2\/deliveries\/([^/]+)\/activity$/, pathParameter: 'deliveryId' },
  { operationId: 'getOrderDeliveryV2', pattern: /^\/api\/v2\/orders\/([^/]+)\/delivery$/, pathParameter: 'orderId' },
  { operationId: 'getDeliveryV2', pattern: /^\/api\/v2\/deliveries\/([^/]+)$/, pathParameter: 'deliveryId' },
  { operationId: 'listDeliveriesV2', pattern: /^\/api\/v2\/deliveries$/, pathParameter: '' },
  { operationId: 'listTaskActivityV2', pattern: /^\/api\/v2\/tasks\/([^/]+)\/activity$/, pathParameter: 'taskId' },
  { operationId: 'listTaskCommentsV2', pattern: /^\/api\/v2\/tasks\/([^/]+)\/comments$/, pathParameter: 'taskId' },
  { operationId: 'getTaskV2', pattern: /^\/api\/v2\/tasks\/([^/]+)$/, pathParameter: 'taskId' },
  { operationId: 'listTasksV2', pattern: /^\/api\/v2\/tasks$/, pathParameter: '' },
  { operationId: 'getWorkbenchSummaryV2', pattern: /^\/api\/v2\/workbench\/summary$/, pathParameter: '' },
  { operationId: 'getCurrentOrganizationTreeV2', pattern: /^\/api\/v2\/organizations\/current\/tree$/, pathParameter: '' },
  { operationId: 'listOrganizationUsersV2', pattern: /^\/api\/v2\/organizations\/([^/]+)\/users$/, pathParameter: 'organizationId' },
  { operationId: 'getGrantableAccessCatalogV2', pattern: /^\/api\/v2\/organizations\/([^/]+)\/grantable-access$/, pathParameter: 'organizationId' },
];

export interface V2AuthoritativeRequest {
  readonly apiVersion: 'v2';
  readonly method: 'GET';
  readonly href: string;
  readonly operationId: V2AuthoritativeOperationId;
  readonly requiresCsrf: false;
}

export interface V2CommandStatusReferences {
  readonly resourceHref: string | null;
  readonly resultHref: string | null;
}

/**
 * Resolves only the four frozen v2 authoritative resource references. A
 * command result must never turn an arbitrary href into a v1 request.
 */
export function resolveV2AuthoritativeRequest(href: string): V2AuthoritativeRequest {
  const origin = typeof location === 'undefined' ? 'http://localhost' : location.origin;
  const url = new URL(href, origin);
  if (url.origin !== origin) throw new Error(`Unsafe v2 authoritative href: ${href}`);
  const descriptor = AUTHORITATIVE_DESCRIPTORS.find((candidate) => candidate.pattern.test(url.pathname));
  if (descriptor === undefined) throw new Error(`Unsupported v2 authoritative href: ${href}`);
  const match = descriptor.pattern.exec(url.pathname);
  if (match === null || (descriptor.pathParameter !== '' && match[1] === undefined)) {
    throw new Error(`Invalid v2 authoritative href: ${href}`);
  }
  const path = url.pathname;
  return {
    apiVersion: 'v2',
    method: 'GET',
    href: `${path}${url.search}`,
    operationId: descriptor.operationId,
    requiresCsrf: false,
  };
}

/**
 * Reservation commands return two authoritative resources.  Keep this
 * mapping explicit so a terminal command status can never turn an href into
 * an unversioned or v1 request, and so ISSUE/RELEASE retain their original
 * operation identity while rebuilding the command result.
 */
export function resolveV2AuthoritativeRequests(
  operationId: string,
  references: V2CommandStatusReferences,
): readonly V2AuthoritativeRequest[] {
  // Candidate TaskComment commands return a TaskCommentV2 wire result, but
  // intentionally have no GET TaskComment operation. The caller keeps the
  // terminal receipt and refreshes listTaskCommentsV2 instead.
  if (operationId === 'createTaskCommentV2' || operationId === 'detachTaskCommentAttachmentV2') return [];
  if (operationId !== 'issueInventoryReservationV2' && operationId !== 'releaseInventoryReservationV2') {
    const href = references.resourceHref ?? references.resultHref;
    if (href === null) throw new Error('Command succeeded without an authoritative resource reference.');
    return [resolveV2AuthoritativeRequest(href)];
  }

  if (references.resourceHref === null || references.resultHref === null) {
    throw new Error('Reservation command succeeded without both authoritative resource references.');
  }
  const reservation = resolveV2AuthoritativeRequest(references.resourceHref);
  const operation = resolveV2AuthoritativeRequest(references.resultHref);
  if (reservation.operationId !== 'getInventoryReservationV2') {
    throw new Error(`Reservation command resource href is not a reservation: ${references.resourceHref}`);
  }
  if (operation.operationId !== 'getInventoryOperationV2') {
    throw new Error(`Reservation command result href is not an operation: ${references.resultHref}`);
  }
  return [reservation, operation];
}
