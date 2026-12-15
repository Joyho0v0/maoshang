import { stableStringify } from './security';
import type { SessionIdentity } from './types';

export function readScopeFingerprint(identity: Pick<SessionIdentity, 'organizationId' | 'scopeSummary'>): string {
  return stableStringify({ organizationId: identity.organizationId, scopeSummary: identity.scopeSummary });
}
