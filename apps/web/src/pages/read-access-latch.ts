interface ScopeState {
  revoked: boolean;
  revocationVersion: number;
  requestGeneration: number;
}

export interface ReadAccessAttempt {
  readonly generation: number;
  readonly revocationVersion: number;
}

const resourceStates = new WeakMap<object, Map<string, Map<string, ScopeState>>>();

export function createReadAccessLatch(owner: object, resource: string) {
  const resources = resourceStates.get(owner) ?? new Map<string, Map<string, ScopeState>>();
  resourceStates.set(owner, resources);
  const scopes = resources.get(resource) ?? new Map<string, ScopeState>();
  resources.set(resource, scopes);

  function state(scope: string): ScopeState {
    let value = scopes.get(scope);
    if (value === undefined) {
      value = { revoked: false, revocationVersion: 0, requestGeneration: 0 };
      scopes.set(scope, value);
    }
    return value;
  }

  return {
    isRevoked(scope: string): boolean { return state(scope).revoked; },
    begin(scope: string): ReadAccessAttempt {
      const value = state(scope);
      value.requestGeneration += 1;
      return { generation: value.requestGeneration, revocationVersion: value.revocationVersion };
    },
    isCurrent(scope: string, attempt: ReadAccessAttempt): boolean {
      return state(scope).requestGeneration === attempt.generation;
    },
    revoke(scope: string, attempt: ReadAccessAttempt): void {
      const value = state(scope);
      if (value.requestGeneration !== attempt.generation) return;
      value.revoked = true;
      value.revocationVersion += 1;
    },
    restore(scope: string, attempt: ReadAccessAttempt): void {
      const value = state(scope);
      if (value.requestGeneration === attempt.generation && value.revocationVersion === attempt.revocationVersion) {
        value.revoked = false;
      }
    },
  };
}
