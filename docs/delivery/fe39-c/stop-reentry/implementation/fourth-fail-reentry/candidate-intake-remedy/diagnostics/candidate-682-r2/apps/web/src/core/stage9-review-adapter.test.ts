import fixtures from '../../../../packages/contracts/openapi/v2/review/2.2.0-review/fixtures.json';

import { createStage9Request } from './stage9-contract';
import { createStage9ReviewAdapter } from './stage9-review-adapter';

describe('Stage 9 review adapter', () => {
  it('uses the candidate generated client and preserves repeated query keys', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(new Response(JSON.stringify(fixtures.joyho40.positive.find((fixture) => fixture.id === 'task-activity-empty-page')?.value), {
      status: 200,
      headers: {
        'X-Request-ID': '77777777-7777-4777-8777-777777777777',
        'Cache-Control': 'no-store',
      },
    }));
    const adapter = createStage9ReviewAdapter({ mode: 'api', fetch: fetchImpl });

    const response = await adapter.request(createStage9Request('listTaskActivityV2', {
      pathParams: { taskId: '55555555-5555-4555-8555-555555555555' },
      query: { 'page[size]': 20, sort: '-occurredAt,-id' },
    }));

    expect(response.status).toBe(200);
    expect(response.data).toEqual({ data: [], page: { nextCursor: null, hasNext: false } });
    expect(fetchImpl).toHaveBeenCalledWith('/api/v2/tasks/55555555-5555-4555-8555-555555555555/activity?page%5Bsize%5D=20&sort=-occurredAt%2C-id', expect.objectContaining({ method: 'GET', credentials: 'include' }));
  });

  it('does not accept candidate input that smuggles dependencyIds into createTask', async () => {
    const adapter = createStage9ReviewAdapter({ mode: 'api', fetch: vi.fn() });

    await expect(adapter.request({
      ...createStage9Request('createTaskV2', {
        body: { ...fixtures.joyho40.positive.find((fixture) => fixture.id === 'task-create-manual-action')?.value, dependencyIds: ['55555555-5555-4555-8555-555555555556'] } as never,
        idempotencyKey: 'idem-task',
      }),
      headers: {
        'X-CSRF-Token': 'csrf-token-value-with-at-least-16',
        'Idempotency-Key': 'idem-task',
      },
    })).rejects.toThrow(/dependency|invalid|schema/i);
  });
});
