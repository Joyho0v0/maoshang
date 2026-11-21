import { ApiProblemError } from './web-contract-runtime';
import { SessionEpochChangedError, SessionRuntime } from './session-runtime';
import { createV2Request } from './v2-contract';
import { createV2RuntimeValidator } from './web-contract-runtime';
import v2Document from '../../../../packages/contracts/openapi/v2/document.json';
import type {
  ApiRequest,
  ContractAdapter,
  HttpResponse,
  LoginInput,
  SessionCredentials,
  SessionIdentity,
  SessionUser,
} from './types';

export type RecoveryFixtureScenario = 502 | 503 | 'session-epoch';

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
const RECOVERY_ETAG = '"fixture-v1"';
const RECOVERY_KEY_PREFIX = 'fixture-recovery-';

export async function runRecoveryFixture(scenario: RecoveryFixtureScenario): Promise<RecoveryFixtureEvidence> {
  if (scenario === 'session-epoch') return runSessionEpochFixture();
  return runResultUnknownFixture(scenario);
}

async function runResultUnknownFixture(status: 502 | 503): Promise<RecoveryFixtureEvidence> {
  const records: RecoveryRequestEvidence[] = [];
  const recoveryOperationId = status === 502 ? 'reverseInventoryOperationV2' : 'createInventoryReceiptV2';
  let resultUnknownDelivered = false;
  const adapter = createSessionAdapter({
    request: async (request) => {
      if (request.href.includes('/commands/status')) {
        records.push(recordRequest(request, 200, 'RECOVERY_REQUIRED'));
        return {
          status: 200,
          data: {
            commandId: 'fixture-command',
            operationId: recoveryOperationId,
            state: 'RECOVERY_REQUIRED',
            startedAt: '2030-01-01T00:00:00.000Z',
            completedAt: null,
            expiresAt: '2030-01-01T00:05:00.000Z',
            retryAfterMs: 0,
            httpStatus: null,
            resource: null,
            resultHref: null,
            problem: null,
          },
          headers: { 'X-Request-ID': 'fixture-status-request' },
        } satisfies HttpResponse<unknown>;
      }

      if (!resultUnknownDelivered) {
        resultUnknownDelivered = true;
        records.push(recordRequest(request, status));
        throw new ApiProblemError(
          status,
          {
            type: `urn:fixture:upstream-${status}`,
            title: status === 502 ? 'Fixture upstream unavailable' : 'Fixture service unavailable',
            status,
            code: status === 502 ? 'BAD_GATEWAY' : 'SERVICE_UNAVAILABLE',
            retryable: true,
          },
          { 'X-Request-ID': `fixture-${status}-request` },
        );
      }

      records.push(recordRequest(request, 201));
      return {
        status: 201,
        data: { id: 'fixture-receipt', status: 'POSTED' },
        headers: { ETag: '"fixture-v2"', 'X-Request-ID': 'fixture-replay-request' },
      } satisfies HttpResponse<unknown>;
    },
  });
  const runtime = new SessionRuntime(adapter, { sleep: async () => undefined });
  await runtime.login({ email: 'fixture-a@example.test', password: 'fixture-password' });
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
  assertLegalRecoveryRequest(request, status === 502 ? 'InventoryOperationReverseRequestV2' : 'InventoryReceiptCreateRequestV2');

  await expectRejected(runtime.executeCommand(request));
  const pending = runtime.pendingCommands.list()[0];
  if (pending === undefined) throw new Error('Recovery fixture did not record a pending command.');
  await runtime.recoverPendingCommand(pending.id);

  const initial = records[0];
  const statusRecord = records[1];
  const replay = records[2];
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

function assertLegalRecoveryRequest(request: ApiRequest, schemaName: string): void {
  const validator = createV2RuntimeValidator(v2Document as Record<string, unknown>);
  if (request.body === undefined || !validator.validate(schemaName, request.body)) {
    throw new Error(`Recovery fixture body failed generated v2 runtime validation: ${schemaName}`);
  }
  if (request.apiVersion !== 'v2' || request.operationId === undefined || request.requiresCsrf !== true) {
    throw new Error('Recovery fixture request is missing generated v2 mutation metadata.');
  }
  if (schemaName === 'InventoryReceiptCreateRequestV2' && request.etag !== undefined) {
    throw new Error('Receipt create recovery fixture must not send If-Match.');
  }
  if (schemaName === 'InventoryOperationReverseRequestV2' && request.etag !== RECOVERY_ETAG) {
    throw new Error('Reverse recovery fixture must preserve its conditional ETag.');
  }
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
