import { createProductionInventoryApi } from './inventory-api';

const boundary = vi.hoisted(() => ({ loaded: false }));

vi.mock('./inventory-api-production', () => {
  boundary.loaded = true;
  return {
    createProductionInventoryApi: vi.fn(() => ({
      userId: undefined,
      capabilities: undefined,
      listBalances: async () => ({ data: [], page: { nextCursor: null, hasNext: false } }),
    })),
  };
});

describe('Inventory v2 production boundary', () => {
  it('does not load the v2 production operation table until the first v2 request', async () => {
    const runtime = { snapshot: { user: undefined, identity: undefined } };
    const api = createProductionInventoryApi(runtime as never);

    expect(boundary.loaded).toBe(false);
    await expect(api.listBalances()).resolves.toEqual({ data: [], page: { nextCursor: null, hasNext: false } });
    expect(boundary.loaded).toBe(true);
  });
});
