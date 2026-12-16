import type { TaskReadSessionContext } from '../core/task-read-api';

export function sameReadContext(
  left: TaskReadSessionContext | undefined,
  right: TaskReadSessionContext | undefined,
): boolean {
  return left === undefined
    ? right === undefined
    : right !== undefined
      && left.sessionEpoch === right.sessionEpoch
      && left.scopeFingerprint === right.scopeFingerprint
      && left.authzVersion === right.authzVersion;
}

// One lifetime per mounted route. Operations invalidate independently, even on A → B → A.
export function createTaskLifetime(
  taskId: () => string,
  session: () => TaskReadSessionContext | undefined,
) {
  let active = true;
  const isCurrentSession = (expected: TaskReadSessionContext) => sameReadContext(expected, session());

  function channel() {
    let revision = 0;
    return {
      get generation() { return revision; },
      invalidate() { revision += 1; },
      accepts(expected: TaskReadSessionContext, expectedTaskId: string, generation: number) {
        return active && generation === revision && expectedTaskId === taskId() && isCurrentSession(expected);
      },
    };
  }

  return {
    get active() { return active; },
    dispose() { active = false; },
    isCurrentSession,
    start: channel(),
    complete: channel(),
    cancel: channel(),
    reopen: channel(),
    reassign: channel(),
    update: channel(),
    dependency: channel(),
    comment: channel(),
  };
}
