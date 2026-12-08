export interface OutboxEvent {
  id: string;
  topic: string;
  payload: Record<string, unknown>;
  organizationId?: string;
  attempts?: number;
  claimToken?: Buffer;
  source?: 'foundation' | 'identity';
}

export interface OutboxSource {
  claimBatch(limit: number): Promise<OutboxEvent[]>;
  markPublished(id: string, claimToken?: Buffer): Promise<void>;
  markFailed?(id: string, error: unknown, claimToken?: Buffer): Promise<void>;
  defer?(id: string, retryAt: Date, claimToken?: Buffer): Promise<void>;
}

export interface EventPublisher {
  publish(event: OutboxEvent): Promise<void>;
}

export class OutboxWorker {
  constructor(private readonly source: OutboxSource, private readonly publisher: EventPublisher) {}

  async runOnce(limit = 50): Promise<number> {
    const events = await this.source.claimBatch(limit);
    for (const event of events) {
      try {
        await this.publisher.publish(event);
        await this.source.markPublished(event.id, event.claimToken);
      } catch (error) {
        if (error instanceof OutboxRetryAtError) {
          if (this.source.defer === undefined) throw error;
          await this.source.defer(event.id, error.retryAt, event.claimToken);
          continue;
        }
        await this.source.markFailed?.(event.id, error, event.claimToken);
        throw error;
      }
    }
    return events.length;
  }
}

export class OutboxRetryAtError extends Error {
  readonly code = 'OUTBOX_RETRY_AT' as const;

  constructor(readonly retryAt: Date) {
    super(`Outbox delivery is deferred until ${retryAt.toISOString()}.`);
    this.name = 'OutboxRetryAtError';
  }
}
