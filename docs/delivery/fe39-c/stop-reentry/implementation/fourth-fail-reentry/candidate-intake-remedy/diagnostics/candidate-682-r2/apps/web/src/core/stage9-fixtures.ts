import fixtureBundle from '../../../../packages/contracts/openapi/v2/review/2.2.0-review/fixtures.json';

import {
  isStage9OperationId,
  STAGE9_MUTATION_IDS,
  type Stage9CommandStatusId,
  type Stage9MutationId,
  type Stage9OperationId,
} from './stage9-contract';
import type { ApiRequest, HttpResponse } from './types';

export interface Stage9FixtureRecord {
  readonly id: string;
  readonly marker: 'FIXTURE';
  readonly schema: string;
  readonly value: unknown;
}

const fixtureRecords = fixtureBundle.joyho40.positive as readonly Stage9FixtureRecord[];
const negativeFixtureRecords = fixtureBundle.joyho40.negative as readonly Stage9FixtureRecord[];

export const stage9PositiveFixtures = Object.freeze([...fixtureRecords]);
export const stage9NegativeFixtures = Object.freeze([...negativeFixtureRecords]);
export const stage9FixtureById = new Map(stage9PositiveFixtures.map((fixture) => [fixture.id, fixture] as const));

export function getStage9Fixture(id: string): Stage9FixtureRecord | undefined {
  return stage9FixtureById.get(id);
}

export function getStage9NegativeFixture(id: string): Stage9FixtureRecord | undefined {
  return stage9NegativeFixtures.find((fixture) => fixture.id === id);
}

export type Stage9FixtureOperationId = Stage9OperationId | Stage9CommandStatusId;
export type Stage9FixtureResponseResolver =
  | HttpResponse<unknown>
  | ((request: ApiRequest) => HttpResponse<unknown> | Promise<HttpResponse<unknown>>);

export type Stage9FixtureResponses = Partial<Record<Stage9FixtureOperationId, Stage9FixtureResponseResolver>>;

export interface Stage9FixtureAdapterOptions {
  readonly mode: 'fixture';
  readonly responses?: Stage9FixtureResponses;
}

export interface Stage9FixtureAdapter {
  request(request: ApiRequest): Promise<HttpResponse<unknown>>;
}

const activityPage = getStage9Fixture('task-activity-empty-page')?.value;
if (activityPage === undefined) throw new Error('Missing task activity fixture.');

const configuredFixtureResponses: Stage9FixtureResponses = {
  listTaskActivityV2: { status: 200, data: activityPage, headers: {} },
  listDocumentActivityV2: { status: 200, data: activityPage, headers: {} },
  listDeliveryActivityV2: { status: 200, data: activityPage, headers: {} },
  ...Object.fromEntries(STAGE9_MUTATION_IDS.map((operationId) => [operationId, () => pendingFixtureResponse(operationId)])),
  getCommandStatusV2: (request) => pendingStatusFixtureResponse(request),
};

export const STAGE9_FIXTURE_RESPONSES: Readonly<Stage9FixtureResponses> = Object.freeze({ ...configuredFixtureResponses });
let activeFixtureResponses: Stage9FixtureResponses = { ...configuredFixtureResponses };

/**
 * Explicit process-local fixture seam. A caller may add a read, pending, or
 * terminal receipt response without changing generated contracts or touching
 * the network. The returned disposer restores the previous configuration.
 */
export function configureStage9FixtureResponses(responses: Stage9FixtureResponses): () => void {
  const previous = activeFixtureResponses;
  activeFixtureResponses = { ...activeFixtureResponses, ...responses };
  return () => {
    activeFixtureResponses = previous;
  };
}

export function resetStage9FixtureResponses(): void {
  activeFixtureResponses = { ...configuredFixtureResponses };
}

export function createStage9FixtureAdapter(options: Stage9FixtureAdapterOptions): Stage9FixtureAdapter {
  if (options.mode !== 'fixture') throw new Error('Stage 9 fixture adapter requires explicit fixture mode.');
  const responses = { ...activeFixtureResponses, ...(options.responses ?? {}) };
  return {
    async request(request): Promise<HttpResponse<unknown>> {
      const operationId = request.operationId;
      const commandOperation = getHeader(request.headers, 'X-Command-Operation');
      const isCandidateStatus = operationId === 'getCommandStatusV2' && isStage9MutationOperation(commandOperation);
      if (!isStage9OperationId(operationId) && !isCandidateStatus) {
        throw new Error(`Unknown Stage 9 fixture operationId: ${operationId ?? '(missing)'}`);
      }
      const response = responses[operationId as Stage9FixtureOperationId]
        ?? (isCandidateStatus ? responses[commandOperation] : undefined);
      if (response === undefined) throw new Error(`Stage 9 fixture response is not configured: ${operationId}`);
      return typeof response === 'function' ? response(request) : response;
    },
  };
}

function pendingFixtureResponse(operationId: Stage9MutationId): HttpResponse<unknown> {
  return {
    status: 202,
    data: {
      commandId: '99999999-9999-4999-8999-999999999999',
      operationId,
      state: 'IN_PROGRESS',
      startedAt: '2026-11-21T08:00:00Z',
      completedAt: null,
      expiresAt: '2099-01-01T00:00:00Z',
      retryAfterMs: 1,
      httpStatus: null,
      resource: null,
      resultHref: null,
      problem: null,
    },
    headers: { 'Retry-After': '1' },
  };
}

function pendingStatusFixtureResponse(request: ApiRequest): HttpResponse<unknown> {
  const operationId = getHeader(request.headers, 'X-Command-Operation');
  if (!isStage9MutationOperation(operationId)) throw new Error('Stage 9 fixture status requires a candidate command operation.');
  const pending = pendingFixtureResponse(operationId);
  return { ...pending, status: 200, headers: { 'Content-Location': '/api/v2/commands/status' } };
}

function isStage9MutationOperation(value: string | undefined): value is Stage9MutationId {
  return value !== undefined && (STAGE9_MUTATION_IDS as readonly string[]).includes(value);
}

function getHeader(headers: Readonly<Record<string, string>> | undefined, name: string): string | undefined {
  const key = Object.keys(headers ?? {}).find((candidate) => candidate.toLowerCase() === name.toLowerCase());
  return key === undefined ? undefined : headers?.[key];
}
