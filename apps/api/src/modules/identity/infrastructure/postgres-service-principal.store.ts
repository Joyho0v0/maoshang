import { randomUUID } from 'node:crypto';
import type { Pool, PoolClient } from 'pg';
import {
  INVENTORY_LIFECYCLE_SERVICE_CODE,
  serviceCommandActor,
  type UserCommandActor,
  type ServiceCommandActor,
} from '../../../common/security/command-actor.js';

export type InventoryExpiryTenant =
  | { organizationId: string; actor: ServiceCommandActor }
  | { organizationId: string; failure: 'SERVICE_PRINCIPAL_MISSING' | 'SERVICE_PRINCIPAL_DISABLED' | 'SERVICE_PRINCIPAL_INVALID'; serviceCode: typeof INVENTORY_LIFECYCLE_SERVICE_CODE; servicePrincipalId?: string };

export type ServicePrincipalFailureCategory = 'SERVICE_PRINCIPAL_MISSING' | 'SERVICE_PRINCIPAL_DISABLED' | 'SERVICE_PRINCIPAL_INVALID';

export class ServicePrincipalValidationError extends Error {
  readonly kind = 'SERVICE_PRINCIPAL_VALIDATION' as const;

  constructor(
    readonly category: ServicePrincipalFailureCategory,
    readonly organizationId: string,
    readonly servicePrincipalId: string,
    readonly actualServiceCode?: string,
  ) {
    super(`inventory.expiry_${category.toLowerCase()}`);
    this.name = 'ServicePrincipalValidationError';
  }
}

export function isServicePrincipalValidationError(error: unknown): error is ServicePrincipalValidationError {
  if (error instanceof ServicePrincipalValidationError) return true;
  if (typeof error !== 'object' || error === null) return false;
  const value = error as Record<string, unknown>;
  return value.kind === 'SERVICE_PRINCIPAL_VALIDATION'
    && typeof value.category === 'string'
    && ['SERVICE_PRINCIPAL_MISSING', 'SERVICE_PRINCIPAL_DISABLED', 'SERVICE_PRINCIPAL_INVALID'].includes(value.category)
    && typeof value.organizationId === 'string'
    && typeof value.servicePrincipalId === 'string';
}

export interface ServicePrincipalStore {
  requireActiveInventoryLifecyclePrincipal(client: PoolClient, organizationId: string, principalId: string): Promise<ServiceCommandActor>;
  discoverInventoryLifecycleTenants(): Promise<readonly InventoryExpiryTenant[]>;
  provisionInventoryLifecyclePrincipal(client: PoolClient, organizationId: string, actor: UserCommandActor, requestId: string): Promise<ServiceCommandActor>;
}

type PrincipalRow = { organization_id: string; id: string | null; service_code: string | null; status: 'ACTIVE' | 'DISABLED' | null };

/** IAM-owned adapter. Inventory consumes the result but never provisions or mutates identity. */
export class PostgresServicePrincipalStore implements ServicePrincipalStore {
  constructor(private readonly pool: Pool) {}

  async requireActiveInventoryLifecyclePrincipal(client: PoolClient, organizationId: string, principalId: string): Promise<ServiceCommandActor> {
    const result = await client.query<PrincipalRow>(
      `SELECT sp.organization_id,sp.id,sp.service_code,sp.status
         FROM iam.service_principal sp
        WHERE sp.id=$1
        FOR SHARE`,
      [principalId],
    );
    const row = result.rows[0];
    if (row === undefined || row.id === null) throw new ServicePrincipalValidationError('SERVICE_PRINCIPAL_MISSING', organizationId, principalId);
    if (row.organization_id !== organizationId || row.service_code !== INVENTORY_LIFECYCLE_SERVICE_CODE) {
      throw new ServicePrincipalValidationError('SERVICE_PRINCIPAL_INVALID', organizationId, principalId, row.service_code ?? undefined);
    }
    if (row.status !== 'ACTIVE') throw new ServicePrincipalValidationError('SERVICE_PRINCIPAL_DISABLED', organizationId, principalId);
    const organization = await client.query<{ status: 'ACTIVE' | 'DISABLED' }>('SELECT status FROM org.organization WHERE id=$1 FOR SHARE', [organizationId]);
    if (organization.rows[0]?.status !== 'ACTIVE') throw new ServicePrincipalValidationError('SERVICE_PRINCIPAL_INVALID', organizationId, principalId);
    return serviceCommandActor(row.id);
  }

