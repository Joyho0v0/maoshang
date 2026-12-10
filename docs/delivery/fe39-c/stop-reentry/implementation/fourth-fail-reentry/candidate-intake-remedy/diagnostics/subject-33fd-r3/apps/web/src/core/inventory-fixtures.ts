import { DomainApiError } from './domain-api';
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
  InventoryBalance,
  InventoryMovementPage,
  PaymentDetail,
  PaymentPage,
  PaymentReviewRequest,
  V2MutationResult,
  V2ResourceResult,
  V2ListOptions,
} from './inventory-api';

export interface FixtureInventoryApiOptions {
  readonly scenario?: InventoryFixtureScenario;
  readonly actorUserId?: string;
  readonly actor?: 'submitter';
  readonly multiLine?: boolean;
  readonly partialConsumption?: boolean;
  readonly capabilities?: readonly string[];
}

export type InventoryFixtureScenario = 'ready' | 'empty' | 'empty-group' | 'forbidden' | 'offline' | 'error' | 'conflict' | 'precondition' | 'missing-etag';

const ORG_ID = '00000000-0000-4000-8000-000000000001';
const SKU_ID = '00000000-0000-4000-8000-000000000301';
const LOCATION_ID = '00000000-0000-4000-8000-000000000601';
const ORDER_ID = '00000000-0000-4000-8000-000000000401';
const PAYMENT_ID = '00000000-0000-4000-8000-000000000701';
const RESERVATION_ID = '00000000-0000-4000-8000-000000000801';
const OPERATION_ID = '00000000-0000-4000-8000-000000000901';
const OBSERVATION_ID = '00000000-0000-4000-8000-000000001001';
const APPROVER_ID = '00000000-0000-4000-8000-000000000003';
const OWNER_ID = '00000000-0000-4000-8000-000000000002';
const now = '2026-10-30T08:00:00.000Z';

const capabilities = [
  'inventory.read', 'inventory.adjust', 'payment.read', 'payment.create', 'payment.review',
] as const;

