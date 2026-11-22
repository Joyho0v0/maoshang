import { createGeneratedContractAdapter } from './contract-adapter';
import { SessionEpochChangedError, SessionRuntime } from './session-runtime';
import { createV2Request } from './v2-contract';
import type {
  ApiRequest,
  ContractAdapter,
  HttpResponse,
  LoginInput,
  SessionCredentials,
  SessionIdentity,
  SessionUser,
} from './types';

export type RecoveryFixtureScenario = 502 | 503 | 'session-epoch' | 'reservation-issue' | 'reservation-release';

export interface RecoveryRequestEvidence {
  readonly method: string;
  readonly href: string;
  readonly apiVersion: 'v1' | 'v2';
  readonly operationId: string;
  readonly body?: string;
  readonly etag?: string;
  readonly idempotencyKey?: string;
  readonly headers: Readonly<Record<string, string>>;
  readonly responseStatus: number;
  readonly responseState?: string;
}

export interface RecoverySessionEvidence {
  readonly epoch: number;
  readonly pendingBeforeSwitch: number;
  readonly pendingAfterSwitch: number;
  readonly queryRejected: boolean;
  readonly commandRejected: boolean;
  readonly queryCacheAfterSwitch: boolean;
  readonly userId?: string;
}

export interface RecoveryFixtureEvidence {
  readonly scenario: string;
  readonly state: 'recovered' | 'isolated';
  readonly initial?: RecoveryRequestEvidence;
  readonly status?: RecoveryRequestEvidence;
  readonly replay?: RecoveryRequestEvidence;
  readonly sameIdempotencyKey?: boolean;
  readonly sameCanonicalBody?: boolean;
  readonly sameEtag?: boolean;
  readonly sameOperationId?: boolean;
  readonly sameApiVersion?: boolean;
  readonly authoritative?: readonly RecoveryRequestEvidence[];
  readonly terminalResult?: { readonly reservationId: string; readonly operationId: string };
  readonly sessionA?: RecoverySessionEvidence;
  readonly sessionB?: RecoverySessionEvidence;
}

const RECOVERY_RECEIPT_BODY = {
  action: 'RECEIPT' as const,
  lines: [{ quantity: '2.000000', skuId: '00000000-0000-4000-8000-000000000012', locationId: '00000000-0000-4000-8000-000000000011' }],
};
const RECOVERY_REVERSE_BODY = {
  action: 'REVERSE' as const,
  reasonCode: 'DATA_CORRECTION' as const,
  note: 'fixture recovery replay',
};
const RECOVERY_OPERATION_ID = '00000000-0000-4000-8000-000000000013';
const RECOVERY_ETAG = '"v1"';
const RECOVERY_KEY_PREFIX = 'fixture-recovery-';

function generatedJsonResponse(status: number, body: unknown, headers: Record<string, string>): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } });
}

function generatedProblemResponse(status: 502 | 503, operationId: string): Response {
  const requestId = '00000000-0000-4000-8000-000000000999';
  const problem = status === 502
    ? { type: 'urn:autoflow:problem:dependency-failure', title: 'Fixture dependency failure', status, code: 'DEPENDENCY_FAILURE', requestId, retryable: true }
    : { type: 'urn:autoflow:problem:dependency-unavailable', title: 'Fixture dependency unavailable', status, code: 'DEPENDENCY_UNAVAILABLE', requestId, retryable: true, meta: { kind: 'IDEMPOTENCY', operationId, commandStatusHref: '/api/v2/commands/status' } };
  return new Response(JSON.stringify(problem), {
    status,
    headers: {
      'content-type': 'application/problem+json',
      'X-Request-ID': requestId,
      'Cache-Control': 'no-store',
      ...(status === 503 ? { 'Retry-After': '1', 'Content-Location': '/api/v2/commands/status' } : {}),
    },
  });
}

