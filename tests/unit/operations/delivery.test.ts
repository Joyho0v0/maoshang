import { describe, expect, it } from 'vitest';
import {
  Delivery,
  DeliveryDomainError,
  type DeliverySnapshot,
} from '../../../apps/api/src/modules/operations/delivery/domain/delivery.js';

const deliveryId = 'delivery-001';
const organizationId = 'org-001';
const orderId = 'order-001';
const ownerGroupId = 'group-001';
const ownerUserId = 'user-001';

function milestone(
  code: DeliverySnapshot['currentMilestone'],
  status: 'PENDING' | 'COMPLETED',
  actualAt: string | null = null,
) {
  return { code, sequence: ['FOB_COMPLETED', 'SHIPPED', 'ARRIVED_PORT', 'RECEIVED'].indexOf(code) + 1, status, plannedAt: null, actualAt, location: null, note: null };
}

function snapshot(overrides: Partial<DeliverySnapshot> = {}): DeliverySnapshot {
  return {
    id: deliveryId,
    organizationId,
    orderId,
    ownerUserId,
    ownerGroupId,
    status: 'PLANNED',
    currentMilestone: 'FOB_COMPLETED',
    fob: { sourceId: 'order-fob-001', completedAt: '2026-12-04T00:00:00.000Z', status: 'COMPLETED' },
    milestones: [
      milestone('FOB_COMPLETED', 'COMPLETED', '2026-12-04T00:00:00.000Z'),
      milestone('SHIPPED', 'PENDING'),
      milestone('ARRIVED_PORT', 'PENDING'),
      milestone('RECEIVED', 'PENDING'),
    ],
    exceptions: [],
    events: [],
    version: 1,
    ...overrides,
  } as DeliverySnapshot;
}

function domainError(action: () => unknown, code: string): void {
  let caught: unknown;
  try {
    action();
  } catch (error) {
    caught = error;
  }
  expect(caught).toBeInstanceOf(DeliveryDomainError);
  expect(caught).toMatchObject({ code });
}

function domainErrorOracle(action: () => unknown, code: string): { calls: number; accepted: boolean } {
  let calls = 0;
  let accepted = false;
  try {
    domainError(() => {
      calls += 1;
      return action();
    }, code);
    accepted = true;
  } catch {
    accepted = false;
  }
  return { calls, accepted };
}

