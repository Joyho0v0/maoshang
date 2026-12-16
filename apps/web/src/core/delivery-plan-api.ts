import { headerValue } from './http-values';
import type { components } from '../../../../packages/contracts/openapi/v2/review/2.2.0-review/types';

import { createIdempotencyKey } from './security';
import { SessionEpochChangedError, type SessionRuntime } from './session-runtime';
import { createStage9Request } from './stage9-contract';
import type { CommandExecutionResponse, HttpResponse, PendingCommand, SucceededReceipt } from './types';
import type { DeliveryV2 } from './delivery-read-api';

export type DeliveryUpdateRequest = components['schemas']['DeliveryUpdateRequestV2'];

export interface DeliveryPlanResourceResult {
  readonly kind: 'resource';
  readonly data: DeliveryV2;
  readonly etag?: string;
  readonly requestId?: string;
}

export interface DeliveryPlanPendingResult {
  readonly kind: 'pending';
  readonly commandId: string;
  readonly operationId: 'updateDeliveryV2';
  readonly idempotencyKey: string;
  readonly state: 'IN_PROGRESS' | 'RESULT_UNKNOWN';
  readonly recover: (options?: { readonly shouldReplay?: () => boolean }) => Promise<DeliveryPlanResult>;
}

export type DeliveryPlanResult = DeliveryPlanResourceResult | DeliveryPlanPendingResult | SucceededReceipt;

export interface DeliveryPlanApi {
  updateDelivery(delivery: DeliveryV2, etag: string, input: DeliveryUpdateRequest): Promise<DeliveryPlanResult>;
}

export const DELIVERY_PLAN_API_KEY = Symbol('delivery-plan-api');

export class DeliveryPlanForbiddenError extends Error {
  constructor() {
    super('Delivery plan updates require session and resource delivery.update capability.');
    this.name = 'DeliveryPlanForbiddenError';
  }
}

export class DeliveryPlanEtagRequiredError extends Error {
  constructor() {
    super('Delivery plan updates require the current strong delivery detail ETag.');
    this.name = 'DeliveryPlanEtagRequiredError';
  }
}

export class DeliveryPlanNotEditableError extends Error {
  constructor() {
    super('The delivery status or pending milestone does not allow plan updates.');
    this.name = 'DeliveryPlanNotEditableError';
  }
}

export class DeliveryPlanRequestInvalidError extends Error {
  constructor() {
    super('The delivery plan update does not satisfy DeliveryUpdateRequestV2.');
    this.name = 'DeliveryPlanRequestInvalidError';
  }
}

export function isStrongDeliveryEtag(value: string | undefined): value is string {
  return value !== undefined && /^"v[1-9][0-9]*"$/.test(value);
}

export function createDeliveryPlanApi(
  runtime: Pick<SessionRuntime, 'snapshot' | 'executeCommand' | 'pendingCommands' | 'recoverPendingCommand'>,
): DeliveryPlanApi {
  return {
    async updateDelivery(delivery, etag, input): Promise<DeliveryPlanResult> {
      assertDeliveryPlanAllowed(runtime.snapshot, delivery);
      if (!isStrongDeliveryEtag(etag)) throw new DeliveryPlanEtagRequiredError();
      const body = normalizeDeliveryUpdateRequest(input);
      if (!hasPlanChange(delivery, body)) throw new DeliveryPlanRequestInvalidError();
      const idempotencyKey = createIdempotencyKey();
      try {
        const response = await runtime.executeCommand(createStage9Request('updateDeliveryV2', {
          pathParams: { deliveryId: delivery.id },
          body,
          idempotencyKey,
          etag,
        }));
        if (response.status === 202) return pendingFromCommand(response.commandId, delivery.id, runtime);
        return resultFromResponse(response, delivery.id);
      } catch (error) {
        const pending = runtime.pendingCommands.findByIdempotencyKey(idempotencyKey);
        if (pending !== undefined && runtime.snapshot.epoch !== pending.sessionEpoch) {
          throw new SessionEpochChangedError();
        }
        if (pending?.status === 'in-flight'
          && (pending.state === 'result-unknown' || pending.state === 'querying-status')) {
          return pendingFromCommand(pending.id, delivery.id, runtime);
        }
        throw error;
      }
    },
  };
}

