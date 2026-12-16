import type { PoolClient, QueryResult, QueryResultRow } from 'pg';
import { describe, expect, it } from 'vitest';
import { DomainProblemError } from '../../../apps/api/src/common/http/domain-error.js';
import type { AuthorizationPrincipal } from '../../../apps/api/src/modules/identity/domain/authz.js';
import { DeliveryApplicationService } from '../../../apps/api/src/modules/operations/delivery/application/delivery.service.js';
import { PostgresDeliverySnapshotReader } from '../../../apps/api/src/modules/operations/delivery/infrastructure/postgres-delivery-snapshot.reader.js';

const ORGANIZATION_ID = '22222222-2222-4222-8222-222222222222';
const OTHER_ORGANIZATION_ID = '99999999-9999-4999-8999-999999999999';
const DELIVERY_ID = '11111111-1111-4111-8111-111111111111';
const ORDER_ID = '33333333-3333-4333-8333-333333333333';
const ACTOR_ID = '44444444-4444-4444-8444-444444444444';
const SOURCE_EVENT_ID = '77777777-7777-4777-8777-777777777777';
const CAPTURE_EVENT_ID = 'b1111111-1111-4111-8111-111111111111';
const START_EVENT_ID = 'b2222222-2222-4222-8222-222222222222';
const SHIPPED_EVENT_ID = 'b3333333-3333-4333-8333-333333333333';
const SOURCE_ID = 'orders-fob-proof:fixture-7';

type Row = QueryResultRow;
type Response = { readonly rows: readonly Row[] };

class ScriptedPoolClient {
  readonly calls: Array<{ readonly text: string; readonly values: readonly unknown[] }> = [];

  constructor(readonly suppliedResponses: readonly Response[]) {}

  async query<T extends Row = Row>(text: string, values: readonly unknown[] = []): Promise<QueryResult<T>> {
    this.calls.push({ text, values });
    const response = this.suppliedResponses[this.calls.length - 1];
    if (response === undefined) throw new Error(`Unexpected query ${this.calls.length}: ${text}`);
    return {
      command: 'SELECT',
      rowCount: response.rows.length,
      oid: 0,
      fields: [],
      rows: response.rows as readonly T[] as T[],
    };
  }

  asPoolClient(): PoolClient {
    return this as unknown as PoolClient;
  }
}

function principal(): AuthorizationPrincipal {
  return {
    userId: ACTOR_ID,
    organizationId: ORGANIZATION_ID,
    status: 'ACTIVE' as const,
    permissions: new Set(['delivery.progress']),
    authzVersion: 1,
    sessionEpoch: 1,
    scopes: new Map([['DELIVERY', { resourceType: 'DELIVERY', scopeType: 'OWN', groupIds: [] }]]),
  };
}

function header(overrides: Record<string, unknown> = {}): Row {
  return {
    id: DELIVERY_ID,
    organization_id: ORGANIZATION_ID,
    order_id: ORDER_ID,
    owner_user_id: ACTOR_ID,
    owner_group_id: null,
    status: 'IN_PROGRESS',
    current_milestone: 'SHIPPED',
    version: '3',
    ...overrides,
  };
}

