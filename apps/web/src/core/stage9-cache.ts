import candidateCatalog from '../../../../packages/contracts/openapi/v2/review/2.2.0-review/joyho-40-operations.json';
import type { QueryClient } from '@tanstack/vue-query';

import { STAGE9_MUTATION_IDS, type Stage9MutationId } from './stage9-contract';

export const STAGE9_EFFECT_FAMILIES = [
  'documents:detail', 'documents:list', 'orders:documents', 'documents:activity', 'documents:versions',
  'workbench:summary', 'audit:events', 'tasks:related', 'files:links', 'deliveries:detail', 'deliveries:list',
  'orders:delivery', 'documents:related', 'deliveries:activity', 'files:authorization', 'tasks:detail',
  'tasks:list', 'tasks:comments', 'tasks:activity', 'source:related', 'tasks:dependents',
] as const;

export const STAGE9_CACHE_NAMESPACES = [
  ['v2', 'documents'], ['v2', 'deliveries'], ['v2', 'tasks'], ['v2', 'workbench'], ['v2', 'admin'], ['v1', 'audit'],
] as const;

export type EffectFamily = (typeof STAGE9_EFFECT_FAMILIES)[number];

export interface Stage9QueryContext {
  readonly operation?: string;
  readonly resourceId?: string;
  readonly sourceId?: string;
  readonly orderId?: string;
  readonly filters?: Readonly<Record<string, unknown>>;
  readonly sort?: string;
  readonly cursor?: string;
  readonly pageSize?: number;
  readonly scopeFingerprint?: string;
  readonly authzVersion?: number;
  readonly asOf?: string;
  readonly timeZone?: string;
}

export type Stage9DependentTaskIds =
  | { readonly kind: 'known'; readonly ids: readonly string[] }
  | { readonly kind: 'unknown' | 'redacted' };

export interface Stage9MutationEffectInput {
  readonly operationId: Stage9MutationId;
  readonly sessionEpoch: number;
  readonly currentEpoch: () => number;
  readonly scopeFingerprint: string;
  readonly authzVersion: number;
  readonly resourceId?: string;
  readonly sourceId?: string;
  readonly sourceType?: string;
  readonly orderId?: string;
  readonly dependentTaskIds?: Stage9DependentTaskIds;
}

export type Stage9FilesDomain = 'documents' | 'deliveries' | 'tasks';

export interface Stage9FilesResourceTuple {
  readonly organizationId: string;
  readonly resourceType: string;
  readonly resourceId: string;
  readonly purpose: string;
  readonly fileId: string;
}

export interface Stage9FilesPanelRegistration {
  readonly panelId: string;
  readonly domain: Stage9FilesDomain;
  readonly epoch: number;
  readonly scopeFingerprint: string;
  readonly authzVersion: number;
  readonly resource: Stage9FilesResourceTuple;
  readonly controller: AbortController;
  readonly clearIntent: () => void;
}

export interface Stage9FilesPanelHandle {
  readonly signal: AbortSignal;
  isCurrent(): boolean;
  dispose(): void;
}

export interface Stage9FilesPortOptions {
  readonly getCurrentEpoch: () => number;
  readonly subscribeEpoch: (listener: (epoch: number) => void) => () => void;
}

export interface Stage9FilesCancelInput {
  readonly domain: Stage9FilesDomain;
  readonly epoch: number;
  readonly scopeFingerprint: string;
  readonly authzVersion: number;
  readonly resourceId?: string;
}

export interface Stage9FilesCancelResult {
  readonly cancelledPanels: number;
  readonly errors: readonly string[];
}

export interface Stage9FilesPort {
  registerPanel(input: Stage9FilesPanelRegistration): Stage9FilesPanelHandle;
  cancelPanels(input: Stage9FilesCancelInput): Stage9FilesCancelResult;
  takeCleanupErrors(): readonly string[];
  dispose(): void;
}

export interface Stage9MutationEffectResult {
  readonly families: readonly EffectFamily[];
  readonly matchedQueryKeys: readonly (readonly unknown[])[];
  readonly fallbackDomains: readonly string[];
  readonly cancelledPanels: number;
  readonly errors: readonly string[];
}

