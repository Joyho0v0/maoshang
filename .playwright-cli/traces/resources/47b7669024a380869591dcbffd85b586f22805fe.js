import { ApiProblemError } from "/src/core/web-contract-runtime.ts";
import { resolveV2AuthoritativeRequest } from "/src/core/v2-authoritative-descriptors.ts";
import { QueryClient } from "/node_modules/.vite/deps/@tanstack_vue-query.js?v=4e42ef50";
import { assertSafeApiHref, createIdempotencyKey, createRequestHeaders, createRequestId, stableStringify } from "/src/core/security.ts";
const MUTATING_METHODS = /* @__PURE__ */ new Set(["POST", "PUT", "PATCH", "DELETE"]);
const DEFAULT_RECOVERY_WINDOW_MS = 6e4;
export class SessionEpochChangedError extends Error {
  constructor() {
    super("The session epoch changed while the request was in flight.");
    this.name = "SessionEpochChangedError";
  }
}
export class CsrfTokenMissingError extends Error {
  code = "CSRF_TOKEN_MISSING";
  constructor() {
    super("A CSRF token is required before this request can be sent.");
    this.name = "CsrfTokenMissingError";
  }
}
export class RequestTimeoutError extends Error {
  code = "REQUEST_TIMEOUT";
  constructor() {
    super("The API request exceeded its bounded timeout.");
    this.name = "RequestTimeoutError";
  }
}
export class PendingCommandNotFoundError extends Error {
  constructor(commandId) {
    super(`Pending command not found: ${commandId}`);
    this.name = "PendingCommandNotFoundError";
  }
}
export class PendingCommandRecoveryError extends Error {
  constructor(message) {
    super(message);
    this.name = "PendingCommandRecoveryError";
  }
}
export class PendingCommandFailedError extends Error {
  constructor(problem) {
    super(problem.title);
    this.problem = problem;
    this.name = "PendingCommandFailedError";
  }
}
export class QueryCache {
  constructor(queryClient) {
    this.queryClient = queryClient;
  }
  namespace = "session-runtime";
  set(key, value, epoch) {
    this.queryClient.setQueryData([this.namespace, key], { epoch, value });
  }
  get(key, epoch) {
    const entry = this.queryClient.getQueryData([this.namespace, key]);
    if (entry === void 0 || epoch !== void 0 && entry.epoch !== epoch) return void 0;
    return entry.value;
  }
  clear() {
    this.queryClient.clear();
  }
}
export class PendingCommandStore {
  commands = /* @__PURE__ */ new Map();
  add(command) {
    this.commands.set(command.id, { ...command });
  }
  get(id) {
    const command = this.commands.get(id);
    return command === void 0 ? void 0 : { ...command };
  }
  findByIdempotencyKey(idempotencyKey) {
    const command = [...this.commands.values()].find((candidate) => candidate.idempotencyKey === idempotencyKey);
    return command === void 0 ? void 0 : { ...command };
  }
  update(id, patch) {
    const current = this.commands.get(id);
    if (current === void 0) return void 0;
    const updated = { ...current, ...patch };
    this.commands.set(id, updated);
    return { ...updated };
  }
  list() {
    return [...this.commands.values()].map((command) => ({ ...command }));
  }
  clear() {
    this.commands.clear();
  }
}
class MemorySensitiveStore {
  values = /* @__PURE__ */ new Map();
  set(key, value) {
    this.values.set(key, value);
  }
  get(key) {
    return this.values.get(key);
  }
  clear() {
    this.values.clear();
  }
}
export class SessionRuntime {
  constructor(adapter, options = {}) {
    this.adapter = adapter;
    this.now = options.now ?? (() => Date.now());
    this.recoveryWindowMs = options.recoveryWindowMs ?? DEFAULT_RECOVERY_WINDOW_MS;
    this.requestTimeoutMs = options.requestTimeoutMs ?? 3e4;
    this.sleep = options.sleep ?? ((milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds)));
    this.queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    this.queryCache = new QueryCache(this.queryClient);
  }
  queryClient;
  queryCache;
  pendingCommands = new PendingCommandStore();
  state = { status: "anonymous", epoch: 0 };
  identityFingerprint;
  sensitive = new MemorySensitiveStore();
  activeRequests = /* @__PURE__ */ new Set();
  now;
  recoveryWindowMs;
  requestTimeoutMs;
  sleep;
  listeners = /* @__PURE__ */ new Set();
  get snapshot() {
    const snapshot = { ...this.state };
    const csrfToken = this.sensitive.get("csrfToken:v1");
    if (csrfToken) snapshot.csrfToken = csrfToken;
    return snapshot;
  }
  subscribe(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }
  async bootstrap() {
    const operationEpoch = this.state.epoch;
    const controller = this.trackRequest();
    this.setState({ status: "bootstrapping", epoch: operationEpoch });
    try {
      const response = await this.adapter.bootstrap(controller.signal);
      if (this.state.epoch !== operationEpoch) return this.snapshot;
      if (response.authenticated && response.user && response.csrfToken) {
        this.activateSession(response.user, response.identity, response.csrfToken);
      } else {
        this.transitionToAnonymous();
      }
    } catch (error) {
      if (this.state.epoch !== operationEpoch) return this.snapshot;
      this.setState({ status: "error", epoch: this.state.epoch, problem: toProblem(error) });
    } finally {
      this.activeRequests.delete(controller);
    }
    return this.snapshot;
  }
  async login(input) {
    const operationEpoch = this.state.epoch;
    const previousState = this.state;
    const controller = this.trackRequest();
    this.setState({ status: "bootstrapping", epoch: operationEpoch });
    try {
      const credentials = await this.adapter.login(input, controller.signal);
      if (this.state.epoch !== operationEpoch) return this.snapshot;
      this.activateSession(credentials.user, credentials.identity, credentials.csrfToken);
    } catch (error) {
      if (this.state.epoch !== operationEpoch) return this.snapshot;
      if (previousState.status === "authenticated" && this.identityFingerprint !== void 0) {
        this.setState(previousState);
      } else {
        this.setState({ status: "error", epoch: this.state.epoch, problem: toProblem(error) });
      }
    } finally {
      this.activeRequests.delete(controller);
    }
    return this.snapshot;
  }
  async logout() {
    const operationEpoch = this.state.epoch;
    const controller = this.trackRequest();
    this.setState({ status: "logging-out", epoch: operationEpoch });
    let failure;
    try {
      await this.adapter.logout(controller.signal, this.sensitive.get("csrfToken:v1"));
    } catch (error) {
      failure = error;
    } finally {
      if (this.state.epoch === operationEpoch) this.transitionToAnonymous();
      this.activeRequests.delete(controller);
    }
    if (failure && this.state.epoch === operationEpoch) throw failure;
    return this.snapshot;
  }
  async rotateCsrf() {
    const operationEpoch = this.state.epoch;
    const controller = this.trackRequest();
    try {
      return await this.rotateCsrfWithDeadline(
        operationEpoch,
        controller.signal,
        Date.now() + this.requestTimeoutMs,
        "v1"
      );
    } finally {
      this.activeRequests.delete(controller);
    }
  }
  async rotateCsrfV2() {
    const operationEpoch = this.state.epoch;
    const controller = this.trackRequest();
    try {
      return await this.rotateCsrfWithDeadline(
        operationEpoch,
        controller.signal,
        Date.now() + this.requestTimeoutMs,
        "v2"
      );
    } finally {
      this.activeRequests.delete(controller);
    }
  }
  async request(request) {
    const epoch = this.state.epoch;
    const controller = this.trackRequest();
    const deadline = Date.now() + this.requestTimeoutMs;
    let timedOut = false;
    const timeoutId = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, this.requestTimeoutMs);
    let csrfReplayUsed = false;
    try {
      while (true) {
        try {
          const apiVersion = request.apiVersion ?? "v1";
          const requiresCsrf = request.requiresCsrf ?? MUTATING_METHODS.has(request.method.toUpperCase());
          if (apiVersion === "v2" && requiresCsrf && this.sensitive.get("csrfToken:v2") === void 0) {
            await this.rotateCsrfWithDeadline(epoch, controller.signal, deadline, "v2");
          }
          const prepared = this.prepareRequest(request);
          const response = await this.adapter.request(prepared, controller.signal);
          if (timedOut) throw new RequestTimeoutError();
          if (this.state.epoch !== epoch) throw new SessionEpochChangedError();
          return response;
        } catch (error) {
          if (timedOut) throw new RequestTimeoutError();
          if (this.state.epoch !== epoch) throw new SessionEpochChangedError();
          if (isSessionInvalidation(error) && this.state.status === "authenticated") {
            this.transitionToAnonymous();
            throw error;
          }
          if (!csrfReplayUsed && isCsrfFailure(error)) {
            csrfReplayUsed = true;
            await this.rotateCsrfWithDeadline(epoch, controller.signal, deadline, request.apiVersion ?? "v1");
            continue;
          }
          throw error;
        }
      }
    } finally {
      clearTimeout(timeoutId);
      this.activeRequests.delete(controller);
    }
  }
  async query(key, request) {
    const epoch = this.state.epoch;
    const response = await this.request(request);
    if (this.state.epoch !== epoch) throw new SessionEpochChangedError();
    this.queryCache.set(key, response.data, epoch);
    return response.data;
  }
  async executeCommand(request) {
    if (request.operationId === void 0) throw new Error("operationId is required for command execution.");
    const idempotencyKey = request.idempotencyKey ?? createIdempotencyKey();
    const command = {
      id: createRequestId(),
      idempotencyKey,
      sessionEpoch: this.state.epoch,
      status: "in-flight",
      state: "submitting",
      ...request.operationId === void 0 ? {} : { operationId: request.operationId },
      ...request.apiVersion === void 0 ? {} : { apiVersion: request.apiVersion },
      method: request.method,
      href: request.href,
      ...request.body === void 0 ? {} : { canonicalBody: canonicalBody(request.body) },
      ...request.etag === void 0 ? {} : { etag: request.etag },
      createdAt: this.now(),
      recoveryDeadline: this.now() + this.recoveryWindowMs
    };
    this.pendingCommands.add(command);
    try {
      const response = await this.request({ ...request, idempotencyKey });
      const requestId = response.headers["X-Request-ID"] ?? response.headers["X-Request-Id"];
      this.pendingCommands.update(command.id, {
        ...requestId === void 0 ? {} : { requestId },
        status: response.status === 202 ? "in-flight" : "succeeded",
        state: response.status === 202 ? "querying-status" : "succeeded"
      });
      return { ...response, commandId: command.id };
    } catch (error) {
      if (this.state.epoch !== command.sessionEpoch) throw new SessionEpochChangedError();
      const problem = toProblem(error);
      if (isResultUnknownFailure(error, problem)) {
        this.pendingCommands.update(command.id, {
          status: "in-flight",
          state: "result-unknown",
          problem
        });
      } else {
        this.pendingCommands.update(command.id, {
          status: "failed",
          state: "failed-stable",
          problem
        });
      }
      throw error;
    }
  }
  async recoverPendingCommand(commandId) {
    const stored = this.pendingCommands.get(commandId);
    if (stored === void 0) throw new PendingCommandNotFoundError(commandId);
    if (stored.status === "failed" && stored.problem !== void 0) {
      throw new PendingCommandFailedError(stored.problem);
    }
    if (stored.sessionEpoch !== this.state.epoch) throw new SessionEpochChangedError();
    if (stored.recoveryDeadline !== void 0 && this.now() > stored.recoveryDeadline) {
      this.markRecoveryWindowExpired(commandId);
      throw new PendingCommandRecoveryError("The pending command recovery window has expired.");
    }
    if (stored.operationId === void 0 || stored.href === void 0 || stored.method === void 0) {
      throw new PendingCommandRecoveryError("The pending command snapshot is incomplete.");
    }
    this.pendingCommands.update(commandId, { status: "in-flight", state: "querying-status" });
    try {
      while (true) {
        const statusResponse = await this.request({
          method: "GET",
          apiVersion: stored.apiVersion ?? "v1",
          href: stored.apiVersion === "v2" ? "/api/v2/commands/status" : "/api/v1/commands/status",
          operationId: stored.apiVersion === "v2" ? "getCommandStatusV2" : "getCommandStatus",
          idempotencyKey: stored.idempotencyKey,
          requiresCsrf: false,
          headers: { "X-Command-Operation": stored.operationId }
        });
        const status = parseCommandStatus(statusResponse.data, stored.operationId);
        if (status.state === "IN_PROGRESS") {
          this.pendingCommands.update(commandId, { state: "in-progress" });
          const delay = status.retryAfterMs > 0 ? status.retryAfterMs : parseRetryAfter(statusResponse.headers);
          if (this.now() + delay > (stored.recoveryDeadline ?? this.now())) {
            this.markRecoveryWindowExpired(commandId);
            throw new PendingCommandRecoveryError("The pending command recovery window has expired.");
          }
          await this.sleep(delay);
          continue;
        }
        if (status.state === "RECOVERY_REQUIRED") {
          return this.replayPendingCommand(stored);
        }
        if (status.state === "FAILED") {
          const problem = toProblem(status.problem);
          this.pendingCommands.update(commandId, { status: "failed", state: "failed-stable", problem });
          throw new PendingCommandFailedError(problem);
        }
        const href = status.resource?.href ?? status.resultHref;
        if (href === null || href === void 0) {
          throw new PendingCommandRecoveryError("The command succeeded without an authoritative resource reference.");
        }
        const authoritativeRequest = stored.apiVersion === "v2" ? resolveV2AuthoritativeRequest(href) : { method: "GET", apiVersion: "v1", href, requiresCsrf: false };
        const authoritative = await this.request(authoritativeRequest);
        this.pendingCommands.update(commandId, { status: "succeeded", state: "succeeded" });
        return authoritative;
      }
    } catch (error) {
      const problem = toProblem(error);
      if (problem.status === 404 && problem.code === "COMMAND_NOT_FOUND") {
        const current2 = this.pendingCommands.get(commandId);
        if (current2?.recoveryAttempts === 0 || current2?.recoveryAttempts === void 0) {
          this.pendingCommands.update(commandId, {
            state: "command-not-found",
            recoveryAttempts: (current2?.recoveryAttempts ?? 0) + 1
          });
          return this.replayPendingCommand({ ...stored, recoveryAttempts: 1 });
        }
      }
      if (this.state.epoch !== stored.sessionEpoch) throw new SessionEpochChangedError();
      const current = this.pendingCommands.get(commandId);
      if (error instanceof PendingCommandRecoveryError && current?.status === "failed" && current.state === "failed-stable" && current.problem?.code === "RECOVERY_WINDOW_EXPIRED") {
        throw error;
      }
      this.pendingCommands.update(commandId, {
        status: isResultUnknownFailure(error, problem) ? "in-flight" : "failed",
        state: isResultUnknownFailure(error, problem) ? "result-unknown" : "failed-stable",
        problem
      });
      throw error;
    }
  }
  async replayPendingCommand(command) {
    if (command.recoveryDeadline !== void 0 && this.now() > command.recoveryDeadline) {
      this.markRecoveryWindowExpired(command.id);
      throw new PendingCommandRecoveryError("The pending command recovery window has expired.");
    }
    if (command.href === void 0 || command.method === void 0) {
      throw new PendingCommandRecoveryError("The pending command snapshot is incomplete.");
    }
    this.pendingCommands.update(command.id, { state: "replaying-same-command", status: "in-flight" });
    try {
      const response = await this.request({
        method: command.method,
        apiVersion: command.apiVersion ?? "v1",
        href: command.href,
        ...command.operationId === void 0 ? {} : { operationId: command.operationId },
        ...command.canonicalBody === void 0 ? {} : { body: JSON.parse(command.canonicalBody) },
        ...command.etag === void 0 ? {} : { etag: command.etag },
        idempotencyKey: command.idempotencyKey
      });
      this.pendingCommands.update(command.id, {
        status: response.status === 202 ? "in-flight" : "succeeded",
        state: response.status === 202 ? "querying-status" : "succeeded"
      });
      return response;
    } catch (error) {
      const problem = toProblem(error);
      this.pendingCommands.update(command.id, {
        status: isResultUnknownFailure(error, problem) ? "in-flight" : "failed",
        state: isResultUnknownFailure(error, problem) ? "result-unknown" : "failed-stable",
        problem
      });
      throw error;
    }
  }
  prepareRequest(request) {
    const appOrigin = typeof location === "undefined" ? "http://localhost" : location.origin;
    const headerOptions = { requestId: createRequestId() };
    const requiresCsrf = request.requiresCsrf ?? MUTATING_METHODS.has(request.method.toUpperCase());
    const csrfToken = this.sensitive.get(`csrfToken:${request.apiVersion ?? "v1"}`);
    if (requiresCsrf && !csrfToken) throw new CsrfTokenMissingError();
    if (requiresCsrf && csrfToken) headerOptions.csrfToken = csrfToken;
    if (request.idempotencyKey) headerOptions.idempotencyKey = request.idempotencyKey;
    if (request.etag) headerOptions.etag = request.etag;
    const prepared = {
      ...request,
      href: assertSafeApiHref(request.href, appOrigin),
      headers: {
        ...request.headers ?? {},
        ...createRequestHeaders(headerOptions)
      }
    };
    if (request.body !== void 0) prepared.body = typeof request.body === "string" ? request.body : stableStringify(request.body);
    return prepared;
  }
  observeIdentity(identity, user = this.state.user ?? {
    id: identity.userId,
    organizationId: identity.organizationId,
    displayName: identity.userId
  }) {
    const fingerprint = createIdentityFingerprint(identity);
    if (this.identityFingerprint === fingerprint) return false;
    const epoch = this.advanceEpoch();
    this.identityFingerprint = fingerprint;
    this.setState({ status: "authenticated", epoch, user, identity });
    return true;
  }
  activateSession(user, identity, csrfToken) {
    const fingerprint = createIdentityFingerprint(identity);
    if (this.identityFingerprint === fingerprint) {
      this.sensitive.set("csrfToken:v1", csrfToken);
      this.setState({ status: "authenticated", epoch: this.state.epoch, user, identity });
      return;
    }
    const epoch = this.advanceEpoch();
    this.identityFingerprint = fingerprint;
    this.sensitive.set("csrfToken:v1", csrfToken);
    this.setState({ status: "authenticated", epoch, user, identity });
  }
  transitionToAnonymous() {
    const epoch = this.advanceEpoch();
    this.identityFingerprint = void 0;
    this.setState({ status: "anonymous", epoch });
  }
  advanceEpoch() {
    for (const controller of this.activeRequests) controller.abort();
    this.activeRequests.clear();
    this.queryCache.clear();
    this.pendingCommands.clear();
    this.sensitive.clear();
    return this.state.epoch + 1;
  }
  markRecoveryWindowExpired(commandId) {
    this.pendingCommands.update(commandId, {
      status: "failed",
      state: "failed-stable",
      problem: {
        type: "about:blank",
        title: "Pending command recovery window expired",
        status: 409,
        code: "RECOVERY_WINDOW_EXPIRED"
      }
    });
  }
  async rotateCsrfWithDeadline(operationEpoch, parentSignal, deadline, apiVersion) {
    const controller = this.trackRequest();
    let timedOut = false;
    const abortChild = () => controller.abort();
    const remaining = Math.max(0, deadline - Date.now());
    const timeoutId = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, remaining);
    parentSignal.addEventListener("abort", abortChild, { once: true });
    let cancelListener;
    try {
      if (parentSignal.aborted || remaining === 0) {
        timedOut = this.state.epoch === operationEpoch;
        controller.abort();
        if (this.state.epoch !== operationEpoch) throw new SessionEpochChangedError();
        throw new RequestTimeoutError();
      }
      const cancellation = new Promise((_, reject) => {
        cancelListener = () => {
          reject(this.state.epoch === operationEpoch ? new RequestTimeoutError() : new SessionEpochChangedError());
        };
        if (controller.signal.aborted) cancelListener();
        else controller.signal.addEventListener("abort", cancelListener, { once: true });
      });
      const response = await Promise.race([
        apiVersion === "v2" ? this.adapter.rotateCsrfV2?.(controller.signal) ?? Promise.reject(new Error("v2 CSRF rotation is unavailable.")) : this.adapter.rotateCsrf(controller.signal),
        cancellation
      ]);
      if (this.state.epoch !== operationEpoch) throw new SessionEpochChangedError();
      if (timedOut || parentSignal.aborted) throw new RequestTimeoutError();
      this.sensitive.set(`csrfToken:${apiVersion}`, response.csrfToken);
      return this.snapshot;
    } catch (error) {
      if (this.state.epoch !== operationEpoch) throw new SessionEpochChangedError();
      if (timedOut || parentSignal.aborted) throw new RequestTimeoutError();
      throw error;
    } finally {
      clearTimeout(timeoutId);
      parentSignal.removeEventListener("abort", abortChild);
      if (cancelListener) controller.signal.removeEventListener("abort", cancelListener);
      this.activeRequests.delete(controller);
    }
  }
  trackRequest() {
    const controller = new AbortController();
    this.activeRequests.add(controller);
    return controller;
  }
  setState(state) {
    this.state = state;
    const snapshot = this.snapshot;
    for (const listener of this.listeners) listener(snapshot);
  }
}
function canonicalBody(value) {
  return typeof value === "string" ? value : stableStringify(value);
}
function toProblem(error) {
  if (isApiProblemErrorLike(error)) {
    return { ...error.problem, headers: { ...error.headers } };
  }
  if (error instanceof RequestTimeoutError) {
    return {
      type: "about:blank",
      title: "Request timeout",
      status: 408,
      code: error.code,
      retryable: true,
      detail: error.message
    };
  }
  if (isProblemDetails(error)) return error;
  if (error instanceof PendingCommandFailedError) return error.problem;
  return {
    type: "about:blank",
    title: "Request failed",
    status: 500,
    detail: error instanceof Error ? error.message : "Unexpected request failure"
  };
}
function isApiProblemErrorLike(value) {
  if (value instanceof ApiProblemError) return true;
  if (!isRecord(value) || !isRecord(value.problem) || !isRecord(value.headers)) return false;
  return typeof value.problem.status === "number" && typeof value.problem.title === "string";
}
function isProblemDetails(value) {
  if (!value || typeof value !== "object") return false;
  const record = value;
  return typeof record.type === "string" && typeof record.title === "string" && typeof record.status === "number";
}
function isCsrfFailure(error) {
  const problem = toProblem(error);
  return problem.status === 403 && problem.code === "CSRF_FAILED";
}
function isResultUnknownFailure(error, problem) {
  if (problem.status === 502 || problem.status === 503) return true;
  if (error instanceof RequestTimeoutError) return true;
  return error instanceof TypeError || error instanceof Error && error.name === "AbortError";
}
function isSessionInvalidation(error) {
  const problem = toProblem(error);
  return problem.status === 401 && (problem.code === "AUTHENTICATION_REQUIRED" || problem.code === "SESSION_EXPIRED");
}
function createIdentityFingerprint(identity) {
  return stableStringify({
    ...identity,
    capabilities: [...identity.capabilities].sort()
  });
}
function parseCommandStatus(value, operationId) {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new PendingCommandRecoveryError("Invalid command status response.");
  const record = value;
  if (record.operationId !== operationId) throw new PendingCommandRecoveryError("Command status operation does not match the pending command.");
  if (!["IN_PROGRESS", "RECOVERY_REQUIRED", "SUCCEEDED", "FAILED"].includes(String(record.state))) throw new PendingCommandRecoveryError("Unknown command status state.");
  if (typeof record.retryAfterMs !== "number" || record.retryAfterMs < 0) throw new PendingCommandRecoveryError("Invalid command retry delay.");
  const resource = record.resource;
  const parsedResource = resource === null ? null : isRecord(resource) && typeof resource.href === "string" ? { href: resource.href } : void 0;
  if (parsedResource === void 0) throw new PendingCommandRecoveryError("Invalid command resource reference.");
  const resultHref = record.resultHref === null ? null : typeof record.resultHref === "string" ? record.resultHref : void 0;
  if (resultHref === void 0) throw new PendingCommandRecoveryError("Invalid command result href.");
  const problem = record.problem === null ? null : isProblemDetails(record.problem) ? record.problem : void 0;
  if (problem === void 0) throw new PendingCommandRecoveryError("Invalid command problem.");
  return { state: record.state, retryAfterMs: record.retryAfterMs, resource: parsedResource, resultHref, problem };
}
function parseRetryAfter(headers) {
  const seconds = Number(headers["Retry-After"] ?? headers["retry-after"] ?? 0);
  return Number.isInteger(seconds) && seconds >= 0 ? seconds * 1e3 : 0;
}
function isRecord(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJzb3VyY2VzIjpbInNlc3Npb24tcnVudGltZS50cyJdLCJzb3VyY2VzQ29udGVudCI6WyJpbXBvcnQgeyBBcGlQcm9ibGVtRXJyb3IgfSBmcm9tICcuL3dlYi1jb250cmFjdC1ydW50aW1lJztcbmltcG9ydCB7IHJlc29sdmVWMkF1dGhvcml0YXRpdmVSZXF1ZXN0IH0gZnJvbSAnLi92Mi1hdXRob3JpdGF0aXZlLWRlc2NyaXB0b3JzJztcbmltcG9ydCB7IFF1ZXJ5Q2xpZW50IH0gZnJvbSAnQHRhbnN0YWNrL3Z1ZS1xdWVyeSc7XG5pbXBvcnQgeyBhc3NlcnRTYWZlQXBpSHJlZiwgY3JlYXRlSWRlbXBvdGVuY3lLZXksIGNyZWF0ZVJlcXVlc3RIZWFkZXJzLCBjcmVhdGVSZXF1ZXN0SWQsIHN0YWJsZVN0cmluZ2lmeSB9IGZyb20gJy4vc2VjdXJpdHknO1xuaW1wb3J0IHR5cGUge1xuICBBcGlSZXF1ZXN0LFxuICBDb250cmFjdEFkYXB0ZXIsXG4gIEh0dHBSZXNwb25zZSxcbiAgQ29tbWFuZEV4ZWN1dGlvblJlc3BvbnNlLFxuICBMb2dpbklucHV0LFxuICBQZW5kaW5nQ29tbWFuZCxcbiAgUHJvYmxlbURldGFpbHMsXG4gIFNlc3Npb25JZGVudGl0eSxcbiAgU2Vzc2lvblNuYXBzaG90LFxuICBTZXNzaW9uVXNlcixcbn0gZnJvbSAnLi90eXBlcyc7XG5cbmNvbnN0IE1VVEFUSU5HX01FVEhPRFMgPSBuZXcgU2V0KFsnUE9TVCcsICdQVVQnLCAnUEFUQ0gnLCAnREVMRVRFJ10pO1xuY29uc3QgREVGQVVMVF9SRUNPVkVSWV9XSU5ET1dfTVMgPSA2MF8wMDA7XG5cbmV4cG9ydCBjbGFzcyBTZXNzaW9uRXBvY2hDaGFuZ2VkRXJyb3IgZXh0ZW5kcyBFcnJvciB7XG4gIGNvbnN0cnVjdG9yKCkge1xuICAgIHN1cGVyKCdUaGUgc2Vzc2lvbiBlcG9jaCBjaGFuZ2VkIHdoaWxlIHRoZSByZXF1ZXN0IHdhcyBpbiBmbGlnaHQuJyk7XG4gICAgdGhpcy5uYW1lID0gJ1Nlc3Npb25FcG9jaENoYW5nZWRFcnJvcic7XG4gIH1cbn1cblxuZXhwb3J0IGNsYXNzIENzcmZUb2tlbk1pc3NpbmdFcnJvciBleHRlbmRzIEVycm9yIHtcbiAgcmVhZG9ubHkgY29kZSA9ICdDU1JGX1RPS0VOX01JU1NJTkcnO1xuXG4gIGNvbnN0cnVjdG9yKCkge1xuICAgIHN1cGVyKCdBIENTUkYgdG9rZW4gaXMgcmVxdWlyZWQgYmVmb3JlIHRoaXMgcmVxdWVzdCBjYW4gYmUgc2VudC4nKTtcbiAgICB0aGlzLm5hbWUgPSAnQ3NyZlRva2VuTWlzc2luZ0Vycm9yJztcbiAgfVxufVxuXG5leHBvcnQgY2xhc3MgUmVxdWVzdFRpbWVvdXRFcnJvciBleHRlbmRzIEVycm9yIHtcbiAgcmVhZG9ubHkgY29kZSA9ICdSRVFVRVNUX1RJTUVPVVQnO1xuXG4gIGNvbnN0cnVjdG9yKCkge1xuICAgIHN1cGVyKCdUaGUgQVBJIHJlcXVlc3QgZXhjZWVkZWQgaXRzIGJvdW5kZWQgdGltZW91dC4nKTtcbiAgICB0aGlzLm5hbWUgPSAnUmVxdWVzdFRpbWVvdXRFcnJvcic7XG4gIH1cbn1cblxuZXhwb3J0IGNsYXNzIFBlbmRpbmdDb21tYW5kTm90Rm91bmRFcnJvciBleHRlbmRzIEVycm9yIHtcbiAgY29uc3RydWN0b3IoY29tbWFuZElkOiBzdHJpbmcpIHtcbiAgICBzdXBlcihgUGVuZGluZyBjb21tYW5kIG5vdCBmb3VuZDogJHtjb21tYW5kSWR9YCk7XG4gICAgdGhpcy5uYW1lID0gJ1BlbmRpbmdDb21tYW5kTm90Rm91bmRFcnJvcic7XG4gIH1cbn1cblxuZXhwb3J0IGNsYXNzIFBlbmRpbmdDb21tYW5kUmVjb3ZlcnlFcnJvciBleHRlbmRzIEVycm9yIHtcbiAgY29uc3RydWN0b3IobWVzc2FnZTogc3RyaW5nKSB7XG4gICAgc3VwZXIobWVzc2FnZSk7XG4gICAgdGhpcy5uYW1lID0gJ1BlbmRpbmdDb21tYW5kUmVjb3ZlcnlFcnJvcic7XG4gIH1cbn1cblxuZXhwb3J0IGNsYXNzIFBlbmRpbmdDb21tYW5kRmFpbGVkRXJyb3IgZXh0ZW5kcyBFcnJvciB7XG4gIGNvbnN0cnVjdG9yKHJlYWRvbmx5IHByb2JsZW06IFByb2JsZW1EZXRhaWxzKSB7XG4gICAgc3VwZXIocHJvYmxlbS50aXRsZSk7XG4gICAgdGhpcy5uYW1lID0gJ1BlbmRpbmdDb21tYW5kRmFpbGVkRXJyb3InO1xuICB9XG59XG5cbmV4cG9ydCBjbGFzcyBRdWVyeUNhY2hlIHtcbiAgcHJpdmF0ZSByZWFkb25seSBuYW1lc3BhY2UgPSAnc2Vzc2lvbi1ydW50aW1lJztcblxuICBjb25zdHJ1Y3Rvcihwcml2YXRlIHJlYWRvbmx5IHF1ZXJ5Q2xpZW50OiBRdWVyeUNsaWVudCkge31cblxuICBzZXQ8VD4oa2V5OiBzdHJpbmcsIHZhbHVlOiBULCBlcG9jaDogbnVtYmVyKTogdm9pZCB7XG4gICAgdGhpcy5xdWVyeUNsaWVudC5zZXRRdWVyeURhdGEoW3RoaXMubmFtZXNwYWNlLCBrZXldLCB7IGVwb2NoLCB2YWx1ZSB9KTtcbiAgfVxuXG4gIGdldDxUPihrZXk6IHN0cmluZywgZXBvY2g/OiBudW1iZXIpOiBUIHwgdW5kZWZpbmVkIHtcbiAgICBjb25zdCBlbnRyeSA9IHRoaXMucXVlcnlDbGllbnQuZ2V0UXVlcnlEYXRhPHsgZXBvY2g6IG51bWJlcjsgdmFsdWU6IHVua25vd24gfT4oW3RoaXMubmFtZXNwYWNlLCBrZXldKTtcbiAgICBpZiAoZW50cnkgPT09IHVuZGVmaW5lZCB8fCAoZXBvY2ggIT09IHVuZGVmaW5lZCAmJiBlbnRyeS5lcG9jaCAhPT0gZXBvY2gpKSByZXR1cm4gdW5kZWZpbmVkO1xuICAgIHJldHVybiBlbnRyeS52YWx1ZSBhcyBUO1xuICB9XG5cbiAgY2xlYXIoKTogdm9pZCB7XG4gICAgdGhpcy5xdWVyeUNsaWVudC5jbGVhcigpO1xuICB9XG59XG5cbmV4cG9ydCBjbGFzcyBQZW5kaW5nQ29tbWFuZFN0b3JlIHtcbiAgcHJpdmF0ZSByZWFkb25seSBjb21tYW5kcyA9IG5ldyBNYXA8c3RyaW5nLCBQZW5kaW5nQ29tbWFuZD4oKTtcblxuICBhZGQoY29tbWFuZDogUGVuZGluZ0NvbW1hbmQpOiB2b2lkIHtcbiAgICB0aGlzLmNvbW1hbmRzLnNldChjb21tYW5kLmlkLCB7IC4uLmNvbW1hbmQgfSk7XG4gIH1cblxuICBnZXQoaWQ6IHN0cmluZyk6IFBlbmRpbmdDb21tYW5kIHwgdW5kZWZpbmVkIHtcbiAgICBjb25zdCBjb21tYW5kID0gdGhpcy5jb21tYW5kcy5nZXQoaWQpO1xuICAgIHJldHVybiBjb21tYW5kID09PSB1bmRlZmluZWQgPyB1bmRlZmluZWQgOiB7IC4uLmNvbW1hbmQgfTtcbiAgfVxuXG4gIGZpbmRCeUlkZW1wb3RlbmN5S2V5KGlkZW1wb3RlbmN5S2V5OiBzdHJpbmcpOiBQZW5kaW5nQ29tbWFuZCB8IHVuZGVmaW5lZCB7XG4gICAgY29uc3QgY29tbWFuZCA9IFsuLi50aGlzLmNvbW1hbmRzLnZhbHVlcygpXS5maW5kKChjYW5kaWRhdGUpID0+IGNhbmRpZGF0ZS5pZGVtcG90ZW5jeUtleSA9PT0gaWRlbXBvdGVuY3lLZXkpO1xuICAgIHJldHVybiBjb21tYW5kID09PSB1bmRlZmluZWQgPyB1bmRlZmluZWQgOiB7IC4uLmNvbW1hbmQgfTtcbiAgfVxuXG4gIHVwZGF0ZShpZDogc3RyaW5nLCBwYXRjaDogUGFydGlhbDxQZW5kaW5nQ29tbWFuZD4pOiBQZW5kaW5nQ29tbWFuZCB8IHVuZGVmaW5lZCB7XG4gICAgY29uc3QgY3VycmVudCA9IHRoaXMuY29tbWFuZHMuZ2V0KGlkKTtcbiAgICBpZiAoY3VycmVudCA9PT0gdW5kZWZpbmVkKSByZXR1cm4gdW5kZWZpbmVkO1xuICAgIGNvbnN0IHVwZGF0ZWQgPSB7IC4uLmN1cnJlbnQsIC4uLnBhdGNoIH07XG4gICAgdGhpcy5jb21tYW5kcy5zZXQoaWQsIHVwZGF0ZWQpO1xuICAgIHJldHVybiB7IC4uLnVwZGF0ZWQgfTtcbiAgfVxuXG4gIGxpc3QoKTogUGVuZGluZ0NvbW1hbmRbXSB7XG4gICAgcmV0dXJuIFsuLi50aGlzLmNvbW1hbmRzLnZhbHVlcygpXS5tYXAoKGNvbW1hbmQpID0+ICh7IC4uLmNvbW1hbmQgfSkpO1xuICB9XG5cbiAgY2xlYXIoKTogdm9pZCB7XG4gICAgdGhpcy5jb21tYW5kcy5jbGVhcigpO1xuICB9XG59XG5cbmNsYXNzIE1lbW9yeVNlbnNpdGl2ZVN0b3JlIHtcbiAgcHJpdmF0ZSByZWFkb25seSB2YWx1ZXMgPSBuZXcgTWFwPHN0cmluZywgc3RyaW5nPigpO1xuXG4gIHNldChrZXk6IHN0cmluZywgdmFsdWU6IHN0cmluZyk6IHZvaWQge1xuICAgIHRoaXMudmFsdWVzLnNldChrZXksIHZhbHVlKTtcbiAgfVxuXG4gIGdldChrZXk6IHN0cmluZyk6IHN0cmluZyB8IHVuZGVmaW5lZCB7XG4gICAgcmV0dXJuIHRoaXMudmFsdWVzLmdldChrZXkpO1xuICB9XG5cbiAgY2xlYXIoKTogdm9pZCB7XG4gICAgdGhpcy52YWx1ZXMuY2xlYXIoKTtcbiAgfVxufVxuXG5leHBvcnQgaW50ZXJmYWNlIFNlc3Npb25SdW50aW1lT3B0aW9ucyB7XG4gIHJlYWRvbmx5IG5vdz86ICgpID0+IG51bWJlcjtcbiAgcmVhZG9ubHkgcmVjb3ZlcnlXaW5kb3dNcz86IG51bWJlcjtcbiAgcmVhZG9ubHkgcmVxdWVzdFRpbWVvdXRNcz86IG51bWJlcjtcbiAgcmVhZG9ubHkgc2xlZXA/OiAobWlsbGlzZWNvbmRzOiBudW1iZXIpID0+IFByb21pc2U8dm9pZD47XG59XG5cbmV4cG9ydCB0eXBlIFNlc3Npb25TbmFwc2hvdExpc3RlbmVyID0gKHNuYXBzaG90OiBTZXNzaW9uU25hcHNob3QpID0+IHZvaWQ7XG5cbmV4cG9ydCBjbGFzcyBTZXNzaW9uUnVudGltZSB7XG4gIHJlYWRvbmx5IHF1ZXJ5Q2xpZW50OiBRdWVyeUNsaWVudDtcbiAgcmVhZG9ubHkgcXVlcnlDYWNoZTogUXVlcnlDYWNoZTtcbiAgcmVhZG9ubHkgcGVuZGluZ0NvbW1hbmRzID0gbmV3IFBlbmRpbmdDb21tYW5kU3RvcmUoKTtcblxuICBwcml2YXRlIHN0YXRlOiBTZXNzaW9uU25hcHNob3QgPSB7IHN0YXR1czogJ2Fub255bW91cycsIGVwb2NoOiAwIH07XG4gIHByaXZhdGUgaWRlbnRpdHlGaW5nZXJwcmludDogc3RyaW5nIHwgdW5kZWZpbmVkO1xuICBwcml2YXRlIHJlYWRvbmx5IHNlbnNpdGl2ZSA9IG5ldyBNZW1vcnlTZW5zaXRpdmVTdG9yZSgpO1xuICBwcml2YXRlIHJlYWRvbmx5IGFjdGl2ZVJlcXVlc3RzID0gbmV3IFNldDxBYm9ydENvbnRyb2xsZXI+KCk7XG4gIHByaXZhdGUgcmVhZG9ubHkgbm93OiAoKSA9PiBudW1iZXI7XG4gIHByaXZhdGUgcmVhZG9ubHkgcmVjb3ZlcnlXaW5kb3dNczogbnVtYmVyO1xuICBwcml2YXRlIHJlYWRvbmx5IHJlcXVlc3RUaW1lb3V0TXM6IG51bWJlcjtcbiAgcHJpdmF0ZSByZWFkb25seSBzbGVlcDogKG1pbGxpc2Vjb25kczogbnVtYmVyKSA9PiBQcm9taXNlPHZvaWQ+O1xuICBwcml2YXRlIHJlYWRvbmx5IGxpc3RlbmVycyA9IG5ldyBTZXQ8U2Vzc2lvblNuYXBzaG90TGlzdGVuZXI+KCk7XG5cbiAgY29uc3RydWN0b3IoXG4gICAgcHJpdmF0ZSByZWFkb25seSBhZGFwdGVyOiBDb250cmFjdEFkYXB0ZXIsXG4gICAgb3B0aW9uczogU2Vzc2lvblJ1bnRpbWVPcHRpb25zID0ge30sXG4gICkge1xuICAgIHRoaXMubm93ID0gb3B0aW9ucy5ub3cgPz8gKCgpID0+IERhdGUubm93KCkpO1xuICAgIHRoaXMucmVjb3ZlcnlXaW5kb3dNcyA9IG9wdGlvbnMucmVjb3ZlcnlXaW5kb3dNcyA/PyBERUZBVUxUX1JFQ09WRVJZX1dJTkRPV19NUztcbiAgICB0aGlzLnJlcXVlc3RUaW1lb3V0TXMgPSBvcHRpb25zLnJlcXVlc3RUaW1lb3V0TXMgPz8gMzBfMDAwO1xuICAgIHRoaXMuc2xlZXAgPSBvcHRpb25zLnNsZWVwID8/ICgobWlsbGlzZWNvbmRzKSA9PiBuZXcgUHJvbWlzZSgocmVzb2x2ZSkgPT4gc2V0VGltZW91dChyZXNvbHZlLCBtaWxsaXNlY29uZHMpKSk7XG4gICAgdGhpcy5xdWVyeUNsaWVudCA9IG5ldyBRdWVyeUNsaWVudCh7IGRlZmF1bHRPcHRpb25zOiB7IHF1ZXJpZXM6IHsgcmV0cnk6IGZhbHNlIH0gfSB9KTtcbiAgICB0aGlzLnF1ZXJ5Q2FjaGUgPSBuZXcgUXVlcnlDYWNoZSh0aGlzLnF1ZXJ5Q2xpZW50KTtcbiAgfVxuXG4gIGdldCBzbmFwc2hvdCgpOiBTZXNzaW9uU25hcHNob3Qge1xuICAgIGNvbnN0IHNuYXBzaG90OiBTZXNzaW9uU25hcHNob3QgPSB7IC4uLnRoaXMuc3RhdGUgfTtcbiAgICBjb25zdCBjc3JmVG9rZW4gPSB0aGlzLnNlbnNpdGl2ZS5nZXQoJ2NzcmZUb2tlbjp2MScpO1xuICAgIGlmIChjc3JmVG9rZW4pIHNuYXBzaG90LmNzcmZUb2tlbiA9IGNzcmZUb2tlbjtcbiAgICByZXR1cm4gc25hcHNob3Q7XG4gIH1cblxuICBzdWJzY3JpYmUobGlzdGVuZXI6IFNlc3Npb25TbmFwc2hvdExpc3RlbmVyKTogKCkgPT4gdm9pZCB7XG4gICAgdGhpcy5saXN0ZW5lcnMuYWRkKGxpc3RlbmVyKTtcbiAgICByZXR1cm4gKCkgPT4gdGhpcy5saXN0ZW5lcnMuZGVsZXRlKGxpc3RlbmVyKTtcbiAgfVxuXG4gIGFzeW5jIGJvb3RzdHJhcCgpOiBQcm9taXNlPFNlc3Npb25TbmFwc2hvdD4ge1xuICAgIGNvbnN0IG9wZXJhdGlvbkVwb2NoID0gdGhpcy5zdGF0ZS5lcG9jaDtcbiAgICBjb25zdCBjb250cm9sbGVyID0gdGhpcy50cmFja1JlcXVlc3QoKTtcbiAgICB0aGlzLnNldFN0YXRlKHsgc3RhdHVzOiAnYm9vdHN0cmFwcGluZycsIGVwb2NoOiBvcGVyYXRpb25FcG9jaCB9KTtcbiAgICB0cnkge1xuICAgICAgY29uc3QgcmVzcG9uc2UgPSBhd2FpdCB0aGlzLmFkYXB0ZXIuYm9vdHN0cmFwKGNvbnRyb2xsZXIuc2lnbmFsKTtcbiAgICAgIGlmICh0aGlzLnN0YXRlLmVwb2NoICE9PSBvcGVyYXRpb25FcG9jaCkgcmV0dXJuIHRoaXMuc25hcHNob3Q7XG4gICAgICBpZiAocmVzcG9uc2UuYXV0aGVudGljYXRlZCAmJiByZXNwb25zZS51c2VyICYmIHJlc3BvbnNlLmNzcmZUb2tlbikge1xuICAgICAgICB0aGlzLmFjdGl2YXRlU2Vzc2lvbihyZXNwb25zZS51c2VyLCByZXNwb25zZS5pZGVudGl0eSwgcmVzcG9uc2UuY3NyZlRva2VuKTtcbiAgICAgIH0gZWxzZSB7XG4gICAgICAgIHRoaXMudHJhbnNpdGlvblRvQW5vbnltb3VzKCk7XG4gICAgICB9XG4gICAgfSBjYXRjaCAoZXJyb3IpIHtcbiAgICAgIGlmICh0aGlzLnN0YXRlLmVwb2NoICE9PSBvcGVyYXRpb25FcG9jaCkgcmV0dXJuIHRoaXMuc25hcHNob3Q7XG4gICAgICB0aGlzLnNldFN0YXRlKHsgc3RhdHVzOiAnZXJyb3InLCBlcG9jaDogdGhpcy5zdGF0ZS5lcG9jaCwgcHJvYmxlbTogdG9Qcm9ibGVtKGVycm9yKSB9KTtcbiAgICB9IGZpbmFsbHkge1xuICAgICAgdGhpcy5hY3RpdmVSZXF1ZXN0cy5kZWxldGUoY29udHJvbGxlcik7XG4gICAgfVxuICAgIHJldHVybiB0aGlzLnNuYXBzaG90O1xuICB9XG5cbiAgYXN5bmMgbG9naW4oaW5wdXQ6IExvZ2luSW5wdXQpOiBQcm9taXNlPFNlc3Npb25TbmFwc2hvdD4ge1xuICAgIGNvbnN0IG9wZXJhdGlvbkVwb2NoID0gdGhpcy5zdGF0ZS5lcG9jaDtcbiAgICBjb25zdCBwcmV2aW91c1N0YXRlID0gdGhpcy5zdGF0ZTtcbiAgICBjb25zdCBjb250cm9sbGVyID0gdGhpcy50cmFja1JlcXVlc3QoKTtcbiAgICB0aGlzLnNldFN0YXRlKHsgc3RhdHVzOiAnYm9vdHN0cmFwcGluZycsIGVwb2NoOiBvcGVyYXRpb25FcG9jaCB9KTtcbiAgICB0cnkge1xuICAgICAgY29uc3QgY3JlZGVudGlhbHMgPSBhd2FpdCB0aGlzLmFkYXB0ZXIubG9naW4oaW5wdXQsIGNvbnRyb2xsZXIuc2lnbmFsKTtcbiAgICAgIGlmICh0aGlzLnN0YXRlLmVwb2NoICE9PSBvcGVyYXRpb25FcG9jaCkgcmV0dXJuIHRoaXMuc25hcHNob3Q7XG4gICAgICB0aGlzLmFjdGl2YXRlU2Vzc2lvbihjcmVkZW50aWFscy51c2VyLCBjcmVkZW50aWFscy5pZGVudGl0eSwgY3JlZGVudGlhbHMuY3NyZlRva2VuKTtcbiAgICB9IGNhdGNoIChlcnJvcikge1xuICAgICAgaWYgKHRoaXMuc3RhdGUuZXBvY2ggIT09IG9wZXJhdGlvbkVwb2NoKSByZXR1cm4gdGhpcy5zbmFwc2hvdDtcbiAgICAgIGlmIChwcmV2aW91c1N0YXRlLnN0YXR1cyA9PT0gJ2F1dGhlbnRpY2F0ZWQnICYmIHRoaXMuaWRlbnRpdHlGaW5nZXJwcmludCAhPT0gdW5kZWZpbmVkKSB7XG4gICAgICAgIHRoaXMuc2V0U3RhdGUocHJldmlvdXNTdGF0ZSk7XG4gICAgICB9IGVsc2Uge1xuICAgICAgICB0aGlzLnNldFN0YXRlKHsgc3RhdHVzOiAnZXJyb3InLCBlcG9jaDogdGhpcy5zdGF0ZS5lcG9jaCwgcHJvYmxlbTogdG9Qcm9ibGVtKGVycm9yKSB9KTtcbiAgICAgIH1cbiAgICB9IGZpbmFsbHkge1xuICAgICAgdGhpcy5hY3RpdmVSZXF1ZXN0cy5kZWxldGUoY29udHJvbGxlcik7XG4gICAgfVxuICAgIHJldHVybiB0aGlzLnNuYXBzaG90O1xuICB9XG5cbiAgYXN5bmMgbG9nb3V0KCk6IFByb21pc2U8U2Vzc2lvblNuYXBzaG90PiB7XG4gICAgY29uc3Qgb3BlcmF0aW9uRXBvY2ggPSB0aGlzLnN0YXRlLmVwb2NoO1xuICAgIGNvbnN0IGNvbnRyb2xsZXIgPSB0aGlzLnRyYWNrUmVxdWVzdCgpO1xuICAgIHRoaXMuc2V0U3RhdGUoeyBzdGF0dXM6ICdsb2dnaW5nLW91dCcsIGVwb2NoOiBvcGVyYXRpb25FcG9jaCB9KTtcbiAgICBsZXQgZmFpbHVyZTogdW5rbm93bjtcbiAgICB0cnkge1xuICAgICAgYXdhaXQgdGhpcy5hZGFwdGVyLmxvZ291dChjb250cm9sbGVyLnNpZ25hbCwgdGhpcy5zZW5zaXRpdmUuZ2V0KCdjc3JmVG9rZW46djEnKSk7XG4gICAgfSBjYXRjaCAoZXJyb3IpIHtcbiAgICAgIGZhaWx1cmUgPSBlcnJvcjtcbiAgICB9IGZpbmFsbHkge1xuICAgICAgaWYgKHRoaXMuc3RhdGUuZXBvY2ggPT09IG9wZXJhdGlvbkVwb2NoKSB0aGlzLnRyYW5zaXRpb25Ub0Fub255bW91cygpO1xuICAgICAgdGhpcy5hY3RpdmVSZXF1ZXN0cy5kZWxldGUoY29udHJvbGxlcik7XG4gICAgfVxuICAgIGlmIChmYWlsdXJlICYmIHRoaXMuc3RhdGUuZXBvY2ggPT09IG9wZXJhdGlvbkVwb2NoKSB0aHJvdyBmYWlsdXJlO1xuICAgIHJldHVybiB0aGlzLnNuYXBzaG90O1xuICB9XG5cbiAgYXN5bmMgcm90YXRlQ3NyZigpOiBQcm9taXNlPFNlc3Npb25TbmFwc2hvdD4ge1xuICAgIGNvbnN0IG9wZXJhdGlvbkVwb2NoID0gdGhpcy5zdGF0ZS5lcG9jaDtcbiAgICBjb25zdCBjb250cm9sbGVyID0gdGhpcy50cmFja1JlcXVlc3QoKTtcbiAgICB0cnkge1xuICAgICAgcmV0dXJuIGF3YWl0IHRoaXMucm90YXRlQ3NyZldpdGhEZWFkbGluZShcbiAgICAgICAgb3BlcmF0aW9uRXBvY2gsXG4gICAgICAgIGNvbnRyb2xsZXIuc2lnbmFsLFxuICAgICAgICBEYXRlLm5vdygpICsgdGhpcy5yZXF1ZXN0VGltZW91dE1zLFxuICAgICAgICAndjEnLFxuICAgICAgKTtcbiAgICB9IGZpbmFsbHkge1xuICAgICAgdGhpcy5hY3RpdmVSZXF1ZXN0cy5kZWxldGUoY29udHJvbGxlcik7XG4gICAgfVxuICB9XG5cbiAgYXN5bmMgcm90YXRlQ3NyZlYyKCk6IFByb21pc2U8U2Vzc2lvblNuYXBzaG90PiB7XG4gICAgY29uc3Qgb3BlcmF0aW9uRXBvY2ggPSB0aGlzLnN0YXRlLmVwb2NoO1xuICAgIGNvbnN0IGNvbnRyb2xsZXIgPSB0aGlzLnRyYWNrUmVxdWVzdCgpO1xuICAgIHRyeSB7XG4gICAgICByZXR1cm4gYXdhaXQgdGhpcy5yb3RhdGVDc3JmV2l0aERlYWRsaW5lKFxuICAgICAgICBvcGVyYXRpb25FcG9jaCxcbiAgICAgICAgY29udHJvbGxlci5zaWduYWwsXG4gICAgICAgIERhdGUubm93KCkgKyB0aGlzLnJlcXVlc3RUaW1lb3V0TXMsXG4gICAgICAgICd2MicsXG4gICAgICApO1xuICAgIH0gZmluYWxseSB7XG4gICAgICB0aGlzLmFjdGl2ZVJlcXVlc3RzLmRlbGV0ZShjb250cm9sbGVyKTtcbiAgICB9XG4gIH1cblxuICBhc3luYyByZXF1ZXN0PFQ+KHJlcXVlc3Q6IEFwaVJlcXVlc3QpOiBQcm9taXNlPEh0dHBSZXNwb25zZTxUPj4ge1xuICAgIGNvbnN0IGVwb2NoID0gdGhpcy5zdGF0ZS5lcG9jaDtcbiAgICBjb25zdCBjb250cm9sbGVyID0gdGhpcy50cmFja1JlcXVlc3QoKTtcbiAgICBjb25zdCBkZWFkbGluZSA9IERhdGUubm93KCkgKyB0aGlzLnJlcXVlc3RUaW1lb3V0TXM7XG4gICAgbGV0IHRpbWVkT3V0ID0gZmFsc2U7XG4gICAgY29uc3QgdGltZW91dElkID0gc2V0VGltZW91dCgoKSA9PiB7XG4gICAgICB0aW1lZE91dCA9IHRydWU7XG4gICAgICBjb250cm9sbGVyLmFib3J0KCk7XG4gICAgfSwgdGhpcy5yZXF1ZXN0VGltZW91dE1zKTtcbiAgICBsZXQgY3NyZlJlcGxheVVzZWQgPSBmYWxzZTtcbiAgICB0cnkge1xuICAgICAgd2hpbGUgKHRydWUpIHtcbiAgICAgICAgdHJ5IHtcbiAgICAgICAgICBjb25zdCBhcGlWZXJzaW9uID0gcmVxdWVzdC5hcGlWZXJzaW9uID8/ICd2MSc7XG4gICAgICAgICAgY29uc3QgcmVxdWlyZXNDc3JmID0gcmVxdWVzdC5yZXF1aXJlc0NzcmYgPz8gTVVUQVRJTkdfTUVUSE9EUy5oYXMocmVxdWVzdC5tZXRob2QudG9VcHBlckNhc2UoKSk7XG4gICAgICAgICAgaWYgKGFwaVZlcnNpb24gPT09ICd2MicgJiYgcmVxdWlyZXNDc3JmICYmIHRoaXMuc2Vuc2l0aXZlLmdldCgnY3NyZlRva2VuOnYyJykgPT09IHVuZGVmaW5lZCkge1xuICAgICAgICAgICAgYXdhaXQgdGhpcy5yb3RhdGVDc3JmV2l0aERlYWRsaW5lKGVwb2NoLCBjb250cm9sbGVyLnNpZ25hbCwgZGVhZGxpbmUsICd2MicpO1xuICAgICAgICAgIH1cbiAgICAgICAgICBjb25zdCBwcmVwYXJlZCA9IHRoaXMucHJlcGFyZVJlcXVlc3QocmVxdWVzdCk7XG4gICAgICAgICAgY29uc3QgcmVzcG9uc2UgPSBhd2FpdCB0aGlzLmFkYXB0ZXIucmVxdWVzdChwcmVwYXJlZCwgY29udHJvbGxlci5zaWduYWwpO1xuICAgICAgICAgIGlmICh0aW1lZE91dCkgdGhyb3cgbmV3IFJlcXVlc3RUaW1lb3V0RXJyb3IoKTtcbiAgICAgICAgICBpZiAodGhpcy5zdGF0ZS5lcG9jaCAhPT0gZXBvY2gpIHRocm93IG5ldyBTZXNzaW9uRXBvY2hDaGFuZ2VkRXJyb3IoKTtcbiAgICAgICAgICByZXR1cm4gcmVzcG9uc2UgYXMgSHR0cFJlc3BvbnNlPFQ+O1xuICAgICAgICB9IGNhdGNoIChlcnJvcikge1xuICAgICAgICAgIGlmICh0aW1lZE91dCkgdGhyb3cgbmV3IFJlcXVlc3RUaW1lb3V0RXJyb3IoKTtcbiAgICAgICAgICBpZiAodGhpcy5zdGF0ZS5lcG9jaCAhPT0gZXBvY2gpIHRocm93IG5ldyBTZXNzaW9uRXBvY2hDaGFuZ2VkRXJyb3IoKTtcbiAgICAgICAgICBpZiAoaXNTZXNzaW9uSW52YWxpZGF0aW9uKGVycm9yKSAmJiB0aGlzLnN0YXRlLnN0YXR1cyA9PT0gJ2F1dGhlbnRpY2F0ZWQnKSB7XG4gICAgICAgICAgICB0aGlzLnRyYW5zaXRpb25Ub0Fub255bW91cygpO1xuICAgICAgICAgICAgdGhyb3cgZXJyb3I7XG4gICAgICAgICAgfVxuICAgICAgICAgIGlmICghY3NyZlJlcGxheVVzZWQgJiYgaXNDc3JmRmFpbHVyZShlcnJvcikpIHtcbiAgICAgICAgICAgIGNzcmZSZXBsYXlVc2VkID0gdHJ1ZTtcbiAgICAgICAgICAgIGF3YWl0IHRoaXMucm90YXRlQ3NyZldpdGhEZWFkbGluZShlcG9jaCwgY29udHJvbGxlci5zaWduYWwsIGRlYWRsaW5lLCByZXF1ZXN0LmFwaVZlcnNpb24gPz8gJ3YxJyk7XG4gICAgICAgICAgICBjb250aW51ZTtcbiAgICAgICAgICB9XG4gICAgICAgICAgdGhyb3cgZXJyb3I7XG4gICAgICAgIH1cbiAgICAgIH1cbiAgICB9IGZpbmFsbHkge1xuICAgICAgY2xlYXJUaW1lb3V0KHRpbWVvdXRJZCk7XG4gICAgICB0aGlzLmFjdGl2ZVJlcXVlc3RzLmRlbGV0ZShjb250cm9sbGVyKTtcbiAgICB9XG4gIH1cblxuICBhc3luYyBxdWVyeTxUPihrZXk6IHN0cmluZywgcmVxdWVzdDogQXBpUmVxdWVzdCk6IFByb21pc2U8VD4ge1xuICAgIGNvbnN0IGVwb2NoID0gdGhpcy5zdGF0ZS5lcG9jaDtcbiAgICBjb25zdCByZXNwb25zZSA9IGF3YWl0IHRoaXMucmVxdWVzdDxUPihyZXF1ZXN0KTtcbiAgICBpZiAodGhpcy5zdGF0ZS5lcG9jaCAhPT0gZXBvY2gpIHRocm93IG5ldyBTZXNzaW9uRXBvY2hDaGFuZ2VkRXJyb3IoKTtcbiAgICB0aGlzLnF1ZXJ5Q2FjaGUuc2V0KGtleSwgcmVzcG9uc2UuZGF0YSwgZXBvY2gpO1xuICAgIHJldHVybiByZXNwb25zZS5kYXRhO1xuICB9XG5cbiAgYXN5bmMgZXhlY3V0ZUNvbW1hbmQocmVxdWVzdDogQXBpUmVxdWVzdCk6IFByb21pc2U8Q29tbWFuZEV4ZWN1dGlvblJlc3BvbnNlPHVua25vd24+PiB7XG4gICAgaWYgKHJlcXVlc3Qub3BlcmF0aW9uSWQgPT09IHVuZGVmaW5lZCkgdGhyb3cgbmV3IEVycm9yKCdvcGVyYXRpb25JZCBpcyByZXF1aXJlZCBmb3IgY29tbWFuZCBleGVjdXRpb24uJyk7XG4gICAgY29uc3QgaWRlbXBvdGVuY3lLZXkgPSByZXF1ZXN0LmlkZW1wb3RlbmN5S2V5ID8/IGNyZWF0ZUlkZW1wb3RlbmN5S2V5KCk7XG4gICAgY29uc3QgY29tbWFuZDogUGVuZGluZ0NvbW1hbmQgPSB7XG4gICAgICBpZDogY3JlYXRlUmVxdWVzdElkKCksXG4gICAgICBpZGVtcG90ZW5jeUtleSxcbiAgICAgIHNlc3Npb25FcG9jaDogdGhpcy5zdGF0ZS5lcG9jaCxcbiAgICAgIHN0YXR1czogJ2luLWZsaWdodCcsXG4gICAgICBzdGF0ZTogJ3N1Ym1pdHRpbmcnLFxuICAgICAgLi4uKHJlcXVlc3Qub3BlcmF0aW9uSWQgPT09IHVuZGVmaW5lZCA/IHt9IDogeyBvcGVyYXRpb25JZDogcmVxdWVzdC5vcGVyYXRpb25JZCB9KSxcbiAgICAgIC4uLihyZXF1ZXN0LmFwaVZlcnNpb24gPT09IHVuZGVmaW5lZCA/IHt9IDogeyBhcGlWZXJzaW9uOiByZXF1ZXN0LmFwaVZlcnNpb24gfSksXG4gICAgICBtZXRob2Q6IHJlcXVlc3QubWV0aG9kLFxuICAgICAgaHJlZjogcmVxdWVzdC5ocmVmLFxuICAgICAgLi4uKHJlcXVlc3QuYm9keSA9PT0gdW5kZWZpbmVkID8ge30gOiB7IGNhbm9uaWNhbEJvZHk6IGNhbm9uaWNhbEJvZHkocmVxdWVzdC5ib2R5KSB9KSxcbiAgICAgIC4uLihyZXF1ZXN0LmV0YWcgPT09IHVuZGVmaW5lZCA/IHt9IDogeyBldGFnOiByZXF1ZXN0LmV0YWcgfSksXG4gICAgICBjcmVhdGVkQXQ6IHRoaXMubm93KCksXG4gICAgICByZWNvdmVyeURlYWRsaW5lOiB0aGlzLm5vdygpICsgdGhpcy5yZWNvdmVyeVdpbmRvd01zLFxuICAgIH07XG4gICAgdGhpcy5wZW5kaW5nQ29tbWFuZHMuYWRkKGNvbW1hbmQpO1xuICAgIHRyeSB7XG4gICAgICBjb25zdCByZXNwb25zZSA9IGF3YWl0IHRoaXMucmVxdWVzdCh7IC4uLnJlcXVlc3QsIGlkZW1wb3RlbmN5S2V5IH0pO1xuICAgICAgY29uc3QgcmVxdWVzdElkID0gcmVzcG9uc2UuaGVhZGVyc1snWC1SZXF1ZXN0LUlEJ10gPz8gcmVzcG9uc2UuaGVhZGVyc1snWC1SZXF1ZXN0LUlkJ107XG4gICAgICB0aGlzLnBlbmRpbmdDb21tYW5kcy51cGRhdGUoY29tbWFuZC5pZCwge1xuICAgICAgICAuLi4ocmVxdWVzdElkID09PSB1bmRlZmluZWQgPyB7fSA6IHsgcmVxdWVzdElkIH0pLFxuICAgICAgICBzdGF0dXM6IHJlc3BvbnNlLnN0YXR1cyA9PT0gMjAyID8gJ2luLWZsaWdodCcgOiAnc3VjY2VlZGVkJyxcbiAgICAgICAgc3RhdGU6IHJlc3BvbnNlLnN0YXR1cyA9PT0gMjAyID8gJ3F1ZXJ5aW5nLXN0YXR1cycgOiAnc3VjY2VlZGVkJyxcbiAgICAgIH0pO1xuICAgICAgcmV0dXJuIHsgLi4ucmVzcG9uc2UsIGNvbW1hbmRJZDogY29tbWFuZC5pZCB9O1xuICAgIH0gY2F0Y2ggKGVycm9yKSB7XG4gICAgICBpZiAodGhpcy5zdGF0ZS5lcG9jaCAhPT0gY29tbWFuZC5zZXNzaW9uRXBvY2gpIHRocm93IG5ldyBTZXNzaW9uRXBvY2hDaGFuZ2VkRXJyb3IoKTtcbiAgICAgIGNvbnN0IHByb2JsZW0gPSB0b1Byb2JsZW0oZXJyb3IpO1xuICAgICAgaWYgKGlzUmVzdWx0VW5rbm93bkZhaWx1cmUoZXJyb3IsIHByb2JsZW0pKSB7XG4gICAgICAgIHRoaXMucGVuZGluZ0NvbW1hbmRzLnVwZGF0ZShjb21tYW5kLmlkLCB7XG4gICAgICAgICAgc3RhdHVzOiAnaW4tZmxpZ2h0JyxcbiAgICAgICAgICBzdGF0ZTogJ3Jlc3VsdC11bmtub3duJyxcbiAgICAgICAgICBwcm9ibGVtLFxuICAgICAgICB9KTtcbiAgICAgIH0gZWxzZSB7XG4gICAgICAgIHRoaXMucGVuZGluZ0NvbW1hbmRzLnVwZGF0ZShjb21tYW5kLmlkLCB7XG4gICAgICAgICAgc3RhdHVzOiAnZmFpbGVkJyxcbiAgICAgICAgICBzdGF0ZTogJ2ZhaWxlZC1zdGFibGUnLFxuICAgICAgICAgIHByb2JsZW0sXG4gICAgICAgIH0pO1xuICAgICAgfVxuICAgICAgdGhyb3cgZXJyb3I7XG4gICAgfVxuICB9XG5cbiAgYXN5bmMgcmVjb3ZlclBlbmRpbmdDb21tYW5kKGNvbW1hbmRJZDogc3RyaW5nKTogUHJvbWlzZTxIdHRwUmVzcG9uc2U8dW5rbm93bj4+IHtcbiAgICBjb25zdCBzdG9yZWQgPSB0aGlzLnBlbmRpbmdDb21tYW5kcy5nZXQoY29tbWFuZElkKTtcbiAgICBpZiAoc3RvcmVkID09PSB1bmRlZmluZWQpIHRocm93IG5ldyBQZW5kaW5nQ29tbWFuZE5vdEZvdW5kRXJyb3IoY29tbWFuZElkKTtcbiAgICBpZiAoc3RvcmVkLnN0YXR1cyA9PT0gJ2ZhaWxlZCcgJiYgc3RvcmVkLnByb2JsZW0gIT09IHVuZGVmaW5lZCkge1xuICAgICAgdGhyb3cgbmV3IFBlbmRpbmdDb21tYW5kRmFpbGVkRXJyb3Ioc3RvcmVkLnByb2JsZW0pO1xuICAgIH1cbiAgICBpZiAoc3RvcmVkLnNlc3Npb25FcG9jaCAhPT0gdGhpcy5zdGF0ZS5lcG9jaCkgdGhyb3cgbmV3IFNlc3Npb25FcG9jaENoYW5nZWRFcnJvcigpO1xuICAgIGlmIChzdG9yZWQucmVjb3ZlcnlEZWFkbGluZSAhPT0gdW5kZWZpbmVkICYmIHRoaXMubm93KCkgPiBzdG9yZWQucmVjb3ZlcnlEZWFkbGluZSkge1xuICAgICAgdGhpcy5tYXJrUmVjb3ZlcnlXaW5kb3dFeHBpcmVkKGNvbW1hbmRJZCk7XG4gICAgICB0aHJvdyBuZXcgUGVuZGluZ0NvbW1hbmRSZWNvdmVyeUVycm9yKCdUaGUgcGVuZGluZyBjb21tYW5kIHJlY292ZXJ5IHdpbmRvdyBoYXMgZXhwaXJlZC4nKTtcbiAgICB9XG4gICAgaWYgKHN0b3JlZC5vcGVyYXRpb25JZCA9PT0gdW5kZWZpbmVkIHx8IHN0b3JlZC5ocmVmID09PSB1bmRlZmluZWQgfHwgc3RvcmVkLm1ldGhvZCA9PT0gdW5kZWZpbmVkKSB7XG4gICAgICB0aHJvdyBuZXcgUGVuZGluZ0NvbW1hbmRSZWNvdmVyeUVycm9yKCdUaGUgcGVuZGluZyBjb21tYW5kIHNuYXBzaG90IGlzIGluY29tcGxldGUuJyk7XG4gICAgfVxuXG4gICAgdGhpcy5wZW5kaW5nQ29tbWFuZHMudXBkYXRlKGNvbW1hbmRJZCwgeyBzdGF0dXM6ICdpbi1mbGlnaHQnLCBzdGF0ZTogJ3F1ZXJ5aW5nLXN0YXR1cycgfSk7XG4gICAgdHJ5IHtcbiAgICAgIHdoaWxlICh0cnVlKSB7XG4gICAgICAgIGNvbnN0IHN0YXR1c1Jlc3BvbnNlID0gYXdhaXQgdGhpcy5yZXF1ZXN0KHtcbiAgICAgICAgICBtZXRob2Q6ICdHRVQnLFxuICAgICAgICAgIGFwaVZlcnNpb246IHN0b3JlZC5hcGlWZXJzaW9uID8/ICd2MScsXG4gICAgICAgICAgaHJlZjogc3RvcmVkLmFwaVZlcnNpb24gPT09ICd2MicgPyAnL2FwaS92Mi9jb21tYW5kcy9zdGF0dXMnIDogJy9hcGkvdjEvY29tbWFuZHMvc3RhdHVzJyxcbiAgICAgICAgICBvcGVyYXRpb25JZDogc3RvcmVkLmFwaVZlcnNpb24gPT09ICd2MicgPyAnZ2V0Q29tbWFuZFN0YXR1c1YyJyA6ICdnZXRDb21tYW5kU3RhdHVzJyxcbiAgICAgICAgICBpZGVtcG90ZW5jeUtleTogc3RvcmVkLmlkZW1wb3RlbmN5S2V5LFxuICAgICAgICAgIHJlcXVpcmVzQ3NyZjogZmFsc2UsXG4gICAgICAgICAgaGVhZGVyczogeyAnWC1Db21tYW5kLU9wZXJhdGlvbic6IHN0b3JlZC5vcGVyYXRpb25JZCB9LFxuICAgICAgICB9KTtcbiAgICAgICAgY29uc3Qgc3RhdHVzID0gcGFyc2VDb21tYW5kU3RhdHVzKHN0YXR1c1Jlc3BvbnNlLmRhdGEsIHN0b3JlZC5vcGVyYXRpb25JZCk7XG4gICAgICAgIGlmIChzdGF0dXMuc3RhdGUgPT09ICdJTl9QUk9HUkVTUycpIHtcbiAgICAgICAgICB0aGlzLnBlbmRpbmdDb21tYW5kcy51cGRhdGUoY29tbWFuZElkLCB7IHN0YXRlOiAnaW4tcHJvZ3Jlc3MnIH0pO1xuICAgICAgICAgIGNvbnN0IGRlbGF5ID0gc3RhdHVzLnJldHJ5QWZ0ZXJNcyA+IDAgPyBzdGF0dXMucmV0cnlBZnRlck1zIDogcGFyc2VSZXRyeUFmdGVyKHN0YXR1c1Jlc3BvbnNlLmhlYWRlcnMpO1xuICAgICAgICAgIGlmICh0aGlzLm5vdygpICsgZGVsYXkgPiAoc3RvcmVkLnJlY292ZXJ5RGVhZGxpbmUgPz8gdGhpcy5ub3coKSkpIHtcbiAgICAgICAgICAgIHRoaXMubWFya1JlY292ZXJ5V2luZG93RXhwaXJlZChjb21tYW5kSWQpO1xuICAgICAgICAgICAgdGhyb3cgbmV3IFBlbmRpbmdDb21tYW5kUmVjb3ZlcnlFcnJvcignVGhlIHBlbmRpbmcgY29tbWFuZCByZWNvdmVyeSB3aW5kb3cgaGFzIGV4cGlyZWQuJyk7XG4gICAgICAgICAgfVxuICAgICAgICAgIGF3YWl0IHRoaXMuc2xlZXAoZGVsYXkpO1xuICAgICAgICAgIGNvbnRpbnVlO1xuICAgICAgICB9XG4gICAgICAgIGlmIChzdGF0dXMuc3RhdGUgPT09ICdSRUNPVkVSWV9SRVFVSVJFRCcpIHtcbiAgICAgICAgICByZXR1cm4gdGhpcy5yZXBsYXlQZW5kaW5nQ29tbWFuZChzdG9yZWQpO1xuICAgICAgICB9XG4gICAgICAgIGlmIChzdGF0dXMuc3RhdGUgPT09ICdGQUlMRUQnKSB7XG4gICAgICAgICAgY29uc3QgcHJvYmxlbSA9IHRvUHJvYmxlbShzdGF0dXMucHJvYmxlbSk7XG4gICAgICAgICAgdGhpcy5wZW5kaW5nQ29tbWFuZHMudXBkYXRlKGNvbW1hbmRJZCwgeyBzdGF0dXM6ICdmYWlsZWQnLCBzdGF0ZTogJ2ZhaWxlZC1zdGFibGUnLCBwcm9ibGVtIH0pO1xuICAgICAgICAgIHRocm93IG5ldyBQZW5kaW5nQ29tbWFuZEZhaWxlZEVycm9yKHByb2JsZW0pO1xuICAgICAgICB9XG4gICAgICAgIGNvbnN0IGhyZWYgPSBzdGF0dXMucmVzb3VyY2U/LmhyZWYgPz8gc3RhdHVzLnJlc3VsdEhyZWY7XG4gICAgICAgIGlmIChocmVmID09PSBudWxsIHx8IGhyZWYgPT09IHVuZGVmaW5lZCkge1xuICAgICAgICAgIHRocm93IG5ldyBQZW5kaW5nQ29tbWFuZFJlY292ZXJ5RXJyb3IoJ1RoZSBjb21tYW5kIHN1Y2NlZWRlZCB3aXRob3V0IGFuIGF1dGhvcml0YXRpdmUgcmVzb3VyY2UgcmVmZXJlbmNlLicpO1xuICAgICAgICB9XG4gICAgICAgIGNvbnN0IGF1dGhvcml0YXRpdmVSZXF1ZXN0ID0gc3RvcmVkLmFwaVZlcnNpb24gPT09ICd2MidcbiAgICAgICAgICA/IHJlc29sdmVWMkF1dGhvcml0YXRpdmVSZXF1ZXN0KGhyZWYpXG4gICAgICAgICAgOiB7IG1ldGhvZDogJ0dFVCcsIGFwaVZlcnNpb246ICd2MScgYXMgY29uc3QsIGhyZWYsIHJlcXVpcmVzQ3NyZjogZmFsc2UgfTtcbiAgICAgICAgY29uc3QgYXV0aG9yaXRhdGl2ZSA9IGF3YWl0IHRoaXMucmVxdWVzdChhdXRob3JpdGF0aXZlUmVxdWVzdCk7XG4gICAgICAgIHRoaXMucGVuZGluZ0NvbW1hbmRzLnVwZGF0ZShjb21tYW5kSWQsIHsgc3RhdHVzOiAnc3VjY2VlZGVkJywgc3RhdGU6ICdzdWNjZWVkZWQnIH0pO1xuICAgICAgICByZXR1cm4gYXV0aG9yaXRhdGl2ZTtcbiAgICAgIH1cbiAgICB9IGNhdGNoIChlcnJvcikge1xuICAgICAgY29uc3QgcHJvYmxlbSA9IHRvUHJvYmxlbShlcnJvcik7XG4gICAgICBpZiAocHJvYmxlbS5zdGF0dXMgPT09IDQwNCAmJiBwcm9ibGVtLmNvZGUgPT09ICdDT01NQU5EX05PVF9GT1VORCcpIHtcbiAgICAgICAgY29uc3QgY3VycmVudCA9IHRoaXMucGVuZGluZ0NvbW1hbmRzLmdldChjb21tYW5kSWQpO1xuICAgICAgICBpZiAoY3VycmVudD8ucmVjb3ZlcnlBdHRlbXB0cyA9PT0gMCB8fCBjdXJyZW50Py5yZWNvdmVyeUF0dGVtcHRzID09PSB1bmRlZmluZWQpIHtcbiAgICAgICAgICB0aGlzLnBlbmRpbmdDb21tYW5kcy51cGRhdGUoY29tbWFuZElkLCB7XG4gICAgICAgICAgICBzdGF0ZTogJ2NvbW1hbmQtbm90LWZvdW5kJyxcbiAgICAgICAgICAgIHJlY292ZXJ5QXR0ZW1wdHM6IChjdXJyZW50Py5yZWNvdmVyeUF0dGVtcHRzID8/IDApICsgMSxcbiAgICAgICAgICB9KTtcbiAgICAgICAgICByZXR1cm4gdGhpcy5yZXBsYXlQZW5kaW5nQ29tbWFuZCh7IC4uLnN0b3JlZCwgcmVjb3ZlcnlBdHRlbXB0czogMSB9KTtcbiAgICAgICAgfVxuICAgICAgfVxuICAgICAgaWYgKHRoaXMuc3RhdGUuZXBvY2ggIT09IHN0b3JlZC5zZXNzaW9uRXBvY2gpIHRocm93IG5ldyBTZXNzaW9uRXBvY2hDaGFuZ2VkRXJyb3IoKTtcbiAgICAgIGNvbnN0IGN1cnJlbnQgPSB0aGlzLnBlbmRpbmdDb21tYW5kcy5nZXQoY29tbWFuZElkKTtcbiAgICAgIGlmIChcbiAgICAgICAgZXJyb3IgaW5zdGFuY2VvZiBQZW5kaW5nQ29tbWFuZFJlY292ZXJ5RXJyb3JcbiAgICAgICAgJiYgY3VycmVudD8uc3RhdHVzID09PSAnZmFpbGVkJ1xuICAgICAgICAmJiBjdXJyZW50LnN0YXRlID09PSAnZmFpbGVkLXN0YWJsZSdcbiAgICAgICAgJiYgY3VycmVudC5wcm9ibGVtPy5jb2RlID09PSAnUkVDT1ZFUllfV0lORE9XX0VYUElSRUQnXG4gICAgICApIHtcbiAgICAgICAgdGhyb3cgZXJyb3I7XG4gICAgICB9XG4gICAgICB0aGlzLnBlbmRpbmdDb21tYW5kcy51cGRhdGUoY29tbWFuZElkLCB7XG4gICAgICAgIHN0YXR1czogaXNSZXN1bHRVbmtub3duRmFpbHVyZShlcnJvciwgcHJvYmxlbSkgPyAnaW4tZmxpZ2h0JyA6ICdmYWlsZWQnLFxuICAgICAgICBzdGF0ZTogaXNSZXN1bHRVbmtub3duRmFpbHVyZShlcnJvciwgcHJvYmxlbSkgPyAncmVzdWx0LXVua25vd24nIDogJ2ZhaWxlZC1zdGFibGUnLFxuICAgICAgICBwcm9ibGVtLFxuICAgICAgfSk7XG4gICAgICB0aHJvdyBlcnJvcjtcbiAgICB9XG4gIH1cblxuICBwcml2YXRlIGFzeW5jIHJlcGxheVBlbmRpbmdDb21tYW5kKGNvbW1hbmQ6IFBlbmRpbmdDb21tYW5kKTogUHJvbWlzZTxIdHRwUmVzcG9uc2U8dW5rbm93bj4+IHtcbiAgICBpZiAoY29tbWFuZC5yZWNvdmVyeURlYWRsaW5lICE9PSB1bmRlZmluZWQgJiYgdGhpcy5ub3coKSA+IGNvbW1hbmQucmVjb3ZlcnlEZWFkbGluZSkge1xuICAgICAgdGhpcy5tYXJrUmVjb3ZlcnlXaW5kb3dFeHBpcmVkKGNvbW1hbmQuaWQpO1xuICAgICAgdGhyb3cgbmV3IFBlbmRpbmdDb21tYW5kUmVjb3ZlcnlFcnJvcignVGhlIHBlbmRpbmcgY29tbWFuZCByZWNvdmVyeSB3aW5kb3cgaGFzIGV4cGlyZWQuJyk7XG4gICAgfVxuICAgIGlmIChjb21tYW5kLmhyZWYgPT09IHVuZGVmaW5lZCB8fCBjb21tYW5kLm1ldGhvZCA9PT0gdW5kZWZpbmVkKSB7XG4gICAgICB0aHJvdyBuZXcgUGVuZGluZ0NvbW1hbmRSZWNvdmVyeUVycm9yKCdUaGUgcGVuZGluZyBjb21tYW5kIHNuYXBzaG90IGlzIGluY29tcGxldGUuJyk7XG4gICAgfVxuICAgIHRoaXMucGVuZGluZ0NvbW1hbmRzLnVwZGF0ZShjb21tYW5kLmlkLCB7IHN0YXRlOiAncmVwbGF5aW5nLXNhbWUtY29tbWFuZCcsIHN0YXR1czogJ2luLWZsaWdodCcgfSk7XG4gICAgdHJ5IHtcbiAgICAgIGNvbnN0IHJlc3BvbnNlID0gYXdhaXQgdGhpcy5yZXF1ZXN0KHtcbiAgICAgICAgbWV0aG9kOiBjb21tYW5kLm1ldGhvZCxcbiAgICAgICAgYXBpVmVyc2lvbjogY29tbWFuZC5hcGlWZXJzaW9uID8/ICd2MScsXG4gICAgICAgIGhyZWY6IGNvbW1hbmQuaHJlZixcbiAgICAgICAgLi4uKGNvbW1hbmQub3BlcmF0aW9uSWQgPT09IHVuZGVmaW5lZCA/IHt9IDogeyBvcGVyYXRpb25JZDogY29tbWFuZC5vcGVyYXRpb25JZCB9KSxcbiAgICAgICAgLi4uKGNvbW1hbmQuY2Fub25pY2FsQm9keSA9PT0gdW5kZWZpbmVkID8ge30gOiB7IGJvZHk6IEpTT04ucGFyc2UoY29tbWFuZC5jYW5vbmljYWxCb2R5KSBhcyB1bmtub3duIH0pLFxuICAgICAgICAuLi4oY29tbWFuZC5ldGFnID09PSB1bmRlZmluZWQgPyB7fSA6IHsgZXRhZzogY29tbWFuZC5ldGFnIH0pLFxuICAgICAgICBpZGVtcG90ZW5jeUtleTogY29tbWFuZC5pZGVtcG90ZW5jeUtleSxcbiAgICAgIH0pO1xuICAgICAgdGhpcy5wZW5kaW5nQ29tbWFuZHMudXBkYXRlKGNvbW1hbmQuaWQsIHtcbiAgICAgICAgc3RhdHVzOiByZXNwb25zZS5zdGF0dXMgPT09IDIwMiA/ICdpbi1mbGlnaHQnIDogJ3N1Y2NlZWRlZCcsXG4gICAgICAgIHN0YXRlOiByZXNwb25zZS5zdGF0dXMgPT09IDIwMiA/ICdxdWVyeWluZy1zdGF0dXMnIDogJ3N1Y2NlZWRlZCcsXG4gICAgICB9KTtcbiAgICAgIHJldHVybiByZXNwb25zZTtcbiAgICB9IGNhdGNoIChlcnJvcikge1xuICAgICAgY29uc3QgcHJvYmxlbSA9IHRvUHJvYmxlbShlcnJvcik7XG4gICAgICB0aGlzLnBlbmRpbmdDb21tYW5kcy51cGRhdGUoY29tbWFuZC5pZCwge1xuICAgICAgICBzdGF0dXM6IGlzUmVzdWx0VW5rbm93bkZhaWx1cmUoZXJyb3IsIHByb2JsZW0pID8gJ2luLWZsaWdodCcgOiAnZmFpbGVkJyxcbiAgICAgICAgc3RhdGU6IGlzUmVzdWx0VW5rbm93bkZhaWx1cmUoZXJyb3IsIHByb2JsZW0pID8gJ3Jlc3VsdC11bmtub3duJyA6ICdmYWlsZWQtc3RhYmxlJyxcbiAgICAgICAgcHJvYmxlbSxcbiAgICAgIH0pO1xuICAgICAgdGhyb3cgZXJyb3I7XG4gICAgfVxuICB9XG5cbiAgcHJpdmF0ZSBwcmVwYXJlUmVxdWVzdChyZXF1ZXN0OiBBcGlSZXF1ZXN0KTogQXBpUmVxdWVzdCB7XG4gICAgY29uc3QgYXBwT3JpZ2luID0gdHlwZW9mIGxvY2F0aW9uID09PSAndW5kZWZpbmVkJyA/ICdodHRwOi8vbG9jYWxob3N0JyA6IGxvY2F0aW9uLm9yaWdpbjtcbiAgICBjb25zdCBoZWFkZXJPcHRpb25zID0geyByZXF1ZXN0SWQ6IGNyZWF0ZVJlcXVlc3RJZCgpIH0gYXMgUGFyYW1ldGVyczx0eXBlb2YgY3JlYXRlUmVxdWVzdEhlYWRlcnM+WzBdO1xuICAgIGNvbnN0IHJlcXVpcmVzQ3NyZiA9IHJlcXVlc3QucmVxdWlyZXNDc3JmID8/IE1VVEFUSU5HX01FVEhPRFMuaGFzKHJlcXVlc3QubWV0aG9kLnRvVXBwZXJDYXNlKCkpO1xuICAgIGNvbnN0IGNzcmZUb2tlbiA9IHRoaXMuc2Vuc2l0aXZlLmdldChgY3NyZlRva2VuOiR7cmVxdWVzdC5hcGlWZXJzaW9uID8/ICd2MSd9YCk7XG4gICAgaWYgKHJlcXVpcmVzQ3NyZiAmJiAhY3NyZlRva2VuKSB0aHJvdyBuZXcgQ3NyZlRva2VuTWlzc2luZ0Vycm9yKCk7XG4gICAgaWYgKHJlcXVpcmVzQ3NyZiAmJiBjc3JmVG9rZW4pIGhlYWRlck9wdGlvbnMuY3NyZlRva2VuID0gY3NyZlRva2VuO1xuICAgIGlmIChyZXF1ZXN0LmlkZW1wb3RlbmN5S2V5KSBoZWFkZXJPcHRpb25zLmlkZW1wb3RlbmN5S2V5ID0gcmVxdWVzdC5pZGVtcG90ZW5jeUtleTtcbiAgICBpZiAocmVxdWVzdC5ldGFnKSBoZWFkZXJPcHRpb25zLmV0YWcgPSByZXF1ZXN0LmV0YWc7XG5cbiAgICBjb25zdCBwcmVwYXJlZDogQXBpUmVxdWVzdCA9IHtcbiAgICAgIC4uLnJlcXVlc3QsXG4gICAgICBocmVmOiBhc3NlcnRTYWZlQXBpSHJlZihyZXF1ZXN0LmhyZWYsIGFwcE9yaWdpbiksXG4gICAgICBoZWFkZXJzOiB7XG4gICAgICAgIC4uLihyZXF1ZXN0LmhlYWRlcnMgPz8ge30pLFxuICAgICAgICAuLi5jcmVhdGVSZXF1ZXN0SGVhZGVycyhoZWFkZXJPcHRpb25zKSxcbiAgICAgIH0sXG4gICAgfTtcbiAgICBpZiAocmVxdWVzdC5ib2R5ICE9PSB1bmRlZmluZWQpIHByZXBhcmVkLmJvZHkgPSB0eXBlb2YgcmVxdWVzdC5ib2R5ID09PSAnc3RyaW5nJyA/IHJlcXVlc3QuYm9keSA6IHN0YWJsZVN0cmluZ2lmeShyZXF1ZXN0LmJvZHkpO1xuICAgIHJldHVybiBwcmVwYXJlZDtcbiAgfVxuXG4gIG9ic2VydmVJZGVudGl0eShpZGVudGl0eTogU2Vzc2lvbklkZW50aXR5LCB1c2VyOiBTZXNzaW9uVXNlciA9IHRoaXMuc3RhdGUudXNlciA/PyB7XG4gICAgaWQ6IGlkZW50aXR5LnVzZXJJZCxcbiAgICBvcmdhbml6YXRpb25JZDogaWRlbnRpdHkub3JnYW5pemF0aW9uSWQsXG4gICAgZGlzcGxheU5hbWU6IGlkZW50aXR5LnVzZXJJZCxcbiAgfSk6IGJvb2xlYW4ge1xuICAgIGNvbnN0IGZpbmdlcnByaW50ID0gY3JlYXRlSWRlbnRpdHlGaW5nZXJwcmludChpZGVudGl0eSk7XG4gICAgaWYgKHRoaXMuaWRlbnRpdHlGaW5nZXJwcmludCA9PT0gZmluZ2VycHJpbnQpIHJldHVybiBmYWxzZTtcbiAgICBjb25zdCBlcG9jaCA9IHRoaXMuYWR2YW5jZUVwb2NoKCk7XG4gICAgdGhpcy5pZGVudGl0eUZpbmdlcnByaW50ID0gZmluZ2VycHJpbnQ7XG4gICAgdGhpcy5zZXRTdGF0ZSh7IHN0YXR1czogJ2F1dGhlbnRpY2F0ZWQnLCBlcG9jaCwgdXNlciwgaWRlbnRpdHkgfSk7XG4gICAgcmV0dXJuIHRydWU7XG4gIH1cblxuICBwcml2YXRlIGFjdGl2YXRlU2Vzc2lvbih1c2VyOiBTZXNzaW9uVXNlciwgaWRlbnRpdHk6IFNlc3Npb25JZGVudGl0eSwgY3NyZlRva2VuOiBzdHJpbmcpOiB2b2lkIHtcbiAgICBjb25zdCBmaW5nZXJwcmludCA9IGNyZWF0ZUlkZW50aXR5RmluZ2VycHJpbnQoaWRlbnRpdHkpO1xuICAgIGlmICh0aGlzLmlkZW50aXR5RmluZ2VycHJpbnQgPT09IGZpbmdlcnByaW50KSB7XG4gICAgICB0aGlzLnNlbnNpdGl2ZS5zZXQoJ2NzcmZUb2tlbjp2MScsIGNzcmZUb2tlbik7XG4gICAgICB0aGlzLnNldFN0YXRlKHsgc3RhdHVzOiAnYXV0aGVudGljYXRlZCcsIGVwb2NoOiB0aGlzLnN0YXRlLmVwb2NoLCB1c2VyLCBpZGVudGl0eSB9KTtcbiAgICAgIHJldHVybjtcbiAgICB9XG4gICAgY29uc3QgZXBvY2ggPSB0aGlzLmFkdmFuY2VFcG9jaCgpO1xuICAgIHRoaXMuaWRlbnRpdHlGaW5nZXJwcmludCA9IGZpbmdlcnByaW50O1xuICAgIHRoaXMuc2Vuc2l0aXZlLnNldCgnY3NyZlRva2VuOnYxJywgY3NyZlRva2VuKTtcbiAgICB0aGlzLnNldFN0YXRlKHsgc3RhdHVzOiAnYXV0aGVudGljYXRlZCcsIGVwb2NoLCB1c2VyLCBpZGVudGl0eSB9KTtcbiAgfVxuXG4gIHByaXZhdGUgdHJhbnNpdGlvblRvQW5vbnltb3VzKCk6IHZvaWQge1xuICAgIGNvbnN0IGVwb2NoID0gdGhpcy5hZHZhbmNlRXBvY2goKTtcbiAgICB0aGlzLmlkZW50aXR5RmluZ2VycHJpbnQgPSB1bmRlZmluZWQ7XG4gICAgdGhpcy5zZXRTdGF0ZSh7IHN0YXR1czogJ2Fub255bW91cycsIGVwb2NoIH0pO1xuICB9XG5cbiAgcHJpdmF0ZSBhZHZhbmNlRXBvY2goKTogbnVtYmVyIHtcbiAgICBmb3IgKGNvbnN0IGNvbnRyb2xsZXIgb2YgdGhpcy5hY3RpdmVSZXF1ZXN0cykgY29udHJvbGxlci5hYm9ydCgpO1xuICAgIHRoaXMuYWN0aXZlUmVxdWVzdHMuY2xlYXIoKTtcbiAgICB0aGlzLnF1ZXJ5Q2FjaGUuY2xlYXIoKTtcbiAgICB0aGlzLnBlbmRpbmdDb21tYW5kcy5jbGVhcigpO1xuICAgIHRoaXMuc2Vuc2l0aXZlLmNsZWFyKCk7XG4gICAgcmV0dXJuIHRoaXMuc3RhdGUuZXBvY2ggKyAxO1xuICB9XG5cbiAgcHJpdmF0ZSBtYXJrUmVjb3ZlcnlXaW5kb3dFeHBpcmVkKGNvbW1hbmRJZDogc3RyaW5nKTogdm9pZCB7XG4gICAgdGhpcy5wZW5kaW5nQ29tbWFuZHMudXBkYXRlKGNvbW1hbmRJZCwge1xuICAgICAgc3RhdHVzOiAnZmFpbGVkJyxcbiAgICAgIHN0YXRlOiAnZmFpbGVkLXN0YWJsZScsXG4gICAgICBwcm9ibGVtOiB7XG4gICAgICAgIHR5cGU6ICdhYm91dDpibGFuaycsXG4gICAgICAgIHRpdGxlOiAnUGVuZGluZyBjb21tYW5kIHJlY292ZXJ5IHdpbmRvdyBleHBpcmVkJyxcbiAgICAgICAgc3RhdHVzOiA0MDksXG4gICAgICAgIGNvZGU6ICdSRUNPVkVSWV9XSU5ET1dfRVhQSVJFRCcsXG4gICAgICB9LFxuICAgIH0pO1xuICB9XG5cbiAgcHJpdmF0ZSBhc3luYyByb3RhdGVDc3JmV2l0aERlYWRsaW5lKFxuICAgIG9wZXJhdGlvbkVwb2NoOiBudW1iZXIsXG4gICAgcGFyZW50U2lnbmFsOiBBYm9ydFNpZ25hbCxcbiAgICBkZWFkbGluZTogbnVtYmVyLFxuICAgIGFwaVZlcnNpb246ICd2MScgfCAndjInLFxuICApOiBQcm9taXNlPFNlc3Npb25TbmFwc2hvdD4ge1xuICAgIGNvbnN0IGNvbnRyb2xsZXIgPSB0aGlzLnRyYWNrUmVxdWVzdCgpO1xuICAgIGxldCB0aW1lZE91dCA9IGZhbHNlO1xuICAgIGNvbnN0IGFib3J0Q2hpbGQgPSAoKSA9PiBjb250cm9sbGVyLmFib3J0KCk7XG4gICAgY29uc3QgcmVtYWluaW5nID0gTWF0aC5tYXgoMCwgZGVhZGxpbmUgLSBEYXRlLm5vdygpKTtcbiAgICBjb25zdCB0aW1lb3V0SWQgPSBzZXRUaW1lb3V0KCgpID0+IHtcbiAgICAgIHRpbWVkT3V0ID0gdHJ1ZTtcbiAgICAgIGNvbnRyb2xsZXIuYWJvcnQoKTtcbiAgICB9LCByZW1haW5pbmcpO1xuICAgIHBhcmVudFNpZ25hbC5hZGRFdmVudExpc3RlbmVyKCdhYm9ydCcsIGFib3J0Q2hpbGQsIHsgb25jZTogdHJ1ZSB9KTtcbiAgICBsZXQgY2FuY2VsTGlzdGVuZXI6ICgoKSA9PiB2b2lkKSB8IHVuZGVmaW5lZDtcbiAgICB0cnkge1xuICAgICAgaWYgKHBhcmVudFNpZ25hbC5hYm9ydGVkIHx8IHJlbWFpbmluZyA9PT0gMCkge1xuICAgICAgICB0aW1lZE91dCA9IHRoaXMuc3RhdGUuZXBvY2ggPT09IG9wZXJhdGlvbkVwb2NoO1xuICAgICAgICBjb250cm9sbGVyLmFib3J0KCk7XG4gICAgICAgIGlmICh0aGlzLnN0YXRlLmVwb2NoICE9PSBvcGVyYXRpb25FcG9jaCkgdGhyb3cgbmV3IFNlc3Npb25FcG9jaENoYW5nZWRFcnJvcigpO1xuICAgICAgICB0aHJvdyBuZXcgUmVxdWVzdFRpbWVvdXRFcnJvcigpO1xuICAgICAgfVxuICAgICAgY29uc3QgY2FuY2VsbGF0aW9uID0gbmV3IFByb21pc2U8bmV2ZXI+KChfLCByZWplY3QpID0+IHtcbiAgICAgICAgY2FuY2VsTGlzdGVuZXIgPSAoKSA9PiB7XG4gICAgICAgICAgcmVqZWN0KHRoaXMuc3RhdGUuZXBvY2ggPT09IG9wZXJhdGlvbkVwb2NoXG4gICAgICAgICAgICA/IG5ldyBSZXF1ZXN0VGltZW91dEVycm9yKClcbiAgICAgICAgICAgIDogbmV3IFNlc3Npb25FcG9jaENoYW5nZWRFcnJvcigpKTtcbiAgICAgICAgfTtcbiAgICAgICAgaWYgKGNvbnRyb2xsZXIuc2lnbmFsLmFib3J0ZWQpIGNhbmNlbExpc3RlbmVyKCk7XG4gICAgICAgIGVsc2UgY29udHJvbGxlci5zaWduYWwuYWRkRXZlbnRMaXN0ZW5lcignYWJvcnQnLCBjYW5jZWxMaXN0ZW5lciwgeyBvbmNlOiB0cnVlIH0pO1xuICAgICAgfSk7XG4gICAgICBjb25zdCByZXNwb25zZSA9IGF3YWl0IFByb21pc2UucmFjZShbXG4gICAgICAgIGFwaVZlcnNpb24gPT09ICd2MidcbiAgICAgICAgICA/ICh0aGlzLmFkYXB0ZXIucm90YXRlQ3NyZlYyPy4oY29udHJvbGxlci5zaWduYWwpID8/IFByb21pc2UucmVqZWN0KG5ldyBFcnJvcigndjIgQ1NSRiByb3RhdGlvbiBpcyB1bmF2YWlsYWJsZS4nKSkpXG4gICAgICAgICAgOiB0aGlzLmFkYXB0ZXIucm90YXRlQ3NyZihjb250cm9sbGVyLnNpZ25hbCksXG4gICAgICAgIGNhbmNlbGxhdGlvbixcbiAgICAgIF0pO1xuICAgICAgaWYgKHRoaXMuc3RhdGUuZXBvY2ggIT09IG9wZXJhdGlvbkVwb2NoKSB0aHJvdyBuZXcgU2Vzc2lvbkVwb2NoQ2hhbmdlZEVycm9yKCk7XG4gICAgICBpZiAodGltZWRPdXQgfHwgcGFyZW50U2lnbmFsLmFib3J0ZWQpIHRocm93IG5ldyBSZXF1ZXN0VGltZW91dEVycm9yKCk7XG4gICAgICB0aGlzLnNlbnNpdGl2ZS5zZXQoYGNzcmZUb2tlbjoke2FwaVZlcnNpb259YCwgcmVzcG9uc2UuY3NyZlRva2VuKTtcbiAgICAgIHJldHVybiB0aGlzLnNuYXBzaG90O1xuICAgIH0gY2F0Y2ggKGVycm9yKSB7XG4gICAgICBpZiAodGhpcy5zdGF0ZS5lcG9jaCAhPT0gb3BlcmF0aW9uRXBvY2gpIHRocm93IG5ldyBTZXNzaW9uRXBvY2hDaGFuZ2VkRXJyb3IoKTtcbiAgICAgIGlmICh0aW1lZE91dCB8fCBwYXJlbnRTaWduYWwuYWJvcnRlZCkgdGhyb3cgbmV3IFJlcXVlc3RUaW1lb3V0RXJyb3IoKTtcbiAgICAgIHRocm93IGVycm9yO1xuICAgIH0gZmluYWxseSB7XG4gICAgICBjbGVhclRpbWVvdXQodGltZW91dElkKTtcbiAgICAgIHBhcmVudFNpZ25hbC5yZW1vdmVFdmVudExpc3RlbmVyKCdhYm9ydCcsIGFib3J0Q2hpbGQpO1xuICAgICAgaWYgKGNhbmNlbExpc3RlbmVyKSBjb250cm9sbGVyLnNpZ25hbC5yZW1vdmVFdmVudExpc3RlbmVyKCdhYm9ydCcsIGNhbmNlbExpc3RlbmVyKTtcbiAgICAgIHRoaXMuYWN0aXZlUmVxdWVzdHMuZGVsZXRlKGNvbnRyb2xsZXIpO1xuICAgIH1cbiAgfVxuXG4gIHByaXZhdGUgdHJhY2tSZXF1ZXN0KCk6IEFib3J0Q29udHJvbGxlciB7XG4gICAgY29uc3QgY29udHJvbGxlciA9IG5ldyBBYm9ydENvbnRyb2xsZXIoKTtcbiAgICB0aGlzLmFjdGl2ZVJlcXVlc3RzLmFkZChjb250cm9sbGVyKTtcbiAgICByZXR1cm4gY29udHJvbGxlcjtcbiAgfVxuXG4gIHByaXZhdGUgc2V0U3RhdGUoc3RhdGU6IFNlc3Npb25TbmFwc2hvdCk6IHZvaWQge1xuICAgIHRoaXMuc3RhdGUgPSBzdGF0ZTtcbiAgICBjb25zdCBzbmFwc2hvdCA9IHRoaXMuc25hcHNob3Q7XG4gICAgZm9yIChjb25zdCBsaXN0ZW5lciBvZiB0aGlzLmxpc3RlbmVycykgbGlzdGVuZXIoc25hcHNob3QpO1xuICB9XG59XG5cbmZ1bmN0aW9uIGNhbm9uaWNhbEJvZHkodmFsdWU6IHVua25vd24pOiBzdHJpbmcge1xuICByZXR1cm4gdHlwZW9mIHZhbHVlID09PSAnc3RyaW5nJyA/IHZhbHVlIDogc3RhYmxlU3RyaW5naWZ5KHZhbHVlKTtcbn1cblxuZnVuY3Rpb24gdG9Qcm9ibGVtKGVycm9yOiB1bmtub3duKTogUHJvYmxlbURldGFpbHMge1xuICBpZiAoaXNBcGlQcm9ibGVtRXJyb3JMaWtlKGVycm9yKSkge1xuICAgIHJldHVybiB7IC4uLmVycm9yLnByb2JsZW0sIGhlYWRlcnM6IHsgLi4uZXJyb3IuaGVhZGVycyB9IH07XG4gIH1cbiAgaWYgKGVycm9yIGluc3RhbmNlb2YgUmVxdWVzdFRpbWVvdXRFcnJvcikge1xuICAgIHJldHVybiB7XG4gICAgICB0eXBlOiAnYWJvdXQ6YmxhbmsnLFxuICAgICAgdGl0bGU6ICdSZXF1ZXN0IHRpbWVvdXQnLFxuICAgICAgc3RhdHVzOiA0MDgsXG4gICAgICBjb2RlOiBlcnJvci5jb2RlLFxuICAgICAgcmV0cnlhYmxlOiB0cnVlLFxuICAgICAgZGV0YWlsOiBlcnJvci5tZXNzYWdlLFxuICAgIH07XG4gIH1cbiAgaWYgKGlzUHJvYmxlbURldGFpbHMoZXJyb3IpKSByZXR1cm4gZXJyb3I7XG4gIGlmIChlcnJvciBpbnN0YW5jZW9mIFBlbmRpbmdDb21tYW5kRmFpbGVkRXJyb3IpIHJldHVybiBlcnJvci5wcm9ibGVtO1xuICByZXR1cm4ge1xuICAgIHR5cGU6ICdhYm91dDpibGFuaycsXG4gICAgdGl0bGU6ICdSZXF1ZXN0IGZhaWxlZCcsXG4gICAgc3RhdHVzOiA1MDAsXG4gICAgZGV0YWlsOiBlcnJvciBpbnN0YW5jZW9mIEVycm9yID8gZXJyb3IubWVzc2FnZSA6ICdVbmV4cGVjdGVkIHJlcXVlc3QgZmFpbHVyZScsXG4gIH07XG59XG5cbmZ1bmN0aW9uIGlzQXBpUHJvYmxlbUVycm9yTGlrZSh2YWx1ZTogdW5rbm93bik6IHZhbHVlIGlzIHtcbiAgcmVhZG9ubHkgcHJvYmxlbTogUHJvYmxlbURldGFpbHM7XG4gIHJlYWRvbmx5IGhlYWRlcnM6IFJlYWRvbmx5PFJlY29yZDxzdHJpbmcsIHN0cmluZz4+O1xufSB7XG4gIGlmICh2YWx1ZSBpbnN0YW5jZW9mIEFwaVByb2JsZW1FcnJvcikgcmV0dXJuIHRydWU7XG4gIGlmICghaXNSZWNvcmQodmFsdWUpIHx8ICFpc1JlY29yZCh2YWx1ZS5wcm9ibGVtKSB8fCAhaXNSZWNvcmQodmFsdWUuaGVhZGVycykpIHJldHVybiBmYWxzZTtcbiAgcmV0dXJuIHR5cGVvZiB2YWx1ZS5wcm9ibGVtLnN0YXR1cyA9PT0gJ251bWJlcicgJiYgdHlwZW9mIHZhbHVlLnByb2JsZW0udGl0bGUgPT09ICdzdHJpbmcnO1xufVxuXG5mdW5jdGlvbiBpc1Byb2JsZW1EZXRhaWxzKHZhbHVlOiB1bmtub3duKTogdmFsdWUgaXMgUHJvYmxlbURldGFpbHMge1xuICBpZiAoIXZhbHVlIHx8IHR5cGVvZiB2YWx1ZSAhPT0gJ29iamVjdCcpIHJldHVybiBmYWxzZTtcbiAgY29uc3QgcmVjb3JkID0gdmFsdWUgYXMgUmVjb3JkPHN0cmluZywgdW5rbm93bj47XG4gIHJldHVybiB0eXBlb2YgcmVjb3JkLnR5cGUgPT09ICdzdHJpbmcnICYmIHR5cGVvZiByZWNvcmQudGl0bGUgPT09ICdzdHJpbmcnICYmIHR5cGVvZiByZWNvcmQuc3RhdHVzID09PSAnbnVtYmVyJztcbn1cblxuZnVuY3Rpb24gaXNDc3JmRmFpbHVyZShlcnJvcjogdW5rbm93bik6IGJvb2xlYW4ge1xuICBjb25zdCBwcm9ibGVtID0gdG9Qcm9ibGVtKGVycm9yKTtcbiAgcmV0dXJuIHByb2JsZW0uc3RhdHVzID09PSA0MDMgJiYgcHJvYmxlbS5jb2RlID09PSAnQ1NSRl9GQUlMRUQnO1xufVxuXG5mdW5jdGlvbiBpc1Jlc3VsdFVua25vd25GYWlsdXJlKGVycm9yOiB1bmtub3duLCBwcm9ibGVtOiBQcm9ibGVtRGV0YWlscyk6IGJvb2xlYW4ge1xuICBpZiAocHJvYmxlbS5zdGF0dXMgPT09IDUwMiB8fCBwcm9ibGVtLnN0YXR1cyA9PT0gNTAzKSByZXR1cm4gdHJ1ZTtcbiAgaWYgKGVycm9yIGluc3RhbmNlb2YgUmVxdWVzdFRpbWVvdXRFcnJvcikgcmV0dXJuIHRydWU7XG4gIHJldHVybiBlcnJvciBpbnN0YW5jZW9mIFR5cGVFcnJvciB8fCAoZXJyb3IgaW5zdGFuY2VvZiBFcnJvciAmJiBlcnJvci5uYW1lID09PSAnQWJvcnRFcnJvcicpO1xufVxuXG5mdW5jdGlvbiBpc1Nlc3Npb25JbnZhbGlkYXRpb24oZXJyb3I6IHVua25vd24pOiBib29sZWFuIHtcbiAgY29uc3QgcHJvYmxlbSA9IHRvUHJvYmxlbShlcnJvcik7XG4gIHJldHVybiBwcm9ibGVtLnN0YXR1cyA9PT0gNDAxICYmIChwcm9ibGVtLmNvZGUgPT09ICdBVVRIRU5USUNBVElPTl9SRVFVSVJFRCcgfHwgcHJvYmxlbS5jb2RlID09PSAnU0VTU0lPTl9FWFBJUkVEJyk7XG59XG5cbmZ1bmN0aW9uIGNyZWF0ZUlkZW50aXR5RmluZ2VycHJpbnQoaWRlbnRpdHk6IFNlc3Npb25JZGVudGl0eSk6IHN0cmluZyB7XG4gIHJldHVybiBzdGFibGVTdHJpbmdpZnkoe1xuICAgIC4uLmlkZW50aXR5LFxuICAgIGNhcGFiaWxpdGllczogWy4uLmlkZW50aXR5LmNhcGFiaWxpdGllc10uc29ydCgpLFxuICB9KTtcbn1cblxuaW50ZXJmYWNlIFBhcnNlZENvbW1hbmRTdGF0dXMge1xuICBzdGF0ZTogJ0lOX1BST0dSRVNTJyB8ICdSRUNPVkVSWV9SRVFVSVJFRCcgfCAnU1VDQ0VFREVEJyB8ICdGQUlMRUQnO1xuICByZXRyeUFmdGVyTXM6IG51bWJlcjtcbiAgcmVzb3VyY2U6IHsgaHJlZjogc3RyaW5nIH0gfCBudWxsO1xuICByZXN1bHRIcmVmOiBzdHJpbmcgfCBudWxsO1xuICBwcm9ibGVtOiBQcm9ibGVtRGV0YWlscyB8IG51bGw7XG59XG5cbmZ1bmN0aW9uIHBhcnNlQ29tbWFuZFN0YXR1cyh2YWx1ZTogdW5rbm93biwgb3BlcmF0aW9uSWQ6IHN0cmluZyk6IFBhcnNlZENvbW1hbmRTdGF0dXMge1xuICBpZiAoIXZhbHVlIHx8IHR5cGVvZiB2YWx1ZSAhPT0gJ29iamVjdCcgfHwgQXJyYXkuaXNBcnJheSh2YWx1ZSkpIHRocm93IG5ldyBQZW5kaW5nQ29tbWFuZFJlY292ZXJ5RXJyb3IoJ0ludmFsaWQgY29tbWFuZCBzdGF0dXMgcmVzcG9uc2UuJyk7XG4gIGNvbnN0IHJlY29yZCA9IHZhbHVlIGFzIFJlY29yZDxzdHJpbmcsIHVua25vd24+O1xuICBpZiAocmVjb3JkLm9wZXJhdGlvbklkICE9PSBvcGVyYXRpb25JZCkgdGhyb3cgbmV3IFBlbmRpbmdDb21tYW5kUmVjb3ZlcnlFcnJvcignQ29tbWFuZCBzdGF0dXMgb3BlcmF0aW9uIGRvZXMgbm90IG1hdGNoIHRoZSBwZW5kaW5nIGNvbW1hbmQuJyk7XG4gIGlmICghWydJTl9QUk9HUkVTUycsICdSRUNPVkVSWV9SRVFVSVJFRCcsICdTVUNDRUVERUQnLCAnRkFJTEVEJ10uaW5jbHVkZXMoU3RyaW5nKHJlY29yZC5zdGF0ZSkpKSB0aHJvdyBuZXcgUGVuZGluZ0NvbW1hbmRSZWNvdmVyeUVycm9yKCdVbmtub3duIGNvbW1hbmQgc3RhdHVzIHN0YXRlLicpO1xuICBpZiAodHlwZW9mIHJlY29yZC5yZXRyeUFmdGVyTXMgIT09ICdudW1iZXInIHx8IHJlY29yZC5yZXRyeUFmdGVyTXMgPCAwKSB0aHJvdyBuZXcgUGVuZGluZ0NvbW1hbmRSZWNvdmVyeUVycm9yKCdJbnZhbGlkIGNvbW1hbmQgcmV0cnkgZGVsYXkuJyk7XG4gIGNvbnN0IHJlc291cmNlID0gcmVjb3JkLnJlc291cmNlO1xuICBjb25zdCBwYXJzZWRSZXNvdXJjZSA9IHJlc291cmNlID09PSBudWxsID8gbnVsbCA6IGlzUmVjb3JkKHJlc291cmNlKSAmJiB0eXBlb2YgcmVzb3VyY2UuaHJlZiA9PT0gJ3N0cmluZycgPyB7IGhyZWY6IHJlc291cmNlLmhyZWYgfSA6IHVuZGVmaW5lZDtcbiAgaWYgKHBhcnNlZFJlc291cmNlID09PSB1bmRlZmluZWQpIHRocm93IG5ldyBQZW5kaW5nQ29tbWFuZFJlY292ZXJ5RXJyb3IoJ0ludmFsaWQgY29tbWFuZCByZXNvdXJjZSByZWZlcmVuY2UuJyk7XG4gIGNvbnN0IHJlc3VsdEhyZWYgPSByZWNvcmQucmVzdWx0SHJlZiA9PT0gbnVsbCA/IG51bGwgOiB0eXBlb2YgcmVjb3JkLnJlc3VsdEhyZWYgPT09ICdzdHJpbmcnID8gcmVjb3JkLnJlc3VsdEhyZWYgOiB1bmRlZmluZWQ7XG4gIGlmIChyZXN1bHRIcmVmID09PSB1bmRlZmluZWQpIHRocm93IG5ldyBQZW5kaW5nQ29tbWFuZFJlY292ZXJ5RXJyb3IoJ0ludmFsaWQgY29tbWFuZCByZXN1bHQgaHJlZi4nKTtcbiAgY29uc3QgcHJvYmxlbSA9IHJlY29yZC5wcm9ibGVtID09PSBudWxsID8gbnVsbCA6IGlzUHJvYmxlbURldGFpbHMocmVjb3JkLnByb2JsZW0pID8gcmVjb3JkLnByb2JsZW0gOiB1bmRlZmluZWQ7XG4gIGlmIChwcm9ibGVtID09PSB1bmRlZmluZWQpIHRocm93IG5ldyBQZW5kaW5nQ29tbWFuZFJlY292ZXJ5RXJyb3IoJ0ludmFsaWQgY29tbWFuZCBwcm9ibGVtLicpO1xuICByZXR1cm4geyBzdGF0ZTogcmVjb3JkLnN0YXRlIGFzIFBhcnNlZENvbW1hbmRTdGF0dXNbJ3N0YXRlJ10sIHJldHJ5QWZ0ZXJNczogcmVjb3JkLnJldHJ5QWZ0ZXJNcywgcmVzb3VyY2U6IHBhcnNlZFJlc291cmNlLCByZXN1bHRIcmVmLCBwcm9ibGVtIH07XG59XG5cbmZ1bmN0aW9uIHBhcnNlUmV0cnlBZnRlcihoZWFkZXJzOiBSZWNvcmQ8c3RyaW5nLCBzdHJpbmc+KTogbnVtYmVyIHtcbiAgY29uc3Qgc2Vjb25kcyA9IE51bWJlcihoZWFkZXJzWydSZXRyeS1BZnRlciddID8/IGhlYWRlcnNbJ3JldHJ5LWFmdGVyJ10gPz8gMCk7XG4gIHJldHVybiBOdW1iZXIuaXNJbnRlZ2VyKHNlY29uZHMpICYmIHNlY29uZHMgPj0gMCA/IHNlY29uZHMgKiAxMDAwIDogMDtcbn1cblxuZnVuY3Rpb24gaXNSZWNvcmQodmFsdWU6IHVua25vd24pOiB2YWx1ZSBpcyBSZWNvcmQ8c3RyaW5nLCB1bmtub3duPiB7XG4gIHJldHVybiB0eXBlb2YgdmFsdWUgPT09ICdvYmplY3QnICYmIHZhbHVlICE9PSBudWxsICYmICFBcnJheS5pc0FycmF5KHZhbHVlKTtcbn1cbiJdLCJtYXBwaW5ncyI6IkFBQUEsU0FBUyx1QkFBdUI7QUFDaEMsU0FBUyxxQ0FBcUM7QUFDOUMsU0FBUyxtQkFBbUI7QUFDNUIsU0FBUyxtQkFBbUIsc0JBQXNCLHNCQUFzQixpQkFBaUIsdUJBQXVCO0FBY2hILE1BQU0sbUJBQW1CLG9CQUFJLElBQUksQ0FBQyxRQUFRLE9BQU8sU0FBUyxRQUFRLENBQUM7QUFDbkUsTUFBTSw2QkFBNkI7QUFFNUIsYUFBTSxpQ0FBaUMsTUFBTTtBQUFBLEVBQ2xELGNBQWM7QUFDWixVQUFNLDREQUE0RDtBQUNsRSxTQUFLLE9BQU87QUFBQSxFQUNkO0FBQ0Y7QUFFTyxhQUFNLDhCQUE4QixNQUFNO0FBQUEsRUFDdEMsT0FBTztBQUFBLEVBRWhCLGNBQWM7QUFDWixVQUFNLDJEQUEyRDtBQUNqRSxTQUFLLE9BQU87QUFBQSxFQUNkO0FBQ0Y7QUFFTyxhQUFNLDRCQUE0QixNQUFNO0FBQUEsRUFDcEMsT0FBTztBQUFBLEVBRWhCLGNBQWM7QUFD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