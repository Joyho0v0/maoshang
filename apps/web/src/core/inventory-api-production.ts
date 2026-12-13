import type { SessionRuntime } from './session-runtime';
import { createIdempotencyKey, stableStringify } from './security';
import { createV2Request, type V2RequestOptions } from './v2-contract';
import type { ApiRequest, CommandExecutionResponse, HttpResponse } from './types';
import type {
  InventoryBalancePage,
  InventoryObservation,
  InventoryObservationPage,
  InventoryOperation,
  InventoryReceivablesApi,
  InventoryReservation,
  InventoryReservationCommandResult,
  InventoryReservationPage,
  InventoryReservationReleaseRequest,
  InventoryReservationIssueRequest,
  InventoryMovementPage,
  PaymentDetail,
  PaymentPage,
  PaymentCreateRequest,
  PaymentProofCreateRequest,
  PaymentSubmitReviewRequest,
  PaymentReviewRequest,
  PaymentReverseRequest,
  InventoryObservationCreateRequest,
  InventoryInitialReceiptCreateRequest,
  InventoryReceiptCreateRequest,
  InventoryAdjustmentCreateRequest,
  InventoryOperationReverseRequest,
  V2ListOptions,
  V2MutationResult,
  V2ResourceResult,
  V2PendingMutation,
} from './inventory-api';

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
    get userId(): string | undefined { return runtime.snapshot.user?.id; },
    get capabilities(): readonly string[] | undefined { return runtime.snapshot.identity?.capabilities; },
    listBalances: (options?: V2ListOptions): Promise<InventoryBalancePage> => readPage<InventoryBalancePage>(request('listInventoryBalancesV2', options)),
    listMovements: (options?: V2ListOptions): Promise<InventoryMovementPage> => readPage<InventoryMovementPage>(request('listInventoryMovementsV2', options)),
    listReservations: (options?: V2ListOptions): Promise<InventoryReservationPage> => readPage<InventoryReservationPage>(request('listInventoryReservationsV2', options)),
    getReservation: (id: string) => read<InventoryReservation>(request('getInventoryReservationV2', { pathParams: { reservationId: id } })),
    releaseReservation: (id: string, input: InventoryReservationReleaseRequest, etag: string) => command<InventoryReservationCommandResult>(request('releaseInventoryReservationV2', { pathParams: { reservationId: id }, body: input, etag })),
    issueReservation: (id: string, input: InventoryReservationIssueRequest, etag: string) => command<InventoryReservationCommandResult>(request('issueInventoryReservationV2', { pathParams: { reservationId: id }, body: input, etag })),
    listObservations: (options?: V2ListOptions): Promise<InventoryObservationPage> => readPage<InventoryObservationPage>(request('listSimpleInventoryObservationsV2', options)),
    createObservation: (input: InventoryObservationCreateRequest) => command<InventoryObservation>(request('createSimpleInventoryObservationV2', { body: input })),
    getObservation: (id: string) => read<InventoryObservation>(request('getSimpleInventoryObservationV2', { pathParams: { observationId: id } })),
    getOperation: (id: string) => read<InventoryOperation>(request('getInventoryOperationV2', { pathParams: { operationId: id } })),
    createInitialReceipt: (input: InventoryInitialReceiptCreateRequest) => command<InventoryOperation>(request('createInitialReceiptV2', { body: input })),
    createReceipt: (input: InventoryReceiptCreateRequest) => command<InventoryOperation>(request('createInventoryReceiptV2', { body: input })),
    createAdjustment: (input: InventoryAdjustmentCreateRequest) => command<InventoryOperation>(request('createInventoryAdjustmentV2', { body: input })),
    reverseOperation: (id: string, input: InventoryOperationReverseRequest, etag: string) => command<InventoryOperation>(request('reverseInventoryOperationV2', { pathParams: { operationId: id }, body: input, etag })),
    listPayments: (options?: V2ListOptions): Promise<PaymentPage> => readPage<PaymentPage>(request('listPaymentsV2', options)),
    createPayment: (input: PaymentCreateRequest) => command<PaymentDetail>(request('createPaymentV2', { body: input })),
    getPayment: (id: string) => read<PaymentDetail>(request('getPaymentV2', { pathParams: { paymentId: id } })),
    attachPaymentProof: (id: string, input: PaymentProofCreateRequest, etag: string) => command<PaymentDetail>(request('attachPaymentProofV2', { pathParams: { paymentId: id }, body: input, etag })),
    submitPaymentReview: (id: string, input: PaymentSubmitReviewRequest, etag: string) => command<PaymentDetail>(request('submitPaymentReviewV2', { pathParams: { paymentId: id }, body: input, etag })),
    reviewPayment: (id: string, input: PaymentReviewRequest, etag: string) => command<PaymentDetail>(request('reviewPaymentV2', { pathParams: { paymentId: id }, body: input, etag })),
    reversePayment: (id: string, input: PaymentReverseRequest, etag: string) => command<PaymentDetail>(request('reversePaymentV2', { pathParams: { paymentId: id }, body: input, etag })),
  };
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
        if (runtime.pendingCommands.get(commandId) === undefined) throw new Error('The pending v2 command disappeared during recovery.');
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
