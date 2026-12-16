import type { RouterHistory } from 'vue-router';
import { createRouter, type RouteLocationRaw } from 'vue-router';
import type { SessionRuntime } from './core/session-runtime';

type RouteSessionRuntime = Pick<SessionRuntime, 'snapshot'> & Partial<Pick<SessionRuntime, 'subscribe'>>;

export function createAppRouter(history: RouterHistory, runtime?: RouteSessionRuntime) {
  const includeUiHarness = import.meta.env.DEV || import.meta.env.MODE === 'test';
  const configuredStage9Mode = import.meta.env.VITE_STAGE9_MODE;
  const stage9Mode = import.meta.env.DEV
    && (configuredStage9Mode === 'fixture' || configuredStage9Mode === 'api')
    ? configuredStage9Mode
    : undefined;
  const includeStage9TaskDetail = stage9Mode !== undefined;
  const includeStage9TaskCreate = stage9Mode === 'api';
  const includeStage9Documents = stage9Mode === 'api';

  const router = createRouter({
    history,
    routes: [
      { path: '/', redirect: '/workspace' },
      {
        path: '/workspace',
        name: 'workspace',
        component: () => import('./pages/WorkspacePage.vue'),
      },
      {
        path: '/customers',
        name: 'customers',
        meta: { requiredCapability: 'customer.read' },
        component: () => import('./pages/CustomersPage.vue'),
      },
      {
        path: '/customers/new',
        name: 'customer-create',
        meta: { requiredCapability: 'customer.create' },
        component: () => import('./pages/CustomerFormPage.vue'),
      },
      {
        path: '/customers/:id',
        name: 'customer-detail',
        meta: { requiredCapability: 'customer.read' },
        component: () => import('./pages/CustomerDetailPage.vue'),
      },
      {
        path: '/customers/:id/edit',
        name: 'customer-edit',
        meta: { requiredCapability: 'customer.update' },
        component: () => import('./pages/CustomerFormPage.vue'),
      },
      {
        path: '/catalog',
        name: 'catalog',
        meta: { requiredCapability: 'product.read' },
        component: () => import('./pages/CatalogPage.vue'),
      },
      {
        path: '/catalog/products/:id',
        name: 'product-detail',
        meta: { requiredCapability: 'product.read' },
        component: () => import('./pages/ProductDetailPage.vue'),
      },
      {
        path: '/catalog/products/new',
        name: 'product-create',
        meta: { requiredCapability: 'product.create' },
        component: () => import('./pages/CatalogFormPage.vue'),
      },
      {
        path: '/catalog/products/:id/edit',
        name: 'product-edit',
        meta: { requiredCapability: 'product.update' },
        component: () => import('./pages/CatalogFormPage.vue'),
      },
      {
        path: '/catalog/skus/:id',
        name: 'sku-detail',
        meta: { requiredCapability: 'sku.read' },
        component: () => import('./pages/SkuDetailPage.vue'),
      },
      {
        path: '/catalog/skus/new',
        name: 'sku-create',
        meta: { requiredCapability: 'sku.create' },
        component: () => import('./pages/CatalogFormPage.vue'),
      },
      {
        path: '/catalog/skus/:id/edit',
        name: 'sku-edit',
        meta: { requiredCapability: 'sku.update' },
        component: () => import('./pages/CatalogFormPage.vue'),
      },
      {
        path: '/orders',
        name: 'orders',
        meta: { requiredCapability: 'order.read' },
        component: () => import('./pages/OrdersPage.vue'),
      },
      {
        path: '/orders/new',
        name: 'order-create',
        meta: { requiredCapability: 'order.create' },
        component: () => import('./pages/OrderFormPage.vue'),
      },
      {
        path: '/orders/:id',
        name: 'order-detail',
        meta: { requiredCapability: 'order.read' },
        component: () => import('./pages/OrderDetailPage.vue'),
      },
      {
        path: '/orders/:id/edit',
        name: 'order-edit',
        meta: { requiredCapability: 'order.update' },
        component: () => import('./pages/OrderFormPage.vue'),
      },
      {
        path: '/inventory',
        name: 'inventory',
        meta: { requiredCapability: 'inventory.read' },
        component: () => import('./pages/InventoryPage.vue'),
      },
      {
        path: '/inventory/reservations/:reservationId',
        name: 'inventory-reservation-detail',
        meta: { requiredCapability: 'inventory.read' },
        component: () => import('./pages/InventoryReservationDetailPage.vue'),
      },
      {
        path: '/inventory/observations/new',
        name: 'inventory-observation-create',
        meta: { requiredCapability: 'inventory.adjust' },
        component: () => import('./pages/InventoryObservationFormPage.vue'),
      },
      {
        path: '/inventory/observations/:observationId',
        name: 'inventory-observation-detail',
        meta: { requiredCapability: 'inventory.read' },
        component: () => import('./pages/InventoryObservationDetailPage.vue'),
      },
      {
        path: '/inventory/operations/new/initial-receipt',
        name: 'inventory-operation-initial-receipt',
        meta: { requiredCapability: 'inventory.adjust' },
        component: () => import('./pages/InventoryOperationFormPage.vue'),
      },
      {
        path: '/inventory/operations/new/receipt',
        name: 'inventory-operation-receipt',
        meta: { requiredCapability: 'inventory.adjust' },
        component: () => import('./pages/InventoryOperationFormPage.vue'),
      },
      {
        path: '/inventory/operations/new/adjustment',
        name: 'inventory-operation-adjustment',
        meta: { requiredCapability: 'inventory.adjust' },
        component: () => import('./pages/InventoryOperationFormPage.vue'),
      },
      {
        path: '/inventory/operations/:operationId',
        name: 'inventory-operation-detail',
        meta: { requiredCapability: 'inventory.read' },
        component: () => import('./pages/InventoryOperationDetailPage.vue'),
      },
      {
        path: '/payments',
        name: 'payments',
        meta: { requiredCapability: 'payment.read' },
        component: () => import('./pages/PaymentsPage.vue'),
      },
      {
        path: '/payments/new',
        name: 'payment-create',
        meta: { requiredCapability: 'payment.create' },
        component: () => import('./pages/PaymentFormPage.vue'),
      },
      {
        path: '/payments/:paymentId',
        name: 'payment-detail',
        meta: { requiredCapability: 'payment.read' },
        component: () => import('./pages/PaymentDetailPage.vue'),
      },
      ...(includeStage9TaskDetail ? [{
        path: '/tasks',
        name: 'tasks',
        meta: { requiredCapability: 'task.read' },
        component: () => import('./pages/TasksListRoute.vue'),
      }, ...(includeStage9TaskCreate ? [{
        path: '/tasks/new',
        name: 'task-create',
        meta: { requiredCapability: 'task.create' },
        component: () => import('./pages/TaskCreateRoute.vue'),
      }] : []), {
        path: '/tasks/:taskId',
        name: 'task-detail',
        meta: { requiredCapability: 'task.read' },
        component: () => import('./pages/TaskDetailRoute.vue'),
      }, {
        path: '/orders/:orderId/delivery',
        name: 'order-delivery',
        meta: { requiredCapability: 'delivery.read' },
        component: () => import('./pages/DeliveryDetailRoute.vue'),
      }, {
        path: '/deliveries',
        name: 'deliveries',
        meta: { requiredCapability: 'delivery.read' },
        component: () => import('./pages/DeliveryListRoute.vue'),
      }, {
        path: '/deliveries/:deliveryId',
        name: 'delivery-detail',
        meta: { requiredCapability: 'delivery.read' },
        component: () => import('./pages/DeliveryDetailRoute.vue'),
      }, {
        path: '/admin/organization',
        name: 'organization-tree',
        meta: { requiredCapability: 'organization.tree.read' },
        component: () => import('./pages/OrganizationTreePage.vue'),
      }, {
        path: '/admin/users',
        name: 'admin-users',
        meta: { requiredCapability: 'user.list' },
        component: () => import('./pages/AdminUsersPage.vue'),
      }] : []),
      ...(includeStage9Documents ? [{
        path: '/documents',
        name: 'documents',
        meta: { requiredCapability: 'document.read' },
        component: () => import('./pages/DocumentsListRoute.vue'),
      }, {
        path: '/documents/:documentId',
        name: 'document-detail',
        meta: { requiredCapability: 'document.read' },
        component: () => import('./pages/DocumentDetailRoute.vue'),
      }] : []),
      {
        path: '/admin/audit',
        name: 'audit',
        meta: { requiredCapability: 'audit.read' },
        component: () => import('./pages/AuditEventsPage.vue'),
      },
      {
        path: '/loading',
        name: 'loading',
        component: () => import('./pages/LoadingPage.vue'),
      },
      {
        path: '/error',
        name: 'error',
        component: () => import('./pages/ErrorPage.vue'),
      },
      ...(includeUiHarness ? [{
        path: '/__ui-harness',
        name: 'ui-harness',
        component: () => import('./pages/UiHarnessPage.vue'),
      }] : []),
      {
        path: '/empty',
        name: 'empty',
        component: () => import('./pages/EmptyPage.vue'),
      },
      { path: '/:pathMatch(.*)*', redirect: '/workspace' },
    ],
  });
  router.beforeEach((to) => {
    return routeForSession(to, runtime?.snapshot);
  });
  if (runtime?.subscribe) {
    runtime.subscribe((snapshot) => {
      const current = router.currentRoute.value;
      if (current.name === undefined) return;
      const redirect = routeForSession(current, snapshot);
      if (redirect !== true && current.name !== redirectName(redirect)) {
        void router.replace(redirect).catch(() => undefined);
      }
    });
  }
  return router;
}

function routeForSession(to: { fullPath: string; meta: Record<string, unknown> }, snapshot: SessionRuntime['snapshot'] | undefined): true | RouteLocationRaw {
  const required = to.meta.requiredCapability;
  if (typeof required !== 'string' || snapshot === undefined) return true;
  if (snapshot.status === 'bootstrapping') {
    return { name: 'loading', query: { returnTo: to.fullPath } };
  }
  if (snapshot.status === 'error') {
    return { name: 'error', query: { returnTo: to.fullPath } };
  }
  if (snapshot.status !== 'authenticated' || !snapshot.identity?.capabilities.includes(required)) {
    return { name: 'workspace', query: { forbidden: '1' } };
  }
  return true;
}

function redirectName(location: RouteLocationRaw): string | undefined {
  if (typeof location === 'string') return undefined;
  if ('name' in location && typeof location.name === 'string') return location.name;
  return undefined;
}
