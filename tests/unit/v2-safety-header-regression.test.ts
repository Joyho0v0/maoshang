import { readFile } from 'node:fs/promises';
import { parse } from 'yaml';
import { createContractValidator } from '../../packages/contracts/openapi/runtime-validator.js';
import { createV2RuntimeValidator } from '../../packages/contracts/openapi/v2/runtime-validator.js';
import { createV2RuntimeValidator as createLocalV2RuntimeValidator } from '../../packages/contracts/openapi/v2/review/2.2.4-review/runtime-validator.js';
import { RequestSafetyGuard } from '../../apps/api/src/common/security/request-safety.guard.js';
import { ProblemExceptionFilter } from '../../apps/api/src/common/http/problem.filter.js';
import { CsrfService } from '../../apps/api/src/modules/auth/csrf/csrf.service.js';
import type { BusinessContractProfile } from '../../apps/api/src/modules/v2/local-business-contract.js';

const requestId = '00000000-0000-4000-8000-000000000001';
const organizationId = '00000000-0000-4000-8000-000000000002';
const actorId = '00000000-0000-4000-8000-000000000003';
const taskId = '00000000-0000-4000-8000-000000000004';

type TestRequest = {
  method: string;
  url: string;
  routeOptions: { url: string };
  params: Record<string, string>;
  query: Record<string, unknown>;
  headers: Record<string, string>;
  body: unknown;
  cookies: { session_id: string };
  user: unknown;
};

type FilterOutput = { statusCode: number; headers: Record<string, string>; body?: unknown; contentType?: string };

function testContext(request: TestRequest) {
  return { switchToHttp: () => ({ getRequest: () => request }) } as never;
}

function filterContext(request: TestRequest, output: FilterOutput) {
  const response = {
    header(name: string, value: string) { output.headers[name.toLowerCase()] = value; return response; },
    getHeader(name: string) { return output.headers[name.toLowerCase()]; },
    status(value: number) { output.statusCode = value; return response; },
    type(value: string) { output.contentType = value; return response; },
    send(value: unknown) { output.body = value; return response; },
  };
  return { switchToHttp: () => ({ getRequest: () => request, getResponse: () => response }) } as never;
}

async function setup(profile: BusinessContractProfile = 'FORMAL_V2') {
  const formalDocument = parse(await readFile(new URL('../../packages/contracts/openapi/v2/openapi.yaml', import.meta.url), 'utf8')) as Record<string, unknown>;
  const localDocument = parse(await readFile(new URL('../../packages/contracts/openapi/v2/review/2.2.4-review/openapi.yaml', import.meta.url), 'utf8')) as Record<string, unknown>;
  const baseDocument = parse(await readFile(new URL('../../packages/contracts/openapi/openapi.yaml', import.meta.url), 'utf8')) as Record<string, unknown>;
  const baseValidator = createContractValidator(baseDocument);
  const v2Validator = profile === 'JOYHO40_LOCAL' ? createLocalV2RuntimeValidator(localDocument) : createV2RuntimeValidator(formalDocument);
  const csrf = new CsrfService();
  const sessionId = `session-${profile}`;
  const csrfToken = csrf.bootstrap(`session:${sessionId}`).csrfToken;
  return {
    csrfToken,
    sessionId,
    guard: new RequestSafetyGuard(csrf, baseValidator, undefined, undefined, v2Validator, profile),
    filter: new ProblemExceptionFilter(baseValidator, v2Validator, profile),
  };
}

function request(input: {
  path: string;
  route: string;
  headers: Record<string, string>;
  body: unknown;
  params?: Record<string, string>;
}): TestRequest {
  return {
    method: 'POST',
    url: input.path,
    routeOptions: { url: input.route },
    params: input.params ?? {},
    query: {},
    headers: { 'x-request-id': requestId, ...input.headers },
    body: input.body,
    cookies: { session_id: input.headers.cookie?.replace(/^session_id=/u, '') ?? '' },
    user: { userId: actorId, organizationId },
  };
}

async function runThroughGuardAndFilter(
  requestValue: TestRequest,
  guard: RequestSafetyGuard,
  filter: ProblemExceptionFilter,
): Promise<FilterOutput> {
  let caught: unknown;
  try {
    await guard.canActivate(testContext(requestValue));
  } catch (error) {
    caught = error;
  }
  if (caught === undefined) throw new Error('Expected the request safety guard to reject the request.');
  const output: FilterOutput = { statusCode: 200, headers: {} };
  filter.catch(caught, filterContext(requestValue, output));
  return output;
}

describe('v2 safety-header regression boundary', () => {
  it.each([
    ['/api/v2/inventory/receipts', { action: 'RECEIPT', lines: [{ skuId: actorId, locationId: taskId, quantity: '1.000000' }] }],
    ['/api/v2/products', { productCode: 'R02-REGRESSION', name: 'Missing idempotency key', unit: 'PCS' }],
  ])('keeps missing formal idempotency headers at 400 for %s', async (path, body) => {
    const harness = await setup();
    const { csrfToken, sessionId } = harness;
    const requestValue = request({
      path,
      route: path,
      headers: { cookie: `session_id=${sessionId}`, 'x-csrf-token': csrfToken },
      body,
    });

    const output = await runThroughGuardAndFilter(requestValue, harness.guard, harness.filter);

    expect(output.statusCode).toBe(400);
    expect(output.body).toMatchObject({ status: 400, code: 'VALIDATION_FAILED' });
    expect(output.contentType).toBe('application/problem+json');
  });

  it('defers only local Tasks safety headers to the safety pipeline', async () => {
    const harness = await setup('JOYHO40_LOCAL');
    const baseHeaders = { cookie: `session_id=${harness.sessionId}` };
    const body = { assigneeUserId: actorId, reason: 'transfer task' };
    const base = { path: `/api/v2/tasks/${taskId}/reassign`, route: '/api/v2/tasks/:taskId/reassign', body, params: { taskId } };

    const missingCsrf = await runThroughGuardAndFilter(request({ ...base, headers: { ...baseHeaders, 'idempotency-key': 'task-local-csrf', 'if-match': '"v1"' } }), harness.guard, harness.filter);
    const missingIdempotency = await runThroughGuardAndFilter(request({ ...base, headers: { ...baseHeaders, 'x-csrf-token': harness.csrfToken, 'if-match': '"v1"' } }), harness.guard, harness.filter);
    const missingIfMatch = await runThroughGuardAndFilter(request({ ...base, headers: { ...baseHeaders, 'x-csrf-token': harness.csrfToken, 'idempotency-key': 'task-local-if-match' } }), harness.guard, harness.filter);

    expect(missingCsrf.statusCode).toBe(403);
    expect(missingCsrf.body).toMatchObject({ code: 'CSRF_FAILED', status: 403 });
    expect(missingIdempotency.statusCode).toBe(428);
    expect(missingIdempotency.body).toMatchObject({ code: 'PRECONDITION_REQUIRED', status: 428 });
    expect(missingIfMatch.statusCode).toBe(428);
    expect(missingIfMatch.body).toMatchObject({ code: 'PRECONDITION_REQUIRED', status: 428 });
  });
});
