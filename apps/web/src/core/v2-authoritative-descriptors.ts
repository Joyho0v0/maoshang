export type V2AuthoritativeOperationId =
  | 'getInventoryReservationV2'
  | 'getInventoryOperationV2'
  | 'getSimpleInventoryObservationV2'
  | 'getPaymentV2';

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
  if (match === null || match[1] === undefined) throw new Error(`Invalid v2 authoritative href: ${href}`);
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