const EFFECTS_BY_OPERATION = new Map<string, readonly EffectFamily[]>(
  candidateCatalog.operations
    .filter((operation) => operation.effects !== undefined)
    .map((operation) => [operation.operationId, Object.freeze([...(operation.effects ?? [])] as EffectFamily[])]),
);

export function stage9MutationEffects(operationId: Stage9MutationId): readonly EffectFamily[] {
  if (!(STAGE9_MUTATION_IDS as readonly string[]).includes(operationId)) {
    throw new Error(`Stage 9 operation is not a mutation: ${operationId}`);
  }
  const effects = EFFECTS_BY_OPERATION.get(operationId);
  if (effects === undefined) throw new Error(`Missing Stage 9 effect inventory: ${operationId}`);
  return effects;
}

export function stage9QueryKey(family: EffectFamily, context: Stage9QueryContext): readonly unknown[] {
  const namespace = namespaceForFamily(family);
  const [, suffix] = family.split(':', 2);
  const normalized = normalizeContext(context);
  if (suffix === 'detail') {
    if (context.resourceId === undefined) throw new Error(`Detail cache key requires resourceId: ${family}`);
    const identity = Object.fromEntries(Object.entries(normalized).filter(([key]) => key !== 'resourceId'));
    return [namespace.version, namespace.name, suffix, context.resourceId, identity];
  }
  const familyIdentity = family === 'source:related' || family === 'tasks:related' ? family : undefined;
  return familyIdentity === undefined
    ? [namespace.version, namespace.name, suffix, normalized]
    : [namespace.version, namespace.name, suffix, familyIdentity, normalized];
}

export function createStage9FilesPort(options: Stage9FilesPortOptions): Stage9FilesPort {
  type CleanupSource = 'epoch' | 'stale-register' | 'handle-dispose' | 'port-dispose' | 'cancel';

  interface RegisteredPanel {
    readonly input: Stage9FilesPanelRegistration;
    invalidated: boolean;
  }

  const panels = new Map<string, RegisteredPanel>();
  const cleanupErrors: string[] = [];
  let disposed = false;

  const recordCleanupError = (
    source: CleanupSource,
    operation: 'clear-intent' | 'abort' | 'unsubscribe',
    panelId: string,
    error: unknown,
    output?: string[],
  ): void => {
    const errorKind = error instanceof Error ? error.name : typeof error;
    const diagnostic = `${source}:${operation}:${panelId}:${errorKind}`;
    cleanupErrors.push(diagnostic);
    output?.push(diagnostic);
  };

  const invalidate = (panelId: string, entry: RegisteredPanel, source: CleanupSource, errors?: string[]): void => {
    if (entry.invalidated) return;
    entry.invalidated = true;
    if (panels.get(panelId) === entry) panels.delete(panelId);
    try {
      entry.input.clearIntent();
    } catch (error) {
      recordCleanupError(source, 'clear-intent', panelId, error, errors);
    }
    try {
      entry.input.controller.abort();
    } catch (error) {
      recordCleanupError(source, 'abort', panelId, error, errors);
    }
  };

  const unsubscribeEpoch = options.subscribeEpoch(() => {
    const liveEpoch = options.getCurrentEpoch();
    for (const [panelId, entry] of panels) {
      if (entry.input.epoch !== liveEpoch) invalidate(panelId, entry, 'epoch');
    }
  });

  return {
    registerPanel(input) {
      const entry: RegisteredPanel = { input, invalidated: false };
      if (input.epoch !== options.getCurrentEpoch()) {
        invalidate(input.panelId, entry, 'stale-register');
        return {
          signal: input.controller.signal,
          isCurrent: () => false,
          dispose: () => invalidate(input.panelId, entry, 'handle-dispose'),
        };
      }
      panels.set(input.panelId, entry);
      return {
        signal: input.controller.signal,
        isCurrent: () => panels.get(input.panelId) === entry
          && !entry.invalidated
          && !input.controller.signal.aborted
          && input.epoch === options.getCurrentEpoch(),
        dispose: () => invalidate(input.panelId, entry, 'handle-dispose'),
      };
    },
    cancelPanels(input) {
      let cancelledPanels = 0;
      const errors: string[] = [];
      for (const [panelId, entry] of panels) {
        const panel = entry.input;
        if (panel.domain !== input.domain || panel.epoch !== input.epoch || panel.scopeFingerprint !== input.scopeFingerprint || panel.authzVersion !== input.authzVersion) continue;
        if (input.resourceId !== undefined && panel.resource.resourceId !== input.resourceId) continue;
        cancelledPanels += 1;
        invalidate(panelId, entry, 'cancel', errors);
      }
      return { cancelledPanels, errors };
    },
    takeCleanupErrors() {
      return cleanupErrors.splice(0);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      try {
        unsubscribeEpoch();
      } catch (error) {
        recordCleanupError('port-dispose', 'unsubscribe', 'epoch-subscription', error);
      }
      for (const [panelId, entry] of panels) invalidate(panelId, entry, 'port-dispose');
    },
  };
}

