import { describe, expect, it } from 'vitest';

import { resolveFixtureCapabilities } from './fixture-capabilities';

describe('fixture capability overrides', () => {
  it('accepts only the v2 capabilities used by the local harness', () => {
    expect(resolveFixtureCapabilities('?fixtureCapabilities=payment.create,inventory.adjust,unknown')).toEqual([
      'payment.create',
      'inventory.adjust',
    ]);
  });

  it('does not create an override for an absent or empty query', () => {
    expect(resolveFixtureCapabilities('')).toBeUndefined();
    expect(resolveFixtureCapabilities('?fixtureCapabilities=unknown')).toBeUndefined();
  });
});
