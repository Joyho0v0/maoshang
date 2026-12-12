import type { components } from '../../../../packages/contracts/openapi/v2/types.js';

import type { SessionRuntime } from './session-runtime';
import type { V2RequestOptions } from './v2-contract';

type Schema = components['schemas'];
export type InventoryBalance = Schema['InventoryBalanceV2'];
export type InventoryMovement = Schema['InventoryMovementV2'];
export type InventoryReservation = Schema['InventoryReservationV2'];
export type InventoryReservationCommandResult = Schema['InventoryReservationCommandResultV2'];
export type InventoryObservation = Schema['SimpleInventoryObservationV2'];
export type InventoryOperation = Schema['InventoryOperationV2'];
export type Payment = Schema['PaymentSummaryV2'];
export type PaymentDetail = Schema['PaymentDetailV2'];
export type InventoryBalancePage = Schema['InventoryBalancePageV2'];
export type InventoryMovementPage = Schema['InventoryMovementPageV2'];
export type InventoryReservationPage = Schema['InventoryReservationPageV2'];
export type InventoryObservationPage = Schema['SimpleInventoryObservationPageV2'];
export type PaymentPage = Schema['PaymentPageV2'];
export type InventoryLineRequest = Schema['InventoryLineRequestV2'];
export type InventoryReservationReleaseRequest = Schema['InventoryReservationReleaseRequestV2'];
export type InventoryReservationIssueRequest = Schema['InventoryReservationIssueRequestV2'];
export type InventoryObservationCreateRequest = Schema['InventoryObservationCreateRequestV2'];
export type InventoryInitialReceiptCreateRequest = Schema['InventoryInitialReceiptCreateRequestV2'];
export type InventoryReceiptCreateRequest = Schema['InventoryReceiptCreateRequestV2'];
export type InventoryAdjustmentCreateRequest = Schema['InventoryAdjustmentCreateRequestV2'];
export type InventoryOperationReverseRequest = Schema['InventoryOperationReverseRequestV2'];
export type PaymentCreateRequest = Schema['PaymentCreateRequestV2'];
export type PaymentProofCreateRequest = Schema['PaymentProofCreateRequestV2'];
export type PaymentSubmitReviewRequest = Schema['PaymentSubmitReviewRequestV2'];
export type PaymentReviewRequest = Schema['PaymentReviewRequestV2'];
export type PaymentReverseRequest = Schema['PaymentReverseRequestV2'];

export interface V2ListOptions extends V2RequestOptions {
  readonly cursor?: string;
  readonly pageSize?: number;
}

export interface V2ResourceResult<T> {
  readonly kind?: 'resource';
  readonly data: T;
  readonly etag?: string;
  readonly requestId?: string;
}

export interface V2PendingMutation<T> {
  readonly kind: 'pending';
  readonly commandId: string;
  readonly operationId: string;
  readonly idempotencyKey: string;
  readonly canonicalBody?: string;
  readonly etag?: string;
  readonly state: 'IN_PROGRESS' | 'RECOVERY_REQUIRED' | 'RESULT_UNKNOWN';
  readonly recover: () => Promise<V2MutationResult<T>>;
}

export type V2MutationResult<T> = V2ResourceResult<T> | V2PendingMutation<T>;

