import type { SessionRuntime } from './session-runtime';
import { deliveryDetailFixture } from './delivery-read-fixtures';
import type { DeliveryV2 } from './delivery-read-api';
import type { ApiRequest, SessionSnapshot } from './types';
import { createDeliveryPlanApi } from './delivery-plan-api';

const editableDelivery: DeliveryV2 = {
  ...deliveryDetailFixture,
  capabilities: ['delivery.readActivity', 'delivery.update'],
};

function snapshot(capabilities: string[] = ['delivery.read', 'delivery.update']): SessionSnapshot {
  return {
    status: 'authenticated',
    epoch: 4,
    identity: {
      userId: '00000000-0000-4000-8000-000000000901',
      organizationId: editableDelivery.organizationId,
      capabilities,
      scopeSummary: { groupIds: ['group-1'] },
      authzVersion: 3,
      serverSessionEpoch: 8,
    },
  };
}

describe('DeliveryPlanApi', () => {
  it('sends only normalized plan fields with the strong ETag, CSRF contract, and one idempotency key', async () => {
    let request: ApiRequest | undefined;
    const runtime = {
      snapshot: snapshot(),
      executeCommand: vi.fn(async (value: ApiRequest) => {
        request = value;
        return { status: 200, data: editableDelivery, headers: { ETag: '"v5"', 'X-Request-ID': 'request-1' } };
      }),
      pendingCommands: { findByIdempotencyKey: vi.fn() },
    } as unknown as SessionRuntime;

    const result = await createDeliveryPlanApi(runtime).updateDelivery(editableDelivery, '"v4"', {
      plannedAt: '2026-12-20T08:00:00.000Z',
      location: null,
    });

    expect(result).toMatchObject({ kind: 'resource', data: { id: editableDelivery.id }, etag: '"v5"', requestId: 'request-1' });
    expect(request).toMatchObject({
      apiVersion: 'v2', method: 'PATCH', href: `/api/v2/deliveries/${editableDelivery.id}`,
      operationId: 'updateDeliveryV2', requiresCsrf: true,
      body: { plannedAt: '2026-12-20T08:00:00.000Z', location: null },
      etag: '"v4"', idempotencyKey: expect.any(String),
    });
  });

  it('fails closed without session/resource capability, editable state, pending milestone, strong ETag, or valid nonempty patch', async () => {
    const executeCommand = vi.fn();
    const runtime = {
      snapshot: snapshot(['delivery.read']), executeCommand,
      pendingCommands: { findByIdempotencyKey: vi.fn() },
    } as unknown as SessionRuntime;
    const api = createDeliveryPlanApi(runtime);

    await expect(api.updateDelivery(editableDelivery, '"v1"', { note: 'change' }))
      .rejects.toMatchObject({ name: 'DeliveryPlanForbiddenError' });
    (runtime as unknown as { snapshot: SessionSnapshot }).snapshot = snapshot();
    const readOnlyDelivery: DeliveryV2 = { ...editableDelivery, capabilities: ['delivery.readActivity'] };
    await expect(api.updateDelivery(readOnlyDelivery, '"v1"', { note: 'change' }))
      .rejects.toMatchObject({ name: 'DeliveryPlanForbiddenError' });
    await expect(api.updateDelivery(editableDelivery, 'W/"v1"', { note: 'change' }))
      .rejects.toMatchObject({ name: 'DeliveryPlanEtagRequiredError' });
    await expect(api.updateDelivery({ ...editableDelivery, status: 'COMPLETED' }, '"v1"', { note: 'change' }))
      .rejects.toMatchObject({ name: 'DeliveryPlanNotEditableError' });
    const completedMilestonesDelivery: DeliveryV2 = {
      ...editableDelivery,
      milestones: editableDelivery.milestones.map((milestone) => ({ ...milestone, status: 'COMPLETED' })),
    };
    await expect(api.updateDelivery(completedMilestonesDelivery, '"v1"', { note: 'change' }))
      .rejects.toMatchObject({ name: 'DeliveryPlanNotEditableError' });
    await expect(api.updateDelivery(editableDelivery, '"v1"', {}))
      .rejects.toMatchObject({ name: 'DeliveryPlanRequestInvalidError' });
    await expect(api.updateDelivery(editableDelivery, '"v1"', { location: '鹿特丹' }))
      .rejects.toMatchObject({ name: 'DeliveryPlanRequestInvalidError' });
    await expect(api.updateDelivery(editableDelivery, '"v1"', { location: '' }))
      .rejects.toMatchObject({ name: 'DeliveryPlanRequestInvalidError' });
    await expect(api.updateDelivery(editableDelivery, '"v1"', { location: 'x'.repeat(257) }))
      .rejects.toMatchObject({ name: 'DeliveryPlanRequestInvalidError' });
    await expect(api.updateDelivery(editableDelivery, '"v1"', { note: 'x'.repeat(2049) }))
      .rejects.toMatchObject({ name: 'DeliveryPlanRequestInvalidError' });
    await expect(api.updateDelivery(editableDelivery, '"v1"', { plannedAt: '2026-02-30T10:00:00Z' }))
      .rejects.toMatchObject({ name: 'DeliveryPlanRequestInvalidError' });
    expect(executeCommand).not.toHaveBeenCalled();
  });

  it('recovers accepted updates with the original command and without hydrating historical data', async () => {
    const command = {
      id: 'command-delivery-plan-1', idempotencyKey: 'same-key', operationId: 'updateDeliveryV2',
      href: `/api/v2/deliveries/${editableDelivery.id}`, method: 'PATCH', status: 'in-flight', state: 'querying-status', sessionEpoch: 4,
    };
    const recoverPendingCommand = vi.fn().mockResolvedValue({
      status: 200,
      data: { kind: 'succeeded-receipt', operationId: 'updateDeliveryV2', resultHref: null, hydration: 'refresh-required' },
      headers: {},
    });
    const runtime = {
      snapshot: snapshot(),
      executeCommand: vi.fn().mockResolvedValue({ status: 202, data: {}, headers: {}, commandId: command.id }),
      recoverPendingCommand,
      pendingCommands: { findByIdempotencyKey: vi.fn(), get: vi.fn().mockReturnValue(command) },
    } as unknown as SessionRuntime;
    const api = createDeliveryPlanApi(runtime);

    const pending = await api.updateDelivery(editableDelivery, '"v4"', { note: '确认计划' });
    if (pending.kind !== 'pending') throw new Error('Expected a pending update.');
    expect(pending.idempotencyKey).toBe('same-key');
    const shouldReplay = vi.fn(() => true);
    await expect(pending.recover({ shouldReplay })).resolves.toMatchObject({ kind: 'succeeded-receipt', operationId: 'updateDeliveryV2' });
    expect(runtime.executeCommand).toHaveBeenCalledOnce();
    const options = recoverPendingCommand.mock.calls[0]?.[1] as {
      shouldHydrateResult: () => boolean;
      shouldReplay: () => boolean;
    };
    expect(recoverPendingCommand).toHaveBeenCalledWith(command.id, {
      shouldHydrateResult: expect.any(Function), shouldReplay,
    });
    expect(options.shouldHydrateResult()).toBe(false);
    expect(options.shouldReplay()).toBe(true);
  });
});
