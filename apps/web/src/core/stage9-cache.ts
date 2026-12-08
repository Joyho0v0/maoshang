import candidateCatalog from '../../../../packages/contracts/openapi/v2/review/2.2.0-review/joyho-40-operations.json';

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