export interface InventoryReceivablesApi {
  readonly userId: string | undefined;
  readonly capabilities: readonly string[] | undefined;
  listBalances(options?: V2ListOptions): Promise<InventoryBalancePage>;
  listMovements(options?: V2ListOptions): Promise<InventoryMovementPage>;
  listReservations(options?: V2ListOptions): Promise<InventoryReservationPage>;
  getReservation(id: string): Promise<V2ResourceResult<InventoryReservation>>;
  releaseReservation(id: string, input: InventoryReservationReleaseRequest, etag: string): Promise<V2MutationResult<InventoryReservationCommandResult>>;
  issueReservation(id: string, input: InventoryReservationIssueRequest, etag: string): Promise<V2MutationResult<InventoryReservationCommandResult>>;
  listObservations(options?: V2ListOptions): Promise<InventoryObservationPage>;
  createObservation(input: InventoryObservationCreateRequest): Promise<V2MutationResult<InventoryObservation>>;
  getObservation(id: string): Promise<V2ResourceResult<InventoryObservation>>;
  getOperation(id: string): Promise<V2ResourceResult<InventoryOperation>>;
  createInitialReceipt(input: InventoryInitialReceiptCreateRequest): Promise<V2MutationResult<InventoryOperation>>;
  createReceipt(input: InventoryReceiptCreateRequest): Promise<V2MutationResult<InventoryOperation>>;
  createAdjustment(input: InventoryAdjustmentCreateRequest): Promise<V2MutationResult<InventoryOperation>>;
  reverseOperation(id: string, input: InventoryOperationReverseRequest, etag: string): Promise<V2MutationResult<InventoryOperation>>;
  listPayments(options?: V2ListOptions): Promise<PaymentPage>;
  createPayment(input: PaymentCreateRequest): Promise<V2MutationResult<PaymentDetail>>;
  getPayment(id: string): Promise<V2ResourceResult<PaymentDetail>>;
  attachPaymentProof(id: string, input: PaymentProofCreateRequest, etag: string): Promise<V2MutationResult<PaymentDetail>>;
  submitPaymentReview(id: string, input: PaymentSubmitReviewRequest, etag: string): Promise<V2MutationResult<PaymentDetail>>;
  reviewPayment(id: string, input: PaymentReviewRequest, etag: string): Promise<V2MutationResult<PaymentDetail>>;
  reversePayment(id: string, input: PaymentReverseRequest, etag: string): Promise<V2MutationResult<PaymentDetail>>;
}

export const INVENTORY_API_KEY = Symbol('inventory-receivables-api');

export function requireInventoryApi(api: InventoryReceivablesApi | undefined): InventoryReceivablesApi {
  if (api === undefined) throw new Error('Inventory API provider is missing.');
  return api;
}

export function createProductionInventoryApi(runtime: SessionRuntime): InventoryReceivablesApi {
  let implementation: Promise<InventoryReceivablesApi> | undefined;
  const load = (): Promise<InventoryReceivablesApi> => {
    implementation ??= import('./inventory-api-production').then(({ createProductionInventoryApi: createRuntimeApi }) => createRuntimeApi(runtime));
    return implementation;
  };
  return {
    get userId(): string | undefined {
      return runtime.snapshot.user?.id;
    },
    get capabilities(): readonly string[] | undefined {
      return runtime.snapshot.identity?.capabilities;
    },
    listBalances: (options) => load().then((api) => api.listBalances(options)),
    listMovements: (options) => load().then((api) => api.listMovements(options)),
    listReservations: (options) => load().then((api) => api.listReservations(options)),
    getReservation: (id) => load().then((api) => api.getReservation(id)),
    releaseReservation: (id, input, etag) => load().then((api) => api.releaseReservation(id, input, etag)),
    issueReservation: (id, input, etag) => load().then((api) => api.issueReservation(id, input, etag)),
    listObservations: (options) => load().then((api) => api.listObservations(options)),
    createObservation: (input) => load().then((api) => api.createObservation(input)),
    getObservation: (id) => load().then((api) => api.getObservation(id)),
    getOperation: (id) => load().then((api) => api.getOperation(id)),
    createInitialReceipt: (input) => load().then((api) => api.createInitialReceipt(input)),
    createReceipt: (input) => load().then((api) => api.createReceipt(input)),
    createAdjustment: (input) => load().then((api) => api.createAdjustment(input)),
    reverseOperation: (id, input, etag) => load().then((api) => api.reverseOperation(id, input, etag)),
    listPayments: (options) => load().then((api) => api.listPayments(options)),
    createPayment: (input) => load().then((api) => api.createPayment(input)),
    getPayment: (id) => load().then((api) => api.getPayment(id)),
    attachPaymentProof: (id, input, etag) => load().then((api) => api.attachPaymentProof(id, input, etag)),
    submitPaymentReview: (id, input, etag) => load().then((api) => api.submitPaymentReview(id, input, etag)),
    reviewPayment: (id, input, etag) => load().then((api) => api.reviewPayment(id, input, etag)),
    reversePayment: (id, input, etag) => load().then((api) => api.reversePayment(id, input, etag)),
  };
}

export function isV2PendingMutation<T>(result: V2MutationResult<T>): result is V2PendingMutation<T> {
  return result.kind === 'pending';
}

export async function resolveV2Mutation<T>(result: V2MutationResult<T>): Promise<V2ResourceResult<T>> {
  let current = result;
  while (isV2PendingMutation(current)) current = await current.recover();
  return current;
}
