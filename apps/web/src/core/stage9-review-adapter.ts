// @ts-expect-error The accepted emitted candidate client has no declaration file by design.
import { GeneratedV2Client } from '../../../../packages/contracts/openapi/v2/review/2.2.5-review/client.mjs';
// @ts-expect-error The accepted emitted candidate validator has no declaration file by design.
import { createV2RuntimeValidator } from '../../../../packages/contracts/openapi/v2/review/2.2.5-review/runtime-validator.mjs';
import signedRuntimeDocument from '../../../../packages/contracts/openapi/v2/review/2.2.5-review/runtime-document.json';

import { ApiProblemError } from './web-contract-runtime';
import {
  getStage9CommandStatusOperation,
  getStage9Operation,
  isStage9OperationId,
  STAGE9_MUTATION_IDS,
  type Stage9OperationId,
} from './stage9-contract';
import type { ApiRequest, HttpResponse, ProblemDetails } from './types';

const STAGE9_API_PREFIX = '/api/v2';
const signedValidator = createV2RuntimeValidator(signedRuntimeDocument as Record<string, unknown>);
type RuntimeValidator = ReturnType<typeof createV2RuntimeValidator>;

export interface Stage9ReviewAdapterOptions {
  readonly mode: 'api';
  readonly baseUrl?: string;
  readonly fetch?: typeof globalThis.fetch;
  readonly document?: Record<string, unknown>;
}

export interface Stage9ReviewAdapter {
  request(request: ApiRequest, signal?: AbortSignal): Promise<HttpResponse<unknown>>;
}

export function createStage9ReviewAdapter(options: Stage9ReviewAdapterOptions): Stage9ReviewAdapter {
  if (options.mode !== 'api') throw new Error('Stage 9 review adapter requires explicit api mode.');
  const fetchImpl = options.fetch ?? globalThis.fetch.bind(globalThis);
  const runtimeValidator = options.document === undefined
    ? signedValidator
    : createV2RuntimeValidator(options.document);
  return {
    request: (request, signal) => requestStage9(request, fetchImpl, signal, options.baseUrl, runtimeValidator),
  };
}