function generatedRequestEvidence(href: string, init: RequestInit | undefined, responseStatus: number, responseState?: string): RecoveryRequestEvidence {
  const headers = Object.fromEntries(new Headers(init?.headers).entries());
  const path = new URL(href, 'http://fixture.invalid').pathname;
  const operationId = path.endsWith('/commands/status')
    ? 'getCommandStatusV2'
    : /\/inventory\/operations\/[^/]+\/reverse$/.test(path)
      ? 'reverseInventoryOperationV2'
      : /\/inventory\/reservations\/[^/]+\/issue$/.test(path)
        ? 'issueInventoryReservationV2'
        : /\/inventory\/reservations\/[^/]+\/release$/.test(path)
          ? 'releaseInventoryReservationV2'
          : init?.method === 'GET' && /\/inventory\/reservations\/[^/]+$/.test(path)
            ? 'getInventoryReservationV2'
            : init?.method === 'GET' && /\/inventory\/operations\/[^/]+$/.test(path)
              ? 'getInventoryOperationV2'
              : 'createInventoryReceiptV2';
  return {
    method: init?.method ?? 'GET', href, apiVersion: 'v2', operationId,
    ...(typeof init?.body === 'string' ? { body: init.body } : {}),
    ...(headers['if-match'] === undefined ? {} : { etag: headers['if-match'] }),
    ...(headers['idempotency-key'] === undefined ? {} : { idempotencyKey: headers['idempotency-key'] }),
    headers, responseStatus, ...(responseState === undefined ? {} : { responseState }),
  };
}

function recoveredOperation(status: 502 | 503): Record<string, unknown> {
  if (status === 502) {
    return {
      id: '00000000-0000-4000-8000-000000000901', organizationId: '00000000-0000-4000-8000-000000000001', version: 2,
      operationType: 'REVERSAL', status: 'POSTED', reasonCode: 'DATA_CORRECTION', note: 'fixture recovery replay', reservationId: null, reversalOfOperationId: '00000000-0000-4000-8000-000000000902',
      createdAt: '2030-01-01T00:00:00.000Z', updatedAt: '2030-01-01T00:00:00.000Z',
      lines: [{ id: '00000000-0000-4000-8000-000000000903', skuId: '00000000-0000-4000-8000-000000000012', locationId: '00000000-0000-4000-8000-000000000011', unit: '件', movementType: 'REVERSAL', quantity: '2.000000', reservationLineId: null, onHandDelta: '-2.000000', reservedDelta: '0.000000' }],
    };
  }
  return {
    id: '00000000-0000-4000-8000-000000000901', organizationId: '00000000-0000-4000-8000-000000000001', version: 2,
    operationType: 'RECEIPT', status: 'POSTED', reasonCode: null, note: null, reservationId: null, reversalOfOperationId: null,
    createdAt: '2030-01-01T00:00:00.000Z', updatedAt: '2030-01-01T00:00:00.000Z',
    lines: [{ id: '00000000-0000-4000-8000-000000000902', skuId: '00000000-0000-4000-8000-000000000012', locationId: '00000000-0000-4000-8000-000000000011', unit: '件', movementType: 'RECEIPT', quantity: '2.000000', reservationLineId: null, onHandDelta: '2.000000', reservedDelta: '0.000000' }],
  };
}

export async function runRecoveryFixture(scenario: RecoveryFixtureScenario): Promise<RecoveryFixtureEvidence> {
  if (scenario === 'session-epoch') return runSessionEpochFixture();
  if (scenario === 'reservation-issue' || scenario === 'reservation-release') {
    return runReservationTerminalFixture(scenario === 'reservation-issue' ? 'ISSUE' : 'RELEASE');
  }
  return runResultUnknownFixture(scenario);
}

