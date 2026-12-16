import { DynamicModule, Inject, Injectable, Logger, Module, type OnModuleDestroy } from '@nestjs/common';
import pg from 'pg';
import type { RuntimeConfig } from './config/runtime-config.js';
import { CsrfController } from './modules/auth/csrf/csrf.controller.js';
import { CsrfService } from './modules/auth/csrf/csrf.service.js';
import { SessionController } from './modules/auth/session.controller.js';
import { CommandStatusService } from './modules/integration/command-status/command-status.service.js';
import { CommandStatusController } from './modules/integration/command-status/command-status.controller.js';
import { InMemoryIdempotencyStore } from './modules/integration/idempotency/in-memory-idempotency-store.js';
import { RequestSafetyGuard } from './common/security/request-safety.guard.js';
import { IDEMPOTENCY_REPOSITORY, PostgresIdempotencyRepository } from './modules/integration/idempotency/postgres-idempotency-repository.js';
import type { ContractValidator } from '../../../packages/contracts/openapi/runtime-validator.js';
import { AuthenticationGuard } from './modules/identity/transport/authentication.guard.js';
import { DisabledAuthenticationProvider, LoginAttemptLimiter, SECURITY_AUDIT_FAILURE_REPORTER, SessionService, type AuthenticationProvider, type IdentityStore, type SecurityAuditFailure, type SecurityAuditFailureReporter } from './modules/identity/application/session.service.js';
import { PostgresIdentityStore } from './modules/identity/infrastructure/postgres-identity.store.js';
import { PostgresLoginAttemptStore } from './modules/identity/infrastructure/postgres-login-attempt.store.js';
import { IdentityCommandService, IdentityServicePrincipalCommandService, type IdentityAuditQueryStore, type IdentityMutationStore } from './modules/identity/application/identity-command.service.js';
import { PostgresServicePrincipalStore } from './modules/identity/infrastructure/postgres-service-principal.store.js';
import { IdentityController } from './modules/identity/transport/identity.controller.js';
import { FilesController } from './modules/files/transport/files.controller.js';
import { FilesService } from './modules/files/application/files.service.js';
import { PostgresFilesStore } from './modules/files/infrastructure/postgres-files.store.js';
import { ControlledFakeObjectStorageAdapter } from './modules/files/infrastructure/file-adapters.js';
import type { ObjectStorageAdapter } from './modules/files/infrastructure/file-adapters.js';
import { CrmController } from './modules/crm/transport/crm.controller.js';
import { CrmService } from './modules/crm/application/crm.service.js';
import { PostgresCrmStore } from './modules/crm/infrastructure/postgres-crm.store.js';
import { CatalogController } from './modules/catalog/transport/catalog.controller.js';
import { CatalogService } from './modules/catalog/application/catalog.service.js';
import { PostgresCatalogStore } from './modules/catalog/infrastructure/postgres-catalog.store.js';
import { OrdersController } from './modules/orders/transport/orders.controller.js';
import { OrdersService } from './modules/orders/application/orders.service.js';
import { PostgresOrdersStore } from './modules/orders/infrastructure/postgres-orders.store.js';
import { V2Controller } from './modules/v2/v2.controller.js';
import { PostgresOrderFileAuthorizationResolver } from './modules/v2/order-file-authorization.resolver.js';
import { PostgresTaskCommentFileAuthorizationResolver } from './modules/v2/task-comment-file-authorization.resolver.js';
import type { RuntimeValidator as V2RuntimeValidator } from '../../../packages/contracts/openapi/v2/runtime-validator.js';
import { InventoryController } from './modules/inventory/transport/inventory.controller.js';
import { InventoryService } from './modules/inventory/application/inventory.service.js';
import { PostgresInventoryStore } from './modules/inventory/infrastructure/postgres-inventory.store.js';
import { ReceivablesController } from './modules/receivables/transport/receivables.controller.js';
import { ReceivablesService } from './modules/receivables/application/receivables.service.js';
import { PostgresReceivablesStore } from './modules/receivables/infrastructure/postgres-receivables.store.js';
import { DocumentsReadService } from './modules/documents/application/documents-read.js';
import { PostgresDocumentsReadStore } from './modules/documents/infrastructure/postgres-documents-read.store.js';
import { DocumentsV2Controller } from './modules/documents/transport/documents-v2.controller.js';
import { TasksService } from './modules/operations/tasks/application/tasks.service.js';
import { PostgresTaskReferencePolicy, PostgresTasksStore } from './modules/operations/tasks/infrastructure/postgres-tasks.store.js';
import { DEFAULT_TASK_EDIT_POLICY } from './modules/operations/tasks/domain/task.js';
import { TasksV2Controller } from './modules/operations/tasks/transport/tasks-v2.controller.js';
import { IdentityV2ReadController } from './modules/identity/transport/identity-v2-read.controller.js';
import { IdentityV2ReadService } from './modules/identity/application/identity-v2-read.service.js';
import { PostgresIdentityV2ReadStore } from './modules/identity/infrastructure/postgres-identity-v2-read.store.js';
import { LocalOrganizationUsersV2Controller } from './modules/v2/local-organization-users-v2.controller.js';
import { DeliveryReadService } from './modules/operations/delivery/application/delivery-read.service.js';
import { DeliveryPlanService } from './modules/operations/delivery/application/delivery-plan.service.js';
import { DeliveryExceptionService } from './modules/operations/delivery/application/delivery-exception.service.js';
import { DeliveryProgressService } from './modules/operations/delivery/application/delivery-progress.service.js';
import { PostgresDeliveryReadStore } from './modules/operations/delivery/infrastructure/postgres-delivery-read.store.js';
import { PostgresDeliveryCommandStore } from './modules/operations/delivery/infrastructure/postgres-delivery-command.store.js';
import { PostgresDeliveryListStore } from './modules/operations/delivery/infrastructure/postgres-delivery-list.store.js';
import { DeliveryV2Controller } from './modules/operations/delivery/transport/delivery-v2.controller.js';
import { WorkbenchQueryService } from './modules/workbench/application/workbench-query.service.js';
import { PostgresWorkbenchStore } from './modules/workbench/infrastructure/postgres-workbench.store.js';
import { WorkbenchV2Controller } from './modules/workbench/transport/workbench-v2.controller.js';
import { DomainProblemError } from './common/http/domain-error.js';
import type { TaskTimePolicy } from './modules/operations/tasks/application/tasks.ports.js';
import type { BusinessContractProfile } from './modules/v2/local-business-contract.js';

