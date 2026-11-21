import type { SessionRuntime } from './session-runtime';
import type { SessionSnapshot } from './types';

export interface AppStartupCallbacks {
  installRouter: () => void | Promise<void>;
  mount: () => void;
}

/**
 * The initial URL must not be consumed until the session capability snapshot
 * is stable. Otherwise a direct link can render a guarded module before the
 * bootstrap result is available to the router.
 */
export async function bootstrapSessionBeforeRouter(
  runtime: Pick<SessionRuntime, 'bootstrap'>,
  callbacks: AppStartupCallbacks,
): Promise<SessionSnapshot> {
  const snapshot = await runtime.bootstrap();
  await callbacks.installRouter();
  callbacks.mount();
  return snapshot;
}
