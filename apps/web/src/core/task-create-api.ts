import type { components } from '../../../../packages/contracts/openapi/v2/review/2.2.0-review/types';

import { createIdempotencyKey } from './security';
import { SessionEpochChangedError, type SessionRuntime } from './session-runtime';
import { createStage9Request } from './stage9-contract';
import type { CommandExecutionResponse, HttpResponse, PendingCommand, SucceededReceipt } from './types';

export type TaskCreateRequest = components['schemas']['TaskCreateRequestV2'];
export type TaskV2 = components['schemas']['TaskV2'];

export interface TaskCreateResourceResult {
  readonly kind: 'resource';
  readonly data: TaskV2;
  readonly requestId?: string;
}

export interface TaskCreatePendingResult {
  readonly kind: 'pending';
  readonly commandId: string;
  readonly operationId: 'createTaskV2';
  readonly idempotencyKey: string;
  readonly canonicalBody?: string;
  readonly state: 'IN_PROGRESS' | 'RESULT_UNKNOWN';
  readonly recover: () => Promise<TaskCreateResult>;
}

export type TaskCreateResult = TaskCreateResourceResult | TaskCreatePendingResult | SucceededReceipt;

export interface TaskCreateApi {
  createTask(input: TaskCreateRequest): Promise<TaskCreateResult>;
}

export const TASK_CREATE_API_KEY = Symbol('task-create-api');

export class TaskCreateForbiddenError extends Error {
  constructor() {
    super('Task creation requires task.create.');
    this.name = 'TaskCreateForbiddenError';
  }
}

export function createTaskCreateApi(
  runtime: Pick<SessionRuntime, 'snapshot' | 'executeCommand' | 'pendingCommands' | 'recoverPendingCommand'>,
): TaskCreateApi {
  return {
    async createTask(input): Promise<TaskCreateResult> {
      assertTaskCreateAllowed(runtime.snapshot);
      const idempotencyKey = createIdempotencyKey();
      try {
        const response = await runtime.executeCommand(createStage9Request('createTaskV2', {
          body: input,
          idempotencyKey,
        }));
        if (response.status === 202) return pendingFromCommand(response.commandId);
        return resultFromResponse(response);
      } catch (error) {
        const pending = runtime.pendingCommands.findByIdempotencyKey(idempotencyKey);
        if (pending !== undefined && runtime.snapshot.epoch !== pending.sessionEpoch) {
          throw new SessionEpochChangedError();
        }
        if (pending?.status === 'in-flight'
          && (pending.state === 'result-unknown' || pending.state === 'querying-status')) {
          return pendingFromCommand(pending.id);
        }
        throw error;
      }
    },
  };

  function pendingFromCommand(commandId: string): TaskCreatePendingResult {
    const command = runtime.pendingCommands.get(commandId);
    if (command === undefined || command.operationId !== 'createTaskV2') {
      throw new Error('The accepted task command was not retained for recovery.');
    }
    return {
      kind: 'pending',
      commandId: command.id,
      operationId: 'createTaskV2',
      idempotencyKey: command.idempotencyKey,
      ...(command.canonicalBody === undefined ? {} : { canonicalBody: command.canonicalBody }),
      state: command.state === 'result-unknown' ? 'RESULT_UNKNOWN' : 'IN_PROGRESS',
      recover: async () => {
        const response = await runtime.recoverPendingCommand(command.id, {
          shouldHydrateResult: () => canReadTask(runtime.snapshot),
        });
        if (response.status === 202) return pendingFromCommand(command.id);
        return resultFromResponse(response);
      },
    };
  }
}

function assertTaskCreateAllowed(snapshot: SessionRuntime['snapshot']): void {
  if (snapshot.status !== 'authenticated' || snapshot.identity?.capabilities.includes('task.create') !== true) {
    throw new TaskCreateForbiddenError();
  }
}

function canReadTask(snapshot: SessionRuntime['snapshot']): boolean {
  return snapshot.status === 'authenticated'
    && snapshot.identity?.capabilities.includes('task.read') === true;
}

function resultFromResponse(response: HttpResponse<unknown> | CommandExecutionResponse<unknown>): TaskCreateResult {
  if (isSucceededReceipt(response.data)) return response.data;
  const data = response.data;
  if (!isTask(data)) throw new Error('The task create response did not contain a valid task resource.');
  const requestId = response.headers['X-Request-ID'] ?? response.headers['X-Request-Id'];
  return { kind: 'resource', data, ...(requestId === undefined ? {} : { requestId }) };
}

function isSucceededReceipt(value: unknown): value is SucceededReceipt {
  return typeof value === 'object' && value !== null
    && (value as { kind?: unknown }).kind === 'succeeded-receipt'
    && (value as { operationId?: unknown }).operationId === 'createTaskV2';
}

function isTask(value: unknown): value is TaskV2 {
  return typeof value === 'object' && value !== null
    && typeof (value as { id?: unknown }).id === 'string'
    && typeof (value as { title?: unknown }).title === 'string'
    && (value as { origin?: unknown }).origin === 'MANUAL';
}

export function pendingTaskCreateFromRuntime(command: PendingCommand, runtime: Pick<SessionRuntime, 'snapshot' | 'recoverPendingCommand' | 'pendingCommands'>): TaskCreatePendingResult {
  if (command.operationId !== 'createTaskV2') throw new Error('The pending command is not a task create.');
  return {
    kind: 'pending',
    commandId: command.id,
    operationId: 'createTaskV2',
    idempotencyKey: command.idempotencyKey,
    ...(command.canonicalBody === undefined ? {} : { canonicalBody: command.canonicalBody }),
    state: command.state === 'result-unknown' ? 'RESULT_UNKNOWN' : 'IN_PROGRESS',
    recover: async () => {
      const response = await runtime.recoverPendingCommand(command.id, {
        shouldHydrateResult: () => canReadTask(runtime.snapshot),
      });
      if (response.status === 202) {
        const next = runtime.pendingCommands.get(command.id);
        if (next === undefined) throw new Error('The pending task create disappeared during recovery.');
        return pendingTaskCreateFromRuntime(next, runtime);
      }
      return resultFromResponse(response);
    },
  };
}
