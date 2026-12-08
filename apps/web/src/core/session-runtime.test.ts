import {
  ApiProblemError,
} from './web-contract-runtime';
import {
  CsrfTokenMissingError,
  PendingCommandFailedError,
  SessionEpochChangedError,
  SessionRuntime,
} from './session-runtime';
import type {
  ContractAdapter,
  SessionBootstrapResponse,
  SessionIdentity,
  SessionUser,
} from './types';

function createUser(id: string): SessionUser {
  return { id, organizationId: `org-${id}`, displayName: `User ${id}`, role: 'sales' };
}

function createIdentity(id = 'sales-1', organizationId = 'org-1', authzVersion = 1, serverSessionEpoch = 1): SessionIdentity {
  return {
    userId: id,
    organizationId,
    capabilities: ['dashboard.read'],
    scopeSummary: { organizationId },
    authzVersion,
    serverSessionEpoch,
  };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, resolve, reject };
}

function createAdapter(overrides: Partial<ContractAdapter> = {}): ContractAdapter {
  const user = createUser('sales-1');
  const identity = createIdentity();
  return {
    bootstrap: async () => ({ authenticated: true, user, identity, csrfToken: 'csrf-1' }),
    login: async () => ({ user, identity, csrfToken: 'csrf-1' }),
    logout: async () => undefined,
    rotateCsrf: async () => ({ csrfToken: 'csrf-2' }),
    request: async () => ({ status: 200, data: { ok: true }, headers: {} }),
    ...overrides,
  };
}

