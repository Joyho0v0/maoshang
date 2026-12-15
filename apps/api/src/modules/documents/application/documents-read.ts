import { createHash, createHmac } from 'node:crypto';
import type { AuthorizationPrincipal } from '../../identity/domain/authz.js';
import { DomainProblemError } from '../../../common/http/domain-error.js';

export type DocumentReadSort = '-updatedAt,-id' | 'updatedAt,id' | 'title,id' | '-title,-id' | 'documentType,id' | '-documentType,-id';
export interface DocumentReadFilters {
  readonly after?: string;
  readonly size?: number;
  readonly sort?: string;
  readonly types?: readonly string[];
  readonly statuses?: readonly string[];
  readonly renderStatuses?: readonly string[];
  readonly orderIds?: readonly string[];
  readonly ownerIds?: readonly string[];
  readonly updatedFrom?: string;
  readonly updatedTo?: string;
}
export type OrderDocumentReadFilters = Required<Pick<DocumentReadFilters, 'size' | 'sort'>> & DocumentReadFilters & { readonly orderId: string };
export interface DocumentPage<T> { readonly data: readonly T[]; readonly page: { readonly nextCursor: string | null; readonly hasNext: boolean } }
export interface DocumentReadStore {
  list(principal: AuthorizationPrincipal, filters: Required<Pick<DocumentReadFilters,'size'|'sort'>> & DocumentReadFilters, operation: string, filtersForCursor: object): Promise<DocumentPage<unknown>>;
  listForOrder(principal: AuthorizationPrincipal, filters: OrderDocumentReadFilters, operation: string, filtersForCursor: object): Promise<DocumentPage<unknown> | undefined>;
  get(principal: AuthorizationPrincipal, id: string): Promise<Record<string, unknown> | undefined>;
  versions(principal: AuthorizationPrincipal, id: string, filters: { after?: string; size: number; sort: string }): Promise<DocumentPage<unknown> | undefined>;
  activity(principal: AuthorizationPrincipal, id: string, filters: { after?: string; size: number; sort: string }): Promise<DocumentPage<unknown> | undefined>;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DOCUMENT_SORTS = new Set<DocumentReadSort>(['-updatedAt,-id','updatedAt,id','title,id','-title,-id','documentType,id','-documentType,-id']);
const VERSION_SORTS = new Set(['-versionNo,-id','versionNo,id','-createdAt,-id','createdAt,id']);
const ACTIVITY_SORTS = new Set(['-occurredAt,-id','occurredAt,id','-createdAt,-id','createdAt,id']);

export class DocumentsReadService {
  constructor(private readonly store: DocumentReadStore, private readonly secret: string) {
    if (secret.length < 32) throw new Error('Documents cursor signing secret must contain at least 32 characters.');
  }

  async list(principal: AuthorizationPrincipal, raw: DocumentReadFilters): Promise<DocumentPage<unknown>> {
    requireRead(principal, 'document.read');
    const size = pageSize(raw.size);
    const sort = raw.sort ?? '-updatedAt,-id';
    if (!DOCUMENT_SORTS.has(sort as DocumentReadSort)) invalid('sort');
    const normalized = normalizeFilters(raw);
    verifyCursor(raw.after, principal, 'listDocumentsV2', 'DOCUMENTS', sort, normalized, size, this.secret);
    return this.store.list(principal, { ...normalized, ...(raw.after === undefined ? {} : { after: raw.after }), size, sort }, 'listDocumentsV2', normalized);
  }

  async listForOrder(principal: AuthorizationPrincipal, rawOrderId: string, raw: DocumentReadFilters): Promise<DocumentPage<unknown>> {
    requireRead(principal, 'document.read');
    const orderId = documentId(rawOrderId, 'orderId');
    const size = pageSize(raw.size);
    const sort = raw.sort ?? '-updatedAt,-id';
    if (!DOCUMENT_SORTS.has(sort as DocumentReadSort)) invalid('sort');
    const normalized = normalizeFilters(raw);
    const cursorFilters = { ...normalized, orderId };
    verifyCursor(raw.after, principal, 'listOrderDocumentsV2', 'DOCUMENTS', sort, cursorFilters, size, this.secret);
    const result = await this.store.listForOrder(
      principal,
      { ...normalized, ...(raw.after === undefined ? {} : { after: raw.after }), orderId, size, sort },
      'listOrderDocumentsV2',
      cursorFilters,
    );
    if (result === undefined) throw new DomainProblemError('RESOURCE_NOT_FOUND', 404);
    return result;
  }

