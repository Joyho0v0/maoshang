import {
  operations,
  WebGeneratedApiClient
} from "/src/core/web-v1-client.ts";
import { ApiProblemError, createContractValidator, createV2RuntimeValidator, TransferExecutor } from "/src/core/web-contract-runtime.ts";
import { WebGeneratedV2Client, operations as v2Operations } from "/src/core/web-v2-client.ts";
import v2Document from "/@fs/home/dongli911/multica_workspaces/joyho-1a39017bf06f/joyho-35-49bb8f21901b/worktree/packages/contracts/openapi/v2/document.json?import";
import { frozenOpenApiDocument } from "/src/core/contract-document.ts";
const contractValidator = createContractValidator(frozenOpenApiDocument);
const v2ContractValidator = createV2RuntimeValidator(v2Document);
const API_PREFIX = "/api/v1";
const V2_API_PREFIX = "/api/v2";
export function createGeneratedContractAdapter(options = {}) {
  const fetchImpl = options.fetch ?? globalThis.fetch.bind(globalThis);
  let csrfToken;
  async function call(operationId, input, signal) {
    const client = new WebGeneratedApiClient({
      baseUrl: options.baseUrl ?? API_PREFIX,
      validator: contractValidator,
      fetch: async (inputUrl, init) => {
        const requestInit = { ...init };
        if (signal !== void 0) requestInit.signal = signal;
        return fetchImpl(inputUrl, requestInit);
      }
    });
    return client.call(operationId, input);
  }
  async function callV2(operationId, input, signal) {
    const v2BaseUrl = options.baseUrl === void 0 ? V2_API_PREFIX : options.baseUrl.replace(/\/api\/v1\/?$/, V2_API_PREFIX);
    const client = new WebGeneratedV2Client({
      baseUrl: v2BaseUrl,
      validator: v2ContractValidator,
      fetch: async (inputUrl, init) => {
        const requestInit = { ...init };
        if (signal !== void 0) requestInit.signal = signal;
        return fetchImpl(inputUrl, requestInit);
      }
    });
    return client.call(operationId, input);
  }
  return {
    async bootstrap(signal) {
      const csrf = await call("getCsrfToken", {}, signal);
      csrfToken = csrf.data.csrfToken;
      try {
        const session = await call("getCurrentSession", {}, signal);
        csrfToken = session.data.csrfToken;
        return {
          authenticated: true,
          user: mapSessionUser(session.data),
          identity: mapSessionIdentity(session.data),
          csrfToken: session.data.csrfToken
        };
      } catch (error) {
        if (error instanceof ApiProblemError && error.status === 401) {
          return { authenticated: false, csrfToken: csrf.data.csrfToken };
        }
        throw error;
      }
    },
    async login(input, signal) {
      const csrf = await call("getCsrfToken", {}, signal);
      csrfToken = csrf.data.csrfToken;
      const session = await call("createSession", {
        headers: { "X-CSRF-Token": csrfToken },
        body: {
          provider: "LOCAL_PASSWORD",
          username: input.email,
          password: input.password
        }
      }, signal);
      csrfToken = session.data.csrfToken;
      return {
        user: mapSessionUser(session.data),
        identity: mapSessionIdentity(session.data),
        csrfToken: session.data.csrfToken
      };
    },
    async logout(signal, currentCsrfToken) {
      const token = currentCsrfToken ?? csrfToken;
      if (token === void 0) throw new Error("CSRF token is required before logout.");
      await call("deleteCurrentSession", {
        headers: { "X-CSRF-Token": token }
      }, signal);
      csrfToken = void 0;
    },
    async rotateCsrf(signal) {
      const response = await call("getCsrfToken", {}, signal);
      csrfToken = response.data.csrfToken;
      return { csrfToken: response.data.csrfToken };
    },
    async rotateCsrfV2(signal) {
      const response = await callV2("getCsrfTokenV2", {}, signal);
      return { csrfToken: response.data.csrfToken };
    },
    async request(request, signal) {
      if (request.apiVersion === "v2") {
        const resolved2 = resolveV2Operation(request);
        const response2 = await callV2(resolved2.operationId, resolved2.input, signal);
        return response2;
      }
      const resolved = resolveOperation(request);
      const response = await call(resolved.operationId, resolved.input, signal);
      return response;
    }
  };
}
export function createContractAdapter(implementation) {
  return implementation;
}
export function createTransferExecutor(options = {}) {
  return new TransferExecutor(options);
}
export function createMockContractAdapter() {
  return {
    bootstrap: async () => ({ authenticated: false }),
    login: async () => ({
      user: { id: "fixture-sales", organizationId: "fixture-org", displayName: "演示销售", role: "sales" },
      identity: {
        userId: "fixture-sales",
        organizationId: "fixture-org",
        capabilities: [],
        scopeSummary: {},
        authzVersion: 1,
        serverSessionEpoch: 1
      },
      csrfToken: "fixture-csrf"
    }),
    logout: async () => void 0,
    rotateCsrf: async () => ({ csrfToken: "fixture-csrf-rotated" }),
    request: async () => ({
      status: 200,
      data: { ok: true },
      headers: { "X-Request-Id": "fixture-request" }
    })
  };
}
function resolveOperation(request) {
  const origin = typeof location === "undefined" ? "http://localhost" : location.origin;
  const url = new URL(request.href, origin);
  if (url.origin !== origin || !url.pathname.startsWith(`${API_PREFIX}/`)) {
    throw new Error(`Unsafe API href: ${request.href}`);
  }
  const path = url.pathname.slice(API_PREFIX.length) || "/";
  const method = request.method.toLowerCase();
  const entries = Object.entries(operations);
  const requestedOperation = request.operationId === void 0 ? void 0 : entries.find(([operationId]) => operationId === request.operationId);
  if (request.operationId !== void 0 && requestedOperation === void 0) {
    throw new Error(`Unknown generated operationId: ${request.operationId}.`);
  }
  const candidates = requestedOperation === void 0 ? entries : [requestedOperation];
  const match = candidates.sort((left, right) => right[1].path.length - left[1].path.length).map(([operationId, operation]) => ({ operationId, operation, match: matchPath(operation.path, path) })).find((entry) => entry.operation.method.toLowerCase() === method && entry.match !== void 0);
  if (match === void 0 || match.match === void 0) {
    if (request.operationId !== void 0) {
      throw new Error(`operationId ${request.operationId} does not match ${request.method} ${path}.`);
    }
    throw new Error(`No generated operation matches ${request.method} ${path}.`);
  }
  const query = collectQuery(url.searchParams, match.operation.queryParams);
  const body = request.body === void 0 ? void 0 : typeof request.body === "string" ? parseCanonicalBody(request.body) : request.body;
  const input = {
    pathParams: match.match,
    ...Object.keys(query).length > 0 ? { query } : {},
    ...request.headers !== void 0 ? { headers: request.headers } : {},
    ...body !== void 0 ? { body } : {}
  };
  return { operationId: match.operationId, input };
}
function resolveV2Operation(request) {
  if (request.operationId === void 0 || !(request.operationId in v2Operations)) {
    throw new Error(`Unknown v2 generated operationId: ${request.operationId ?? "(missing)"}.`);
  }
  const operationId = request.operationId;
  const origin = typeof location === "undefined" ? "http://localhost" : location.origin;
  const url = new URL(request.href, origin);
  if (url.origin !== origin || !url.pathname.startsWith(`${V2_API_PREFIX}/`)) {
    throw new Error(`Unsafe v2 API href: ${request.href}`);
  }
  const operation = v2Operations[operationId];
  if (operation === void 0) throw new Error(`Unknown v2 generated operationId: ${operationId}.`);
  const path = url.pathname.slice(V2_API_PREFIX.length) || "/";
  const pathParams = matchPath(operation.path, path);
  if (pathParams === void 0 || operation.method.toLowerCase() !== request.method.toLowerCase()) {
    throw new Error(`operationId ${operationId} does not match ${request.method} ${path}.`);
  }
  const query = collectV2Query(url.searchParams, operation.parameters ?? []);
  const body = request.body === void 0 ? void 0 : typeof request.body === "string" ? parseCanonicalBody(request.body) : request.body;
  const input = {
    ...Object.keys(pathParams).length > 0 ? { pathParams } : {},
    ...Object.keys(query).length > 0 ? { query } : {},
    headers: request.headers ?? {},
    ...body === void 0 ? {} : { body }
  };
  return { operationId, input };
}
function collectV2Query(searchParams, parameters) {
  const allowed = new Map(parameters.filter((parameter) => parameter.in === "query").map((parameter) => [parameter.name, parameter]));
  const query = {};
  for (const [name, value] of searchParams.entries()) {
    const parameter = allowed.get(name);
    if (parameter === void 0) throw new Error(`Unknown v2 query parameter: ${name}`);
    if (name in query) throw new Error(`Repeated v2 query parameter: ${name}`);
    const type = typeof parameter.schema?.type === "string" ? parameter.schema.type : void 0;
    if (type === "integer" || type === "number") {
      const numeric = Number(value);
      if (!Number.isFinite(numeric) || !Number.isInteger(numeric)) throw new Error(`Invalid v2 numeric query parameter: ${name}`);
      query[name] = numeric;
    } else if (type === "boolean") {
      if (value !== "true" && value !== "false") throw new Error(`Invalid v2 boolean query parameter: ${name}`);
      query[name] = value === "true";
    } else {
      query[name] = value;
    }
  }
  return query;
}
function matchPath(template, path) {
  const names = [];
  const pattern = template.split("/").map((segment) => {
    if (segment.startsWith("{") && segment.endsWith("}")) {
      names.push(segment.slice(1, -1));
      return "([^/]+)";
    }
    return escapeRegExp(segment);
  }).join("/");
  const result = new RegExp(`^${pattern}$`).exec(path);
  if (result === null) return void 0;
  return Object.fromEntries(names.map((name, index) => [name, decodeURIComponent(result[index + 1] ?? "")]));
}
function collectQuery(searchParams, parameters) {
  const raw = {};
  for (const [name, value] of searchParams.entries()) {
    if (!(name in parameters)) throw new Error(`Unknown query parameter: ${name}`);
    const current = raw[name];
    if (current === void 0) raw[name] = value;
    else if (Array.isArray(current)) current.push(value);
    else raw[name] = [current, value];
  }
  return Object.fromEntries(Object.entries(raw).map(([name, value]) => [
    name,
    coerceQueryValue(value, parameters[name], name)
  ]));
}
function coerceQueryValue(value, parameter, parameterName) {
  if (parameter === void 0) throw new Error("Unknown query parameter.");
  const schema = parameter.schema;
  const schemaRecord = isRecord(schema) ? schema : void 0;
  const type = parameter.type ?? (typeof schemaRecord?.type === "string" ? schemaRecord.type : void 0);
  if (type === "array") {
    const values = Array.isArray(value) ? value : [value];
    const itemSchema = isRecord(schemaRecord?.items) ? schemaRecord.items : void 0;
    const itemType = typeof itemSchema?.type === "string" ? itemSchema.type : "string";
    return values.map((item) => coerceScalar(item, itemType, parameterName));
  }
  if (Array.isArray(value)) throw new Error(`Repeated scalar query parameter: ${parameterName}`);
  return coerceScalar(Array.isArray(value) ? value[0] ?? "" : value, type ?? "string", parameterName);
}
function coerceScalar(value, type, parameterName) {
  if (type === "integer") {
    const parsed = Number(value);
    if (!Number.isInteger(parsed)) throw new Error(`Invalid integer query parameter: ${parameterName}`);
    return parsed;
  }
  if (type === "number") {
    const parsed = Number(value);
    if (!Number.isFinite(parsed)) throw new Error(`Invalid number query parameter: ${parameterName}`);
    return parsed;
  }
  if (type === "boolean") {
    if (value === "true") return true;
    if (value === "false") return false;
    throw new Error(`Invalid boolean query parameter: ${parameterName}`);
  }
  return value;
}
function parseCanonicalBody(body) {
  try {
    return JSON.parse(body);
  } catch {
    throw new Error("Canonical request body is not valid JSON.");
  }
}
function mapSessionUser(session) {
  const data = session.user.data;
  const role = normalizeRole(data.role);
  const displayName = firstString(data.displayName, data.name, data.username);
  if (displayName === void 0) throw new Error("Session user is missing a display name.");
  return {
    id: session.user.id,
    organizationId: session.organizationId,
    displayName,
    ...role === void 0 ? {} : { role }
  };
}
function mapSessionIdentity(session) {
  return {
    userId: session.user.id,
    organizationId: session.organizationId,
    capabilities: [...session.capabilities],
    scopeSummary: { ...session.scopeSummary },
    authzVersion: session.authzVersion,
    serverSessionEpoch: session.sessionEpoch
  };
}
function normalizeRole(value) {
  if (value === "super-admin" || value === "team-admin" || value === "sales" || value === "customer") return value;
  if (value === "SUPER_ADMIN") return "super-admin";
  if (value === "GROUP_LEADER" || value === "TEAM_ADMIN") return "team-admin";
  return void 0;
}
function firstString(...values) {
  return values.find((value) => typeof value === "string" && value.length > 0);
}
function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
function isRecord(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJzb3VyY2VzIjpbImNvbnRyYWN0LWFkYXB0ZXIudHMiXSwic291cmNlc0NvbnRlbnQiOlsiaW1wb3J0IHtcbiAgb3BlcmF0aW9ucyxcbiAgV2ViR2VuZXJhdGVkQXBpQ2xpZW50LFxuICB0eXBlIENsaWVudENhbGxJbnB1dCxcbiAgdHlwZSBPcGVyYXRpb25JZCxcbiAgdHlwZSBPcGVyYXRpb25QYXJhbWV0ZXJDb250cmFjdCxcbn0gZnJvbSAnLi93ZWItdjEtY2xpZW50JztcbmltcG9ydCB7IEFwaVByb2JsZW1FcnJvciwgY3JlYXRlQ29udHJhY3RWYWxpZGF0b3IsIGNyZWF0ZVYyUnVudGltZVZhbGlkYXRvciwgVHJhbnNmZXJFeGVjdXRvciwgdHlwZSBUcmFuc2ZlckV4ZWN1dG9yT3B0aW9ucyB9IGZyb20gJy4vd2ViLWNvbnRyYWN0LXJ1bnRpbWUnO1xuaW1wb3J0IHsgV2ViR2VuZXJhdGVkVjJDbGllbnQsIG9wZXJhdGlvbnMgYXMgdjJPcGVyYXRpb25zLCB0eXBlIFYyT3BlcmF0aW9uSWQgfSBmcm9tICcuL3dlYi12Mi1jbGllbnQnO1xuaW1wb3J0IHR5cGUgeyBjb21wb25lbnRzIH0gZnJvbSAnLi4vLi4vLi4vLi4vcGFja2FnZXMvY29udHJhY3RzL29wZW5hcGkvZ2VuZXJhdGVkLmpzJztcbmltcG9ydCB2MkRvY3VtZW50IGZyb20gJy4uLy4uLy4uLy4uL3BhY2thZ2VzL2NvbnRyYWN0cy9vcGVuYXBpL3YyL2RvY3VtZW50Lmpzb24nO1xuaW1wb3J0IHsgZnJvemVuT3BlbkFwaURvY3VtZW50IH0gZnJvbSAnLi9jb250cmFjdC1kb2N1bWVudCc7XG5pbXBvcnQgdHlwZSB7XG4gIEFwaVJlcXVlc3QsXG4gIENvbnRyYWN0QWRhcHRlcixcbiAgSHR0cFJlc3BvbnNlLFxuICBMb2dpbklucHV0LFxuICBTZXNzaW9uQm9vdHN0cmFwUmVzcG9uc2UsXG4gIFNlc3Npb25DcmVkZW50aWFscyxcbiAgU2Vzc2lvbklkZW50aXR5LFxuICBTZXNzaW9uVXNlcixcbn0gZnJvbSAnLi90eXBlcyc7XG5cbmNvbnN0IGNvbnRyYWN0VmFsaWRhdG9yID0gY3JlYXRlQ29udHJhY3RWYWxpZGF0b3IoZnJvemVuT3BlbkFwaURvY3VtZW50KTtcbmNvbnN0IHYyQ29udHJhY3RWYWxpZGF0b3IgPSBjcmVhdGVWMlJ1bnRpbWVWYWxpZGF0b3IodjJEb2N1bWVudCBhcyBSZWNvcmQ8c3RyaW5nLCB1bmtub3duPik7XG5jb25zdCBBUElfUFJFRklYID0gJy9hcGkvdjEnO1xuY29uc3QgVjJfQVBJX1BSRUZJWCA9ICcvYXBpL3YyJztcblxuZXhwb3J0IGludGVyZmFjZSBHZW5lcmF0ZWRDb250cmFjdEFkYXB0ZXJPcHRpb25zIHtcbiAgcmVhZG9ubHkgYmFzZVVybD86IHN0cmluZztcbiAgcmVhZG9ubHkgZmV0Y2g/OiB0eXBlb2YgZ2xvYmFsVGhpcy5mZXRjaDtcbn1cblxuLyoqXG4gKiBQcm9kdWN0aW9uIEFQSSBib3VuZGFyeS4gRXZlcnkgYXBwbGljYXRpb24gcmVxdWVzdCBpcyBkaXNwYXRjaGVkIHRocm91Z2hcbiAqIHRoZSBmcm96ZW4gZ2VuZXJhdGVkIG9wZXJhdGlvbiB0YWJsZSBhbmQgaXRzIHJ1bnRpbWUgdmFsaWRhdG9yLlxuICovXG5leHBvcnQgZnVuY3Rpb24gY3JlYXRlR2VuZXJhdGVkQ29udHJhY3RBZGFwdGVyKFxuICBvcHRpb25zOiBHZW5lcmF0ZWRDb250cmFjdEFkYXB0ZXJPcHRpb25zID0ge30sXG4pOiBDb250cmFjdEFkYXB0ZXIge1xuICBjb25zdCBmZXRjaEltcGwgPSBvcHRpb25zLmZldGNoID8/IGdsb2JhbFRoaXMuZmV0Y2guYmluZChnbG9iYWxUaGlzKTtcbiAgbGV0IGNzcmZUb2tlbjogc3RyaW5nIHwgdW5kZWZpbmVkO1xuXG4gIGFzeW5jIGZ1bmN0aW9uIGNhbGw8VD4oXG4gICAgb3BlcmF0aW9uSWQ6IE9wZXJhdGlvbklkLFxuICAgIGlucHV0OiBDbGllbnRDYWxsSW5wdXQsXG4gICAgc2lnbmFsPzogQWJvcnRTaWduYWwsXG4gICk6IFByb21pc2U8SHR0cFJlc3BvbnNlPFQ+PiB7XG4gICAgY29uc3QgY2xpZW50ID0gbmV3IFdlYkdlbmVyYXRlZEFwaUNsaWVudCh7XG4gICAgICBiYXNlVXJsOiBvcHRpb25zLmJhc2VVcmwgPz8gQVBJX1BSRUZJWCxcbiAgICAgIHZhbGlkYXRvcjogY29udHJhY3RWYWxpZGF0b3IsXG4gICAgICBmZXRjaDogYXN5bmMgKGlucHV0VXJsLCBpbml0KSA9PiB7XG4gICAgICAgIGNvbnN0IHJlcXVlc3RJbml0OiBSZXF1ZXN0SW5pdCA9IHsgLi4uaW5pdCB9O1xuICAgICAgICBpZiAoc2lnbmFsICE9PSB1bmRlZmluZWQpIHJlcXVlc3RJbml0LnNpZ25hbCA9IHNpZ25hbDtcbiAgICAgICAgcmV0dXJuIGZldGNoSW1wbChpbnB1dFVybCwgcmVxdWVzdEluaXQpO1xuICAgICAgfSxcbiAgICB9KTtcbiAgICByZXR1cm4gY2xpZW50LmNhbGw8VD4ob3BlcmF0aW9uSWQsIGlucHV0KTtcbiAgfVxuXG4gIGFzeW5jIGZ1bmN0aW9uIGNhbGxWMjxUPihcbiAgICBvcGVyYXRpb25JZDogVjJPcGVyYXRpb25JZCxcbiAgICBpbnB1dDogQ2xpZW50Q2FsbElucHV0LFxuICAgIHNpZ25hbD86IEFib3J0U2lnbmFsLFxuICApOiBQcm9taXNlPEh0dHBSZXNwb25zZTxUPj4ge1xuICAgIGNvbnN0IHYyQmFzZVVybCA9IG9wdGlvbnMuYmFzZVVybCA9PT0gdW5kZWZpbmVkXG4gICAgICA/IFYyX0FQSV9QUkVGSVhcbiAgICAgIDogb3B0aW9ucy5iYXNlVXJsLnJlcGxhY2UoL1xcL2FwaVxcL3YxXFwvPyQvLCBWMl9BUElfUFJFRklYKTtcbiAgICBjb25zdCBjbGllbnQgPSBuZXcgV2ViR2VuZXJhdGVkVjJDbGllbnQoe1xuICAgICAgYmFzZVVybDogdjJCYXNlVXJsLFxuICAgICAgdmFsaWRhdG9yOiB2MkNvbnRyYWN0VmFsaWRhdG9yLFxuICAgICAgZmV0Y2g6IGFzeW5jIChpbnB1dFVybCwgaW5pdCkgPT4ge1xuICAgICAgICBjb25zdCByZXF1ZXN0SW5pdDogUmVxdWVzdEluaXQgPSB7IC4uLmluaXQgfTtcbiAgICAgICAgaWYgKHNpZ25hbCAhPT0gdW5kZWZpbmVkKSByZXF1ZXN0SW5pdC5zaWduYWwgPSBzaWduYWw7XG4gICAgICAgIHJldHVybiBmZXRjaEltcGwoaW5wdXRVcmwsIHJlcXVlc3RJbml0KTtcbiAgICAgIH0sXG4gICAgfSk7XG4gICAgcmV0dXJuIGNsaWVudC5jYWxsPFQ+KG9wZXJhdGlvbklkLCBpbnB1dCk7XG4gIH1cblxuICByZXR1cm4ge1xuICAgIGFzeW5jIGJvb3RzdHJhcChzaWduYWwpOiBQcm9taXNlPFNlc3Npb25Cb290c3RyYXBSZXNwb25zZT4ge1xuICAgICAgY29uc3QgY3NyZiA9IGF3YWl0IGNhbGw8Y29tcG9uZW50c1snc2NoZW1hcyddWydDc3JmVG9rZW4nXT4oJ2dldENzcmZUb2tlbicsIHt9LCBzaWduYWwpO1xuICAgICAgY3NyZlRva2VuID0gY3NyZi5kYXRhLmNzcmZUb2tlbjtcbiAgICAgIHRyeSB7XG4gICAgICAgIGNvbnN0IHNlc3Npb24gPSBhd2FpdCBjYWxsPGNvbXBvbmVudHNbJ3NjaGVtYXMnXVsnU2Vzc2lvbiddPignZ2V0Q3VycmVudFNlc3Npb24nLCB7fSwgc2lnbmFsKTtcbiAgICAgICAgY3NyZlRva2VuID0gc2Vzc2lvbi5kYXRhLmNzcmZUb2tlbjtcbiAgICAgICAgcmV0dXJuIHtcbiAgICAgICAgICBhdXRoZW50aWNhdGVkOiB0cnVlLFxuICAgICAgICAgIHVzZXI6IG1hcFNlc3Npb25Vc2VyKHNlc3Npb24uZGF0YSksXG4gICAgICAgICAgaWRlbnRpdHk6IG1hcFNlc3Npb25JZGVudGl0eShzZXNzaW9uLmRhdGEpLFxuICAgICAgICAgIGNzcmZUb2tlbjogc2Vzc2lvbi5kYXRhLmNzcmZUb2tlbixcbiAgICAgICAgfTtcbiAgICAgIH0gY2F0Y2ggKGVycm9yKSB7XG4gICAgICAgIGlmIChlcnJvciBpbnN0YW5jZW9mIEFwaVByb2JsZW1FcnJvciAmJiBlcnJvci5zdGF0dXMgPT09IDQwMSkge1xuICAgICAgICAgIHJldHVybiB7IGF1dGhlbnRpY2F0ZWQ6IGZhbHNlLCBjc3JmVG9rZW46IGNzcmYuZGF0YS5jc3JmVG9rZW4gfTtcbiAgICAgICAgfVxuICAgICAgICB0aHJvdyBlcnJvcjtcbiAgICAgIH1cbiAgICB9LFxuXG4gICAgYXN5bmMgbG9naW4oaW5wdXQ6IExvZ2luSW5wdXQsIHNpZ25hbCk6IFByb21pc2U8U2Vzc2lvbkNyZWRlbnRpYWxzPiB7XG4gICAgICBjb25zdCBjc3JmID0gYXdhaXQgY2FsbDxjb21wb25lbnRzWydzY2hlbWFzJ11bJ0NzcmZUb2tlbiddPignZ2V0Q3NyZlRva2VuJywge30sIHNpZ25hbCk7XG4gICAgICBjc3JmVG9rZW4gPSBjc3JmLmRhdGEuY3NyZlRva2VuO1xuICAgICAgY29uc3Qgc2Vzc2lvbiA9IGF3YWl0IGNhbGw8Y29tcG9uZW50c1snc2NoZW1hcyddWydTZXNzaW9uJ10+KCdjcmVhdGVTZXNzaW9uJywge1xuICAgICAgICBoZWFkZXJzOiB7ICdYLUNTUkYtVG9rZW4nOiBjc3JmVG9rZW4gfSxcbiAgICAgICAgYm9keToge1xuICAgICAgICAgIHByb3ZpZGVyOiAnTE9DQUxfUEFTU1dPUkQnLFxuICAgICAgICAgIHVzZXJuYW1lOiBpbnB1dC5lbWFpbCxcbiAgICAgICAgICBwYXNzd29yZDogaW5wdXQucGFzc3dvcmQsXG4gICAgICAgIH0sXG4gICAgICB9LCBzaWduYWwpO1xuICAgICAgY3NyZlRva2VuID0gc2Vzc2lvbi5kYXRhLmNzcmZUb2tlbjtcbiAgICAgIHJldHVybiB7XG4gICAgICAgIHVzZXI6IG1hcFNlc3Npb25Vc2VyKHNlc3Npb24uZGF0YSksXG4gICAgICAgIGlkZW50aXR5OiBtYXBTZXNzaW9uSWRlbnRpdHkoc2Vzc2lvbi5kYXRhKSxcbiAgICAgICAgY3NyZlRva2VuOiBzZXNzaW9uLmRhdGEuY3NyZlRva2VuLFxuICAgICAgfTtcbiAgICB9LFxuXG4gICAgYXN5bmMgbG9nb3V0KHNpZ25hbCwgY3VycmVudENzcmZUb2tlbik6IFByb21pc2U8dm9pZD4ge1xuICAgICAgY29uc3QgdG9rZW4gPSBjdXJyZW50Q3NyZlRva2VuID8/IGNzcmZUb2tlbjtcbiAgICAgIGlmICh0b2tlbiA9PT0gdW5kZWZpbmVkKSB0aHJvdyBuZXcgRXJyb3IoJ0NTUkYgdG9rZW4gaXMgcmVxdWlyZWQgYmVmb3JlIGxvZ291dC4nKTtcbiAgICAgIGF3YWl0IGNhbGwoJ2RlbGV0ZUN1cnJlbnRTZXNzaW9uJywge1xuICAgICAgICBoZWFkZXJzOiB7ICdYLUNTUkYtVG9rZW4nOiB0b2tlbiB9LFxuICAgICAgfSwgc2lnbmFsKTtcbiAgICAgIGNzcmZUb2tlbiA9IHVuZGVmaW5lZDtcbiAgICB9LFxuXG4gICAgYXN5bmMgcm90YXRlQ3NyZihzaWduYWwpOiBQcm9taXNlPHsgY3NyZlRva2VuOiBzdHJpbmcgfT4ge1xuICAgICAgY29uc3QgcmVzcG9uc2UgPSBhd2FpdCBjYWxsPGNvbXBvbmVudHNbJ3NjaGVtYXMnXVsnQ3NyZlRva2VuJ10+KCdnZXRDc3JmVG9rZW4nLCB7fSwgc2lnbmFsKTtcbiAgICAgIGNzcmZUb2tlbiA9IHJlc3BvbnNlLmRhdGEuY3NyZlRva2VuO1xuICAgICAgcmV0dXJuIHsgY3NyZlRva2VuOiByZXNwb25zZS5kYXRhLmNzcmZUb2tlbiB9O1xuICAgIH0sXG5cbiAgICBhc3luYyByb3RhdGVDc3JmVjIoc2lnbmFsKTogUHJvbWlzZTx7IGNzcmZUb2tlbjogc3RyaW5nIH0+IHtcbiAgICAgIGNvbnN0IHJlc3BvbnNlID0gYXdhaXQgY2FsbFYyPHsgY3NyZlRva2VuOiBzdHJpbmcgfT4oJ2dldENzcmZUb2tlblYyJywge30sIHNpZ25hbCk7XG4gICAgICByZXR1cm4geyBjc3JmVG9rZW46IHJlc3BvbnNlLmRhdGEuY3NyZlRva2VuIH07XG4gICAgfSxcblxuICAgIGFzeW5jIHJlcXVlc3QocmVxdWVzdDogQXBpUmVxdWVzdCwgc2lnbmFsOiBBYm9ydFNpZ25hbCk6IFByb21pc2U8SHR0cFJlc3BvbnNlPHVua25vd24+PiB7XG4gICAgICBpZiAocmVxdWVzdC5hcGlWZXJzaW9uID09PSAndjInKSB7XG4gICAgICAgIGNvbnN0IHJlc29sdmVkID0gcmVzb2x2ZVYyT3BlcmF0aW9uKHJlcXVlc3QpO1xuICAgICAgICBjb25zdCByZXNwb25zZSA9IGF3YWl0IGNhbGxWMihyZXNvbHZlZC5vcGVyYXRpb25JZCwgcmVzb2x2ZWQuaW5wdXQsIHNpZ25hbCk7XG4gICAgICAgIHJldHVybiByZXNwb25zZSBhcyBIdHRwUmVzcG9uc2U8dW5rbm93bj47XG4gICAgICB9XG4gICAgICBjb25zdCByZXNvbHZlZCA9IHJlc29sdmVPcGVyYXRpb24ocmVxdWVzdCk7XG4gICAgICBjb25zdCByZXNwb25zZSA9IGF3YWl0IGNhbGwocmVzb2x2ZWQub3BlcmF0aW9uSWQsIHJlc29sdmVkLmlucHV0LCBzaWduYWwpO1xuICAgICAgcmV0dXJuIHJlc3BvbnNlIGFzIEh0dHBSZXNwb25zZTx1bmtub3duPjtcbiAgICB9LFxuICB9O1xufVxuXG4vKiogVGVzdC1vbmx5IHNlYW0gZm9yIGZvY3VzZWQgcnVudGltZSB0ZXN0cy4gKi9cbmV4cG9ydCBmdW5jdGlvbiBjcmVhdGVDb250cmFjdEFkYXB0ZXIoaW1wbGVtZW50YXRpb246IENvbnRyYWN0QWRhcHRlcik6IENvbnRyYWN0QWRhcHRlciB7XG4gIHJldHVybiBpbXBsZW1lbnRhdGlvbjtcbn1cblxuLyoqXG4gKiBUaGUgb25seSBwcm9kdWN0aW9uIHRyYW5zZmVyIHNlYW0uIEdlbmVyYXRlZCBpbnRlbnQgdmFsaWRhdGlvbiBvd25zIHRoZVxuICogcHJvdmlkZXIgaGVhZGVyIGFsbG93bGlzdCwgbG9jYXRvciwgZXhwaXJ5LCBjcmVkZW50aWFscyBhbmQgcmVmZXJyZXIgcnVsZXMuXG4gKi9cbmV4cG9ydCBmdW5jdGlvbiBjcmVhdGVUcmFuc2ZlckV4ZWN1dG9yKG9wdGlvbnM6IFRyYW5zZmVyRXhlY3V0b3JPcHRpb25zID0ge30pOiBUcmFuc2ZlckV4ZWN1dG9yIHtcbiAgcmV0dXJuIG5ldyBUcmFuc2ZlckV4ZWN1dG9yKG9wdGlvbnMpO1xufVxuXG4vKiogVGVtcG9yYXJ5IGluLW1lbW9yeSBmaXh0dXJlIGZvciBhZGFwdGVyIGFuZCBzaGVsbCB0ZXN0cyBvbmx5LiAqL1xuZXhwb3J0IGZ1bmN0aW9uIGNyZWF0ZU1vY2tDb250cmFjdEFkYXB0ZXIoKTogQ29udHJhY3RBZGFwdGVyIHtcbiAgcmV0dXJuIHtcbiAgICBib290c3RyYXA6IGFzeW5jICgpID0+ICh7IGF1dGhlbnRpY2F0ZWQ6IGZhbHNlIH0pLFxuICAgIGxvZ2luOiBhc3luYyAoKSA9PiAoe1xuICAgICAgdXNlcjogeyBpZDogJ2ZpeHR1cmUtc2FsZXMnLCBvcmdhbml6YXRpb25JZDogJ2ZpeHR1cmUtb3JnJywgZGlzcGxheU5hbWU6ICfmvJTnpLrplIDllK4nLCByb2xlOiAnc2FsZXMnIH0sXG4gICAgICBpZGVudGl0eToge1xuICAgICAgICB1c2VySWQ6ICdmaXh0dXJlLXNhbGVzJyxcbiAgICAgICAgb3JnYW5pemF0aW9uSWQ6ICdmaXh0dXJlLW9yZycsXG4gICAgICAgIGNhcGFiaWxpdGllczogW10sXG4gICAgICAgIHNjb3BlU3VtbWFyeToge30sXG4gICAgICAgIGF1dGh6VmVyc2lvbjogMSxcbiAgICAgICAgc2VydmVyU2Vzc2lvbkVwb2NoOiAxLFxuICAgICAgfSxcbiAgICAgIGNzcmZUb2tlbjogJ2ZpeHR1cmUtY3NyZicsXG4gICAgfSksXG4gICAgbG9nb3V0OiBhc3luYyAoKSA9PiB1bmRlZmluZWQsXG4gICAgcm90YXRlQ3NyZjogYXN5bmMgKCkgPT4gKHsgY3NyZlRva2VuOiAnZml4dHVyZS1jc3JmLXJvdGF0ZWQnIH0pLFxuICAgIHJlcXVlc3Q6IGFzeW5jICgpOiBQcm9taXNlPEh0dHBSZXNwb25zZTx1bmtub3duPj4gPT4gKHtcbiAgICAgIHN0YXR1czogMjAwLFxuICAgICAgZGF0YTogeyBvazogdHJ1ZSB9LFxuICAgICAgaGVhZGVyczogeyAnWC1SZXF1ZXN0LUlkJzogJ2ZpeHR1cmUtcmVxdWVzdCcgfSxcbiAgICB9KSxcbiAgfTtcbn1cblxuaW50ZXJmYWNlIFJlc29sdmVkUmVxdWVzdCB7XG4gIHJlYWRvbmx5IG9wZXJhdGlvbklkOiBPcGVyYXRpb25JZDtcbiAgcmVhZG9ubHkgaW5wdXQ6IENsaWVudENhbGxJbnB1dDtcbn1cblxuZnVuY3Rpb24gcmVzb2x2ZU9wZXJhdGlvbihyZXF1ZXN0OiBBcGlSZXF1ZXN0KTogUmVzb2x2ZWRSZXF1ZXN0IHtcbiAgY29uc3Qgb3JpZ2luID0gdHlwZW9mIGxvY2F0aW9uID09PSAndW5kZWZpbmVkJyA/ICdodHRwOi8vbG9jYWxob3N0JyA6IGxvY2F0aW9uLm9yaWdpbjtcbiAgY29uc3QgdXJsID0gbmV3IFVSTChyZXF1ZXN0LmhyZWYsIG9yaWdpbik7XG4gIGlmICh1cmwub3JpZ2luICE9PSBvcmlnaW4gfHwgIXVybC5wYXRobmFtZS5zdGFydHNXaXRoKGAke0FQSV9QUkVGSVh9L2ApKSB7XG4gICAgdGhyb3cgbmV3IEVycm9yKGBVbnNhZmUgQVBJIGhyZWY6ICR7cmVxdWVzdC5ocmVmfWApO1xuICB9XG4gIGNvbnN0IHBhdGggPSB1cmwucGF0aG5hbWUuc2xpY2UoQVBJX1BSRUZJWC5sZW5ndGgpIHx8ICcvJztcbiAgY29uc3QgbWV0aG9kID0gcmVxdWVzdC5tZXRob2QudG9Mb3dlckNhc2UoKTtcbiAgY29uc3QgZW50cmllcyA9IE9iamVjdC5lbnRyaWVzKG9wZXJhdGlvbnMpIGFzIFtPcGVyYXRpb25JZCwgKHR5cGVvZiBvcGVyYXRpb25zKVtPcGVyYXRpb25JZF1dW107XG4gIGNvbnN0IHJlcXVlc3RlZE9wZXJhdGlvbiA9IHJlcXVlc3Qub3BlcmF0aW9uSWQgPT09IHVuZGVmaW5lZFxuICAgID8gdW5kZWZpbmVkXG4gICAgOiBlbnRyaWVzLmZpbmQoKFtvcGVyYXRpb25JZF0pID0+IG9wZXJhdGlvbklkID09PSByZXF1ZXN0Lm9wZXJhdGlvbklkKTtcbiAgaWYgKHJlcXVlc3Qub3BlcmF0aW9uSWQgIT09IHVuZGVmaW5lZCAmJiByZXF1ZXN0ZWRPcGVyYXRpb24gPT09IHVuZGVmaW5lZCkge1xuICAgIHRocm93IG5ldyBFcnJvcihgVW5rbm93biBnZW5lcmF0ZWQgb3BlcmF0aW9uSWQ6ICR7cmVxdWVzdC5vcGVyYXRpb25JZH0uYCk7XG4gIH1cbiAgY29uc3QgY2FuZGlkYXRlcyA9IHJlcXVlc3RlZE9wZXJhdGlvbiA9PT0gdW5kZWZpbmVkID8gZW50cmllcyA6IFtyZXF1ZXN0ZWRPcGVyYXRpb25dO1xuICBjb25zdCBtYXRjaCA9IGNhbmRpZGF0ZXNcbiAgICAuc29ydCgobGVmdCwgcmlnaHQpID0+IHJpZ2h0WzFdLnBhdGgubGVuZ3RoIC0gbGVmdFsxXS5wYXRoLmxlbmd0aClcbiAgICAubWFwKChbb3BlcmF0aW9uSWQsIG9wZXJhdGlvbl0pID0+ICh7IG9wZXJhdGlvbklkLCBvcGVyYXRpb24sIG1hdGNoOiBtYXRjaFBhdGgob3BlcmF0aW9uLnBhdGgsIHBhdGgpIH0pKVxuICAgIC5maW5kKChlbnRyeSkgPT4gZW50cnkub3BlcmF0aW9uLm1ldGhvZC50b0xvd2VyQ2FzZSgpID09PSBtZXRob2QgJiYgZW50cnkubWF0Y2ggIT09IHVuZGVmaW5lZCk7XG4gIGlmIChtYXRjaCA9PT0gdW5kZWZpbmVkIHx8IG1hdGNoLm1hdGNoID09PSB1bmRlZmluZWQpIHtcbiAgICBpZiAocmVxdWVzdC5vcGVyYXRpb25JZCAhPT0gdW5kZWZpbmVkKSB7XG4gICAgICB0aHJvdyBuZXcgRXJyb3IoYG9wZXJhdGlvbklkICR7cmVxdWVzdC5vcGVyYXRpb25JZH0gZG9lcyBub3QgbWF0Y2ggJHtyZXF1ZXN0Lm1ldGhvZH0gJHtwYXRofS5gKTtcbiAgICB9XG4gICAgdGhyb3cgbmV3IEVycm9yKGBObyBnZW5lcmF0ZWQgb3BlcmF0aW9uIG1hdGNoZXMgJHtyZXF1ZXN0Lm1ldGhvZH0gJHtwYXRofS5gKTtcbiAgfVxuXG4gIGNvbnN0IHF1ZXJ5ID0gY29sbGVjdFF1ZXJ5KHVybC5zZWFyY2hQYXJhbXMsIG1hdGNoLm9wZXJhdGlvbi5xdWVyeVBhcmFtcyk7XG4gIGNvbnN0IGJvZHkgPSByZXF1ZXN0LmJvZHkgPT09IHVuZGVmaW5lZFxuICAgID8gdW5kZWZpbmVkXG4gICAgOiB0eXBlb2YgcmVxdWVzdC5ib2R5ID09PSAnc3RyaW5nJ1xuICAgICAgPyBwYXJzZUNhbm9uaWNhbEJvZHkocmVxdWVzdC5ib2R5KVxuICAgICAgOiByZXF1ZXN0LmJvZHk7XG4gIGNvbnN0IGlucHV0OiBDbGllbnRDYWxsSW5wdXQgPSB7XG4gICAgcGF0aFBhcmFtczogbWF0Y2gubWF0Y2gsXG4gICAgLi4uKE9iamVjdC5rZXlzKHF1ZXJ5KS5sZW5ndGggPiAwID8geyBxdWVyeSB9IDoge30pLFxuICAgIC4uLihyZXF1ZXN0LmhlYWRlcnMgIT09IHVuZGVmaW5lZCA/IHsgaGVhZGVyczogcmVxdWVzdC5oZWFkZXJzIH0gOiB7fSksXG4gICAgLi4uKGJvZHkgIT09IHVuZGVmaW5lZCA/IHsgYm9keSB9IDoge30pLFxuICB9O1xuICByZXR1cm4geyBvcGVyYXRpb25JZDogbWF0Y2gub3BlcmF0aW9uSWQsIGlucHV0IH07XG59XG5cbmludGVyZmFjZSBSZXNvbHZlZFYyUmVxdWVzdCB7XG4gIHJlYWRvbmx5IG9wZXJhdGlvbklkOiBWMk9wZXJhdGlvbklkO1xuICByZWFkb25seSBpbnB1dDogQ2xpZW50Q2FsbElucHV0O1xufVxuXG5mdW5jdGlvbiByZXNvbHZlVjJPcGVyYXRpb24ocmVxdWVzdDogQXBpUmVxdWVzdCk6IFJlc29sdmVkVjJSZXF1ZXN0IHtcbiAgaWYgKHJlcXVlc3Qub3BlcmF0aW9uSWQgPT09IHVuZGVmaW5lZCB8fCAhKHJlcXVlc3Qub3BlcmF0aW9uSWQgaW4gdjJPcGVyYXRpb25zKSkge1xuICAgIHRocm93IG5ldyBFcnJvcihgVW5rbm93biB2MiBnZW5lcmF0ZWQgb3BlcmF0aW9uSWQ6ICR7cmVxdWVzdC5vcGVyYXRpb25JZCA/PyAnKG1pc3NpbmcpJ30uYCk7XG4gIH1cbiAgY29uc3Qgb3BlcmF0aW9uSWQgPSByZXF1ZXN0Lm9wZXJhdGlvbklkIGFzIFYyT3BlcmF0aW9uSWQ7XG4gIGNvbnN0IG9yaWdpbiA9IHR5cGVvZiBsb2NhdGlvbiA9PT0gJ3VuZGVmaW5lZCcgPyAnaHR0cDovL2xvY2FsaG9zdCcgOiBsb2NhdGlvbi5vcmlnaW47XG4gIGNvbnN0IHVybCA9IG5ldyBVUkwocmVxdWVzdC5ocmVmLCBvcmlnaW4pO1xuICBpZiAodXJsLm9yaWdpbiAhPT0gb3JpZ2luIHx8ICF1cmwucGF0aG5hbWUuc3RhcnRzV2l0aChgJHtWMl9BUElfUFJFRklYfS9gKSkge1xuICAgIHRocm93IG5ldyBFcnJvcihgVW5zYWZlIHYyIEFQSSBocmVmOiAke3JlcXVlc3QuaHJlZn1gKTtcbiAgfVxuICBjb25zdCBvcGVyYXRpb24gPSB2Mk9wZXJhdGlvbnNbb3BlcmF0aW9uSWRdO1xuICBpZiAob3BlcmF0aW9uID09PSB1bmRlZmluZWQpIHRocm93IG5ldyBFcnJvcihgVW5rbm93biB2MiBnZW5lcmF0ZWQgb3BlcmF0aW9uSWQ6ICR7b3BlcmF0aW9uSWR9LmApO1xuICBjb25zdCBwYXRoID0gdXJsLnBhdGhuYW1lLnNsaWNlKFYyX0FQSV9QUkVGSVgubGVuZ3RoKSB8fCAnLyc7XG4gIGNvbnN0IHBhdGhQYXJhbXMgPSBtYXRjaFBhdGgob3BlcmF0aW9uLnBhdGgsIHBhdGgpO1xuICBpZiAocGF0aFBhcmFtcyA9PT0gdW5kZWZpbmVkIHx8IG9wZXJhdGlvbi5tZXRob2QudG9Mb3dlckNhc2UoKSAhPT0gcmVxdWVzdC5tZXRob2QudG9Mb3dlckNhc2UoKSkge1xuICAgIHRocm93IG5ldyBFcnJvcihgb3BlcmF0aW9uSWQgJHtvcGVyYXRpb25JZH0gZG9lcyBub3QgbWF0Y2ggJHtyZXF1ZXN0Lm1ldGhvZH0gJHtwYXRofS5gKTtcbiAgfVxuICBjb25zdCBxdWVyeSA9IGNvbGxlY3RWMlF1ZXJ5KHVybC5zZWFyY2hQYXJhbXMsIG9wZXJhdGlvbi5wYXJhbWV0ZXJzID8/IFtdKTtcbiAgY29uc3QgYm9keSA9IHJlcXVlc3QuYm9keSA9PT0gdW5kZWZpbmVkXG4gICAgPyB1bmRlZmluZWRcbiAgICA6IHR5cGVvZiByZXF1ZXN0LmJvZHkgPT09ICdzdHJpbmcnXG4gICAgICA/IHBhcnNlQ2Fub25pY2FsQm9keShyZXF1ZXN0LmJvZHkpXG4gICAgICA6IHJlcXVlc3QuYm9keTtcbiAgY29uc3QgaW5wdXQgPSB7XG4gICAgLi4uKE9iamVjdC5rZXlzKHBhdGhQYXJhbXMpLmxlbmd0aCA+IDAgPyB7IHBhdGhQYXJhbXMgfSA6IHt9KSxcbiAgICAuLi4oT2JqZWN0LmtleXMocXVlcnkpLmxlbmd0aCA+IDAgPyB7IHF1ZXJ5IH0gOiB7fSksXG4gICAgaGVhZGVyczogcmVxdWVzdC5oZWFkZXJzID8/IHt9LFxuICAgIC4uLihib2R5ID09PSB1bmRlZmluZWQgPyB7fSA6IHsgYm9keSB9KSxcbiAgfSBhcyBDbGllbnRDYWxsSW5wdXQ7XG4gIHJldHVybiB7IG9wZXJhdGlvbklkLCBpbnB1dCB9O1xufVxuXG5mdW5jdGlvbiBjb2xsZWN0VjJRdWVyeShcbiAgc2VhcmNoUGFyYW1zOiBVUkxTZWFyY2hQYXJhbXMsXG4gIHBhcmFtZXRlcnM6IHJlYWRvbmx5IHsgcmVhZG9ubHkgbmFtZTogc3RyaW5nOyByZWFkb25seSBpbjogc3RyaW5nOyByZWFkb25seSBzY2hlbWE/OiBSZWFkb25seTxSZWNvcmQ8c3RyaW5nLCB1bmtub3duPj4gfVtdLFxuKTogUmVjb3JkPHN0cmluZywgc3RyaW5nIHwgbnVtYmVyIHwgYm9vbGVhbj4ge1xuICBjb25zdCBhbGxvd2VkID0gbmV3IE1hcChwYXJhbWV0ZXJzLmZpbHRlcigocGFyYW1ldGVyKSA9PiBwYXJhbWV0ZXIuaW4gPT09ICdxdWVyeScpLm1hcCgocGFyYW1ldGVyKSA9PiBbcGFyYW1ldGVyLm5hbWUsIHBhcmFtZXRlcl0pKTtcbiAgY29uc3QgcXVlcnk6IFJlY29yZDxzdHJpbmcsIHN0cmluZyB8IG51bWJlciB8IGJvb2xlYW4+ID0ge307XG4gIGZvciAoY29uc3QgW25hbWUsIHZhbHVlXSBvZiBzZWFyY2hQYXJhbXMuZW50cmllcygpKSB7XG4gICAgY29uc3QgcGFyYW1ldGVyID0gYWxsb3dlZC5nZXQobmFtZSk7XG4gICAgaWYgKHBhcmFtZXRlciA9PT0gdW5kZWZpbmVkKSB0aHJvdyBuZXcgRXJyb3IoYFVua25vd24gdjIgcXVlcnkgcGFyYW1ldGVyOiAke25hbWV9YCk7XG4gICAgaWYgKG5hbWUgaW4gcXVlcnkpIHRocm93IG5ldyBFcnJvcihgUmVwZWF0ZWQgdjIgcXVlcnkgcGFyYW1ldGVyOiAke25hbWV9YCk7XG4gICAgY29uc3QgdHlwZSA9IHR5cGVvZiBwYXJhbWV0ZXIuc2NoZW1hPy50eXBlID09PSAnc3RyaW5nJyA/IHBhcmFtZXRlci5zY2hlbWEudHlwZSA6IHVuZGVmaW5lZDtcbiAgICBpZiAodHlwZSA9PT0gJ2ludGVnZXInIHx8IHR5cGUgPT09ICdudW1iZXInKSB7XG4gICAgICBjb25zdCBudW1lcmljID0gTnVtYmVyKHZhbHVlKTtcbiAgICAgIGlmICghTnVtYmVyLmlzRmluaXRlKG51bWVyaWMpIHx8ICFOdW1iZXIuaXNJbnRlZ2VyKG51bWVyaWMpKSB0aHJvdyBuZXcgRXJyb3IoYEludmFsaWQgdjIgbnVtZXJpYyBxdWVyeSBwYXJhbWV0ZXI6ICR7bmFtZX1gKTtcbiAgICAgIHF1ZXJ5W25hbWVdID0gbnVtZXJpYztcbiAgICB9IGVsc2UgaWYgKHR5cGUgPT09ICdib29sZWFuJykge1xuICAgICAgaWYgKHZhbHVlICE9PSAndHJ1ZScgJiYgdmFsdWUgIT09ICdmYWxzZScpIHRocm93IG5ldyBFcnJvcihgSW52YWxpZCB2MiBib29sZWFuIHF1ZXJ5IHBhcmFtZXRlcjogJHtuYW1lfWApO1xuICAgICAgcXVlcnlbbmFtZV0gPSB2YWx1ZSA9PT0gJ3RydWUnO1xuICAgIH0gZWxzZSB7XG4gICAgICBxdWVyeVtuYW1lXSA9IHZhbHVlO1xuICAgIH1cbiAgfVxuICByZXR1cm4gcXVlcnk7XG59XG5cbmZ1bmN0aW9uIG1hdGNoUGF0aCh0ZW1wbGF0ZTogc3RyaW5nLCBwYXRoOiBzdHJpbmcpOiBSZWNvcmQ8c3RyaW5nLCBzdHJpbmc+IHwgdW5kZWZpbmVkIHtcbiAgY29uc3QgbmFtZXM6IHN0cmluZ1tdID0gW107XG4gIGNvbnN0IHBhdHRlcm4gPSB0ZW1wbGF0ZS5zcGxpdCgnLycpLm1hcCgoc2VnbWVudCkgPT4ge1xuICAgIGlmIChzZWdtZW50LnN0YXJ0c1dpdGgoJ3snKSAmJiBzZWdtZW50LmVuZHNXaXRoKCd9JykpIHtcbiAgICAgIG5hbWVzLnB1c2goc2VnbWVudC5zbGljZSgxLCAtMSkpO1xuICAgICAgcmV0dXJuICcoW14vXSspJztcbiAgICB9XG4gICAgcmV0dXJuIGVzY2FwZVJlZ0V4cChzZWdtZW50KTtcbiAgfSkuam9pbignLycpO1xuICBjb25zdCByZXN1bHQgPSBuZXcgUmVnRXhwKGBeJHtwYXR0ZXJufSRgKS5leGVjKHBhdGgpO1xuICBpZiAocmVzdWx0ID09PSBudWxsKSByZXR1cm4gdW5kZWZpbmVkO1xuICByZXR1cm4gT2JqZWN0LmZyb21FbnRyaWVzKG5hbWVzLm1hcCgobmFtZSwgaW5kZXgpID0+IFtuYW1lLCBkZWNvZGVVUklDb21wb25lbnQocmVzdWx0W2luZGV4ICsgMV0gPz8gJycpXSkpO1xufVxuXG5mdW5jdGlvbiBjb2xsZWN0UXVlcnkoXG4gIHNlYXJjaFBhcmFtczogVVJMU2VhcmNoUGFyYW1zLFxuICBwYXJhbWV0ZXJzOiBSZWFkb25seTxSZWNvcmQ8c3RyaW5nLCBPcGVyYXRpb25QYXJhbWV0ZXJDb250cmFjdD4+LFxuKTogUmVjb3JkPHN0cmluZywgc3RyaW5nIHwgbnVtYmVyIHwgYm9vbGVhbiB8IHJlYWRvbmx5IChzdHJpbmcgfCBudW1iZXIgfCBib29sZWFuKVtdPiB7XG4gIGNvbnN0IHJhdzogUmVjb3JkPHN0cmluZywgc3RyaW5nIHwgc3RyaW5nW10+ID0ge307XG4gIGZvciAoY29uc3QgW25hbWUsIHZhbHVlXSBvZiBzZWFyY2hQYXJhbXMuZW50cmllcygpKSB7XG4gICAgaWYgKCEobmFtZSBpbiBwYXJhbWV0ZXJzKSkgdGhyb3cgbmV3IEVycm9yKGBVbmtub3duIHF1ZXJ5IHBhcmFtZXRlcjogJHtuYW1lfWApO1xuICAgIGNvbnN0IGN1cnJlbnQgPSByYXdbbmFtZV07XG4gICAgaWYgKGN1cnJlbnQgPT09IHVuZGVmaW5lZCkgcmF3W25hbWVdID0gdmFsdWU7XG4gICAgZWxzZSBpZiAoQXJyYXkuaXNBcnJheShjdXJyZW50KSkgY3VycmVudC5wdXNoKHZhbHVlKTtcbiAgICBlbHNlIHJhd1tuYW1lXSA9IFtjdXJyZW50LCB2YWx1ZV07XG4gIH1cbiAgcmV0dXJuIE9iamVjdC5mcm9tRW50cmllcyhPYmplY3QuZW50cmllcyhyYXcpLm1hcCgoW25hbWUsIHZhbHVlXSkgPT4gW1xuICAgIG5hbWUsXG4gICAgY29lcmNlUXVlcnlWYWx1ZSh2YWx1ZSwgcGFyYW1ldGVyc1tuYW1lXSwgbmFtZSksXG4gIF0pKTtcbn1cblxuZnVuY3Rpb24gY29lcmNlUXVlcnlWYWx1ZShcbiAgdmFsdWU6IHN0cmluZyB8IHN0cmluZ1tdLFxuICBwYXJhbWV0ZXI6IE9wZXJhdGlvblBhcmFtZXRlckNvbnRyYWN0IHwgdW5kZWZpbmVkLFxuICBwYXJhbWV0ZXJOYW1lOiBzdHJpbmcsXG4pOiBzdHJpbmcgfCBudW1iZXIgfCBib29sZWFuIHwgcmVhZG9ubHkgKHN0cmluZyB8IG51bWJlciB8IGJvb2xlYW4pW10ge1xuICBpZiAocGFyYW1ldGVyID09PSB1bmRlZmluZWQpIHRocm93IG5ldyBFcnJvcignVW5rbm93biBxdWVyeSBwYXJhbWV0ZXIuJyk7XG4gIGNvbnN0IHNjaGVtYSA9IHBhcmFtZXRlci5zY2hlbWE7XG4gIGNvbnN0IHNjaGVtYVJlY29yZCA9IGlzUmVjb3JkKHNjaGVtYSkgPyBzY2hlbWEgOiB1bmRlZmluZWQ7XG4gIGNvbnN0IHR5cGUgPSBwYXJhbWV0ZXIudHlwZSA/PyAodHlwZW9mIHNjaGVtYVJlY29yZD8udHlwZSA9PT0gJ3N0cmluZycgPyBzY2hlbWFSZWNvcmQudHlwZSA6IHVuZGVmaW5lZCk7XG4gIGlmICh0eXBlID09PSAnYXJyYXknKSB7XG4gICAgY29uc3QgdmFsdWVzID0gQXJyYXkuaXNBcnJheSh2YWx1ZSkgPyB2YWx1ZSA6IFt2YWx1ZV07XG4gICAgY29uc3QgaXRlbVNjaGVtYSA9IGlzUmVjb3JkKHNjaGVtYVJlY29yZD8uaXRlbXMpID8gc2NoZW1hUmVjb3JkLml0ZW1zIDogdW5kZWZpbmVkO1xuICAgIGNvbnN0IGl0ZW1UeXBlID0gdHlwZW9mIGl0ZW1TY2hlbWE/LnR5cGUgPT09ICdzdHJpbmcnID8gaXRlbVNjaGVtYS50eXBlIDogJ3N0cmluZyc7XG4gICAgcmV0dXJuIHZhbHVlcy5tYXAoKGl0ZW0pID0+IGNvZXJjZVNjYWxhcihpdGVtLCBpdGVtVHlwZSwgcGFyYW1ldGVyTmFtZSkpO1xuICB9XG4gIGlmIChBcnJheS5pc0FycmF5KHZhbHVlKSkgdGhyb3cgbmV3IEVycm9yKGBSZXBlYXRlZCBzY2FsYXIgcXVlcnkgcGFyYW1ldGVyOiAke3BhcmFtZXRlck5hbWV9YCk7XG4gIHJldHVybiBjb2VyY2VTY2FsYXIoQXJyYXkuaXNBcnJheSh2YWx1ZSkgPyB2YWx1ZVswXSA/PyAnJyA6IHZhbHVlLCB0eXBlID8/ICdzdHJpbmcnLCBwYXJhbWV0ZXJOYW1lKTtcbn1cblxuZnVuY3Rpb24gY29lcmNlU2NhbGFyKHZhbHVlOiBzdHJpbmcsIHR5cGU6IHN0cmluZywgcGFyYW1ldGVyTmFtZTogc3RyaW5nKTogc3RyaW5nIHwgbnVtYmVyIHwgYm9vbGVhbiB7XG4gIGlmICh0eXBlID09PSAnaW50ZWdlcicpIHtcbiAgICBjb25zdCBwYXJzZWQgPSBOdW1iZXIodmFsdWUpO1xuICAgIGlmICghTnVtYmVyLmlzSW50ZWdlcihwYXJzZWQpKSB0aHJvdyBuZXcgRXJyb3IoYEludmFsaWQgaW50ZWdlciBxdWVyeSBwYXJhbWV0ZXI6ICR7cGFyYW1ldGVyTmFtZX1gKTtcbiAgICByZXR1cm4gcGFyc2VkO1xuICB9XG4gIGlmICh0eXBlID09PSAnbnVtYmVyJykge1xuICAgIGNvbnN0IHBhcnNlZCA9IE51bWJlcih2YWx1ZSk7XG4gICAgaWYgKCFOdW1iZXIuaXNGaW5pdGUocGFyc2VkKSkgdGhyb3cgbmV3IEVycm9yKGBJbnZhbGlkIG51bWJlciBxdWVyeSBwYXJhbWV0ZXI6ICR7cGFyYW1ldGVyTmFtZX1gKTtcbiAgICByZXR1cm4gcGFyc2VkO1xuICB9XG4gIGlmICh0eXBlID09PSAnYm9vbGVhbicpIHtcbiAgICBpZiAodmFsdWUgPT09ICd0cnVlJykgcmV0dXJuIHRydWU7XG4gICAgaWYgKHZhbHVlID09PSAnZmFsc2UnKSByZXR1cm4gZmFsc2U7XG4gICAgdGhyb3cgbmV3IEVycm9yKGBJbnZhbGlkIGJvb2xlYW4gcXVlcnkgcGFyYW1ldGVyOiAke3BhcmFtZXRlck5hbWV9YCk7XG4gIH1cbiAgcmV0dXJuIHZhbHVlO1xufVxuXG5mdW5jdGlvbiBwYXJzZUNhbm9uaWNhbEJvZHkoYm9keTogc3RyaW5nKTogdW5rbm93biB7XG4gIHRyeSB7XG4gICAgcmV0dXJuIEpTT04ucGFyc2UoYm9keSkgYXMgdW5rbm93bjtcbiAgfSBjYXRjaCB7XG4gICAgdGhyb3cgbmV3IEVycm9yKCdDYW5vbmljYWwgcmVxdWVzdCBib2R5IGlzIG5vdCB2YWxpZCBKU09OLicpO1xuICB9XG59XG5cbmZ1bmN0aW9uIG1hcFNlc3Npb25Vc2VyKHNlc3Npb246IGNvbXBvbmVudHNbJ3NjaGVtYXMnXVsnU2Vzc2lvbiddKTogU2Vzc2lvblVzZXIge1xuICBjb25zdCBkYXRhID0gc2Vzc2lvbi51c2VyLmRhdGE7XG4gIGNvbnN0IHJvbGUgPSBub3JtYWxpemVSb2xlKGRhdGEucm9sZSk7XG4gIGNvbnN0IGRpc3BsYXlOYW1lID0gZmlyc3RTdHJpbmcoZGF0YS5kaXNwbGF5TmFtZSwgZGF0YS5uYW1lLCBkYXRhLnVzZXJuYW1lKTtcbiAgaWYgKGRpc3BsYXlOYW1lID09PSB1bmRlZmluZWQpIHRocm93IG5ldyBFcnJvcignU2Vzc2lvbiB1c2VyIGlzIG1pc3NpbmcgYSBkaXNwbGF5IG5hbWUuJyk7XG4gIHJldHVybiB7XG4gICAgaWQ6IHNlc3Npb24udXNlci5pZCxcbiAgICBvcmdhbml6YXRpb25JZDogc2Vzc2lvbi5vcmdhbml6YXRpb25JZCxcbiAgICBkaXNwbGF5TmFtZSxcbiAgICAuLi4ocm9sZSA9PT0gdW5kZWZpbmVkID8ge30gOiB7IHJvbGUgfSksXG4gIH07XG59XG5cbmZ1bmN0aW9uIG1hcFNlc3Npb25JZGVudGl0eShzZXNzaW9uOiBjb21wb25lbnRzWydzY2hlbWFzJ11bJ1Nlc3Npb24nXSk6IFNlc3Npb25JZGVudGl0eSB7XG4gIHJldHVybiB7XG4gICAgdXNlcklkOiBzZXNzaW9uLnVzZXIuaWQsXG4gICAgb3JnYW5pemF0aW9uSWQ6IHNlc3Npb24ub3JnYW5pemF0aW9uSWQsXG4gICAgY2FwYWJpbGl0aWVzOiBbLi4uc2Vzc2lvbi5jYXBhYmlsaXRpZXNdLFxuICAgIHNjb3BlU3VtbWFyeTogeyAuLi5zZXNzaW9uLnNjb3BlU3VtbWFyeSB9LFxuICAgIGF1dGh6VmVyc2lvbjogc2Vzc2lvbi5hdXRoelZlcnNpb24sXG4gICAgc2VydmVyU2Vzc2lvbkVwb2NoOiBzZXNzaW9uLnNlc3Npb25FcG9jaCxcbiAgfTtcbn1cblxuZnVuY3Rpb24gbm9ybWFsaXplUm9sZSh2YWx1ZTogdW5rbm93bik6IFNlc3Npb25Vc2VyWydyb2xlJ10ge1xuICBpZiAodmFsdWUgPT09ICdzdXBlci1hZG1pbicgfHwgdmFsdWUgPT09ICd0ZWFtLWFkbWluJyB8fCB2YWx1ZSA9PT0gJ3NhbGVzJyB8fCB2YWx1ZSA9PT0gJ2N1c3RvbWVyJykgcmV0dXJuIHZhbHVlO1xuICBpZiAodmFsdWUgPT09ICdTVVBFUl9BRE1JTicpIHJldHVybiAnc3VwZXItYWRtaW4nO1xuICBpZiAodmFsdWUgPT09ICdHUk9VUF9MRUFERVInIHx8IHZhbHVlID09PSAnVEVBTV9BRE1JTicpIHJldHVybiAndGVhbS1hZG1pbic7XG4gIHJldHVybiB1bmRlZmluZWQ7XG59XG5cbmZ1bmN0aW9uIGZpcnN0U3RyaW5nKC4uLnZhbHVlczogdW5rbm93bltdKTogc3RyaW5nIHwgdW5kZWZpbmVkIHtcbiAgcmV0dXJuIHZhbHVlcy5maW5kKCh2YWx1ZSk6IHZhbHVlIGlzIHN0cmluZyA9PiB0eXBlb2YgdmFsdWUgPT09ICdzdHJpbmcnICYmIHZhbHVlLmxlbmd0aCA+IDApO1xufVxuXG5mdW5jdGlvbiBlc2NhcGVSZWdFeHAodmFsdWU6IHN0cmluZyk6IHN0cmluZyB7XG4gIHJldHVybiB2YWx1ZS5yZXBsYWNlKC9bLiorP14ke30oKXxbXFxdXFxcXF0vZywgJ1xcXFwkJicpO1xufVxuXG5mdW5jdGlvbiBpc1JlY29yZCh2YWx1ZTogdW5rbm93bik6IHZhbHVlIGlzIFJlY29yZDxzdHJpbmcsIHVua25vd24+IHtcbiAgcmV0dXJuIHR5cGVvZiB2YWx1ZSA9PT0gJ29iamVjdCcgJiYgdmFsdWUgIT09IG51bGwgJiYgIUFycmF5LmlzQXJyYXkodmFsdWUpO1xufVxuIl0sIm1hcHBpbmdzIjoiQUFBQTtBQUFBLEVBQ0U7QUFBQSxFQUNBO0FBQUEsT0FJSztBQUNQLFNBQVMsaUJBQWlCLHlCQUF5QiwwQkFBMEIsd0JBQXNEO0FBQ25JLFNBQVMsc0JBQXNCLGNBQWMsb0JBQXdDO0FBRXJGLE9BQU8sZ0JBQWdCO0FBQ3ZCLFNBQVMsNkJBQTZCO0FBWXRDLE1BQU0sb0JBQW9CLHdCQUF3QixxQkFBcUI7QUFDdkUsTUFBTSxzQkFBc0IseUJBQXlCLFVBQXFDO0FBQzFGLE1BQU0sYUFBYTtBQUNuQixNQUFNLGdCQUFnQjtBQVdmLGdCQUFTLCtCQUNkLFVBQTJDLENBQUMsR0FDM0I7QUFDakIsUUFBTSxZQUFZLFFBQVEsU0FBUyxXQUFXLE1BQU0sS0FBSyxVQUFVO0FBQ25FLE1BQUk7QUFFSixpQkFBZSxLQUNiLGFBQ0EsT0FDQSxRQUMwQjtBQUMxQixVQUFNLFNBQVMsSUFBSSxzQkFBc0I7QUFBQSxNQUN2QyxTQUFTLFFBQVEsV0FBVztBQUFBLE1BQzVCLFdBQVc7QUFBQSxNQUNYLE9BQU8sT0FBTyxVQUFVLFNBQVM7QUFDL0IsY0FBTSxjQUEyQixFQUFFLEdBQUcsS0FBSztBQUMzQyxZQUFJLFdBQVcsT0FBVyxhQUFZLFNBQVM7QUFDL0MsZUFBTyxVQUFVLFVBQVUsV0FBVztBQUFBLE1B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