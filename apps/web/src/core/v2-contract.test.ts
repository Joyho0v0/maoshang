import { createV2Request, INVENTORY_RECEIVABLE_OPERATION_IDS } from './v2-contract';

describe('v2 request boundary', () => {
  it('keeps the approved Inventory / Receivables operation matrix explicit', () => {
    expect(INVENTORY_RECEIVABLE_OPERATION_IDS).toHaveLength(21);
    expect(INVENTORY_RECEIVABLE_OPERATION_IDS.every((operationId) => operationId.endsWith('V2'))).toBe(true);
  });

  it('builds a typed inventory list request with only frozen query parameters', () => {
    expect(createV2Request('listInventoryBalancesV2', {
      skuId: '00000000-0000-4000-8000-000000000001',
      locationId: '00000000-0000-4000-8000-000000000002',
      belowThreshold: true,
      sort: '-updatedAt,-id',
      cursor: 'opaque-cursor',
    })).toEqual({
      apiVersion: 'v2',
      method: 'GET',
      href: '/api/v2/inventory/balances?filter%5BskuId%5D=00000000-0000-4000-8000-000000000001&filter%5BlocationId%5D=00000000-0000-4000-8000-000000000002&filter%5BbelowThreshold%5D=true&sort=-updatedAt%2C-id&page%5Bafter%5D=opaque-cursor&page%5Bsize%5D=20',
      operationId: 'listInventoryBalancesV2',
      requiresCsrf: false,
    });
  });

  it('keeps payment creation on v2 and preserves canonical decimal strings', () => {
    expect(createV2Request('createPaymentV2', {
      orderId: '00000000-0000-4000-8000-000000000001',
      paymentType: 'DEPOSIT',
      amount: '12.3400',
      currency: 'CNY',
      method: 'BANK_TRANSFER',
    })).toEqual({
      apiVersion: 'v2',
      method: 'POST',
      href: '/api/v2/payments',
      operationId: 'createPaymentV2',
      requiresCsrf: true,
      body: {
        orderId: '00000000-0000-4000-8000-000000000001',
        paymentType: 'DEPOSIT',
        amount: '12.3400',
        currency: 'CNY',
        method: 'BANK_TRANSFER',
      },
    });
  });
});