export function pendingDeliveryPlanFromRuntime(
  command: PendingCommand,
  runtime: Pick<SessionRuntime, 'snapshot' | 'recoverPendingCommand' | 'pendingCommands'>,
  deliveryId: string,
): DeliveryPlanPendingResult {
  if (command.operationId !== 'updateDeliveryV2'
    || command.method !== 'PATCH'
    || command.href !== `/api/v2/deliveries/${encodeURIComponent(deliveryId)}`) {
    throw new Error('The pending command is not an update for this delivery.');
  }
  return pendingFromCommand(command.id, deliveryId, runtime);
}

function pendingFromCommand(
  commandId: string,
  deliveryId: string,
  runtime: Pick<SessionRuntime, 'snapshot' | 'recoverPendingCommand' | 'pendingCommands'>,
): DeliveryPlanPendingResult {
  const command = runtime.pendingCommands.get(commandId);
  if (command === undefined || command.operationId !== 'updateDeliveryV2') {
    throw new Error('The accepted delivery plan command was not retained for recovery.');
  }
  return {
    kind: 'pending',
    commandId: command.id,
    operationId: 'updateDeliveryV2',
    idempotencyKey: command.idempotencyKey,
    state: command.state === 'result-unknown' ? 'RESULT_UNKNOWN' : 'IN_PROGRESS',
    recover: async (options) => {
      assertSessionUpdatePermission(runtime.snapshot);
      const response = await runtime.recoverPendingCommand(command.id, {
        shouldHydrateResult: () => false,
        ...(options?.shouldReplay === undefined ? {} : { shouldReplay: options.shouldReplay }),
      });
      if (response.status === 202) return pendingFromCommand(command.id, deliveryId, runtime);
      return resultFromResponse(response, deliveryId, true);
    },
  };
}

function assertDeliveryPlanAllowed(snapshot: SessionRuntime['snapshot'], delivery: DeliveryV2): void {
  assertSessionUpdatePermission(snapshot);
  if (!delivery.capabilities.includes('delivery.update')) throw new DeliveryPlanForbiddenError();
  if (!isDeliveryPlanEditable(delivery)) throw new DeliveryPlanNotEditableError();
}

function assertSessionUpdatePermission(snapshot: SessionRuntime['snapshot']): void {
  if (snapshot.status !== 'authenticated'
    || snapshot.identity?.capabilities.includes('delivery.update') !== true) {
    throw new DeliveryPlanForbiddenError();
  }
}

function isDeliveryPlanEditable(delivery: DeliveryV2): boolean {
  return ['PLANNED', 'IN_PROGRESS', 'BLOCKED'].includes(delivery.status)
    && delivery.milestones.some(({ status }) => status === 'PENDING');
}

function normalizeDeliveryUpdateRequest(input: DeliveryUpdateRequest): DeliveryUpdateRequest {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) {
    throw new DeliveryPlanRequestInvalidError();
  }
  const entries = Object.entries(input);
  if (entries.length === 0) throw new DeliveryPlanRequestInvalidError();
  const normalized: Record<string, unknown> = {};
  for (const [field, value] of entries) {
    switch (field) {
      case 'plannedAt':
        if (value === null) {
          normalized.plannedAt = null;
        } else if (typeof value === 'string' && isRfc3339DateTime(value)) {
          normalized.plannedAt = value;
        } else {
          throw new DeliveryPlanRequestInvalidError();
        }
        break;
      case 'location':
        if (value === null) {
          normalized.location = null;
        } else if (typeof value === 'string' && value.length > 0 && [...value].length <= 256) {
          normalized.location = value;
        } else {
          throw new DeliveryPlanRequestInvalidError();
        }
        break;
      case 'note':
        if (value === null) {
          normalized.note = null;
        } else if (typeof value === 'string' && value.length > 0 && [...value].length <= 2048) {
          normalized.note = value;
        } else {
          throw new DeliveryPlanRequestInvalidError();
        }
        break;
      default:
        throw new DeliveryPlanRequestInvalidError();
    }
  }
  return normalized as DeliveryUpdateRequest;
}

