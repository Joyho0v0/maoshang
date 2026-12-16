export type DeliveryStatus = 'PLANNED' | 'IN_PROGRESS' | 'BLOCKED' | 'COMPLETED' | 'CANCELLED';
export type DeliveryMilestoneCode = 'FOB_COMPLETED' | 'SHIPPED' | 'ARRIVED_PORT' | 'RECEIVED';
export type DeliveryMilestoneStatus = 'PENDING' | 'COMPLETED' | 'SKIPPED';
export type DeliveryExceptionSeverity = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
export type DeliveryExceptionStatus = 'OPEN' | 'RESOLVED';

export interface DeliveryFobSource {
  readonly sourceId: string;
  readonly completedAt: string;
  readonly status: 'COMPLETED';
}

export interface DeliveryMilestoneSnapshot {
  readonly code: DeliveryMilestoneCode;
  readonly sequence: number;
  readonly status: DeliveryMilestoneStatus;
  readonly plannedAt: string | null;
  readonly actualAt: string | null;
  readonly location: string | null;
  readonly note: string | null;
}

export interface DeliveryExceptionSnapshot {
  readonly id: string;
  readonly category: string;
  readonly severity: DeliveryExceptionSeverity;
  readonly summary: string;
  readonly status: DeliveryExceptionStatus;
  readonly resolution: string | null;
}

export interface DeliveryEvent {
  readonly type: 'DELIVERY_STARTED' | 'DELIVERY_MILESTONE_COMPLETED';
  readonly deliveryId: string;
  readonly status: DeliveryStatus;
  readonly milestone: DeliveryMilestoneCode | null;
  readonly actualAt: string;
  readonly version: number;
}

export type DeliveryDomainErrorCode =
  | 'MISSING_FOB_SOURCE'
  | 'INCOMPLETE_INPUT'
  | 'INVALID_SNAPSHOT'
  | 'INVALID_MILESTONE_ORDER'
  | 'INVALID_STATE'
  | 'BLOCKING_EXCEPTION'
  | 'MILESTONE_OUT_OF_ORDER'
  | 'MILESTONE_ALREADY_COMPLETED'
  | 'MILESTONE_ALREADY_SKIPPED'
  | 'MILESTONE_NOT_SKIPPABLE'
  | 'INVALID_SKIP_REASON'
  | 'INVALID_ACTUAL_AT';

export interface DeliverySnapshot {
  readonly id: string;
  readonly organizationId: string;
  readonly orderId: string;
  readonly ownerUserId: string | null;
  readonly ownerGroupId: string | null;
  readonly status: DeliveryStatus;
  readonly currentMilestone: DeliveryMilestoneCode;
  readonly fob: DeliveryFobSource | null;
  readonly milestones: readonly DeliveryMilestoneSnapshot[];
  readonly exceptions: readonly DeliveryExceptionSnapshot[];
  readonly events: readonly DeliveryEvent[];
  readonly version: number;
}

export interface DeliveryTransition {
  readonly snapshot: DeliverySnapshot;
  readonly event: DeliveryEvent;
}

export interface DeliverySkipTransition {
  readonly snapshot: DeliverySnapshot;
  readonly milestone: DeliveryMilestoneCode;
}

export class DeliveryDomainError extends Error {
  constructor(readonly code: DeliveryDomainErrorCode) {
    super(code);
    this.name = 'DeliveryDomainError';
  }
}

export class Delivery {
  private constructor(private state: DeliverySnapshot) {}

  static fromSnapshot(snapshot: DeliverySnapshot): Delivery {
    validateSnapshot(snapshot);
    return new Delivery(cloneSnapshot(snapshot));
  }

  snapshot(): DeliverySnapshot {
    return cloneSnapshot(this.state);
  }

  assertCanStart(): void {
    if (this.state.status !== 'PLANNED') throw new DeliveryDomainError('INVALID_STATE');
    assertNoBlockingException(this.state);
  }

  start(input: { readonly actualAt: string }): DeliveryTransition {
    assertActualAt(input?.actualAt);
    this.assertCanStart();

    const event: DeliveryEvent = {
      type: 'DELIVERY_STARTED',
      deliveryId: this.state.id,
      status: 'IN_PROGRESS',
      milestone: null,
      actualAt: input.actualAt,
      version: this.state.version + 1,
    };
    this.state = {
      ...this.state,
      status: 'IN_PROGRESS',
      version: event.version,
      events: [...this.state.events, event],
    };
    return { snapshot: this.snapshot(), event: { ...event } };
  }

