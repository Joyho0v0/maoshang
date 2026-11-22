import { resolveV2AuthoritativeRequest, resolveV2AuthoritativeRequests } from './v2-authoritative-descriptors';

describe('versioned v2 authoritative href descriptors', () => {
  it.each([
    ['/api/v2/inventory/reservations/00000000-0000-4000-8000-000000000801', 'getInventoryReservationV2'],
    ['/api/v2/inventory/operations/00000000-0000-4000-8000-000000000901', 'getInventoryOperationV2'],
    ['/api/v2/inventory/observations/00000000-0000-4000-8000-000000001001', 'getSimpleInventoryObservationV2'],
    ['/api/v2/payments/00000000-0000-4000-8000-000000000701', 'getPaymentV2'],
  ] as const)('maps %s to a v2 read operation without CSRF', (href, operationId) => {
    expect(resolveV2AuthoritativeRequest(href)).toMatchObject({ apiVersion: 'v2', method: 'GET', href, operationId, requiresCsrf: false });
  });

  it('rejects v1 and non-resource hrefs instead of falling back', () => {
    expect(() => resolveV2AuthoritativeRequest('/api/v1/payments/00000000-0000-4000-8000-000000000701')).toThrow('Unsupported v2 authoritative href');
    expect(() => resolveV2AuthoritativeRequest('/api/v2/payments')).toThrow('Unsupported v2 authoritative href');
    expect(() => resolveV2AuthoritativeRequest('https://evil.example/api/v2/payments/00000000-0000-4000-8000-000000000701')).toThrow('Unsafe v2 authoritative href');
  });

  it.each(['issueInventoryReservationV2', 'releaseInventoryReservationV2'] as const)('maps %s to both authoritative v2 GETs', (operationId) => {
    const requests = resolveV2AuthoritativeRequests(operationId, {
      resourceHref: '/api/v2/inventory/reservations/00000000-0000-4000-8000-000000000801',
      resultHref: '/api/v2/inventory/operations/00000000-0000-4000-8000-000000000901',
    });
    expect(requests.map((request) => request.operationId)).toEqual(['getInventoryReservationV2', 'getInventoryOperationV2']);
    expect(requests.every((request) => request.apiVersion === 'v2' && request.requiresCsrf === false)).toBe(true);
  });
});