@Injectable()
export class DatabasePoolProvider implements OnModuleDestroy {
  readonly pool: pg.Pool;

  constructor(@Inject('RUNTIME_CONFIG') config: RuntimeConfig) {
    this.pool = new pg.Pool({ connectionString: config.databaseUrl, max: 10 });
  }

  async onModuleDestroy(): Promise<void> {
    await this.pool.end();
  }
}

@Module({
  controllers: [CsrfController, SessionController, CommandStatusController, IdentityController, FilesController, CrmController, CatalogController, OrdersController, InventoryController, ReceivablesController, V2Controller],
  providers: [
    CsrfService,
    {
      provide: SECURITY_AUDIT_FAILURE_REPORTER,
      useFactory: (): SecurityAuditFailureReporter => {
        const logger = new Logger('SecurityAudit');
        return (failure: SecurityAuditFailure) => logger.error(JSON.stringify({ event: 'security_audit_write_failed', ...failure }));
      },
    },
    { provide: LoginAttemptLimiter, useFactory: (database: DatabasePoolProvider, config: RuntimeConfig) => new LoginAttemptLimiter(config.nodeEnv === 'test' ? {} : { store: new PostgresLoginAttemptStore(database.pool) }), inject: [DatabasePoolProvider, 'RUNTIME_CONFIG'] },
    { provide: InMemoryIdempotencyStore, useFactory: () => new InMemoryIdempotencyStore() },
    DatabasePoolProvider,
    { provide: 'DATABASE_POOL', useFactory: (database: DatabasePoolProvider) => database.pool, inject: [DatabasePoolProvider] },
    { provide: 'IDENTITY_STORE', useFactory: (database: DatabasePoolProvider): IdentityStore & IdentityMutationStore & IdentityAuditQueryStore => new PostgresIdentityStore(database.pool), inject: [DatabasePoolProvider] },
    { provide: IdentityCommandService, useFactory: (store: IdentityMutationStore & IdentityAuditQueryStore) => new IdentityCommandService(store), inject: ['IDENTITY_STORE'] },
    { provide: PostgresServicePrincipalStore, useFactory: (database: DatabasePoolProvider) => new PostgresServicePrincipalStore(database.pool), inject: [DatabasePoolProvider] },
    { provide: IdentityServicePrincipalCommandService, useFactory: (store: PostgresServicePrincipalStore) => new IdentityServicePrincipalCommandService(store), inject: [PostgresServicePrincipalStore] },
    { provide: 'AUTHENTICATION_PROVIDER', useClass: DisabledAuthenticationProvider },
    {
      provide: SessionService,
      useFactory: (store: IdentityStore, provider: AuthenticationProvider, csrf: CsrfService, reportAuditFailure: SecurityAuditFailureReporter) => new SessionService(store, provider, csrf, undefined, reportAuditFailure),
      inject: ['IDENTITY_STORE', 'AUTHENTICATION_PROVIDER', CsrfService, SECURITY_AUDIT_FAILURE_REPORTER],
    },
    AuthenticationGuard,
    { provide: IDEMPOTENCY_REPOSITORY, useFactory: (database: DatabasePoolProvider) => new PostgresIdempotencyRepository(database.pool), inject: [DatabasePoolProvider] },
    RequestSafetyGuard,
    { provide: CommandStatusService, useFactory: (repository: PostgresIdempotencyRepository, database: DatabasePoolProvider) => new CommandStatusService(repository, () => database.pool.connect()), inject: [IDEMPOTENCY_REPOSITORY, DatabasePoolProvider] },
    {
      provide: PostgresFilesStore,
      useFactory: (database: DatabasePoolProvider) => new PostgresFilesStore(database.pool),
      inject: [DatabasePoolProvider],
    },
    {
      provide: 'OBJECT_STORAGE_ADAPTER',
      useFactory: (config: RuntimeConfig): ObjectStorageAdapter => {
        if (config.nodeEnv === 'production') {
          throw new Error('Controlled object storage adapter is disabled in production.');
        }
        return new ControlledFakeObjectStorageAdapter();
      },
      inject: ['RUNTIME_CONFIG'],
    },
    {
      provide: 'ORDER_FILE_AUTHORIZATION_RESOLVER',
      useFactory: (database: DatabasePoolProvider) => new PostgresOrderFileAuthorizationResolver(database.pool),
      inject: [DatabasePoolProvider],
    },
    {
      provide: PostgresTaskCommentFileAuthorizationResolver,
      useFactory: (database: DatabasePoolProvider) => new PostgresTaskCommentFileAuthorizationResolver(database.pool),
      inject: [DatabasePoolProvider],
    },
    {
      provide: FilesService,
      useFactory: (store: PostgresFilesStore, objectStorage: ObjectStorageAdapter, resolver: PostgresOrderFileAuthorizationResolver, taskCommentResolver: PostgresTaskCommentFileAuthorizationResolver) => new FilesService(store, objectStorage, resolver, taskCommentResolver),
      inject: [PostgresFilesStore, 'OBJECT_STORAGE_ADAPTER', 'ORDER_FILE_AUTHORIZATION_RESOLVER', PostgresTaskCommentFileAuthorizationResolver],
    },
    {
      provide: PostgresCrmStore,
      useFactory: (database: DatabasePoolProvider) => new PostgresCrmStore(database.pool),
      inject: [DatabasePoolProvider],
    },
    {
      provide: CrmService,
      useFactory: (store: PostgresCrmStore) => new CrmService(store),
      inject: [PostgresCrmStore],
    },
    {
      provide: PostgresCatalogStore,
      useFactory: (database: DatabasePoolProvider) => new PostgresCatalogStore(database.pool),
      inject: [DatabasePoolProvider],
    },
    {
      provide: CatalogService,
      useFactory: (store: PostgresCatalogStore) => new CatalogService(store),
      inject: [PostgresCatalogStore],
    },
    {
      provide: PostgresOrdersStore,
      useFactory: (database: DatabasePoolProvider) => new PostgresOrdersStore(database.pool),
      inject: [DatabasePoolProvider],
    },
    {
      provide: OrdersService,
      useFactory: (store: PostgresOrdersStore, inventory: InventoryService) => new OrdersService(store, inventory),
      inject: [PostgresOrdersStore, InventoryService],
    },
    {
      provide: PostgresInventoryStore,
      useFactory: (database: DatabasePoolProvider) => new PostgresInventoryStore(database.pool),
      inject: [DatabasePoolProvider],
    },
    {
      provide: InventoryService,
      useFactory: (store: PostgresInventoryStore) => new InventoryService(store),
      inject: [PostgresInventoryStore],
    },
    {
      provide: PostgresReceivablesStore,
      useFactory: (database: DatabasePoolProvider, inventory: InventoryService, orders: OrdersService, files: FilesService) => new PostgresReceivablesStore(database.pool, inventory, orders, files),
      inject: [DatabasePoolProvider, InventoryService, OrdersService, FilesService],
    },
    {
      provide: ReceivablesService,
      useFactory: (store: PostgresReceivablesStore) => new ReceivablesService(store),
      inject: [PostgresReceivablesStore],
    },
    { provide: 'TASK_TIME_POLICY', useFactory: (): TaskTimePolicy => configuredTaskTimePolicy() },
    { provide: PostgresTasksStore, useFactory: (database: DatabasePoolProvider, timePolicy: TaskTimePolicy) => new PostgresTasksStore(database.pool, timePolicy, DEFAULT_TASK_EDIT_POLICY, new PostgresTaskReferencePolicy(database.pool)), inject: [DatabasePoolProvider, 'TASK_TIME_POLICY'] },
    { provide: TasksService, useFactory: (store: PostgresTasksStore, files: FilesService) => new TasksService(store, files), inject: [PostgresTasksStore, FilesService] },
    { provide: PostgresIdentityV2ReadStore, useFactory: (database: DatabasePoolProvider) => new PostgresIdentityV2ReadStore(database.pool), inject: [DatabasePoolProvider] },
    { provide: IdentityV2ReadService, useFactory: (store: PostgresIdentityV2ReadStore, config: RuntimeConfig) => new IdentityV2ReadService(store, config.v2CursorSecret), inject: [PostgresIdentityV2ReadStore, 'RUNTIME_CONFIG'] },
    { provide: IdentityV2ReadController, useFactory: (service: IdentityV2ReadService) => new IdentityV2ReadController(service), inject: [IdentityV2ReadService] },
    { provide: PostgresDeliveryReadStore, useFactory: (database: DatabasePoolProvider, files: FilesService) => new PostgresDeliveryReadStore(database.pool, files), inject: [DatabasePoolProvider, FilesService] },
    { provide: PostgresDeliveryCommandStore, useFactory: (database: DatabasePoolProvider, files: FilesService) => new PostgresDeliveryCommandStore(database.pool, files), inject: [DatabasePoolProvider, FilesService] },
    { provide: DeliveryPlanService, useFactory: (store: PostgresDeliveryCommandStore) => new DeliveryPlanService(store), inject: [PostgresDeliveryCommandStore] },
    { provide: DeliveryExceptionService, useFactory: (store: PostgresDeliveryCommandStore) => new DeliveryExceptionService(store), inject: [PostgresDeliveryCommandStore] },
    { provide: DeliveryProgressService, useFactory: (store: PostgresDeliveryCommandStore) => new DeliveryProgressService(store), inject: [PostgresDeliveryCommandStore] },
    { provide: PostgresDeliveryListStore, useFactory: (database: DatabasePoolProvider, files: FilesService) => new PostgresDeliveryListStore(database.pool, files), inject: [DatabasePoolProvider, FilesService] },
    { provide: DeliveryReadService, useFactory: (store: PostgresDeliveryListStore) => new DeliveryReadService(store), inject: [PostgresDeliveryListStore] },
    { provide: PostgresDocumentsReadStore, useFactory: (database: DatabasePoolProvider, config: RuntimeConfig) => new PostgresDocumentsReadStore(database.pool, config.sessionSecret), inject: [DatabasePoolProvider, 'RUNTIME_CONFIG'] },
    { provide: DocumentsReadService, useFactory: (store: PostgresDocumentsReadStore, config: RuntimeConfig) => new DocumentsReadService(store, config.sessionSecret), inject: [PostgresDocumentsReadStore, 'RUNTIME_CONFIG'] },
    { provide: PostgresWorkbenchStore, useFactory: (database: DatabasePoolProvider) => new PostgresWorkbenchStore(database.pool), inject: [DatabasePoolProvider] },
    { provide: WorkbenchQueryService, useFactory: (store: PostgresWorkbenchStore, timePolicy: TaskTimePolicy) => new WorkbenchQueryService(store, timePolicy), inject: [PostgresWorkbenchStore, 'TASK_TIME_POLICY'] },
  ],
  exports: [CsrfService, InMemoryIdempotencyStore, CommandStatusService, IDEMPOTENCY_REPOSITORY, FilesService, PostgresFilesStore, 'OBJECT_STORAGE_ADAPTER', CrmService, CatalogService, OrdersService, InventoryService, ReceivablesService, DatabasePoolProvider, 'DATABASE_POOL'],
})
export class AppModule {
  static register(config: RuntimeConfig, validator: ContractValidator, v2Validator?: V2RuntimeValidator, authenticationProvider?: AuthenticationProvider, localBusinessContract?: BusinessContractProfile): DynamicModule {
    return {
      module: AppModule,
      controllers: localBusinessContract === 'JOYHO40_LOCAL' ? [TasksV2Controller, LocalOrganizationUsersV2Controller, DeliveryV2Controller, DocumentsV2Controller, WorkbenchV2Controller] : [],
      providers: [
        { provide: 'RUNTIME_CONFIG', useValue: config },
        { provide: 'CONTRACT_VALIDATOR', useValue: validator },
        { provide: 'V2_CONTRACT_VALIDATOR', useValue: v2Validator },
        { provide: 'LOCAL_BUSINESS_CONTRACT', useValue: localBusinessContract ?? 'FORMAL_V2' },
        ...(authenticationProvider === undefined ? [] : [{ provide: 'AUTHENTICATION_PROVIDER', useValue: authenticationProvider }]),
      ],
      exports: ['RUNTIME_CONFIG', 'CONTRACT_VALIDATOR'],
    };
  }
}