export function createFixtureInventoryApi(options: FixtureInventoryApiOptions = {}): InventoryReceivablesApi {
  let scenario = options.scenario ?? 'ready';
  const actorUserId = options.actor === 'submitter' ? OWNER_ID : options.actorUserId ?? APPROVER_ID;
  let version = 2;
  let balance: InventoryBalance = {
    id: '00000000-0000-4000-8000-000000000501', organizationId: ORG_ID, version,
    skuId: SKU_ID, locationId: LOCATION_ID, unit: '件', lowStockThreshold: '100.000000',
    onHand: '120.000000', reserved: '20.000000', available: '100.000000', belowThreshold: false,
    createdAt: now, updatedAt: now,
  };
  const reservationLines = [
    { id: '00000000-0000-4000-8000-000000000811', skuId: SKU_ID, locationId: LOCATION_ID, quantity: options.partialConsumption ? '20.000000' : '20.000000', activeQuantity: options.partialConsumption ? '15.000000' : '20.000000', consumedQuantity: options.partialConsumption ? '5.000000' : '0.000000', releasedQuantity: '0.000000', unit: '件' },
    ...(options.multiLine ? [{ id: '00000000-0000-4000-8000-000000000812', skuId: '00000000-0000-4000-8000-000000000302', locationId: LOCATION_ID, quantity: options.partialConsumption ? '8.000000' : '8.000000', activeQuantity: options.partialConsumption ? '3.000000' : '8.000000', consumedQuantity: options.partialConsumption ? '5.000000' : '0.000000', releasedQuantity: '0.000000', unit: '件' }] : []),
    ...(options.partialConsumption ? [{ id: '00000000-0000-4000-8000-000000000813', skuId: '00000000-0000-4000-8000-000000000303', locationId: LOCATION_ID, quantity: '4.000000', activeQuantity: '0.000000', consumedQuantity: '4.000000', releasedQuantity: '0.000000', unit: '件' }] : []),
  ];
  const reservation: InventoryReservation = {
    id: RESERVATION_ID, organizationId: ORG_ID, orderId: ORDER_ID, paymentId: PAYMENT_ID, version,
    status: options.partialConsumption ? 'PARTIALLY_CONSUMED' : 'ACTIVE', expiresAt: null, createdAt: now, updatedAt: now,
    lines: reservationLines,
  };
  let payment: PaymentDetail = {
    id: PAYMENT_ID, organizationId: ORG_ID, orderId: ORDER_ID, paymentType: 'DEPOSIT', amount: '1200.0000', currency: 'CNY', method: 'BANK_TRANSFER', status: 'PENDING_REVIEW', version,
    proofCount: 1, reviewCount: 1, createdBy: OWNER_ID, submittedBy: OWNER_ID, submittedAt: now, createdAt: now, updatedAt: now,
    proofs: [{ id: '00000000-0000-4000-8000-000000000711', fileId: '00000000-0000-4000-8000-000000000712', fileHref: '/api/v2/files/00000000-0000-4000-8000-000000000712', attachedBy: OWNER_ID, attachedAt: now }],
    reviewHistory: [{ id: '00000000-0000-4000-8000-000000000713', action: 'SUBMIT_REVIEW', fromStatus: 'PENDING', toStatus: 'PENDING_REVIEW', reason: null, note: null, actorUserId: OWNER_ID, occurredAt: now }],
    summary: { currency: 'CNY', approvedDepositAmount: '0.0000', approvedBalanceAmount: '0.0000', approvedRefundAmount: '0.0000', netApprovedAmount: '0.0000', proofCount: 1, reviewCount: 1 },
  };
  const movement = {
    id: '00000000-0000-4000-8000-000000000902', organizationId: ORG_ID, operationId: OPERATION_ID, reservationId: null, reservationLineId: null,
    skuId: SKU_ID, locationId: LOCATION_ID, movementType: 'RECEIPT' as const, quantity: '120.000000', onHandDelta: '120.000000', reservedDelta: '0.000000', unit: '件', occurredAt: now, createdAt: now,
  };
  const observation: InventoryObservation = {
    id: OBSERVATION_ID, organizationId: ORG_ID, version: 1, skuId: SKU_ID, availabilityStatus: 'AVAILABLE', note: '现场点检正常', observedAt: now, observedBy: OWNER_ID, createdAt: now,
  };
  const operation: InventoryOperation = {
    id: OPERATION_ID, organizationId: ORG_ID, version, operationType: 'RECEIPT', status: 'POSTED', reasonCode: null, note: null, reservationId: null, reversalOfOperationId: null, createdAt: now, updatedAt: now,
    lines: [{ id: '00000000-0000-4000-8000-000000000903', skuId: SKU_ID, locationId: LOCATION_ID, unit: '件', movementType: 'RECEIPT', quantity: '120.000000', reservationLineId: null, onHandDelta: '120.000000', reservedDelta: '0.000000' }],
  };
  let lastReservationCommand: unknown;

  const page = <T>(data: readonly T[], options?: V2ListOptions) => {
    const nextCursor = options?.cursor === undefined ? 'fixture-cursor-2' : options.cursor === 'fixture-cursor-2' ? 'fixture-cursor-3' : null;
    return { data: [...data], page: { nextCursor, hasNext: nextCursor !== null } };
  };
  const resource = <T>(data: T): V2ResourceResult<T> => ({
    kind: 'resource',
    data,
    ...(scenario === 'missing-etag' ? {} : { etag: `"v${(data as { version?: number }).version ?? version}"` }),
    requestId: '00000000-0000-4000-8000-000000000999',
  });
  const before = (mutation = false): void => {
    if (scenario === 'empty' || scenario === 'empty-group') {
      if (mutation) throw problemError(403, 'CAPABILITY_REQUIRED', '当前身份不能执行此操作。');
      return;
    }
    if (scenario === 'forbidden') throw problemError(403, 'PERMISSION_DENIED', '资源不存在或不可见。');
    if (scenario === 'offline') throw problemError(503, 'DEPENDENCY_UNAVAILABLE', '业务服务暂时不可用。');
    if (scenario === 'error') throw problemError(500, 'INTERNAL_ERROR', '业务服务返回了无法处理的错误。');
    if (mutation && scenario === 'conflict') throw problemError(409, 'VERSION_CONFLICT', '内容已被其他人更新，请刷新后重做。', { currentVersion: version + 1, currentEtag: `"v${version + 1}"` });
    if (mutation && scenario === 'precondition') throw problemError(428, 'PRECONDITION_REQUIRED', '此操作需要最新版本标识，请先刷新。');
  };
  const mutation = <T>(data: T): V2MutationResult<T> => { before(true); return resource(data); };

  const api: InventoryReceivablesApi = {
    userId: actorUserId,
    capabilities: options.capabilities ?? capabilities,
    listBalances: async (options): Promise<InventoryBalancePage> => { before(); return page(scenario === 'empty' || scenario === 'empty-group' ? [] : [balance], options); },
    listMovements: async (options): Promise<InventoryMovementPage> => { before(); return page(scenario === 'empty' || scenario === 'empty-group' ? [] : [movement], options); },
    listReservations: async (options): Promise<InventoryReservationPage> => { before(); return page(scenario === 'empty' || scenario === 'empty-group' ? [] : [reservation], options); },
    getReservation: async (id) => { before(); if (id !== RESERVATION_ID) throw problemError(404, 'RESOURCE_NOT_FOUND', '资源不存在或不可见。'); return resource(reservation); },
    releaseReservation: async (...args: [string, InventoryReservationReleaseRequest, string]) => { lastReservationCommand = args[1]; return mutation<InventoryReservationCommandResult>({ reservation, operation }); },
    issueReservation: async (...args: [string, InventoryReservationIssueRequest, string]) => { lastReservationCommand = args[1]; return mutation<InventoryReservationCommandResult>({ reservation, operation }); },
    listObservations: async (options): Promise<InventoryObservationPage> => { before(); return page(scenario === 'empty' || scenario === 'empty-group' ? [] : [observation], options); },
    createObservation: async () => mutation(observation),
    getObservation: async (id) => { before(); if (id !== OBSERVATION_ID) throw problemError(404, 'RESOURCE_NOT_FOUND', '资源不存在或不可见。'); return resource(observation); },
    getOperation: async (id) => { before(); if (id !== OPERATION_ID) throw problemError(404, 'RESOURCE_NOT_FOUND', '资源不存在或不可见。'); return resource(operation); },
    createInitialReceipt: async () => mutation(operation),
    createReceipt: async () => mutation(operation),
    createAdjustment: async () => mutation(operation),
    reverseOperation: async () => mutation(operation),
    listPayments: async (options): Promise<PaymentPage> => { before(); return page(scenario === 'empty' || scenario === 'empty-group' ? [] : [payment], options); },
    createPayment: async () => mutation(payment),
    getPayment: async (id) => { before(); if (id !== PAYMENT_ID) throw problemError(404, 'RESOURCE_NOT_FOUND', '资源不存在或不可见。'); return resource(payment); },
    attachPaymentProof: async () => mutation(payment),
    submitPaymentReview: async () => mutation(payment),
    reviewPayment: async (...args: [string, PaymentReviewRequest, string]) => {
      const [, input] = args;
      before(true);
      if (payment.submittedBy === actorUserId) throw problemError(403, 'SELF_REVIEW_NOT_ALLOWED', '提交者不能审核自己的收款。');
      payment = { ...payment, status: input.action === 'APPROVE' ? 'APPROVED' : 'REJECTED', version: payment.version + 1 };
      version = payment.version;
      balance = { ...balance, version, updatedAt: now };
      return resource(payment);
    },
    reversePayment: async () => mutation(payment),
  };
  Object.defineProperty(api, 'setScenario', { value: (next: FixtureInventoryApiOptions['scenario']) => { scenario = next ?? 'ready'; } });
  Object.defineProperty(api, 'lastReservationCommand', { get: () => lastReservationCommand });
  return api;
}

function problemError(status: number, code: string, title: string, meta?: Record<string, unknown>): DomainApiError {
  return new DomainApiError({ problem: { type: `urn:autoflow:problem:${code.toLowerCase()}`, title, status, code, retryable: status >= 500, requestId: '00000000-0000-4000-8000-000000000999', ...(meta === undefined ? {} : { meta }) } });
}
