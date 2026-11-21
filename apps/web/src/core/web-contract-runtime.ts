import Ajv2020Module from 'ajv/dist/2020.js';
import AjvModule, { type ErrorObject } from 'ajv';
import addFormatsModule from 'ajv-formats';

import type { ProblemDetails } from './types';
import type { components } from '../../../../packages/contracts/openapi/generated.js';

type Schema = Record<string, unknown>;

export interface ContractValidator {
  validate(schemaName: string, value: unknown): boolean;
  validateSchema(schema: Schema, value: unknown): boolean;
  errors: ErrorObject[] | null | undefined;
}

export interface ContractValidatorOptions {
  readonly now?: () => Date;
}

export interface V2RuntimeValidator {
  validate(schemaName: string, value: unknown): boolean;
  validateSchema(schema: object, value: unknown): boolean;
  readonly errors: unknown[] | null | undefined;
}

export class ApiProblemError extends Error {
  constructor(
    readonly status: number,
    readonly problem: ProblemDetails,
    readonly headers: Readonly<Record<string, string>> = {},
  ) {
    super('API request failed.');
    this.name = 'ApiProblemError';
  }
}

export function createContractValidator(document: Record<string, unknown>, options: ContractValidatorOptions = {}): ContractValidator {
  const Ajv = AjvModule as unknown as new (options?: object) => {
    addSchema: (schema: Schema, key: string) => void;
    compile: (schema: Schema) => ((value: unknown) => boolean) & { errors?: ErrorObject[] | null };
  };
  const addFormats = addFormatsModule as unknown as (instance: object) => void;
  const ajv = new Ajv({ strict: false, allErrors: true, allowUnionTypes: true });
  addFormats(ajv);
  const schemas = isRecord(document.components) && isRecord(document.components.schemas) ? document.components.schemas : {};
  for (const [name, schema] of Object.entries(schemas)) {
    if (isRecord(schema)) ajv.addSchema(schema, `#/components/schemas/${name}`);
  }

  const validators = new Map<string, ((value: unknown) => boolean) & { errors?: ErrorObject[] | null }>();
  let errors: ErrorObject[] | null | undefined;
  return {
    validate(schemaName: string, value: unknown): boolean {
      let validate = validators.get(schemaName);
      if (validate === undefined) {
        validate = ajv.compile({ $ref: `#/components/schemas/${schemaName}` });
        validators.set(schemaName, validate);
      }
      const valid = validate(value)
        && (schemaName === 'UploadIntent' || schemaName === 'DownloadIntent' ? validateIntentPayload(value, options.now, schemaName) : true)
        && (schemaName === 'Session' ? validateSessionOrganizationIdentity(value) : true);
      errors = validate.errors;
      return valid;
    },
    validateSchema(schema: Schema, value: unknown): boolean {
      const validate = ajv.compile(schema);
      const valid = validate(value);
      errors = validate.errors;
      return valid;
    },
    get errors() {
      return errors;
    },
  };
}

export function validateIntentPayload(value: unknown, now: () => Date = () => new Date(), intentKind?: 'UploadIntent' | 'DownloadIntent'): boolean {
  if (!isRecord(value) || !isRecord(value.file) || typeof value.file.id !== 'string' || typeof value.href !== 'string' || value.href !== `/api/v1/files/${value.file.id}` || !isRecord(value.transfer)) return false;
  const transfer = value.transfer;
  const expectedKind = intentKind ?? (transfer.kind === 'HTTP_GET' ? 'DownloadIntent' : 'UploadIntent');
  const canonicalHref = `/api/v1/files/${value.file.id}`;
  if (typeof value.file.href !== 'undefined' && value.file.href !== canonicalHref) return false;
  if (expectedKind === 'UploadIntent' && value.file.href !== canonicalHref) return false;
  if (expectedKind === 'DownloadIntent' && value.file.status !== 'AVAILABLE') return false;
  if (expectedKind === 'UploadIntent' && transfer.kind !== 'HTTP_PUT' && transfer.kind !== 'HTTP_MULTIPART_POST') return false;
  if (expectedKind === 'DownloadIntent' && transfer.kind !== 'HTTP_GET') return false;
  if (typeof transfer.locator !== 'string' || !isFutureDate(transfer.expiresAt, now) || !isHttpsLocator(transfer.locator) || !validTransferHeaders(transfer.headers)) return false;
  if (forbiddenHeader(transfer.headers, transfer.kind) !== undefined) return false;
  if (transfer.kind === 'HTTP_PUT' && transfer.method === 'PUT') {
    if (transfer.formFields !== undefined || transfer.fileField !== undefined) return false;
    return headerValue(transfer.headers, 'content-type') === value.file.contentType;
  }
  if (transfer.kind === 'HTTP_MULTIPART_POST' && transfer.method === 'POST') return isRecord(transfer.formFields) && Object.keys(transfer.formFields).length > 0 && typeof transfer.fileField === 'string' && transfer.fileField.length > 0;
  if (transfer.kind === 'HTTP_GET' && transfer.method === 'GET') return transfer.formFields === undefined && transfer.fileField === undefined;
  return false;
}

