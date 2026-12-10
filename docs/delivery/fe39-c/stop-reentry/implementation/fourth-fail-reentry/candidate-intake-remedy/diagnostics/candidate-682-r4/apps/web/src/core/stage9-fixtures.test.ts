import fixtures from '../../../../packages/contracts/openapi/v2/review/2.2.0-review/fixtures.json';

import {
  getStage9Fixture,
  stage9FixtureById,
  stage9PositiveFixtures,
} from './stage9-fixtures';

describe('Stage 9 fixtures', () => {
  it('exposes only marked review fixtures from the accepted bundle', () => {
    expect(stage9PositiveFixtures.length).toBe(fixtures.joyho40.positive.length);
    expect(stage9PositiveFixtures.every((fixture) => fixture.marker === 'FIXTURE')).toBe(true);
    expect(getStage9Fixture('task-dependency-redacted')).toEqual(expect.objectContaining({ marker: 'FIXTURE', schema: 'TaskDependencyV2', value: { visibility: 'REDACTED', blocking: true } }));
    expect(stage9FixtureById.get('task-create-manual-action')?.value).not.toHaveProperty('dependencyIds');
  });

  it('keeps redaction and authorized-empty semantics observable', () => {
    const redacted = getStage9Fixture('task-dependency-redacted');
    const workbench = getStage9Fixture('workbench-authorized-empty-sections');
    expect(redacted?.value).not.toHaveProperty('taskId');
    expect(redacted?.value).not.toHaveProperty('title');
    expect(redacted?.value).not.toHaveProperty('status');
    expect(workbench?.value).toMatchObject({
      documents: { reviewPending: { count: 0, items: [] } },
      deliveries: { blocked: { count: 0, items: [] } },
      tasks: { today: { count: 0, items: [] } },
    });
  });
});