  completeMilestone(
    code: DeliveryMilestoneCode,
    input: { readonly actualAt: string; readonly location?: string | null; readonly note?: string | null },
  ): DeliveryTransition {
    assertActualAt(input?.actualAt);
    if (this.state.status !== 'IN_PROGRESS') throw new DeliveryDomainError('INVALID_STATE');
    assertNoBlockingException(this.state);

    const nextIndex = this.state.milestones.findIndex((milestone) => milestone.status === 'PENDING');
    if (nextIndex < 0) throw new DeliveryDomainError('INVALID_STATE');
    const nextMilestone = this.state.milestones[nextIndex];
    if (nextMilestone === undefined) throw new DeliveryDomainError('INVALID_STATE');
    if (nextMilestone.code !== code) {
      if (this.state.milestones.some((milestone) => milestone.code === code && milestone.status === 'COMPLETED')) {
        throw new DeliveryDomainError('MILESTONE_ALREADY_COMPLETED');
      }
      throw new DeliveryDomainError('MILESTONE_OUT_OF_ORDER');
    }

    const milestones = this.state.milestones.map((milestone, index) => index === nextIndex
      ? { ...milestone, status: 'COMPLETED' as const, actualAt: input.actualAt, location: input.location ?? null, note: input.note ?? null }
      : { ...milestone });
    const status: DeliveryStatus = code === 'RECEIVED' ? 'COMPLETED' : 'IN_PROGRESS';
    const event: DeliveryEvent = {
      type: 'DELIVERY_MILESTONE_COMPLETED',
      deliveryId: this.state.id,
      status,
      milestone: code,
      actualAt: input.actualAt,
      version: this.state.version + 1,
    };
    this.state = {
      ...this.state,
      status,
      currentMilestone: code,
      milestones,
      version: event.version,
      events: [...this.state.events, event],
    };
    return { snapshot: this.snapshot(), event: { ...event } };
  }

  skipMilestone(code: DeliveryMilestoneCode, input: { readonly reason: string }): DeliverySkipTransition {
    if (typeof input?.reason !== 'string' || input.reason.trim() === '' || [...input.reason].length > 2048) {
      throw new DeliveryDomainError('INVALID_SKIP_REASON');
    }
    if (code !== 'SHIPPED' && code !== 'ARRIVED_PORT') throw new DeliveryDomainError('MILESTONE_NOT_SKIPPABLE');
    if (this.state.status !== 'IN_PROGRESS') throw new DeliveryDomainError('INVALID_STATE');
    assertNoBlockingException(this.state);

    const nextIndex = this.state.milestones.findIndex((milestone) => milestone.status === 'PENDING');
    if (nextIndex < 0) throw new DeliveryDomainError('INVALID_STATE');
    const nextMilestone = this.state.milestones[nextIndex];
    if (nextMilestone === undefined) throw new DeliveryDomainError('INVALID_STATE');
    if (nextMilestone.code !== code) {
      if (this.state.milestones.some((milestone) => milestone.code === code && milestone.status === 'SKIPPED')) {
        throw new DeliveryDomainError('MILESTONE_ALREADY_SKIPPED');
      }
      if (this.state.milestones.some((milestone) => milestone.code === code && milestone.status === 'COMPLETED')) {
        throw new DeliveryDomainError('MILESTONE_ALREADY_COMPLETED');
      }
      throw new DeliveryDomainError('MILESTONE_OUT_OF_ORDER');
    }

    const milestones = this.state.milestones.map((milestone, index) => index === nextIndex
      ? { ...milestone, status: 'SKIPPED' as const, actualAt: null, location: null, note: null }
      : { ...milestone });
    this.state = {
      ...this.state,
      milestones,
      version: this.state.version + 1,
    };
    return { snapshot: this.snapshot(), milestone: code };
  }
}

const ORDERED_MILESTONES: readonly DeliveryMilestoneCode[] = ['FOB_COMPLETED', 'SHIPPED', 'ARRIVED_PORT', 'RECEIVED'];
const DELIVERY_EVENT_TYPES: readonly DeliveryEvent['type'][] = ['DELIVERY_STARTED', 'DELIVERY_MILESTONE_COMPLETED'];
const DELIVERY_STATUSES: readonly DeliveryStatus[] = ['PLANNED', 'IN_PROGRESS', 'BLOCKED', 'COMPLETED', 'CANCELLED'];

