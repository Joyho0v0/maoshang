import { WebGeneratedV2Client, operations as v2Operations, type V2OperationId } from './web-v2-client';
import { createV2RuntimeValidator } from './web-contract-runtime';
import v2Document from '../../../../packages/contracts/openapi/v2/document.json';
import type { ClientCallInput } from './web-v1-client';
import type { ApiRequest, HttpResponse } from './types';

const V2_API_PREFIX = '/api/v2';
const v2ContractValidator = createV2RuntimeValidator(v2Document as Record<string, unknown>);

export async function requestV2<T>(
  request: ApiRequest,
  fetchImpl: typeof globalThis.fetch,
  signal?: AbortSignal,
  baseUrl?: string,
): Promise<HttpResponse<T>> {
  const resolved = resolveV2Operation(request);
  const v2BaseUrl = baseUrl === undefined ? V2_API_PREFIX : baseUrl.replace(/\/api\/v1\/?$/, V2_API_PREFIX);
  const client = new WebGeneratedV2Client({
    baseUrl: v2BaseUrl,
    validator: v2ContractValidator,
    fetch: async (inputUrl, init) => {
      const requestInit: RequestInit = { ...init };
      if (signal !== undefined) requestInit.signal = signal;
      return fetchImpl(inputUrl, requestInit);
    },
  });
  return client.call<T>(resolved.operationId, resolved.input) as Promise<HttpResponse<T>>;
}

interface ResolvedV2Request {
  readonly operationId: V2OperationId;
  readonly input: ClientCallInput;
}

function resolveV2Operation(request: ApiRequest): ResolvedV2Request {
  if (request.operationId === undefined || !(request.operationId in v2Operations)) {
    throw new Error(`Unknown v2 generated operationId: ${request.operationId ?? '(missing)'}.`);
  }
  const operationId = request.operationId as V2OperationId;
  const origin = typeof location === 'undefined' ? 'http://localhost' : location.origin;
  const url = new URL(request.href, origin);
  if (url.origin !== origin || !url.pathname.startsWith(`${V2_API_PREFIX}/`)) throw new Error(`Unsafe v2 API href: ${request.href}`);
  const operation = v2Operations[operationId];
  if (operation === undefined) throw new Error(`Unknown v2 generated operationId: ${operationId}.`);
  const path = url.pathname.slice(V2_API_PREFIX.length) || '/';
  const pathParams = matchPath(operation.path, path);
  if (pathParams === undefined || operation.method.toLowerCase() !== request.method.toLowerCase()) {
    throw new Error(`operationId ${operationId} does not match ${request.method} ${path}.`);
  }
  const query = collectQuery(url.searchParams, operation.parameters ?? []);
  const body = request.body === undefined ? undefined : typeof request.body === 'string' ? JSON.parse(request.body) as unknown : request.body;
  return {
    operationId,
    input: {
      ...(Object.keys(pathParams).length > 0 ? { pathParams } : {}),
      ...(Object.keys(query).length > 0 ? { query } : {}),
      headers: request.headers ?? {},
      ...(body === undefined ? {} : { body }),
    },
  };
}

function collectQuery(searchParams: URLSearchParams, parameters: readonly { readonly name: string; readonly in: string; readonly schema?: Readonly<Record<string, unknown>> }[]): Record<string, string | number | boolean> {
  const allowed = new Map(parameters.filter((parameter) => parameter.in === 'query').map((parameter) => [parameter.name, parameter]));
  const query: Record<string, string | number | boolean> = {};
  for (const [name, value] of searchParams.entries()) {
    const parameter = allowed.get(name);
    if (parameter === undefined) throw new Error(`Unknown v2 query parameter: ${name}`);
    if (name in query) throw new Error(`Repeated v2 query parameter: ${name}`);
    const type = typeof parameter.schema?.type === 'string' ? parameter.schema.type : undefined;
    if (type === 'integer' || type === 'number') {
      const numeric = Number(value);
      if (!Number.isFinite(numeric) || !Number.isInteger(numeric)) throw new Error(`Invalid v2 numeric query parameter: ${name}`);
      query[name] = numeric;
    } else if (type === 'boolean') {
      if (value !== 'true' && value !== 'false') throw new Error(`Invalid v2 boolean query parameter: ${name}`);
      query[name] = value === 'true';
    } else query[name] = value;
  }
  return query;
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
