import { SessionRuntime } from './session-runtime';
import type { ContractAdapter } from './types';

describe('v2 session runtime isolation', () => {
  it('gets a v2 CSRF token before the first v2 mutation and never falls back to v1 status', async () => {
    const requests: Array<{ apiVersion?: string; href: string; headers?: Record<string, string> }> = [];
    const adapter: ContractAdapter = {
      bootstrap: async () => ({ authenticated: false }),
      login: async () => { throw new Error('not used'); },
      logout: async () => undefined,
      rotateCsrf: async () => ({ csrfToken: 'v1-token' }),
      rotateCsrfV2: async () => ({ csrfToken: 'v2-token' }),
      request: async (request) => {
        requests.push(request);
        return { status: 201, data: { ok: true }, headers: { 'X-Request-ID': 'request-1' } };
      },
    };
    const runtime = new SessionRuntime(adapter, { sleep: async () => undefined });
    runtime.observeIdentity({
      userId: 'user-1', organizationId: 'org-1', capabilities: ['payment.create'],
      scopeSummary: {}, authzVersion: 1, serverSessionEpoch: 1,
    });

    await runtime.executeCommand({
      apiVersion: 'v2', method: 'POST', href: '/api/v2/payments', operationId: 'createPaymentV2',
      body: { amount: '1.0000' },
    });

    expect(requests[0]?.apiVersion).toBe('v2');
    expect(requests[0]?.headers).toMatchObject({ 'X-CSRF-Token': 'v2-token' });
    expect(requests[0]?.href).toBe('http://localhost:3000/api/v2/payments');
  });

  it('does not carry the v2 CSRF token onto contract-declared safe GETs after a mutation', async () => {
    const requests: Array<{ method: string; href: string; headers?: Record<string, string>; operationId?: string }> = [];
    const adapter: ContractAdapter = {
      bootstrap: async () => ({ authenticated: false }),
      login: async () => { throw new Error('not used'); },
      logout: async () => undefined,
      rotateCsrf: async () => ({ csrfToken: 'v1-token' }),
      rotateCsrfV2: async () => ({ csrfToken: 'v2-token' }),
      request: async (request) => {
        requests.push(request);
        return { status: 200, data: { ok: true }, headers: { 'X-Request-ID': 'request-1' } };
      },
    };
    const runtime = new SessionRuntime(adapter);
    runtime.observeIdentity({
      userId: 'user-1', organizationId: 'org-1', capabilities: ['payment.create', 'payment.read'],
      scopeSummary: {}, authzVersion: 1, serverSessionEpoch: 1,
    });

    await runtime.executeCommand({
      apiVersion: 'v2', method: 'POST', href: '/api/v2/payments', operationId: 'createPaymentV2',
      body: { amount: '1.0000' },
    });
    await runtime.request({
      apiVersion: 'v2', method: 'GET', href: '/api/v2/payments/00000000-0000-4000-8000-000000000401', operationId: 'getPaymentV2',
    });

    expect(requests[0]?.headers).toMatchObject({ 'X-CSRF-Token': 'v2-token' });
    expect(requests[1]?.headers).not.toHaveProperty('X-CSRF-Token');
    expect(requests[1]?.operationId).toBe('getPaymentV2');
  });

  it('uses the versioned authoritative v2 GET operation when a command status succeeds', async () => {
    const requests: Array<{ apiVersion?: string; method: string; href: string; operationId?: string }> = [];
    const commandId = '00000000-0000-4000-8000-000000000402';
    const adapter: ContractAdapter = {
      bootstrap: async () => ({ authenticated: false }),
      login: async () => { throw new Error('not used'); },
      logout: async () => undefined,
      rotateCsrf: async () => ({ csrfToken: 'v1-token' }),
      rotateCsrfV2: async () => ({ csrfToken: 'v2-token' }),
      request: async (request) => {
        requests.push(request);
        if (request.operationId === 'createPaymentV2') return {
          status: 202,
          data: { commandId, operationId: 'createPaymentV2', state: 'IN_PROGRESS', startedAt: '2030-01-01T00:00:00.000Z', completedAt: null, expiresAt: '2030-01-01T00:05:00.000Z', retryAfterMs: 0, httpStatus: null, resource: null, resultHref: null, problem: null },
          headers: {},
        };
        if (request.operationId === 'getCommandStatusV2') return {
          status: 200,
          data: { commandId, operationId: 'createPaymentV2', state: 'SUCCEEDED', startedAt: '2030-01-01T00:00:00.000Z', completedAt: '2030-01-01T00:00:01.000Z', expiresAt: '2030-01-01T00:05:00.000Z', retryAfterMs: 0, httpStatus: 201, resource: { type: 'PAYMENT', id: '00000000-0000-4000-8000-000000000401', href: '/api/v2/payments/00000000-0000-4000-8000-000000000401' }, resultHref: null, problem: null },
          headers: {},
        };
        return { status: 200, data: { id: '00000000-0000-4000-8000-000000000401' }, headers: {} };
      },
    };
    const runtime = new SessionRuntime(adapter);
    runtime.observeIdentity({ userId: 'user-1', organizationId: 'org-1', capabilities: ['payment.create', 'payment.read'], scopeSummary: {}, authzVersion: 1, serverSessionEpoch: 1 });
    await runtime.executeCommand({ apiVersion: 'v2', method: 'POST', href: '/api/v2/payments', operationId: 'createPaymentV2', body: { amount: '1.0000' }, idempotencyKey: 'idem-payment' });
    const pending = runtime.pendingCommands.list()[0];
    await runtime.recoverPendingCommand(pending?.id ?? '');

    expect(requests.map((request) => request.operationId)).toEqual(['createPaymentV2', 'getCommandStatusV2', 'getPaymentV2']);
    expect(requests[2]?.apiVersion).toBe('v2');
    expect(requests[2]?.href).toContain('/api/v2/payments/');
  });

  it('keeps a v2 status protocol error unknown until a later legal status response', async () => {
    let statusReads = 0;
    const requests: string[] = [];
    const adapter: ContractAdapter = {
      bootstrap: async () => ({ authenticated: false }),
      login: async () => { throw new Error('not used'); },
      logout: async () => undefined,
      rotateCsrf: async () => ({ csrfToken: 'v1-token' }),
      rotateCsrfV2: async () => ({ csrfToken: 'v2-token' }),
      request: async (request) => {
        requests.push(request.operationId ?? 'missing');
        if (request.operationId === 'createPaymentV2') return { status: 202, data: {}, headers: { 'X-Request-ID': 'v2-submit' } };
        if (request.operationId === 'getCommandStatusV2' && statusReads++ === 0) throw { type: 'about:blank', title: 'Internal error', status: 500, code: 'INTERNAL_SERVER_ERROR' };
        if (request.operationId === 'getCommandStatusV2') return {
          status: 200,
          data: {
            commandId: 'v2-status-error', operationId: 'createPaymentV2', state: 'SUCCEEDED',
            startedAt: '2030-01-01T00:00:00.000Z', completedAt: '2030-01-01T00:00:01.000Z', expiresAt: '2030-01-01T00:05:00.000Z',
            retryAfterMs: 0, httpStatus: 201, resource: { type: 'PAYMENT', id: 'payment-1', href: '/api/v2/payments/payment-1' }, resultHref: null, problem: null,
          },
          headers: {},
        };
        return { status: 200, data: { id: 'payment-1' }, headers: {} };
      },
    };
    const runtime = new SessionRuntime(adapter);
    runtime.observeIdentity({ userId: 'user-1', organizationId: 'org-1', capabilities: ['payment.create', 'payment.read'], scopeSummary: {}, authzVersion: 1, serverSessionEpoch: 1 });
    await runtime.executeCommand({ apiVersion: 'v2', method: 'POST', href: '/api/v2/payments', operationId: 'createPaymentV2', body: { amount: '1.0000' }, idempotencyKey: 'v2-status-key', etag: '"v1"' });
    const command = runtime.pendingCommands.list()[0];
    const commandId = command?.id ?? '';

    await expect(runtime.recoverPendingCommand(commandId)).rejects.toMatchObject({ status: 500 });
    expect(runtime.pendingCommands.get(commandId)).toMatchObject({
      id: commandId, idempotencyKey: 'v2-status-key', canonicalBody: '{"amount":"1.0000"}', etag: '"v1"',
      method: 'POST', href: '/api/v2/payments', operationId: 'createPaymentV2', apiVersion: 'v2',
      sessionEpoch: runtime.snapshot.epoch, requestId: 'v2-submit', status: 'in-flight', state: 'result-unknown',
    });
    await expect(runtime.recoverPendingCommand(commandId)).resolves.toMatchObject({ status: 200, data: { id: 'payment-1' } });
    expect(requests).toEqual(['createPaymentV2', 'getCommandStatusV2', 'getCommandStatusV2', 'getPaymentV2']);
  });

  it.each(['issueInventoryReservationV2', 'releaseInventoryReservationV2'] as const)('rebuilds a %s terminal result from both safe v2 hrefs without CSRF', async (operationId) => {
    const requests: Array<{ method: string; href: string; operationId?: string; headers?: Record<string, string> }> = [];
    const runtime = new SessionRuntime({
      bootstrap: async () => ({ authenticated: false }),
      login: async () => { throw new Error('not used'); },
      logout: async () => undefined,
      rotateCsrf: async () => ({ csrfToken: 'v1-token' }),
      rotateCsrfV2: async () => ({ csrfToken: 'v2-token' }),
      request: async (request) => {
        requests.push(request);
        if (request.operationId === operationId) return { status: 202, data: {}, headers: {} };
        if (request.operationId === 'getCommandStatusV2') return {
          status: 200,
          data: {
            commandId: '00000000-0000-4000-8000-000000000510', operationId, state: 'SUCCEEDED',
            startedAt: '2030-01-01T00:00:00.000Z', completedAt: '2030-01-01T00:00:01.000Z', expiresAt: '2030-01-01T00:05:00.000Z', retryAfterMs: 0, httpStatus: 201,
            resource: { type: 'INVENTORY_RESERVATION', id: '00000000-0000-4000-8000-000000000801', href: '/api/v2/inventory/reservations/00000000-0000-4000-8000-000000000801' },
            resultHref: '/api/v2/inventory/operations/00000000-0000-4000-8000-000000000901', problem: null,
          },
          headers: {},
        };
        if (request.operationId === 'getInventoryReservationV2') return { status: 200, data: { id: 'reservation' }, headers: { ETag: '"v2"' } };
        return { status: 200, data: { id: 'operation' }, headers: { ETag: '"v2"' } };
      },
    });
    runtime.observeIdentity({ userId: 'user-1', organizationId: 'org-1', capabilities: ['inventory.adjust'], scopeSummary: {}, authzVersion: 1, serverSessionEpoch: 1 });
    await runtime.executeCommand({ apiVersion: 'v2', method: 'POST', href: `/api/v2/inventory/reservations/00000000-0000-4000-8000-000000000801/${operationId.startsWith('issue') ? 'issue' : 'release'}`, operationId, body: { action: operationId.startsWith('issue') ? 'ISSUE' : 'RELEASE', lines: [] }, etag: '"v1"', idempotencyKey: `idem-${operationId}` });
    const pending = runtime.pendingCommands.list()[0];
    const recovered = await runtime.recoverPendingCommand(pending?.id ?? '');

    expect(recovered.data).toEqual({ reservation: { id: 'reservation' }, operation: { id: 'operation' } });
    expect(requests.map((request) => request.operationId)).toEqual([operationId, 'getCommandStatusV2', 'getInventoryReservationV2', 'getInventoryOperationV2']);
    expect(requests.slice(2).every((request) => request.headers?.['X-CSRF-Token'] === undefined)).toBe(true);
  });

  it('returns a succeeded receipt without hydrating when the current identity lacks task.read', async () => {
    const operationId = 'createTaskV2';
    const requests: string[] = [];
    const runtime = new SessionRuntime({
      bootstrap: async () => ({ authenticated: false }),
      login: async () => { throw new Error('not used'); },
      logout: async () => undefined,
      rotateCsrf: async () => ({ csrfToken: 'v1-token' }),
      rotateCsrfV2: async () => ({ csrfToken: 'v2-token' }),
      request: async (request) => {
        requests.push(request.operationId ?? 'missing');
        if (request.operationId === operationId) return { status: 202, data: {}, headers: {} };
        if (request.operationId === 'getCommandStatusV2') return {
          status: 200,
          data: {
            commandId: '00000000-0000-4000-8000-000000000511', operationId, state: 'SUCCEEDED',
            startedAt: '2030-01-01T00:00:00.000Z', completedAt: '2030-01-01T00:00:01.000Z', expiresAt: '2030-01-01T00:05:00.000Z', retryAfterMs: 0, httpStatus: 201,
            resource: { resourceType: 'TASK', resourceId: '00000000-0000-4000-8000-000000000512', href: '/api/v2/tasks/00000000-0000-4000-8000-000000000512' },
            resultHref: null, problem: null,
          },
          headers: {},
        };
        throw { type: 'about:blank', title: 'Forbidden', status: 403, code: 'PERMISSION_DENIED' };
      },
    });
    runtime.observeIdentity({ userId: 'user-1', organizationId: 'org-1', capabilities: ['task.create'], scopeSummary: {}, authzVersion: 1, serverSessionEpoch: 1 });
    await runtime.executeCommand({ apiVersion: 'v2', method: 'POST', href: '/api/v2/tasks', operationId, body: {}, idempotencyKey: 'idem-task-receipt' });
    const pending = runtime.pendingCommands.list()[0];
    const recovered = await runtime.recoverPendingCommand(pending?.id ?? '', {
      shouldHydrateResult: () => runtime.snapshot.identity?.capabilities.includes('task.read') === true,
    });

    expect(recovered.data).toEqual({
      kind: 'succeeded-receipt', operationId, resourceType: 'TASK', resourceId: '00000000-0000-4000-8000-000000000512', resultHref: null, hydration: 'refresh-required',
    });
    expect(requests).toEqual([operationId, 'getCommandStatusV2']);
    expect(runtime.pendingCommands.get(pending?.id ?? '')).toMatchObject({ status: 'succeeded', state: 'succeeded' });
  });

  it('keeps TaskComment write-only success as a receipt without inventing a GET endpoint', async () => {
    const operationId = 'createTaskCommentV2';
    const requests: string[] = [];
    const runtime = new SessionRuntime({
      bootstrap: async () => ({ authenticated: false }),
      login: async () => { throw new Error('not used'); },
      logout: async () => undefined,
      rotateCsrf: async () => ({ csrfToken: 'v1-token' }),
      rotateCsrfV2: async () => ({ csrfToken: 'v2-token' }),
      request: async (request) => {
        requests.push(request.operationId ?? 'missing');
        if (request.operationId === operationId) return { status: 202, data: {}, headers: {} };
        return {
          status: 200,
          data: {
            commandId: '00000000-0000-4000-8000-000000000513', operationId, state: 'SUCCEEDED',
            startedAt: '2030-01-01T00:00:00.000Z', completedAt: '2030-01-01T00:00:01.000Z', expiresAt: '2030-01-01T00:05:00.000Z', retryAfterMs: 0, httpStatus: 201,
            resource: { resourceType: 'TASK_COMMENT', resourceId: '00000000-0000-4000-8000-000000000514', href: '/api/v2/tasks/00000000-0000-4000-8000-000000000512/comments/00000000-0000-4000-8000-000000000514' },
            resultHref: null, problem: null,
          },
          headers: {},
        };
      },
    });
    runtime.observeIdentity({ userId: 'user-1', organizationId: 'org-1', capabilities: ['task.comment'], scopeSummary: {}, authzVersion: 1, serverSessionEpoch: 1 });
    await runtime.executeCommand({ apiVersion: 'v2', method: 'POST', href: '/api/v2/tasks/00000000-0000-4000-8000-000000000512/comments', operationId, body: { body: 'hello' }, idempotencyKey: 'idem-comment-receipt' });
    const pending = runtime.pendingCommands.list()[0];
    const recovered = await runtime.recoverPendingCommand(pending?.id ?? '');

    expect(recovered.data).toMatchObject({ kind: 'succeeded-receipt', operationId, resourceType: 'TASK_COMMENT', hydration: 'refresh-required' });
    expect(requests).toEqual([operationId, 'getCommandStatusV2']);
  });
});
