import { operations, type V2OperationId as OperationId } from './web-v2-client';

export type V2OperationId = OperationId;

export const INVENTORY_RECEIVABLE_OPERATION_IDS = [
  'listInventoryBalancesV2', 'listInventoryMovementsV2', 'listInventoryReservationsV2', 'getInventoryReservationV2',
  'releaseInventoryReservationV2', 'issueInventoryReservationV2', 'listSimpleInventoryObservationsV2', 'createSimpleInventoryObservationV2',
  'getSimpleInventoryObservationV2', 'getInventoryOperationV2', 'createInitialReceiptV2', 'createInventoryReceiptV2', 'createInventoryAdjustmentV2',
  'reverseInventoryOperationV2', 'listPaymentsV2', 'createPaymentV2', 'getPaymentV2', 'attachPaymentProofV2', 'submitPaymentReviewV2', 'reviewPaymentV2', 'reversePaymentV2',
] as const satisfies readonly V2OperationId[];

export interface V2RequestOptions {
  readonly pathParams?: Readonly<Record<string, string>>;
  readonly body?: unknown;
  readonly etag?: string;
  readonly idempotencyKey?: string;
  readonly cursor?: string;
  readonly pageSize?: number;
  readonly [key: string]: unknown;
}

const LIST_QUERY_KEYS: Readonly<Record<string, readonly string[]>> = {
  listInventoryBalancesV2: ['skuId', 'locationId', 'belowThreshold', 'sort'],
  listInventoryMovementsV2: ['skuId', 'locationId', 'operationId', 'reservationId', 'movementType', 'sort'],
  listInventoryReservationsV2: ['status', 'skuId', 'locationId', 'orderId', 'paymentId', 'sort'],
  listSimpleInventoryObservationsV2: ['skuId', 'availabilityStatus', 'sort'],
  listPaymentsV2: ['status', 'paymentType', 'orderId', 'sort'],
};

const QUERY_NAMES: Readonly<Record<string, string>> = {
  skuId: 'filter[skuId]',
  locationId: 'filter[locationId]',
  belowThreshold: 'filter[belowThreshold]',
  operationId: 'filter[operationId]',
  reservationId: 'filter[reservationId]',
  movementType: 'filter[movementType]',
  status: 'filter[status]',
  orderId: 'filter[orderId]',
  paymentId: 'filter[paymentId]',
  availabilityStatus: 'filter[availabilityStatus]',
  paymentType: 'filter[paymentType]',
  sort: 'sort',
};

/** Builds a request descriptor from the frozen v2 operation table. */
export function createV2Request(operationId: V2OperationId, options: V2RequestOptions = {}): {
  apiVersion: 'v2';
  method: string;
  href: string;
  operationId: V2OperationId;
  requiresCsrf: boolean;
  body?: unknown;
  etag?: string;
  idempotencyKey?: string;
} {
  const operation = operations[operationId];
  if (operation === undefined) throw new Error(`Unknown v2 generated operationId: ${operationId}.`);
  const pathParams = options.pathParams ?? {};
  const path = operation.path.replace(/\{([^}]+)\}/g, (_match, name: string) => {
    const value = pathParams[name] ?? options[name];
    if (typeof value !== 'string' || value.length === 0) throw new Error(`Missing v2 path parameter: ${name}`);
    return encodeURIComponent(value);
  });
  const queryKeys = LIST_QUERY_KEYS[operationId];
  const query = new URLSearchParams();
  if (queryKeys !== undefined) {
    const unknown = Object.keys(options).filter((key) => ![
      ...queryKeys,
      'cursor', 'pageSize', 'pathParams', 'body', 'etag', 'idempotencyKey',
    ].includes(key));
    if (unknown.length > 0) throw new Error(`Unknown v2 query parameter: ${unknown[0]}`);
    for (const key of queryKeys) {
      const value = options[key];
      if (value !== undefined && value !== null && value !== '') query.set(QUERY_NAMES[key] ?? key, String(value));
    }
    if (options.cursor !== undefined && options.cursor !== '') query.set('page[after]', options.cursor);
    query.set('page[size]', String(options.pageSize ?? 20));
  }
  const queryString = query.toString();
  const href = `/api/v2${path}${queryString.length > 0 ? `?${queryString}` : ''}`;
  const body = options.body !== undefined ? { body: options.body } : bodyFromOptions(operation.method, operationId, options);
  const requiresCsrf = operation.parameters?.some((parameter) => parameter.in === 'header' && parameter.name.toLowerCase() === 'x-csrf-token' && parameter.required === true) ?? false;
  return {
    apiVersion: 'v2',
    method: operation.method,
    href,
    operationId,
    requiresCsrf,
    ...body,
    ...(options.etag === undefined ? {} : { etag: options.etag }),
    ...(options.idempotencyKey === undefined ? {} : { idempotencyKey: options.idempotencyKey }),
  };
}

function bodyFromOptions(method: string, operationId: string, options: V2RequestOptions): { body?: unknown } {
  if (method === 'GET' || method === 'HEAD' || operationId === 'getCommandStatusV2') return {};
  const reserved = new Set(['pathParams', 'body', 'etag', 'idempotencyKey', 'cursor', 'pageSize']);
  const body = Object.fromEntries(Object.entries(options).filter(([key, value]) => !reserved.has(key) && value !== undefined));
  return { body };
}
