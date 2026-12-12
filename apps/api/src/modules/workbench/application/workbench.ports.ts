import type { components } from '../../../../../../packages/contracts/openapi/v2/review/2.2.3-review/types.js';
import type { AuthorizationPrincipal, DataScopeGrant } from '../../identity/domain/authz.js';

export type WorkbenchSummaryApi = components['schemas']['WorkbenchSummaryV2'];
export type WorkbenchSectionName = 'documents' | 'deliveries' | 'tasks';

export interface WorkbenchSummaryQuery {
  readonly asOf?: string;
  readonly timeZone?: string;
}

export interface WorkbenchSectionScopes {
  readonly documents?: DataScopeGrant;
  readonly deliveries?: DataScopeGrant;
  readonly tasks?: DataScopeGrant;
}

export interface WorkbenchSummaryReadInput {
  readonly principal: AuthorizationPrincipal;
  readonly asOf?: string;
  readonly timeZone: string;
  readonly sectionScopes: WorkbenchSectionScopes;
}

export type WorkbenchSummaryData = Pick<WorkbenchSummaryApi, 'generatedAt' | 'asOf' | 'timeZone'>
  & Partial<Pick<WorkbenchSummaryApi, 'documents' | 'deliveries' | 'tasks'>>;

export interface WorkbenchReadStore {
  readSummary(input: WorkbenchSummaryReadInput): Promise<WorkbenchSummaryData>;
}

export interface WorkbenchTimeZonePolicy {
  timeZoneForOrganization(organizationId: string): Promise<string>;
}
