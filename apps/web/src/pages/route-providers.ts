import type { AdminApi } from '../core/admin-api';
import type { SessionRuntime } from '../core/session-runtime';
import type { TaskReadApi } from '../core/task-read-api';
import type { DeliveryReadApi } from '../core/delivery-read-api';
import type { DocumentReadApi } from '../core/document-read-api';

export function requireSessionRuntime(value: SessionRuntime | undefined): SessionRuntime {
  if (value === undefined) throw new Error('Session runtime provider is missing.');
  return value;
}

export function requireTaskReadApi(value: TaskReadApi | undefined): TaskReadApi {
  if (value === undefined) throw new Error('Task read API provider is missing.');
  return value;
}

export function requireDeliveryReadApi(value: DeliveryReadApi | undefined): DeliveryReadApi {
  if (value === undefined) throw new Error('Delivery read API provider is missing.');
  return value;
}

export function requireDocumentReadApi(value: DocumentReadApi | undefined): DocumentReadApi {
  if (value === undefined) throw new Error('Document read API provider is missing.');
  return value;
}

export function requireAdminApi(value: AdminApi | undefined): AdminApi {
  if (value === undefined) throw new Error('Admin read API provider is missing.');
  return value;
}
