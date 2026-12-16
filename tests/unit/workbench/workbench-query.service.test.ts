import { DomainProblemError } from '../../../apps/api/src/common/http/domain-error.js';
import type { AuthorizationPrincipal } from '../../../apps/api/src/modules/identity/domain/authz.js';
import { WorkbenchQueryService } from '../../../apps/api/src/modules/workbench/application/workbench-query.service.js';
import type { WorkbenchReadStore, WorkbenchSummaryReadInput } from '../../../apps/api/src/modules/workbench/application/workbench.ports.js';

const organizationId = '10000000-0000-4000-8000-000000000001';
const userId = '10000000-0000-4000-8000-000000000002';
const groupId = '10000000-0000-4000-8000-000000000003';

describe('WorkbenchQueryService', () => {
  it('requires workbench.read and an active principal', async () => {
    const store = new FakeStore();
    const service = new WorkbenchQueryService(store, { timeZoneForOrganization: async () => 'Asia/Shanghai' });
    await expect(service.getSummary(principal({ status: 'DISABLED' }), {})).rejects.toMatchObject({ status: 403 });
    await expect(service.getSummary(principal({ permissions: new Set(['task.read']) }), {})).rejects.toMatchObject({ status: 403 });
    expect(store.inputs).toHaveLength(0);
  });

  it('omits sections without capability and includes authorized empty scopes', async () => {
    const store = new FakeStore();
    const service = new WorkbenchQueryService(store, { timeZoneForOrganization: async () => 'Asia/Shanghai' });
    const result = await service.getSummary(principal({
      permissions: new Set(['workbench.read', 'document.read']),
      scopes: new Map([['DOCUMENT', { resourceType: 'DOCUMENT', scopeType: 'GROUP_SET', groupIds: [] }]]),
    }), {});
    expect(result.documents).toBeDefined();
    expect(result.deliveries).toBeUndefined();
    expect(result.tasks).toBeUndefined();
    expect(result.appliedScope).toBe('GROUP_SET');
    expect(result.documents).toEqual({
      reviewPending: { count: 0, items: [] },
      renderFailed: { count: 0, items: [] },
      recentlyIssued: { count: 0, items: [] },
    });
    expect(store.inputs[0]?.sectionScopes.documents).toEqual({ resourceType: 'DOCUMENT', scopeType: 'GROUP_SET', groupIds: [] });
  });

  it('passes independently authorized per-domain scopes and the configured IANA zone to one store read', async () => {
    const store = new FakeStore();
    const service = new WorkbenchQueryService(store, { timeZoneForOrganization: async () => 'America/Los_Angeles' });
    const result = await service.getSummary(principal({
      permissions: new Set(['workbench.read', 'document.read', 'delivery.read', 'task.read']),
      scopes: new Map([
        ['DOCUMENT', { resourceType: 'DOCUMENT', scopeType: 'OWN', groupIds: [] }],
        ['DELIVERY', { resourceType: 'DELIVERY', scopeType: 'ALL_ORG', groupIds: [] }],
        ['TASK', { resourceType: 'TASK', scopeType: 'GROUP_SET', groupIds: [groupId] }],
      ]),
    }), { asOf: '2026-12-13T12:00:00Z' });
    expect(store.calls).toBe(1);
    expect(store.inputs[0]).toMatchObject({
      asOf: '2026-12-13T12:00:00Z',
      timeZone: 'America/Los_Angeles',
      sectionScopes: {
        documents: { scopeType: 'OWN' }, deliveries: { scopeType: 'ALL_ORG' }, tasks: { scopeType: 'GROUP_SET', groupIds: [groupId] },
      },
    });
    expect(result.appliedScope).toBe('OWN');
  });

  it('uses the request-entry instant as default asOf and gives explicit asOf precedence', async () => {
    const store = new FakeStore();
    const service = new WorkbenchQueryService(store, { timeZoneForOrganization: async () => 'Asia/Shanghai' });
    await service.getSummary(principal(), {}, '2026-12-12T15:59:59.999Z');
    await service.getSummary(principal(), { asOf: '2026-12-11T12:00:00Z' }, '2026-12-12T16:00:00.001Z');
    expect(store.inputs.map((input) => input.asOf)).toEqual(['2026-12-12T15:59:59.999Z', '2026-12-11T12:00:00Z']);
  });

  it.each([
    ['impossible calendar date', { asOf: '2026-02-30T12:00:00Z' }],
    ['timestamp without offset', { asOf: '2026-12-13T12:00:00' }],
    ['unknown timezone', { timeZone: 'Mars/Olympus' }],
    ['timezone alias rejected by the accepted shape', { timeZone: 'UTC' }],
  ])('rejects %s before accessing the store', async (_name, query) => {
    const store = new FakeStore();
    const service = new WorkbenchQueryService(store, { timeZoneForOrganization: async () => 'Asia/Shanghai' });
    await expect(service.getSummary(principal(), query)).rejects.toBeInstanceOf(DomainProblemError);
    expect(store.inputs).toHaveLength(0);
  });

  it('fails closed when a granted section has no matching scope and propagates section failures', async () => {
    const store = new FakeStore();
    const service = new WorkbenchQueryService(store, { timeZoneForOrganization: async () => 'Asia/Shanghai' });
    await expect(service.getSummary(principal({ permissions: new Set(['workbench.read', 'task.read']) }), {})).rejects.toMatchObject({ status: 403 });
    store.failure = new Error('projection unavailable');
    await expect(service.getSummary(principal(), {})).rejects.toThrow('projection unavailable');
  });
});

class FakeStore implements WorkbenchReadStore {
  readonly inputs: WorkbenchSummaryReadInput[] = [];
  failure: Error | undefined;
  get calls(): number { return this.inputs.length; }

  async readSummary(input: WorkbenchSummaryReadInput) {
    this.inputs.push(input);
    if (this.failure !== undefined) throw this.failure;
    const empty = (names: readonly string[]) => Object.fromEntries(names.map((name) => [name, { count: 0, items: [] }])) as never;
    return {
      generatedAt: '2026-12-13T12:00:00.000000Z',
      asOf: input.asOf ?? '2026-12-13T12:00:00.000000Z',
      timeZone: input.timeZone,
      ...(input.sectionScopes.documents === undefined ? {} : { documents: empty(['reviewPending', 'renderFailed', 'recentlyIssued']) }),
      ...(input.sectionScopes.deliveries === undefined ? {} : { deliveries: empty(['blocked', 'milestonesDue', 'openExceptions']) }),
      ...(input.sectionScopes.tasks === undefined ? {} : { tasks: empty(['today', 'upcoming', 'overdue', 'unassigned']) }),
    };
  }
}

function principal(overrides: Partial<AuthorizationPrincipal> = {}): AuthorizationPrincipal {
  return {
    userId,
    organizationId,
    status: 'ACTIVE',
    permissions: new Set(['workbench.read']),
    scopes: new Map(),
    authzVersion: 1,
    sessionEpoch: 1,
    ...overrides,
  };
}
