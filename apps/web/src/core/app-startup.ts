import type { SessionRuntime } from './session-runtime';
import type { SessionSnapshot } from './types';

export interface AppStartupCallbacks {
  installRouter: () => void | Promise<void>;
  mount: () => void;
  afterBootstrap?: (snapshot: SessionSnapshot) => void | Promise<void>;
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

/**
 * Install the guarded router and mount the loading shell while the initial
 * session request is in flight. The runtime owns the request deadline; this
 * helper only controls the order in which the shell becomes observable.
 */
export async function bootstrapSessionWithLoading(
  runtime: Pick<SessionRuntime, 'bootstrap'>,
  callbacks: AppStartupCallbacks,
): Promise<SessionSnapshot> {
  const bootstrap = runtime.bootstrap();
  await callbacks.installRouter();
  callbacks.mount();
  const snapshot = await bootstrap;
  await callbacks.afterBootstrap?.(snapshot);
  return snapshot;
}