function isRfc3339DateTime(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d+))?(Z|([+-])(\d{2}):(\d{2}))$/.exec(value);
  if (match === null) return false;
  const [, yearText, monthText, dayText, hourText, minuteText, secondText, fraction, , sign, offsetHourText, offsetMinuteText] = match;
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  const hour = Number(hourText);
  const minute = Number(minuteText);
  const second = Number(secondText);
  const millisecond = Number((fraction ?? '').slice(0, 3).padEnd(3, '0'));
  const wallClock = new Date(0);
  wallClock.setUTCFullYear(year, month - 1, day);
  wallClock.setUTCHours(hour, minute, second, millisecond);
  if (wallClock.getUTCFullYear() !== year || wallClock.getUTCMonth() !== month - 1
    || wallClock.getUTCDate() !== day || wallClock.getUTCHours() !== hour
    || wallClock.getUTCMinutes() !== minute || wallClock.getUTCSeconds() !== second
    || wallClock.getUTCMilliseconds() !== millisecond) return false;
  const offsetHour = Number(offsetHourText ?? '0');
  const offsetMinute = Number(offsetMinuteText ?? '0');
  if (offsetHour > 23 || offsetMinute > 59) return false;
  const offset = (offsetHour * 60 + offsetMinute) * (sign === '+' ? 1 : -1);
  return Date.parse(value) === wallClock.getTime() - offset * 60_000;
}

function hasPlanChange(delivery: DeliveryV2, patch: DeliveryUpdateRequest): boolean {
  const milestone = delivery.milestones.find(({ status }) => status === 'PENDING');
  if (milestone === undefined) return false;
  return Object.entries(patch).some(([field, value]) => {
    if (field === 'plannedAt') {
      if (value === null || milestone.plannedAt === null) return value !== milestone.plannedAt;
      return Date.parse(value as string) !== Date.parse(milestone.plannedAt);
    }
    if (field === 'location') return value !== (milestone.location ?? null);
    if (field === 'note') return value !== (milestone.note ?? null);
    return false;
  });
}

function resultFromResponse(
  response: HttpResponse<unknown> | CommandExecutionResponse<unknown>,
  deliveryId: string,
  allowCurrentStatus = false,
): DeliveryPlanResult {
  if (isSucceededReceipt(response.data)) return response.data;
  if (!isDeliveryResource(response.data) || response.data.id !== deliveryId
    || (!allowCurrentStatus && !isDeliveryPlanEditable(response.data))) {
    throw new Error(allowCurrentStatus
      ? 'The delivery plan recovery did not contain the expected delivery.'
      : 'The delivery plan response did not contain the expected editable delivery.');
  }
  const etag = headerValue(response.headers, 'ETag');
  const requestId = headerValue(response.headers, 'X-Request-ID');
  return {
    kind: 'resource',
    data: response.data,
    ...(etag === undefined ? {} : { etag }),
    ...(requestId === undefined ? {} : { requestId }),
  };
}

function isDeliveryResource(value: unknown): value is DeliveryV2 {
  return typeof value === 'object' && value !== null && typeof (value as { id?: unknown }).id === 'string'
    && Array.isArray((value as { milestones?: unknown }).milestones)
    && Array.isArray((value as { capabilities?: unknown }).capabilities);
}

function isSucceededReceipt(value: unknown): value is SucceededReceipt {
  return typeof value === 'object' && value !== null
    && (value as { kind?: unknown }).kind === 'succeeded-receipt'
    && (value as { operationId?: unknown }).operationId === 'updateDeliveryV2';
}
