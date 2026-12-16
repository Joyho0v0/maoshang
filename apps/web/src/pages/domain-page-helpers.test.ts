import { ref } from 'vue';
import { describe, expect, it, vi } from 'vitest';

import { pendingRecovery } from './domain-page-helpers';

describe('pendingRecovery', () => {
  it('starts at most one manual recovery while the previous one is in flight', async () => {
    let resolveRecovery!: () => void;
    const pending = { commandId: 'command-1' };
    const result = ref(pending);
    const saving = ref(false);
    const complete = vi.fn(() => new Promise<void>((resolve) => { resolveRecovery = resolve; }));
    const recover = pendingRecovery(result, saving, complete);

    recover();
    recover();

    expect(complete).toHaveBeenCalledTimes(1);
    expect(complete).toHaveBeenCalledWith(pending);

    resolveRecovery();
    await Promise.resolve();
    await Promise.resolve();

    recover();
    expect(complete).toHaveBeenCalledTimes(2);
  });
});