function milestones(planned = false): readonly Row[] {
  return [
    {
      id: 'a1111111-1111-4111-8111-111111111111', organization_id: ORGANIZATION_ID, delivery_id: DELIVERY_ID,
      code: 'FOB_COMPLETED', sequence_no: 1, status: 'COMPLETED', planned_at: null,
      actual_at: '2026-12-04T00:00:00.123456Z', location: null, note: null,
    },
    {
      id: 'a2222222-2222-4222-8222-222222222222', organization_id: ORGANIZATION_ID, delivery_id: DELIVERY_ID,
      code: 'SHIPPED', sequence_no: 2, status: planned ? 'PENDING' : 'COMPLETED',
      planned_at: '2026-12-05T02:00:00.000001Z', actual_at: planned ? null : '2026-12-04T02:00:00.987654Z',
      location: planned ? null : 'fixture port', note: planned ? null : 'original shipment note',
    },
    {
      id: 'a3333333-3333-4333-8333-333333333333', organization_id: ORGANIZATION_ID, delivery_id: DELIVERY_ID,
      code: 'ARRIVED_PORT', sequence_no: 3, status: 'PENDING', planned_at: null, actual_at: null, location: null, note: null,
    },
    {
      id: 'a4444444-4444-4444-8444-444444444444', organization_id: ORGANIZATION_ID, delivery_id: DELIVERY_ID,
      code: 'RECEIVED', sequence_no: 4, status: 'PENDING', planned_at: null, actual_at: null, location: null, note: null,
    },
  ];
}

function capture(overrides: Record<string, unknown> = {}): Row {
  return {
    id: CAPTURE_EVENT_ID,
    organization_id: ORGANIZATION_ID,
    delivery_id: DELIVERY_ID,
    event_type: 'DELIVERY_FOB_CAPTURED',
    source_event_id: SOURCE_EVENT_ID,
    source_event_type: null,
    source_aggregate_type: null,
    source_aggregate_id: null,
    created_at: '2026-12-04T00:05:00.000001Z',
    payload: {
      profile: 'JOYHO40_DELIVERY_FACT_V1', profileVersion: 1, kind: 'FOB_CAPTURE',
      organizationId: ORGANIZATION_ID, deliveryId: DELIVERY_ID, orderId: ORDER_ID,
      fob: { sourceId: SOURCE_ID, completedAt: '2026-12-04T00:00:00.123456Z', status: 'COMPLETED' },
      source: { owner: 'Orders', sourceKind: 'FOB_COMPLETION', sourceId: SOURCE_ID, sourceVersion: '7', sourceEventId: SOURCE_EVENT_ID },
    },
    ...overrides,
  };
}

function event(id: string, eventValue: Record<string, unknown>, overrides: Record<string, unknown> = {}): Row {
  return {
    id,
    organization_id: ORGANIZATION_ID,
    delivery_id: DELIVERY_ID,
    event_type: eventValue.type,
    source_event_id: null,
    source_event_type: null,
    source_aggregate_type: null,
    source_aggregate_id: null,
    created_at: '2026-12-04T02:02:00.000001Z',
    payload: {
      profile: 'JOYHO40_DELIVERY_FACT_V1', profileVersion: 1, kind: 'DOMAIN_EVENT',
      organizationId: ORGANIZATION_ID, deliveryId: DELIVERY_ID, orderId: ORDER_ID, event: eventValue,
    },
    ...overrides,
  };
}

function startEvent(): Row {
  return event(START_EVENT_ID, {
    type: 'DELIVERY_STARTED', deliveryId: DELIVERY_ID, status: 'IN_PROGRESS', milestone: null,
    actualAt: '2026-12-04T01:00:00.654321Z', version: 2,
  });
}

function shippedEvent(): Row {
  return event(SHIPPED_EVENT_ID, {
    type: 'DELIVERY_MILESTONE_COMPLETED', deliveryId: DELIVERY_ID, status: 'IN_PROGRESS', milestone: 'SHIPPED',
    actualAt: '2026-12-04T02:00:00.987654Z', version: 3,
  });
}

function responses(options: {
  readonly header?: Row | null;
  readonly milestoneRows?: readonly Row[];
  readonly exceptionRows?: readonly Row[];
  readonly eventRows?: readonly Row[];
} = {}): readonly Response[] {
  return [
    { rows: options.header === null ? [] : [options.header ?? header({ status: 'PLANNED', current_milestone: 'FOB_COMPLETED', version: '1' })] },
    { rows: options.milestoneRows ?? milestones(options.header === undefined) },
    { rows: options.exceptionRows ?? [] },
    { rows: options.eventRows ?? (options.header === undefined ? [capture()] : [capture(), shippedEvent(), startEvent()]) },
  ];
}

