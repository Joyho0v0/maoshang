import type { Pool, PoolClient } from 'pg';
import {
  INVENTORY_LIFECYCLE_SERVICE_CODE,
  serviceCommandActor,
  type ServiceCommandActor,
} from '../../../common/security/command-actor.js';

export type InventoryExpiryTenant =
  | { organizationId: string; actor: ServiceCommandActor }
  | { organizationId: string; failure: 'SERVICE_PRINCIPAL_MISSING' | 'SERVICE_PRINCIPAL_DISABLED' | 'SERVICE_PRINCIPAL_INVALID'; servicePrincipalId?: string };

export interface ServicePrincipalStore {
  requireActiveInventoryLifecyclePrincipal(client: PoolClient, organizationId: string, principalId: string): Promise<ServiceCommandActor>;
  discoverInventoryLifecycleTenants(): Promise<readonly InventoryExpiryTenant[]>;
  provisionInventoryLifecyclePrincipal(client: PoolClient, organizationId: string): Promise<ServiceCommandActor>;
}

type PrincipalRow = { organization_id: string; id: string | null; service_code: string | null; status: 'ACTIVE' | 'DISABLED' | null };

/** IAM-owned adapter. Inventory consumes the result but never provisions or mutates identity. */
export class PostgresServicePrincipalStore implements ServicePrincipalStore {
  constructor(private readonly pool: Pool) {}

  async requireActiveInventoryLifecyclePrincipal(client: PoolClient, organizationId: string, principalId: string): Promise<ServiceCommandActor> {
    const result = await client.query<PrincipalRow>(
      `SELECT sp.organization_id,sp.id,sp.service_code,sp.status
         FROM iam.service_principal sp
         JOIN org.organization o ON o.id=sp.organization_id AND o.status='ACTIVE'
        WHERE sp.organization_id=$1 AND sp.id=$2 AND sp.service_code=$3
        FOR SHARE`,
      [organizationId, principalId, INVENTORY_LIFECYCLE_SERVICE_CODE],
    );
    const row = result.rows[0];
    if (row === undefined || row.id === null) throw new Error('inventory.expiry_service_principal_missing');
    if (row.service_code !== INVENTORY_LIFECYCLE_SERVICE_CODE || row.organization_id !== organizationId) throw new Error('inventory.expiry_service_principal_invalid');
    if (row.status !== 'ACTIVE') throw new Error('inventory.expiry_service_principal_disabled');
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
           ON sp.organization_id=o.id AND sp.service_code=$1
        WHERE o.status='ACTIVE'
        ORDER BY o.id`,
      [INVENTORY_LIFECYCLE_SERVICE_CODE],
    );
    return result.rows.map((row) => {
      if (row.id === null) return { organizationId: row.organization_id, failure: 'SERVICE_PRINCIPAL_MISSING' as const };
      if (row.service_code !== INVENTORY_LIFECYCLE_SERVICE_CODE) return { organizationId: row.organization_id, failure: 'SERVICE_PRINCIPAL_INVALID' as const, servicePrincipalId: row.id };
      if (row.status !== 'ACTIVE') return { organizationId: row.organization_id, failure: 'SERVICE_PRINCIPAL_DISABLED' as const, servicePrincipalId: row.id };
      return { organizationId: row.organization_id, actor: serviceCommandActor(row.id) };
    });
  }

  async provisionInventoryLifecyclePrincipal(client: PoolClient, organizationId: string): Promise<ServiceCommandActor> {
    const result = await client.query<{ id: string }>('SELECT iam.provision_inventory_lifecycle_principal($1) AS id', [organizationId]);
    const id = result.rows[0]?.id;
    if (id === undefined) throw new Error('inventory.expiry_service_principal_missing');
    return this.requireActiveInventoryLifecyclePrincipal(client, organizationId, id);
  }
}
