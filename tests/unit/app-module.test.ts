import 'reflect-metadata';
import { InMemoryIdempotencyStore } from '../../apps/api/src/modules/integration/idempotency/in-memory-idempotency-store.js';
import { AppModule } from '../../apps/api/src/app.module.js';
import type { ContractValidator } from '../../packages/contracts/openapi/runtime-validator.js';
import type { RuntimeConfig } from '../../apps/api/src/config/runtime-config.js';
import { TasksV2Controller } from '../../apps/api/src/modules/operations/tasks/transport/tasks-v2.controller.js';
import { WorkbenchV2Controller } from '../../apps/api/src/modules/workbench/transport/workbench-v2.controller.js';
import { DocumentsReadService } from '../../apps/api/src/modules/documents/application/documents-read.js';
import { PostgresDocumentsReadStore } from '../../apps/api/src/modules/documents/infrastructure/postgres-documents-read.store.js';
import { DocumentsV2Controller } from '../../apps/api/src/modules/documents/transport/documents-v2.controller.js';
import { DeliveryV2Controller } from '../../apps/api/src/modules/operations/delivery/transport/delivery-v2.controller.js';
import { PostgresTaskCommentFileAuthorizationResolver } from '../../apps/api/src/modules/v2/task-comment-file-authorization.resolver.js';
import { LocalOrganizationUsersV2Controller } from '../../apps/api/src/modules/v2/local-organization-users-v2.controller.js';

describe('API module provider wiring', () => {
  it('uses an explicit factory for the configurable in-memory test store', () => {
    const providers = Reflect.getMetadata('providers', AppModule) as unknown[];
    expect(providers.some((provider) => typeof provider === 'object' && provider !== null && 'provide' in provider && provider.provide === InMemoryIdempotencyStore && 'useFactory' in provider && typeof provider.useFactory === 'function')).toBe(true);
  });

  it('registers the Tasks routes only for the explicit local business contract', () => {
    const config = {} as RuntimeConfig;
    const validator = {} as ContractValidator;
    const formal = AppModule.register(config, validator);
    const local = AppModule.register(config, validator, undefined, undefined, 'JOYHO40_LOCAL');

    expect(formal.controllers ?? []).not.toContain(TasksV2Controller);
    expect(local.controllers ?? []).toContain(TasksV2Controller);
    expect(formal.controllers ?? []).not.toContain(WorkbenchV2Controller);
    expect(local.controllers ?? []).toContain(WorkbenchV2Controller);
    expect(formal.controllers ?? []).not.toContain(DocumentsV2Controller);
    expect(local.controllers ?? []).toContain(DocumentsV2Controller);
    expect(formal.controllers ?? []).not.toContain(DeliveryV2Controller);
    expect(local.controllers ?? []).toContain(DeliveryV2Controller);
    expect(formal.controllers ?? []).not.toContain(LocalOrganizationUsersV2Controller);
    expect(local.controllers ?? []).toContain(LocalOrganizationUsersV2Controller);
  });

  it('provides the signed Documents read store and service in the host module', () => {
    const providers = Reflect.getMetadata('providers', AppModule) as unknown[];
    const tokens = providers.flatMap((provider) => typeof provider === 'object' && provider !== null && 'provide' in provider ? [provider.provide] : []);

    expect(tokens).toContain(PostgresDocumentsReadStore);
    expect(tokens).toContain(DocumentsReadService);
    expect(tokens).toContain(PostgresTaskCommentFileAuthorizationResolver);
  });
});
