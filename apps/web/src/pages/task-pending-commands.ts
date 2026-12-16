import { pendingTaskStartFromRuntime } from '../core/task-start-api';
import { pendingTaskCompleteFromRuntime } from '../core/task-complete-api';
import { pendingTaskCancelFromRuntime } from '../core/task-cancel-api';
import { pendingTaskReopenFromRuntime } from '../core/task-reopen-api';
import { pendingTaskReassignFromRuntime } from '../core/task-reassign-api';
import { pendingTaskUpdateFromRuntime } from '../core/task-update-api';
import { pendingTaskDependencyFromRuntime } from '../core/task-dependency-api';
import { pendingTaskCommentFromRuntime, pendingTaskCommentDetachFromRuntime } from '../core/task-comment-api';
import { taskReadSessionContext } from '../core/task-read-api';
import type { SessionRuntime } from '../core/session-runtime';
import type { PendingCommand } from '../core/types';

export function createPendingTaskLookup(sessionRuntime: SessionRuntime) {
  function latest(taskId: string, matches: (item: PendingCommand) => boolean) {
    const context = taskReadSessionContext(sessionRuntime.snapshot);
    if (!taskId || !context) return undefined;
    return sessionRuntime.pendingCommands.list()
      .filter(item => item.status === 'in-flight' && item.sessionEpoch === context.sessionEpoch && matches(item))
      .sort((left, right) => right.createdAt - left.createdAt)[0];
  }

  function exact<T>(
    operation: string,
    suffix: string,
    restore: (command: PendingCommand, runtime: SessionRuntime, taskId: string) => T,
  ) {
    return (taskId: string) => {
      const href = `/api/v2/tasks/${encodeURIComponent(taskId)}${suffix}`;
      const command = latest(taskId, item => item.operationId === operation && item.href === href);
      return command && restore(command, sessionRuntime, taskId);
    };
  }

  function dependency(currentTaskId: string) {
    const baseHref = `/api/v2/tasks/${encodeURIComponent(currentTaskId)}/dependencies`;
    const command = latest(currentTaskId, item =>
      (item.operationId === 'addTaskDependencyV2' && item.href === baseHref)
      || (item.operationId === 'removeTaskDependencyV2' && item.href?.startsWith(`${baseHref}/`) === true));
    if (command === undefined || command.operationId === undefined || command.href === undefined) return undefined;
    let dependsOnTaskId: string | undefined;
    if (command.operationId === 'addTaskDependencyV2') {
      try {
        const body: unknown = command.canonicalBody === undefined ? undefined : JSON.parse(command.canonicalBody);
        if (typeof body === 'object' && body !== null && !Array.isArray(body)
          && 'dependsOnTaskId' in body && typeof body.dependsOnTaskId === 'string') dependsOnTaskId = body.dependsOnTaskId;
      } catch {
        return undefined;
      }
    } else {
      try {
        dependsOnTaskId = decodeURIComponent(command.href.slice(`${baseHref}/`.length));
      } catch {
        return undefined;
      }
    }
    if (dependsOnTaskId === undefined) return undefined;
    return pendingTaskDependencyFromRuntime(command, sessionRuntime, currentTaskId, dependsOnTaskId);
  }

  function commentDetach(currentTaskId: string) {
    const prefix = `/api/v2/tasks/${encodeURIComponent(currentTaskId)}/comments/`;
    const command = latest(currentTaskId, item =>
      item.operationId === 'detachTaskCommentAttachmentV2'
      && item.method === 'DELETE'
      && item.href?.startsWith(prefix) === true);
    if (command === undefined) return undefined;
    const href = command.href;
    if (href === undefined) return undefined;
    const match = href.match(/^\/api\/v2\/tasks\/[^/]+\/comments\/([^/]+)\/attachments\/([^/]+)$/);
    if (match === null) return undefined;
    try {
      return pendingTaskCommentDetachFromRuntime(
        command,
        sessionRuntime,
        currentTaskId,
        decodeURIComponent(match[1] ?? ''),
        decodeURIComponent(match[2] ?? ''),
      );
    } catch {
      return undefined;
    }
  }

  return {
    start: exact('startTaskV2', '/start', pendingTaskStartFromRuntime),
    complete: exact('completeTaskV2', '/complete', pendingTaskCompleteFromRuntime),
    cancel: exact('cancelTaskV2', '/cancel', pendingTaskCancelFromRuntime),
    reopen: exact('reopenTaskV2', '/reopen', pendingTaskReopenFromRuntime),
    reassign: exact('reassignTaskV2', '/reassign', pendingTaskReassignFromRuntime),
    update: exact('updateTaskV2', '', pendingTaskUpdateFromRuntime),
    comment: exact('createTaskCommentV2', '/comments', pendingTaskCommentFromRuntime),
    dependency,
    commentDetach,
  };
}