export interface TransferExecutorOptions {
  readonly fetch?: typeof globalThis.fetch;
  readonly now?: () => Date;
}

export type UploadIntent = components['schemas']['UploadIntent'];
export type DownloadIntent = components['schemas']['DownloadIntent'];
export type TransferPayload = Blob | Uint8Array | ArrayBuffer | string;

export class TransferExecutor {
  private readonly fetchImpl: typeof globalThis.fetch;
  private readonly now: () => Date;

  constructor(options: TransferExecutorOptions = {}) {
    this.fetchImpl = options.fetch ?? globalThis.fetch.bind(globalThis);
    this.now = options.now ?? (() => new Date());
  }

  async upload(intent: UploadIntent, payload: TransferPayload): Promise<Response> {
    assertTransferIntent(intent, this.now, 'UploadIntent');
    const transfer = intent.transfer;
    if (transfer.kind === 'HTTP_PUT') {
      return this.fetchImpl(transfer.locator, { method: 'PUT', credentials: 'omit', referrerPolicy: 'no-referrer', headers: transfer.headers, body: payload });
    }
    const form = new FormData();
    for (const [name, value] of Object.entries(transfer.formFields)) form.append(name, value);
    form.append(transfer.fileField, payload instanceof Blob ? payload : new Blob([payload as never]));
    return this.fetchImpl(transfer.locator, { method: 'POST', credentials: 'omit', referrerPolicy: 'no-referrer', headers: transfer.headers, body: form });
  }

  async download(intent: DownloadIntent): Promise<Response> {
    assertTransferIntent(intent, this.now, 'DownloadIntent');
    return this.fetchImpl(intent.transfer.locator, { method: 'GET', credentials: 'omit', referrerPolicy: 'no-referrer', headers: intent.transfer.headers });
  }
}

function assertTransferIntent(intent: UploadIntent | DownloadIntent, now: () => Date, intentKind: 'UploadIntent' | 'DownloadIntent'): void {
  const transfer = intent.transfer as { kind?: unknown; expiresAt?: unknown; headers?: Record<string, string> };
  if (typeof transfer.expiresAt !== 'string' || !Number.isFinite(Date.parse(transfer.expiresAt)) || Date.parse(transfer.expiresAt) <= now().getTime()) throw new Error('Transfer descriptor expired.');
  const forbidden = new Set(['cookie', 'authorization', 'x-csrf-token', 'idempotency-key', 'if-match']);
  if (transfer.kind === 'HTTP_MULTIPART_POST') forbidden.add('content-type');
  if (transfer.headers !== undefined && Object.keys(transfer.headers).some((name) => forbidden.has(name.toLowerCase()))) throw new Error('Transfer descriptor contains a forbidden application header.');
  if (!validateIntentPayload(intent, now, intentKind)) throw new Error('Invalid transfer intent descriptor.');
}

function validateSessionOrganizationIdentity(value: unknown): boolean {
  if (!isRecord(value) || typeof value.organizationId !== 'string') return false;
  return allOrganizationIdentifiersMatch(value, value.organizationId, new WeakSet<object>());
}

function allOrganizationIdentifiersMatch(value: unknown, expected: string, seen: WeakSet<object>): boolean {
  if (typeof value !== 'object' || value === null) return true;
  if (seen.has(value)) return true;
  seen.add(value);
  if (Array.isArray(value)) return value.every((nested) => allOrganizationIdentifiersMatch(nested, expected, seen));
  for (const [key, nested] of Object.entries(value)) {
    if (key === 'organizationId' && (typeof nested !== 'string' || nested !== expected)) return false;
    if (!allOrganizationIdentifiersMatch(nested, expected, seen)) return false;
  }
  return true;
}

function isFutureDate(value: unknown, now: () => Date): boolean {
  if (typeof value !== 'string') return false;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) && parsed > now().getTime();
}

function isHttpsLocator(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && url.hostname.length > 0;
  } catch {
    return false;
  }
}

function validTransferHeaders(value: unknown): value is Record<string, unknown> {
  return isRecord(value) && Object.values(value).every((header) => typeof header === 'string');
}