function configuredTaskTimePolicy(): TaskTimePolicy {
  return {
    timeZoneForOrganization: async (organizationId: string): Promise<string> => {
      const raw = process.env.TASK_ORGANIZATION_TIMEZONES_JSON;
      if (raw === undefined || raw.trim().length === 0) throw new DomainProblemError('VALIDATION_FAILED', 400);
      let mapping: unknown;
      try {
        mapping = JSON.parse(raw);
      } catch {
        throw new DomainProblemError('VALIDATION_FAILED', 400);
      }
      if (mapping === null || typeof mapping !== 'object' || Array.isArray(mapping)) throw new DomainProblemError('VALIDATION_FAILED', 400);
      const timeZone = (mapping as Record<string, unknown>)[organizationId];
      if (typeof timeZone !== 'string' || timeZone.length === 0) throw new DomainProblemError('VALIDATION_FAILED', 400);
      return timeZone;
    },
    nowForOrganization: async () => {
      const fixedNow = process.env.TASK_FIXED_NOW;
      if (fixedNow !== undefined && fixedNow.length > 0) {
        if (Number.isNaN(Date.parse(fixedNow))) throw new DomainProblemError('VALIDATION_FAILED', 400);
        return fixedNow;
      }
      return new Date().toISOString();
    },
  };
}
