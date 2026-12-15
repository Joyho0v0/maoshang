import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  Delivery,
  type DeliverySnapshot,
} from '../../../apps/api/src/modules/operations/delivery/domain/delivery.js';
import { DomainProblemError } from '../../../apps/api/src/common/http/domain-error.js';
import type { AuthorizationPrincipal, DataScopeGrant } from '../../../apps/api/src/modules/identity/domain/authz.js';
import { DeliveryApplicationService } from '../../../apps/api/src/modules/operations/delivery/application/delivery.service.js';
import type { DeliverySnapshotReader } from '../../../apps/api/src/modules/operations/delivery/application/delivery.ports.js';

const deliveryId = '11111111-1111-4111-8111-111111111111';
const organizationId = '22222222-2222-4222-8222-222222222222';
const orderId = '33333333-3333-4333-8333-333333333333';
const actorId = '44444444-4444-4444-8444-444444444444';
const groupId = '55555555-5555-4555-8555-555555555555';

afterEach(() => vi.restoreAllMocks());

function milestone(
  code: DeliverySnapshot['currentMilestone'],
  status: 'PENDING' | 'COMPLETED',
  actualAt: string | null = null,
) {
  return {
    code,
    sequence: ['FOB_COMPLETED', 'SHIPPED', 'ARRIVED_PORT', 'RECEIVED'].indexOf(code) + 1,
    status,
    plannedAt: null,
    actualAt,
    location: null,
    note: null,
  };
}