async function runResultUnknownFixture(status: 502 | 503): Promise<RecoveryFixtureEvidence> {
  const records: RecoveryRequestEvidence[] = [];
  const recoveryOperationId = status === 502 ? 'reverseInventoryOperationV2' : 'createInventoryReceiptV2';
  let resultUnknownDelivered = false;
  const fetcher = async (url: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const href = String(url);
    if (href.endsWith('/api/v2/auth/csrf')) return generatedJsonResponse(200, { csrfToken: 'f'.repeat(32), expiresAt: '2030-01-01T00:05:00.000Z' }, { 'X-Request-ID': '00000000-0000-4000-8000-000000000999', 'Cache-Control': 'no-store' });
    if (href.endsWith('/api/v2/commands/status')) {
      const request = generatedRequestEvidence(href, init, 200, 'RECOVERY_REQUIRED');
      records.push(request);
      return generatedJsonResponse(200, {
        commandId: '00000000-0000-4000-8000-000000000014', operationId: recoveryOperationId, state: 'RECOVERY_REQUIRED',
        startedAt: '2030-01-01T00:00:00.000Z', completedAt: null, expiresAt: '2030-01-01T00:05:00.000Z', retryAfterMs: 0, httpStatus: null,
        resource: null, resultHref: null, problem: null,
      }, { 'X-Request-ID': '00000000-0000-4000-8000-000000000999', 'Content-Location': '/api/v2/commands/status', 'Cache-Control': 'no-store', 'Retry-After': '1' });
    }
    if (!resultUnknownDelivered) {
      resultUnknownDelivered = true;
      records.push(generatedRequestEvidence(href, init, status));
      return generatedProblemResponse(status, recoveryOperationId);
    }
    records.push(generatedRequestEvidence(href, init, 201));
    return generatedJsonResponse(201, recoveredOperation(status), {
      'X-Request-ID': '00000000-0000-4000-8000-000000000999', ETag: '"v2"', Location: '/api/v2/inventory/operations/00000000-0000-4000-8000-000000000901', 'Cache-Control': 'no-store',
    });
  };
  const adapter = createGeneratedContractAdapter({ fetch: fetcher });
  const runtime = new SessionRuntime(adapter, { sleep: async () => undefined });
  runtime.observeIdentity({ userId: 'fixture-session-a', organizationId: 'fixture-org', capabilities: ['inventory.adjust'], scopeSummary: {}, authzVersion: 1, serverSessionEpoch: 1 });
  const request = status === 502
    ? createV2Request('reverseInventoryOperationV2', {
      pathParams: { operationId: RECOVERY_OPERATION_ID },
      body: RECOVERY_REVERSE_BODY,
      etag: RECOVERY_ETAG,
      idempotencyKey: `${RECOVERY_KEY_PREFIX}${status}`,
    })
    : createV2Request('createInventoryReceiptV2', {
      body: RECOVERY_RECEIPT_BODY,
      idempotencyKey: `${RECOVERY_KEY_PREFIX}${status}`,
    });
  await expectRejected(runtime.executeCommand(request));
  const pending = runtime.pendingCommands.list()[0];
  if (pending === undefined) throw new Error('Recovery fixture did not record a pending command.');
  await runtime.recoverPendingCommand(pending.id);

  const initial = records.find((record) => record.operationId === recoveryOperationId && record.responseStatus === status);
  const statusRecord = records.find((record) => record.operationId === 'getCommandStatusV2');
  const replay = records.find((record) => record.operationId === recoveryOperationId && record.responseStatus === 201);
  if (initial === undefined || statusRecord === undefined || replay === undefined) {
    throw new Error('Recovery fixture did not capture initial, status, and replay requests.');
  }
  return {
    scenario: `http-${status}`,
    state: 'recovered',
    initial,
    status: statusRecord,
    replay,
    sameIdempotencyKey: initial.idempotencyKey === replay.idempotencyKey,
    sameCanonicalBody: initial.body === replay.body,
    sameEtag: initial.etag === replay.etag,
    sameOperationId: initial.operationId === replay.operationId,
    sameApiVersion: initial.apiVersion === replay.apiVersion,
  };
}

