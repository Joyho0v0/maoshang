import 'reflect-metadata';
import { InMemoryIdempotencyStore } from '../../apps/api/src/modules/integration/idempotency/in-memory-idempotency-store.js';
import { AppModule } from '../../apps/api/src/app.module.js';
import type { ContractValidator } from '../../packages/contracts/openapi/runtime-validator.js';
import type { RuntimeConfig } from '../../apps/api/src/config/runtime-config.js';
import { TasksV2Controller } from '../../apps/api/src/modules/operations/tasks/transport/tasks-v2.controller.js';
import { IdentityV2ReadController } from '../../apps/api/src/modules/identity/transport/identity-v2-read.controller.js';
import { LocalOrganizationUsersV2Controller } from '../../apps/api/src/modules/v2/local-organization-users-v2.controller.js';
import { createApp } from '../../apps/api/src/main.js';

describe('API module provider wiring', () => {
  it('uses an explicit factory for the configurable in-memory test store', () => {
    const providers = Reflect.getMetadata('providers', AppModule) as unknown[];
    expect(providers.some((provider) => typeof provider === 'object' && provider !== null && 'provide' in provider && provider.provide === InMemoryIdempotencyStore && 'useFactory' in provider && typeof provider.useFactory === 'function')).toBe(true);
  });

  it('registers Tasks and only the signed organization user list route for the explicit local contract', () => {
    const config = {} as RuntimeConfig;
    const validator = {} as ContractValidator;
    const formal = AppModule.register(config, validator);
    const local = AppModule.register(config, validator, undefined, undefined, 'JOYHO40_LOCAL');

    expect(formal.controllers ?? []).not.toContain(TasksV2Controller);
    expect(formal.controllers ?? []).not.toContain(LocalOrganizationUsersV2Controller);
    expect(local.controllers ?? []).toContain(TasksV2Controller);
    expect(local.controllers ?? []).toContain(LocalOrganizationUsersV2Controller);
    expect(local.controllers ?? []).not.toContain(IdentityV2ReadController);
  });

  it('initializes the local wrapper route without mounting the other signed Identity read routes', async () => {
    const app = await createApp({
      config: { nodeEnv: 'test', databaseUrl: 'postgres://127.0.0.1:59999/unused', sessionSecret: 's'.repeat(32), v2CursorSecret: 'c'.repeat(32) },
      localBusinessContract: 'JOYHO40_LOCAL',
    });
    try {
      app.useLogger(false);
      await app.init();
      const http = app.getHttpAdapter().getInstance();
      const users = await http.inject({ method: 'GET', url: '/api/v2/organizations/00000000-0000-4000-8000-000000000001/users' });
      expect(users.statusCode).toBe(401);
      expect(users.json()).toMatchObject({ code: 'AUTHENTICATION_REQUIRED' });
      const tree = await http.inject({ method: 'GET', url: '/api/v2/organizations/current/tree' });
      const grantable = await http.inject({ method: 'GET', url: '/api/v2/organizations/00000000-0000-4000-8000-000000000001/grantable-access' });
      expect(tree.statusCode).toBe(404);
      expect(grantable.statusCode).toBe(404);
    } finally {
      await app.close();
    }
  });

  it('limits the cursor signing-key requirement to the local Identity list profile', async () => {
    const shortKeyConfig = { nodeEnv: 'test', databaseUrl: 'postgres://127.0.0.1:59999/unused', sessionSecret: 's'.repeat(32), v2CursorSecret: 'short' } as const;
    await expect(createApp({ config: shortKeyConfig, localBusinessContract: 'JOYHO40_LOCAL' })).rejects.toThrow(/V2_CURSOR_SECRET/);

    const formalApp = await createApp({ config: shortKeyConfig });
    try {
      await formalApp.init();
      expect(formalApp).toBeDefined();
    } finally {
      await formalApp.close();
    }
  });
});
