import type { OutboxEvent } from './worker.js';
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
    if (!event.topic.startsWith('inventory.lifecycle.alert.')) return;
    const eventId = event.payload.alertEventId;
    if (typeof eventId !== 'string') throw new AlertSinkUnavailableError();
    if (this.delivery !== undefined) {
      if (!(await this.delivery.beginAlertDelivery(eventId))) return;
      try {
        await this.sink.deliver(event);
        await this.delivery.markAlertDeliveryPublished(eventId);
      } catch (error) {
        await this.delivery.markAlertDeliveryFailed(eventId, error);
        throw error;
      }
      return;
    }
    await this.sink.deliver(event);
  }
}