type Stage9QueryClient = Pick<QueryClient, 'getQueryCache' | 'cancelQueries' | 'invalidateQueries'>;

export async function applyStage9MutationEffects(
  queryClient: Stage9QueryClient,
  input: Stage9MutationEffectInput,
  filesPort?: Stage9FilesPort,
): Promise<Stage9MutationEffectResult> {
  const families = stage9MutationEffects(input.operationId);
  const hasDependentEffects = families.includes('tasks:dependents');
  const errors: string[] = [];
  const fallbackDomains: string[] = [];
  if (input.currentEpoch() !== input.sessionEpoch) {
    return {
      families,
      matchedQueryKeys: [],
      fallbackDomains: [],
      cancelledPanels: 0,
      errors: ['session-epoch-changed'],
    };
  }

  const matched = new Map<string, { family: EffectFamily; queryKey: readonly unknown[] }>();
  for (const family of families) {
    if (family === 'tasks:dependents' && input.dependentTaskIds?.kind !== 'known') fallbackDomains.push('tasks:detail');
    for (const query of queryClient.getQueryCache().findAll()) {
      if (!queryKeyMatchesFamily(family, query.queryKey)) continue;
      if (!queryIdentityMatches(query.queryKey, family, input)) continue;
      const key = query.queryKey;
      if (!queryTargetMatches(key, family, input, hasDependentEffects)) continue;
      const serialized = JSON.stringify(key);
      if (!matched.has(serialized)) matched.set(serialized, { family, queryKey: key });
    }
  }

  let cancelledPanels = 0;
  if (filesPort !== undefined && families.includes('files:authorization')) {
    const cancellation = filesPort.cancelPanels({
      domain: domainForOperation(input.operationId),
      epoch: input.sessionEpoch,
      scopeFingerprint: input.scopeFingerprint,
      authzVersion: input.authzVersion,
      ...(input.resourceId === undefined ? {} : { resourceId: input.resourceId }),
    });
    cancelledPanels = cancellation.cancelledPanels;
    errors.push(...cancellation.errors);
  }

  for (const { family, queryKey } of matched.values()) {
    if (input.currentEpoch() !== input.sessionEpoch) {
      errors.push('session-epoch-changed');
      break;
    }
    try {
      if (family === 'files:authorization') await queryClient.cancelQueries({ queryKey, exact: true }, { revert: false });
      await queryClient.invalidateQueries({ queryKey, exact: true, refetchType: 'none' });
    } catch (error) {
      errors.push(`${family}:${error instanceof Error ? error.message : String(error)}`);
    }
  }

  return {
    families,
    matchedQueryKeys: [...matched.values()].map(({ queryKey }) => queryKey),
    fallbackDomains: [...new Set(fallbackDomains)],
    cancelledPanels,
    errors,
  };
}

function namespaceForFamily(family: EffectFamily): { readonly version: 'v1' | 'v2'; readonly name: string } {
  if (family === 'audit:events') return { version: 'v1', name: 'audit' };
  if (family.startsWith('documents:') || family === 'orders:documents') return { version: 'v2', name: 'documents' };
  if (family.startsWith('deliveries:') || family === 'orders:delivery') return { version: 'v2', name: 'deliveries' };
  if (family.startsWith('tasks:') || family === 'source:related') return { version: 'v2', name: 'tasks' };
  if (family === 'workbench:summary') return { version: 'v2', name: 'workbench' };
  return { version: 'v2', name: 'admin' };
}

