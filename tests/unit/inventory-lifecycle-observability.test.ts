import { describe, expect, it } from 'vitest';
import {
  InventoryLifecycleOpsQueryService,
  type InventoryLifecycleObservabilityStore,
} from '../../apps/api/src/modules/inventory/application/inventory-lifecycle-observability.service.js';
import {
  ControlledInventoryLifecycleAlertSink,
  DisabledInventoryLifecycleAlertSink,
  InventoryLifecycleAlertProcessor,
} from '../../apps/worker/src/inventory-lifecycle-alert-processor.js';
import { OutboxRetryAtError } from '../../apps/worker/src/worker.js';
import { type AuthorizationPrincipal } from '../../apps/api/src/modules/identity/domain/authz.js';

const organizationId = '00000000-0000-4000-8000-000000000e01';

function principal(overrides: Partial<AuthorizationPrincipal> = {}): AuthorizationPrincipal {
  return {
    userId: '00000000-0000-4000-8000-000000000e02',
    organizationId,
    status: 'ACTIVE',
    permissions: new Set(['inventory.read', 'audit.read']),
    scopes: new Map([
      ['INVENTORY', { resourceType: 'INVENTORY', scopeType: 'ALL_ORG', groupIds: [] }],
      ['AUDIT', { resourceType: 'AUDIT', scopeType: 'ALL_ORG', groupIds: [] }],
    ]),
    authzVersion: 1,
    sessionEpoch: 1,
    ...overrides,
  };
}

describe('inventory lifecycle observability application boundary', () => {
  it('requires user inventory and audit all-organization scope for ops reads', async () => {
    const store = {
      getState: async () => ({ organizationId, runKind: 'EXPIRY', version: 1 }),
    } as unknown as InventoryLifecycleObservabilityStore;
    const service = new InventoryLifecycleOpsQueryService(store);

    await expect(service.getState(principal(), organizationId, 'EXPIRY')).resolves.toMatchObject({ organizationId, runKind: 'EXPIRY' });
    expect(() => service.getState(principal({ permissions: new Set(['inventory.read']) }), organizationId, 'EXPIRY')).toThrow('ops-audit-permission');
    expect(() => service.getState(principal({ scopes: new Map([['INVENTORY', { resourceType: 'INVENTORY', scopeType: 'OWN', groupIds: [] }], ['AUDIT', { resourceType: 'AUDIT', scopeType: 'ALL_ORG', groupIds: [] }]]) }), organizationId, 'EXPIRY')).toThrow('ops-scope');
    expect(() => service.getState(principal(), '00000000-0000-4000-8000-000000000e03', 'EXPIRY')).toThrow('ops-organization');
  });

  it('delivers alert events through controlled sink and fails closed when disabled', async () => {
    const event = { id: 'event-1', topic: 'inventory.lifecycle.alert.opened', payload: { incidentId: 'incident-1' } };
    const controlled = new ControlledInventoryLifecycleAlertSink();
    await expect(controlled.deliver(event)).resolves.toBeUndefined();
    expect(controlled.delivered).toEqual([event]);
    await expect(new DisabledInventoryLifecycleAlertSink().deliver(event)).rejects.toMatchObject({ code: 'ALERT_SINK_UNAVAILABLE' });
  });

  it('fences durable alert delivery and records failed attempts before retry', async () => {
    const delivered: string[] = [];
    const delivery = {
      beginAlertDelivery: async () => ({ status: 'CLAIMED' as const, claim: { eventId: 'alert-2', ownerToken: Buffer.alloc(32, 7) } }),
      markAlertDeliveryPublished: async (id: string, token: Buffer) => { expect(token).toEqual(Buffer.alloc(32, 7)); delivered.push(`published:${id}`); },
      markAlertDeliveryFailed: async (id: string, _error: unknown, token: Buffer) => { expect(token).toEqual(Buffer.alloc(32, 7)); delivered.push(`failed:${id}`); },
    };
    const event = { id: 'event-2', topic: 'inventory.lifecycle.alert.opened', payload: { alertEventId: 'alert-2' } };
    const processor = new InventoryLifecycleAlertProcessor(new ControlledInventoryLifecycleAlertSink(), delivery);
    await processor.process(event);
    expect(delivered).toEqual(['published:alert-2']);

    const failedProcessor = new InventoryLifecycleAlertProcessor({ deliver: async () => { throw new Error('sink down'); } }, delivery);
    await expect(failedProcessor.process(event)).rejects.toThrow('sink down');
    expect(delivered).toEqual(['published:alert-2', 'failed:alert-2']);
    await expect(processor.process({ ...event, payload: {} })).rejects.toMatchObject({ code: 'ALERT_SINK_UNAVAILABLE' });
  });

  it('does not acknowledge an alert while durable delivery is in backoff', async () => {
    const delivery = {
      beginAlertDelivery: async () => ({ status: 'RETRY_AT' as const, retryAt: new Date(Date.now() + 60_000).toISOString() }),
      markAlertDeliveryPublished: async () => undefined,
      markAlertDeliveryFailed: async () => undefined,
    };
    const processor = new InventoryLifecycleAlertProcessor(new ControlledInventoryLifecycleAlertSink(), delivery);
    await expect(processor.process({ id: 'event-3', topic: 'inventory.lifecycle.alert.reminder', payload: { alertEventId: 'alert-3' } })).rejects.toBeInstanceOf(OutboxRetryAtError);
  });

  it('does not call the sink when durable alert delivery is already published', async () => {
    const sink = { deliver: async () => { throw new Error('sink must not run'); } };
    const processor = new InventoryLifecycleAlertProcessor(sink, {
      beginAlertDelivery: async () => ({ status: 'ALREADY_PUBLISHED' as const }),
      markAlertDeliveryPublished: async () => undefined,
      markAlertDeliveryFailed: async () => undefined,
    });
    await expect(processor.process({ id: 'event-4', topic: 'inventory.lifecycle.alert.opened', payload: { alertEventId: 'alert-4' } })).resolves.toBeUndefined();
  });

  it('delivers low-stock topics without inventing a lifecycle delivery row', async () => {
    const delivered: string[] = [];
    const sink = { deliver: async (event: { topic: string }) => { delivered.push(event.topic); } };
    const delivery = {
      beginAlertDelivery: async () => { throw new Error('low-stock must not use lifecycle delivery state'); },
      markAlertDeliveryPublished: async () => undefined,
      markAlertDeliveryFailed: async () => undefined,
    };
    const processor = new InventoryLifecycleAlertProcessor(sink, delivery);

    await expect(processor.process({ id: 'event-low-stock', topic: 'InventoryLowStockCrossed', payload: {} })).resolves.toBeUndefined();
    expect(delivered).toEqual(['InventoryLowStockCrossed']);
  });

  it('records sink success separately when durable event acknowledgement fails', async () => {
    let failed = false;
    const processor = new InventoryLifecycleAlertProcessor(new ControlledInventoryLifecycleAlertSink(), {
      beginAlertDelivery: async () => ({ status: 'CLAIMED' as const, claim: { eventId: 'alert-5', ownerToken: Buffer.alloc(32, 8) } }),
      markAlertDeliveryPublished: async () => { throw new Error('ack database unavailable'); },
      markAlertDeliveryFailed: async () => { failed = true; },
    });
    await expect(processor.process({ id: 'event-5', topic: 'inventory.lifecycle.alert.opened', payload: { alertEventId: 'alert-5' } })).rejects.toThrow('ack database unavailable');
    expect(failed).toBe(true);
  });
});
