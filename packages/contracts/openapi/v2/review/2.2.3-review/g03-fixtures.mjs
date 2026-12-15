// Deterministic source fixtures; diagnostics only, no server or production data.
const requestId = '11111111-1111-4111-8111-111111111111';
const taskId = '22222222-2222-4222-8222-222222222222';
const redacted = { visibility: 'REDACTED', id: null, label: null };
const task = {
  id: taskId, organizationId: '33333333-3333-4333-8333-333333333333', origin: 'MANUAL', taskType: 'FOLLOW_UP',
  source: null, title: 'G03 contract fixture', description: null, status: 'TODO', priority: 'MEDIUM', progress: 0,
  completionMode: 'MANUAL_ACTION', assignee: null, ownerGroup: redacted, dueAt: null, timeZone: 'Asia/Shanghai',
  dependencies: [], commentsCount: 0, capabilities: [], allowedTransitions: [], readonlyFields: [],
  audit: { createdBy: redacted, createdAt: '2026-11-23T02:00:00Z', updatedBy: redacted, updatedAt: '2026-11-23T02:00:00Z' }, version: 1,
};
export const g03Fixtures = {
  marker: 'FIXTURE_NO_SERVER_NO_DATABASE',
  operationId: 'createTaskV2',
  request: {
    headers: { 'X-CSRF-Token': 'g03-valid-csrf-token-0001', 'Idempotency-Key': 'g03-create-contract-fixture', 'X-Request-ID': requestId },
    body: { taskType: 'FOLLOW_UP', title: 'G03 contract fixture', priority: 'MEDIUM', ownerGroupId: '44444444-4444-4444-8444-444444444444', completionMode: 'MANUAL_ACTION' },
  },
  responses: {
    hidden404: {
      status: 404, headers: { 'X-Request-ID': requestId, 'Cache-Control': 'no-store' },
      body: { type: 'urn:autoflow:problem:resource-not-found', title: 'Resource not found', status: 404, code: 'RESOURCE_NOT_FOUND', requestId, retryable: false },
    },
    denied403: {
      status: 403, headers: { 'X-Request-ID': requestId, 'Cache-Control': 'no-store' },
      body: { type: 'urn:autoflow:problem:permission-denied', title: 'Permission denied', status: 403, code: 'PERMISSION_DENIED', requestId, retryable: false },
    },
    created201: { status: 201, headers: { 'X-Request-ID': requestId, 'Cache-Control': 'no-store', ETag: '"v1"', Location: `/api/v2/tasks/${taskId}` }, body: task },
    pending202: {
      status: 202, headers: { 'X-Request-ID': requestId, 'Cache-Control': 'no-store', 'Content-Location': '/api/v2/commands/status', 'Retry-After': '1' },
      body: { commandId: '55555555-5555-4555-8555-555555555555', operationId: 'createTaskV2', state: 'IN_PROGRESS', startedAt: '2026-11-23T02:00:00Z', expiresAt: '2026-11-24T02:00:00Z', retryAfterMs: 1000, completedAt: null, httpStatus: null, resource: null, resultHref: null, problem: null },
    },
  },
};