async function runReservationTerminalFixture(action: 'ISSUE' | 'RELEASE'): Promise<RecoveryFixtureEvidence> {
  const reservationId = '00000000-0000-4000-8000-000000000801';
  const reservationLineId = '00000000-0000-4000-8000-000000000811';
  const operationId = action === 'ISSUE'
    ? '00000000-0000-4000-8000-000000000921'
    : '00000000-0000-4000-8000-000000000922';
  const commandOperationId = action === 'ISSUE' ? 'issueInventoryReservationV2' : 'releaseInventoryReservationV2';
  const reservation = {
    id: reservationId,
    organizationId: '00000000-0000-4000-8000-000000000001',
    orderId: '00000000-0000-4000-8000-000000000401',
    paymentId: '00000000-0000-4000-8000-000000000701',
    version: 3,
    status: action === 'ISSUE' ? 'CONSUMED' : 'RELEASED',
    expiresAt: null,
    createdAt: '2030-01-01T00:00:00.000Z',
    updatedAt: '2030-01-01T00:00:01.000Z',
    lines: [{
      id: reservationLineId,
      skuId: '00000000-0000-4000-8000-000000000301',
      locationId: '00000000-0000-4000-8000-000000000601',
      quantity: '20.000000',
      activeQuantity: '0.000000',
      consumedQuantity: action === 'ISSUE' ? '20.000000' : '0.000000',
      releasedQuantity: action === 'RELEASE' ? '20.000000' : '0.000000',
      unit: '件',
    }],
  };
  const operation = {
    id: operationId,
    organizationId: reservation.organizationId,
    version: 1,
    operationType: action,
    status: 'POSTED',
    reasonCode: action === 'RELEASE' ? 'USER_RELEASE' : null,
    note: action === 'RELEASE' ? 'fixture reservation release' : null,
    reservationId,
    reversalOfOperationId: null,
    createdAt: '2030-01-01T00:00:00.000Z',
    updatedAt: '2030-01-01T00:00:01.000Z',
    lines: [{
      id: action === 'ISSUE' ? '00000000-0000-4000-8000-000000000923' : '00000000-0000-4000-8000-000000000924',
      skuId: '00000000-0000-4000-8000-000000000301',
      locationId: '00000000-0000-4000-8000-000000000601',
      unit: '件',
      movementType: action,
      quantity: '20.000000',
      reservationLineId,
      onHandDelta: action === 'ISSUE' ? '-20.000000' : '0.000000',
      reservedDelta: '-20.000000',
    }],
  };
  const line = { reservationLineId, quantity: '20.000000' };
  const body = action === 'ISSUE'
    ? { action, lines: [line] }
    : { action, reasonCode: 'USER_RELEASE' as const, note: 'fixture reservation release', lines: [line] };
  const records: RecoveryRequestEvidence[] = [];
  const fetcher = async (url: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const href = String(url);
    const path = new URL(href, 'http://fixture.invalid').pathname;
    if (path.endsWith('/api/v2/auth/csrf')) {
      return generatedJsonResponse(200, { csrfToken: 'f'.repeat(32), expiresAt: '2030-01-01T00:05:00.000Z' }, {
        'X-Request-ID': '00000000-0000-4000-8000-000000000999',
        'Cache-Control': 'no-store',
      });
    }
    if (path.endsWith('/api/v2/commands/status')) {
      records.push(generatedRequestEvidence(href, init, 200, 'SUCCEEDED'));
      return generatedJsonResponse(200, {
        commandId: '00000000-0000-4000-8000-000000000925', operationId: commandOperationId, state: 'SUCCEEDED',
        startedAt: '2030-01-01T00:00:00.000Z', completedAt: '2030-01-01T00:00:01.000Z', expiresAt: '2030-01-01T00:05:00.000Z', retryAfterMs: 0, httpStatus: 200,
        resource: { resourceType: 'INVENTORY_RESERVATION', resourceId: reservationId, href: `/api/v2/inventory/reservations/${reservationId}` },
        resultHref: `/api/v2/inventory/operations/${operationId}`, problem: null,
      }, {
        'X-Request-ID': '00000000-0000-4000-8000-000000000999',
        'Content-Location': '/api/v2/commands/status',
        'Cache-Control': 'no-store',
      });
    }
    if (path.endsWith(`/api/v2/inventory/reservations/${reservationId}/${action.toLowerCase()}`)) {
      records.push(generatedRequestEvidence(href, init, 202));
      return generatedJsonResponse(202, {
        commandId: '00000000-0000-4000-8000-000000000925', operationId: commandOperationId, state: 'IN_PROGRESS',
        startedAt: '2030-01-01T00:00:00.000Z', completedAt: null, expiresAt: '2030-01-01T00:05:00.000Z', retryAfterMs: 1, httpStatus: null,
        resource: null, resultHref: null, problem: null,
      }, {
        'X-Request-ID': '00000000-0000-4000-8000-000000000999',
        'Content-Location': '/api/v2/commands/status',
        'Cache-Control': 'no-store',
        'Retry-After': '1',
      });
    }
    if (path.endsWith(`/api/v2/inventory/reservations/${reservationId}`)) {
      records.push(generatedRequestEvidence(href, init, 200));
      return generatedJsonResponse(200, reservation, {
        'X-Request-ID': '00000000-0000-4000-8000-000000000999',
        ETag: '"v3"',
        'Cache-Control': 'no-store',
      });
    }
    if (path.endsWith(`/api/v2/inventory/operations/${operationId}`)) {
      records.push(generatedRequestEvidence(href, init, 200));
      return generatedJsonResponse(200, operation, {
        'X-Request-ID': '00000000-0000-4000-8000-000000000999',
        ETag: '"v1"',
        'Cache-Control': 'no-store',
      });
    }
    throw new Error(`Unexpected reservation recovery fixture request: ${href}`);
  };
  const adapter = createGeneratedContractAdapter({ fetch: fetcher });
  const runtime = new SessionRuntime(adapter, { sleep: async () => undefined });
  runtime.observeIdentity({ userId: 'fixture-session-a', organizationId: reservation.organizationId, capabilities: ['inventory.adjust'], scopeSummary: {}, authzVersion: 1, serverSessionEpoch: 1 });
  const request = createV2Request(commandOperationId, {
    pathParams: { reservationId }, body, etag: '"v2"', idempotencyKey: `fixture-reservation-${action.toLowerCase()}`,
  });
  const accepted = await runtime.executeCommand(request);
  const pending = runtime.pendingCommands.list()[0];
  if (pending === undefined) throw new Error('Reservation recovery fixture did not record a pending command.');
  const recovered = await runtime.recoverPendingCommand(pending.id);
  if (accepted.status !== 202 || recovered.data === undefined) throw new Error('Reservation recovery fixture did not recover a terminal result.');
  const initial = records.find((record) => record.operationId === commandOperationId && record.responseStatus === 202);
  const status = records.find((record) => record.operationId === 'getCommandStatusV2');
  const authoritative = records.filter((record) => record.responseStatus === 200 && ['getInventoryReservationV2', 'getInventoryOperationV2'].includes(record.operationId));
  if (initial === undefined || status === undefined || authoritative.length !== 2) throw new Error('Reservation recovery fixture did not capture the command/status/authoritative sequence.');
  return {
    scenario: `reservation-${action.toLowerCase()}`,
    state: 'recovered',
    initial,
    status,
    authoritative,
    terminalResult: { reservationId, operationId },
    sameOperationId: status.headers['x-command-operation'] === commandOperationId,
    sameApiVersion: authoritative.every((record) => record.apiVersion === 'v2'),
  };
}

