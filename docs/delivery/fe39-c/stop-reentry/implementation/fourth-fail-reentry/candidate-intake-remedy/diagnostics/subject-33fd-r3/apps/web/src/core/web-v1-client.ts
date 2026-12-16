import { frozenOpenApiDocument } from './contract-document';
import { ApiProblemError, type ContractValidator } from './web-contract-runtime';

type Schema = Record<string, unknown>;

export type ContractSchema = string | Readonly<Record<string, unknown>>;

export interface OperationParameterContract {
  readonly required: boolean;
  readonly schema?: ContractSchema;
  readonly type?: string;
}

export interface GeneratedOperation {
  readonly method: string;
  readonly path: string;
  readonly pathParams: Readonly<Record<string, OperationParameterContract>>;
  readonly queryParams: Readonly<Record<string, OperationParameterContract>>;
  readonly headers: Readonly<Record<string, OperationParameterContract>>;
  readonly requestSchema?: string;
  readonly responses: Readonly<Record<string, OperationResponseContract>>;
}

export interface OperationResponseContract {
  readonly schema?: string;
  readonly contentType?: string;
  readonly headers: Readonly<Record<string, OperationHeaderContract>>;
  readonly requiredHeaders: readonly string[];
}

export interface OperationHeaderContract {
  readonly required: boolean;
  readonly schema?: ContractSchema;
}

export interface ClientCallInput {
  readonly pathParams?: Record<string, string>;
  readonly query?: Record<string, string | number | boolean | readonly (string | number | boolean)[] | undefined>;
  readonly headers?: Record<string, string>;
  readonly body?: unknown;
}

export interface ContractResponse<T> {
  readonly status: number;
  readonly data: T;
  readonly headers: Record<string, string>;
}

export const operations = createOperations(frozenOpenApiDocument);
export type OperationId = keyof typeof operations;

export interface WebContractApiClientOptions {
  readonly baseUrl?: string;
  readonly fetch?: typeof globalThis.fetch;
  readonly validator: ContractValidator;
}

export class WebGeneratedApiClient {
  private readonly baseUrl: string;
  private readonly fetchImpl: typeof globalThis.fetch;

  constructor(private readonly options: WebContractApiClientOptions) {
    this.baseUrl = (options.baseUrl ?? '/api/v1').replace(/\/$/, '');
    this.fetchImpl = options.fetch ?? globalThis.fetch.bind(globalThis);
  }

  async call<T>(operationId: OperationId, input: ClientCallInput = {}): Promise<ContractResponse<T>> {
    const operation = operations[operationId];
    if (operation === undefined) throw new Error(`Unknown generated operationId: ${String(operationId)}.`);
    validateOperationRequest(operation, input, this.options.validator);
    const path = expandPath(operation.path, input.pathParams);
    const absoluteBase = /^https?:\/\//i.test(this.baseUrl);
    const url = absoluteBase ? new URL(`${this.baseUrl}${path}`) : new URL(`${this.baseUrl}${path}`, 'http://contract-client.invalid');
    const query = { ...input.query } as Record<string, string | number | boolean | readonly (string | number | boolean)[] | undefined>;
    for (const [key, parameter] of Object.entries(operation.queryParams)) {
      if (query[key] === undefined && isRecord(parameter.schema) && parameter.schema.default !== undefined) query[key] = parameter.schema.default as string | number | boolean;
    }
    for (const [key, value] of Object.entries(query)) {
      if (value === undefined) continue;
      if (Array.isArray(value)) for (const item of value) url.searchParams.append(key, String(item));
      else url.searchParams.set(key, String(value));
    }
    const headers = new Headers({ Accept: 'application/json', ...input.headers });
    const hasBody = input.body !== undefined;
    if (hasBody && !headers.has('content-type')) headers.set('content-type', 'application/json');
    const response = await this.fetchImpl(absoluteBase ? url.toString() : `${url.pathname}${url.search}`, {
      method: operation.method.toUpperCase(),
      credentials: 'include',
      headers,
      ...(hasBody ? { body: JSON.stringify(input.body) } : {}),
    });
    const responseContract = operation.responses[String(response.status)];
    if (responseContract === undefined) throw new Error(`Unexpected HTTP ${response.status} response.`);
    const payload = await parseResponseBody(response);
    validateResponseMetadata(response, responseContract, this.options.validator);
    if (responseContract.schema === undefined && payload !== undefined) throw new Error(`Unexpected response body for HTTP ${response.status}.`);
    const responseHeaders = collectResponseHeaders(response, responseContract);
    if (!response.ok) {
      const schema = responseContract.schema;
      if (!isRecord(payload) || typeof payload.status !== 'number' || payload.status !== response.status) throw new Error(`Problem status does not match HTTP status ${response.status}.`);
      if (schema === undefined || !this.options.validator.validate(schema, payload)) throw new Error(`Invalid ${schema ?? 'error'} response.`);
      throw new ApiProblemError(response.status, payload as never, responseHeaders);
    }
    if (responseContract.schema !== undefined && !this.options.validator.validate(responseContract.schema, payload)) throw new Error(`Invalid ${responseContract.schema} response.`);
    if (operationId === 'createUploadIntent' && response.status === 201 && isRecord(payload)) {
      const href = payload.href;
      if (responseHeaders.Location !== href) throw new Error('Upload intent Location must equal body href.');
      if (responseHeaders['Content-Location'] !== undefined && responseHeaders['Content-Location'] !== href) throw new Error('Upload intent Content-Location must equal body href.');
    }
    return { status: response.status, data: payload as T, headers: responseHeaders };
  }
}