function validateSnapshot(snapshot: DeliverySnapshot): void {
  if (snapshot === null || typeof snapshot !== 'object') throw new DeliveryDomainError('INCOMPLETE_INPUT');
  for (const field of ['id', 'organizationId', 'orderId'] as const) {
    if (typeof snapshot[field] !== 'string' || snapshot[field].trim() === '') throw new DeliveryDomainError('INCOMPLETE_INPUT');
  }
  if (!hasOwn(snapshot, 'ownerUserId') || !nullableString(snapshot, 'ownerUserId') || !hasOwn(snapshot, 'ownerGroupId') || !nullableString(snapshot, 'ownerGroupId')) {
    throw new DeliveryDomainError('INCOMPLETE_INPUT');
  }
  if (!Number.isInteger(snapshot.version) || snapshot.version < 1) throw new DeliveryDomainError('INVALID_SNAPSHOT');
  if (!DELIVERY_STATUSES.includes(snapshot.status)) throw new DeliveryDomainError('INVALID_SNAPSHOT');
  if (!Array.isArray(snapshot.milestones) || snapshot.milestones.length !== ORDERED_MILESTONES.length) throw new DeliveryDomainError('INCOMPLETE_INPUT');
  if (!Array.isArray(snapshot.exceptions) || !Array.isArray(snapshot.events)) throw new DeliveryDomainError('INCOMPLETE_INPUT');
  if (snapshot.fob === null || typeof snapshot.fob !== 'object' || snapshot.fob.status !== 'COMPLETED' || !nonEmpty(snapshot.fob.sourceId) || !validDate(snapshot.fob.completedAt)) {
    throw new DeliveryDomainError('MISSING_FOB_SOURCE');
  }

  snapshot.milestones.forEach((milestone, index) => {
    if (milestone === null || typeof milestone !== 'object' || milestone.code !== ORDERED_MILESTONES[index] || milestone.sequence !== index + 1) {
      throw new DeliveryDomainError('INVALID_MILESTONE_ORDER');
    }
    if (!hasOwn(milestone, 'plannedAt') || !nullableString(milestone, 'plannedAt')
      || !hasOwn(milestone, 'actualAt') || !nullableString(milestone, 'actualAt')
      || !hasOwn(milestone, 'location') || !nullableString(milestone, 'location')
      || !hasOwn(milestone, 'note') || !nullableString(milestone, 'note')) {
      throw new DeliveryDomainError('INCOMPLETE_INPUT');
    }
    if (milestone.status !== 'PENDING' && milestone.status !== 'COMPLETED' && milestone.status !== 'SKIPPED') throw new DeliveryDomainError('INVALID_SNAPSHOT');
    if ((milestone.status === 'PENDING' || milestone.status === 'SKIPPED') && milestone.actualAt !== null) throw new DeliveryDomainError('INVALID_SNAPSHOT');
    if (milestone.status === 'SKIPPED' && (milestone.code === 'FOB_COMPLETED' || milestone.code === 'RECEIVED' || milestone.location !== null || milestone.note !== null)) throw new DeliveryDomainError('INVALID_SNAPSHOT');
    if (milestone.status === 'COMPLETED' && !validDate(milestone.actualAt)) throw new DeliveryDomainError('INVALID_SNAPSHOT');
  });
  if (snapshot.milestones[0].status !== 'COMPLETED') throw new DeliveryDomainError('MISSING_FOB_SOURCE');
  const lastCompletedIndex = snapshot.milestones.reduce((last, milestone, index) => milestone.status === 'COMPLETED' ? index : last, -1);
  if (snapshot.milestones.some((milestone, index) => index <= lastCompletedIndex && milestone.status === 'PENDING')) throw new DeliveryDomainError('INVALID_SNAPSHOT');
  const firstPendingIndex = snapshot.milestones.findIndex((milestone) => milestone.status === 'PENDING');
  if (firstPendingIndex >= 0 && snapshot.milestones.some((milestone, index) => index > firstPendingIndex && milestone.status !== 'PENDING')) throw new DeliveryDomainError('INVALID_SNAPSHOT');
  if (snapshot.currentMilestone !== ORDERED_MILESTONES[lastCompletedIndex]) throw new DeliveryDomainError('INVALID_SNAPSHOT');
  if (snapshot.status === 'PLANNED' && (lastCompletedIndex !== 0 || snapshot.milestones.some((milestone) => milestone.status === 'SKIPPED'))) throw new DeliveryDomainError('INVALID_SNAPSHOT');
  if (lastCompletedIndex === ORDERED_MILESTONES.length - 1 && snapshot.status !== 'COMPLETED') throw new DeliveryDomainError('INVALID_SNAPSHOT');
  if (snapshot.status === 'COMPLETED' && snapshot.currentMilestone !== 'RECEIVED') throw new DeliveryDomainError('INVALID_SNAPSHOT');
  validateExceptions(snapshot.exceptions);
  validateEvents(snapshot.events, snapshot);
}