describe('Delivery domain DLV-DOM-01', () => {
  it('starts from a complete FOB snapshot and completes milestones in order', () => {
    const delivery = Delivery.fromSnapshot(snapshot());

    const started = delivery.start({ actualAt: '2026-12-04T01:00:00.000Z' });
    expect(started.snapshot.status).toBe('IN_PROGRESS');
    expect(started.snapshot.currentMilestone).toBe('FOB_COMPLETED');
    expect(started.event.type).toBe('DELIVERY_STARTED');

    const shipped = delivery.completeMilestone('SHIPPED', { actualAt: '2026-12-04T02:00:00.000Z', location: 'Port A' });
    expect(shipped.snapshot.status).toBe('IN_PROGRESS');
    expect(shipped.snapshot.currentMilestone).toBe('SHIPPED');
    expect(shipped.snapshot.milestones[1]).toMatchObject({ code: 'SHIPPED', status: 'COMPLETED', actualAt: '2026-12-04T02:00:00.000Z', location: 'Port A' });

    delivery.completeMilestone('ARRIVED_PORT', { actualAt: '2026-12-04T03:00:00.000Z' });
    const received = delivery.completeMilestone('RECEIVED', { actualAt: '2026-12-04T04:00:00.000Z' });
    expect(received.snapshot.status).toBe('COMPLETED');
    expect(received.snapshot.currentMilestone).toBe('RECEIVED');
    expect(received.snapshot.version).toBe(5);
    expect(received.snapshot.events.map((event) => event.type)).toEqual([
      'DELIVERY_STARTED',
      'DELIVERY_MILESTONE_COMPLETED',
      'DELIVERY_MILESTONE_COMPLETED',
      'DELIVERY_MILESTONE_COMPLETED',
    ]);
  });

  it('does not allow progress while blocked by an open high or critical exception', () => {
    for (const severity of ['HIGH', 'CRITICAL'] as const) {
      const delivery = Delivery.fromSnapshot(snapshot({
        exceptions: [{ id: `exception-${severity}`, category: 'CUSTOMS', severity, summary: 'Blocked', status: 'OPEN', resolution: null }],
      }));

      domainError(() => delivery.start({ actualAt: '2026-12-04T01:00:00.000Z' }), 'BLOCKING_EXCEPTION');
      expect(delivery.snapshot().status).toBe('PLANNED');
      expect(delivery.snapshot().version).toBe(1);
    }
  });

  it('allows low, medium, and resolved exceptions without treating them as blockers', () => {
    for (const exception of [
      { id: 'low', category: 'CUSTOMS', severity: 'LOW' as const, summary: 'Low', status: 'OPEN' as const, resolution: null },
      { id: 'medium', category: 'CUSTOMS', severity: 'MEDIUM' as const, summary: 'Medium', status: 'OPEN' as const, resolution: null },
      { id: 'resolved', category: 'CUSTOMS', severity: 'CRITICAL' as const, summary: 'Resolved', status: 'RESOLVED' as const, resolution: 'Closed' },
    ]) {
      const delivery = Delivery.fromSnapshot(snapshot({ exceptions: [exception] }));
      expect(delivery.start({ actualAt: '2026-12-04T01:00:00.000Z' }).snapshot.status).toBe('IN_PROGRESS');
    }
  });

  it('rejects duplicate and out-of-order milestone completion atomically', () => {
    const delivery = Delivery.fromSnapshot(snapshot());
    delivery.start({ actualAt: '2026-12-04T01:00:00.000Z' });
    const before = delivery.snapshot();

    domainError(() => delivery.completeMilestone('ARRIVED_PORT', { actualAt: '2026-12-04T03:00:00.000Z' }), 'MILESTONE_OUT_OF_ORDER');
    expect(delivery.snapshot()).toEqual(before);

    delivery.completeMilestone('SHIPPED', { actualAt: '2026-12-04T02:00:00.000Z' });
    const completed = delivery.snapshot();
    domainError(() => delivery.completeMilestone('SHIPPED', { actualAt: '2026-12-04T02:30:00.000Z' }), 'MILESTONE_ALREADY_COMPLETED');
    expect(delivery.snapshot()).toEqual(completed);
  });

  it('skips the first pending middle milestone without inventing actual facts and continues in order', () => {
    const delivery = Delivery.fromSnapshot(snapshot({ status: 'IN_PROGRESS', version: 2 }));

    const skipped = delivery.skipMilestone('SHIPPED', { reason: 'Carrier cancelled the sailing.' });
    expect(skipped.snapshot.milestones[1]).toMatchObject({
      code: 'SHIPPED', status: 'SKIPPED', actualAt: null, location: null, note: null,
    });
    expect(skipped.snapshot.currentMilestone).toBe('FOB_COMPLETED');
    expect(skipped.snapshot.version).toBe(3);
    expect(skipped.snapshot.events).toEqual([]);

    const arrived = delivery.completeMilestone('ARRIVED_PORT', { actualAt: '2026-12-04T03:00:00.000Z' });
    expect(arrived.snapshot.milestones.map(({ status }) => status)).toEqual(['COMPLETED', 'SKIPPED', 'COMPLETED', 'PENDING']);
    expect(arrived.snapshot.currentMilestone).toBe('ARRIVED_PORT');
    expect(arrived.snapshot.version).toBe(4);
  });

  it.each(['FOB_COMPLETED', 'RECEIVED'] as const)('rejects skipping %s without changing the aggregate', (code) => {
    const delivery = Delivery.fromSnapshot(snapshot({ status: 'IN_PROGRESS', version: 2 }));
    const before = delivery.snapshot();

    domainError(() => delivery.skipMilestone(code, { reason: 'Not allowed.' }), 'MILESTONE_NOT_SKIPPABLE');
    expect(delivery.snapshot()).toEqual(before);
  });

  it('rejects a blank skip reason without changing the aggregate', () => {
    const delivery = Delivery.fromSnapshot(snapshot({ status: 'IN_PROGRESS', version: 2 }));
    const before = delivery.snapshot();

    domainError(() => delivery.skipMilestone('SHIPPED', { reason: ' \t ' }), 'INVALID_SKIP_REASON');
    expect(delivery.snapshot()).toEqual(before);
  });

  it('requires the FOB source and complete ordered milestone input', () => {
    domainError(() => Delivery.fromSnapshot(snapshot({ fob: null })), 'MISSING_FOB_SOURCE');
    domainError(() => Delivery.fromSnapshot(snapshot({ milestones: [milestone('FOB_COMPLETED', 'COMPLETED')] })), 'INCOMPLETE_INPUT');
    domainError(() => Delivery.fromSnapshot(snapshot({ exceptions: undefined as never })), 'INCOMPLETE_INPUT');
    domainError(() => Delivery.fromSnapshot(snapshot({ milestones: [
      milestone('FOB_COMPLETED', 'COMPLETED', '2026-12-04T00:00:00.000Z'),
      milestone('ARRIVED_PORT', 'PENDING'),
      milestone('SHIPPED', 'PENDING'),
      milestone('RECEIVED', 'PENDING'),
    ] })), 'INVALID_MILESTONE_ORDER');
  });

  it('rejects terminal states and preserves the completed facts', () => {
    const completed = snapshot({
      status: 'COMPLETED',
      currentMilestone: 'RECEIVED',
      milestones: [
        milestone('FOB_COMPLETED', 'COMPLETED', '2026-12-04T00:00:00.000Z'),
        milestone('SHIPPED', 'COMPLETED', '2026-12-04T02:00:00.000Z'),
        milestone('ARRIVED_PORT', 'COMPLETED', '2026-12-04T03:00:00.000Z'),
        milestone('RECEIVED', 'COMPLETED', '2026-12-04T04:00:00.000Z'),
      ],
      version: 4,
    });
    const delivery = Delivery.fromSnapshot(completed);
    const before = delivery.snapshot();

    domainError(() => delivery.start({ actualAt: '2026-12-04T05:00:00.000Z' }), 'INVALID_STATE');
    domainError(() => delivery.completeMilestone('RECEIVED', { actualAt: '2026-12-04T05:00:00.000Z' }), 'INVALID_STATE');
    expect(delivery.snapshot()).toEqual(before);
  });

  it('accepts explicit actualAt only and never overwrites a completed timestamp', () => {
    const delivery = Delivery.fromSnapshot(snapshot());
    delivery.start({ actualAt: '2026-12-04T01:00:00.000Z' });
    delivery.completeMilestone('SHIPPED', { actualAt: '2026-12-04T02:00:00.123Z' });

    expect(delivery.snapshot().milestones[0]!.actualAt).toBe('2026-12-04T00:00:00.000Z');
    expect(delivery.snapshot().milestones[1]!.actualAt).toBe('2026-12-04T02:00:00.123Z');
    domainError(() => delivery.completeMilestone('ARRIVED_PORT', { actualAt: '' }), 'INVALID_ACTUAL_AT');
    domainError(() => delivery.completeMilestone('ARRIVED_PORT', { actualAt: 'not-a-date' }), 'INVALID_ACTUAL_AT');
  });

  it('returns isolated immutable snapshots and keeps event/result state consistent', () => {
    const input = snapshot();
    const delivery = Delivery.fromSnapshot(input);
    const started = delivery.start({ actualAt: '2026-12-04T01:00:00.000Z' });

    expect(input.status).toBe('PLANNED');
    expect(started.event.deliveryId).toBe(deliveryId);
    expect(started.event.version).toBe(started.snapshot.version);
    expect(started.event.status).toBe(started.snapshot.status);

    const mutableSnapshot = started.snapshot as unknown as {
      status: string;
      milestones: Array<{ status: string }>;
      events: unknown[];
    };
    mutableSnapshot.status = 'COMPLETED';
    mutableSnapshot.milestones[0]!.status = 'PENDING';
    mutableSnapshot.events.push(started.event);
    expect(delivery.snapshot().status).toBe('IN_PROGRESS');
    expect(delivery.snapshot().milestones[0]!.status).toBe('COMPLETED');
    expect(delivery.snapshot().events).toHaveLength(1);
  });

  it('rejects an already BLOCKED or CANCELLED aggregate without partial mutation', () => {
    for (const status of ['BLOCKED', 'CANCELLED'] as const) {
      const delivery = Delivery.fromSnapshot(snapshot({ status }));
      const before = delivery.snapshot();
      domainError(() => delivery.completeMilestone('SHIPPED', { actualAt: '2026-12-04T02:00:00.000Z' }), 'INVALID_STATE');
      expect(delivery.snapshot()).toEqual(before);
    }
  });

  it('rejects an IN_PROGRESS snapshot after RECEIVED without mutating input bytes', () => {
    const delivery = Delivery.fromSnapshot(snapshot());
    delivery.start({ actualAt: '2026-12-04T01:00:00.000Z' });
    delivery.completeMilestone('SHIPPED', { actualAt: '2026-12-04T02:00:00.000Z' });
    delivery.completeMilestone('ARRIVED_PORT', { actualAt: '2026-12-04T03:00:00.000Z' });
    delivery.completeMilestone('RECEIVED', { actualAt: '2026-12-04T04:00:00.000Z' });

    const invalid = delivery.snapshot() as unknown as MutableSnapshot;
    invalid.status = 'IN_PROGRESS';
    const before = structuredClone(invalid);

    domainError(() => Delivery.fromSnapshot(invalid as unknown as DeliverySnapshot), 'INVALID_SNAPSHOT');
    expect(invalid).toEqual(before);
  });

  it('accepts generated event snapshots', () => {
    const delivery = Delivery.fromSnapshot(snapshot());
    delivery.start({ actualAt: '2026-12-04T01:00:00.000Z' });
    const valid = delivery.snapshot();
    expect(Delivery.fromSnapshot(valid).snapshot()).toEqual(valid);
  });

  it.each([
    ['foreign event deliveryId', 'INVALID_SNAPSHOT', (candidate: MutableSnapshot) => { candidate.events[0]!.deliveryId = 'other-delivery'; }],
    ['future event version', 'INVALID_SNAPSHOT', (candidate: MutableSnapshot) => { candidate.events[0]!.version = candidate.version + 1; }],
    ['unknown event type', 'INVALID_SNAPSHOT', (candidate: MutableSnapshot) => { candidate.events[0]!.type = 'BOGUS'; }],
    ['missing event actualAt', 'INCOMPLETE_INPUT', (candidate: MutableSnapshot) => { Reflect.deleteProperty(candidate.events[0]!, 'actualAt'); }],
    ['null event', 'INCOMPLETE_INPUT', (candidate: MutableSnapshot) => { candidate.events[0] = null; }],
  ] as const)('rejects malformed generated event: %s', (_name, expectedCode, mutate) => {
    const delivery = Delivery.fromSnapshot(snapshot());
    delivery.start({ actualAt: '2026-12-04T01:00:00.000Z' });
    const candidate = structuredClone(delivery.snapshot()) as unknown as MutableSnapshot;
    mutate(candidate);
    const before = structuredClone(candidate);

    domainError(() => Delivery.fromSnapshot(candidate as unknown as DeliverySnapshot), expectedCode);
    expect(candidate).toEqual(before);
  });

  it.each([
    ['ownerUserId', (candidate: MutableSnapshot) => { Reflect.deleteProperty(candidate, 'ownerUserId'); }],
    ['ownerGroupId', (candidate: MutableSnapshot) => { Reflect.deleteProperty(candidate, 'ownerGroupId'); }],
    ['plannedAt', (candidate: MutableSnapshot) => { Reflect.deleteProperty(candidate.milestones[1]!, 'plannedAt'); }],
    ['location', (candidate: MutableSnapshot) => { Reflect.deleteProperty(candidate.milestones[1]!, 'location'); }],
    ['note', (candidate: MutableSnapshot) => { Reflect.deleteProperty(candidate.milestones[1]!, 'note'); }],
  ] as const)('rejects snapshot missing nullable field: %s', (_name, change) => {
    const candidate = structuredClone(snapshot()) as unknown as MutableSnapshot;
    change(candidate);
    const before = structuredClone(candidate);

    domainError(() => Delivery.fromSnapshot(candidate as unknown as DeliverySnapshot), 'INCOMPLETE_INPUT');
    expect(candidate).toEqual(before);
  });

  it('domainError invokes each action once and rejects wrong-code or success controls', () => {
    expect(domainErrorOracle(() => { throw new DeliveryDomainError('MISSING_FOB_SOURCE'); }, 'MISSING_FOB_SOURCE'))
      .toEqual({ calls: 1, accepted: true });
    expect(domainErrorOracle(() => { throw new DeliveryDomainError('INVALID_STATE'); }, 'MISSING_FOB_SOURCE'))
      .toEqual({ calls: 1, accepted: false });
    expect(domainErrorOracle(() => undefined, 'MISSING_FOB_SOURCE'))
      .toEqual({ calls: 1, accepted: false });
  });
});

type MutableSnapshot = {
  version: number;
  events: Array<Record<string, unknown> | null>;
  milestones: Array<Record<string, unknown>>;
  [key: string]: unknown;
};
