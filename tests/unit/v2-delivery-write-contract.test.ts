import type { FastifyRequest } from 'fastify';
import { describe, expect, it } from 'vitest';
import { v2OperationForRequest } from '../../apps/api/src/modules/v2/v2-contract.js';

describe('Delivery local write contract routing', () => {
  it('selects updateDeliveryV2 only for the local profile and its PATCH route', () => {
    const request = {
      method: 'PATCH',
      url: '/api/v2/deliveries/00000000-0000-4000-8000-000000001900',
      routeOptions: { url: '/api/v2/deliveries/:deliveryId' },
    } as unknown as FastifyRequest;

    const local = v2OperationForRequest(request, 'JOYHO40_LOCAL');

    expect(local).toEqual(expect.objectContaining({
      operationId: 'updateDeliveryV2',
      method: 'PATCH',
      path: '/deliveries/{deliveryId}',
    }));
    expect(v2OperationForRequest(request, 'FORMAL_V2')).toBeUndefined();
  });
});
