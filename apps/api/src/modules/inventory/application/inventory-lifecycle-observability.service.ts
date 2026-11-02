import type { PoolClient } from 'pg';
import { AuthorizationDeniedError, type AuthorizationPrincipal } from '../../identity/domain/authz.js';

export type LifecycleRunKind = 'EXPIRY' | 'RECONCILIATION';
export type LifecycleRunStatus = 'RUNNING' | 'SUCCEEDED' | 'UNHEALTHY' | 'FAILED';
export type LifecycleAlertDeliveryStatus = 'PENDING' | 'CLAIMED' | 'PUBLISHED' | 'FAILED';
export interface LifecycleAlertDeliveryClaim {
  eventId: string;
  ownerToken: Buffer;
}
export type LifecycleAlertDeliveryBeginResult =
  | { status: 'CLAIMED'; claim: LifecycleAlertDeliveryClaim }
  | { status: 'RETRY_AT'; retryAt: string }
  | { status: 'ALREADY_PUBLISHED' };
export type LifecycleFailureCode =
  | 'SERVICE_PRINCIPAL_MISSING'
  | 'SERVICE_PRINCIPAL_DISABLED'
  | 'SERVICE_PRINCIPAL_INVALID'
  | 'LEASE_EXPIRED'
  | 'EXPIRY_EXECUTION_FAILED'
  | 'RECONCILIATION_EXECUTION_FAILED'
  | 'RECONCILIATION_MISMATCH'
  | 'ALERT_SINK_UNAVAILABLE';

export interface LifecycleRunClaim {
  runId: string;
  organizationId: string;
  runKind: LifecycleRunKind;
  workerRunId: string;
  requestId: string;
  servicePrincipalId: string;
  ownerToken: Buffer;
}

export interface LifecycleRunReplay {
  replayed: true;
  runId: string;
  organizationId: string;
  runKind: LifecycleRunKind;
  workerRunId: string;
  requestId: string;
  servicePrincipalId: string | null;
  status: Exclude<LifecycleRunStatus, 'RUNNING'>;
  failureCode: LifecycleFailureCode | null;
  details: Record<string, unknown>;
}

export type LifecycleRunBeginResult = LifecycleRunClaim | LifecycleRunReplay;

export interface LifecycleRunStateView {
  organizationId: string;
  runKind: LifecycleRunKind;
  version: number;
  activeRunId: string | null;
  claimExpiresAt: string | null;
  consecutiveFailureCount: number;
  totalFailureCount: number;
  lastStartedAt: string | null;
  lastSuccessAt: string | null;
  lastFailureAt: string | null;
  lastFailureCode: LifecycleFailureCode | null;
}

export interface LifecycleRunView {
  id: string;
  organizationId: string;
  runKind: LifecycleRunKind;
  workerRunId: string;
  requestId: string;
  servicePrincipalId: string | null;
  observedServicePrincipalId: string | null;
  status: LifecycleRunStatus;
  failureCode: LifecycleFailureCode | null;
  details: Record<string, unknown>;
  startedAt: string;
  completedAt: string | null;
}

export interface LifecycleRunBatchView {
  id: string;
  runId: string;
  runKind: LifecycleRunKind;
  sequence: number;
  status: Exclude<LifecycleRunStatus, 'RUNNING'>;
  examined: number | null;
  released: number | null;
  skipped: number | null;
  checked: number | null;
  mismatchCount: number | null;
  fullMismatchCount: number | null;
  detailsTruncated: boolean;
  failureCode: LifecycleFailureCode | null;
  startedAt: string;
  completedAt: string;
}

export interface LifecycleMismatchView {
  runId: string;
  balanceId: string;
  skuId: string;
  locationId: string;
  actualOnHand: string;
  expectedOnHand: string;
  actualReserved: string;
  movementReserved: string;
  activeReserved: string;
  observedAt: string;
}

