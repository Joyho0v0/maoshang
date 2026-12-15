import pg from 'pg';
import { describe, expect, it } from 'vitest';
import { PostgresDeliverySnapshotReader } from '../../apps/api/src/modules/operations/delivery/infrastructure/postgres-delivery-snapshot.reader.js';

const databaseUrl = process.env.DATABASE_URL;
const organizationId = '22222222-2222-4222-8222-222222222222';
const deliveryId = '11111111-1111-4111-8111-111111111111';
const orderId = '33333333-3333-4333-8333-333333333333';
const actorId = '44444444-4444-4444-8444-444444444444';

describe.skipIf(databaseUrl === undefined)('PostgreSQL Delivery snapshot reader (future N02 fixture)', () => {
  it('reads the full signed fixture on one caller transaction client', async () => {
    if (databaseUrl === undefined) return;
    const pool = new pg.Pool({ connectionString: databaseUrl, max: 1 });
    const client = await pool.connect();
    let open = false;
    try {
      await client.query('BEGIN');
      open = true;
      await seedFixture(client);

      const reader = new PostgresDeliverySnapshotReader(client);
      const snapshot = await reader.load(organizationId, deliveryId);
      expect(snapshot).toMatchObject({
        id: deliveryId,
        organizationId,
        orderId,
        version: 3,
        fob: { sourceId: 'orders-fob-proof:fixture-7', completedAt: '2026-12-04T00:00:00.123456Z', status: 'COMPLETED' },
        milestones: expect.arrayContaining([
          expect.objectContaining({ code: 'FOB_COMPLETED', actualAt: '2026-12-04T00:00:00.123456Z' }),
          expect.objectContaining({ code: 'SHIPPED', actualAt: '2026-12-04T02:00:00.987654Z' }),
        ]),
        events: [
          expect.objectContaining({ type: 'DELIVERY_STARTED', version: 2 }),
          expect.objectContaining({ type: 'DELIVERY_MILESTONE_COMPLETED', version: 3 }),
        ],
      });
      expect(snapshot?.events).toHaveLength(2);
      await expect(client.query('SELECT txid_current()')).resolves.toMatchObject({ rows: [{ txid_current: expect.any(String) }] });
    } finally {
      if (open) await client.query('ROLLBACK');
      client.release();
      await pool.end();
    }
  });
});

async function seedFixture(client: pg.PoolClient): Promise<void> {
  await client.query(
    `INSERT INTO org.organization (id, code, name, status)
     VALUES ($1, 'DLV_READER_FIXTURE', 'Delivery reader fixture', 'ACTIVE')`,
    [organizationId],
  );
  await client.query(
    `INSERT INTO iam.user_account (id, organization_id, provider, provider_subject, username_normalized, display_name)
     VALUES ($1, $2, 'OIDC_SSO', 'delivery-reader-subject', 'delivery-reader', 'Delivery Reader')`,
    [actorId, organizationId],
  );
  await client.query(
    `INSERT INTO crm.customer (id, organization_id, name, owner_user_id, status)
     VALUES ('66666666-6666-4666-8666-666666666666', $1, 'Delivery reader customer', $2, 'APPROVED')`,
    [organizationId, actorId],
  );
  await client.query(
    `INSERT INTO orders.order_header
      (id, organization_id, customer_id, order_no, owner_user_id, currency, status, stage, total_amount, version)
     VALUES ($1, $2, '66666666-6666-4666-8666-666666666666', 'DLV-READER-01', $3, 'USD', 'FULFILLED', 'CLOSED', 0, 9)`,
    [orderId, organizationId, actorId],
  );
  await client.query(
    `INSERT INTO operations.delivery
      (id, organization_id, order_id, owner_user_id, status, current_milestone, version, created_by, updated_by)
     VALUES ($1, $2, $3, $4, 'IN_PROGRESS', 'SHIPPED', 3, $4, $4)`,
    [deliveryId, organizationId, orderId, actorId],
  );
  await client.query(
    `INSERT INTO operations.delivery_milestone
      (id, organization_id, delivery_id, code, sequence_no, status, planned_at, actual_at, location, note, completed_by)
     VALUES
      ('a1111111-1111-4111-8111-111111111111', $1, $2, 'FOB_COMPLETED', 1, 'COMPLETED', NULL, '2026-12-04T00:00:00.123456Z', NULL, NULL, $3),
      ('a2222222-2222-4222-8222-222222222222', $1, $2, 'SHIPPED', 2, 'COMPLETED', '2026-12-05T02:00:00.000001Z', '2026-12-04T02:00:00.987654Z', 'fixture port', 'original shipment note', $3),
      ('a3333333-3333-4333-8333-333333333333', $1, $2, 'ARRIVED_PORT', 3, 'PENDING', NULL, NULL, NULL, NULL, NULL),
      ('a4444444-4444-4444-8444-444444444444', $1, $2, 'RECEIVED', 4, 'PENDING', NULL, NULL, NULL, NULL, NULL)`,
    [organizationId, deliveryId, actorId],
  );
  await client.query(
    `INSERT INTO operations.delivery_event
      (id, organization_id, delivery_id, event_type, source_event_id, created_at, payload)
     VALUES
      ('b1111111-1111-4111-8111-111111111111', $1, $2, 'DELIVERY_FOB_CAPTURED', '77777777-7777-4777-8777-777777777777', '2026-12-04T00:05:00.000001Z', $3::jsonb),
      ('b3333333-3333-4333-8333-333333333333', $1, $2, 'DELIVERY_MILESTONE_COMPLETED', NULL, '2026-12-04T02:01:00.000001Z', $4::jsonb),
      ('b2222222-2222-4222-8222-222222222222', $1, $2, 'DELIVERY_STARTED', NULL, '2026-12-04T02:02:00.000001Z', $5::jsonb)`,
    [organizationId, deliveryId, JSON.stringify(capturePayload()), JSON.stringify(shippedPayload()), JSON.stringify(startPayload())],
  );
}

function common(kind: 'FOB_CAPTURE' | 'DOMAIN_EVENT'): Record<string, unknown> {
  return {
    profile: 'JOYHO40_DELIVERY_FACT_V1',
    profileVersion: 1,
    kind,
    organizationId,
    deliveryId,
    orderId,
  };
}

function capturePayload(): Record<string, unknown> {
  return {
    ...common('FOB_CAPTURE'),
    fob: { sourceId: 'orders-fob-proof:fixture-7', completedAt: '2026-12-04T00:00:00.123456Z', status: 'COMPLETED' },
    source: { owner: 'Orders', sourceKind: 'FOB_COMPLETION', sourceId: 'orders-fob-proof:fixture-7', sourceVersion: '7', sourceEventId: '77777777-7777-4777-8777-777777777777' },
  };
}

function startPayload(): Record<string, unknown> {
  return { ...common('DOMAIN_EVENT'), event: { type: 'DELIVERY_STARTED', deliveryId, status: 'IN_PROGRESS', milestone: null, actualAt: '2026-12-04T01:00:00.654321Z', version: 2 } };
}

function shippedPayload(): Record<string, unknown> {
  return { ...common('DOMAIN_EVENT'), event: { type: 'DELIVERY_MILESTONE_COMPLETED', deliveryId, status: 'IN_PROGRESS', milestone: 'SHIPPED', actualAt: '2026-12-04T02:00:00.987654Z', version: 3 } };
}