function validateExceptions(exceptions: readonly DeliveryExceptionSnapshot[]): void {
  for (const exception of exceptions) {
    if (exception === null || typeof exception !== 'object' || !nonEmpty(exception.id) || !nonEmpty(exception.category) || !nonEmpty(exception.summary)) {
      throw new DeliveryDomainError('INCOMPLETE_INPUT');
    }
    if (!['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'].includes(exception.severity) || !['OPEN', 'RESOLVED'].includes(exception.status)) {
      throw new DeliveryDomainError('INVALID_SNAPSHOT');
    }
    if (exception.status === 'RESOLVED' && !nonEmpty(exception.resolution)) throw new DeliveryDomainError('INCOMPLETE_INPUT');
  }
}

function assertNoBlockingException(snapshot: DeliverySnapshot): void {
  if (snapshot.status === 'BLOCKED' || snapshot.exceptions.some((exception) => exception.status === 'OPEN' && (exception.severity === 'HIGH' || exception.severity === 'CRITICAL'))) {
    throw new DeliveryDomainError('BLOCKING_EXCEPTION');
  }
}

function assertActualAt(actualAt: string | undefined): asserts actualAt is string {
  if (!nonEmpty(actualAt) || !validDate(actualAt)) throw new DeliveryDomainError('INVALID_ACTUAL_AT');
}

function validateEvents(events: readonly DeliveryEvent[], snapshot: DeliverySnapshot): void {
  for (const event of events) {
    if (event === null || typeof event !== 'object') throw new DeliveryDomainError('INCOMPLETE_INPUT');
    for (const field of ['type', 'deliveryId', 'status', 'milestone', 'actualAt', 'version'] as const) {
      if (!hasOwn(event, field)) throw new DeliveryDomainError('INCOMPLETE_INPUT');
    }
    if (!DELIVERY_EVENT_TYPES.includes(event.type) || event.deliveryId !== snapshot.id || !nonEmpty(event.deliveryId)) {
      throw new DeliveryDomainError('INVALID_SNAPSHOT');
    }
    if (!DELIVERY_STATUSES.includes(event.status)) throw new DeliveryDomainError('INVALID_SNAPSHOT');
    if (event.milestone !== null && !ORDERED_MILESTONES.includes(event.milestone)) throw new DeliveryDomainError('INVALID_SNAPSHOT');
    if (event.type === 'DELIVERY_STARTED' && event.milestone !== null) throw new DeliveryDomainError('INVALID_SNAPSHOT');
    if (event.type === 'DELIVERY_MILESTONE_COMPLETED' && event.milestone === null) throw new DeliveryDomainError('INVALID_SNAPSHOT');
    if (!Number.isInteger(event.version) || event.version < 1 || event.version > snapshot.version) {
      throw new DeliveryDomainError('INVALID_SNAPSHOT');
    }
    if (!validDate(event.actualAt)) throw new DeliveryDomainError('INVALID_SNAPSHOT');
  }
}

function hasOwn(value: object, field: string): boolean {
  return Object.prototype.hasOwnProperty.call(value, field);
}

function nullableString(value: object, field: string): boolean {
  const fieldValue = (value as Record<string, unknown>)[field];
  return fieldValue === null || typeof fieldValue === 'string';
}

function validDate(value: string | null): value is string {
  return typeof value === 'string' && value.trim() !== '' && Number.isFinite(Date.parse(value));
}

function nonEmpty(value: unknown): value is string {
  return typeof value === 'string' && value.trim() !== '';
}

function cloneSnapshot(snapshot: DeliverySnapshot): DeliverySnapshot {
  return {
    ...snapshot,
    fob: snapshot.fob === null ? null : { ...snapshot.fob },
    milestones: snapshot.milestones.map((milestone) => ({ ...milestone })),
    exceptions: snapshot.exceptions.map((exception) => ({ ...exception })),
    events: snapshot.events.map((event) => ({ ...event })),
  };
}