function forbiddenHeader(headers: Record<string, unknown>, transferKind?: unknown): string | undefined {
  const forbidden = new Set(['cookie', 'authorization', 'x-csrf-token', 'idempotency-key', 'if-match']);
  if (transferKind === 'HTTP_MULTIPART_POST') forbidden.add('content-type');
  return Object.keys(headers).find((name) => forbidden.has(name.toLowerCase()));
}

function headerValue(headers: Record<string, unknown>, expected: string): string | undefined {
  const name = Object.keys(headers).find((candidate) => candidate.toLowerCase() === expected);
  const value = name === undefined ? undefined : headers[name];
  return typeof value === 'string' ? value : undefined;
}

export function createV2RuntimeValidator(document: Record<string, unknown>): V2RuntimeValidator {
  const Ajv2020 = Ajv2020Module as unknown as new (options?: object) => { addSchema: (schema: object, key: string) => void; compile: (schema: object) => ((value: unknown) => boolean) & { errors?: unknown[] | null } };
  const addFormats = addFormatsModule as unknown as (instance: object) => void;
  const ajv = new Ajv2020({ allErrors: true, strict: false, allowUnionTypes: true });
  addFormats(ajv);
  const schemas = (document.components as { schemas?: Record<string, object> }).schemas ?? {};
  for (const [name, schema] of Object.entries(schemas)) ajv.addSchema(schema, `#/components/schemas/${name}`);
  const validators = new Map<string, ((value: unknown) => boolean) & { errors?: unknown[] | null }>();
  let errors: unknown[] | null | undefined;

  function orderStateErrors(value: unknown): unknown[] {
    const order = value as { readonly status?: unknown; readonly stage?: unknown; readonly currency?: unknown; readonly capabilities?: unknown; readonly allowedTransitions?: unknown; readonly lines?: readonly Record<string, unknown>[] };
    const caps = Array.isArray(order?.capabilities) ? order.capabilities as string[] : [];
    const transitions = Array.isArray(order?.allowedTransitions) ? order.allowedTransitions as Array<Record<string, unknown>> : [];
    const terminal = order?.status === 'FULFILLED' || order?.status === 'CANCELLED' || order?.stage === 'CLOSED';
    if (terminal) return caps.length !== 0 || transitions.length !== 0 ? [{ instancePath: '', keyword: 'x-order-state', params: {}, message: 'terminal order state must expose empty capabilities and allowedTransitions' }] : [];
    const next = ({ INITIAL_CONTACT: 'QUOTING', QUOTING: 'QUOTE_FOLLOW_UP', QUOTE_FOLLOW_UP: 'DEPOSIT_PENDING', DEPOSIT_PENDING: 'DEPOSIT_CONFIRMED', DEPOSIT_CONFIRMED: 'FULFILLMENT', FULFILLMENT: 'FOB_COMPLETED', FOB_COMPLETED: 'CLOSED' } as Record<string, string>)[String(order?.stage)];
    const canUpdate = order?.status === 'DRAFT' && ['INITIAL_CONTACT', 'QUOTING', 'QUOTE_FOLLOW_UP'].includes(String(order?.stage));
    const canTransition = next !== undefined;
    const allowedCaps = new Set([...(canUpdate ? ['order.update'] : []), ...(canTransition ? ['order.transition'] : [])]);
    if (caps.length !== new Set(caps).size || caps.some((cap) => !allowedCaps.has(cap))) return [{ instancePath: '', keyword: 'x-order-state', params: {}, message: 'order capabilities do not match independent permission projection' }];
    const expectedTransitions = caps.includes('order.transition') ? [{ action: 'ADVANCE', toStage: next }, { action: 'CANCEL' }] : [];
    return JSON.stringify(transitions) === JSON.stringify(expectedTransitions) ? [] : [{ instancePath: '', keyword: 'x-order-state', params: {}, message: 'allowedTransitions do not match independent transition capability' }];
  }

  function decimalMicros(value: unknown): bigint | undefined {
    if (typeof value !== 'string' || !/^-?(?:0|[1-9][0-9]{0,11})\.[0-9]{6}$/.test(value)) return undefined;
    const negative = value.startsWith('-');
    const unsigned = negative ? value.slice(1) : value;
    const [whole, fraction] = unsigned.split('.') as [string, string];
    const result = BigInt(whole) * 1000000n + BigInt(fraction);
    return negative ? -result : result;
  }

  function decimalMagnitude(value: bigint): bigint { return value < 0n ? -value : value; }

  function inventoryDeltaErrors(kind: string, item: Record<string, unknown>, instancePath: string): unknown[] {
    const quantity = decimalMicros(item.quantity);
    const onHandDelta = decimalMicros(item.onHandDelta);
    const reservedDelta = decimalMicros(item.reservedDelta);
    const failures: unknown[] = [];
    const error = (message: string) => failures.push({ instancePath, keyword: 'x-invariant', params: {}, message });
    if (quantity === undefined || onHandDelta === undefined || reservedDelta === undefined) return failures;
    if ((kind === 'INITIAL_RECEIPT' || kind === 'RECEIPT') && (onHandDelta !== quantity || reservedDelta !== 0n)) error('receipt deltas must equal onHandDelta=quantity and reservedDelta=0');
    if (kind === 'RESERVATION' && (onHandDelta !== 0n || reservedDelta !== quantity)) error('reservation deltas must equal onHandDelta=0 and reservedDelta=quantity');
    if ((kind === 'RELEASE' || kind === 'EXPIRY_RELEASE') && (onHandDelta !== 0n || reservedDelta !== -quantity)) error('release deltas must equal onHandDelta=0 and reservedDelta=negative quantity');
    if (kind === 'ISSUE' && (onHandDelta !== -quantity || reservedDelta !== -quantity)) error('issue deltas must equal negative quantity');
    if (kind === 'ADJUSTMENT' && (decimalMagnitude(onHandDelta) !== quantity || reservedDelta !== 0n)) error('adjustment quantity must equal absolute onHandDelta and reservedDelta=0');
    return failures;
  }

  function reservationStateErrors(item: Record<string, unknown>, instancePath: string): unknown[] {
    if (!Array.isArray(item.lines)) return [];
    let total = 0n; let active = 0n; let consumed = 0n; let released = 0n;
    for (const line of item.lines as Record<string, unknown>[]) {
      const quantity = decimalMicros(line.quantity); const lineActive = decimalMicros(line.activeQuantity); const lineConsumed = decimalMicros(line.consumedQuantity); const lineReleased = decimalMicros(line.releasedQuantity);
      if (quantity === undefined || lineActive === undefined || lineConsumed === undefined || lineReleased === undefined) return [];
      total += quantity; active += lineActive; consumed += lineConsumed; released += lineReleased;
    }
    const valid = item.status === 'ACTIVE' ? active > 0n && consumed === 0n : item.status === 'PARTIALLY_CONSUMED' ? active > 0n && consumed > 0n : item.status === 'CONSUMED' ? active === 0n && consumed > 0n : item.status === 'RELEASED' ? active === 0n && released > 0n : item.status === 'EXPIRED' ? item.expiresAt !== null && active === 0n && released > 0n && consumed + released === total : false;
    return valid ? [] : [{ instancePath, keyword: 'x-invariant', params: {}, message: 'reservation status must match aggregate line quantities' }];
  }

  function reservationCommandErrors(item: Record<string, unknown>, instancePath: string): unknown[] {
    const reservation = item.reservation as Record<string, unknown> | undefined;
    const operation = item.operation as Record<string, unknown> | undefined;
    if (reservation === undefined || operation === undefined || typeof reservation !== 'object' || typeof operation !== 'object') return [];
    const failures: unknown[] = [];
    const error = (message: string, path = instancePath) => failures.push({ instancePath: path, keyword: 'x-invariant', params: {}, message });
    if (reservation.organizationId !== operation.organizationId) error('reservation command result organization must match');
    if (operation.operationType !== 'RELEASE' && operation.operationType !== 'ISSUE') error('reservation command result operation type must be RELEASE or ISSUE');
    if (operation.reservationId !== reservation.id) error('reservation command operation reservationId must match reservation id');
    const lines = new Map<string, Record<string, unknown>>((reservation.lines as Record<string, unknown>[] ?? []).map((line) => [String(line.id), line]));
    for (const [index, line] of (operation.lines as Record<string, unknown>[] ?? []).entries()) {
      const path = `${instancePath}/operation/lines/${index}`;
      const reservationLine = typeof line.reservationLineId === 'string' ? lines.get(line.reservationLineId) : undefined;
      if (reservationLine === undefined) { error('operation line reservationLineId must belong to reservation lines', path); continue; }
      if (line.skuId !== reservationLine.skuId || line.locationId !== reservationLine.locationId || line.unit !== reservationLine.unit) error('operation line item identity must match reservation line', path);
      const quantity = decimalMicros(line.quantity); const projected = decimalMicros(operation.operationType === 'RELEASE' ? reservationLine.releasedQuantity : reservationLine.consumedQuantity);
      if (quantity !== undefined && projected !== undefined && projected < quantity) error('reservation command operation quantity must be reflected in returned projection', path);
    }
    return failures;
  }

  function inventorySemanticErrors(schemaName: string, value: unknown, instancePath = ''): unknown[] {
    if (typeof value !== 'object' || value === null) return [];
    const item = value as Record<string, unknown>;
    const failures: unknown[] = [];
    const nested = (schema: string, child: unknown, path: string) => failures.push(...inventorySemanticErrors(schema, child, path));
    if (schemaName === 'InventoryBalancePageV2' && Array.isArray(item.data)) item.data.forEach((child, index) => nested('InventoryBalanceV2', child, `${instancePath}/data/${index}`));
    if (schemaName === 'InventoryMovementPageV2' && Array.isArray(item.data)) item.data.forEach((child, index) => nested('InventoryMovementV2', child, `${instancePath}/data/${index}`));
    if (schemaName === 'InventoryReservationPageV2' && Array.isArray(item.data)) item.data.forEach((child, index) => nested('InventoryReservationV2', child, `${instancePath}/data/${index}`));
    if (schemaName === 'InventoryReservationCommandResultV2') { failures.push(...reservationCommandErrors(item, instancePath)); nested('InventoryReservationV2', item.reservation, `${instancePath}/reservation`); nested('InventoryOperationV2', item.operation, `${instancePath}/operation`); }
    if (schemaName === 'InventoryReservationV2') { failures.push(...reservationStateErrors(item, instancePath)); if (Array.isArray(item.lines)) item.lines.forEach((child, index) => nested('InventoryReservationLineV2', child, `${instancePath}/lines/${index}`)); }
    if (schemaName === 'InventoryOperationV2' && Array.isArray(item.lines)) item.lines.forEach((child, index) => { const path = `${instancePath}/lines/${index}`; if (item.operationType === 'ISSUE') nested('InventoryOperationIssueLineV2', child, path); if (typeof item.operationType === 'string') failures.push(...inventoryDeltaErrors(item.operationType, child as Record<string, unknown>, path)); });
    if (schemaName === 'InventoryBalanceV2') { const onHand = decimalMicros(item.onHand); const reserved = decimalMicros(item.reserved); const available = decimalMicros(item.available); if (onHand !== undefined && reserved !== undefined && available !== undefined && available !== onHand - reserved) failures.push({ instancePath, keyword: 'x-invariant', params: {}, message: 'available must equal onHand minus reserved' }); }
    if (schemaName === 'InventoryReservationLineV2') { const quantity = decimalMicros(item.quantity); const active = decimalMicros(item.activeQuantity); const consumed = decimalMicros(item.consumedQuantity); const released = decimalMicros(item.releasedQuantity); if (quantity !== undefined && active !== undefined && consumed !== undefined && released !== undefined && quantity !== active + consumed + released) failures.push({ instancePath, keyword: 'x-invariant', params: {}, message: 'quantity must equal activeQuantity plus consumedQuantity and releasedQuantity' }); }
    if (schemaName === 'InventoryMovementV2') { const onHandDelta = decimalMicros(item.onHandDelta); const reservedDelta = decimalMicros(item.reservedDelta); if (onHandDelta === 0n && reservedDelta === 0n) failures.push({ instancePath, keyword: 'x-invariant', params: {}, message: 'at least one movement delta must be non-zero' }); if (typeof item.movementType === 'string') failures.push(...inventoryDeltaErrors(item.movementType, item, instancePath)); }
    if (schemaName === 'InventoryOperationIssueLineV2') failures.push(...inventoryDeltaErrors('ISSUE', item, instancePath));
    return failures;
  }

  return {
    validate(schemaName, value) {
      let validator = validators.get(schemaName);
      if (validator === undefined) { validator = ajv.compile({ $ref: `#/components/schemas/${schemaName}` }); validators.set(schemaName, validator); }
      const valid = validator(value);
      errors = validator.errors;
      if (!valid) return false;
      const stateErrors = schemaName === 'OrderV2' ? orderStateErrors(value) : schemaName === 'OrderPage' && isRecord(value) && Array.isArray(value.data) ? value.data.flatMap(orderStateErrors) : [];
      const semanticErrors = inventorySemanticErrors(schemaName, value);
      if (stateErrors.length > 0 || semanticErrors.length > 0) { errors = [...stateErrors, ...semanticErrors]; return false; }
      return true;
    },
    validateSchema(schema, value) { const validator = ajv.compile(schema); const valid = validator(value); errors = validator.errors; return valid; },
    get errors() { return errors; },
  };
}

function isRecord(value: unknown): value is Schema {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