function validateOperationRequest(operation: GeneratedOperation, input: ClientCallInput, validator: ContractValidator): void {
  const pathParams = input.pathParams ?? {};
  for (const name of Object.keys(operation.pathParams)) {
    const value = pathParams[name];
    if (value === undefined) throw new Error(`Missing path parameter: ${name}`);
    const schema = operation.pathParams[name]?.schema;
    if (schema !== undefined && !validateSchema(schema, value, validator)) throw new Error(`Invalid path parameter: ${name}`);
  }
  for (const name of Object.keys(pathParams)) if (!(name in operation.pathParams)) throw new Error(`Unknown path parameter: ${name}`);
  const query = input.query ?? {};
  for (const name of Object.keys(operation.queryParams)) {
    const parameter = operation.queryParams[name];
    const value = query[name];
    if (parameter?.required && value === undefined) throw new Error(`Missing query parameter: ${name}`);
    if (value !== undefined && parameter?.schema !== undefined && !validateSchema(parameter.schema, value, validator)) throw new Error(`Invalid query parameter: ${name}`);
  }
  for (const name of Object.keys(query)) if (!(name in operation.queryParams)) throw new Error(`Unknown query parameter: ${name}`);
  const headers = input.headers ?? {};
  for (const [name, parameter] of Object.entries(operation.headers)) {
    const value = findHeader(headers, name);
    if (parameter.required && value === undefined) throw new Error(`Missing required header: ${name}`);
    if (value !== undefined && parameter.schema !== undefined && !validateSchema(parameter.schema, value, validator)) throw new Error(`Invalid header: ${name}`);
  }
  if (operation.requestSchema !== undefined) {
    if (input.body === undefined || !validator.validate(operation.requestSchema, input.body)) throw new Error(`Invalid ${operation.requestSchema} request body.`);
  } else if (input.body !== undefined) throw new Error(`Operation ${operation.path} does not accept a request body.`);
}

function validateSchema(schema: ContractSchema, value: unknown, validator: ContractValidator): boolean {
  return typeof schema === 'string' ? validator.validate(schema, value) : validator.validateSchema(schema, value);
}

async function parseResponseBody(response: Response): Promise<unknown> {
  const text = await response.text();
  if (text.length === 0) return undefined;
  try { return JSON.parse(text) as unknown; } catch { throw new Error('Response body is not valid JSON.'); }
}

function validateResponseMetadata(response: Response, contract: OperationResponseContract, validator: ContractValidator): void {
  if (contract.contentType !== undefined && response.headers.get('content-type')?.split(';', 1)[0]?.trim() !== contract.contentType) throw new Error(`Unexpected response content type: ${response.headers.get('content-type') ?? 'missing'}.`);
  if (contract.schema === undefined && response.headers.has('content-type')) throw new Error('Unexpected response content type for a bodyless response.');
  for (const [name, header] of Object.entries(contract.headers)) {
    const value = response.headers.get(name);
    if (value === null) { if (header.required) throw new Error(`Missing required response header: ${name}`); continue; }
    if (header.schema !== undefined && !validateSchema(header.schema, value, validator)) throw new Error(`Invalid response header ${name}.`);
  }
}

function collectResponseHeaders(response: Response, contract: OperationResponseContract): Record<string, string> {
  return Object.fromEntries(Object.keys(contract.headers).flatMap((name) => { const value = response.headers.get(name); return value === null ? [] : [[name, value]]; }));
}

function findHeader(headers: Record<string, string>, name: string): string | undefined {
  const expected = name.toLowerCase();
  return Object.entries(headers).find(([key]) => key.toLowerCase() === expected)?.[1];
}

function expandPath(path: string, values: Record<string, string> | undefined): string {
  return path.replace(/\{([^}]+)\}/g, (_match, name: string) => { const value = values?.[name]; if (value === undefined) throw new Error(`Missing path parameter: ${name}`); return encodeURIComponent(value); });
}

