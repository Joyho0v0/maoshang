import type { SessionRuntime } from './session-runtime';
import type { TaskV2 } from './task-read-api';

export function isTaskResource(value: unknown): value is TaskV2 {
  if (typeof value !== 'object' || value === null) return false;
  const status = (value as { status?: unknown }).status;
  return typeof (value as { id?: unknown }).id === 'string'
    && (status === 'TODO' || status === 'IN_PROGRESS' || status === 'COMPLETED' || status === 'CANCELLED');
}

export function canReadTask(snapshot: SessionRuntime['snapshot']): boolean {
  return snapshot.status === 'authenticated'
    && snapshot.identity?.capabilities.includes('task.read') === true;
}

export function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

// Legacy write responses accept string-coercible statuses. Keep strict readers separate.
export function isTaskResourceWithCoercedStatus(value: unknown): value is TaskV2 {
  if (typeof value !== 'object' || value === null) return false;
  const status = (value as { status?: unknown }).status;
  return typeof (value as { id?: unknown }).id === 'string'
    && ['TODO', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'].includes(String(status));
}
