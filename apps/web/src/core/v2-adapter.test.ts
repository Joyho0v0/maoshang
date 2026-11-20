import { createGeneratedContractAdapter } from './contract-adapter';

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
});