export interface LifecycleIncidentView {
  id: string;
  organizationId: string;
  alertType: string;
  subjectKey: string;
  status: 'OPEN' | 'RESOLVED';
  severity: 'WARNING' | 'ERROR' | 'CRITICAL';
  episode: number;
  occurrenceCount: number;
  firstSeenAt: string;
  lastSeenAt: string;
  resolvedAt: string | null;
  nextNotificationAt: string | null;
  lastDeliveryStatus: LifecycleAlertDeliveryStatus | null;
  lastDeliveryAttempts: number | null;
  lastDeliveryError: string | null;
  lastPublishedAt: string | null;
}

export interface LifecycleRunDetails extends LifecycleRunView {
  batches: readonly LifecycleRunBatchView[];
  mismatches: readonly LifecycleMismatchView[];
  incidents: readonly LifecycleIncidentView[];
  mismatchNextCursor: { observedAt: string; balanceId: string } | null;
}

export interface ExpiryBatchInput {
  examined: number;
  released: number;
  skipped: number;
}

export interface LifecycleReconciliationBatchInput {
  checked: number;
  fullMismatchCount: number;
  mismatches: readonly Omit<LifecycleMismatchView, 'observedAt'>[];
  detailsTruncated?: boolean;
}

export interface LifecycleBeginInput {
  organizationId: string;
  runKind: LifecycleRunKind;
  workerRunId: string;
  requestId: string;
  servicePrincipalId: string;
}

export interface LifecycleDiscoveryFailureInput {
  organizationId: string;
  runKind: LifecycleRunKind;
  workerRunId: string;
  requestId: string;
  failureCode: Extract<LifecycleFailureCode, 'SERVICE_PRINCIPAL_MISSING' | 'SERVICE_PRINCIPAL_DISABLED' | 'SERVICE_PRINCIPAL_INVALID'>;
  observedServicePrincipalId?: string;
  details?: Record<string, unknown>;
}

export interface LifecycleFinishInput {
  claim: LifecycleRunClaim;
  status: Exclude<LifecycleRunStatus, 'RUNNING'>;
  failureCode?: LifecycleFailureCode;
  details?: Record<string, unknown>;
}

export interface InventoryLifecycleObservabilityStore {
  beginRun(input: LifecycleBeginInput): Promise<LifecycleRunBeginResult>;
  recordDiscoveryFailure(input: LifecycleDiscoveryFailureInput): Promise<void>;
  recordExpiryBatch(client: PoolClient, claim: LifecycleRunClaim, input: ExpiryBatchInput): Promise<void>;
  recordReconciliationBatch(client: PoolClient, claim: LifecycleRunClaim, input: LifecycleReconciliationBatchInput): Promise<void>;
  heartbeat(claim: LifecycleRunClaim): Promise<void>;
  finishRun(input: LifecycleFinishInput): Promise<void>;
  beginAlertDelivery(eventId: string): Promise<LifecycleAlertDeliveryBeginResult>;
  markAlertDeliveryPublished(eventId: string, ownerToken: Buffer): Promise<void>;
  markAlertDeliveryFailed(eventId: string, error: unknown, ownerToken: Buffer): Promise<void>;
  retain(input: { organizationId?: string; mismatchDays: number; terminalDays: number; limit: number }): Promise<{ mismatches: number; runs: number }>;
  getState(organizationId: string, runKind: LifecycleRunKind): Promise<LifecycleRunStateView | undefined>;
  listRuns(input: { organizationId: string; runKind?: LifecycleRunKind; limit: number; after?: { startedAt: string; id: string } }): Promise<readonly LifecycleRunView[]>;
  getRun(input: { organizationId: string; runId: string; mismatchLimit: number; mismatchAfter?: { observedAt: string; balanceId: string } }): Promise<LifecycleRunDetails | undefined>;
  listIncidents(input: { organizationId: string; status?: 'OPEN' | 'RESOLVED'; limit: number; after?: { lastSeenAt: string; id: string } }): Promise<readonly LifecycleIncidentView[]>;
}

