const fixtureCapabilities = new Set([
  'inventory.read',
  'inventory.adjust',
  'payment.read',
  'payment.create',
  'payment.review',
] as const);

export type FixtureCapability = typeof fixtureCapabilities extends Set<infer T> ? T : never;

export function resolveFixtureCapabilities(search: string): readonly FixtureCapability[] | undefined {
  const values = new URLSearchParams(search).get('fixtureCapabilities')?.split(',') ?? [];
  const resolved = values.filter((value): value is FixtureCapability => fixtureCapabilities.has(value as FixtureCapability));
  return resolved.length > 0 ? resolved : undefined;
}
