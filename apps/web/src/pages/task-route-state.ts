import type { TaskReadSessionContext } from '../core/task-read-api';
import { sameReadContext } from './task-detail-lifetime';

interface ReassignSessionRouteState {
  readonly commandDenied: boolean;
  readonly resultUnknown: boolean;
  readonly detailIsolated: boolean;
}

interface UpdateSessionRouteState {
  readonly commandDenied: boolean;
  readonly detailIsolated: boolean;
}

interface DependencySessionRouteState {
  readonly commandDenied: boolean;
  readonly resultUnknown: boolean;
  readonly detailIsolated: boolean;
  readonly candidateGeneration: number;
  readonly visibleDependencyIds: readonly string[];
}

interface CommentSessionRouteState {
  readonly commandDenied: boolean;
  readonly resultUnknown: boolean;
  readonly detailIsolated: boolean;
  readonly receiptConfirmed: boolean;
  readonly commentsIsolated: boolean;
  readonly lateResult?: unknown;
  readonly lateResultCommandKey?: string | undefined;
  readonly lateResultDraftRevision?: number | undefined;
  readonly lateDetachResult?: unknown;
  readonly detachReceiptConfirmed?: boolean;
  readonly draftRevision: number;
  readonly activeCommandKey?: string | undefined;
  readonly commandDraftRevisions: Readonly<Record<string, number>>;
}

// The query client owns state across remounts. Comments additionally carry user-visible
// late results, so their cache cannot outlive a scope or permissions change.
function routeStore<T>(initial: () => T, sameSession = sameReadContext) {
  const clients = new WeakMap<object, { context: TaskReadSessionContext; tasks: Map<string, T> }>();
  return (client: object, isCurrent: (context: TaskReadSessionContext) => boolean) => {
    function entries(context: TaskReadSessionContext) {
      let cache = clients.get(client);
      if (!cache || !sameSession(cache.context, context)) {
        cache = { context, tasks: new Map() };
        clients.set(client, cache);
      }
      return cache.tasks;
    }
    function read(id: string, context: TaskReadSessionContext) {
      return entries(context).get(id) ?? initial();
    }
    function save(id: string, context: TaskReadSessionContext, patch: Partial<T>) {
      if (!isCurrent(context)) return;
      const tasks = entries(context);
      tasks.set(id, { ...(tasks.get(id) ?? initial()), ...patch });
    }
    return { read, save };
  };
}

const sameEpoch: typeof sameReadContext = (a, b) => a?.sessionEpoch === b?.sessionEpoch;
const update = routeStore<UpdateSessionRouteState>(() => ({
  commandDenied: false, detailIsolated: false,
}), sameEpoch);
const reassign = routeStore<ReassignSessionRouteState>(() => ({
  commandDenied: false, resultUnknown: false, detailIsolated: false,
}), sameEpoch);
const dependency = routeStore<DependencySessionRouteState>(() => ({
  commandDenied: false, resultUnknown: false, detailIsolated: false,
  candidateGeneration: 0, visibleDependencyIds: [],
}), sameEpoch);
const comment = routeStore<CommentSessionRouteState>(() => ({
  commandDenied: false, resultUnknown: false, detailIsolated: false,
  receiptConfirmed: false, commentsIsolated: false, detachReceiptConfirmed: false,
  draftRevision: 0, commandDraftRevisions: {},
}));

export function taskRouteState(client: object, current: (context: TaskReadSessionContext) => boolean) {
  return {
    comment: comment(client, current),
    dependency: dependency(client, current),
    reassign: reassign(client, current),
    update: update(client, current),
  };
}

export function commentLateResultSignalKey(
  taskId: string,
  sessionEpoch: number,
  scopeFingerprint: string,
  authzVersion: number,
): readonly unknown[] {
  return ['tasks:comment-late-result', taskId, sessionEpoch, scopeFingerprint, authzVersion];
}
