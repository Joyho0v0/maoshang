import { readFile } from 'node:fs/promises';
import type { FastifyRequest } from 'fastify';
import { buildProblem, ProblemError } from '../../apps/api/src/common/http/problem.js';
import { validateV2Request, validateV2Response, v2OperationForRequest } from '../../apps/api/src/modules/v2/v2-contract.js';
import type { V2Operation } from '../../apps/api/src/modules/v2/v2-contract.js';
import { createV2RuntimeValidator } from '../../packages/contracts/openapi/v2/review/2.2.3-review/runtime-validator.js';
import { operations as localOperations } from '../../packages/contracts/openapi/v2/review/2.2.3-review/client.js';

const requestId = '00000000-0000-4000-8000-000000000001';
const resourceId = '00000000-0000-4000-8000-000000000002';
const requestCases = [
  { operationId: 'listDocumentsV2', method: 'GET', route: '/api/v2/documents', actual: '/api/v2/documents', params: {}, query: {} },
  { operationId: 'listOrderDocumentsV2', method: 'GET', route: '/api/v2/orders/:orderId/documents', actual: `/api/v2/orders/${resourceId}/documents`, params: { orderId: resourceId }, query: {} },
  { operationId: 'getDocumentV2', method: 'GET', route: '/api/v2/documents/:documentId', actual: `/api/v2/documents/${resourceId}`, params: { documentId: resourceId }, query: {} },
  { operationId: 'listDocumentVersionsV2', method: 'GET', route: '/api/v2/documents/:documentId/versions', actual: `/api/v2/documents/${resourceId}/versions`, params: { documentId: resourceId }, query: {} },
  { operationId: 'listDocumentActivityV2', method: 'GET', route: '/api/v2/documents/:documentId/activity', actual: `/api/v2/documents/${resourceId}/activity`, params: { documentId: resourceId }, query: {} },
  { operationId: 'listDeliveriesV2', method: 'GET', route: '/api/v2/deliveries', actual: '/api/v2/deliveries', params: {}, query: {} },
  { operationId: 'getDeliveryV2', method: 'GET', route: '/api/v2/deliveries/:deliveryId', actual: `/api/v2/deliveries/${resourceId}`, params: { deliveryId: resourceId }, query: {} },
  { operationId: 'getOrderDeliveryV2', method: 'GET', route: '/api/v2/orders/:orderId/delivery', actual: `/api/v2/orders/${resourceId}/delivery`, params: { orderId: resourceId }, query: {} },
  { operationId: 'listDeliveryActivityV2', method: 'GET', route: '/api/v2/deliveries/:deliveryId/activity', actual: `/api/v2/deliveries/${resourceId}/activity`, params: { deliveryId: resourceId }, query: {} },
  { operationId: 'getWorkbenchSummaryV2', method: 'GET', route: '/api/v2/workbench/summary', actual: '/api/v2/workbench/summary', params: {}, query: {} },
] as const;

describe('combined Documents and Delivery local host operations', () => {
  it('resolves signed Documents and Delivery routes while keeping local routes out of FORMAL_V2', () => {
    for (const routeCase of requestCases) {
      const request = requestFor(routeCase);
      expect(v2OperationForRequest(request, 'JOYHO40_LOCAL')?.operationId).toBe(routeCase.operationId);
      expect(v2OperationForRequest(request, 'FORMAL_V2')).toBeUndefined();
    }

    expect(localOperations.listOrderDocumentsV2.path).toBe('/orders/{orderId}/documents');
    expect(localOperations.getOrderDeliveryV2.path).toBe('/orders/{orderId}/delivery');
    expect(localOperations.listDeliveryActivityV2.path).toBe('/deliveries/{deliveryId}/activity');
  });

  it('uses the frozen 2.2.3 request and response schemas for every combined local GET', async () => {
    const document = JSON.parse(await readFile(new URL('../../packages/contracts/openapi/v2/review/2.2.3-review/document.json', import.meta.url), 'utf8')) as Record<string, unknown>;
    const validator = createV2RuntimeValidator(document);

    for (const routeCase of requestCases) {
      const request = requestFor(routeCase);
      const operation = v2OperationForRequest(request, 'JOYHO40_LOCAL');
      expect(operation?.operationId).toBe(routeCase.operationId);
      if (operation === undefined) throw new Error(`Missing local operation ${routeCase.operationId}`);

      expect(() => validateV2Request(request, operation, validator)).not.toThrow();
      expect(() => validateV2Request({ ...request, query: { unexpected: 'value' } } as FastifyRequest, operation, validator)).toThrow(ProblemError);

      const problem = buildProblem({ status: 403, code: 'PERMISSION_DENIED', title: 'Forbidden', requestId, retryable: false });
      const headers = responseHeaders(operation, routeCase.actual);
      expect(() => validateV2Response(operation, 403, problem, headers, validator)).not.toThrow();
      expect(() => validateV2Response(operation, 403, null, headers, validator)).toThrow();
    }
  });
});

function requestFor(routeCase: (typeof requestCases)[number]): FastifyRequest {
  return {
    method: routeCase.method,
    url: routeCase.actual,
    routeOptions: { url: routeCase.route },
    params: routeCase.params,
    query: routeCase.query,
    headers: { 'x-request-id': requestId },
  } as unknown as FastifyRequest;
}

function responseHeaders(operation: V2Operation, path: string): { get(name: string): string | null } {
  const values = new Map<string, string>();
  for (const [name, contract] of Object.entries(operation.responses['403']?.headers ?? {})) {
    if (!contract.required) continue;
    const normalized = name.toLowerCase();
    if (normalized === 'x-request-id') values.set(normalized, requestId);
    else if (normalized === 'cache-control') values.set(normalized, 'no-store');
    else if (normalized === 'content-location') values.set(normalized, path);
    else if (normalized === 'etag') values.set(normalized, '"v1"');
  }
  return { get: (name) => values.get(name.toLowerCase()) ?? null };
}
