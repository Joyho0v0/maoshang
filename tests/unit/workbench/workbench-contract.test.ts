import type { FastifyRequest } from 'fastify';
import { v2OperationForRequest } from '../../../apps/api/src/modules/v2/v2-contract.js';

function workbenchRequest(): FastifyRequest {
  return {
    method: 'GET',
    url: '/api/v2/workbench/summary?asOf=2026-12-13T12%3A00%3A00Z',
    routeOptions: { url: '/api/v2/workbench/summary' },
  } as unknown as FastifyRequest;
}

describe('Workbench local operation routing', () => {
  it('resolves the approved summary operation only in JOYHO40_LOCAL', () => {
    const request = workbenchRequest();

    expect(v2OperationForRequest(request)?.operationId).toBeUndefined();
    expect(v2OperationForRequest(request, 'JOYHO40_LOCAL')?.operationId).toBe('getWorkbenchSummaryV2');
  });
});