async function runSessionEpochFixture(): Promise<RecoveryFixtureEvidence> {
  const records: RecoveryRequestEvidence[] = [];
  const queryDeferred = deferred<HttpResponse<unknown>>();
  const commandDeferred = deferred<HttpResponse<unknown>>();
  const adapter = createSessionAdapter({
    request: async (request) => {
      if (request.href.includes('/inventory/balances')) {
        records.push(recordRequest(request, 200));
        return queryDeferred.promise;
      }
      records.push(recordRequest(request, 200));
      return commandDeferred.promise;
    },
    login: async (input) => credentialsFor(input.email.includes('-b@') ? 'fixture-session-b' : 'fixture-session-a'),
  });
  const runtime = new SessionRuntime(adapter);
  await runtime.login({ email: 'fixture-a@example.test', password: 'fixture-password' });
  const epochA = runtime.snapshot.epoch;
  const query = runtime.query('fixture-session-a-query', {
    method: 'GET',
    apiVersion: 'v2',
    href: '/api/v2/inventory/balances',
    requiresCsrf: false,
  });
  const command = runtime.executeCommand({
    ...createV2Request('createInventoryReceiptV2', {
      body: RECOVERY_RECEIPT_BODY,
      idempotencyKey: `${RECOVERY_KEY_PREFIX}session-epoch`,
    }),
    requiresCsrf: false,
  });
  await waitForRecordCount(records, 2);
  runtime.queryCache.set('fixture-session-a-query', { session: 'fixture-session-a' }, epochA);
  const pendingBeforeSwitch = runtime.pendingCommands.list().length;
  await runtime.login({ email: 'fixture-b@example.test', password: 'fixture-password' });
  const epochB = runtime.snapshot.epoch;
  const pendingAfterSwitch = runtime.pendingCommands.list().length;
  const queryCacheAfterSwitch = runtime.queryCache.get('fixture-session-a-query', epochB) !== undefined;
  queryDeferred.resolve({ status: 200, data: { session: 'fixture-session-a' }, headers: {} });
  commandDeferred.resolve({ status: 201, data: { session: 'fixture-session-a' }, headers: {} });
  const [queryResult, commandResult] = await Promise.allSettled([query, command]);
  return {
    scenario: 'session-epoch',
    state: 'isolated',
    sessionA: {
      epoch: epochA,
      pendingBeforeSwitch,
      pendingAfterSwitch,
      queryRejected: queryResult.status === 'rejected' && queryResult.reason instanceof SessionEpochChangedError,
      commandRejected: commandResult.status === 'rejected' && commandResult.reason instanceof SessionEpochChangedError,
      queryCacheAfterSwitch,
      userId: 'fixture-session-a',
    },
    sessionB: {
      epoch: epochB,
      pendingBeforeSwitch: 0,
      pendingAfterSwitch,
      queryRejected: false,
      commandRejected: false,
      queryCacheAfterSwitch: false,
      ...(runtime.snapshot.user?.id === undefined ? {} : { userId: runtime.snapshot.user.id }),
    },
  };
}

