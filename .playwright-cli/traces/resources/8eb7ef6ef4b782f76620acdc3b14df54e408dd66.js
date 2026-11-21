import.meta.env = {"BASE_URL": "/", "DEV": true, "MODE": "development", "PROD": false, "SSR": false};import { createRouter } from "/node_modules/.vite/deps/vue-router.js?v=4e42ef50";
export function createAppRouter(history, runtime) {
  const includeUiHarness = import.meta.env.DEV || import.meta.env.MODE === "test";
  const router = createRouter({
    history,
    routes: [
      { path: "/", redirect: "/workspace" },
      {
        path: "/workspace",
        name: "workspace",
        component: () => import("/src/pages/WorkspacePage.vue")
      },
      {
        path: "/customers",
        name: "customers",
        meta: { requiredCapability: "customer.read" },
        component: () => import("/src/pages/CustomersPage.vue")
      },
      {
        path: "/customers/new",
        name: "customer-create",
        meta: { requiredCapability: "customer.create" },
        component: () => import("/src/pages/CustomerFormPage.vue")
      },
      {
        path: "/customers/:id",
        name: "customer-detail",
        meta: { requiredCapability: "customer.read" },
        component: () => import("/src/pages/CustomerDetailPage.vue")
      },
      {
        path: "/customers/:id/edit",
        name: "customer-edit",
        meta: { requiredCapability: "customer.update" },
        component: () => import("/src/pages/CustomerFormPage.vue")
      },
      {
        path: "/catalog",
        name: "catalog",
        meta: { requiredCapability: "product.read" },
        component: () => import("/src/pages/CatalogPage.vue")
      },
      {
        path: "/catalog/products/:id",
        name: "product-detail",
        meta: { requiredCapability: "product.read" },
        component: () => import("/src/pages/ProductDetailPage.vue")
      },
      {
        path: "/catalog/products/new",
        name: "product-create",
        meta: { requiredCapability: "product.create" },
        component: () => import("/src/pages/CatalogFormPage.vue")
      },
      {
        path: "/catalog/products/:id/edit",
        name: "product-edit",
        meta: { requiredCapability: "product.update" },
        component: () => import("/src/pages/CatalogFormPage.vue")
      },
      {
        path: "/catalog/skus/:id",
        name: "sku-detail",
        meta: { requiredCapability: "sku.read" },
        component: () => import("/src/pages/SkuDetailPage.vue")
      },
      {
        path: "/catalog/skus/new",
        name: "sku-create",
        meta: { requiredCapability: "sku.create" },
        component: () => import("/src/pages/CatalogFormPage.vue")
      },
      {
        path: "/catalog/skus/:id/edit",
        name: "sku-edit",
        meta: { requiredCapability: "sku.update" },
        component: () => import("/src/pages/CatalogFormPage.vue")
      },
      {
        path: "/orders",
        name: "orders",
        meta: { requiredCapability: "order.read" },
        component: () => import("/src/pages/OrdersPage.vue")
      },
      {
        path: "/orders/new",
        name: "order-create",
        meta: { requiredCapability: "order.create" },
        component: () => import("/src/pages/OrderFormPage.vue")
      },
      {
        path: "/orders/:id",
        name: "order-detail",
        meta: { requiredCapability: "order.read" },
        component: () => import("/src/pages/OrderDetailPage.vue")
      },
      {
        path: "/orders/:id/edit",
        name: "order-edit",
        meta: { requiredCapability: "order.update" },
        component: () => import("/src/pages/OrderFormPage.vue")
      },
      {
        path: "/inventory",
        name: "inventory",
        meta: { requiredCapability: "inventory.read" },
        component: () => import("/src/pages/InventoryPage.vue")
      },
      {
        path: "/inventory/reservations/:reservationId",
        name: "inventory-reservation-detail",
        meta: { requiredCapability: "inventory.read" },
        component: () => import("/src/pages/InventoryReservationDetailPage.vue")
      },
      {
        path: "/inventory/observations/new",
        name: "inventory-observation-create",
        meta: { requiredCapability: "inventory.adjust" },
        component: () => import("/src/pages/InventoryObservationFormPage.vue")
      },
      {
        path: "/inventory/observations/:observationId",
        name: "inventory-observation-detail",
        meta: { requiredCapability: "inventory.read" },
        component: () => import("/src/pages/InventoryObservationDetailPage.vue")
      },
      {
        path: "/inventory/operations/new/initial-receipt",
        name: "inventory-operation-initial-receipt",
        meta: { requiredCapability: "inventory.adjust" },
        component: () => import("/src/pages/InventoryOperationFormPage.vue")
      },
      {
        path: "/inventory/operations/new/receipt",
        name: "inventory-operation-receipt",
        meta: { requiredCapability: "inventory.adjust" },
        component: () => import("/src/pages/InventoryOperationFormPage.vue")
      },
      {
        path: "/inventory/operations/new/adjustment",
        name: "inventory-operation-adjustment",
        meta: { requiredCapability: "inventory.adjust" },
        component: () => import("/src/pages/InventoryOperationFormPage.vue")
      },
      {
        path: "/inventory/operations/:operationId",
        name: "inventory-operation-detail",
        meta: { requiredCapability: "inventory.read" },
        component: () => import("/src/pages/InventoryOperationDetailPage.vue")
      },
      {
        path: "/payments",
        name: "payments",
        meta: { requiredCapability: "payment.read" },
        component: () => import("/src/pages/PaymentsPage.vue")
      },
      {
        path: "/payments/new",
        name: "payment-create",
        meta: { requiredCapability: "payment.create" },
        component: () => import("/src/pages/PaymentFormPage.vue")
      },
      {
        path: "/payments/:paymentId",
        name: "payment-detail",
        meta: { requiredCapability: "payment.read" },
        component: () => import("/src/pages/PaymentDetailPage.vue")
      },
      {
        path: "/loading",
        name: "loading",
        component: () => import("/src/pages/LoadingPage.vue")
      },
      {
        path: "/error",
        name: "error",
        component: () => import("/src/pages/ErrorPage.vue")
      },
      ...includeUiHarness ? [{
        path: "/__ui-harness",
        name: "ui-harness",
        component: () => import("/src/pages/UiHarnessPage.vue")
      }] : [],
      {
        path: "/empty",
        name: "empty",
        component: () => import("/src/pages/EmptyPage.vue")
      },
      { path: "/:pathMatch(.*)*", redirect: "/workspace" }
    ]
  });
  router.beforeEach((to) => {
    const required = to.meta.requiredCapability;
    const snapshot = runtime?.snapshot;
    if (typeof required === "string" && snapshot?.status === "authenticated" && !snapshot.identity?.capabilities.includes(required)) {
      return { name: "workspace", query: { forbidden: "1" } };
    }
    return true;
  });
  return router;
}

