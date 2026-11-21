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
});
