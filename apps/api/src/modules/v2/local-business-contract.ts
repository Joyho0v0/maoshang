export const LOCAL_BUSINESS_CONTRACT = 'JOYHO40_LOCAL' as const;
export type BusinessContractProfile = typeof LOCAL_BUSINESS_CONTRACT | 'FORMAL_V2';

export const LOCAL_TASK_OPERATION_IDS = [
  'listTasksV2',
  'createTaskV2',
  'getTaskV2',
  'updateTaskV2',
  'listTaskActivityV2',
  'listTaskCommentsV2',
  'createTaskCommentV2',
  'detachTaskCommentAttachmentV2',
  'startTaskV2',
  'completeTaskV2',
  'cancelTaskV2',
  'reopenTaskV2',
  'reassignTaskV2',
  'addTaskDependencyV2',
  'removeTaskDependencyV2',
] as const;

export const LOCAL_IDENTITY_OPERATION_IDS = ['listOrganizationUsersV2'] as const;

export type LocalTaskOperationId = (typeof LOCAL_TASK_OPERATION_IDS)[number];

export interface LocalTaskOperation {
  readonly operationId: LocalTaskOperationId;
  readonly method: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  readonly path: string;
  readonly permission: string;
  readonly capability?: string;
  readonly ifMatch: boolean;
  readonly idempotent: boolean;
}

const operations: Readonly<Record<LocalTaskOperationId, LocalTaskOperation>> = {
  listTasksV2: { operationId: 'listTasksV2', method: 'GET', path: '/tasks', permission: 'task.read', ifMatch: false, idempotent: false },
  createTaskV2: { operationId: 'createTaskV2', method: 'POST', path: '/tasks', permission: 'task.create', capability: 'task.create', ifMatch: false, idempotent: true },
  getTaskV2: { operationId: 'getTaskV2', method: 'GET', path: '/tasks/{taskId}', permission: 'task.read', ifMatch: false, idempotent: false },
  updateTaskV2: { operationId: 'updateTaskV2', method: 'PATCH', path: '/tasks/{taskId}', permission: 'task.update', capability: 'task.update', ifMatch: true, idempotent: true },
  listTaskActivityV2: { operationId: 'listTaskActivityV2', method: 'GET', path: '/tasks/{taskId}/activity', permission: 'task.read', capability: 'task.readActivity', ifMatch: false, idempotent: false },
  startTaskV2: { operationId: 'startTaskV2', method: 'POST', path: '/tasks/{taskId}/start', permission: 'task.start', capability: 'task.start', ifMatch: true, idempotent: true },
  completeTaskV2: { operationId: 'completeTaskV2', method: 'POST', path: '/tasks/{taskId}/complete', permission: 'task.complete', capability: 'task.complete', ifMatch: true, idempotent: true },
  cancelTaskV2: { operationId: 'cancelTaskV2', method: 'POST', path: '/tasks/{taskId}/cancel', permission: 'task.cancel', capability: 'task.cancel', ifMatch: true, idempotent: true },
  reopenTaskV2: { operationId: 'reopenTaskV2', method: 'POST', path: '/tasks/{taskId}/reopen', permission: 'task.reopen', capability: 'task.reopen', ifMatch: true, idempotent: true },
  reassignTaskV2: { operationId: 'reassignTaskV2', method: 'POST', path: '/tasks/{taskId}/reassign', permission: 'task.reassign', capability: 'task.reassign', ifMatch: true, idempotent: true },
  listTaskCommentsV2: { operationId: 'listTaskCommentsV2', method: 'GET', path: '/tasks/{taskId}/comments', permission: 'task.read', ifMatch: false, idempotent: false },
  createTaskCommentV2: { operationId: 'createTaskCommentV2', method: 'POST', path: '/tasks/{taskId}/comments', permission: 'task.comment', capability: 'task.comment', ifMatch: true, idempotent: true },
  detachTaskCommentAttachmentV2: { operationId: 'detachTaskCommentAttachmentV2', method: 'DELETE', path: '/tasks/{taskId}/comments/{commentId}/attachments/{fileId}', permission: 'task.comment', capability: 'task.detachCommentAttachment', ifMatch: true, idempotent: true },
  addTaskDependencyV2: { operationId: 'addTaskDependencyV2', method: 'POST', path: '/tasks/{taskId}/dependencies', permission: 'task.dependency', capability: 'task.addDependency', ifMatch: true, idempotent: true },
  removeTaskDependencyV2: { operationId: 'removeTaskDependencyV2', method: 'DELETE', path: '/tasks/{taskId}/dependencies/{dependsOnTaskId}', permission: 'task.dependency', capability: 'task.removeDependency', ifMatch: true, idempotent: true },
};

export function localTaskOperation(operationId: LocalTaskOperationId): LocalTaskOperation {
  return operations[operationId];
}

export function isLocalBusinessContract(value: unknown): value is typeof LOCAL_BUSINESS_CONTRACT {
  return value === LOCAL_BUSINESS_CONTRACT;
}

export function localTaskOperationByRequest(method: string, path: string): LocalTaskOperation | undefined {
  return Object.values(operations).find((operation) => operation.method === method.toUpperCase() && operation.path === path);
}