//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJzb3VyY2VzIjpbInJvdXRlci50cyJdLCJzb3VyY2VzQ29udGVudCI6WyJpbXBvcnQgdHlwZSB7IFJvdXRlckhpc3RvcnkgfSBmcm9tICd2dWUtcm91dGVyJztcbmltcG9ydCB7IGNyZWF0ZVJvdXRlciB9IGZyb20gJ3Z1ZS1yb3V0ZXInO1xuaW1wb3J0IHR5cGUgeyBTZXNzaW9uUnVudGltZSB9IGZyb20gJy4vY29yZS9zZXNzaW9uLXJ1bnRpbWUnO1xuXG5leHBvcnQgZnVuY3Rpb24gY3JlYXRlQXBwUm91dGVyKGhpc3Rvcnk6IFJvdXRlckhpc3RvcnksIHJ1bnRpbWU/OiBQaWNrPFNlc3Npb25SdW50aW1lLCAnc25hcHNob3QnPikge1xuICBjb25zdCBpbmNsdWRlVWlIYXJuZXNzID0gaW1wb3J0Lm1ldGEuZW52LkRFViB8fCBpbXBvcnQubWV0YS5lbnYuTU9ERSA9PT0gJ3Rlc3QnO1xuXG4gIGNvbnN0IHJvdXRlciA9IGNyZWF0ZVJvdXRlcih7XG4gICAgaGlzdG9yeSxcbiAgICByb3V0ZXM6IFtcbiAgICAgIHsgcGF0aDogJy8nLCByZWRpcmVjdDogJy93b3Jrc3BhY2UnIH0sXG4gICAgICB7XG4gICAgICAgIHBhdGg6ICcvd29ya3NwYWNlJyxcbiAgICAgICAgbmFtZTogJ3dvcmtzcGFjZScsXG4gICAgICAgIGNvbXBvbmVudDogKCkgPT4gaW1wb3J0KCcuL3BhZ2VzL1dvcmtzcGFjZVBhZ2UudnVlJyksXG4gICAgICB9LFxuICAgICAge1xuICAgICAgICBwYXRoOiAnL2N1c3RvbWVycycsXG4gICAgICAgIG5hbWU6ICdjdXN0b21lcnMnLFxuICAgICAgICBtZXRhOiB7IHJlcXVpcmVkQ2FwYWJpbGl0eTogJ2N1c3RvbWVyLnJlYWQnIH0sXG4gICAgICAgIGNvbXBvbmVudDogKCkgPT4gaW1wb3J0KCcuL3BhZ2VzL0N1c3RvbWVyc1BhZ2UudnVlJyksXG4gICAgICB9LFxuICAgICAge1xuICAgICAgICBwYXRoOiAnL2N1c3RvbWVycy9uZXcnLFxuICAgICAgICBuYW1lOiAnY3VzdG9tZXItY3JlYXRlJyxcbiAgICAgICAgbWV0YTogeyByZXF1aXJlZENhcGFiaWxpdHk6ICdjdXN0b21lci5jcmVhdGUnIH0sXG4gICAgICAgIGNvbXBvbmVudDogKCkgPT4gaW1wb3J0KCcuL3BhZ2VzL0N1c3RvbWVyRm9ybVBhZ2UudnVlJyksXG4gICAgICB9LFxuICAgICAge1xuICAgICAgICBwYXRoOiAnL2N1c3RvbWVycy86aWQnLFxuICAgICAgICBuYW1lOiAnY3VzdG9tZXItZGV0YWlsJyxcbiAgICAgICAgbWV0YTogeyByZXF1aXJlZENhcGFiaWxpdHk6ICdjdXN0b21lci5yZWFkJyB9LFxuICAgICAgICBjb21wb25lbnQ6ICgpID0+IGltcG9ydCgnLi9wYWdlcy9DdXN0b21lckRldGFpbFBhZ2UudnVlJyksXG4gICAgICB9LFxuICAgICAge1xuICAgICAgICBwYXRoOiAnL2N1c3RvbWVycy86aWQvZWRpdCcsXG4gICAgICAgIG5hbWU6ICdjdXN0b21lci1lZGl0JyxcbiAgICAgICAgbWV0YTogeyByZXF1aXJlZENhcGFiaWxpdHk6ICdjdXN0b21lci51cGRhdGUnIH0sXG4gICAgICAgIGNvbXBvbmVudDogKCkgPT4gaW1wb3J0KCcuL3BhZ2VzL0N1c3RvbWVyRm9ybVBhZ2UudnVlJyksXG4gICAgICB9LFxuICAgICAge1xuICAgICAgICBwYXRoOiAnL2NhdGFsb2cnLFxuICAgICAgICBuYW1lOiAnY2F0YWxvZycsXG4gICAgICAgIG1ldGE6IHsgcmVxdWlyZWRDYXBhYmlsaXR5OiAncHJvZHVjdC5yZWFkJyB9LFxuICAgICAgICBjb21wb25lbnQ6ICgpID0+IGltcG9ydCgnLi9wYWdlcy9DYXRhbG9nUGFnZS52dWUnKSxcbiAgICAgIH0sXG4gICAgICB7XG4gICAgICAgIHBhdGg6ICcvY2F0YWxvZy9wcm9kdWN0cy86aWQnLFxuICAgICAgICBuYW1lOiAncHJvZHVjdC1kZXRhaWwnLFxuICAgICAgICBtZXRhOiB7IHJlcXVpcmVkQ2FwYWJpbGl0eTogJ3Byb2R1Y3QucmVhZCcgfSxcbiAgICAgICAgY29tcG9uZW50OiAoKSA9PiBpbXBvcnQoJy4vcGFnZXMvUHJvZHVjdERldGFpbFBhZ2UudnVlJyksXG4gICAgICB9LFxuICAgICAge1xuICAgICAgICBwYXRoOiAnL2NhdGFsb2cvcHJvZHVjdHMvbmV3JyxcbiAgICAgICAgbmFtZTogJ3Byb2R1Y3QtY3JlYXRlJyxcbiAgICAgICAgbWV0YTogeyByZXF1aXJlZENhcGFiaWxpdHk6ICdwcm9kdWN0LmNyZWF0ZScgfSxcbiAgICAgICAgY29tcG9uZW50OiAoKSA9PiBpbXBvcnQoJy4vcGFnZXMvQ2F0YWxvZ0Zvcm1QYWdlLnZ1ZScpLFxuICAgICAgfSxcbiAgICAgIHtcbiAgICAgICAgcGF0aDogJy9jYXRhbG9nL3Byb2R1Y3RzLzppZC9lZGl0JyxcbiAgICAgICAgbmFtZTogJ3Byb2R1Y3QtZWRpdCcsXG4gICAgICAgIG1ldGE6IHsgcmVxdWlyZWRDYXBhYmlsaXR5OiAncHJvZHVjdC51cGRhdGUnIH0sXG4gICAgICAgIGNvbXBvbmVudDogKCkgPT4gaW1wb3J0KCcuL3BhZ2VzL0NhdGFsb2dGb3JtUGFnZS52dWUnKSxcbiAgICAgIH0sXG4gICAgICB7XG4gICAgICAgIHBhdGg6ICcvY2F0YWxvZy9za3VzLzppZCcsXG4gICAgICAgIG5hbWU6ICdza3UtZGV0YWlsJyxcbiAgICAgICAgbWV0YTogeyByZXF1aXJlZENhcGFiaWxpdHk6ICdza3UucmVhZCcgfSxcbiAgICAgICAgY29tcG9uZW50OiAoKSA9PiBpbXBvcnQoJy4vcGFnZXMvU2t1RGV0YWlsUGFnZS52dWUnKSxcbiAgICAgIH0sXG4gICAgICB7XG4gICAgICAgIHBhdGg6ICcvY2F0YWxvZy9za3VzL25ldycsXG4gICAgICAgIG5hbWU6ICdza3UtY3JlYXRlJyxcbiAgICAgICAgbWV0YTogeyByZXF1aXJlZENhcGFiaWxpdHk6ICdza3UuY3JlYXRlJyB9LFxuICAgICAgICBjb21wb25lbnQ6ICgpID0+IGltcG9ydCgnLi9wYWdlcy9DYXRhbG9nRm9ybVBhZ2UudnVlJyksXG4gICAgICB9LFxuICAgICAge1xuICAgICAgICBwYXRoOiAnL2NhdGFsb2cvc2t1cy86aWQvZWRpdCcsXG4gICAgICAgIG5hbWU6ICdza3UtZWRpdCcsXG4gICAgICAgIG1ldGE6IHsgcmVxdWlyZWRDYXBhYmlsaXR5OiAnc2t1LnVwZGF0ZScgfSxcbiAgICAgICAgY29tcG9uZW50OiAoKSA9PiBpbXBvcnQoJy4vcGFnZXMvQ2F0YWxvZ0Zvcm1QYWdlLnZ1ZScpLFxuICAgICAgfSxcbiAgICAgIHtcbiAgICAgICAgcGF0aDogJy9vcmRlcnMnLFxuICAgICAgICBuYW1lOiAnb3JkZXJzJyxcbiAgICAgICAgbWV0YTogeyByZXF1aXJlZENhcGFiaWxpdHk6ICdvcmRlci5yZWFkJyB9LFxuICAgICAgICBjb21wb25lbnQ6ICgpID0+IGltcG9ydCgnLi9wYWdlcy9PcmRlcnNQYWdlLnZ1ZScpLFxuICAgICAgfSxcbiAgICAgIHtcbiAgICAgICAgcGF0aDogJy9vcmRlcnMvbmV3JyxcbiAgICAgICAgbmFtZTogJ29yZGVyLWNyZWF0ZScsXG4gICAgICAgIG1ldGE6IHsgcmVxdWlyZWRDYXBhYmlsaXR5OiAnb3JkZXIuY3JlYXRlJyB9LFxuICAgICAgICBjb21wb25lbnQ6ICgpID0+IGltcG9ydCgnLi9wYWdlcy9PcmRlckZvcm1QYWdlLnZ1ZScpLFxuICAgICAgfSxcbiAgICAgIHtcbiAgICAgICAgcGF0aDogJy9vcmRlcnMvOmlkJyxcbiAgICAgICAgbmFtZTogJ29yZGVyLWRldGFpbCcsXG4gICAgICAgIG1ldGE6IHsgcmVxdWlyZWRDYXBhYmlsaXR5OiAnb3JkZXIucmVhZCcgfSxcbiAgICAgICAgY29tcG9uZW50OiAoKSA9PiBpbXBvcnQoJy4vcGFnZXMvT3JkZXJEZXRhaWxQYWdlLnZ1ZScpLFxuICAgICAgfSxcbiAgICAgIHtcbiAgICAgICAgcGF0aDogJy9vcmRlcnMvOmlkL2VkaXQnLFxuICAgICAgICBuYW1lOiAnb3JkZXItZWRpdCcsXG4gICAgICAgIG1ldGE6IHsgcmVxdWlyZWRDYXBhYmlsaXR5OiAnb3JkZXIudXBkYXRlJyB9LFxuICAgICAgICBjb21wb25lbnQ6ICgpID0+IGltcG9ydCgnLi9wYWdlcy9PcmRlckZvcm1QYWdlLnZ1ZScpLFxuICAgICAgfSxcbiAgICAgIHtcbiAgICAgICAgcGF0aDogJy9pbnZlbnRvcnknLFxuICAgICAgICBuYW1lOiAnaW52ZW50b3J5JyxcbiAgICAgICAgbWV0YTogeyByZXF1aXJlZENhcGFiaWxpdHk6ICdpbnZlbnRvcnkucmVhZCcgfSxcbiAgICAgICAgY29tcG9uZW50OiAoKSA9PiBpbXBvcnQoJy4vcGFnZXMvSW52ZW50b3J5UGFnZS52dWUnKSxcbiAgICAgIH0sXG4gICAgICB7XG4gICAgICAgIHBhdGg6ICcvaW52ZW50b3J5L3Jlc2VydmF0aW9ucy86cmVzZXJ2YXRpb25JZCcsXG4gICAgICAgIG5hbWU6ICdpbnZlbnRvcnktcmVzZXJ2YXRpb24tZGV0YWlsJyxcbiAgICAgICAgbWV0YTogeyByZXF1aXJlZENhcGFiaWxpdHk6ICdpbnZlbnRvcnkucmVhZCcgfSxcbiAgICAgICAgY29tcG9uZW50OiAoKSA9PiBpbXBvcnQoJy4vcGFnZXMvSW52ZW50b3J5UmVzZXJ2YXRpb25EZXRhaWxQYWdlLnZ1ZScpLFxuICAgICAgfSxcbiAgICAgIHtcbiAgICAgICAgcGF0aDogJy9pbnZlbnRvcnkvb2JzZXJ2YXRpb25zL25ldycsXG4gICAgICAgIG5hbWU6ICdpbnZlbnRvcnktb2JzZXJ2YXRpb24tY3JlYXRlJyxcbiAgICAgICAgbWV0YTogeyByZXF1aXJlZENhcGFiaWxpdHk6ICdpbnZlbnRvcnkuYWRqdXN0JyB9LFxuICAgICAgICBjb21wb25lbnQ6ICgpID0+IGltcG9ydCgnLi9wYWdlcy9JbnZlbnRvcnlPYnNlcnZhdGlvbkZvcm1QYWdlLnZ1ZScpLFxuICAgICAgfSxcbiAgICAgIHtcbiAgICAgICAgcGF0aDogJy9pbnZlbnRvcnkvb2JzZXJ2YXRpb25zLzpvYnNlcnZhdGlvbklkJyxcbiAgICAgICAgbmFtZTogJ2ludmVudG9yeS1vYnNlcnZhdGlvbi1kZXRhaWwnLFxuICAgICAgICBtZXRhOiB7IHJlcXVpcmVkQ2FwYWJpbGl0eTogJ2ludmVudG9yeS5yZWFkJyB9LFxuICAgICAgICBjb21wb25lbnQ6ICgpID0+IGltcG9ydCgnLi9wYWdlcy9JbnZlbnRvcnlPYnNlcnZhdGlvbkRldGFpbFBhZ2UudnVlJyksXG4gICAgICB9LFxuICAgICAge1xuICAgICAgICBwYXRoOiAnL2ludmVudG9yeS9vcGVyYXRpb25zL25ldy9pbml0aWFsLXJlY2VpcHQnLFxuICAgICAgICBuYW1lOiAnaW52ZW50b3J5LW9wZXJhdGlvbi1pbml0aWFsLXJlY2VpcHQnLFxuICAgICAgICBtZXRhOiB7IHJlcXVpcmVkQ2FwYWJpbGl0eTogJ2ludmVudG9yeS5hZGp1c3QnIH0sXG4gICAgICAgIGNvbXBvbmVudDogKCkgPT4gaW1wb3J0KCcuL3BhZ2VzL0ludmVudG9yeU9wZXJhdGlvbkZvcm1QYWdlLnZ1ZScpLFxuICAgICAgfSxcbiAgICAgIHtcbiAgICAgICAgcGF0aDogJy9pbnZlbnRvcnkvb3BlcmF0aW9ucy9uZXcvcmVjZWlwdCcsXG4gICAgICAgIG5hbWU6ICdpbnZlbnRvcnktb3BlcmF0aW9uLXJlY2VpcHQnLFxuICAgICAgICBtZXRhOiB7IHJlcXVpcmVkQ2FwYWJpbGl0eTogJ2ludmVudG9yeS5hZGp1c3QnIH0sXG4gICAgICAgIGNvbXBvbmVudDogKCkgPT4gaW1wb3J0KCcuL3BhZ2VzL0ludmVudG9yeU9wZXJhdGlvbkZvcm1QYWdlLnZ1ZScpLFxuICAgICAgfSxcbiAgICAgIHtcbiAgICAgICAgcGF0aDogJy9pbnZlbnRvcnkvb3BlcmF0aW9ucy9uZXcvYWRqdXN0bWVudCcsXG4gICAgICAgIG5hbWU6ICdpbnZlbnRvcnktb3BlcmF0aW9uLWFkanVzdG1lbnQnLFxuICAgICAgICBtZXRhOiB7IHJlcXVpcmVkQ2FwYWJpbGl0eTogJ2ludmVudG9yeS5hZGp1c3QnIH0sXG4gICAgICAgIGNvbXBvbmVudDogKCkgPT4gaW1wb3J0KCcuL3BhZ2VzL0ludmVudG9yeU9wZXJhdGlvbkZvcm1QYWdlLnZ1ZScpLFxuICAgICAgfSxcbiAgICAgIHtcbiAgICAgICAgcGF0aDogJy9pbnZlbnRvcnkvb3BlcmF0aW9ucy86b3BlcmF0aW9uSWQnLFxuICAgICAgICBuYW1lOiAnaW52ZW50b3J5LW9wZXJhdGlvbi1kZXRhaWwnLFxuICAgICAgICBtZXRhOiB7IHJlcXVpcmVkQ2FwYWJpbGl0eTogJ2ludmVudG9yeS5yZWFkJyB9LFxuICAgICAgICBjb21wb25lbnQ6ICgpID0+IGltcG9ydCgnLi9wYWdlcy9JbnZlbnRvcnlPcGVyYXRpb25EZXRhaWxQYWdlLnZ1ZScpLFxuICAgICAgfSxcbiAgICAgIHtcbiAgICAgICAgcGF0aDogJy9wYXltZW50cycsXG4gICAgICAgIG5hbWU6ICdwYXltZW50cycsXG4gICAgICAgIG1ldGE6IHsgcmVxdWlyZWRDYXBhYmlsaXR5OiAncGF5bWVudC5yZWFkJyB9LFxuICAgICAgICBjb21wb25lbnQ6ICgpID0+IGltcG9ydCgnLi9wYWdlcy9QYXltZW50c1BhZ2UudnVlJyksXG4gICAgICB9LFxuICAgICAge1xuICAgICAgICBwYXRoOiAnL3BheW1lbnRzL25ldycsXG4gICAgICAgIG5hbWU6ICdwYXltZW50LWNyZWF0ZScsXG4gICAgICAgIG1ldGE6IHsgcmVxdWlyZWRDYXBhYmlsaXR5OiAncGF5bWVudC5jcmVhdGUnIH0sXG4gICAgICAgIGNvbXBvbmVudDogKCkgPT4gaW1wb3J0KCcuL3BhZ2VzL1BheW1lbnRGb3JtUGFnZS52dWUnKSxcbiAgICAgIH0sXG4gICAgICB7XG4gICAgICAgIHBhdGg6ICcvcGF5bWVudHMvOnBheW1lbnRJZCcsXG4gICAgICAgIG5hbWU6ICdwYXltZW50LWRldGFpbCcsXG4gICAgICAgIG1ldGE6IHsgcmVxdWlyZWRDYXBhYmlsaXR5OiAncGF5bWVudC5yZWFkJyB9LFxuICAgICAgICBjb21wb25lbnQ6ICgpID0+IGltcG9ydCgnLi9wYWdlcy9QYXltZW50RGV0YWlsUGFnZS52dWUnKSxcbiAgICAgIH0sXG4gICAgICB7XG4gICAgICAgIHBhdGg6ICcvbG9hZGluZycsXG4gICAgICAgIG5hbWU6ICdsb2FkaW5nJyxcbiAgICAgICAgY29tcG9uZW50OiAoKSA9PiBpbXBvcnQoJy4vcGFnZXMvTG9hZGluZ1BhZ2UudnVlJyksXG4gICAgICB9LFxuICAgICAge1xuICAgICAgICBwYXRoOiAnL2Vycm9yJyxcbiAgICAgICAgbmFtZTogJ2Vycm9yJyxcbiAgICAgICAgY29tcG9uZW50OiAoKSA9PiBpbXBvcnQoJy4vcGFnZXMvRXJyb3JQYWdlLnZ1ZScpLFxuICAgICAgfSxcbiAgICAgIC4uLihpbmNsdWRlVWlIYXJuZXNzID8gW3tcbiAgICAgICAgcGF0aDogJy9fX3VpLWhhcm5lc3MnLFxuICAgICAgICBuYW1lOiAndWktaGFybmVzcycsXG4gICAgICAgIGNvbXBvbmVudDogKCkgPT4gaW1wb3J0KCcuL3BhZ2VzL1VpSGFybmVzc1BhZ2UudnVlJyksXG4gICAgICB9XSA6IFtdKSxcbiAgICAgIHtcbiAgICAgICAgcGF0aDogJy9lbXB0eScsXG4gICAgICAgIG5hbWU6ICdlbXB0eScsXG4gICAgICAgIGNvbXBvbmVudDogKCkgPT4gaW1wb3J0KCcuL3BhZ2VzL0VtcHR5UGFnZS52dWUnKSxcbiAgICAgIH0sXG4gICAgICB7IHBhdGg6ICcvOnBhdGhNYXRjaCguKikqJywgcmVkaXJlY3Q6ICcvd29ya3NwYWNlJyB9LFxuICAgIF0sXG4gIH0pO1xuICByb3V0ZXIuYmVmb3JlRWFjaCgodG8pID0+IHtcbiAgICBjb25zdCByZXF1aXJlZCA9IHRvLm1ldGEucmVxdWlyZWRDYXBhYmlsaXR5O1xuICAgIGNvbnN0IHNuYXBzaG90ID0gcnVudGltZT8uc25hcHNob3Q7XG4gICAgaWYgKHR5cGVvZiByZXF1aXJlZCA9PT0gJ3N0cmluZycgJiYgc25hcHNob3Q/LnN0YXR1cyA9PT0gJ2F1dGhlbnRpY2F0ZWQnICYmICFzbmFwc2hvdC5pZGVudGl0eT8uY2FwYWJpbGl0aWVzLmluY2x1ZGVzKHJlcXVpcmVkKSkge1xuICAgICAgcmV0dXJuIHsgbmFtZTogJ3dvcmtzcGFjZScsIHF1ZXJ5OiB7IGZvcmJpZGRlbjogJzEnIH0gfTtcbiAgICB9XG4gICAgcmV0dXJuIHRydWU7XG4gIH0pO1xuICByZXR1cm4gcm91dGVyO1xufVxuIl0sIm1hcHBpbmdzIjoiQUFDQSxTQUFTLG9CQUFvQjtBQUd0QixnQkFBUyxnQkFBZ0IsU0FBd0IsU0FBNEM7QUFDbEcsUUFBTSxtQkFBbUIsWUFBWSxJQUFJLE9BQU8sWUFBWSxJQUFJLFNBQVM7QUFFekUsUUFBTSxTQUFTLGFBQWE7QUFBQSxJQUMxQjtBQUFBLElBQ0EsUUFBUTtBQUFBLE1BQ04sRUFBRSxNQUFNLEtBQUssVUFBVSxhQUFhO0FBQUEsTUFDcEM7QUFBQSxRQUNFLE1BQU07QUFBQSxRQUNOLE1BQU07QUFBQSxRQUNOLFdBQVcsTUFBTSxPQUFPLDJCQUEyQjtBQUFBLE1BQ3JEO0FBQUEsTUFDQTtBQUFBLFFBQ0UsTUFBTTtBQUFBLFFBQ04sTUFBTTtBQUFBLFFBQ04sTUFBTSxFQUFFLG9CQUFvQixnQkFBZ0I7QUFBQSxRQUM1QyxXQUFXLE1BQU0sT0FBTywyQkFBMkI7QUFBQSxNQUNyRDtBQUFBLE1BQ0E7QUFBQSxRQUNFLE1BQU07QUFBQSxRQUNOLE1BQU07QUFBQSxRQUNOLE1BQU0sRUFBRSxvQkFBb0Isa0JBQWtCO0FBQUEsUUFDOUMsV0FBVyxNQUFNLE9BQU8sOEJBQThCO0FBQUEsTUFDeEQ7QUFBQSxNQUNBO0FBQUEsUUFDRSxNQUFNO0FBQUEsUUFDTixNQUFNO0FBQUEsUUFDTixNQUFNLEVBQUUsb0JBQW9CLGdCQUFnQjtBQUFBLFFBQzVDLFdBQVcsTUFBTSxPQUFPLGdDQUFnQztBQUFBLE1BQzFEO0FBQUEsTUFDQTtBQUFBLFFBQ0UsTUFBTTtBQUFBLFFBQ04sTUFBTTtBQUFBLFFBQ04sTUFBTSxFQUFFLG9CQUFvQixrQkFBa0I7QUFBQSxRQUM5QyxXQUFXLE1BQU0sT0FBTyw4QkFBOEI7QUFBQSxNQUN4RDtBQUFBLE1BQ0E7QUFBQSxRQUNFLE1BQU07QUFBQSxRQUNOLE1BQU07QUFBQSxRQUNOLE1BQU0sRUFBRSxvQkFBb0IsZUFBZTtBQUFBLFFBQzNDLFdBQVcsTUFBTSxPQUFPLHlCQUF5QjtBQUFBLE1BQ25EO0FBQUEsTUFDQTtBQUFBLFFBQ0UsTUFBTTtBQUFBLFFBQ04sTUFBTTtBQUFBLFFBQ04sTUFBTSxFQUFFLG9CQUFvQixlQUFlO0FBQUEsUUFDM0MsV0FBVyxNQUFNLE9BQU8sK0JBQStCO0FBQUEsTUFDekQ7QUFBQSxNQUNBO0FBQUEsUUFDRSxNQUFNO0FBQUEsUUFDTixNQUFNO0FBQUEsUUFDTixNQUFNLEVBQUUsb0JBQW9CLGlCQUFpQjtBQUFBLFFBQzdDLFdBQVcsTUFBTSxPQUFPLDZCQUE2QjtBQUFBLE1BQ3ZEO0FBQUEsTUFDQTtBQUFBLFFBQ0UsTUFBTTtBQUFBLFFBQ04sTUFBTTtBQUFBLFFBQ04sTUFBTSxFQUFFLG9CQUFvQixpQkFBaUI7QUFBQSxRQUM3QyxXQUFXLE1BQU0sT0FBTyw2QkFBNkI7QUFBQSxNQUN2RDtBQUFBLE1BQ0E7QUFBQSxRQUNFLE1BQU07QUFBQSxRQUNOLE1BQU07QUFBQSxRQUNOLE1BQU0sRUFBRSxvQkFBb0IsV0FBVztBQUFBLFFBQ3ZDLFdBQVcsTUFBTSxPQUFPLDJCQUEyQjtBQUFBLE1BQ3JEO0FBQUEsTUFDQTtBQUFBLFFBQ0UsTUFBTTtBQUFBLFFBQ04sTUFBTTtBQUFBLFFBQ04sTUFBTSxFQUFFLG9CQUFvQixhQUFhO0FBQUEsUUFDekMsV0FBVyxNQUFNLE9BQU8sNkJBQTZCO0FBQUEsTUFDdkQ7QUFBQSxNQUNBO0FBQUEsUUFDRSxNQUFNO0FBQUEsUUFDTixNQUFNO0FBQUEsUUFDTixNQUFNLEVBQUUsb0JBQW9CLGFBQWE7QUFBQSxRQUN6QyxXQUFXLE1BQU0sT0FBTyw2QkFBNkI7QUFBQSxNQUN2RDtBQUFBLE1BQ0E7QUFBQSxRQUNFLE1BQU07QUFBQSxRQUNOLE1BQU07QUFBQSxRQUNOLE1BQU0sRUFBRSxvQkFBb0IsYUFBYTtBQUFBLFFBQ3pDLFdBQVcsTUFBTSxPQUFPLHdCQUF3QjtBQUFBLE1BQ2xEO0FBQUEsTUFDQTtBQUFBLFFBQ0UsTUFBTTtBQUFBLFFBQ04sTUFBTTtBQUFBLFFBQ04sTUFBTSxFQUFFLG9CQUFvQixlQUFlO0FBQUEsUUFDM0MsV0FBVyxNQUFNLE9BQU8sMkJBQTJCO0FBQUEsTUFDckQ7QUFBQSxNQUNBO0FBQUEsUUFDRSxNQUFNO0FBQUEsUUFDTixNQUFNO0FBQUEsUUFDTixNQUFNLEVBQUUsb0JBQW9CLGFBQWE7QUFBQSxRQUN6QyxXQUFXLE1BQU0sT0FBTyw2QkFBNkI7QUFBQSxNQUN2RDtBQUFBLE1BQ0E7QUFBQSxRQUNFLE1BQU07QUFBQSxRQUNOLE1BQU07QUFBQSxRQUNOLE1BQU0sRUFBRSxvQkFBb0IsZUFBZTtBQUFBLFFBQzNDLFdBQVcsTUFBTSxPQUFPLDJCQUEyQjtBQUFBLE1BQ3JEO0FBQUEsTUFDQTtBQUFBLFFBQ0UsTUFBTTtBQUFBLFFBQ04sTUFBTTtBQUFBLFFBQ04sTUFBTSxFQUFFLG9CQUFvQixpQkFBaUI7QUFBQSxRQUM3QyxXQUFXLE1BQU0sT0FBTywyQkFBMkI7QUFBQSxNQUNyRDtBQUFBLE1BQ0E7QUFBQSxRQUNFLE1BQU07QUFBQSxRQUNOLE1BQU07QUFBQSxRQUNOLE1BQU0sRUFBRSxvQkFBb0IsaUJBQWlCO0FBQUEsUUFDN0MsV0FBVyxNQUFNLE9BQU8sNENBQTRDO0FBQUEsTUFDdEU7QUFBQSxNQUNBO0FBQUEsUUFDRSxNQUFNO0FBQUEsUUFDTixNQUFNO0FBQUEsUUFDTixNQUFNLEVBQUUsb0JBQW9CLG1CQUFtQjtBQUFBLFFBQy9DLFdBQVcsTUFBTSxPQUFPLDBDQUEwQztBQUFBLE1BQ3BFO0FBQUEsTUFDQTtBQUFBLFFBQ0UsTUFBTTtBQUFBLFFBQ04sTUFBTTtBQUFBLFFBQ04sTUFBTSxFQUFFLG9CQUFvQixpQkFBaUI7QUFBQSxRQUM3QyxXQUFXLE1BQU0sT0FBTyw0Q0FBNEM7QUFBQSxNQUN0RTtBQUFBLE1BQ0E7QUFBQSxRQUNFLE1BQU07QUFBQSxRQUNOLE1BQU07QUFBQSxRQUNOLE1BQU0sRUFBRSxvQkFBb0IsbUJBQW1CO0FBQUEsUUFDL0MsV0FBVyxNQUFNLE9BQU8sd0NBQXdDO0FBQUEsTUFDbEU7QUFBQSxNQUNBO0FBQUEsUUFDRSxNQUFNO0FBQUEsUUFDTixNQUFNO0FBQUEsUUFDTixNQUFNLEVBQUUsb0JBQW9CLG1CQUFtQjtBQUFBLFFBQy9DLFdBQVcsTUFBTSxPQUFPLHdDQUF3QztBQUFBLE1BQ2xFO0FBQUEsTUFDQTtBQUFBLFFBQ0UsTUFBTTtBQUFBLFFBQ04sTUFBTTtBQUFBLFFBQ04sTUFBTSxFQUFFLG9CQUFvQixtQkFBbUI7QUFBQSxRQUMvQyxXQUFXLE1BQU0sT0FBTyx3Q0FBd0M7QUFBQSxNQUNsRTtBQUFBLE1BQ0E7QUFBQSxRQUNFLE1BQU07QUFBQSxRQUNOLE1BQU07QUFBQSxRQUNOLE1BQU0sRUFBRSxvQkFBb0IsaUJBQWlCO0FBQUEsUUFDN0MsV0FBVyxNQUFNLE9BQU8sMENBQTBDO0FBQUEsTUFDcEU7QUFBQSxNQUNBO0FBQUEsUUFDRSxNQUFNO0FBQUEsUUFDTixNQUFNO0FBQUEsUUFDTixNQUFNLEVBQUUsb0JBQW9CLGVBQWU7QUFBQSxRQUMzQyxXQUFXLE1BQU0sT0FBTywwQkFBMEI7QUFBQSxNQUNwRDtBQUFBLE1BQ0E7QUFBQSxRQUNFLE1BQU07QUFBQSxRQUNOLE1BQU07QUFBQSxRQUNOLE1BQU0sRUFBRSxvQkFBb0IsaUJBQWlCO0FBQUEsUUFDN0MsV0FBVyxNQUFNLE9BQU8sNkJBQTZCO0FBQUEsTUFDdkQ7QUFBQSxNQUNBO0FBQUEsUUFDRSxNQUFNO0FBQUEsUUFDTixNQUFNO0FBQUEsUUFDTixNQUFNLEVBQUUsb0JBQW9CLGVBQWU7QUFBQSxRQUMzQyxXQUFXLE1BQU0sT0FBTywrQkFBK0I7QUFBQSxNQUN6RDtBQUFBLE1BQ0E7QUFBQSxRQUNFLE1BQU07QUFBQSxRQUNOLE1BQU07QUFBQSxRQUNOLFdBQVcsTUFBTSxPQUFPLHlCQUF5QjtBQUFBLE1BQ25EO0FBQUEsTUFDQTtBQUFBLFFBQ0UsTUFBTTtBQUFBLFFBQ04sTUFBTTtBQUFBLFFBQ04sV0FBVyxNQUFNLE9BQU8sdUJBQXVCO0FBQUEsTUFDakQ7QUFBQSxNQUNBLEdBQUksbUJBQW1CLENBQUM7QUFBQSxRQUN0QixNQUFNO0FBQUEsUUFDTixNQUFNO0FBQUEsUUFDTixXQUFXLE1BQU0sT0FBTywyQkFBMkI7QUFBQSxNQUNyRCxDQUFDLElBQUksQ0FBQztBQUFBLE1BQ047QUFBQSxRQUNFLE1BQU07QUFBQSxRQUNOLE1BQU07QUFBQSxRQUNOLFdBQVcsTUFBTSxPQUFPLHVCQUF1QjtBQUFBLE1BQ2pEO0FBQUEsTUFDQSxFQUFFLE1BQU0sb0JBQW9CLFVBQVUsYUFBYTtBQUFBLElBQ3JEO0FBQUEsRUFDRixDQUFDO0FBQ0QsU0FBTyxXQUFXLENBQUMsT0FBTztBQUN4QixVQUFNLFdBQVcsR0FBRyxLQUFLO0FBQ3pCLFVBQU0sV0FBVyxTQUFTO0FBQzFCLFFBQUksT0FBTyxhQUFhLFlBQVksVUFBVSxXQUFXLG1CQUFtQixDQUFDLFNBQVMsVUFBVSxhQUFhLFNBQVMsUUFBUSxHQUFHO0FBQy9ILGFBQU8sRUFBRSxNQUFNLGFBQWEsT0FBTyxFQUFFLFdBQVcsSUFBSSxFQUFFO0FBQUEsSUFDeEQ7QUFDQSxXQUFPO0FBQUEsRUFDVCxDQUFDO0FBQ0QsU0FBTztBQUNUOyIsIm5hbWVzIjpbXX0=