function readerWith(options: Parameters<typeof responses>[0] = {}, suppliedResponses?: readonly Response[]): { readonly reader: PostgresDeliverySnapshotReader; readonly client: ScriptedPoolClient } {
  const client = new ScriptedPoolClient(suppliedResponses ?? responses(options));
  return { client, reader: new PostgresDeliverySnapshotReader(client.asPoolClient()) };
}

describe('PostgresDeliverySnapshotReader', () => {
  it('reads the complete PLANNED snapshot on the caller client and prepares a start', async () => {
    const { reader, client } = readerWith();
    const before = structuredClone(responses());
    const snapshot = await reader.load(ORGANIZATION_ID, DELIVERY_ID);

    expect(snapshot).toEqual({
      id: DELIVERY_ID,
      organizationId: ORGANIZATION_ID,
      orderId: ORDER_ID,
      ownerUserId: ACTOR_ID,
      ownerGroupId: null,
      status: 'PLANNED',
      currentMilestone: 'FOB_COMPLETED',
      version: 1,
      fob: { sourceId: SOURCE_ID, completedAt: '2026-12-04T00:00:00.123456Z', status: 'COMPLETED' },
      milestones: [
        { code: 'FOB_COMPLETED', sequence: 1, status: 'COMPLETED', plannedAt: null, actualAt: '2026-12-04T00:00:00.123456Z', location: null, note: null },
        { code: 'SHIPPED', sequence: 2, status: 'PENDING', plannedAt: '2026-12-05T02:00:00.000001Z', actualAt: null, location: null, note: null },
        { code: 'ARRIVED_PORT', sequence: 3, status: 'PENDING', plannedAt: null, actualAt: null, location: null, note: null },
        { code: 'RECEIVED', sequence: 4, status: 'PENDING', plannedAt: null, actualAt: null, location: null, note: null },
      ],
      exceptions: [],
      events: [],
    });
    expect(responses()).toEqual(before);
    expect(client.calls).toHaveLength(4);
    expect(client.calls[0]?.text).toMatch(/FOR UPDATE/);
    expect(client.calls.every(({ values }) => values[0] === ORGANIZATION_ID && values[1] === DELIVERY_ID)).toBe(true);
    expect(client.calls.map(({ text }) => text).join('\n')).not.toMatch(/\b(INSERT|DELETE|BEGIN|COMMIT|ROLLBACK)\b/i);

    if (snapshot === undefined) throw new Error('Expected PLANNED snapshot.');
    const service = new DeliveryApplicationService(readerWith().reader);
    await expect(service.prepareStart({ principal: principal(), deliveryId: DELIVERY_ID, expectedVersion: 1 }, {
      actualAt: '2026-12-04T01:00:00.654321Z',
    })).resolves.toMatchObject({
      operationId: 'startDeliveryV2',
      expectedVersion: 1,
      transition: { event: { type: 'DELIVERY_STARTED', version: 2 } },
    });
  });

  it('orders two persisted events by signed version and lets the domain prepare the next milestone', async () => {
    const { reader } = readerWith({
      header: header(),
      milestoneRows: milestones(false),
      eventRows: [capture(), shippedEvent(), startEvent()],
    });
    const service = new DeliveryApplicationService(reader);

    await expect(service.prepareCompleteMilestone({ principal: principal(), deliveryId: DELIVERY_ID, expectedVersion: 3 }, 'ARRIVED_PORT', {
      actualAt: '2026-12-04T03:00:00.111111Z',
    })).resolves.toMatchObject({
      operationId: 'completeDeliveryMilestoneV2',
      expectedVersion: 3,
      transition: {
        event: { type: 'DELIVERY_MILESTONE_COMPLETED', milestone: 'ARRIVED_PORT', version: 4 },
        snapshot: { events: [{ version: 2 }, { version: 3 }, { version: 4 }] },
      },
    });
  });

  it('loads a complete TWO_EVENTS snapshot as an independent exact oracle', async () => {
    const { reader, client } = readerWith({
      header: header(),
      milestoneRows: milestones(false),
      eventRows: [capture(), shippedEvent(), startEvent()],
    });

    await expect(reader.load(ORGANIZATION_ID, DELIVERY_ID)).resolves.toMatchObject({
      status: 'IN_PROGRESS',
      version: 3,
      fob: { sourceId: SOURCE_ID, completedAt: '2026-12-04T00:00:00.123456Z', status: 'COMPLETED' },
      events: [
        { type: 'DELIVERY_STARTED', deliveryId: DELIVERY_ID, status: 'IN_PROGRESS', milestone: null, actualAt: '2026-12-04T01:00:00.654321Z', version: 2 },
        { type: 'DELIVERY_MILESTONE_COMPLETED', deliveryId: DELIVERY_ID, status: 'IN_PROGRESS', milestone: 'SHIPPED', actualAt: '2026-12-04T02:00:00.987654Z', version: 3 },
      ],
    });
    expect(client.calls).toHaveLength(4);
    expect(client.suppliedResponses[3]?.rows).toHaveLength(3);
  });

  it('hides a wrong organization before reading child collections', async () => {
    const { reader, client } = readerWith({ header: null });
    await expect(reader.load(OTHER_ORGANIZATION_ID, DELIVERY_ID)).resolves.toBeUndefined();
    expect(client.calls).toHaveLength(1);
  });

  it('maps a valid high exception through the real domain conflict', async () => {
    const { reader } = readerWith({
      header: header({ status: 'PLANNED', current_milestone: 'FOB_COMPLETED', version: '1' }),
      milestoneRows: milestones(true),
      eventRows: [capture()],
      exceptionRows: [{ id: 'e1111111-1111-4111-8111-111111111111', organization_id: ORGANIZATION_ID, delivery_id: DELIVERY_ID, category: 'CUSTOMS', severity: 'HIGH', summary: 'hold', status: 'OPEN', resolution: null }],
    });
    await expect(reader.load(ORGANIZATION_ID, DELIVERY_ID)).resolves.toMatchObject({ exceptions: [{ severity: 'HIGH', status: 'OPEN' }] });
    const service = new DeliveryApplicationService(readerWith({
      header: header({ status: 'PLANNED', current_milestone: 'FOB_COMPLETED', version: '1' }),
      milestoneRows: milestones(true),
      eventRows: [capture()],
      exceptionRows: [{ id: 'e1111111-1111-4111-8111-111111111111', organization_id: ORGANIZATION_ID, delivery_id: DELIVERY_ID, category: 'CUSTOMS', severity: 'HIGH', summary: 'hold', status: 'OPEN', resolution: null }],
    }).reader);
    await expect(service.prepareStart({ principal: principal(), deliveryId: DELIVERY_ID, expectedVersion: 1 }, {
      actualAt: '2026-12-04T01:00:00.654321Z',
    })).rejects.toMatchObject({ code: 'STATE_CONFLICT', status: 409, meta: { reasonCode: 'BLOCKING_EXCEPTION' } });
  });

  it.each([
    ['missing FOB capture', [] as readonly Row[]],
    ['unknown profile', [capture({ payload: { ...capture().payload as Record<string, unknown>, profile: 'OTHER_PROFILE' } })]],
    ['duplicate event version', [capture(), startEvent(), event('b4444444-4444-4444-8444-444444444444', {
      type: 'DELIVERY_STARTED', deliveryId: DELIVERY_ID, status: 'IN_PROGRESS', milestone: null,
      actualAt: '2026-12-04T01:00:00.654321Z', version: 2,
    })]],
    ['unsafe bigint', [capture()]],
  ])('fails closed for %s without returning a partial snapshot', async (label, eventRows) => {
    const options = label === 'missing FOB capture'
      ? { eventRows }
      : label === 'unsafe bigint'
        ? { header: header({ version: '9007199254740991' }), milestoneRows: milestones(false), eventRows }
        : { header: header(), milestoneRows: milestones(false), eventRows };
    const { reader } = readerWith(options);
    await expect(reader.load(ORGANIZATION_ID, DELIVERY_ID)).rejects.toMatchObject({ code: 'INTERNAL_ERROR', status: 500 });
  });

  it('rejects payload identity drift and preserves a producer offset string', async () => {
    const offsetCapture = capture({ payload: {
      ...capture().payload as Record<string, unknown>,
      fob: { sourceId: SOURCE_ID, completedAt: '2026-12-04T08:00:00.123456+08:00', status: 'COMPLETED' },
    } });
    const { reader } = readerWith({ header: header({ status: 'PLANNED', current_milestone: 'FOB_COMPLETED', version: '1' }), milestoneRows: milestones(true), eventRows: [offsetCapture] });
    await expect(reader.load(ORGANIZATION_ID, DELIVERY_ID)).resolves.toMatchObject({
      fob: { completedAt: '2026-12-04T08:00:00.123456+08:00' },
    });

    const drifted = capture({ payload: { ...capture().payload as Record<string, unknown>, orderId: OTHER_ORGANIZATION_ID } });
    const bad = readerWith({ header: header({ status: 'PLANNED', current_milestone: 'FOB_COMPLETED', version: '1' }), milestoneRows: milestones(true), eventRows: [drifted] });
    await expect(bad.reader.load(ORGANIZATION_ID, DELIVERY_ID)).rejects.toMatchObject({ code: 'INTERNAL_ERROR', status: 500 });
  });

  it.each(['ACKNOWLEDGED', 'CANCELLED'] as const)('rejects only the unsupported exception state %s with complete identity', async (status) => {
    const exception = readerWith({
      header: header({ status: 'PLANNED', current_milestone: 'FOB_COMPLETED', version: '1' }),
      milestoneRows: milestones(true),
      eventRows: [capture()],
      exceptionRows: [{ id: 'e1111111-1111-4111-8111-111111111111', organization_id: ORGANIZATION_ID, delivery_id: DELIVERY_ID, category: 'CUSTOMS', severity: 'HIGH', summary: 'hold', status, resolution: null }],
    });
    await expect(exception.reader.load(ORGANIZATION_ID, DELIVERY_ID)).rejects.toMatchObject({ code: 'INTERNAL_ERROR', status: 500 });
  });

  it('rejects an unsupported milestone width after its rows remain otherwise valid', async () => {
    const wide = readerWith({
      header: header({ status: 'PLANNED', current_milestone: 'FOB_COMPLETED', version: '1' }),
      milestoneRows: [...milestones(true), { ...milestones(true)[0], id: 'a5555555-5555-4555-8555-555555555555', sequence_no: 5 }],
      eventRows: [capture()],
    });
    await expect(wide.reader.load(ORGANIZATION_ID, DELIVERY_ID)).rejects.toMatchObject({ code: 'INTERNAL_ERROR', status: 500 });
  });

  it.each([
    ['non-leap February 29', '2026-02-29T00:00:00.123456Z', '2026-03-01T00:00:00.123456Z'],
    ['February 30', '2026-02-30T00:00:00.123456Z', '2026-03-02T00:00:00.123456Z'],
  ])('rejects %s before Date.parse can normalize it', async (_label, invalidJsonTime, normalizedDbTime) => {
    const lawfulFob = capture({ payload: {
      ...capture().payload as Record<string, unknown>,
      fob: { sourceId: SOURCE_ID, completedAt: normalizedDbTime, status: 'COMPLETED' },
    } });
    const lawfulMilestones = milestones(true).map((row, index) => index === 0 ? { ...row, actual_at: normalizedDbTime } : row);
    const lawful = readerWith({
      header: header({ status: 'PLANNED', current_milestone: 'FOB_COMPLETED', version: '1' }),
      milestoneRows: lawfulMilestones,
      eventRows: [lawfulFob],
    });
    await expect(lawful.reader.load(ORGANIZATION_ID, DELIVERY_ID)).resolves.toMatchObject({ fob: { completedAt: normalizedDbTime } });

    const fob = capture({ payload: {
      ...capture().payload as Record<string, unknown>,
      fob: { sourceId: SOURCE_ID, completedAt: invalidJsonTime, status: 'COMPLETED' },
    } });
    const milestoneRows = milestones(true).map((row, index) => index === 0 ? { ...row, actual_at: normalizedDbTime } : row);
    const { reader } = readerWith({
      header: header({ status: 'PLANNED', current_milestone: 'FOB_COMPLETED', version: '1' }),
      milestoneRows,
      eventRows: [fob],
    });
    await expect(reader.load(ORGANIZATION_ID, DELIVERY_ID)).rejects.toMatchObject({ code: 'INTERNAL_ERROR', status: 500 });
  });

  it('rejects event hour 24 instead of accepting a normalized instant', async () => {
    const invalidStart = event(START_EVENT_ID, {
      type: 'DELIVERY_STARTED', deliveryId: DELIVERY_ID, status: 'IN_PROGRESS', milestone: null,
      actualAt: '2026-12-04T24:00:00.000000Z', version: 2,
    });
    const { reader } = readerWith({ eventRows: [capture(), shippedEvent(), invalidStart] });
    await expect(reader.load(ORGANIZATION_ID, DELIVERY_ID)).rejects.toMatchObject({ code: 'INTERNAL_ERROR', status: 500 });
  });

  it('preserves a legal leap-day timestamp in the original JSON text', async () => {
    const leapDay = '2024-02-29T00:00:00.123456Z';
    const fob = capture({ payload: {
      ...capture().payload as Record<string, unknown>,
      fob: { sourceId: SOURCE_ID, completedAt: leapDay, status: 'COMPLETED' },
    } });
    const milestoneRows = milestones(true).map((row, index) => index === 0 ? { ...row, actual_at: leapDay } : row);
    const { reader } = readerWith({
      header: header({ status: 'PLANNED', current_milestone: 'FOB_COMPLETED', version: '1' }),
      milestoneRows,
      eventRows: [fob],
    });
    await expect(reader.load(ORGANIZATION_ID, DELIVERY_ID)).resolves.toMatchObject({ fob: { completedAt: leapDay } });
  });

  it.each(['location', 'note'] as const)('preserves empty nullable milestone %s', async (field) => {
    const planned = milestones(true);
    const milestoneRows = planned.map((row, index) => index === 1 ? { ...row, [field]: '' } : row);
    const { reader } = readerWith({
      header: header({ status: 'PLANNED', current_milestone: 'FOB_COMPLETED', version: '1' }),
      milestoneRows,
      eventRows: [capture()],
    });
    const snapshot = await reader.load(ORGANIZATION_ID, DELIVERY_ID);
    expect(snapshot).toBeDefined();
    expect(snapshot?.milestones[1]).toMatchObject({ [field]: '' });
  });

  it('preserves an empty OPEN exception resolution while RESOLVED remains domain-invalid', async () => {
    const open = readerWith({
      header: header({ status: 'PLANNED', current_milestone: 'FOB_COMPLETED', version: '1' }),
      milestoneRows: milestones(true),
      eventRows: [capture()],
      exceptionRows: [{ id: 'e1111111-1111-4111-8111-111111111111', organization_id: ORGANIZATION_ID, delivery_id: DELIVERY_ID, category: 'CUSTOMS', severity: 'LOW', summary: 'hold', status: 'OPEN', resolution: '' }],
    });
    await expect(open.reader.load(ORGANIZATION_ID, DELIVERY_ID)).resolves.toMatchObject({ exceptions: [{ status: 'OPEN', resolution: '' }] });

    const resolved = readerWith({
      header: header({ status: 'PLANNED', current_milestone: 'FOB_COMPLETED', version: '1' }),
      milestoneRows: milestones(true),
      eventRows: [capture()],
      exceptionRows: [{ id: 'e1111111-1111-4111-8111-111111111111', organization_id: ORGANIZATION_ID, delivery_id: DELIVERY_ID, category: 'CUSTOMS', severity: 'LOW', summary: 'hold', status: 'RESOLVED', resolution: '' }],
    });
    await expect(resolved.reader.load(ORGANIZATION_ID, DELIVERY_ID)).rejects.toMatchObject({ code: 'INTERNAL_ERROR', status: 500 });
  });

  it('rejects a non-string nullable text value without changing required text rules', async () => {
    const planned = milestones(true);
    const milestoneRows = planned.map((row, index) => index === 1 ? { ...row, location: 42 } : row);
    const { reader } = readerWith({
      header: header({ status: 'PLANNED', current_milestone: 'FOB_COMPLETED', version: '1' }),
      milestoneRows,
      eventRows: [capture()],
    });
    await expect(reader.load(ORGANIZATION_ID, DELIVERY_ID)).rejects.toMatchObject({ code: 'INTERNAL_ERROR', status: 500 });
  });

  it('binds deep isolation and call counts to the actual PoolClient and rows', async () => {
    const supplied = responses({ header: header(), milestoneRows: milestones(false), eventRows: [capture(), shippedEvent(), startEvent()] });
    const client = new ScriptedPoolClient(supplied);
    const unusedClient = new ScriptedPoolClient(supplied);
    const reader = new PostgresDeliverySnapshotReader(client.asPoolClient());
    const sourceBefore = structuredClone(supplied);
    const snapshot = await reader.load(ORGANIZATION_ID, DELIVERY_ID);
    expect(snapshot).toBeDefined();
    expect(client.suppliedResponses).toBe(supplied);
    expect(client.calls).toHaveLength(4);
    expect(unusedClient.calls).toHaveLength(0);
    expect(supplied).toEqual(sourceBefore);

    if (snapshot === undefined) throw new Error('Expected a TWO_EVENTS snapshot.');
    const mutableSnapshot = snapshot as unknown as {
      fob: { completedAt: string };
      milestones: Array<{ note: string | null }>;
      events: Array<{ actualAt: string }>;
    };
    mutableSnapshot.fob.completedAt = 'changed output';
    mutableSnapshot.milestones[0]!.note = 'changed output';
    mutableSnapshot.events[0]!.actualAt = 'changed output';
    expect(supplied).toEqual(sourceBefore);

    const sourceAfter = structuredClone(supplied);
    const second = await new PostgresDeliverySnapshotReader(new ScriptedPoolClient(sourceAfter).asPoolClient()).load(ORGANIZATION_ID, DELIVERY_ID);
    expect(second).toBeDefined();
    const secondBefore = structuredClone(second);
    const sourceEvent = sourceAfter[3]?.rows[1]?.payload as Record<string, unknown>;
    const sourceEventBody = sourceEvent.event as Record<string, unknown>;
    sourceEventBody.actualAt = 'changed input';
    expect(second).toEqual(secondBefore);
  });

  it('keeps classified reader errors intact for callers', async () => {
    const client = new ScriptedPoolClient([{ rows: [header()] }, { rows: [] }, { rows: [] }, { rows: [] }]);
    const error = new DomainProblemError('STATE_CONFLICT', 409, { kind: 'STATE_CONFLICT' });
    const reader = new PostgresDeliverySnapshotReader({
      query: async () => { throw error; },
    } as unknown as PoolClient);
    await expect(reader.load(ORGANIZATION_ID, DELIVERY_ID)).rejects.toBe(error);
    expect(client.calls).toHaveLength(0);
  });
});