  async get(principal: AuthorizationPrincipal, rawId: string): Promise<Record<string, unknown>> {
    requireRead(principal, 'document.read');
    const id = documentId(rawId);
    const value = await this.store.get(principal, id);
    if (value === undefined) throw new DomainProblemError('RESOURCE_NOT_FOUND', 404);
    return value;
  }

  async versions(principal: AuthorizationPrincipal, rawId: string, raw: { after?: string; size?: number; sort?: string }): Promise<DocumentPage<unknown>> {
    requireRead(principal, 'document.read');
    const id = documentId(rawId); const size = pageSize(raw.size); const sort = raw.sort ?? '-versionNo,-id';
    if (!VERSION_SORTS.has(sort)) invalid('sort');
    verifyCursor(raw.after, principal, 'listDocumentVersionsV2', id, sort, {}, size, this.secret);
    const result = await this.store.versions(principal, id, { ...(raw.after === undefined ? {} : { after: raw.after }), size, sort });
    if (result === undefined) throw new DomainProblemError('RESOURCE_NOT_FOUND', 404);
    return result;
  }

  async activity(principal: AuthorizationPrincipal, rawId: string, raw: { after?: string; size?: number; sort?: string }): Promise<DocumentPage<unknown>> {
    requireRead(principal, 'document.read');
    const id = documentId(rawId); const size = pageSize(raw.size); const sort = raw.sort ?? '-occurredAt,-id';
    if (!ACTIVITY_SORTS.has(sort)) invalid('sort');
    verifyCursor(raw.after, principal, 'listDocumentActivityV2', id, sort, {}, size, this.secret);
    const result = await this.store.activity(principal, id, { ...(raw.after === undefined ? {} : { after: raw.after }), size, sort });
    if (result === undefined) throw new DomainProblemError('RESOURCE_NOT_FOUND', 404);
    return result;
  }
}

export function makeDocumentCursor(principal: AuthorizationPrincipal, operation: string, resource: string, sort: string, filters: object, size: number, lastTuple: { value: string; id: string }, secret: string): string {
  const payload = JSON.stringify({ version: 'v2', operation, resource, organization: principal.organizationId, scopeFingerprint: scopeFingerprint(principal), authzVersion: principal.authzVersion, sort, filters, pageSize: size, lastTuple });
  const encoded = Buffer.from(payload).toString('base64url');
  const signature = createHmac('sha256', secret).update(encoded).digest('base64url');
  return `v2.${encoded}.${signature}`;
}

export function verifyDocumentCursor(raw: string | undefined, principal: AuthorizationPrincipal, operation: string, resource: string, sort: string, filters: object, size: number, secret: string): { value: string; id: string } | undefined {
  if (raw === undefined) return undefined;
  const parts = raw.split('.');
  if (parts.length !== 3 || parts[0] !== 'v2') invalid('cursor');
  const signature = createHmac('sha256', secret).update(parts[1]!).digest('base64url');
  if (signature !== parts[2]) invalid('cursor');
  let value: Record<string, unknown>;
  try { value = JSON.parse(Buffer.from(parts[1]!, 'base64url').toString('utf8')) as Record<string, unknown>; } catch { invalid('cursor'); }
  const tuple = value.lastTuple;
  if (!isRecord(tuple) || typeof tuple.value !== 'string' || typeof tuple.id !== 'string' || !UUID.test(tuple.id) || value.version !== 'v2' || value.operation !== operation || value.resource !== resource || value.organization !== principal.organizationId || value.scopeFingerprint !== scopeFingerprint(principal) || value.authzVersion !== principal.authzVersion || value.sort !== sort || JSON.stringify(value.filters) !== JSON.stringify(filters) || value.pageSize !== size) invalid('cursor');
  return { value: tuple.value, id: tuple.id };
}

function verifyCursor(raw: string | undefined, principal: AuthorizationPrincipal, operation: string, resource: string, sort: string, filters: object, size: number, secret: string): void { verifyDocumentCursor(raw, principal, operation, resource, sort, filters, size, secret); }
function normalizeFilters(raw: DocumentReadFilters): Omit<DocumentReadFilters, 'after'|'size'|'sort'> {
  const list = (values: readonly string[] | undefined, name: string) => {
    if (values === undefined) return undefined;
    if (values.some((value) => typeof value !== 'string' || value.length === 0)) invalid(name);
    const normalized = name === 'filter[orderId]' || name === 'filter[ownerId]' ? values.map((value) => value.toLowerCase()) : values;
    return [...new Set(normalized)].sort();
  };
  const from = isoDate(raw.updatedFrom, 'filter[updatedFrom]'); const to = isoDate(raw.updatedTo, 'filter[updatedTo]');
  if (from !== undefined && to !== undefined && from >= to) invalid('filter[updatedTo]');
  const types = list(raw.types, 'filter[documentType]'); const statuses = list(raw.statuses, 'filter[status]');
  const renderStatuses = list(raw.renderStatuses, 'filter[renderStatus]'); const orderIds = list(raw.orderIds, 'filter[orderId]'); const ownerIds = list(raw.ownerIds, 'filter[ownerId]');
  return {
    ...(types === undefined ? {} : { types }), ...(statuses === undefined ? {} : { statuses }),
    ...(renderStatuses === undefined ? {} : { renderStatuses }), ...(orderIds === undefined ? {} : { orderIds }), ...(ownerIds === undefined ? {} : { ownerIds }),
    ...(from === undefined ? {} : { updatedFrom: from }), ...(to === undefined ? {} : { updatedTo: to }),
  };
}
function pageSize(value: number | undefined): number { const size = value ?? 20; if (!Number.isInteger(size) || size < 1 || size > 100) invalid('page[size]'); return size; }
function documentId(value: string, field = 'documentId'): string { if (!UUID.test(value)) invalid(field); return value.toLowerCase(); }
function isoDate(value: string | undefined, field: string): string | undefined {
  if (value === undefined) return undefined;
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,6}))?(Z|[+-]\d{2}:\d{2})$/.exec(value);
  if (match === null) invalid(field);
  const [, yearText, monthText, dayText, hourText, minuteText, secondText, fraction = '', zone] = match;
  const year = Number(yearText); const month = Number(monthText); const day = Number(dayText); const hour = Number(hourText); const minute = Number(minuteText); const second = Number(secondText);
  const instant = Date.UTC(year, month - 1, day, hour, minute, second);
  const check = new Date(instant);
  if (check.getUTCFullYear() !== year || check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day || hour > 23 || minute > 59 || second > 59) invalid(field);
  let offsetMinutes = 0;
  if (zone !== 'Z') {
    const offset = zone!;
    const sign = offset[0] === '+' ? 1 : -1; const offsetHour = Number(offset.slice(1, 3)); const offsetMinute = Number(offset.slice(4, 6));
    if (offsetHour > 14 || offsetMinute > 59 || (offsetHour === 14 && offsetMinute !== 0)) invalid(field);
    offsetMinutes = sign * (offsetHour * 60 + offsetMinute);
  }
  const utc = new Date(instant - offsetMinutes * 60_000).toISOString().slice(0, 19);
  return `${utc}.${fraction.padEnd(6, '0')}Z`;
}
function requireRead(principal: AuthorizationPrincipal, permission: string): void { if (principal.status !== 'ACTIVE') throw new DomainProblemError('AUTHENTICATION_REQUIRED', 401); if (!principal.permissions.has(permission) || !principal.scopes.has('DOCUMENT')) throw new DomainProblemError('PERMISSION_DENIED', 403); }
function scopeFingerprint(principal: AuthorizationPrincipal): string {
  const scopes = [...principal.scopes.entries()].sort(([left], [right]) => left.localeCompare(right)).map(([key, value]) => [key, { ...value, groupIds: [...value.groupIds].sort() }]);
  const permissions = [...principal.permissions].sort();
  return createHash('sha256').update(JSON.stringify({ userId: principal.userId, scopes, permissions })).digest('hex');
}
function invalid(field: string): never { throw new DomainProblemError('VALIDATION_FAILED', 400, { violations: [{ field, code: 'INVALID', message: 'The value is invalid.' }] }); }
function isRecord(value: unknown): value is Record<string, unknown> { return typeof value === 'object' && value !== null && !Array.isArray(value); }