export class LifecycleRunAlreadyRunningError extends Error {
  readonly code = 'LIFECYCLE_RUN_ALREADY_RUNNING' as const;

  constructor() {
    super('An inventory lifecycle run is already active.');
    this.name = 'LifecycleRunAlreadyRunningError';
  }
}

export class LifecycleRunOwnershipLostError extends Error {
  readonly code = 'LIFECYCLE_RUN_OWNERSHIP_LOST' as const;

  constructor() {
    super('The inventory lifecycle run lease is no longer owned.');
    this.name = 'LifecycleRunOwnershipLostError';
  }
}

export class LifecycleRunReplayConflictError extends Error {
  readonly code = 'LIFECYCLE_RUN_REPLAY_CONFLICT' as const;

  constructor() {
    super('The worker run was already used with a different request.');
    this.name = 'LifecycleRunReplayConflictError';
  }
}

export class LifecycleRunFinalizationConflictError extends Error {
  readonly code = 'LIFECYCLE_RUN_FINALIZATION_CONFLICT' as const;

  constructor() {
    super('The lifecycle run already has a different terminal result.');
    this.name = 'LifecycleRunFinalizationConflictError';
  }
}

export class LifecycleAlertDeliveryOwnershipLostError extends Error {
  readonly code = 'LIFECYCLE_ALERT_DELIVERY_OWNERSHIP_LOST' as const;

  constructor() {
    super('The lifecycle alert delivery lease is no longer owned.');
    this.name = 'LifecycleAlertDeliveryOwnershipLostError';
  }
}

export class InventoryLifecycleOpsQueryService {
  constructor(private readonly store: InventoryLifecycleObservabilityStore) {}

  getState(principal: AuthorizationPrincipal, organizationId: string, runKind: LifecycleRunKind): Promise<LifecycleRunStateView | undefined> {
    this.assertRead(principal, organizationId);
    return this.store.getState(organizationId, runKind);
  }

  listRuns(principal: AuthorizationPrincipal, input: { organizationId: string; runKind?: LifecycleRunKind; limit?: number; after?: { startedAt: string; id: string } }): Promise<readonly LifecycleRunView[]> {
    this.assertRead(principal, input.organizationId);
    return this.store.listRuns({ ...input, limit: Math.max(1, Math.min(100, input.limit ?? 50)) });
  }

  getRun(principal: AuthorizationPrincipal, organizationId: string, runId: string, mismatchLimit = 100, mismatchAfter?: { observedAt: string; balanceId: string }): Promise<LifecycleRunDetails | undefined> {
    this.assertRead(principal, organizationId);
    const input = { organizationId, runId, mismatchLimit: Math.max(1, Math.min(1000, mismatchLimit)) };
    return mismatchAfter === undefined
      ? this.store.getRun(input)
      : this.store.getRun({ ...input, mismatchAfter });
  }

  listIncidents(principal: AuthorizationPrincipal, input: { organizationId: string; status?: 'OPEN' | 'RESOLVED'; limit?: number; after?: { lastSeenAt: string; id: string } }): Promise<readonly LifecycleIncidentView[]> {
    this.assertRead(principal, input.organizationId);
    return this.store.listIncidents({ ...input, limit: Math.max(1, Math.min(100, input.limit ?? 50)) });
  }

  private assertRead(principal: AuthorizationPrincipal, organizationId: string): void {
    if (principal.status !== 'ACTIVE' || principal.organizationId !== organizationId) throw new AuthorizationDeniedError('ops-organization');
    if (!principal.permissions.has('inventory.read') || !principal.permissions.has('audit.read')) throw new AuthorizationDeniedError('ops-audit-permission');
    const inventory = principal.scopes.get('INVENTORY');
    const audit = principal.scopes.get('AUDIT');
    if (inventory?.scopeType !== 'ALL_ORG' || audit?.scopeType !== 'ALL_ORG') throw new AuthorizationDeniedError('ops-scope');
  }
}
