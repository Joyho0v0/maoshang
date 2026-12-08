import type { OutboxEvent } from './worker.js';
import { OutboxRetryAtError } from './worker.js';
import type { InventoryLifecycleObservabilityStore } from '../../api/src/modules/inventory/application/inventory-lifecycle-observability.service.js';

export interface InventoryLifecycleAlertSink {
  deliver(event: OutboxEvent): Promise<void>;
}

export class AlertSinkUnavailableError extends Error {
  readonly code = 'ALERT_SINK_UNAVAILABLE' as const;

  constructor() {
    super('Inventory lifecycle alert sink is not configured.');
    this.name = 'AlertSinkUnavailableError';
  }
}

export class AlertDeliveryNotReadyError extends Error {
  readonly code = 'ALERT_DELIVERY_NOT_READY' as const;

  constructor() {
    super('Inventory lifecycle alert delivery is not ready for acknowledgement.');
    this.name = 'AlertDeliveryNotReadyError';
  }
}

export class ControlledInventoryLifecycleAlertSink implements InventoryLifecycleAlertSink {
  readonly delivered: OutboxEvent[] = [];

  async deliver(event: OutboxEvent): Promise<void> {
    this.delivered.push(event);
  }
}

export class DisabledInventoryLifecycleAlertSink implements InventoryLifecycleAlertSink {
  async deliver(event: OutboxEvent): Promise<void> {
    void event;
    throw new AlertSinkUnavailableError();
  }
}

export class InventoryLifecycleAlertProcessor {
  constructor(private readonly sink: InventoryLifecycleAlertSink, private readonly delivery?: Pick<InventoryLifecycleObservabilityStore, 'beginAlertDelivery' | 'markAlertDeliveryPublished' | 'markAlertDeliveryFailed'>) {}

  async process(event: OutboxEvent): Promise<void> {
    const lifecycleAlert = event.topic.startsWith('inventory.lifecycle.alert.');
    const lowStockAlert = event.topic === 'InventoryLowStockCrossed' || event.topic === 'InventoryLowStockRecovered';
    if (!lifecycleAlert && !lowStockAlert) return;
    if (lowStockAlert) {
      await this.sink.deliver(event);
      return;
    }
    const eventId = event.payload.alertEventId;
    if (typeof eventId !== 'string') throw new AlertSinkUnavailableError();
    if (this.delivery !== undefined) {
      const result = await this.delivery.beginAlertDelivery(eventId);
      if (result.status === 'ALREADY_PUBLISHED') return;
      if (result.status === 'RETRY_AT') throw new OutboxRetryAtError(new Date(result.retryAt));
      const claim = result.claim;
      try {
        await this.sink.deliver(event);
        await this.delivery.markAlertDeliveryPublished(eventId, claim.ownerToken);
      } catch (error) {
        await this.delivery.markAlertDeliveryFailed(eventId, error, claim.ownerToken).catch(() => undefined);
        throw error;
      }
      return;
    }
    await this.sink.deliver(event);
  }
}