function createOperations(document: Record<string, unknown>): Record<string, GeneratedOperation> {
  const templates = isRecord(document['x-operationTemplates']) ? document['x-operationTemplates'] : {};
  const paths = isRecord(document.paths) ? document.paths : {};
  const result: Record<string, GeneratedOperation> = {};
  for (const [path, item] of Object.entries(paths)) {
    if (!isRecord(item) || item.$ref !== undefined) continue;
    for (const method of ['get', 'put', 'post', 'delete', 'patch', 'options', 'head', 'trace']) {
      const raw = item[method];
      if (!isRecord(raw)) continue;
      const operation = resolveOperation(raw, templates);
      if (typeof operation.operationId !== 'string') continue;
      result[operation.operationId] = operationContract(document, path, method.toUpperCase(), operation);
    }
  }
  return result;
}

function resolveOperation(operation: Schema, templates: Record<string, unknown>): Schema {
  if (typeof operation.$ref !== 'string') return operation;
  const template = templates[operation.$ref.slice('#/x-operationTemplates/'.length)];
  if (!isRecord(template)) throw new Error(`Unknown operation template ${operation.$ref}.`);
  const { $ref: _templateRef, ...templateOverrides } = template;
  void _templateRef;
  const base = typeof template.$ref === 'string' ? resolveOperation(template, templates) : template;
  const { $ref: _operationRef, ...overrides } = operation;
  void _operationRef;
  return { ...base, ...templateOverrides, ...overrides };
}

function operationContract(document: Record<string, unknown>, path: string, method: string, operation: Schema): GeneratedOperation {
  const parameters = Array.isArray(operation.parameters) ? operation.parameters.map((value) => resolveRef(document, value)).filter(isRecord) : [];
  const requestBody = operation.requestBody === undefined ? undefined : resolveRef(document, operation.requestBody);
  const responses = isRecord(operation.responses) ? Object.fromEntries(Object.entries(operation.responses).map(([status, value]) => {
    const resolved = resolveRef(document, value);
    const contentMap = isRecord(resolved.content) ? resolved.content : undefined;
    const mediaType = contentMap?.['application/json'] !== undefined ? 'application/json' : contentMap?.['application/problem+json'] !== undefined ? 'application/problem+json' : undefined;
    const content = mediaType === undefined || contentMap === undefined ? undefined : contentMap[mediaType];
    const schema = isRecord(content) && isRecord(content.schema) ? schemaName(content.schema) : undefined;
    const headers = isRecord(resolved.headers) ? Object.fromEntries(Object.entries(resolved.headers).map(([name, value]) => {
      const header = resolveRef(document, value);
      const headerSchema = isRecord(header.schema) ? header.schema : undefined;
      return [name, { required: header['x-required'] === true, ...(headerSchema === undefined ? {} : { schema: schemaName(headerSchema) ?? headerSchema }) }];
    })) : {};
    return [status, { ...(schema === undefined ? {} : { schema }), ...(mediaType === undefined ? {} : { contentType: mediaType }), headers, requiredHeaders: Object.entries(headers).filter(([, header]) => header.required).map(([name]) => name) }];
  })) : {};
  const bodyContent = isRecord(requestBody?.content) ? requestBody.content['application/json'] : undefined;
  const bodySchema = isRecord(bodyContent) && isRecord(bodyContent.schema) ? schemaName(bodyContent.schema) : undefined;
  return {
    method,
    path,
    pathParams: Object.fromEntries(parameters.filter((parameter) => parameter.in === 'path').map((parameter) => [String(parameter.name), parameterContract(parameter)])),
    queryParams: Object.fromEntries(parameters.filter((parameter) => parameter.in === 'query').map((parameter) => [String(parameter.name), parameterContract(parameter)])),
    headers: Object.fromEntries(parameters.filter((parameter) => parameter.in === 'header').map((parameter) => [String(parameter.name), parameterContract(parameter)])),
    ...(bodySchema === undefined ? {} : { requestSchema: bodySchema }),
    responses,
  };
}

function parameterContract(parameter: Schema): OperationParameterContract {
  const schema = isRecord(parameter.schema) ? parameter.schema : undefined;
  return { required: parameter.required === true, ...(schema === undefined ? {} : { schema: schemaName(schema) ?? schema }), ...(typeof schema?.type === 'string' ? { type: schema.type } : {}) };
}

function resolveRef(document: Record<string, unknown>, value: unknown): Schema {
  if (!isRecord(value) || typeof value.$ref !== 'string' || !value.$ref.startsWith('#/')) return isRecord(value) ? value : {};
  const resolved = value.$ref.slice(2).split('/').reduce<unknown>((current, part) => isRecord(current) ? current[part] : undefined, document);
  return isRecord(resolved) ? { ...resolved, ...value } : value;
}

function schemaName(value: Schema | undefined): string | undefined {
  const prefix = '#/components/schemas/';
  return typeof value?.$ref === 'string' && value.$ref.startsWith(prefix) ? value.$ref.slice(prefix.length) : undefined;
}

function isRecord(value: unknown): value is Schema {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
