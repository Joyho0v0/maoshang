import type { components } from '../../../../packages/contracts/openapi/v2/types.js';

import type { SessionRuntime } from './session-runtime';
import { createIdempotencyKey, stableStringify } from './security';
import { createV2Request, type V2RequestOptions } from './v2-contract';
import type { ApiRequest, CommandExecutionResponse, HttpResponse } from './types';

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
  const read = async <T>(request: ApiRequest): Promise<V2ResourceResult<T>> => responseWithMetadata(await runtime.request<T>(request));
  const readPage = async <T>(request: ApiRequest): Promise<T> => (await runtime.request<T>(request)).data;
  const command = async <T>(request: ApiRequest): Promise<V2MutationResult<T>> => {
    const idempotencyKey = request.idempotencyKey ?? createIdempotencyKey();
    try {
      const response = await runtime.executeCommand({ ...request, apiVersion: 'v2', idempotencyKey }) as CommandExecutionResponse<T>;
      return response.status === 202
        ? pendingMutation(runtime, response.commandId, idempotencyKey, request, 'IN_PROGRESS')
        : responseWithMetadata(response);
    } catch (error) {
      const pending = runtime.pendingCommands.findByIdempotencyKey(idempotencyKey);
      if (pending?.status === 'in-flight' && (pending.state === 'result-unknown' || pending.state === 'querying-status')) {
        return pendingMutation(runtime, pending.id, idempotencyKey, request, 'RESULT_UNKNOWN');
      }
      throw error;
    }
  };

  const request = (operationId: Parameters<typeof createV2Request>[0], options: V2RequestOptions = {}): ApiRequest => createV2Request(operationId, options);
  return {
    get userId(): string | undefined {
      return runtime.snapshot.user?.id;
    },
    get capabilities(): readonly string[] | undefined {
      return runtime.snapshot.identity?.capabilities;
    },
    listBalances: (options) => readPage<InventoryBalancePage>(request('listInventoryBalancesV2', options)),
    listMovements: (options) => readPage<InventoryMovementPage>(request('listInventoryMovementsV2', options)),
    listReservations: (options) => readPage<InventoryReservationPage>(request('listInventoryReservationsV2', options)),
    getReservation: (id) => read<InventoryReservation>(request('getInventoryReservationV2', { pathParams: { reservationId: id } })),
    releaseReservation: (id, input, etag) => command<InventoryReservationCommandResult>(request('releaseInventoryReservationV2', { pathParams: { reservationId: id }, body: input, etag })),
    issueReservation: (id, input, etag) => command<InventoryReservationCommandResult>(request('issueInventoryReservationV2', { pathParams: { reservationId: id }, body: input, etag })),
    listObservations: (options) => readPage<InventoryObservationPage>(request('listSimpleInventoryObservationsV2', options)),
    createObservation: (input) => command<InventoryObservation>(request('createSimpleInventoryObservationV2', { body: input })),
    getObservation: (id) => read<InventoryObservation>(request('getSimpleInventoryObservationV2', { pathParams: { observationId: id } })),
    getOperation: (id) => read<InventoryOperation>(request('getInventoryOperationV2', { pathParams: { operationId: id } })),
    createInitialReceipt: (input) => command<InventoryOperation>(request('createInitialReceiptV2', { body: input })),
    createReceipt: (input) => command<InventoryOperation>(request('createInventoryReceiptV2', { body: input })),
    createAdjustment: (input) => command<InventoryOperation>(request('createInventoryAdjustmentV2', { body: input })),
    reverseOperation: (id, input, etag) => command<InventoryOperation>(request('reverseInventoryOperationV2', { pathParams: { operationId: id }, body: input, etag })),
    listPayments: (options) => readPage<PaymentPage>(request('listPaymentsV2', options)),
    createPayment: (input) => command<PaymentDetail>(request('createPaymentV2', { body: input })),
    getPayment: (id) => read<PaymentDetail>(request('getPaymentV2', { pathParams: { paymentId: id } })),
    attachPaymentProof: (id, input, etag) => command<PaymentDetail>(request('attachPaymentProofV2', { pathParams: { paymentId: id }, body: input, etag })),
    submitPaymentReview: (id, input, etag) => command<PaymentDetail>(request('submitPaymentReviewV2', { pathParams: { paymentId: id }, body: input, etag })),
    reviewPayment: (id, input, etag) => command<PaymentDetail>(request('reviewPaymentV2', { pathParams: { paymentId: id }, body: input, etag })),
    reversePayment: (id, input, etag) => command<PaymentDetail>(request('reversePaymentV2', { pathParams: { paymentId: id }, body: input, etag })),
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

function pendingMutation<T>(runtime: SessionRuntime, commandId: string, idempotencyKey: string, request: ApiRequest, state: V2PendingMutation<T>['state']): V2PendingMutation<T> {
  const pending = runtime.pendingCommands.get(commandId);
  return {
    kind: 'pending',
    commandId,
    operationId: request.operationId ?? pending?.operationId ?? '',
    idempotencyKey,
    ...(request.body === undefined ? {} : { canonicalBody: stableStringify(request.body) }),
    ...(request.etag === undefined ? {} : { etag: request.etag }),
    state,
    recover: async () => {
      const response = await runtime.recoverPendingCommand(commandId);
      if (response.status === 202) {
        const current = runtime.pendingCommands.get(commandId);
        if (current === undefined) throw new Error('The pending v2 command disappeared during recovery.');
        return pendingMutation<T>(runtime, commandId, idempotencyKey, request, 'IN_PROGRESS');
      }
      return responseWithMetadata(response as HttpResponse<T>);
    },
  };
}

function responseWithMetadata<T>(response: HttpResponse<T>): V2ResourceResult<T> {
  const etag = response.headers.ETag ?? response.headers.etag;
  const requestId = response.headers['X-Request-ID'] ?? response.headers['X-Request-Id'];
  return { kind: 'resource', data: response.data, ...(etag === undefined ? {} : { etag }), ...(requestId === undefined ? {} : { requestId }) };
}