function createSessionAdapter(overrides: Partial<ContractAdapter> = {}): ContractAdapter {
  return {
    bootstrap: async () => {
      const credentials = credentialsFor('fixture-session-a');
      return { authenticated: true, ...credentials };
    },
    login: async (input: LoginInput) => credentialsFor(input.email.includes('-b@') ? 'fixture-session-b' : 'fixture-session-a'),
    logout: async () => undefined,
    rotateCsrf: async () => ({ csrfToken: 'fixture-csrf-v1' }),
    rotateCsrfV2: async () => ({ csrfToken: 'fixture-csrf-v2' }),
    request: async () => ({ status: 200, data: { ok: true }, headers: {} }),
    ...overrides,
  };
}

function credentialsFor(userId: string): SessionCredentials {
  const identity: SessionIdentity = {
    userId,
    organizationId: 'fixture-org',
    capabilities: ['inventory.read', 'inventory.adjust', 'payment.read'],
    scopeSummary: { organizationId: 'fixture-org' },
    authzVersion: 1,
    serverSessionEpoch: userId.endsWith('-b') ? 2 : 1,
  };
  const user: SessionUser = {
    id: userId,
    organizationId: 'fixture-org',
    displayName: userId,
    role: 'sales',
  };
  return { user, identity, csrfToken: `csrf-${userId}` };
}

function recordRequest(request: ApiRequest, responseStatus: number, responseState?: string): RecoveryRequestEvidence {
  return {
    method: request.method,
    href: request.href,
    apiVersion: request.apiVersion ?? 'v1',
    operationId: request.operationId ?? '',
    ...(request.body === undefined ? {} : { body: typeof request.body === 'string' ? request.body : JSON.stringify(request.body) }),
    ...(request.etag === undefined ? {} : { etag: request.etag }),
    ...(request.idempotencyKey === undefined ? {} : { idempotencyKey: request.idempotencyKey }),
    headers: { ...(request.headers ?? {}) },
    responseStatus,
    ...(responseState === undefined ? {} : { responseState }),
  };
}

function deferred<T>(): { promise: Promise<T>; resolve: (value: T) => void } {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((resolvePromise) => {
    resolve = resolvePromise;
  });
  return { promise, resolve };
}

async function waitForRecordCount(records: readonly unknown[], count: number): Promise<void> {
  for (let attempt = 0; attempt < 20 && records.length < count; attempt += 1) await Promise.resolve();
  if (records.length < count) throw new Error(`Recovery fixture captured ${records.length} requests; expected ${count}.`);
}

async function expectRejected(promise: Promise<unknown>): Promise<void> {
  await promise.then(
    () => { throw new Error('Recovery fixture expected a result-unknown failure.'); },
    () => undefined,
  );
}
