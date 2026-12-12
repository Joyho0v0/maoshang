import type { components } from '../../../../packages/contracts/openapi/v2/review/2.2.0-review/types';

import { stage9QueryKey } from './stage9-cache';
import { createStage9Request } from './stage9-contract';
import { stableStringify } from './security';
import type { SessionRuntime } from './session-runtime';
import type { SessionSnapshot } from './types';

export type WorkbenchSummaryV2 = components['schemas']['WorkbenchSummaryV2'];
export type WorkbenchSummaryOptions = {
  readonly asOf?: string;
  readonly timeZone?: string;
};

export interface WorkspaceApi {
  getWorkbenchSummaryV2(options?: WorkbenchSummaryOptions): Promise<WorkbenchSummaryV2>;
}

export interface WorkbenchSessionContext {
  readonly sessionEpoch: number;
  readonly scopeFingerprint: string;
  readonly authzVersion: number;
}

export const WORKSPACE_API_KEY = Symbol('workspace-api');

export function workbenchSessionContext(snapshot: SessionSnapshot): WorkbenchSessionContext | undefined {
  if (snapshot.status !== 'authenticated' || snapshot.identity === undefined) return undefined;
  return {
    sessionEpoch: snapshot.epoch,
    scopeFingerprint: stableStringify({
      organizationId: snapshot.identity.organizationId,
      scopeSummary: snapshot.identity.scopeSummary,
    }),
    authzVersion: snapshot.identity.authzVersion,
  };
}

export function workspaceSummaryQueryKey(
  context: WorkbenchSessionContext | undefined,
  options: WorkbenchSummaryOptions = {},
): readonly unknown[] {
  if (context === undefined) return ['v2', 'workbench', 'summary', 'disabled', options];
  const scoped = {
    operation: 'getWorkbenchSummaryV2',
    scopeFingerprint: context.scopeFingerprint,
    authzVersion: context.authzVersion,
    ...(options.asOf === undefined ? {} : { asOf: options.asOf }),
    ...(options.timeZone === undefined ? {} : { timeZone: options.timeZone }),
  };
  return [
    ...stage9QueryKey('workbench:summary', scoped),
    { ...context, ...options },
  ];
}

export function createWorkspaceApi(runtime: Pick<SessionRuntime, 'request'>): WorkspaceApi {
  return {
    async getWorkbenchSummaryV2(options = {}): Promise<WorkbenchSummaryV2> {
      const response = await runtime.request<WorkbenchSummaryV2>(createStage9Request('getWorkbenchSummaryV2', {
        query: {
          ...(options.asOf === undefined ? {} : { asOf: options.asOf }),
          ...(options.timeZone === undefined ? {} : { timeZone: options.timeZone }),
        },
      }));
      assertWorkbenchItemLimit(response.data);
      return response.data;
    },
  };
}

function assertWorkbenchItemLimit(summary: WorkbenchSummaryV2): void {
  for (const section of [summary.documents, summary.deliveries, summary.tasks]) {
    if (section === undefined) continue;
    for (const bucket of Object.values(section)) {
      if (!Array.isArray(bucket.items) || bucket.items.length > 20) {
        throw new Error('Workbench summary bucket exceeds 20 items.');
      }
    }
  }
}