export async function requestStage9(
  request: ApiRequest,
  fetchImpl: typeof globalThis.fetch,
  signal?: AbortSignal,
  baseUrl?: string,
  runtimeValidator: RuntimeValidator = signedValidator,
): Promise<HttpResponse<unknown>> {
  const commandOperation = getHeader(request.headers, 'X-Command-Operation');
  const isCandidateCommandStatus = request.operationId === 'getCommandStatusV2'
    && commandOperation !== undefined
    && (STAGE9_MUTATION_IDS as readonly string[]).includes(commandOperation);
  if (!isStage9OperationId(request.operationId) && !isCandidateCommandStatus) {
    throw new Error(`Unknown Stage 9 candidate operationId: ${request.operationId ?? '(missing)'}`);
  }
  const operationId = request.operationId as Stage9OperationId;
  const operation = isCandidateCommandStatus ? getStage9CommandStatusOperation() : getStage9Operation(operationId);
  const origin = typeof location === 'undefined' ? 'http://localhost' : location.origin;
  const url = new URL(request.href, origin);
  if (url.origin !== origin || !url.pathname.startsWith(`${STAGE9_API_PREFIX}/`)) throw new Error(`Unsafe Stage 9 API href: ${request.href}`);
  const path = url.pathname.slice(STAGE9_API_PREFIX.length) || '/';
  const pathParams = matchPath(operation.path, path);
  if (pathParams === undefined || operation.method.toLowerCase() !== request.method.toLowerCase()) {
    throw new Error(`Stage 9 operationId ${operationId} does not match ${request.method} ${path}.`);
  }
  const query = collectQuery(url.searchParams, operation.parameters ?? []);
  const body = request.body === undefined ? undefined : typeof request.body === 'string' ? JSON.parse(request.body) as unknown : request.body;
  const headers = {
    ...(request.headers ?? {}),
    ...(request.idempotencyKey === undefined || hasHeader(request.headers, 'Idempotency-Key') ? {} : { 'Idempotency-Key': request.idempotencyKey }),
    ...(request.etag === undefined || hasHeader(request.headers, 'If-Match') ? {} : { 'If-Match': request.etag }),
  };
  const input = {
    ...(Object.keys(pathParams).length > 0 ? { pathParams } : {}),
    ...(Object.keys(query).length > 0 ? { query } : {}),
    headers,
    ...(body === undefined ? {} : { body }),
  };
  let commandStatusProblemResponse: Response | undefined;
  let createResourceResponse: Response | undefined;
  const clientOptions = {
    baseUrl: baseUrl === undefined ? STAGE9_API_PREFIX : baseUrl.replace(/\/api\/v1\/?$/, STAGE9_API_PREFIX),
    validator: runtimeValidator,
    fetch: async (inputUrl: RequestInfo | URL, init?: RequestInit) => {
      const requestInit: RequestInit = { ...init };
      if (signal !== undefined) requestInit.signal = signal;
      const response = await fetchImpl(inputUrl, requestInit);
      if (request.operationId === 'getCommandStatusV2' && response.status >= 400) {
        commandStatusProblemResponse = response.clone();
      }
      if (response.status === 201 && request.operationId !== undefined) {
        createResourceResponse = response.clone();
      }
      return response;
    },
  };
  const client = new GeneratedV2Client(clientOptions);
  try {
    return await client.call(operationId, input as never) as HttpResponse<unknown>;
  } catch (error) {
    const createdResource = await recoverKnownCreate201Location(error, createResourceResponse, operation, pathParams, runtimeValidator);
    if (createdResource !== undefined) return createdResource;
    const problemError = await recoverCommandStatusProblem(error, commandStatusProblemResponse, runtimeValidator);
    if (problemError !== undefined) throw problemError;
    throw error;
  }
}

async function recoverCommandStatusProblem(
  error: unknown,
  response: Response | undefined,
  runtimeValidator: RuntimeValidator,
): Promise<ApiProblemError | undefined> {
  if (!(error instanceof Error)
    || error.message !== 'API request failed.'
    || response === undefined
    || response.status < 400
    || response.headers.get('Content-Type')?.split(';', 1)[0]?.trim().toLowerCase() !== 'application/problem+json') {
    return undefined;
  }

  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    return undefined;
  }
  if (!isProblemDetailsRecord(payload)
    || payload.status !== response.status
    || !runtimeValidator.validate(`Problem${response.status}`, payload)) {
    return undefined;
  }

  const requestId = response.headers.get('X-Request-ID');
  if (requestId === null || payload.requestId !== requestId) return undefined;

  const responseHeaders: Record<string, string> = { 'X-Request-ID': requestId };
  for (const name of ['Cache-Control', 'Retry-After']) {
    const value = response.headers.get(name);
    if (value !== null) responseHeaders[name] = value;
  }
  return new ApiProblemError(response.status, payload, responseHeaders);
}

async function recoverKnownCreate201Location(
  error: unknown,
  response: Response | undefined,
  operation: ReturnType<typeof getStage9Operation>,
  pathParams: Readonly<Record<string, string>>,
  runtimeValidator: RuntimeValidator,
): Promise<HttpResponse<unknown> | undefined> {
  if (!(error instanceof Error)
    || error.message !== '201 Location must identify this operation collection and body id'
    || response?.status !== 201
    || !['createTaskCommentV2', 'createDocumentVersionV2'].includes(operation.operationId)) {
    return undefined;
  }

  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    return undefined;
  }
  if (!isProblemResourceRecord(payload) || typeof payload.id !== 'string') return undefined;
  const responseContract = operation.responses?.['201'];
  if (responseContract?.schema === undefined || !runtimeValidator.validate(responseContract.schema, payload)) return undefined;

  const collection = operation.path.replace(/\{([^}]+)\}/g, (_match, name: string) => {
    const value = pathParams[name];
    return value === undefined ? '' : encodeURIComponent(value);
  });
  const expectedLocation = `/api/v2${collection}/${encodeURIComponent(payload.id)}`;
  if (response.headers.get('Location') !== expectedLocation) return undefined;

  const headers: Record<string, string> = {};
  for (const name of ['X-Request-ID', 'ETag', 'Location', 'Cache-Control', 'Idempotent-Replay']) {
    const value = response.headers.get(name);
    if (value !== null) headers[name] = value;
  }
  return { status: 201, data: payload, headers };
}

function isProblemResourceRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isProblemDetailsRecord(value: unknown): value is ProblemDetails {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    && typeof (value as { status?: unknown }).status === 'number'
    && typeof (value as { title?: unknown }).title === 'string';
}

function collectQuery(
  searchParams: URLSearchParams,
  parameters: readonly { readonly name: string; readonly in: string; readonly schema?: Readonly<Record<string, unknown>> }[],
): Record<string, string | number | boolean | readonly (string | number | boolean)[]> {
  const allowed = new Map(parameters.filter((parameter) => parameter.in === 'query').map((parameter) => [parameter.name, parameter]));
  const raw = new Map<string, string[]>();
  for (const [name, value] of searchParams.entries()) {
    if (!allowed.has(name)) throw new Error(`Unknown Stage 9 query parameter: ${name}`);
    const values = raw.get(name) ?? [];
    values.push(value);
    raw.set(name, values);
  }
  const query: Record<string, string | number | boolean | readonly (string | number | boolean)[]> = {};
  for (const [name, values] of raw) {
    const parameter = allowed.get(name);
    if (parameter === undefined) throw new Error(`Unknown Stage 9 query parameter: ${name}`);
    const schema = parameter.schema ?? {};
    if (values.length > 1 && schema.type !== 'array') throw new Error(`Repeated scalar query parameter: ${name}`);
    if (schema.type === 'array') {
      if (new Set(values).size !== values.length) throw new Error(`Duplicate array query parameter: ${name}`);
      query[name] = values.map((value) => coerceQueryValue(value, schema.items as Readonly<Record<string, unknown>> | undefined, name));
    } else query[name] = coerceQueryValue(values[0] ?? '', schema, name);
  }
  return query;
}

function coerceQueryValue(value: string, schema: Readonly<Record<string, unknown>> | undefined, name: string): string | number | boolean {
  if (schema?.type === 'integer' || schema?.type === 'number') {
    const numeric = Number(value);
    if (!Number.isFinite(numeric) || !Number.isInteger(numeric)) throw new Error(`Invalid numeric query parameter: ${name}`);
    return numeric;
  }
  if (schema?.type === 'boolean') {
    if (value !== 'true' && value !== 'false') throw new Error(`Invalid boolean query parameter: ${name}`);
    return value === 'true';
  }
  return value;
}

function hasHeader(headers: Readonly<Record<string, string>> | undefined, name: string): boolean {
  return Object.keys(headers ?? {}).some((candidate) => candidate.toLowerCase() === name.toLowerCase());
}

function getHeader(headers: Readonly<Record<string, string>> | undefined, name: string): string | undefined {
  const key = Object.keys(headers ?? {}).find((candidate) => candidate.toLowerCase() === name.toLowerCase());
  return key === undefined ? undefined : headers?.[key];
}

function matchPath(template: string, path: string): Record<string, string> | undefined {
  const names: string[] = [];
  const pattern = template.split('/').map((segment) => {
    if (segment.startsWith('{') && segment.endsWith('}')) {
      names.push(segment.slice(1, -1));
      return '([^/]+)';
    }
    return segment.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }).join('/');
  const result = new RegExp(`^${pattern}$`).exec(path);
  return result === null ? undefined : Object.fromEntries(names.map((name, index) => [name, decodeURIComponent(result[index + 1] ?? '')]));
}