function snapshot(overrides: Partial<DeliverySnapshot> = {}): DeliverySnapshot {
  return {
    id: deliveryId,
    organizationId,
    orderId,
    ownerUserId: actorId,
    ownerGroupId: groupId,
    status: 'PLANNED',
    currentMilestone: 'FOB_COMPLETED',
    fob: { sourceId: orderId, completedAt: '2026-12-04T00:00:00.000Z', status: 'COMPLETED' },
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

function principal(
  permission: string = 'delivery.progress',
  scope: DataScopeGrant = { resourceType: 'DELIVERY', scopeType: 'OWN', groupIds: [] },
): AuthorizationPrincipal {
  return {
    userId: actorId,
    organizationId,
    status: 'ACTIVE',
    permissions: new Set([permission]),
    scopes: new Map([['DELIVERY', scope]]),
    authzVersion: 1,
    sessionEpoch: 1,
  };
}

function readerFor(value: DeliverySnapshot | undefined): DeliverySnapshotReader & { load: ReturnType<typeof vi.fn> } {
  return { load: vi.fn(async () => value) };
}

function context(overrides: Partial<{ principal: AuthorizationPrincipal; expectedVersion: number }> = {}) {
  return {
    principal: principal(),
    deliveryId,
    expectedVersion: 1,
    ...overrides,
  };
}

async function thrown(work: () => Promise<unknown>): Promise<unknown> {
  try {
    await work();
  } catch (error) {
    return error;
  }
  throw new Error('Expected the application operation to reject.');
}

describe('Delivery application preparation DLV-APP-01', () => {
  it('prepares a real domain start transition from one complete snapshot', async () => {
    const input = snapshot();
    const before = structuredClone(input);
    const reader = readerFor(input);
    const service = new DeliveryApplicationService(reader);
    const domainStart = vi.spyOn(Delivery.prototype, 'start');

    const proposal = await service.prepareStart(context(), { actualAt: '2026-12-04T01:00:00.000Z' });

    expect(reader.load).toHaveBeenCalledTimes(1);
    expect(reader.load).toHaveBeenCalledWith(organizationId, deliveryId);
    expect(domainStart).toHaveBeenCalledTimes(1);
    expect(proposal.operationId).toBe('startDeliveryV2');
    expect(proposal.expectedVersion).toBe(1);
    expect(proposal.transition.snapshot.version).toBe(2);
    expect(proposal.transition.snapshot.status).toBe('IN_PROGRESS');
    expect(input).toEqual(before);
  });

  it('rejects a principal with only delivery.update before loading or mutating', async () => {
    const input = snapshot();
    const reader = readerFor(input);
    const service = new DeliveryApplicationService(reader);
    const domainStart = vi.spyOn(Delivery.prototype, 'start');

    const error = await thrown(() => service.prepareStart(context({ principal: principal('delivery.update') }), { actualAt: '2026-12-04T01:00:00.000Z' }));

    expect(error).toMatchObject({ code: 'PERMISSION_DENIED', status: 403 });
    expect(reader.load).toHaveBeenCalledTimes(0);
    expect(domainStart).toHaveBeenCalledTimes(0);
  });

  it('rejects a stale expected version without invoking the domain mutation', async () => {
    const input = snapshot();
    const reader = readerFor(input);
    const service = new DeliveryApplicationService(reader);
    const domainStart = vi.spyOn(Delivery.prototype, 'start');

    const error = await thrown(() => service.prepareStart(context({ expectedVersion: 99 }), { actualAt: '2026-12-04T01:00:00.000Z' }));

    expect(error).toMatchObject({ code: 'PRECONDITION_FAILED', status: 412 });
    expect(reader.load).toHaveBeenCalledTimes(1);
    expect(domainStart).toHaveBeenCalledTimes(0);
  });

  it('prepares all three complete milestones through the real domain', async () => {
    let stored = snapshot();
    const reader = { load: vi.fn(async () => structuredClone(stored)) } as DeliverySnapshotReader & { load: ReturnType<typeof vi.fn> };
    const service = new DeliveryApplicationService(reader);
    const complete = vi.spyOn(Delivery.prototype, 'completeMilestone');

    const started = await service.prepareStart(context(), { actualAt: '2026-12-04T01:00:00.000Z' });
    stored = started.transition.snapshot;
    const completed = [] as string[];
    for (const [code, actualAt] of [
      ['SHIPPED', '2026-12-04T02:00:00.000Z'],
      ['ARRIVED_PORT', '2026-12-04T03:00:00.000Z'],
      ['RECEIVED', '2026-12-04T04:00:00.000Z'],
    ] as const) {
      const proposal = await service.prepareCompleteMilestone(
        context({ expectedVersion: stored.version }),
        code,
        { actualAt, location: `Port ${code}`, note: `note-${code}` },
      );
      stored = proposal.transition.snapshot;
      completed.push(code);
      expect(proposal.operationId).toBe('completeDeliveryMilestoneV2');
      expect(proposal.expectedVersion).toBe(stored.version - 1);
    }

    expect(completed).toEqual(['SHIPPED', 'ARRIVED_PORT', 'RECEIVED']);
    expect(stored.status).toBe('COMPLETED');
    expect(stored.version).toBe(5);
    expect(stored.events).toHaveLength(4);
    expect(reader.load).toHaveBeenCalledTimes(4);
    expect(complete).toHaveBeenCalledTimes(3);
  });

  it('allows progress without delivery.read when the DELIVERY OWN scope matches', async () => {
    const reader = readerFor(snapshot());
    const service = new DeliveryApplicationService(reader);

    const proposal = await service.prepareStart(context(), { actualAt: '2026-12-04T01:00:00.000Z' });

    expect(proposal.transition.snapshot.status).toBe('IN_PROGRESS');
    expect(reader.load).toHaveBeenCalledTimes(1);
  });

  it('accepts GROUP_SET and ALL_ORG scopes in the same organization', async () => {
    const groupService = new DeliveryApplicationService(readerFor(snapshot()));
    const groupProposal = await groupService.prepareStart(
      context({ principal: principal('delivery.progress', { resourceType: 'DELIVERY', scopeType: 'GROUP_SET', groupIds: [groupId] }) }),
      { actualAt: '2026-12-04T01:00:00.000Z' },
    );
    const allOrgService = new DeliveryApplicationService(readerFor(snapshot({ ownerUserId: null, ownerGroupId: null })));
    const allOrgProposal = await allOrgService.prepareStart(
      context({ principal: principal('delivery.progress', { resourceType: 'DELIVERY', scopeType: 'ALL_ORG', groupIds: [] }) }),
      { actualAt: '2026-12-04T01:00:00.000Z' },
    );

    expect(groupProposal.transition.snapshot.version).toBe(2);
    expect(allOrgProposal.transition.snapshot.version).toBe(2);
  });

  it.each([
    ['inactive principal', () => ({ ...principal(), status: 'DISABLED' as const }), 403],
    ['missing progress permission', () => principal('delivery.update'), 403],
    ['missing DELIVERY grant', () => ({ ...principal(), scopes: new Map() }), 403],
    ['wrong DELIVERY resource type', () => principal('delivery.progress', { resourceType: 'TASK', scopeType: 'ALL_ORG', groupIds: [] }), 403],
  ])('rejects %s before reading', async (_name, makePrincipal, status) => {
    const reader = readerFor(snapshot());
    const service = new DeliveryApplicationService(reader);

    const error = await thrown(() => service.prepareStart(context({ principal: makePrincipal() }), { actualAt: '2026-12-04T01:00:00.000Z' }));

    expect(error).toMatchObject({ code: status === 403 ? 'PERMISSION_DENIED' : 'RESOURCE_NOT_FOUND', status });
    expect(reader.load).toHaveBeenCalledTimes(0);
  });

  it('returns hidden 404 for an empty GROUP_SET without reading', async () => {
    const reader = readerFor(snapshot());
    const service = new DeliveryApplicationService(reader);

    const error = await thrown(() => service.prepareStart(
      context({ principal: principal('delivery.progress', { resourceType: 'DELIVERY', scopeType: 'GROUP_SET', groupIds: [] }) }),
      { actualAt: '2026-12-04T01:00:00.000Z' },
    ));

    expect(error).toMatchObject({ code: 'RESOURCE_NOT_FOUND', status: 404 });
    expect(reader.load).toHaveBeenCalledTimes(0);
  });

  it.each([
    ['undefined target', undefined, principal()],
    ['group outside scope', snapshot(), principal('delivery.progress', { resourceType: 'DELIVERY', scopeType: 'GROUP_SET', groupIds: ['66666666-6666-4666-8666-666666666666'] })],
    ['unassigned OWN target', snapshot({ ownerUserId: null }), principal()],
    ['cross organization target', snapshot({ organizationId: '66666666-6666-4666-8666-666666666666' }), principal()],
  ])('hides %s after at most one read', async (_name, target, targetPrincipal) => {
    const reader = readerFor(target);
    const service = new DeliveryApplicationService(reader);
    const domainStart = vi.spyOn(Delivery.prototype, 'start');

    const error = await thrown(() => service.prepareStart(context({ principal: targetPrincipal }), { actualAt: '2026-12-04T01:00:00.000Z' }));

    expect(error).toMatchObject({ code: 'RESOURCE_NOT_FOUND', status: 404 });
    expect(reader.load).toHaveBeenCalledTimes(1);
    expect(domainStart).toHaveBeenCalledTimes(0);
  });

  it.each(['start', 'complete'] as const)('returns internal error for a same-org reader target mismatch during %s', async (operation) => {
    const input = snapshot({
      ...(operation === 'complete' ? { status: 'IN_PROGRESS', version: 2 } : {}),
      id: '66666666-6666-4666-8666-666666666666',
    });
    const before = structuredClone(input);
    const reader = readerFor(input);
    const service = new DeliveryApplicationService(reader);
    const domainStart = vi.spyOn(Delivery.prototype, 'start');
    const domainComplete = vi.spyOn(Delivery.prototype, 'completeMilestone');

    const error = await thrown(() => operation === 'start'
      ? service.prepareStart(context(), { actualAt: '2026-12-04T01:00:00.000Z' })
      : service.prepareCompleteMilestone(context({ expectedVersion: 2 }), 'SHIPPED', { actualAt: '2026-12-04T02:00:00.000Z' }));

    expect(error).toMatchObject({ code: 'INTERNAL_ERROR', status: 500 });
    expect(reader.load).toHaveBeenCalledTimes(1);
    expect(domainStart).toHaveBeenCalledTimes(0);
    expect(domainComplete).toHaveBeenCalledTimes(0);
    expect(input).toEqual(before);
  });

  it('requires authentication and fails closed for a bad reader', async () => {
    const reader = readerFor(snapshot());
    const service = new DeliveryApplicationService(reader);
    const unauthenticated = await thrown(() => service.prepareStart({ principal: undefined as never, deliveryId, expectedVersion: 1 }, { actualAt: '2026-12-04T01:00:00.000Z' }));

    expect(unauthenticated).toMatchObject({ code: 'AUTHENTICATION_REQUIRED', status: 401 });
    expect(reader.load).toHaveBeenCalledTimes(0);

    const failingReader = { load: vi.fn(async () => { throw new Error('reader unavailable'); }) };
    const failingService = new DeliveryApplicationService(failingReader);
    const internal = await thrown(() => failingService.prepareStart(context(), { actualAt: '2026-12-04T01:00:00.000Z' }));
    expect(internal).toMatchObject({ code: 'INTERNAL_ERROR', status: 500 });
    expect((internal as Error).message).not.toContain('reader unavailable');
  });

  it.each(['start', 'complete'] as const)('preserves a classified reader error during %s', async (operation) => {
    const input = snapshot(operation === 'complete' ? { status: 'IN_PROGRESS', version: 2 } : {});
    const before = structuredClone(input);
    const meta = { kind: 'RESOURCE', resourceType: 'DELIVERY', resourceId: deliveryId };
    const classified = new DomainProblemError('RESOURCE_NOT_FOUND', 404, meta);
    const reader = { load: vi.fn(async () => { throw classified; }) };
    const service = new DeliveryApplicationService(reader);
    const domainStart = vi.spyOn(Delivery.prototype, 'start');
    const domainComplete = vi.spyOn(Delivery.prototype, 'completeMilestone');

    const error = await thrown(() => operation === 'start'
      ? service.prepareStart(context(), { actualAt: '2026-12-04T01:00:00.000Z' })
      : service.prepareCompleteMilestone(context({ expectedVersion: 2 }), 'SHIPPED', { actualAt: '2026-12-04T02:00:00.000Z' }));

    expect(error).toBe(classified);
    expect(error).toMatchObject({ code: 'RESOURCE_NOT_FOUND', status: 404 });
    expect((error as DomainProblemError).meta).toEqual(meta);
    expect(reader.load).toHaveBeenCalledTimes(1);
    expect(domainStart).toHaveBeenCalledTimes(0);
    expect(domainComplete).toHaveBeenCalledTimes(0);
    expect(input).toEqual(before);
  });

  it.each(['start', 'complete'] as const)('sanitizes an unclassified reader error during %s', async (operation) => {
    const input = snapshot(operation === 'complete' ? { status: 'IN_PROGRESS', version: 2 } : {});
    const before = structuredClone(input);
    const raw = new Error('reader secret detail');
    const reader = { load: vi.fn(async () => { throw raw; }) };
    const service = new DeliveryApplicationService(reader);
    const domainStart = vi.spyOn(Delivery.prototype, 'start');
    const domainComplete = vi.spyOn(Delivery.prototype, 'completeMilestone');

    const error = await thrown(() => operation === 'start'
      ? service.prepareStart(context(), { actualAt: '2026-12-04T01:00:00.000Z' })
      : service.prepareCompleteMilestone(context({ expectedVersion: 2 }), 'SHIPPED', { actualAt: '2026-12-04T02:00:00.000Z' }));

    expect(error).toBeInstanceOf(DomainProblemError);
    expect(error).toMatchObject({ code: 'INTERNAL_ERROR', status: 500 });
    expect(error).not.toBe(raw);
    expect((error as Error).message).not.toContain(raw.message);
    expect(reader.load).toHaveBeenCalledTimes(1);
    expect(domainStart).toHaveBeenCalledTimes(0);
    expect(domainComplete).toHaveBeenCalledTimes(0);
    expect(input).toEqual(before);
  });

  it('maps malformed visible snapshots and invalid internal versions to 500', async () => {
    const malformedReader = readerFor(snapshot({ fob: null }));
    const malformedService = new DeliveryApplicationService(malformedReader);
    const malformed = await thrown(() => malformedService.prepareStart(context(), { actualAt: '2026-12-04T01:00:00.000Z' }));
    expect(malformed).toMatchObject({ code: 'INTERNAL_ERROR', status: 500 });

    const invalidVersionReader = readerFor(snapshot());
    const invalidVersionService = new DeliveryApplicationService(invalidVersionReader);
    const invalidVersion = await thrown(() => invalidVersionService.prepareStart(context({ expectedVersion: 0 }), { actualAt: '2026-12-04T01:00:00.000Z' }));
    expect(invalidVersion).toMatchObject({ code: 'INTERNAL_ERROR', status: 500 });
  });

  it('returns a complete VERSION_CONFLICT meta without invoking the domain', async () => {
    const reader = readerFor(snapshot({ version: 4 }));
    const service = new DeliveryApplicationService(reader);
    const domainStart = vi.spyOn(Delivery.prototype, 'start');

    const error = await thrown(() => service.prepareStart(context({ expectedVersion: 3 }), { actualAt: '2026-12-04T01:00:00.000Z' }));

    expect(error).toMatchObject({
      code: 'PRECONDITION_FAILED',
      status: 412,
      meta: {
        kind: 'VERSION_CONFLICT',
        currentVersion: 4,
        currentEtag: '"v4"',
        resourceHref: `/api/v2/deliveries/${deliveryId}`,
      },
    });
    expect(domainStart).toHaveBeenCalledTimes(0);
  });

  it.each([
    ['blocked state', snapshot({ status: 'BLOCKED' as const }), 'startDeliveryV2', 'BLOCKED'],
    ['blocking exception', snapshot({ exceptions: [{ id: 'exception-1', category: 'CUSTOMS', severity: 'HIGH', summary: 'blocked', status: 'OPEN', resolution: null }] }), 'startDeliveryV2', 'PLANNED'],
  ])('maps %s to a typed state conflict', async (_name, input, _operation, state) => {
    const reader = readerFor(input);
    const service = new DeliveryApplicationService(reader);
    const error = await thrown(() => service.prepareStart(context(), { actualAt: '2026-12-04T01:00:00.000Z' }));

    expect(error).toMatchObject({
      code: 'STATE_CONFLICT',
      status: 409,
      meta: {
        kind: 'STATE_CONFLICT',
        resourceType: 'DELIVERY',
        resourceId: deliveryId,
        currentState: state,
      },
    });
  });

  it('maps complete invalid actualAt to validation and start invalid actualAt to internal', async () => {
    const completeReader = readerFor(snapshot({ status: 'IN_PROGRESS', currentMilestone: 'FOB_COMPLETED' }));
    const completeService = new DeliveryApplicationService(completeReader);
    const validation = await thrown(() => completeService.prepareCompleteMilestone(context(), 'SHIPPED', { actualAt: 'not-a-date' }));
    expect(validation).toMatchObject({
      code: 'VALIDATION_FAILED',
      status: 400,
    });
    expect((validation as DomainProblemError).meta).toEqual({
      kind: 'VALIDATION',
      violations: [{ field: 'actualAt', code: 'INVALID_ACTUAL_AT', message: 'actualAt must be a valid timestamp.' }],
    });

    const startService = new DeliveryApplicationService(readerFor(snapshot()));
    const internal = await thrown(() => startService.prepareStart(context(), { actualAt: 'not-a-date' }));
    expect(internal).toMatchObject({ code: 'INTERNAL_ERROR', status: 500 });
  });

  it('maps out-of-order complete without changing the reader snapshot', async () => {
    const input = snapshot({ status: 'IN_PROGRESS' });
    const before = structuredClone(input);
    const reader = readerFor(input);
    const service = new DeliveryApplicationService(reader);
    const error = await thrown(() => service.prepareCompleteMilestone(context(), 'ARRIVED_PORT', { actualAt: '2026-12-04T03:00:00.000Z' }));

    expect(error).toMatchObject({
      code: 'STATE_CONFLICT',
      status: 409,
      meta: { reasonCode: 'MILESTONE_OUT_OF_ORDER', currentState: 'IN_PROGRESS' },
    });
    expect(input).toEqual(before);
  });

  it('maps already-completed and terminal domain states without a proposal', async () => {
    const alreadyCompleted = snapshot({
      status: 'IN_PROGRESS',
      currentMilestone: 'SHIPPED',
      milestones: [
        milestone('FOB_COMPLETED', 'COMPLETED', '2026-12-04T00:00:00.000Z'),
        milestone('SHIPPED', 'COMPLETED', '2026-12-04T02:00:00.000Z'),
        milestone('ARRIVED_PORT', 'PENDING'),
        milestone('RECEIVED', 'PENDING'),
      ],
      version: 2,
    });
    const alreadyService = new DeliveryApplicationService(readerFor(alreadyCompleted));
    const duplicate = await thrown(() => alreadyService.prepareCompleteMilestone(context({ expectedVersion: 2 }), 'SHIPPED', { actualAt: '2026-12-04T02:30:00.000Z' }));
    expect(duplicate).toMatchObject({ code: 'STATE_CONFLICT', status: 409, meta: { reasonCode: 'MILESTONE_ALREADY_COMPLETED' } });

    const terminal = snapshot({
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
    const terminalService = new DeliveryApplicationService(readerFor(terminal));
    const terminalError = await thrown(() => terminalService.prepareCompleteMilestone(context({ expectedVersion: 4 }), 'RECEIVED', { actualAt: '2026-12-04T05:00:00.000Z' }));
    expect(terminalError).toMatchObject({ code: 'STATE_CONFLICT', status: 409, meta: { reasonCode: 'INVALID_STATE', currentState: 'COMPLETED' } });
  });

  it('keeps the proposal and reader input deeply isolated', async () => {
    const input = snapshot();
    const before = structuredClone(input);
    const reader = readerFor(input);
    const service = new DeliveryApplicationService(reader);
    const proposal = await service.prepareStart(context(), { actualAt: '2026-12-04T01:00:00.000Z' });

    const mutable = proposal.transition.snapshot as unknown as { status: string; events: unknown[]; milestones: Array<{ note: string | null }> };
    mutable.status = 'COMPLETED';
    mutable.events.push({});
    mutable.milestones[0]!.note = 'caller mutation';

    expect(input).toEqual(before);
    expect(reader.load).toHaveBeenCalledTimes(1);
  });
});