function normalizeContext(context: Stage9QueryContext): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(context)
      .filter(([, value]) => value !== undefined)
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([key, value]) => [key, normalizeValue(value)]),
  );
}

function normalizeValue(value: unknown): unknown {
  if (Array.isArray(value)) return [...value].map(normalizeValue).sort((left, right) => JSON.stringify(left).localeCompare(JSON.stringify(right)));
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).sort(([left], [right]) => left.localeCompare(right)).map(([key, nested]) => [key, normalizeValue(nested)]));
  }
  return value;
}

function queryKeyMatchesFamily(family: EffectFamily, queryKey: readonly unknown[]): boolean {
  const namespace = namespaceForFamily(family);
  const [, suffix] = family.split(':', 2);
  if (queryKey[0] !== namespace.version || queryKey[1] !== namespace.name || queryKey[2] !== suffix) return false;
  return family === 'source:related' || family === 'tasks:related' ? queryKey[3] === family : true;
}

function queryIdentity(queryKey: readonly unknown[], family: EffectFamily): Record<string, unknown> {
  const [, suffix] = family.split(':', 2);
  const value = suffix === 'detail' ? queryKey[4] : family === 'source:related' || family === 'tasks:related' ? queryKey[4] : queryKey[3];
  return isRecord(value) ? value : {};
}

function queryIdentityMatches(queryKey: readonly unknown[], family: EffectFamily, input: Stage9MutationEffectInput): boolean {
  const identity = queryIdentity(queryKey, family);
  if (identity.scopeFingerprint !== input.scopeFingerprint || identity.authzVersion !== input.authzVersion) return false;
  if (input.sourceId !== undefined && identity.sourceId !== undefined && identity.sourceId !== input.sourceId) return false;
  if (input.sourceType !== undefined && identity.sourceType !== undefined && identity.sourceType !== input.sourceType) return false;
  if (input.sourceType !== undefined && !sourceTypeFilterMatches(identity, input.sourceType)) return false;
  if (input.orderId !== undefined && identity.orderId !== undefined && identity.orderId !== input.orderId) return false;
  return true;
}

function queryTargetMatches(queryKey: readonly unknown[], family: EffectFamily, input: Stage9MutationEffectInput, hasDependentEffects: boolean): boolean {
  const [, suffix] = family.split(':', 2);
  if (suffix === 'detail') {
    const resourceId = typeof queryKey[3] === 'string' ? queryKey[3] : undefined;
    if (resourceId === undefined) return false;
    if (family === 'tasks:detail' && hasDependentEffects && (input.dependentTaskIds === undefined || input.dependentTaskIds.kind !== 'known')) return true;
    if (family === 'tasks:detail' && hasDependentEffects && input.dependentTaskIds?.kind === 'known') {
      return new Set([...(input.resourceId === undefined ? [] : [input.resourceId]), ...input.dependentTaskIds.ids]).has(resourceId);
    }
    return input.resourceId === undefined || input.resourceId === resourceId;
  }
  const identity = queryIdentity(queryKey, family);
  if (input.resourceId !== undefined && identity.resourceId !== undefined && identity.resourceId !== input.resourceId) return false;
  return true;
}

function sourceTypeFilterMatches(identity: Record<string, unknown>, sourceType: string): boolean {
  const filters = identity.filters;
  if (!isRecord(filters) || filters['filter[sourceType]'] === undefined) return true;
  const raw = filters['filter[sourceType]'];
  const values = Array.isArray(raw) ? raw : [raw];
  return values.every((value): value is string => typeof value === 'string') && values.includes(sourceType);
}

function domainForOperation(operationId: Stage9MutationId): Stage9FilesDomain {
  if (operationId.includes('Delivery')) return 'deliveries';
  if (operationId.includes('Document')) return 'documents';
  return 'tasks';
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
