import { describe, expect, it, vi } from 'vitest';
import { IdentityV2ReadService } from '../../apps/api/src/modules/identity/application/identity-v2-read.service.js';
import { IdentityV2ReadController } from '../../apps/api/src/modules/identity/transport/identity-v2-read.controller.js';
import type { AuthorizationPrincipal } from '../../apps/api/src/modules/identity/domain/authz.js';

const organizationId = '00000000-0000-4000-8000-000000000001';
const principal: AuthorizationPrincipal = {
  userId: '00000000-0000-4000-8000-000000000011',
  organizationId,
  status: 'ACTIVE',
  permissions: new Set(['user.list']),
  scopes: new Map([['USER', { resourceType: 'USER', scopeType: 'ALL_ORG', groupIds: [] }]]),
  authzVersion: 1,
  sessionEpoch: 1,
};

describe('local Identity user pagination key boundary', () => {
  it.each([
    { label: 'missing', secret: undefined },
    { label: 'short', secret: 'legacy-short-key' },
  ])('rejects the local user list when its cursor key is $label', async ({ secret }) => {
    const store = { listOrganizationUsers: vi.fn() };
    const service = new IdentityV2ReadService(store as never, secret);
    const controller = new IdentityV2ReadController(service);
    const request = {
      method: 'GET',
      url: `/api/v2/organizations/${organizationId}/users`,
      headers: { 'x-request-id': '00000000-0000-4000-8000-000000000099' },
      query: {},
      user: principal,
    };
    const reply = { header: vi.fn().mockReturnThis() };

    await expect(controller.listOrganizationUsers(request as never, organizationId, reply as never)).rejects.toMatchObject({
      problem: expect.objectContaining({ status: 503, code: 'DEPENDENCY_UNAVAILABLE', retryable: true }),
    });
    expect(store.listOrganizationUsers).not.toHaveBeenCalled();
  });
});
