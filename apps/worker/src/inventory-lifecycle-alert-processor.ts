import type { OutboxEvent } from './worker.js';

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
  constructor(private readonly sink: InventoryLifecycleAlertSink) {}

  async process(event: OutboxEvent): Promise<void> {
    if (!event.topic.startsWith('inventory.lifecycle.alert.')) return;
    await this.sink.deliver(event);
  }
}
