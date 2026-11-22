import { createGeneratedContractAdapter } from './contract-adapter';
import { createV2Request } from './v2-contract';
import { SessionRuntime } from './session-runtime';

describe('generated v2 adapter', () => {
  it('dispatches v2 operation hrefs to the v2 generated client', async () => {
    const fetcher = vi.fn(async (url: RequestInfo | URL) => {
      expect(String(url)).toContain('/api/v2/inventory/balances');
      return new Response(JSON.stringify({ data: [], page: { nextCursor: null, hasNext: false } }), {
        status: 200,
        headers: {
          'X-Request-ID': '00000000-0000-4000-8000-000000000999',
          'Cache-Control': 'no-store',
        },
      });
    });
    const adapter = createGeneratedContractAdapter({ fetch: fetcher });

    await expect(adapter.request({
      apiVersion: 'v2', method: 'GET', href: '/api/v2/inventory/balances?page%5Bsize%5D=20', operationId: 'listInventoryBalancesV2',
    }, new AbortController().signal)).resolves.toMatchObject({ status: 200, data: { data: [] } });
    expect(fetcher).toHaveBeenCalledOnce();
  });

  it('runs the generated v2 mutation → list sequence with CSRF only on the declared mutation', async () => {
    const calls: Array<{ url: string; headers: Headers }> = [];
    const fetcher = vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
      const textUrl = String(url);
      calls.push({ url: textUrl, headers: new Headers(init?.headers) });
      if (textUrl.endsWith('/api/v2/auth/csrf')) {
        return new Response(JSON.stringify({ csrfToken: 'c'.repeat(32), expiresAt: '2030-01-01T00:05:00.000Z' }), { status: 200, headers: { 'X-Request-ID': '00000000-0000-4000-8000-000000000999', 'Cache-Control': 'no-store' } });
      }
      if (textUrl.endsWith('/api/v2/payments')) {
        return new Response(JSON.stringify({ commandId: '00000000-0000-4000-8000-000000000402', operationId: 'createPaymentV2', state: 'IN_PROGRESS', startedAt: '2030-01-01T00:00:00.000Z', completedAt: null, expiresAt: '2030-01-01T00:05:00.000Z', retryAfterMs: 1, httpStatus: null, resource: null, resultHref: null, problem: null }), { status: 202, headers: { 'X-Request-ID': '00000000-0000-4000-8000-000000000999', 'Cache-Control': 'no-store', 'Content-Location': '/api/v2/commands/status', 'Retry-After': '1' } });
      }
      return new Response(JSON.stringify({ data: [], page: { nextCursor: null, hasNext: false } }), { status: 200, headers: { 'X-Request-ID': '00000000-0000-4000-8000-000000000999', 'Cache-Control': 'no-store' } });
    });
    const runtime = new SessionRuntime(createGeneratedContractAdapter({ fetch: fetcher }), { sleep: async () => undefined });
    runtime.observeIdentity({ userId: '00000000-0000-4000-8000-000000000002', organizationId: '00000000-0000-4000-8000-000000000001', capabilities: ['payment.create', 'inventory.read'], scopeSummary: {}, authzVersion: 1, serverSessionEpoch: 1 });

    await runtime.executeCommand(createV2Request('createPaymentV2', { body: { orderId: '00000000-0000-4000-8000-000000000401', paymentType: 'DEPOSIT', amount: '1.0000', currency: 'CNY', method: 'BANK_TRANSFER' }, idempotencyKey: 'idem-generated-v2' }));
    await runtime.request(createV2Request('listInventoryBalancesV2'));

    const mutation = calls.find((call) => call.url.endsWith('/api/v2/payments'));
    const list = calls.find((call) => call.url.includes('/api/v2/inventory/balances'));
    expect(mutation?.headers.get('X-CSRF-Token')).toBe('c'.repeat(32));
    expect(mutation?.headers.get('Idempotency-Key')).toBe('idem-generated-v2');
    expect(list?.headers.has('X-CSRF-Token')).toBe(false);
  });
});
