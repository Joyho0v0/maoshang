const deniedReadScopes = new WeakMap<object, Set<string>>();
const revocationVersions = new WeakMap<object, Map<string, number>>();

export function createReadAccessLatch(owner: object) {
  const scopes = deniedReadScopes.get(owner) ?? new Set<string>();
  deniedReadScopes.set(owner, scopes);
  const versions = revocationVersions.get(owner) ?? new Map<string, number>();
  revocationVersions.set(owner, versions);

  return {
    isRevoked(scope: string): boolean { return scopes.has(scope); },
    version(scope: string): number { return versions.get(scope) ?? 0; },
    revoke(scope: string): void {
      scopes.add(scope);
      versions.set(scope, (versions.get(scope) ?? 0) + 1);
    },
    restore(scope: string, version: number): void {
      if (this.version(scope) === version) scopes.delete(scope);
    },
  };
}
