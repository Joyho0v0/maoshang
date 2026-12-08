import fixtureBundle from '../../../../packages/contracts/openapi/v2/review/2.2.0-review/fixtures.json';

import { isStage9OperationId } from './stage9-contract';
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

export interface Stage9FixtureAdapterOptions {
  readonly mode: 'fixture';
  readonly responses?: Partial<Record<string, HttpResponse<unknown>>>;
}

export interface Stage9FixtureAdapter {
  request(request: ApiRequest): Promise<HttpResponse<unknown>>;
}

export function createStage9FixtureAdapter(options: Stage9FixtureAdapterOptions): Stage9FixtureAdapter {
  if (options.mode !== 'fixture') throw new Error('Stage 9 fixture adapter requires explicit fixture mode.');
  return {
    async request(request): Promise<HttpResponse<unknown>> {
      if (!isStage9OperationId(request.operationId)) throw new Error(`Unknown Stage 9 fixture operationId: ${request.operationId ?? '(missing)'}`);
      const response = options.responses?.[request.operationId];
      if (response === undefined) throw new Error(`Stage 9 fixture response is not configured: ${request.operationId}`);
      return response;
    },
  };
}
