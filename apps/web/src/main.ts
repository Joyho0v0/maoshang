import { createApp } from 'vue';
import { createWebHistory } from 'vue-router';
import { VueQueryPlugin } from '@tanstack/vue-query';
import { createPinia } from 'pinia';

import App from './App.vue';
import { createProductionDomainApi, DOMAIN_API_KEY } from './core/domain-api';
import { bootstrapSessionWithLoading } from './core/app-startup';
import { AUDIT_API_KEY, createAuditApi } from './core/audit-api';
import { createLazyGeneratedContractAdapter } from './core/lazy-adapter';
import { SessionRuntime } from './core/session-runtime';
import { useSessionStore } from './core/session-store';
import { createAppRouter } from './router';
import type { FixtureScenario } from './core/domain-fixtures';
import './styles.css';

const app = createApp(App);
const sessionRuntime = new SessionRuntime(createLazyGeneratedContractAdapter());
const pinia = createPinia();
const sessionStore = useSessionStore(pinia);
app.config.errorHandler = () => {
  // GlobalErrorBoundary owns user-facing recovery. Do not send raw errors to logs.
};
app.provide('session-runtime', sessionRuntime);
app.provide(AUDIT_API_KEY, createAuditApi(sessionRuntime));
app.use(pinia);
app.use(VueQueryPlugin, { queryClient: sessionRuntime.queryClient });
sessionRuntime.subscribe((snapshot) => sessionStore.setSnapshot(snapshot));

async function start(): Promise<void> {
  const configuredStage9Mode = import.meta.env.VITE_STAGE9_MODE;
  const stage9Mode = import.meta.env.DEV
    && (configuredStage9Mode === 'fixture' || configuredStage9Mode === 'api')
    ? configuredStage9Mode
    : undefined;
  if (stage9Mode !== undefined) {
    const [taskRead, workspace, deliveryRead, admin, documentRead] = await Promise.all([
      import('./core/task-read-api'),
      import('./core/workspace-api'),
      import('./core/delivery-read-api'),
      import('./core/admin-api'),
      import('./core/document-read-api'),
    ]);
    app.provide(taskRead.TASK_READ_API_KEY, taskRead.createTaskReadApi(sessionRuntime));
    app.provide(workspace.WORKSPACE_API_KEY, workspace.createWorkspaceApi(sessionRuntime));
    app.provide(deliveryRead.DELIVERY_READ_API_KEY, deliveryRead.createDeliveryReadApi(sessionRuntime));
    app.provide(admin.ADMIN_API_KEY, admin.createAdminApi(sessionRuntime));
    app.provide(documentRead.DOCUMENT_READ_API_KEY, documentRead.createDocumentReadApi(sessionRuntime));
  }
  if (stage9Mode === 'api') {
    const [taskCreate, taskStart, taskComplete, taskCancel, taskReopen, taskReassign, taskUpdate, taskDependency, taskComment, deliveryPlan] = await Promise.all([
      import('./core/task-create-api'),
      import('./core/task-start-api'),
      import('./core/task-complete-api'),
      import('./core/task-cancel-api'),
      import('./core/task-reopen-api'),
      import('./core/task-reassign-api'),
      import('./core/task-update-api'),
      import('./core/task-dependency-api'),
      import('./core/task-comment-api'),
      import('./core/delivery-plan-api'),
    ]);
    app.provide(taskCreate.TASK_CREATE_API_KEY, taskCreate.createTaskCreateApi(sessionRuntime));
    app.provide(taskStart.TASK_START_API_KEY, taskStart.createTaskStartApi(sessionRuntime));
    app.provide(taskComplete.TASK_COMPLETE_API_KEY, taskComplete.createTaskCompleteApi(sessionRuntime));
    app.provide(taskCancel.TASK_CANCEL_API_KEY, taskCancel.createTaskCancelApi(sessionRuntime));
    app.provide(taskReopen.TASK_REOPEN_API_KEY, taskReopen.createTaskReopenApi(sessionRuntime));
    app.provide(taskReassign.TASK_REASSIGN_API_KEY, taskReassign.createTaskReassignApi(sessionRuntime));
    app.provide(taskUpdate.TASK_UPDATE_API_KEY, taskUpdate.createTaskUpdateApi(sessionRuntime));
    app.provide(taskDependency.TASK_DEPENDENCY_API_KEY, taskDependency.createTaskDependencyApi(sessionRuntime));
    app.provide(taskComment.TASK_COMMENT_API_KEY, taskComment.createTaskCommentApi(sessionRuntime));
    app.provide(deliveryPlan.DELIVERY_PLAN_API_KEY, deliveryPlan.createDeliveryPlanApi(sessionRuntime));
  }
  if (stage9Mode === 'fixture') {
    const [fixtureAdapter, taskFixtures, workspaceFixtures, deliveryFixtures, adminFixtures] = await Promise.all([
      import('./core/stage9-fixtures'),
      import('./core/task-read-fixtures'),
      import('./core/workspace-fixtures'),
      import('./core/delivery-read-fixtures'),
      import('./core/admin-read-fixtures'),
    ]);
    fixtureAdapter.configureStage9FixtureResponses({
      ...taskFixtures.TASK_READ_FIXTURE_RESPONSES,
      ...workspaceFixtures.WORKBENCH_FIXTURE_RESPONSES,
      ...deliveryFixtures.DELIVERY_READ_FIXTURE_RESPONSES,
      ...adminFixtures.ADMIN_READ_FIXTURE_RESPONSES,
    });
  }
  const domainApi = import.meta.env.MODE === 'production'
    ? createProductionDomainApi(sessionRuntime)
    : (await import('./core/domain-fixtures')).createFixtureDomainApi({ scenario: fixtureScenario() });
  app.provide(DOMAIN_API_KEY, domainApi);
  const initialLocation = `${globalThis.location.pathname}${globalThis.location.search}${globalThis.location.hash}`;
  let router: ReturnType<typeof createAppRouter> | undefined;
  await bootstrapSessionWithLoading(sessionRuntime, {
    installRouter: async () => {
      sessionStore.setSnapshot(sessionRuntime.snapshot);
      router = createAppRouter(createWebHistory(), sessionRuntime);
      app.use(router);
      await router.isReady();
    },
    mount: () => app.mount('#app'),
    afterBootstrap: async () => {
      if (router?.currentRoute.value.name === 'loading') await router.replace(initialLocation);
    },
  });
}

function fixtureScenario(): FixtureScenario {
  const value = new URLSearchParams(globalThis.location.search).get('fixture');
  return ['ready', 'reference-pages', 'empty', 'empty-group', 'forbidden', 'offline', 'error', 'conflict', 'precondition'].includes(value ?? '')
    ? value as FixtureScenario
    : 'ready';
}

void start();
