import { DomainProblemError } from '../../../common/http/domain-error.js';
import type { AuthorizationPrincipal, DataScopeGrant } from '../../identity/domain/authz.js';
import type { WorkbenchReadStore, WorkbenchSectionName, WorkbenchSectionScopes, WorkbenchSummaryApi, WorkbenchSummaryQuery, WorkbenchTimeZonePolicy } from './workbench.ports.js';

const SECTIONS: readonly { readonly name: WorkbenchSectionName; readonly permission: string; readonly resourceType: string; readonly key: keyof WorkbenchSectionScopes }[] = [
  { name: 'documents', permission: 'document.read', resourceType: 'DOCUMENT', key: 'documents' },
  { name: 'deliveries', permission: 'delivery.read', resourceType: 'DELIVERY', key: 'deliveries' },
  { name: 'tasks', permission: 'task.read', resourceType: 'TASK', key: 'tasks' },
];
const TIME_ZONE_PATTERN = /^[A-Za-z_]+(?:\/[A-Za-z0-9_+-]+)+$/;
const RFC3339_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?(?:Z|[+-](?:0\d|1\d|2[0-3]):[0-5]\d)$/;

export class WorkbenchQueryService {
  constructor(
    private readonly store: WorkbenchReadStore,
    private readonly timeZonePolicy: WorkbenchTimeZonePolicy,
  ) {
    if (store === null || typeof store !== 'object' || typeof store.readSummary !== 'function') throw internalError();
    if (timeZonePolicy === null || typeof timeZonePolicy !== 'object' || typeof timeZonePolicy.timeZoneForOrganization !== 'function') throw internalError();
  }

  async getSummary(principal: AuthorizationPrincipal, query: WorkbenchSummaryQuery, requestStartedAt = new Date().toISOString()): Promise<WorkbenchSummaryApi> {
    if (principal === null || principal === undefined) throw new DomainProblemError('AUTHENTICATION_REQUIRED', 401);
    if (principal.status !== 'ACTIVE' || !principal.permissions?.has('workbench.read')) throw new DomainProblemError('PERMISSION_DENIED', 403);
    const asOf = query.asOf ?? requestStartedAt;
    if (!isValidDateTime(asOf)) throw invalidQuery('asOf');

    const configuredTimeZone = query.timeZone ?? await this.timeZonePolicy.timeZoneForOrganization(principal.organizationId);
    if (!isValidTimeZone(configuredTimeZone)) throw invalidQuery('timeZone');

    const sectionScopes: WorkbenchSectionScopes = {};
    for (const section of SECTIONS) {
      if (!principal.permissions.has(section.permission)) continue;
      const grant = principal.scopes.get(section.resourceType);
      if (!validGrant(grant, section.resourceType)) throw new DomainProblemError('PERMISSION_DENIED', 403);
      Object.assign(sectionScopes, { [section.key]: grant });
    }

    const data = await this.store.readSummary({
      principal,
      asOf,
      timeZone: configuredTimeZone,
      sectionScopes,
    });
    const scopes = Object.values(sectionScopes).filter((scope): scope is DataScopeGrant => scope !== undefined);
    return {
      ...data,
      appliedScope: narrowestScope(scopes),
    };
  }
}

function validGrant(grant: DataScopeGrant | undefined, resourceType: string): grant is DataScopeGrant {
  if (grant === undefined || grant.resourceType !== resourceType) return false;
  if (!['OWN', 'GROUP_SET', 'ALL_ORG'].includes(grant.scopeType)) return false;
  return Array.isArray(grant.groupIds) && (grant.scopeType !== 'GROUP_SET' || grant.groupIds.every((id) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)));
}

function isValidDateTime(value: string): boolean {
  if (value.length > 40 || !RFC3339_PATTERN.test(value)) return false;
  const milliseconds = Date.parse(value);
  if (!Number.isFinite(milliseconds)) return false;
  const datePart = value.slice(0, 10);
  const timePart = value.slice(11, 19);
  const [year, month, day] = datePart.split('-').map(Number);
  const [hour, minute, second] = timePart.split(':').map(Number);
  if (year === undefined || month === undefined || day === undefined || hour === undefined || minute === undefined || second === undefined) return false;
  const normalized = new Date(Date.UTC(year, month - 1, day, hour, minute, second));
  return normalized.getUTCFullYear() === year && normalized.getUTCMonth() + 1 === month && normalized.getUTCDate() === day
    && hour <= 23 && minute <= 59 && second <= 59;
}

function isValidTimeZone(value: string): boolean {
  if (value.length > 64 || !TIME_ZONE_PATTERN.test(value)) return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: value }).format(0);
    return true;
  } catch {
    return false;
  }
}

function narrowestScope(scopes: readonly DataScopeGrant[]): WorkbenchSummaryApi['appliedScope'] {
  // The contract has one scope label although each section has an independent grant.
  // Report the narrowest included grant so the page never overstates its access.
  if (scopes.length === 0 || scopes.some((scope) => scope.scopeType === 'OWN')) return 'OWN';
  return scopes.some((scope) => scope.scopeType === 'GROUP_SET') ? 'GROUP_SET' : 'ALL_ORG';
}

function invalidQuery(field: string): DomainProblemError {
  return new DomainProblemError('VALIDATION_FAILED', 400, { violations: [{ field, code: 'INVALID', message: `Invalid ${field} value.` }] });
}

function internalError(): DomainProblemError {
  return new DomainProblemError('INTERNAL_ERROR', 500);
}
