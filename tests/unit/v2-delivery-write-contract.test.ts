import type { FastifyRequest } from 'fastify';
import { describe, expect, it } from 'vitest';
import { operations } from '../../packages/contracts/openapi/v2/client.js';
import { operations as localOperations } from '../../packages/contracts/openapi/v2/review/2.2.5-review/client.js';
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

  it.each([
    ['reportDeliveryExceptionV2', '/api/v2/deliveries/:deliveryId/exceptions'],
    ['resolveDeliveryExceptionV2', '/api/v2/deliveries/:deliveryId/exceptions/:exceptionId/resolve'],
  ] as const)('selects %s only for the local profile', (operationId, route) => {
    const request = {
      method: 'POST',
      url: '/api/v2/deliveries/00000000-0000-4000-8000-000000001900/exceptions',
      routeOptions: { url: route },
    } as unknown as FastifyRequest;

    const local = v2OperationForRequest(request, 'JOYHO40_LOCAL');

    expect(local?.operationId).toBe(operationId);
    expect(v2OperationForRequest(request, 'FORMAL_V2')).toBeUndefined();
  });

  it('uses local command-status metadata only for a local Delivery command', () => {
    const request = (operationId: string) => ({
      method: 'GET',
      url: '/api/v2/commands/status',
      routeOptions: { url: '/api/v2/commands/status' },
      headers: { 'x-command-operation': operationId },
    } as unknown as FastifyRequest);

    expect(v2OperationForRequest(request('updateDeliveryV2'), 'JOYHO40_LOCAL')).toBe(localOperations.getCommandStatusV2);
    expect(v2OperationForRequest(request('reportDeliveryExceptionV2'), 'JOYHO40_LOCAL')).toBe(localOperations.getCommandStatusV2);
    expect(v2OperationForRequest(request('resolveDeliveryExceptionV2'), 'JOYHO40_LOCAL')).toBe(localOperations.getCommandStatusV2);
    expect(v2OperationForRequest(request('createOrderV2'), 'JOYHO40_LOCAL')).toBe(operations.getCommandStatusV2);
    expect(v2OperationForRequest(request('updateDeliveryV2'), 'FORMAL_V2')).toBe(operations.getCommandStatusV2);
  });
});