  async discoverInventoryLifecycleTenants(): Promise<readonly InventoryExpiryTenant[]> {
    const result = await this.pool.query<PrincipalRow & { has_due: boolean }>(
      `SELECT o.id AS organization_id,sp.id,sp.service_code,sp.status,
              EXISTS (
                SELECT 1 FROM inventory.reservation r
                 WHERE r.organization_id=o.id
                   AND r.status IN ('ACTIVE','PARTIALLY_CONSUMED')
                   AND r.expires_at IS NOT NULL
                   AND r.expires_at <= clock_timestamp()
              ) AS has_due
         FROM org.organization o
         JOIN LATERAL (
           SELECT 1
             FROM inventory.reservation r
            WHERE r.organization_id=o.id
              AND r.status IN ('ACTIVE','PARTIALLY_CONSUMED')
              AND r.expires_at IS NOT NULL
              AND r.expires_at <= clock_timestamp()
            LIMIT 1
         ) due ON true
         LEFT JOIN iam.service_principal sp
           ON sp.organization_id=o.id
        WHERE o.status='ACTIVE'
        ORDER BY o.id`,
      [],
    );
    return result.rows.map((row) => {
      if (row.id === null) return { organizationId: row.organization_id, failure: 'SERVICE_PRINCIPAL_MISSING' as const, serviceCode: INVENTORY_LIFECYCLE_SERVICE_CODE };
      if (row.service_code !== INVENTORY_LIFECYCLE_SERVICE_CODE) return { organizationId: row.organization_id, failure: 'SERVICE_PRINCIPAL_INVALID' as const, serviceCode: INVENTORY_LIFECYCLE_SERVICE_CODE, servicePrincipalId: row.id };
      if (row.status !== 'ACTIVE') return { organizationId: row.organization_id, failure: 'SERVICE_PRINCIPAL_DISABLED' as const, serviceCode: INVENTORY_LIFECYCLE_SERVICE_CODE, servicePrincipalId: row.id };
      return { organizationId: row.organization_id, actor: serviceCommandActor(row.id) };
    });
  }

  async provisionInventoryLifecyclePrincipal(client: PoolClient, organizationId: string, actor: UserCommandActor, requestId: string): Promise<ServiceCommandActor> {
    if (actor.kind !== 'USER') throw new Error('A USER actor is required for service principal provisioning.');
    const user = await client.query<{ organization_id: string; status: 'ACTIVE' | 'DISABLED' }>(
      `SELECT organization_id,status
         FROM iam.user_account
        WHERE organization_id=$1 AND id=$2
        FOR SHARE`,
      [organizationId, actor.userId],
    );
    if (user.rows[0]?.organization_id !== organizationId || user.rows[0]?.status !== 'ACTIVE') {
      throw new Error('An active USER actor in the organization is required for service principal provisioning.');
    }
    const result = await client.query<{ id: string }>('SELECT iam.provision_inventory_lifecycle_principal($1) AS id', [organizationId]);
    const id = result.rows[0]?.id;
    if (id === undefined) throw new ServicePrincipalValidationError('SERVICE_PRINCIPAL_MISSING', organizationId, '00000000-0000-0000-0000-000000000000');
    const principal = await this.requireActiveInventoryLifecyclePrincipal(client, organizationId, id);
    await client.query(
      `INSERT INTO audit.audit_event
        (id, organization_id, actor_kind, actor_user_id, actor_service_principal_id, action, resource_type, resource_id, outcome, request_id, after_summary)
       VALUES ($1, $2, 'USER', $3, NULL, 'identity.service_principal.provisioned', 'SERVICE_PRINCIPAL', $4, 'SUCCEEDED', $5, $6::jsonb)`,
      [randomUUID(), organizationId, actor.userId, principal.servicePrincipalId, requestId, JSON.stringify({ serviceCode: principal.serviceCode, status: 'ACTIVE' })],
    );
    return principal;
  }
}