describe('SessionRuntime', () => {
  it('cancels in-flight work and clears sensitive runtime state on epoch change', async () => {
    const requestDeferred = deferred<{
      status: number;
      data: { old: boolean };
      headers: Record<string, string>;
    }>();
    let requestSignal: AbortSignal | undefined;
    const adapter = createAdapter({
      request: async (_request, signal) => {
        requestSignal = signal;
        return requestDeferred.promise;
      },
    });
    const runtime = new SessionRuntime(adapter);
    await runtime.login({ email: 'sales@example.test', password: 'password' });
    runtime.queryCache.set('dashboard', { value: 'stale' }, runtime.snapshot.epoch);
    runtime.pendingCommands.add({
      id: 'command-1',
      idempotencyKey: 'idem-1',
      sessionEpoch: runtime.snapshot.epoch,
      status: 'in-flight',
      createdAt: 1,
    });

    const oldRequest = runtime.query('dashboard', {
      method: 'GET',
      href: '/api/v1/dashboard',
    });
    await Promise.resolve();
    const oldEpoch = runtime.snapshot.epoch;
    await runtime.logout();
    requestDeferred.resolve({ status: 200, data: { old: true }, headers: {} });

    await expect(oldRequest).rejects.toBeInstanceOf(SessionEpochChangedError);
    expect(requestSignal?.aborted).toBe(true);
    expect(runtime.snapshot.status).toBe('anonymous');
    expect(runtime.snapshot.epoch).toBe(oldEpoch + 1);
    expect(runtime.queryCache.get('dashboard')).toBeUndefined();
    expect(runtime.pendingCommands.list()).toHaveLength(0);
    expect(window.localStorage.length).toBe(0);
  });

  it('does not allow a response from an old epoch to refill the query cache', async () => {
    const responseDeferred = deferred<{
      status: number;
      data: { old: boolean };
      headers: Record<string, string>;
    }>();
    const runtime = new SessionRuntime(
      createAdapter({ request: async () => responseDeferred.promise }),
    );
    await runtime.login({ email: 'sales@example.test', password: 'password' });
    const oldRequest = runtime.query('customers', {
      method: 'GET',
      href: '/api/v1/customers',
    });
    await runtime.logout();
    responseDeferred.resolve({ status: 200, data: { old: true }, headers: {} });

    await expect(oldRequest).rejects.toBeInstanceOf(SessionEpochChangedError);
    expect(runtime.queryCache.get('customers')).toBeUndefined();
  });

  it('keeps csrf and pending command data in memory while supporting rotation', async () => {
    const runtime = new SessionRuntime(createAdapter());
    await runtime.login({ email: 'sales@example.test', password: 'password' });
    expect(runtime.snapshot.csrfToken).toBe('csrf-1');
    await runtime.rotateCsrf();
    expect(runtime.snapshot.csrfToken).toBe('csrf-2');
    expect(window.localStorage.length).toBe(0);
    expect(window.sessionStorage.length).toBe(0);
  });

  it('keeps identity context in the authenticated snapshot and does not clear on the same identity', async () => {
    const runtime = new SessionRuntime(createAdapter());
    await runtime.login({ email: 'sales@example.test', password: 'password' });
    const first = runtime.snapshot;
    runtime.queryCache.set('dashboard', { value: 'fresh' }, first.epoch);

    await runtime.login({ email: 'sales@example.test', password: 'password' });

    expect(runtime.snapshot.identity).toEqual(createIdentity());
    expect(runtime.snapshot.epoch).toBe(first.epoch);
    expect(runtime.queryCache.get('dashboard', first.epoch)).toEqual({ value: 'fresh' });
  });

  it('publishes session transitions to the Pinia-facing provider seam', async () => {
    const runtime = new SessionRuntime(createAdapter());
    const snapshots: string[] = [];
    const unsubscribe = runtime.subscribe((snapshot) => snapshots.push(snapshot.status));

    await runtime.login({ email: 'sales@example.test', password: 'password' });
    await runtime.logout();
    unsubscribe();

    expect(snapshots).toEqual(['bootstrapping', 'authenticated', 'logging-out', 'anonymous']);
  });

  it('advances identity epoch and isolates in-flight work when server identity changes', async () => {
    const requestDeferred = deferred<{ status: number; data: { old: boolean }; headers: Record<string, string> }>();
    const login = vi.fn()
      .mockResolvedValueOnce({ user: createUser('sales-1'), identity: createIdentity(), csrfToken: 'csrf-1' })
      .mockResolvedValueOnce({
        user: createUser('sales-2'),
        identity: createIdentity('sales-2', 'org-2', 2, 2),
        csrfToken: 'csrf-2',
      });
    let requestSignal: AbortSignal | undefined;
    const runtime = new SessionRuntime(createAdapter({
      login,
      request: async (_request, signal) => {
        requestSignal = signal;
        return requestDeferred.promise;
      },
    }));
    await runtime.login({ email: 'sales@example.test', password: 'password' });
    runtime.queryCache.set('dashboard', { value: 'old' }, runtime.snapshot.epoch);
    runtime.pendingCommands.add({ id: 'command-identity', idempotencyKey: 'idem', sessionEpoch: runtime.snapshot.epoch, status: 'in-flight', createdAt: 1 });

    const oldRequest = runtime.query('dashboard', { method: 'GET', href: '/api/v1/dashboard' });
    await Promise.resolve();
    const oldEpoch = runtime.snapshot.epoch;
    await runtime.login({ email: 'new@example.test', password: 'password' });
    requestDeferred.resolve({ status: 200, data: { old: true }, headers: {} });

    await expect(oldRequest).rejects.toBeInstanceOf(SessionEpochChangedError);
    expect(requestSignal?.aborted).toBe(true);
    expect(runtime.snapshot).toMatchObject({ status: 'authenticated', epoch: oldEpoch + 1, user: { id: 'sales-2' } });
    expect(runtime.snapshot.identity).toEqual(createIdentity('sales-2', 'org-2', 2, 2));
    expect(runtime.queryCache.get('dashboard')).toBeUndefined();
    expect(runtime.pendingCommands.list()).toHaveLength(0);
    expect(runtime.snapshot.csrfToken).toBe('csrf-2');
  });

  it.each([
    ['organizationId', createIdentity('sales-1', 'org-1', 1, 1), createIdentity('sales-1', 'org-2', 1, 1)],
    ['authzVersion increases', createIdentity('sales-1', 'org-1', 1, 1), createIdentity('sales-1', 'org-1', 2, 1)],
    ['authzVersion decreases', createIdentity('sales-1', 'org-1', 2, 1), createIdentity('sales-1', 'org-1', 1, 1)],
    ['serverSessionEpoch increases', createIdentity('sales-1', 'org-1', 1, 1), createIdentity('sales-1', 'org-1', 1, 2)],
    ['serverSessionEpoch decreases', createIdentity('sales-1', 'org-1', 1, 2), createIdentity('sales-1', 'org-1', 1, 1)],
  ] as const)('advances one epoch and isolates old state when only %s changes', async (_field, firstIdentity, nextIdentity) => {
    const requestDeferred = deferred<{ status: number; data: { old: boolean }; headers: Record<string, string> }>();
    const login = vi.fn()
      .mockResolvedValueOnce({ user: createUser('sales-1'), identity: firstIdentity, csrfToken: 'csrf-1' })
      .mockResolvedValueOnce({
        user: { ...createUser('sales-1'), organizationId: nextIdentity.organizationId },
        identity: nextIdentity,
        csrfToken: 'csrf-2',
      });
    let requestSignal: AbortSignal | undefined;
    const runtime = new SessionRuntime(createAdapter({
      login,
      request: async (_request, signal) => {
        requestSignal = signal;
        return requestDeferred.promise;
      },
    }));
    await runtime.login({ email: 'sales@example.test', password: 'password' });
    runtime.queryCache.set('dashboard', { value: 'old' }, runtime.snapshot.epoch);
    runtime.pendingCommands.add({ id: 'command-identity-change', idempotencyKey: 'idem', sessionEpoch: runtime.snapshot.epoch, status: 'in-flight', createdAt: 1 });

    const oldRequest = runtime.query('dashboard', { method: 'GET', href: '/api/v1/dashboard' });
    await Promise.resolve();
    const oldEpoch = runtime.snapshot.epoch;
    await runtime.login({ email: 'new@example.test', password: 'password' });
    requestDeferred.resolve({ status: 200, data: { old: true }, headers: {} });

    await expect(oldRequest).rejects.toBeInstanceOf(SessionEpochChangedError);
    expect(requestSignal?.aborted).toBe(true);
    expect(runtime.snapshot.epoch).toBe(oldEpoch + 1);
    expect(runtime.snapshot.identity).toEqual(nextIdentity);
    expect(runtime.queryCache.get('dashboard')).toBeUndefined();
    expect(runtime.pendingCommands.list()).toHaveLength(0);
  });

  it('clears an authenticated session exactly once when an API request reports session expiry', async () => {
    const request = vi.fn().mockRejectedValue({
      type: 'urn:autoflow:problem:authentication-required',
      title: 'Authentication required',
      status: 401,
      code: 'SESSION_EXPIRED',
    });
    const runtime = new SessionRuntime(createAdapter({ request }));
    await runtime.login({ email: 'sales@example.test', password: 'password' });
    runtime.queryCache.set('private', { secret: true }, runtime.snapshot.epoch);
    runtime.pendingCommands.add({ id: 'command-401', idempotencyKey: 'idem', sessionEpoch: runtime.snapshot.epoch, status: 'in-flight', createdAt: 1 });
    const epoch = runtime.snapshot.epoch;

    await expect(runtime.request({ method: 'GET', href: '/api/v1/customers' })).rejects.toMatchObject({ status: 401 });

    expect(runtime.snapshot).toMatchObject({ status: 'anonymous', epoch: epoch + 1 });
    expect(runtime.snapshot.csrfToken).toBeUndefined();
    expect(runtime.queryCache.get('private')).toBeUndefined();
    expect(runtime.pendingCommands.list()).toHaveLength(0);
  });

  it('aborts concurrent requests and rejects a late response after one request expires the session', async () => {
    const secondRequest = deferred<{ status: number; data: { old: boolean }; headers: Record<string, string> }>();
    const request = vi.fn()
      .mockRejectedValueOnce({ type: 'about:blank', title: 'Expired', status: 401, code: 'AUTHENTICATION_REQUIRED' })
      .mockImplementationOnce(async (_request: unknown, signal: AbortSignal) => {
        signal.addEventListener('abort', () => undefined);
        return secondRequest.promise;
      });
    const runtime = new SessionRuntime(createAdapter({ request }));
    await runtime.login({ email: 'sales@example.test', password: 'password' });

    const expired = runtime.request({ method: 'GET', href: '/api/v1/customers' });
    const late = runtime.query('private', { method: 'GET', href: '/api/v1/orders' });
    await expect(expired).rejects.toMatchObject({ status: 401 });
    secondRequest.resolve({ status: 200, data: { old: true }, headers: {} });

    await expect(late).rejects.toBeInstanceOf(SessionEpochChangedError);
    expect(runtime.snapshot.status).toBe('anonymous');
    expect(runtime.queryCache.get('private')).toBeUndefined();
  });

  it('does not treat login credentials failure as a session epoch change', async () => {
    const login = vi.fn()
      .mockResolvedValueOnce({ user: createUser('sales-1'), identity: createIdentity(), csrfToken: 'csrf-1' })
      .mockRejectedValueOnce({ type: 'about:blank', title: 'Invalid credentials', status: 401, code: 'INVALID_CREDENTIALS' });
    const runtime = new SessionRuntime(createAdapter({ login }));
    await runtime.login({ email: 'sales@example.test', password: 'password' });
    const epoch = runtime.snapshot.epoch;

    await runtime.login({ email: 'wrong@example.test', password: 'wrong' });

    expect(runtime.snapshot.epoch).toBe(epoch);
    expect(runtime.snapshot.status).toBe('authenticated');
    expect(runtime.snapshot.identity).toEqual(createIdentity());
    expect(runtime.snapshot.csrfToken).toBe('csrf-1');
  });

  it('ignores a stale login response that arrives after logout changed the epoch', async () => {
    const loginDeferred = deferred<{ user: SessionUser; identity: ReturnType<typeof createIdentity>; csrfToken: string }>();
    const runtime = new SessionRuntime(
      createAdapter({ login: async () => loginDeferred.promise }),
    );
    const login = runtime.login({ email: 'sales@example.test', password: 'password' });
    await Promise.resolve();

    await runtime.logout();
    loginDeferred.resolve({ user: createUser('stale-user'), identity: createIdentity('stale-user', 'org-stale'), csrfToken: 'stale-csrf' });
    await login;

    expect(runtime.snapshot.status).toBe('anonymous');
    expect(runtime.snapshot.user).toBeUndefined();
    expect(runtime.snapshot.csrfToken).toBeUndefined();
  });

  it('fails closed for default and explicit csrf-required mutations but allows explicit opt-out', async () => {
    const request = vi.fn(async () => ({ status: 200, data: { ok: true }, headers: {} }));
    const runtime = new SessionRuntime(createAdapter({ request }));

    await expect(
      runtime.request({ method: 'POST', href: '/api/v1/orders' }),
    ).rejects.toBeInstanceOf(CsrfTokenMissingError);
    await expect(
      runtime.request({ method: 'POST', href: '/api/v1/orders', requiresCsrf: true }),
    ).rejects.toBeInstanceOf(CsrfTokenMissingError);
    await expect(
      runtime.request({ method: 'POST', href: '/api/v1/orders', requiresCsrf: false }),
    ).resolves.toMatchObject({ status: 200 });

    expect(request).toHaveBeenCalledOnce();
  });

  it('refreshes csrf once and replays the same command identity and canonical body', async () => {
    const request = vi.fn()
      .mockRejectedValueOnce({
        type: 'urn:autoflow:problem:csrf-failed',
        title: 'CSRF failed',
        status: 403,
        code: 'CSRF_FAILED',
        requestId: 'f8b6e3a9-3a0a-4c1c-b3e3-5d65d08c17e2',
        retryable: true,
        meta: { refreshHref: '/api/v1/auth/csrf' },
      })
      .mockResolvedValue({ status: 200, data: { ok: true }, headers: {} });
    const rotateCsrf = vi.fn(async () => ({ csrfToken: 'c'.repeat(32) }));
    const runtime = new SessionRuntime(createAdapter({ request, rotateCsrf }));
    await runtime.login({ email: 'sales@example.test', password: 'password' });

    await expect(runtime.request({
      method: 'POST',
      href: '/api/v1/orders',
      body: { z: 1, a: 2 },
      idempotencyKey: 'idem-command-1',
      etag: '"v1"',
    })).resolves.toMatchObject({ status: 200 });

    expect(rotateCsrf).toHaveBeenCalledOnce();
    expect(request).toHaveBeenCalledTimes(2);
    const apiOrigin = new URL('/api/v1/orders', window.location.origin).origin;
    expect(request.mock.calls[0]?.[0]).toMatchObject({
      method: 'POST',
      href: `${apiOrigin}/api/v1/orders`,
      body: '{"a":2,"z":1}',
      headers: expect.objectContaining({
        'Idempotency-Key': 'idem-command-1',
        'If-Match': '"v1"',
        'X-CSRF-Token': 'csrf-1',
      }),
    });
    expect(request.mock.calls[1]?.[0]).toMatchObject({
      method: 'POST',
      href: `${apiOrigin}/api/v1/orders`,
      body: '{"a":2,"z":1}',
      headers: expect.objectContaining({
        'Idempotency-Key': 'idem-command-1',
        'If-Match': '"v1"',
        'X-CSRF-Token': 'c'.repeat(32),
      }),
    });
  });

  it('bounds the shared timeout across a stalled csrf refresh without replaying the business request', async () => {
    const csrfRefresh = deferred<{ csrfToken: string }>();
    let refreshSignal: AbortSignal | undefined;
    const request = vi.fn()
      .mockRejectedValueOnce({
        type: 'urn:autoflow:problem:csrf-failed',
        title: 'CSRF failed',
        status: 403,
        code: 'CSRF_FAILED',
      })
      .mockImplementation((_request: unknown, signal: AbortSignal) => new Promise((_resolve, reject) => {
        if (signal.aborted) {
          reject(Object.assign(new Error('aborted'), { name: 'AbortError' }));
          return;
        }
        signal.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' })), { once: true });
      }));
    const rotateCsrf = vi.fn((signal?: AbortSignal) => {
      refreshSignal = signal;
      return csrfRefresh.promise;
    });
    const runtime = new SessionRuntime(createAdapter({ request, rotateCsrf }), { requestTimeoutMs: 10 });
    await runtime.login({ email: 'sales@example.test', password: 'password' });

    const requestPromise = runtime.request({ method: 'POST', href: '/api/v1/orders' });
    const outcome = await Promise.race([
      requestPromise.then(() => 'settled', (error: unknown) => ({ code: (error as { code?: string }).code })),
      new Promise<'still-pending'>((resolve) => setTimeout(() => resolve('still-pending'), 80)),
    ]);

    expect(outcome).toEqual({ code: 'REQUEST_TIMEOUT' });
    expect(refreshSignal?.aborted).toBe(true);
    expect(request).toHaveBeenCalledOnce();
    expect((runtime as unknown as { activeRequests: Set<AbortController> }).activeRequests.size).toBe(0);
    csrfRefresh.resolve({ csrfToken: 'unused' });
  });

  it('tracks a 202 command and recovers a terminal result with the same idempotency key', async () => {
    const commandRequest = {
      status: 202,
      data: {
        commandId: 'f8b6e3a9-3a0a-4c1c-b3e3-5d65d08c17e2',
        operationId: 'createOrder',
        state: 'IN_PROGRESS',
        startedAt: '2030-01-01T00:00:00.000Z',
        completedAt: null,
        expiresAt: '2030-01-01T00:05:00.000Z',
        retryAfterMs: 0,
        httpStatus: null,
        resource: null,
        resultHref: null,
        problem: null,
      },
      headers: {
        'X-Request-ID': 'f8b6e3a9-3a0a-4c1c-b3e3-5d65d08c17e2',
        'Retry-After': '1',
        'Cache-Control': 'no-store',
        'Content-Location': '/api/v1/commands/status',
      },
    };
    const statusResponse = {
      status: 200,
      data: {
        commandId: commandRequest.data.commandId,
        operationId: 'createOrder',
        state: 'SUCCEEDED',
        startedAt: '2030-01-01T00:00:00.000Z',
        completedAt: '2030-01-01T00:00:01.000Z',
        expiresAt: '2030-01-01T00:05:00.000Z',
        retryAfterMs: 0,
        httpStatus: 201,
        resource: {
          type: 'ORDER',
          id: 'f8b6e3a9-3a0a-4c1c-b3e3-5d65d08c17e2',
          href: '/api/v1/orders/f8b6e3a9-3a0a-4c1c-b3e3-5d65d08c17e2',
        },
        resultHref: null,
        problem: null,
      },
      headers: {
        'X-Request-ID': 'f8b6e3a9-3a0a-4c1c-b3e3-5d65d08c17e2',
        'Cache-Control': 'no-store',
        'Idempotent-Replay': 'true',
        'Content-Location': '/api/v1/commands/status',
      },
    };
    const request = vi.fn()
      .mockResolvedValueOnce(commandRequest)
      .mockResolvedValueOnce(statusResponse)
      .mockResolvedValueOnce({ status: 200, data: { id: 'order-1' }, headers: {} });
    const runtime = new SessionRuntime(createAdapter({ request }));
    await runtime.login({ email: 'sales@example.test', password: 'password' });

    await runtime.executeCommand({
      method: 'POST',
      href: '/api/v1/orders',
      operationId: 'createOrder',
      body: { order: 'draft' },
      idempotencyKey: 'idem-order-1',
      etag: '"v1"',
    });
    const command = runtime.pendingCommands.list()[0];
    expect(command?.state).toBe('querying-status');

    await expect(runtime.recoverPendingCommand(command?.id ?? '')).resolves.toMatchObject({
      status: 200,
      data: { id: 'order-1' },
    });
    expect(runtime.pendingCommands.list()[0]).toMatchObject({
      state: 'succeeded',
      status: 'succeeded',
      idempotencyKey: 'idem-order-1',
    });
    expect(request.mock.calls[1]?.[0]).toMatchObject({
      href: `${new URL('/api/v1/commands/status', window.location.origin).origin}/api/v1/commands/status`,
      headers: expect.objectContaining({ 'X-Command-Operation': 'createOrder' }),
      idempotencyKey: 'idem-order-1',
    });
    expect(request.mock.calls[2]?.[0]).toMatchObject({
      href: `${new URL('/api/v1/orders/f8b6e3a9-3a0a-4c1c-b3e3-5d65d08c17e2', window.location.origin).origin}/api/v1/orders/f8b6e3a9-3a0a-4c1c-b3e3-5d65d08c17e2`,
    });
  });

  it.each(['status 500', 'status 403', 'validator range error', 'invalid status payload'] as const)('preserves the pending snapshot after a %s and recovers on a later legal status', async (failureKind) => {
    const legalStatus = {
      status: 200,
      data: {
        commandId: 'command-status-error', operationId: 'createOrder', state: 'SUCCEEDED',
        startedAt: '2030-01-01T00:00:00.000Z', completedAt: '2030-01-01T00:00:01.000Z', expiresAt: '2030-01-01T00:05:00.000Z',
        retryAfterMs: 0, httpStatus: 201,
        resource: { type: 'ORDER', id: 'order-1', href: '/api/v1/orders/order-1' }, resultHref: null, problem: null,
      },
      headers: {},
    };
    const failure = failureKind === 'status 500'
      ? { type: 'about:blank', title: 'Internal error', status: 500, code: 'INTERNAL_SERVER_ERROR' }
      : failureKind === 'status 403'
        ? { type: 'about:blank', title: 'Forbidden', status: 403, code: 'PERMISSION_DENIED' }
        : failureKind === 'validator range error'
          ? new RangeError('command status validator overflow')
          : undefined;
    const request = vi.fn().mockResolvedValueOnce({ status: 202, data: { accepted: true }, headers: { 'X-Request-ID': 'submit-request' } });
    if (failure !== undefined) request.mockRejectedValueOnce(failure);
    else request.mockResolvedValueOnce({ status: 200, data: { operationId: 'createOrder', state: 'UNKNOWN' }, headers: {} });
    request
      .mockResolvedValueOnce(legalStatus)
      .mockResolvedValueOnce({ status: 200, data: { id: 'order-1' }, headers: {} });

    const runtime = new SessionRuntime(createAdapter({ request }));
    await runtime.login({ email: 'sales@example.test', password: 'password' });
    await runtime.executeCommand({
      method: 'POST', href: '/api/v1/orders', operationId: 'createOrder', body: { z: 1, a: 2 },
      idempotencyKey: 'idem-status-error', etag: '"v1"',
    });
    const command = runtime.pendingCommands.list()[0];
    const commandId = command?.id ?? '';
    const originalIdentity = {
      id: command?.id,
      idempotencyKey: command?.idempotencyKey,
      canonicalBody: command?.canonicalBody,
      etag: command?.etag,
      method: command?.method,
      href: command?.href,
      operationId: command?.operationId,
      ...(command?.apiVersion === undefined ? {} : { apiVersion: command.apiVersion }),
      sessionEpoch: command?.sessionEpoch,
      createdAt: command?.createdAt,
      recoveryDeadline: command?.recoveryDeadline,
      requestId: command?.requestId,
    };

    if (failureKind === 'invalid status payload') {
      await expect(runtime.recoverPendingCommand(commandId)).rejects.toThrow('Unknown command status state');
    } else {
      await expect(runtime.recoverPendingCommand(commandId)).rejects.toBeDefined();
    }

    expect(runtime.pendingCommands.get(commandId)).toMatchObject({
      ...originalIdentity,
      status: 'in-flight',
      state: 'result-unknown',
    });
    await expect(runtime.recoverPendingCommand(commandId)).resolves.toMatchObject({ status: 200, data: { id: 'order-1' } });
    expect(runtime.pendingCommands.get(commandId)).toMatchObject({ status: 'succeeded', state: 'succeeded', ...originalIdentity });
  });

  it('records stable replay failures as terminal failed commands', async () => {
    const request = vi.fn()
      .mockResolvedValueOnce({ status: 202, data: { accepted: true }, headers: {} })
      .mockResolvedValueOnce({
        status: 200,
        data: {
          commandId: 'command-stable', operationId: 'createOrder', state: 'RECOVERY_REQUIRED',
          startedAt: '2030-01-01T00:00:00.000Z', completedAt: null, expiresAt: '2030-01-01T00:05:00.000Z',
          retryAfterMs: 0, httpStatus: null, resource: null, resultHref: null, problem: null,
        },
        headers: {},
      })
      .mockRejectedValueOnce({
        type: 'urn:autoflow:problem:version-conflict', title: 'Version conflict', status: 409,
        code: 'VERSION_CONFLICT', meta: { currentEtag: '"v2"' },
      });
    const runtime = new SessionRuntime(createAdapter({ request }));
    await runtime.login({ email: 'sales@example.test', password: 'password' });
    await runtime.executeCommand({ method: 'POST', href: '/api/v1/orders', operationId: 'createOrder', body: { order: 'draft' }, idempotencyKey: 'idem-stable', etag: '"v1"' });
    const commandId = runtime.pendingCommands.list()[0]?.id ?? '';

    await expect(runtime.recoverPendingCommand(commandId)).rejects.toMatchObject({ status: 409 });
    expect(runtime.pendingCommands.get(commandId)).toMatchObject({ status: 'failed', state: 'failed-stable', idempotencyKey: 'idem-stable', etag: '"v1"' });
    await expect(runtime.recoverPendingCommand(commandId)).rejects.toBeInstanceOf(PendingCommandFailedError);
    expect(request).toHaveBeenCalledTimes(3);
  });

  it('replays a command-not-found result with the exact original identity', async () => {
    const request = vi.fn()
      .mockResolvedValueOnce({ status: 202, data: { accepted: true }, headers: {} })
      .mockRejectedValueOnce(new ApiProblemError(404, { type: 'about:blank', title: 'Command not found', status: 404, code: 'COMMAND_NOT_FOUND' }))
      .mockResolvedValueOnce({ status: 201, data: { id: 'order-1' }, headers: {} });
    const runtime = new SessionRuntime(createAdapter({ request }));
    await runtime.login({ email: 'sales@example.test', password: 'password' });
    await runtime.executeCommand({ method: 'POST', href: '/api/v1/orders', operationId: 'createOrder', body: { z: 1, a: 2 }, idempotencyKey: 'idem-not-found', etag: '"v1"' });
    const commandId = runtime.pendingCommands.list()[0]?.id ?? '';

    await expect(runtime.recoverPendingCommand(commandId)).resolves.toMatchObject({ status: 201 });
    expect(request.mock.calls[2]?.[0]).toMatchObject({
      method: 'POST',
      operationId: 'createOrder',
      href: expect.stringContaining('/api/v1/orders'),
      body: '{"a":2,"z":1}',
      idempotencyKey: 'idem-not-found',
      etag: '"v1"',
    });
    expect(runtime.pendingCommands.get(commandId)).toMatchObject({ status: 'succeeded', state: 'succeeded' });
  });

  it('does not grant command-not-found replay to a plain problem-shaped error', async () => {
    const request = vi.fn()
      .mockResolvedValueOnce({ status: 202, data: { accepted: true }, headers: {} })
      .mockRejectedValueOnce({ type: 'about:blank', title: 'Command not found', status: 404, code: 'COMMAND_NOT_FOUND' });
    const runtime = new SessionRuntime(createAdapter({ request }));
    await runtime.login({ email: 'sales@example.test', password: 'password' });
    await runtime.executeCommand({ method: 'POST', href: '/api/v1/orders', operationId: 'createOrder', body: { order: 'draft' }, idempotencyKey: 'idem-plain-not-found' });
    const commandId = runtime.pendingCommands.list()[0]?.id ?? '';

    await expect(runtime.recoverPendingCommand(commandId)).rejects.toBeDefined();
    expect(request).toHaveBeenCalledTimes(2);
    expect(runtime.pendingCommands.get(commandId)).toMatchObject({
      status: 'in-flight',
      state: 'result-unknown',
    });
    expect(runtime.pendingCommands.get(commandId)?.recoveryAttempts).toBeUndefined();
  });

  it('does not dispatch another status read after an in-progress sleep crosses the original deadline', async () => {
    let now = 90;
    let statusReads = 0;
    const inProgress = {
      status: 200,
      data: {
        commandId: 'command-deadline-sleep', operationId: 'createOrder', state: 'IN_PROGRESS',
        startedAt: '2030-01-01T00:00:00.000Z', completedAt: null, expiresAt: '2030-01-01T00:05:00.000Z',
        retryAfterMs: 1, httpStatus: null, resource: null, resultHref: null, problem: null,
      },
      headers: {},
    };
    const request = vi.fn(async (requestInput: { operationId?: string }) => {
      if (requestInput.operationId === 'createOrder') return { status: 202, data: { accepted: true }, headers: {} };
      statusReads += 1;
      return inProgress;
    });
    const runtime = new SessionRuntime(createAdapter({ request }), {
      now: () => now,
      recoveryWindowMs: 10,
      sleep: async (milliseconds) => { now += milliseconds + 10; },
    });
    await runtime.login({ email: 'sales@example.test', password: 'password' });
    await runtime.executeCommand({ method: 'POST', href: '/api/v1/orders', operationId: 'createOrder', body: { order: 'draft' }, idempotencyKey: 'idem-deadline-sleep' });
    const commandId = runtime.pendingCommands.list()[0]?.id ?? '';

    await expect(runtime.recoverPendingCommand(commandId)).rejects.toThrow('recovery window has expired');
    expect(statusReads).toBe(1);
    expect(request).toHaveBeenCalledTimes(2);
    expect(runtime.pendingCommands.get(commandId)).toMatchObject({ status: 'failed', state: 'failed-stable', problem: { code: 'RECOVERY_WINDOW_EXPIRED' } });
  });

  it('stops before hydration when a terminal status arrives after the original deadline', async () => {
    let now = 90;
    const request = vi.fn(async (requestInput: { operationId?: string }) => {
      if (requestInput.operationId === 'createOrder') return { status: 202, data: { accepted: true }, headers: {} };
      now = 101;
      return {
        status: 200,
        data: {
          commandId: 'command-deadline-terminal', operationId: 'createOrder', state: 'SUCCEEDED',
          startedAt: '2030-01-01T00:00:00.000Z', completedAt: '2030-01-01T00:00:01.000Z', expiresAt: '2030-01-01T00:05:00.000Z',
          retryAfterMs: 0, httpStatus: 201, resource: { resourceType: 'ORDER', resourceId: 'order-1', href: '/api/v1/orders/order-1' },
          resultHref: null, problem: null,
        },
        headers: {},
      };
    });
    const runtime = new SessionRuntime(createAdapter({ request }), { now: () => now, recoveryWindowMs: 10 });
    await runtime.login({ email: 'sales@example.test', password: 'password' });
    await runtime.executeCommand({ method: 'POST', href: '/api/v1/orders', operationId: 'createOrder', body: { order: 'draft' }, idempotencyKey: 'idem-deadline-terminal' });
    const commandId = runtime.pendingCommands.list()[0]?.id ?? '';

    await expect(runtime.recoverPendingCommand(commandId)).rejects.toThrow('recovery window has expired');
    expect(request).toHaveBeenCalledTimes(2);
    expect(runtime.pendingCommands.get(commandId)).toMatchObject({ status: 'failed', state: 'failed-stable', problem: { code: 'RECOVERY_WINDOW_EXPIRED' } });
  });

  it('keeps a newer successful reconciliation from being downgraded by an older status rejection', async () => {
    const firstStatus = deferred<{ status: number; data: unknown; headers: Record<string, string> }>();
    let statusReads = 0;
    const request = vi.fn(async (requestInput: { operationId?: string }) => {
      if (requestInput.operationId === 'createOrder') return { status: 202, data: { accepted: true }, headers: {} };
      statusReads += 1;
      if (statusReads === 1) return firstStatus.promise;
      if (requestInput.operationId === 'getCommandStatus') {
        return {
          status: 200,
          data: {
            commandId: 'command-race', operationId: 'createOrder', state: 'SUCCEEDED',
            startedAt: '2030-01-01T00:00:00.000Z', completedAt: '2030-01-01T00:00:01.000Z', expiresAt: '2030-01-01T00:05:00.000Z',
            retryAfterMs: 0, httpStatus: 201, resource: { resourceType: 'ORDER', resourceId: 'order-race', href: '/api/v1/orders/order-race' },
            resultHref: null, problem: null,
          },
          headers: {},
        };
      }
      return { status: 200, data: { id: 'order-race' }, headers: {} };
    });
    const runtime = new SessionRuntime(createAdapter({ request }));
    await runtime.login({ email: 'sales@example.test', password: 'password' });
    await runtime.executeCommand({ method: 'POST', href: '/api/v1/orders', operationId: 'createOrder', body: { order: 'draft' }, idempotencyKey: 'idem-race' });
    const commandId = runtime.pendingCommands.list()[0]?.id ?? '';

    const olderRecovery = runtime.recoverPendingCommand(commandId);
    await Promise.resolve();
    const newerRecovery = runtime.recoverPendingCommand(commandId);
    await expect(newerRecovery).resolves.toMatchObject({ status: 200, data: { id: 'order-race' } });
    firstStatus.reject(new Error('late status read failed'));
    await expect(olderRecovery).rejects.toThrow('late status read failed');

    expect(runtime.pendingCommands.get(commandId)).toMatchObject({ status: 'succeeded', state: 'succeeded' });
  });

  it('records a terminal recovery-window expiry without replaying a command', async () => {
    let now = 100;
    const request = vi.fn().mockResolvedValueOnce({ status: 202, data: { accepted: true }, headers: {} });
    const runtime = new SessionRuntime(createAdapter({ request }), { now: () => now, recoveryWindowMs: 10 });
    await runtime.login({ email: 'sales@example.test', password: 'password' });
    await runtime.executeCommand({ method: 'POST', href: '/api/v1/orders', operationId: 'createOrder', body: { order: 'draft' }, idempotencyKey: 'idem-expired' });
    const commandId = runtime.pendingCommands.list()[0]?.id ?? '';
    now = 111;

    await expect(runtime.recoverPendingCommand(commandId)).rejects.toThrow('recovery window has expired');
    expect(runtime.pendingCommands.get(commandId)).toMatchObject({ status: 'failed', state: 'failed-stable', idempotencyKey: 'idem-expired' });
    expect(request).toHaveBeenCalledOnce();
  });

  it('preserves the recovery-window terminal problem after actual in-progress polling expires', async () => {
    let now = 100;
    const inProgress = (commandId: string) => ({
      status: 200,
      data: {
        commandId,
        operationId: 'createOrder',
        state: 'IN_PROGRESS',
        startedAt: '2030-01-01T00:00:00.000Z',
        completedAt: null,
        expiresAt: '2030-01-01T00:05:00.000Z',
        retryAfterMs: 5,
        httpStatus: null,
        resource: null,
        resultHref: null,
        problem: null,
      },
      headers: {},
    });
    const request = vi.fn()
      .mockResolvedValueOnce({ status: 202, data: { accepted: true }, headers: {} })
      .mockResolvedValueOnce(inProgress('command-polling'))
      .mockResolvedValueOnce(inProgress('command-polling'))
      .mockResolvedValueOnce(inProgress('command-polling'));
    const sleep = vi.fn(async (milliseconds: number) => { now += milliseconds; });
    const runtime = new SessionRuntime(createAdapter({ request }), {
      now: () => now,
      recoveryWindowMs: 10,
      sleep,
    });
    await runtime.login({ email: 'sales@example.test', password: 'password' });
    await runtime.executeCommand({
      method: 'POST',
      href: '/api/v1/orders',
      operationId: 'createOrder',
      body: { order: 'draft' },
      idempotencyKey: 'idem-polling',
    });
    const commandId = runtime.pendingCommands.list()[0]?.id ?? '';

    await expect(runtime.recoverPendingCommand(commandId)).rejects.toThrow('recovery window has expired');
    expect(sleep).toHaveBeenCalledTimes(2);
    expect(request).toHaveBeenCalledTimes(4);
    expect(runtime.pendingCommands.get(commandId)).toMatchObject({
      status: 'failed',
      state: 'failed-stable',
      problem: { status: 409, code: 'RECOVERY_WINDOW_EXPIRED' },
    });

    await expect(runtime.recoverPendingCommand(commandId)).rejects.toBeInstanceOf(PendingCommandFailedError);
    expect(request).toHaveBeenCalledTimes(4);
  });

  it('keeps an unavailable replay result recoverable while making a command failure terminal', async () => {
    const failedRequest = vi.fn()
      .mockResolvedValueOnce({ status: 202, data: { accepted: true }, headers: {} })
      .mockResolvedValueOnce({
        status: 200,
        data: {
          commandId: 'command-failed', operationId: 'createOrder', state: 'FAILED',
          startedAt: '2030-01-01T00:00:00.000Z', completedAt: '2030-01-01T00:00:01.000Z', expiresAt: '2030-01-01T00:05:00.000Z',
          retryAfterMs: 0, httpStatus: 409, resource: null, resultHref: null,
          problem: { type: 'about:blank', title: 'Version conflict', status: 409, code: 'VERSION_CONFLICT' },
        },
        headers: {},
      });
    const failedRuntime = new SessionRuntime(createAdapter({ request: failedRequest }));
    await failedRuntime.login({ email: 'sales@example.test', password: 'password' });
    await failedRuntime.executeCommand({ method: 'POST', href: '/api/v1/orders', operationId: 'createOrder', body: { order: 'draft' }, idempotencyKey: 'idem-failed' });
    const failedId = failedRuntime.pendingCommands.list()[0]?.id ?? '';
    await expect(failedRuntime.recoverPendingCommand(failedId)).rejects.toMatchObject({ problem: { code: 'VERSION_CONFLICT' } });
    expect(failedRuntime.pendingCommands.get(failedId)).toMatchObject({ status: 'failed', state: 'failed-stable' });

    const unavailableRequest = vi.fn()
      .mockResolvedValueOnce({ status: 202, data: { accepted: true }, headers: {} })
      .mockResolvedValueOnce({
        status: 200,
        data: {
          commandId: 'command-unavailable', operationId: 'createOrder', state: 'RECOVERY_REQUIRED',
          startedAt: '2030-01-01T00:00:00.000Z', completedAt: null, expiresAt: '2030-01-01T00:05:00.000Z',
          retryAfterMs: 0, httpStatus: null, resource: null, resultHref: null, problem: null,
        },
        headers: {},
      })
      .mockRejectedValueOnce({ type: 'about:blank', title: 'Unavailable', status: 503, code: 'SERVICE_UNAVAILABLE' });
    const unavailableRuntime = new SessionRuntime(createAdapter({ request: unavailableRequest }));
    await unavailableRuntime.login({ email: 'sales@example.test', password: 'password' });
    await unavailableRuntime.executeCommand({ method: 'POST', href: '/api/v1/orders', operationId: 'createOrder', body: { order: 'draft' }, idempotencyKey: 'idem-unavailable' });
    const unavailableId = unavailableRuntime.pendingCommands.list()[0]?.id ?? '';
    await expect(unavailableRuntime.recoverPendingCommand(unavailableId)).rejects.toMatchObject({ status: 503 });
    expect(unavailableRuntime.pendingCommands.get(unavailableId)).toMatchObject({ status: 'in-flight', state: 'result-unknown' });
  });

  it('F4-D1 expires a status rejection that arrives after the original recovery deadline', async () => {
    let now = 99;
    const request = vi.fn(async (requestInput: { operationId?: string }) => {
      if (requestInput.operationId === 'createOrder') {
        return { status: 202, data: { accepted: true }, headers: {} };
      }
      now = 101;
      throw new ApiProblemError(503, {
        type: 'about:blank', title: 'Status unavailable', status: 503, code: 'STATUS_UNAVAILABLE',
      });
    });
    const runtime = new SessionRuntime(createAdapter({ request }), { now: () => now, recoveryWindowMs: 1 });
    await runtime.login({ email: 'sales@example.test', password: 'password' });
    await runtime.executeCommand({
      method: 'POST', href: '/api/v1/orders', operationId: 'createOrder', body: { order: 'draft' },
      idempotencyKey: 'f4-d1',
    });
    const commandId = runtime.pendingCommands.list()[0]?.id ?? '';

    await expect(runtime.recoverPendingCommand(commandId)).rejects.toThrow('recovery window has expired');
    expect(request).toHaveBeenCalledTimes(2);
    expect(runtime.pendingCommands.get(commandId)).toMatchObject({
      status: 'failed', state: 'failed-stable', problem: { code: 'RECOVERY_WINDOW_EXPIRED' },
    });
  });

  it('F4-D2 expires a sleep rejection that crosses the original recovery deadline', async () => {
    let now = 99;
    const request = vi.fn(async (requestInput: { operationId?: string }) => {
      if (requestInput.operationId === 'createOrder') {
        return { status: 202, data: { accepted: true }, headers: {} };
      }
      return {
        status: 200,
        data: {
          commandId: 'f4-d2', operationId: 'createOrder', state: 'IN_PROGRESS',
          startedAt: '2030-01-01T00:00:00.000Z', completedAt: null, expiresAt: '2030-01-01T00:05:00.000Z',
          retryAfterMs: 1, httpStatus: null, resource: null, resultHref: null, problem: null,
        },
        headers: {},
      };
    });
    const runtime = new SessionRuntime(createAdapter({ request }), {
      now: () => now,
      recoveryWindowMs: 1,
      sleep: async () => {
        now = 101;
        throw new Error('sleep interrupted after deadline');
      },
    });
    await runtime.login({ email: 'sales@example.test', password: 'password' });
    await runtime.executeCommand({
      method: 'POST', href: '/api/v1/orders', operationId: 'createOrder', body: { order: 'draft' },
      idempotencyKey: 'f4-d2',
    });
    const commandId = runtime.pendingCommands.list()[0]?.id ?? '';

    await expect(runtime.recoverPendingCommand(commandId)).rejects.toThrow('recovery window has expired');
    expect(request).toHaveBeenCalledTimes(2);
    expect(runtime.pendingCommands.get(commandId)).toMatchObject({
      status: 'failed', state: 'failed-stable', problem: { code: 'RECOVERY_WINDOW_EXPIRED' },
    });
  });

  it.each([['F4-D3', 201], ['F4-D4', 202]] as const)('%s rejects a late replay response without dispatching another request', async (_signature, lateStatus) => {
    let now = 99;
    const request = vi.fn(async (requestInput: { operationId?: string }) => {
      if (requestInput.operationId === 'createOrder') {
        if (request.mock.calls.length === 1) return { status: 202, data: { accepted: true }, headers: {} };
        now = 101;
        return { status: lateStatus, data: { accepted: true }, headers: {} };
      }
      return {
        status: 200,
        data: {
          commandId: 'f4-d3-d4', operationId: 'createOrder', state: 'RECOVERY_REQUIRED',
          startedAt: '2030-01-01T00:00:00.000Z', completedAt: null, expiresAt: '2030-01-01T00:05:00.000Z',
          retryAfterMs: 0, httpStatus: null, resource: null, resultHref: null, problem: null,
        },
        headers: {},
      };
    });
    const runtime = new SessionRuntime(createAdapter({ request }), { now: () => now, recoveryWindowMs: 1 });
    await runtime.login({ email: 'sales@example.test', password: 'password' });
    await runtime.executeCommand({
      method: 'POST', href: '/api/v1/orders', operationId: 'createOrder', body: { order: 'draft' },
      idempotencyKey: `f4-d-${lateStatus}`,
    });
    const commandId = runtime.pendingCommands.list()[0]?.id ?? '';

    await expect(runtime.recoverPendingCommand(commandId)).rejects.toThrow('recovery window has expired');
    expect(request).toHaveBeenCalledTimes(3);
    expect(runtime.pendingCommands.get(commandId)).toMatchObject({
      status: 'failed', state: 'failed-stable', problem: { code: 'RECOVERY_WINDOW_EXPIRED' },
    });
  });

  it('F4-D5 does not claim command-not-found after a newer trusted success', async () => {
    const status = deferred<never>();
    const commandNotFound = new ApiProblemError(404, {
      type: 'about:blank', title: 'Command not found', status: 404, code: 'COMMAND_NOT_FOUND',
    });
    const request = vi.fn()
      .mockResolvedValueOnce({ status: 202, data: { accepted: true }, headers: {} })
      .mockImplementationOnce(() => status.promise)
      .mockResolvedValueOnce({ status: 201, data: { id: 'should-not-replay' }, headers: {} });
    const runtime = new SessionRuntime(createAdapter({ request }));
    await runtime.login({ email: 'sales@example.test', password: 'password' });
    await runtime.executeCommand({
      method: 'POST', href: '/api/v1/orders', operationId: 'createOrder', body: { order: 'draft' },
      idempotencyKey: 'f4-d5',
    });
    const commandId = runtime.pendingCommands.list()[0]?.id ?? '';
    const recovery = runtime.recoverPendingCommand(commandId);
    await vi.waitFor(() => expect(request).toHaveBeenCalledTimes(2));
    runtime.pendingCommands.update(commandId, { status: 'succeeded', state: 'succeeded' });
    const trustedSnapshot = runtime.pendingCommands.get(commandId);
    status.reject(commandNotFound);

    await expect(recovery).rejects.toBeDefined();
    expect(request).toHaveBeenCalledTimes(2);
    expect(runtime.pendingCommands.get(commandId)).toEqual(trustedSnapshot);
  });

  it('F4-D6 does not claim command-not-found after a newer trusted failure', async () => {
    const status = deferred<never>();
    const commandNotFound = new ApiProblemError(404, {
      type: 'about:blank', title: 'Command not found', status: 404, code: 'COMMAND_NOT_FOUND',
    });
    const failedProblem = {
      type: 'about:blank', title: 'Already failed', status: 409, code: 'ALREADY_FAILED',
    } as const;
    const request = vi.fn()
      .mockResolvedValueOnce({ status: 202, data: { accepted: true }, headers: {} })
      .mockImplementationOnce(() => status.promise)
      .mockResolvedValueOnce({ status: 201, data: { id: 'should-not-replay' }, headers: {} });
    const runtime = new SessionRuntime(createAdapter({ request }));
    await runtime.login({ email: 'sales@example.test', password: 'password' });
    await runtime.executeCommand({
      method: 'POST', href: '/api/v1/orders', operationId: 'createOrder', body: { order: 'draft' },
      idempotencyKey: 'f4-d6',
    });
    const commandId = runtime.pendingCommands.list()[0]?.id ?? '';
    const recovery = runtime.recoverPendingCommand(commandId);
    await vi.waitFor(() => expect(request).toHaveBeenCalledTimes(2));
    runtime.pendingCommands.update(commandId, { status: 'failed', state: 'failed-stable', problem: failedProblem });
    const trustedSnapshot = runtime.pendingCommands.get(commandId);
    status.reject(commandNotFound);

    await expect(recovery).rejects.toBeDefined();
    expect(request).toHaveBeenCalledTimes(2);
    expect(runtime.pendingCommands.get(commandId)).toEqual(trustedSnapshot);
  });

  it('keeps a connection reset result unknown until the command is reconciled', async () => {
    const request = vi.fn().mockRejectedValueOnce(new TypeError('connection reset'));
    const runtime = new SessionRuntime(createAdapter({ request }));
    await runtime.login({ email: 'sales@example.test', password: 'password' });

    await expect(runtime.executeCommand({
      method: 'POST',
      href: '/api/v1/orders',
      operationId: 'createOrder',
      body: { order: 'draft' },
      idempotencyKey: 'idem-reset',
    })).rejects.toThrow('connection reset');
    expect(runtime.pendingCommands.list()).toEqual([
      expect.objectContaining({
        status: 'in-flight',
        state: 'result-unknown',
        problem: expect.objectContaining({ status: 500, detail: 'connection reset' }),
      }),
    ]);
  });

  it('records idempotency key reuse as a stable replay failure without changing identity', async () => {
    const request = vi.fn()
      .mockResolvedValueOnce({ status: 202, data: { accepted: true }, headers: {} })
      .mockResolvedValueOnce({
        status: 200,
        data: {
          commandId: 'command-key-reused', operationId: 'createOrder', state: 'RECOVERY_REQUIRED',
          startedAt: '2030-01-01T00:00:00.000Z', completedAt: null, expiresAt: '2030-01-01T00:05:00.000Z',
          retryAfterMs: 0, httpStatus: null, resource: null, resultHref: null, problem: null,
        },
        headers: {},
      })
      .mockRejectedValueOnce({
        type: 'urn:autoflow:problem:idempotency-key-reused',
        title: 'Idempotency key reused',
        status: 409,
        code: 'IDEMPOTENCY_KEY_REUSED',
      });
    const runtime = new SessionRuntime(createAdapter({ request }));
    await runtime.login({ email: 'sales@example.test', password: 'password' });
    await runtime.executeCommand({
      method: 'POST',
      href: '/api/v1/orders',
      operationId: 'createOrder',
      body: { order: 'draft' },
      idempotencyKey: 'idem-reused',
      etag: '"v1"',
    });
    const commandId = runtime.pendingCommands.list()[0]?.id ?? '';

    await expect(runtime.recoverPendingCommand(commandId)).rejects.toMatchObject({ status: 409, code: 'IDEMPOTENCY_KEY_REUSED' });
    expect(runtime.pendingCommands.get(commandId)).toMatchObject({
      status: 'failed',
      state: 'failed-stable',
      idempotencyKey: 'idem-reused',
      etag: '"v1"',
      problem: { code: 'IDEMPOTENCY_KEY_REUSED' },
    });
    await expect(runtime.recoverPendingCommand(commandId)).rejects.toBeInstanceOf(PendingCommandFailedError);
    expect(request).toHaveBeenCalledTimes(3);
  });

  it('requires an explicit operation identity for commands and bounds a stalled request', async () => {
    const runtime = new SessionRuntime(createAdapter({ request: async (_request, signal) => await new Promise((_resolve, reject) => {
      signal.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' })));
    }) }), { requestTimeoutMs: 10 });
    await runtime.login({ email: 'sales@example.test', password: 'password' });

    await expect(runtime.executeCommand({ method: 'POST', href: '/api/v1/orders', body: { order: 'draft' } })).rejects.toThrow('operationId');
    await expect(runtime.request({ method: 'GET', href: '/api/v1/customers' })).rejects.toMatchObject({ code: 'REQUEST_TIMEOUT' });
    await expect(runtime.executeCommand({ method: 'POST', href: '/api/v1/orders', operationId: 'createOrder', body: { order: 'draft' }, idempotencyKey: 'idem-timeout' })).rejects.toMatchObject({ code: 'REQUEST_TIMEOUT' });
    expect(runtime.pendingCommands.list()).toEqual([expect.objectContaining({ status: 'in-flight', state: 'result-unknown', problem: expect.objectContaining({ code: 'REQUEST_TIMEOUT' }) })]);
  });

  it('ignores a stale login rejection after logout changed the epoch', async () => {
    const loginDeferred = deferred<{ user: SessionUser; identity: ReturnType<typeof createIdentity>; csrfToken: string }>();
    const runtime = new SessionRuntime(
      createAdapter({ login: async () => loginDeferred.promise }),
    );
    const login = runtime.login({ email: 'sales@example.test', password: 'password' });
    await Promise.resolve();

    await runtime.logout();
    loginDeferred.reject(new Error('stale login failure'));
    await login;

    expect(runtime.snapshot.status).toBe('anonymous');
    expect(runtime.snapshot.epoch).toBe(1);
    expect(runtime.snapshot.problem).toBeUndefined();
  });

  it('ignores a stale bootstrap rejection after logout changed the epoch', async () => {
    const bootstrapDeferred = deferred<SessionBootstrapResponse>();
    const runtime = new SessionRuntime(
      createAdapter({ bootstrap: async () => bootstrapDeferred.promise }),
    );
    const bootstrap = runtime.bootstrap();
    await Promise.resolve();

    await runtime.logout();
    bootstrapDeferred.reject(new Error('stale bootstrap failure'));
    await bootstrap;

    expect(runtime.snapshot.status).toBe('anonymous');
    expect(runtime.snapshot.epoch).toBe(1);
    expect(runtime.snapshot.problem).toBeUndefined();
  });

  it('bounds a stalled bootstrap with the request timeout and publishes a recoverable error', async () => {
    let bootstrapSignal: AbortSignal | undefined;
    const runtime = new SessionRuntime(createAdapter({
      bootstrap: async (signal) => {
        bootstrapSignal = signal;
        return new Promise<SessionBootstrapResponse>(() => undefined);
      },
    }), { requestTimeoutMs: 10 });

    vi.useFakeTimers();
    try {
      const bootstrap = runtime.bootstrap();
      await vi.advanceTimersByTimeAsync(10);
      await expect(bootstrap).resolves.toMatchObject({
        status: 'error',
        problem: { code: 'REQUEST_TIMEOUT', retryable: true },
      });
      expect(bootstrapSignal?.aborted).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  type I1RequestInput = {
    apiVersion?: 'v1' | 'v2';
    method: string;
    href: string;
    body?: unknown;
    headers?: Record<string, string>;
    idempotencyKey?: string;
    etag?: string;
    operationId?: string;
  };

  const i1CommandFields = [
    'id', 'idempotencyKey', 'sessionEpoch', 'operationId', 'apiVersion', 'method', 'href',
    'canonicalBody', 'etag', 'createdAt', 'recoveryDeadline', 'recoveryAttempts', 'requestId',
    'status', 'state', 'problem',
  ] as const;

  function i1Field(value: unknown, present: boolean): unknown {
    if (!present) return { presence: 'absent' };
    if (value === undefined) return { presence: 'undefined' };
    return { presence: 'value', value };
  }

  function i1CommandSnapshot(command: unknown): Record<string, unknown> {
    const record = command !== null && typeof command === 'object' ? command as Record<string, unknown> : {};
    return Object.fromEntries(i1CommandFields.map((field) => [
      field,
      i1Field(record[field], Object.prototype.hasOwnProperty.call(record, field)),
    ]));
  }

  function i1PendingSnapshot(runtime: SessionRuntime): unknown[] {
    return runtime.pendingCommands.list().map(i1CommandSnapshot);
  }

  async function i1RequestSnapshot(request: I1RequestInput): Promise<Record<string, unknown>> {
    const canonicalBody = request.body === undefined
      ? undefined
      : (typeof request.body === 'string' ? request.body : JSON.stringify(request.body));
    const bodyDigest = canonicalBody === undefined
      ? undefined
      : (await import('node:crypto')).createHash('sha256').update(canonicalBody).digest('hex');
    return {
      apiVersion: request.apiVersion ?? 'v1',
      method: request.method,
      href: request.href,
      operationId: request.operationId,
      idempotencyKey: request.idempotencyKey,
      etag: request.etag,
      body: i1Field(request.body, Object.prototype.hasOwnProperty.call(request, 'body')),
      canonicalBody,
      canonicalBodySha256: bodyDigest,
      headers: request.headers,
    };
  }

  async function i1Dispatch(
    trace: Array<Record<string, unknown>>,
    runtime: SessionRuntime,
    request: I1RequestInput,
  ): Promise<void> {
    trace.push({
      phase: 'dispatch',
      request: await i1RequestSnapshot(request),
      pendingBefore: i1PendingSnapshot(runtime),
    });
  }

  async function i1EmitEvidence(
    signature: string,
    intent: Record<string, unknown>,
    trace: Array<Record<string, unknown>>,
    runtime: SessionRuntime,
  ): Promise<void> {
    const evidence = {
      schema: 'fe39-c-f4-i1-diagnostic-v1',
      signature,
      intent,
      requests: trace.filter((entry) => entry.phase === 'dispatch'),
      settles: trace.filter((entry) => entry.phase === 'settle'),
      finalPending: i1PendingSnapshot(runtime),
    };
    console.log(`F4_I1_EVIDENCE ${JSON.stringify(evidence)}`);
  }

  it('F4-I1-D1 records the full status-503 expiry trace before asserting the deadline guard', async () => {
    let now = 99;
    const trace: Array<Record<string, unknown>> = [];
    const request = vi.fn(async (requestInput: I1RequestInput) => {
      await i1Dispatch(trace, runtime, requestInput);
      if (requestInput.operationId === 'createOrder') {
        return { status: 202, data: { accepted: true }, headers: { 'X-Request-ID': 'i1-d1-post' } };
      }
      now = 101;
      throw new ApiProblemError(503, {
        type: 'about:blank', title: 'Status unavailable', status: 503, code: 'STATUS_UNAVAILABLE',
      });
    });
    const runtime = new SessionRuntime(createAdapter({ request }), { now: () => now, recoveryWindowMs: 1 });
    await runtime.login({ email: 'sales@example.test', password: 'password' });
    await runtime.executeCommand({
      method: 'POST', href: '/api/v1/orders', operationId: 'createOrder', body: { order: 'draft' },
      idempotencyKey: 'f4-i1-d1', etag: '"v1"',
    });
    const commandId = runtime.pendingCommands.list()[0]?.id ?? '';
    const failure = await runtime.recoverPendingCommand(commandId).catch((error: unknown) => error);
    trace.push({ phase: 'settle', failure: i1Field(failure, failure !== undefined), pending: i1PendingSnapshot(runtime) });
    await i1EmitEvidence('F4-I1-D1', {
      nowBefore: 99, recoveryDeadline: 100, statusError: 'ApiProblemError:503', target: 'expiry',
    }, trace, runtime);

    expect(failure).toMatchObject({ message: 'The pending command recovery window has expired.' });
    expect(request).toHaveBeenCalledTimes(2);
    expect(runtime.pendingCommands.get(commandId)).toMatchObject({
      idempotencyKey: 'f4-i1-d1', sessionEpoch: 1, operationId: 'createOrder',
      method: 'POST', href: '/api/v1/orders', canonicalBody: '{"order":"draft"}', etag: '"v1"',
      recoveryDeadline: 100, status: 'failed', state: 'failed-stable',
      problem: { status: 409, code: 'RECOVERY_WINDOW_EXPIRED' },
    });
    expect(i1CommandSnapshot(runtime.pendingCommands.get(commandId)).apiVersion).toEqual({ presence: 'absent' });
    expect(i1CommandSnapshot(runtime.pendingCommands.get(commandId)).recoveryAttempts).toEqual({ presence: 'absent' });
    expect(trace.filter((entry) => entry.phase === 'dispatch').map((entry) => (entry.request as Record<string, unknown>).method)).toEqual(['POST', 'GET']);
  });

  it('F4-I1-D2 records the full IN_PROGRESS sleep-expiry trace before asserting the deadline guard', async () => {
    let now = 99;
    const trace: Array<Record<string, unknown>> = [];
    const request = vi.fn(async (requestInput: I1RequestInput) => {
      await i1Dispatch(trace, runtime, requestInput);
      if (requestInput.operationId === 'createOrder') {
        return { status: 202, data: { accepted: true }, headers: { 'X-Request-ID': 'i1-d2-post' } };
      }
      return {
        status: 200,
        data: {
          commandId: 'i1-d2', operationId: 'createOrder', state: 'IN_PROGRESS',
          startedAt: '2030-01-01T00:00:00.000Z', completedAt: null, expiresAt: '2030-01-01T00:05:00.000Z',
          retryAfterMs: 1, httpStatus: null, resource: null, resultHref: null, problem: null,
        },
        headers: { 'X-Request-ID': 'i1-d2-status' },
      };
    });
    const runtime = new SessionRuntime(createAdapter({ request }), {
      now: () => now,
      recoveryWindowMs: 1,
      sleep: async () => {
        now = 101;
        throw new Error('sleep interrupted after deadline');
      },
    });
    await runtime.login({ email: 'sales@example.test', password: 'password' });
    await runtime.executeCommand({
      method: 'POST', href: '/api/v1/orders', operationId: 'createOrder', body: { order: 'draft' },
      idempotencyKey: 'f4-i1-d2', etag: '"v1"',
    });
    const commandId = runtime.pendingCommands.list()[0]?.id ?? '';
    const failure = await runtime.recoverPendingCommand(commandId).catch((error: unknown) => error);
    trace.push({ phase: 'settle', failure: i1Field(failure, failure !== undefined), pending: i1PendingSnapshot(runtime) });
    await i1EmitEvidence('F4-I1-D2', {
      nowBefore: 99, recoveryDeadline: 100, status: 'IN_PROGRESS', sleepAt: 101, target: 'expiry',
    }, trace, runtime);

    expect(failure).toMatchObject({ message: 'The pending command recovery window has expired.' });
    expect(request).toHaveBeenCalledTimes(2);
    expect(runtime.pendingCommands.get(commandId)).toMatchObject({
      idempotencyKey: 'f4-i1-d2', sessionEpoch: 1, operationId: 'createOrder',
      recoveryDeadline: 100, status: 'failed', state: 'failed-stable',
      problem: { status: 409, code: 'RECOVERY_WINDOW_EXPIRED' },
    });
    expect(i1CommandSnapshot(runtime.pendingCommands.get(commandId)).recoveryAttempts).toEqual({ presence: 'absent' });
    expect(trace.filter((entry) => entry.phase === 'dispatch').map((entry) => (entry.request as Record<string, unknown>).method)).toEqual(['POST', 'GET']);
  });

  it.each([['F4-I1-D3', 201], ['F4-I1-D4', 202]] as const)('%s records the full late replay trace before asserting the deadline guard', async (signature, lateStatus) => {
    let now = 99;
    const trace: Array<Record<string, unknown>> = [];
    const request = vi.fn(async (requestInput: I1RequestInput) => {
      await i1Dispatch(trace, runtime, requestInput);
      if (requestInput.operationId === 'createOrder') {
        if (request.mock.calls.length === 1) {
          return { status: 202, data: { accepted: true }, headers: { 'X-Request-ID': `${signature}-post` } };
        }
        now = 101;
        return { status: lateStatus, data: { accepted: true }, headers: { 'X-Request-ID': `${signature}-replay` } };
      }
      return {
        status: 200,
        data: {
          commandId: signature, operationId: 'createOrder', state: 'RECOVERY_REQUIRED',
          startedAt: '2030-01-01T00:00:00.000Z', completedAt: null, expiresAt: '2030-01-01T00:05:00.000Z',
          retryAfterMs: 0, httpStatus: null, resource: null, resultHref: null, problem: null,
        },
        headers: { 'X-Request-ID': `${signature}-status` },
      };
    });
    const runtime = new SessionRuntime(createAdapter({ request }), { now: () => now, recoveryWindowMs: 1 });
    await runtime.login({ email: 'sales@example.test', password: 'password' });
    await runtime.executeCommand({
      method: 'POST', href: '/api/v1/orders', operationId: 'createOrder', body: { order: 'draft' },
      idempotencyKey: signature, etag: '"v1"',
    });
    const commandId = runtime.pendingCommands.list()[0]?.id ?? '';
    const failure = await runtime.recoverPendingCommand(commandId).catch((error: unknown) => error);
    trace.push({ phase: 'settle', failure: i1Field(failure, failure !== undefined), pending: i1PendingSnapshot(runtime) });
    await i1EmitEvidence(signature, {
      nowBefore: 99, recoveryDeadline: 100, status: 'RECOVERY_REQUIRED', replayStatus: lateStatus,
      target: 'expiry', replayIntent: { method: 'POST', href: '/api/v1/orders', operationId: 'createOrder', body: { order: 'draft' }, etag: '"v1"' },
    }, trace, runtime);

    expect(failure).toMatchObject({ message: 'The pending command recovery window has expired.' });
    expect(request).toHaveBeenCalledTimes(3);
    expect(runtime.pendingCommands.get(commandId)).toMatchObject({
      idempotencyKey: signature, sessionEpoch: 1, operationId: 'createOrder',
      method: 'POST', href: '/api/v1/orders', canonicalBody: '{"order":"draft"}', etag: '"v1"',
      recoveryDeadline: 100, status: 'failed', state: 'failed-stable',
      problem: { status: 409, code: 'RECOVERY_WINDOW_EXPIRED' },
    });
    expect(i1CommandSnapshot(runtime.pendingCommands.get(commandId)).recoveryAttempts).toEqual({ presence: 'absent' });
    expect(trace.filter((entry) => entry.phase === 'dispatch').map((entry) => (entry.request as Record<string, unknown>).method)).toEqual(['POST', 'GET', 'POST']);
    expect((trace[2]?.request as Record<string, unknown>).canonicalBody).toBe('{"order":"draft"}');
    expect((trace[2]?.request as Record<string, unknown>).etag).toBe('"v1"');
  });
});
