import { DomainApiError } from "/src/core/domain-api.ts";
const ORG_ID = "00000000-0000-4000-8000-000000000001";
const OWNER_ID = "00000000-0000-4000-8000-000000000002";
const APPROVER_ID = "00000000-0000-4000-8000-000000000003";
const CUSTOMER_ID = "00000000-0000-4000-8000-000000000101";
const CUSTOMER_REJECTED_ID = "00000000-0000-4000-8000-000000000102";
const PRODUCT_ID = "00000000-0000-4000-8000-000000000201";
const SKU_ID = "00000000-0000-4000-8000-000000000301";
const ORDER_ID = "00000000-0000-4000-8000-000000000401";
const now = "2026-10-30T08:00:00.000Z";
const later = "2026-10-30T10:00:00.000Z";
function capabilitiesForActor(actorUserId) {
  return actorUserId === APPROVER_ID ? ["customer.read", "customer.create", "customer.update", "customer.submitApproval", "customer.approve", "customer.reject", "customer.reassign", "order.read", "order.create", "order.update", "order.transition", "product.read", "product.create", "product.update", "sku.read", "sku.create", "sku.update"] : ["customer.read", "customer.create", "customer.update", "customer.submitApproval", "customer.reassign", "order.read", "order.create", "order.update", "order.transition", "product.read", "product.create", "product.update", "sku.read", "sku.create", "sku.update"];
}
export function createFixtureDomainApi(options = {}) {
  let scenario = options.scenario ?? "ready";
  const actorUserId = options.actorUserId ?? APPROVER_ID;
  const actorCapabilities = capabilitiesForActor(actorUserId);
  let customers = [
    {
      id: CUSTOMER_ID,
      name: "北方星辰贸易",
      organizationId: ORG_ID,
      version: 4,
      createdAt: now,
      updatedAt: later,
      status: "PENDING_APPROVAL",
      ownerUserId: OWNER_ID,
      businessGroupId: ORG_ID,
      contacts: [{ name: "已授权联系人", email: "contact@example.test" }],
      approvalSummary: {
        latestOutcome: "PENDING",
        attemptId: "00000000-0000-4000-8000-000000000501",
        attemptNo: 1,
        canResubmit: false
      },
      capabilities: ["customer.read", "customer.approve", "customer.reject"],
      allowedTransitions: ["APPROVE", "REJECT"]
    },
    {
      id: CUSTOMER_REJECTED_ID,
      name: "远山设备有限公司",
      organizationId: ORG_ID,
      version: 2,
      createdAt: now,
      updatedAt: now,
      status: "DRAFT",
      ownerUserId: OWNER_ID,
      businessGroupId: ORG_ID,
      approvalSummary: {
        latestOutcome: "REJECTED",
        attemptId: "00000000-0000-4000-8000-000000000502",
        attemptNo: 1,
        reason: "请补充最终收货主体。",
        canResubmit: true
      },
      capabilities: ["customer.read", "customer.update", "customer.submitApproval", "customer.reassign"],
      allowedTransitions: ["SUBMIT_APPROVAL", "REASSIGN"]
    }
  ];
  const products = [{
    id: PRODUCT_ID,
    organizationId: ORG_ID,
    version: 3,
    createdAt: now,
    updatedAt: later,
    name: "不锈钢连接件",
    productCode: "CONN-SS",
    unit: "件",
    description: "标准目录件；库存数量由后续 Inventory 纵切提供。",
    status: "ACTIVE"
  }];
  const skus = [{
    id: SKU_ID,
    organizationId: ORG_ID,
    version: 2,
    createdAt: now,
    updatedAt: later,
    productId: PRODUCT_ID,
    skuCode: "CONN-SS-01",
    name: "不锈钢连接件 01",
    unit: "件",
    baseUnit: "件",
    trackingMode: "LOT",
    lowStockThreshold: "100.000",
    price: "18.50",
    status: "ACTIVE"
  }];
  const orders = [{
    id: ORDER_ID,
    organizationId: ORG_ID,
    version: 5,
    createdAt: now,
    updatedAt: later,
    customerId: CUSTOMER_ID,
    orderNo: "SO-20261030-001",
    currency: "CNY",
    status: "DRAFT",
    lines: [{ skuId: SKU_ID, quantity: "120.000", unitPrice: "18.50" }],
    totalAmount: "2220.000",
    allowedTransitions: ["CONFIRM", "CANCEL"],
    itemSnapshots: [{ skuId: SKU_ID, quantity: "120.000", unitPrice: "18.50", skuName: "不锈钢连接件 01", productName: "不锈钢连接件" }],
    history: [{ action: "CREATED", at: now, status: "DRAFT" }]
  }];
  if (scenario === "reference-pages") {
    const customerTemplate = customers[0];
    const productTemplate = products[0];
    const skuTemplate = skus[0];
    if (customerTemplate && productTemplate && skuTemplate) {
      customers.push(...Array.from({ length: 20 }, (_, index) => ({
        ...customerTemplate,
        id: `00000000-0000-4000-8000-${String(600 + index).padStart(12, "0")}`,
        name: `授权客户 ${index + 2}`
      })));
      products.push(...Array.from({ length: 20 }, (_, index) => ({
        ...productTemplate,
        id: `00000000-0000-4000-8000-${String(700 + index).padStart(12, "0")}`,
        name: `授权商品 ${index + 2}`,
        productCode: `AUTH-${String(index + 2).padStart(2, "0")}`
      })));
      skus.push(...Array.from({ length: 20 }, (_, index) => ({
        ...skuTemplate,
        id: `00000000-0000-4000-8000-${String(800 + index).padStart(12, "0")}`,
        name: `授权 SKU ${index + 2}`,
        skuCode: `AUTH-SKU-${String(index + 2).padStart(2, "0")}`
      })));
    }
  }
  const api = {
    get scopeNotice() {
      return scenario === "empty-group" ? "当前身份未分配业务组：可见数据为 0。" : "数据仅来自当前身份获准的业务范围，未授权字段不会补齐。";
    },
    get capabilities() {
      return actorCapabilities;
    },
    async listCustomers(options2) {
      if (isEmptyScope()) return page([], options2);
      failIfNeeded();
      return page(filterByStatus(customers, options2), options2);
    },
    async getCustomer(id) {
      failIfNeeded();
      return result(findById(customers, id));
    },
    async createCustomer(input) {
      failIfNeeded(true);
      requireCapability("customer.create");
      const customer = makeCustomer(input, customers.length + 1);
      customers = [customer, ...customers];
      return result(customer);
    },
    async updateCustomer(id, input, etag) {
      failIfNeeded(true);
      requireCapability("customer.update");
      const current = findById(customers, id);
      assertEtag(current, etag);
      customers = customers.map((customer) => customer.id === id ? updateCustomerRecord(customer, input) : customer);
      return result(findById(customers, id));
    },
    async commandCustomer(id, input, etag) {
      failIfNeeded(true);
      const current = findById(customers, id);
      assertEtag(current, etag);
      customers = customers.map((customer) => customer.id === id ? applyCustomerCommand(customer, input, actorUserId, actorCapabilities) : customer);
      return result(findById(customers, id));
    },
    async listProducts(options2) {
      if (isEmptyScope()) return page([], options2);
      failIfNeeded();
      return page(filterByStatus(products, options2), options2);
    },
    async getProduct(id) {
      failIfNeeded();
      return result(findById(products, id));
    },
    async createProduct(input) {
      failIfNeeded(true);
      requireCapability("product.create");
      const product = { ...input, id: `00000000-0000-4000-8000-${String(500 + products.length).padStart(12, "0")}`, organizationId: ORG_ID, version: 1, createdAt: now, updatedAt: now, status: "ACTIVE" };
      products.unshift(product);
      return result(product);
    },
    async updateProduct(id, input, etag) {
      failIfNeeded(true);
      requireCapability("product.update");
      const index = products.findIndex((item) => item.id === id);
      if (index < 0) throw notFound(id);
      const current = products[index];
      if (!current) throw notFound(id);
      assertEtag(current, etag);
      const next = updateProductRecord(current, input);
      products[index] = next;
      return result(next);
    },
    async listSkus(options2) {
      if (isEmptyScope()) return page([], options2);
      failIfNeeded();
      return page(filterByStatus(skus, options2), options2);
    },
    async getSku(id) {
      failIfNeeded();
      return result(findById(skus, id));
    },
    async createSku(input) {
      failIfNeeded(true);
      requireCapability("sku.create");
      const sku = { ...input, id: `00000000-0000-4000-8000-${String(600 + skus.length).padStart(12, "0")}`, organizationId: ORG_ID, version: 1, createdAt: now, updatedAt: now, baseUnit: input.unit, trackingMode: "NONE", lowStockThreshold: "0", status: "ACTIVE" };
      skus.unshift(sku);
      return result(sku);
    },
    async updateSku(id, input, etag) {
      failIfNeeded(true);
      requireCapability("sku.update");
      const index = skus.findIndex((item) => item.id === id);
      if (index < 0) throw notFound(id);
      const current = skus[index];
      if (!current) throw notFound(id);
      assertEtag(current, etag);
      const next = updateSkuRecord(current, input);
      skus[index] = next;
      return result(next);
    },
    async listOrders(options2) {
      if (isEmptyScope()) return page([], options2);
      failIfNeeded();
      return page(filterByStatus(orders, options2), options2);
    },
    async getOrder(id) {
      failIfNeeded();
      return result(findById(orders, id));
    },
    async createOrder(input) {
      failIfNeeded(true);
      requireCapability("order.create");
      const order = { ...input, id: `00000000-0000-4000-8000-${String(700 + orders.length).padStart(12, "0")}`, organizationId: ORG_ID, version: 1, createdAt: now, updatedAt: now, status: "DRAFT", totalAmount: "0", allowedTransitions: ["CONFIRM", "CANCEL"], history: [{ action: "CREATED", at: now, status: "DRAFT" }] };
      orders.unshift(order);
      return result(order);
    },
    async updateOrder(id, input, etag) {
      failIfNeeded(true);
      requireCapability("order.update");
      const index = orders.findIndex((item) => item.id === id);
      if (index < 0) throw notFound(id);
      const current = orders[index];
      if (!current) throw notFound(id);
      assertEtag(current, etag);
      const next = updateOrderRecord(current, input);
      orders[index] = next;
      return result(next);
    },
    async transitionOrder(id, input, etag) {
      failIfNeeded(true);
      requireCapability("order.transition");
      const index = orders.findIndex((item) => item.id === id);
      if (index < 0) throw notFound(id);
      const current = orders[index];
      if (!current) throw notFound(id);
      assertEtag(current, etag);
      const allowed = current.allowedTransitions ?? [];
      if (!allowed.includes(input.action)) throw new DomainApiError({ problem: problem(409, "ORDER_TRANSITION_NOT_ALLOWED", "订单当前阶段不允许此动作。") });
      const status = transitionStatus(input.action, current.status);
      const next = { ...current, status, version: current.version + 1, updatedAt: later, allowedTransitions: status === "DRAFT" ? ["CONFIRM", "CANCEL"] : status === "CONFIRMED" ? ["FULFILL", "CANCEL"] : [], history: [...current.history ?? [], { action: input.action, at: later, status }] };
      orders[index] = next;
      return result(next);
    }
  };
  Object.defineProperty(api, "setScenario", { value: (next) => {
    scenario = next;
  } });
  return api;
  function isEmptyScope() {
    return scenario === "empty" || scenario === "empty-group";
  }
  function failIfNeeded(mutation = false) {
    if (scenario === "empty" || scenario === "empty-group") {
      if (!mutation) throw notFound("scope");
      throw new DomainApiError({ problem: problem(403, "PERMISSION_DENIED", "当前身份未获准执行此操作。") });
    }
    if (scenario === "forbidden") throw new DomainApiError({ problem: problem(403, "PERMISSION_DENIED", "当前身份没有访问此业务范围的权限。") });
    if (scenario === "offline") throw new DomainApiError({ problem: problem(503, "DEPENDENCY_UNAVAILABLE", "业务服务暂时不可用。") });
    if (scenario === "error") throw new DomainApiError({ problem: problem(500, "INTERNAL_ERROR", "业务服务返回了无法处理的错误。") });
    if (mutation && scenario === "conflict") throw new DomainApiError({ problem: problem(409, "VERSION_CONFLICT", "内容已被其他人更新，请刷新后重做。") });
    if (mutation && scenario === "precondition") throw new DomainApiError({ problem: problem(428, "PRECONDITION_REQUIRED", "此操作需要最新版本标识，请先刷新。") });
  }
  function requireCapability(capability) {
    if (!actorCapabilities.includes(capability)) {
      throw new DomainApiError({ problem: problem(403, "CAPABILITY_REQUIRED", "当前身份不能执行此操作。") });
    }
  }
}
function page(items, options) {
  const pageSize = 20;
  const start = options?.cursor === "fixture-next" ? pageSize : 0;
  const data = items.slice(start, start + pageSize);
  const hasNext = start + data.length < items.length;
  return { data, page: { nextCursor: hasNext ? "fixture-next" : null, hasNext } };
}
function filterByStatus(items, options) {
  const filtered = options?.status ? items.filter((item) => item.status === options.status) : [...items];
  const sort = options?.sort;
  if (!sort) return filtered;
  const clauses = sort.split(",").map((clause) => ({
    descending: clause.startsWith("-"),
    key: clause.startsWith("-") ? clause.slice(1) : clause
  }));
  const sorted = [...filtered];
  sorted.sort((left, right) => {
    for (const clause of clauses) {
      const leftValue = String(left[clause.key] ?? "");
      const rightValue = String(right[clause.key] ?? "");
      if (leftValue === rightValue) continue;
      const direction = leftValue < rightValue ? -1 : 1;
      return clause.descending ? -direction : direction;
    }
    return 0;
  });
  return sorted;
}
function result(data) {
  return { kind: "resource", data, etag: `"v${data.version ?? 1}"`, requestId: "00000000-0000-4000-8000-000000000999" };
}
function assertEtag(resource, etag) {
  if (!etag) throw new DomainApiError({ problem: problem(428, "PRECONDITION_REQUIRED", "此操作需要最新版本标识，请先刷新。") });
  const expected = `"v${resource.version ?? 1}"`;
  if (etag !== expected) throw new DomainApiError({ problem: problem(409, "VERSION_CONFLICT", "内容已被其他人更新，请刷新后重做。") });
}
function findById(items, id) {
  const item = items.find((candidate) => candidate.id === id);
  if (!item) throw notFound(id);
  return item;
}
function notFound(id) {
  return new DomainApiError({ problem: problem(404, "RESOURCE_NOT_FOUND", `没有找到资源 ${id}。`) });
}
function problem(status, code, title) {
  return { type: `urn:autoflow:problem:${code.toLowerCase()}`, title, status, code, retryable: status >= 500 };
}
function makeCustomer(input, attemptNo) {
  return {
    ...input,
    id: `00000000-0000-4000-8000-${String(800 + attemptNo).padStart(12, "0")}`,
    organizationId: ORG_ID,
    version: 1,
    createdAt: now,
    updatedAt: now,
    status: "DRAFT",
    name: input.name,
    capabilities: ["customer.read", "customer.update", "customer.submitApproval"],
    allowedTransitions: ["SUBMIT_APPROVAL"]
  };
}
function applyCustomerCommand(customer, input, actorUserId, actorCapabilities) {
  const requiredCapability = {
    SUBMIT_APPROVAL: "customer.submitApproval",
    APPROVE: "customer.approve",
    REJECT: "customer.reject",
    REASSIGN: "customer.reassign"
  };
  if (!customer.allowedTransitions?.includes(input.action)) {
    throw new DomainApiError({ problem: problem(409, "CUSTOMER_TRANSITION_NOT_ALLOWED", "客户当前状态不允许此动作。") });
  }
  if (!actorCapabilities.includes(requiredCapability[input.action]) || !customer.capabilities?.includes(requiredCapability[input.action])) {
    throw new DomainApiError({ problem: problem(403, "CAPABILITY_REQUIRED", "当前身份不能执行此客户动作。") });
  }
  if ((input.action === "APPROVE" || input.action === "REJECT") && customer.ownerUserId === actorUserId) {
    throw new DomainApiError({ problem: problem(403, "SELF_APPROVAL_NOT_ALLOWED", "提交者不能审批自己的客户。") });
  }
  if (input.action === "REJECT" && !input.reason?.trim()) {
    throw new DomainApiError({ problem: problem(422, "REASON_REQUIRED", "驳回必须填写原因。") });
  }
  if (input.action === "REASSIGN" && (!input.assigneeUserId || input.assigneeUserId === customer.ownerUserId)) {
    throw new DomainApiError({ problem: problem(422, "ASSIGNEE_REQUIRED", "交接必须选择不同的负责人。") });
  }
  if (input.action === "REASSIGN") {
    return { ...customer, ...input.assigneeUserId ? { ownerUserId: input.assigneeUserId } : {}, version: customer.version + 1, updatedAt: later };
  }
  if (input.action === "SUBMIT_APPROVAL") {
    return { ...customer, status: "PENDING_APPROVAL", version: customer.version + 1, updatedAt: later, approvalSummary: { latestOutcome: "PENDING", attemptId: customer.approvalSummary?.attemptId ?? "00000000-0000-4000-8000-000000000599", attemptNo: (customer.approvalSummary?.attemptNo ?? 0) + 1, canResubmit: false }, allowedTransitions: ["APPROVE", "REJECT"] };
  }
  if (input.action === "APPROVE") {
    return { ...customer, status: "APPROVED", version: customer.version + 1, updatedAt: later, ...customer.approvalSummary ? { approvalSummary: { ...customer.approvalSummary, latestOutcome: "APPROVED", canResubmit: false } } : {}, allowedTransitions: [] };
  }
  return { ...customer, status: "DRAFT", version: customer.version + 1, updatedAt: later, ...customer.approvalSummary ? { approvalSummary: { ...customer.approvalSummary, latestOutcome: "REJECTED", ...input.reason ? { reason: input.reason } : {}, canResubmit: true } } : {}, allowedTransitions: ["SUBMIT_APPROVAL", "REASSIGN"] };
}
function updateCustomerRecord(customer, input) {
  return {
    ...customer,
    ...input.name !== void 0 ? { name: input.name } : {},
    ...input.ownerUserId !== void 0 ? { ownerUserId: input.ownerUserId } : {},
    ...input.businessGroupId !== void 0 ? { businessGroupId: input.businessGroupId } : {},
    ...input.contacts !== void 0 ? { contacts: input.contacts } : {},
    version: customer.version + 1,
    updatedAt: later
  };
}
function updateProductRecord(product, input) {
  return {
    ...product,
    ...input.name !== void 0 ? { name: input.name } : {},
    ...input.unit !== void 0 ? { unit: input.unit } : {},
    ...input.description !== void 0 ? { description: input.description } : {},
    ...input.categoryId !== void 0 ? { categoryId: input.categoryId } : {},
    ...input.metadata !== void 0 ? { metadata: input.metadata } : {},
    version: product.version + 1,
    updatedAt: later
  };
}
function updateSkuRecord(sku, input) {
  return {
    ...sku,
    ...input.name !== void 0 ? { name: input.name } : {},
    ...input.unit !== void 0 ? { unit: input.unit } : {},
    ...input.price !== void 0 ? { price: input.price } : {},
    ...input.metadata !== void 0 ? { metadata: input.metadata } : {},
    version: sku.version + 1,
    updatedAt: later
  };
}
function updateOrderRecord(order, input) {
  return {
    ...order,
    ...input.status !== void 0 ? { status: input.status } : {},
    ...input.metadata !== void 0 ? { metadata: input.metadata } : {},
    version: order.version + 1,
    updatedAt: later
  };
}
function transitionStatus(action, current) {
  if (action === "CONFIRM" && current === "DRAFT") return "CONFIRMED";
  if (action === "FULFILL" && current === "CONFIRMED") return "FULFILLED";
  if (action === "CANCEL" && current !== "FULFILLED") return "CANCELLED";
  return current;
}

//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJzb3VyY2VzIjpbImRvbWFpbi1maXh0dXJlcy50cyJdLCJzb3VyY2VzQ29udGVudCI6WyJpbXBvcnQgdHlwZSB7XG4gIEN1c3RvbWVyLFxuICBDdXN0b21lckNvbW1hbmRJbnB1dCxcbiAgQ3VzdG9tZXJDcmVhdGVJbnB1dCxcbiAgQ3VzdG9tZXJVcGRhdGVJbnB1dCxcbiAgRG9tYWluQXBpLFxuICBMaXN0T3B0aW9ucyxcbiAgT3JkZXIsXG4gIE9yZGVyVXBkYXRlSW5wdXQsXG4gIFByb2R1Y3QsXG4gIFByb2R1Y3RVcGRhdGVJbnB1dCxcbiAgUmVzb3VyY2VQYWdlLFxuICBSZXNvdXJjZVJlc3VsdCxcbiAgU2t1LFxuICBTa3VVcGRhdGVJbnB1dCxcbn0gZnJvbSAnLi9kb21haW4tYXBpJztcbmltcG9ydCB7IERvbWFpbkFwaUVycm9yIH0gZnJvbSAnLi9kb21haW4tYXBpJztcblxuZXhwb3J0IHR5cGUgRml4dHVyZVNjZW5hcmlvID0gJ3JlYWR5JyB8ICdyZWZlcmVuY2UtcGFnZXMnIHwgJ2VtcHR5JyB8ICdlbXB0eS1ncm91cCcgfCAnZm9yYmlkZGVuJyB8ICdvZmZsaW5lJyB8ICdlcnJvcicgfCAnY29uZmxpY3QnIHwgJ3ByZWNvbmRpdGlvbic7XG5cbmV4cG9ydCBpbnRlcmZhY2UgRml4dHVyZURvbWFpbkFwaU9wdGlvbnMge1xuICByZWFkb25seSBzY2VuYXJpbz86IEZpeHR1cmVTY2VuYXJpbztcbiAgcmVhZG9ubHkgYWN0b3JVc2VySWQ/OiBzdHJpbmc7XG59XG5cbmNvbnN0IE9SR19JRCA9ICcwMDAwMDAwMC0wMDAwLTQwMDAtODAwMC0wMDAwMDAwMDAwMDEnO1xuY29uc3QgT1dORVJfSUQgPSAnMDAwMDAwMDAtMDAwMC00MDAwLTgwMDAtMDAwMDAwMDAwMDAyJztcbmNvbnN0IEFQUFJPVkVSX0lEID0gJzAwMDAwMDAwLTAwMDAtNDAwMC04MDAwLTAwMDAwMDAwMDAwMyc7XG5jb25zdCBDVVNUT01FUl9JRCA9ICcwMDAwMDAwMC0wMDAwLTQwMDAtODAwMC0wMDAwMDAwMDAxMDEnO1xuY29uc3QgQ1VTVE9NRVJfUkVKRUNURURfSUQgPSAnMDAwMDAwMDAtMDAwMC00MDAwLTgwMDAtMDAwMDAwMDAwMTAyJztcbmNvbnN0IFBST0RVQ1RfSUQgPSAnMDAwMDAwMDAtMDAwMC00MDAwLTgwMDAtMDAwMDAwMDAwMjAxJztcbmNvbnN0IFNLVV9JRCA9ICcwMDAwMDAwMC0wMDAwLTQwMDAtODAwMC0wMDAwMDAwMDAzMDEnO1xuY29uc3QgT1JERVJfSUQgPSAnMDAwMDAwMDAtMDAwMC00MDAwLTgwMDAtMDAwMDAwMDAwNDAxJztcblxuY29uc3Qgbm93ID0gJzIwMjYtMTAtMzBUMDg6MDA6MDAuMDAwWic7XG5jb25zdCBsYXRlciA9ICcyMDI2LTEwLTMwVDEwOjAwOjAwLjAwMFonO1xuXG5mdW5jdGlvbiBjYXBhYmlsaXRpZXNGb3JBY3RvcihhY3RvclVzZXJJZDogc3RyaW5nKTogcmVhZG9ubHkgc3RyaW5nW10ge1xuICByZXR1cm4gYWN0b3JVc2VySWQgPT09IEFQUFJPVkVSX0lEXG4gICAgPyBbJ2N1c3RvbWVyLnJlYWQnLCAnY3VzdG9tZXIuY3JlYXRlJywgJ2N1c3RvbWVyLnVwZGF0ZScsICdjdXN0b21lci5zdWJtaXRBcHByb3ZhbCcsICdjdXN0b21lci5hcHByb3ZlJywgJ2N1c3RvbWVyLnJlamVjdCcsICdjdXN0b21lci5yZWFzc2lnbicsICdvcmRlci5yZWFkJywgJ29yZGVyLmNyZWF0ZScsICdvcmRlci51cGRhdGUnLCAnb3JkZXIudHJhbnNpdGlvbicsICdwcm9kdWN0LnJlYWQnLCAncHJvZHVjdC5jcmVhdGUnLCAncHJvZHVjdC51cGRhdGUnLCAnc2t1LnJlYWQnLCAnc2t1LmNyZWF0ZScsICdza3UudXBkYXRlJ11cbiAgICA6IFsnY3VzdG9tZXIucmVhZCcsICdjdXN0b21lci5jcmVhdGUnLCAnY3VzdG9tZXIudXBkYXRlJywgJ2N1c3RvbWVyLnN1Ym1pdEFwcHJvdmFsJywgJ2N1c3RvbWVyLnJlYXNzaWduJywgJ29yZGVyLnJlYWQnLCAnb3JkZXIuY3JlYXRlJywgJ29yZGVyLnVwZGF0ZScsICdvcmRlci50cmFuc2l0aW9uJywgJ3Byb2R1Y3QucmVhZCcsICdwcm9kdWN0LmNyZWF0ZScsICdwcm9kdWN0LnVwZGF0ZScsICdza3UucmVhZCcsICdza3UuY3JlYXRlJywgJ3NrdS51cGRhdGUnXTtcbn1cblxuZXhwb3J0IGZ1bmN0aW9uIGNyZWF0ZUZpeHR1cmVEb21haW5BcGkob3B0aW9uczogRml4dHVyZURvbWFpbkFwaU9wdGlvbnMgPSB7fSk6IERvbWFpbkFwaSB7XG4gIGxldCBzY2VuYXJpbyA9IG9wdGlvbnMuc2NlbmFyaW8gPz8gJ3JlYWR5JztcbiAgY29uc3QgYWN0b3JVc2VySWQgPSBvcHRpb25zLmFjdG9yVXNlcklkID8/IEFQUFJPVkVSX0lEO1xuICBjb25zdCBhY3RvckNhcGFiaWxpdGllcyA9IGNhcGFiaWxpdGllc0ZvckFjdG9yKGFjdG9yVXNlcklkKTtcbiAgbGV0IGN1c3RvbWVyczogQ3VzdG9tZXJbXSA9IFtcbiAgICB7XG4gICAgICBpZDogQ1VTVE9NRVJfSUQsXG4gICAgICBuYW1lOiAn5YyX5pa55pif6L6w6LS45piTJyxcbiAgICAgIG9yZ2FuaXphdGlvbklkOiBPUkdfSUQsXG4gICAgICB2ZXJzaW9uOiA0LFxuICAgICAgY3JlYXRlZEF0OiBub3csXG4gICAgICB1cGRhdGVkQXQ6IGxhdGVyLFxuICAgICAgc3RhdHVzOiAnUEVORElOR19BUFBST1ZBTCcsXG4gICAgICBvd25lclVzZXJJZDogT1dORVJfSUQsXG4gICAgICBidXNpbmVzc0dyb3VwSWQ6IE9SR19JRCxcbiAgICAgIGNvbnRhY3RzOiBbeyBuYW1lOiAn5bey5o6I5p2D6IGU57O75Lq6JywgZW1haWw6ICdjb250YWN0QGV4YW1wbGUudGVzdCcgfV0sXG4gICAgICBhcHByb3ZhbFN1bW1hcnk6IHtcbiAgICAgICAgbGF0ZXN0T3V0Y29tZTogJ1BFTkRJTkcnLFxuICAgICAgICBhdHRlbXB0SWQ6ICcwMDAwMDAwMC0wMDAwLTQwMDAtODAwMC0wMDAwMDAwMDA1MDEnLFxuICAgICAgICBhdHRlbXB0Tm86IDEsXG4gICAgICAgIGNhblJlc3VibWl0OiBmYWxzZSxcbiAgICAgIH0sXG4gICAgICBjYXBhYmlsaXRpZXM6IFsnY3VzdG9tZXIucmVhZCcsICdjdXN0b21lci5hcHByb3ZlJywgJ2N1c3RvbWVyLnJlamVjdCddLFxuICAgICAgYWxsb3dlZFRyYW5zaXRpb25zOiBbJ0FQUFJPVkUnLCAnUkVKRUNUJ10sXG4gICAgfSxcbiAgICB7XG4gICAgICBpZDogQ1VTVE9NRVJfUkVKRUNURURfSUQsXG4gICAgICBuYW1lOiAn6L+c5bGx6K6+5aSH5pyJ6ZmQ5YWs5Y+4JyxcbiAgICAgIG9yZ2FuaXphdGlvbklkOiBPUkdfSUQsXG4gICAgICB2ZXJzaW9uOiAyLFxuICAgICAgY3JlYXRlZEF0OiBub3csXG4gICAgICB1cGRhdGVkQXQ6IG5vdyxcbiAgICAgIHN0YXR1czogJ0RSQUZUJyxcbiAgICAgIG93bmVyVXNlcklkOiBPV05FUl9JRCxcbiAgICAgIGJ1c2luZXNzR3JvdXBJZDogT1JHX0lELFxuICAgICAgYXBwcm92YWxTdW1tYXJ5OiB7XG4gICAgICAgIGxhdGVzdE91dGNvbWU6ICdSRUpFQ1RFRCcsXG4gICAgICAgIGF0dGVtcHRJZDogJzAwMDAwMDAwLTAwMDAtNDAwMC04MDAwLTAwMDAwMDAwMDUwMicsXG4gICAgICAgIGF0dGVtcHRObzogMSxcbiAgICAgICAgcmVhc29uOiAn6K+36KGl5YWF5pyA57uI5pS26LSn5Li75L2T44CCJyxcbiAgICAgICAgY2FuUmVzdWJtaXQ6IHRydWUsXG4gICAgICB9LFxuICAgICAgY2FwYWJpbGl0aWVzOiBbJ2N1c3RvbWVyLnJlYWQnLCAnY3VzdG9tZXIudXBkYXRlJywgJ2N1c3RvbWVyLnN1Ym1pdEFwcHJvdmFsJywgJ2N1c3RvbWVyLnJlYXNzaWduJ10sXG4gICAgICBhbGxvd2VkVHJhbnNpdGlvbnM6IFsnU1VCTUlUX0FQUFJPVkFMJywgJ1JFQVNTSUdOJ10sXG4gICAgfSxcbiAgXTtcbiAgY29uc3QgcHJvZHVjdHM6IFByb2R1Y3RbXSA9IFt7XG4gICAgaWQ6IFBST0RVQ1RfSUQsXG4gICAgb3JnYW5pemF0aW9uSWQ6IE9SR19JRCxcbiAgICB2ZXJzaW9uOiAzLFxuICAgIGNyZWF0ZWRBdDogbm93LFxuICAgIHVwZGF0ZWRBdDogbGF0ZXIsXG4gICAgbmFtZTogJ+S4jemUiOmSoui/nuaOpeS7ticsXG4gICAgcHJvZHVjdENvZGU6ICdDT05OLVNTJyxcbiAgICB1bml0OiAn5Lu2JyxcbiAgICBkZXNjcmlwdGlvbjogJ+agh+WHhuebruW9leS7tu+8m+W6k+WtmOaVsOmHj+eUseWQjue7rSBJbnZlbnRvcnkg57q15YiH5o+Q5L6b44CCJyxcbiAgICBzdGF0dXM6ICdBQ1RJVkUnLFxuICB9XTtcbiAgY29uc3Qgc2t1czogU2t1W10gPSBbe1xuICAgIGlkOiBTS1VfSUQsXG4gICAgb3JnYW5pemF0aW9uSWQ6IE9SR19JRCxcbiAgICB2ZXJzaW9uOiAyLFxuICAgIGNyZWF0ZWRBdDogbm93LFxuICAgIHVwZGF0ZWRBdDogbGF0ZXIsXG4gICAgcHJvZHVjdElkOiBQUk9EVUNUX0lELFxuICAgIHNrdUNvZGU6ICdDT05OLVNTLTAxJyxcbiAgICBuYW1lOiAn5LiN6ZSI6ZKi6L+e5o6l5Lu2IDAxJyxcbiAgICB1bml0OiAn5Lu2JyxcbiAgICBiYXNlVW5pdDogJ+S7ticsXG4gICAgdHJhY2tpbmdNb2RlOiAnTE9UJyxcbiAgICBsb3dTdG9ja1RocmVzaG9sZDogJzEwMC4wMDAnLFxuICAgIHByaWNlOiAnMTguNTAnLFxuICAgIHN0YXR1czogJ0FDVElWRScsXG4gIH1dO1xuICBjb25zdCBvcmRlcnM6IE9yZGVyW10gPSBbe1xuICAgIGlkOiBPUkRFUl9JRCxcbiAgICBvcmdhbml6YXRpb25JZDogT1JHX0lELFxuICAgIHZlcnNpb246IDUsXG4gICAgY3JlYXRlZEF0OiBub3csXG4gICAgdXBkYXRlZEF0OiBsYXRlcixcbiAgICBjdXN0b21lcklkOiBDVVNUT01FUl9JRCxcbiAgICBvcmRlck5vOiAnU08tMjAyNjEwMzAtMDAxJyxcbiAgICBjdXJyZW5jeTogJ0NOWScsXG4gICAgc3RhdHVzOiAnRFJBRlQnLFxuICAgIGxpbmVzOiBbeyBza3VJZDogU0tVX0lELCBxdWFudGl0eTogJzEyMC4wMDAnLCB1bml0UHJpY2U6ICcxOC41MCcgfV0sXG4gICAgdG90YWxBbW91bnQ6ICcyMjIwLjAwMCcsXG4gICAgYWxsb3dlZFRyYW5zaXRpb25zOiBbJ0NPTkZJUk0nLCAnQ0FOQ0VMJ10sXG4gICAgaXRlbVNuYXBzaG90czogW3sgc2t1SWQ6IFNLVV9JRCwgcXVhbnRpdHk6ICcxMjAuMDAwJywgdW5pdFByaWNlOiAnMTguNTAnLCBza3VOYW1lOiAn5LiN6ZSI6ZKi6L+e5o6l5Lu2IDAxJywgcHJvZHVjdE5hbWU6ICfkuI3plIjpkqLov57mjqXku7YnIH1dLFxuICAgIGhpc3Rvcnk6IFt7IGFjdGlvbjogJ0NSRUFURUQnLCBhdDogbm93LCBzdGF0dXM6ICdEUkFGVCcgfV0sXG4gIH1dO1xuXG4gIGlmIChzY2VuYXJpbyA9PT0gJ3JlZmVyZW5jZS1wYWdlcycpIHtcbiAgICBjb25zdCBjdXN0b21lclRlbXBsYXRlID0gY3VzdG9tZXJzWzBdO1xuICAgIGNvbnN0IHByb2R1Y3RUZW1wbGF0ZSA9IHByb2R1Y3RzWzBdO1xuICAgIGNvbnN0IHNrdVRlbXBsYXRlID0gc2t1c1swXTtcbiAgICBpZiAoY3VzdG9tZXJUZW1wbGF0ZSAmJiBwcm9kdWN0VGVtcGxhdGUgJiYgc2t1VGVtcGxhdGUpIHtcbiAgICAgIGN1c3RvbWVycy5wdXNoKC4uLkFycmF5LmZyb20oeyBsZW5ndGg6IDIwIH0sIChfLCBpbmRleCkgPT4gKHtcbiAgICAgICAgLi4uY3VzdG9tZXJUZW1wbGF0ZSxcbiAgICAgICAgaWQ6IGAwMDAwMDAwMC0wMDAwLTQwMDAtODAwMC0ke1N0cmluZyg2MDAgKyBpbmRleCkucGFkU3RhcnQoMTIsICcwJyl9YCxcbiAgICAgICAgbmFtZTogYOaOiOadg+WuouaItyAke2luZGV4ICsgMn1gLFxuICAgICAgfSkpKTtcbiAgICAgIHByb2R1Y3RzLnB1c2goLi4uQXJyYXkuZnJvbSh7IGxlbmd0aDogMjAgfSwgKF8sIGluZGV4KSA9PiAoe1xuICAgICAgICAuLi5wcm9kdWN0VGVtcGxhdGUsXG4gICAgICAgIGlkOiBgMDAwMDAwMDAtMDAwMC00MDAwLTgwMDAtJHtTdHJpbmcoNzAwICsgaW5kZXgpLnBhZFN0YXJ0KDEyLCAnMCcpfWAsXG4gICAgICAgIG5hbWU6IGDmjojmnYPllYblk4EgJHtpbmRleCArIDJ9YCxcbiAgICAgICAgcHJvZHVjdENvZGU6IGBBVVRILSR7U3RyaW5nKGluZGV4ICsgMikucGFkU3RhcnQoMiwgJzAnKX1gLFxuICAgICAgfSkpKTtcbiAgICAgIHNrdXMucHVzaCguLi5BcnJheS5mcm9tKHsgbGVuZ3RoOiAyMCB9LCAoXywgaW5kZXgpID0+ICh7XG4gICAgICAgIC4uLnNrdVRlbXBsYXRlLFxuICAgICAgICBpZDogYDAwMDAwMDAwLTAwMDAtNDAwMC04MDAwLSR7U3RyaW5nKDgwMCArIGluZGV4KS5wYWRTdGFydCgxMiwgJzAnKX1gLFxuICAgICAgICBuYW1lOiBg5o6I5p2DIFNLVSAke2luZGV4ICsgMn1gLFxuICAgICAgICBza3VDb2RlOiBgQVVUSC1TS1UtJHtTdHJpbmcoaW5kZXggKyAyKS5wYWRTdGFydCgyLCAnMCcpfWAsXG4gICAgICB9KSkpO1xuICAgIH1cbiAgfVxuXG4gIGNvbnN0IGFwaTogRG9tYWluQXBpID0ge1xuICAgIGdldCBzY29wZU5vdGljZSgpIHtcbiAgICAgIHJldHVybiBzY2VuYXJpbyA9PT0gJ2VtcHR5LWdyb3VwJyA/ICflvZPliY3ouqvku73mnKrliIbphY3kuJrliqHnu4TvvJrlj6/op4HmlbDmja7kuLogMOOAgicgOiAn5pWw5o2u5LuF5p2l6Ieq5b2T5YmN6Lqr5Lu96I635YeG55qE5Lia5Yqh6IyD5Zu077yM5pyq5o6I5p2D5a2X5q615LiN5Lya6KGl6b2Q44CCJztcbiAgICB9LFxuICAgIGdldCBjYXBhYmlsaXRpZXMoKSB7XG4gICAgICByZXR1cm4gYWN0b3JDYXBhYmlsaXRpZXM7XG4gICAgfSxcbiAgICBhc3luYyBsaXN0Q3VzdG9tZXJzKG9wdGlvbnMpIHtcbiAgICAgIGlmIChpc0VtcHR5U2NvcGUoKSkgcmV0dXJuIHBhZ2UoW10sIG9wdGlvbnMpO1xuICAgICAgZmFpbElmTmVlZGVkKCk7XG4gICAgICByZXR1cm4gcGFnZShmaWx0ZXJCeVN0YXR1cyhjdXN0b21lcnMsIG9wdGlvbnMpLCBvcHRpb25zKTtcbiAgICB9LFxuICAgIGFzeW5jIGdldEN1c3RvbWVyKGlkKSB7XG4gICAgICBmYWlsSWZOZWVkZWQoKTtcbiAgICAgIHJldHVybiByZXN1bHQoZmluZEJ5SWQoY3VzdG9tZXJzLCBpZCkpO1xuICAgIH0sXG4gICAgYXN5bmMgY3JlYXRlQ3VzdG9tZXIoaW5wdXQpIHtcbiAgICAgIGZhaWxJZk5lZWRlZCh0cnVlKTtcbiAgICAgIHJlcXVpcmVDYXBhYmlsaXR5KCdjdXN0b21lci5jcmVhdGUnKTtcbiAgICAgIGNvbnN0IGN1c3RvbWVyID0gbWFrZUN1c3RvbWVyKGlucHV0LCBjdXN0b21lcnMubGVuZ3RoICsgMSk7XG4gICAgICBjdXN0b21lcnMgPSBbY3VzdG9tZXIsIC4uLmN1c3RvbWVyc107XG4gICAgICByZXR1cm4gcmVzdWx0KGN1c3RvbWVyKTtcbiAgICB9LFxuICAgIGFzeW5jIHVwZGF0ZUN1c3RvbWVyKGlkLCBpbnB1dCwgZXRhZykge1xuICAgICAgZmFpbElmTmVlZGVkKHRydWUpO1xuICAgICAgcmVxdWlyZUNhcGFiaWxpdHkoJ2N1c3RvbWVyLnVwZGF0ZScpO1xuICAgICAgY29uc3QgY3VycmVudCA9IGZpbmRCeUlkKGN1c3RvbWVycywgaWQpO1xuICAgICAgYXNzZXJ0RXRhZyhjdXJyZW50LCBldGFnKTtcbiAgICAgIGN1c3RvbWVycyA9IGN1c3RvbWVycy5tYXAoKGN1c3RvbWVyKSA9PiBjdXN0b21lci5pZCA9PT0gaWQgPyB1cGRhdGVDdXN0b21lclJlY29yZChjdXN0b21lciwgaW5wdXQpIDogY3VzdG9tZXIpO1xuICAgICAgcmV0dXJuIHJlc3VsdChmaW5kQnlJZChjdXN0b21lcnMsIGlkKSk7XG4gICAgfSxcbiAgICBhc3luYyBjb21tYW5kQ3VzdG9tZXIoaWQsIGlucHV0LCBldGFnKSB7XG4gICAgICBmYWlsSWZOZWVkZWQodHJ1ZSk7XG4gICAgICBjb25zdCBjdXJyZW50ID0gZmluZEJ5SWQoY3VzdG9tZXJzLCBpZCk7XG4gICAgICBhc3NlcnRFdGFnKGN1cnJlbnQsIGV0YWcpO1xuICAgICAgY3VzdG9tZXJzID0gY3VzdG9tZXJzLm1hcCgoY3VzdG9tZXIpID0+IGN1c3RvbWVyLmlkID09PSBpZCA/IGFwcGx5Q3VzdG9tZXJDb21tYW5kKGN1c3RvbWVyLCBpbnB1dCwgYWN0b3JVc2VySWQsIGFjdG9yQ2FwYWJpbGl0aWVzKSA6IGN1c3RvbWVyKTtcbiAgICAgIHJldHVybiByZXN1bHQoZmluZEJ5SWQoY3VzdG9tZXJzLCBpZCkpO1xuICAgIH0sXG5cbiAgICBhc3luYyBsaXN0UHJvZHVjdHMob3B0aW9ucykge1xuICAgICAgaWYgKGlzRW1wdHlTY29wZSgpKSByZXR1cm4gcGFnZShbXSwgb3B0aW9ucyk7XG4gICAgICBmYWlsSWZOZWVkZWQoKTtcbiAgICAgIHJldHVybiBwYWdlKGZpbHRlckJ5U3RhdHVzKHByb2R1Y3RzLCBvcHRpb25zKSwgb3B0aW9ucyk7XG4gICAgfSxcbiAgICBhc3luYyBnZXRQcm9kdWN0KGlkKSB7XG4gICAgICBmYWlsSWZOZWVkZWQoKTtcbiAgICAgIHJldHVybiByZXN1bHQoZmluZEJ5SWQocHJvZHVjdHMsIGlkKSk7XG4gICAgfSxcbiAgICBhc3luYyBjcmVhdGVQcm9kdWN0KGlucHV0KSB7XG4gICAgICBmYWlsSWZOZWVkZWQodHJ1ZSk7XG4gICAgICByZXF1aXJlQ2FwYWJpbGl0eSgncHJvZHVjdC5jcmVhdGUnKTtcbiAgICAgIGNvbnN0IHByb2R1Y3Q6IFByb2R1Y3QgPSB7IC4uLmlucHV0LCBpZDogYDAwMDAwMDAwLTAwMDAtNDAwMC04MDAwLSR7U3RyaW5nKDUwMCArIHByb2R1Y3RzLmxlbmd0aCkucGFkU3RhcnQoMTIsICcwJyl9YCwgb3JnYW5pemF0aW9uSWQ6IE9SR19JRCwgdmVyc2lvbjogMSwgY3JlYXRlZEF0OiBub3csIHVwZGF0ZWRBdDogbm93LCBzdGF0dXM6ICdBQ1RJVkUnIH07XG4gICAgICBwcm9kdWN0cy51bnNoaWZ0KHByb2R1Y3QpO1xuICAgICAgcmV0dXJuIHJlc3VsdChwcm9kdWN0KTtcbiAgICB9LFxuICAgIGFzeW5jIHVwZGF0ZVByb2R1Y3QoaWQsIGlucHV0LCBldGFnKSB7XG4gICAgICBmYWlsSWZOZWVkZWQodHJ1ZSk7XG4gICAgICByZXF1aXJlQ2FwYWJpbGl0eSgncHJvZHVjdC51cGRhdGUnKTtcbiAgICAgIGNvbnN0IGluZGV4ID0gcHJvZHVjdHMuZmluZEluZGV4KChpdGVtKSA9PiBpdGVtLmlkID09PSBpZCk7XG4gICAgICBpZiAoaW5kZXggPCAwKSB0aHJvdyBub3RGb3VuZChpZCk7XG4gICAgICBjb25zdCBjdXJyZW50ID0gcHJvZHVjdHNbaW5kZXhdO1xuICAgICAgaWYgKCFjdXJyZW50KSB0aHJvdyBub3RGb3VuZChpZCk7XG4gICAgICBhc3NlcnRFdGFnKGN1cnJlbnQsIGV0YWcpO1xuICAgICAgY29uc3QgbmV4dCA9IHVwZGF0ZVByb2R1Y3RSZWNvcmQoY3VycmVudCwgaW5wdXQpO1xuICAgICAgcHJvZHVjdHNbaW5kZXhdID0gbmV4dDtcbiAgICAgIHJldHVybiByZXN1bHQobmV4dCk7XG4gICAgfSxcbiAgICBhc3luYyBsaXN0U2t1cyhvcHRpb25zKSB7XG4gICAgICBpZiAoaXNFbXB0eVNjb3BlKCkpIHJldHVybiBwYWdlKFtdLCBvcHRpb25zKTtcbiAgICAgIGZhaWxJZk5lZWRlZCgpO1xuICAgICAgcmV0dXJuIHBhZ2UoZmlsdGVyQnlTdGF0dXMoc2t1cywgb3B0aW9ucyksIG9wdGlvbnMpO1xuICAgIH0sXG4gICAgYXN5bmMgZ2V0U2t1KGlkKSB7XG4gICAgICBmYWlsSWZOZWVkZWQoKTtcbiAgICAgIHJldHVybiByZXN1bHQoZmluZEJ5SWQoc2t1cywgaWQpKTtcbiAgICB9LFxuICAgIGFzeW5jIGNyZWF0ZVNrdShpbnB1dCkge1xuICAgICAgZmFpbElmTmVlZGVkKHRydWUpO1xuICAgICAgcmVxdWlyZUNhcGFiaWxpdHkoJ3NrdS5jcmVhdGUnKTtcbiAgICAgIGNvbnN0IHNrdTogU2t1ID0geyAuLi5pbnB1dCwgaWQ6IGAwMDAwMDAwMC0wMDAwLTQwMDAtODAwMC0ke1N0cmluZyg2MDAgKyBza3VzLmxlbmd0aCkucGFkU3RhcnQoMTIsICcwJyl9YCwgb3JnYW5pemF0aW9uSWQ6IE9SR19JRCwgdmVyc2lvbjogMSwgY3JlYXRlZEF0OiBub3csIHVwZGF0ZWRBdDogbm93LCBiYXNlVW5pdDogaW5wdXQudW5pdCwgdHJhY2tpbmdNb2RlOiAnTk9ORScsIGxvd1N0b2NrVGhyZXNob2xkOiAnMCcsIHN0YXR1czogJ0FDVElWRScgfTtcbiAgICAgIHNrdXMudW5zaGlmdChza3UpO1xuICAgICAgcmV0dXJuIHJlc3VsdChza3UpO1xuICAgIH0sXG4gICAgYXN5bmMgdXBkYXRlU2t1KGlkLCBpbnB1dCwgZXRhZykge1xuICAgICAgZmFpbElmTmVlZGVkKHRydWUpO1xuICAgICAgcmVxdWlyZUNhcGFiaWxpdHkoJ3NrdS51cGRhdGUnKTtcbiAgICAgIGNvbnN0IGluZGV4ID0gc2t1cy5maW5kSW5kZXgoKGl0ZW0pID0+IGl0ZW0uaWQgPT09IGlkKTtcbiAgICAgIGlmIChpbmRleCA8IDApIHRocm93IG5vdEZvdW5kKGlkKTtcbiAgICAgIGNvbnN0IGN1cnJlbnQgPSBza3VzW2luZGV4XTtcbiAgICAgIGlmICghY3VycmVudCkgdGhyb3cgbm90Rm91bmQoaWQpO1xuICAgICAgYXNzZXJ0RXRhZyhjdXJyZW50LCBldGFnKTtcbiAgICAgIGNvbnN0IG5leHQgPSB1cGRhdGVTa3VSZWNvcmQoY3VycmVudCwgaW5wdXQpO1xuICAgICAgc2t1c1tpbmRleF0gPSBuZXh0O1xuICAgICAgcmV0dXJuIHJlc3VsdChuZXh0KTtcbiAgICB9LFxuXG4gICAgYXN5bmMgbGlzdE9yZGVycyhvcHRpb25zKSB7XG4gICAgICBpZiAoaXNFbXB0eVNjb3BlKCkpIHJldHVybiBwYWdlKFtdLCBvcHRpb25zKTtcbiAgICAgIGZhaWxJZk5lZWRlZCgpO1xuICAgICAgcmV0dXJuIHBhZ2UoZmlsdGVyQnlTdGF0dXMob3JkZXJzLCBvcHRpb25zKSwgb3B0aW9ucyk7XG4gICAgfSxcbiAgICBhc3luYyBnZXRPcmRlcihpZCkge1xuICAgICAgZmFpbElmTmVlZGVkKCk7XG4gICAgICByZXR1cm4gcmVzdWx0KGZpbmRCeUlkKG9yZGVycywgaWQpKTtcbiAgICB9LFxuICAgIGFzeW5jIGNyZWF0ZU9yZGVyKGlucHV0KSB7XG4gICAgICBmYWlsSWZOZWVkZWQodHJ1ZSk7XG4gICAgICByZXF1aXJlQ2FwYWJpbGl0eSgnb3JkZXIuY3JlYXRlJyk7XG4gICAgICBjb25zdCBvcmRlcjogT3JkZXIgPSB7IC4uLmlucHV0LCBpZDogYDAwMDAwMDAwLTAwMDAtNDAwMC04MDAwLSR7U3RyaW5nKDcwMCArIG9yZGVycy5sZW5ndGgpLnBhZFN0YXJ0KDEyLCAnMCcpfWAsIG9yZ2FuaXphdGlvbklkOiBPUkdfSUQsIHZlcnNpb246IDEsIGNyZWF0ZWRBdDogbm93LCB1cGRhdGVkQXQ6IG5vdywgc3RhdHVzOiAnRFJBRlQnLCB0b3RhbEFtb3VudDogJzAnLCBhbGxvd2VkVHJhbnNpdGlvbnM6IFsnQ09ORklSTScsICdDQU5DRUwnXSwgaGlzdG9yeTogW3sgYWN0aW9uOiAnQ1JFQVRFRCcsIGF0OiBub3csIHN0YXR1czogJ0RSQUZUJyB9XSB9O1xuICAgICAgb3JkZXJzLnVuc2hpZnQob3JkZXIpO1xuICAgICAgcmV0dXJuIHJlc3VsdChvcmRlcik7XG4gICAgfSxcbiAgICBhc3luYyB1cGRhdGVPcmRlcihpZCwgaW5wdXQsIGV0YWcpIHtcbiAgICAgIGZhaWxJZk5lZWRlZCh0cnVlKTtcbiAgICAgIHJlcXVpcmVDYXBhYmlsaXR5KCdvcmRlci51cGRhdGUnKTtcbiAgICAgIGNvbnN0IGluZGV4ID0gb3JkZXJzLmZpbmRJbmRleCgoaXRlbSkgPT4gaXRlbS5pZCA9PT0gaWQpO1xuICAgICAgaWYgKGluZGV4IDwgMCkgdGhyb3cgbm90Rm91bmQoaWQpO1xuICAgICAgY29uc3QgY3VycmVudCA9IG9yZGVyc1tpbmRleF07XG4gICAgICBpZiAoIWN1cnJlbnQpIHRocm93IG5vdEZvdW5kKGlkKTtcbiAgICAgIGFzc2VydEV0YWcoY3VycmVudCwgZXRhZyk7XG4gICAgICBjb25zdCBuZXh0ID0gdXBkYXRlT3JkZXJSZWNvcmQoY3VycmVudCwgaW5wdXQpO1xuICAgICAgb3JkZXJzW2luZGV4XSA9IG5leHQ7XG4gICAgICByZXR1cm4gcmVzdWx0KG5leHQpO1xuICAgIH0sXG4gICAgYXN5bmMgdHJhbnNpdGlvbk9yZGVyKGlkLCBpbnB1dCwgZXRhZykge1xuICAgICAgZmFpbElmTmVlZGVkKHRydWUpO1xuICAgICAgcmVxdWlyZUNhcGFiaWxpdHkoJ29yZGVyLnRyYW5zaXRpb24nKTtcbiAgICAgIGNvbnN0IGluZGV4ID0gb3JkZXJzLmZpbmRJbmRleCgoaXRlbSkgPT4gaXRlbS5pZCA9PT0gaWQpO1xuICAgICAgaWYgKGluZGV4IDwgMCkgdGhyb3cgbm90Rm91bmQoaWQpO1xuICAgICAgY29uc3QgY3VycmVudCA9IG9yZGVyc1tpbmRleF07XG4gICAgICBpZiAoIWN1cnJlbnQpIHRocm93IG5vdEZvdW5kKGlkKTtcbiAgICAgIGFzc2VydEV0YWcoY3VycmVudCwgZXRhZyk7XG4gICAgICBjb25zdCBhbGxvd2VkID0gY3VycmVudC5hbGxvd2VkVHJhbnNpdGlvbnMgPz8gW107XG4gICAgICBpZiAoIWFsbG93ZWQuaW5jbHVkZXMoaW5wdXQuYWN0aW9uKSkgdGhyb3cgbmV3IERvbWFpbkFwaUVycm9yKHsgcHJvYmxlbTogcHJvYmxlbSg0MDksICdPUkRFUl9UUkFOU0lUSU9OX05PVF9BTExPV0VEJywgJ+iuouWNleW9k+WJjemYtuauteS4jeWFgeiuuOatpOWKqOS9nOOAgicpIH0pO1xuICAgICAgY29uc3Qgc3RhdHVzID0gdHJhbnNpdGlvblN0YXR1cyhpbnB1dC5hY3Rpb24sIGN1cnJlbnQuc3RhdHVzKTtcbiAgICAgIGNvbnN0IG5leHQ6IE9yZGVyID0geyAuLi5jdXJyZW50LCBzdGF0dXMsIHZlcnNpb246IGN1cnJlbnQudmVyc2lvbiArIDEsIHVwZGF0ZWRBdDogbGF0ZXIsIGFsbG93ZWRUcmFuc2l0aW9uczogc3RhdHVzID09PSAnRFJBRlQnID8gWydDT05GSVJNJywgJ0NBTkNFTCddIDogc3RhdHVzID09PSAnQ09ORklSTUVEJyA/IFsnRlVMRklMTCcsICdDQU5DRUwnXSA6IFtdLCBoaXN0b3J5OiBbLi4uKGN1cnJlbnQuaGlzdG9yeSA/PyBbXSksIHsgYWN0aW9uOiBpbnB1dC5hY3Rpb24sIGF0OiBsYXRlciwgc3RhdHVzIH1dIH07XG4gICAgICBvcmRlcnNbaW5kZXhdID0gbmV4dDtcbiAgICAgIHJldHVybiByZXN1bHQobmV4dCk7XG4gICAgfSxcbiAgfTtcblxuICBPYmplY3QuZGVmaW5lUHJvcGVydHkoYXBpLCAnc2V0U2NlbmFyaW8nLCB7IHZhbHVlOiAobmV4dDogRml4dHVyZVNjZW5hcmlvKSA9PiB7IHNjZW5hcmlvID0gbmV4dDsgfSB9KTtcbiAgcmV0dXJuIGFwaTtcblxuICBmdW5jdGlvbiBpc0VtcHR5U2NvcGUoKTogYm9vbGVhbiB7XG4gICAgcmV0dXJuIHNjZW5hcmlvID09PSAnZW1wdHknIHx8IHNjZW5hcmlvID09PSAnZW1wdHktZ3JvdXAnO1xuICB9XG5cbiAgZnVuY3Rpb24gZmFpbElmTmVlZGVkKG11dGF0aW9uID0gZmFsc2UpOiB2b2lkIHtcbiAgICBpZiAoc2NlbmFyaW8gPT09ICdlbXB0eScgfHwgc2NlbmFyaW8gPT09ICdlbXB0eS1ncm91cCcpIHtcbiAgICAgIGlmICghbXV0YXRpb24pIHRocm93IG5vdEZvdW5kKCdzY29wZScpO1xuICAgICAgdGhyb3cgbmV3IERvbWFpbkFwaUVycm9yKHsgcHJvYmxlbTogcHJvYmxlbSg0MDMsICdQRVJNSVNTSU9OX0RFTklFRCcsICflvZPliY3ouqvku73mnKrojrflh4bmiafooYzmraTmk43kvZzjgIInKSB9KTtcbiAgICB9XG4gICAgaWYgKHNjZW5hcmlvID09PSAnZm9yYmlkZGVuJykgdGhyb3cgbmV3IERvbWFpbkFwaUVycm9yKHsgcHJvYmxlbTogcHJvYmxlbSg0MDMsICdQRVJNSVNTSU9OX0RFTklFRCcsICflvZPliY3ouqvku73msqHmnInorr/pl67mraTkuJrliqHojIPlm7TnmoTmnYPpmZDjgIInKSB9KTtcbiAgICBpZiAoc2NlbmFyaW8gPT09ICdvZmZsaW5lJykgdGhyb3cgbmV3IERvbWFpbkFwaUVycm9yKHsgcHJvYmxlbTogcHJvYmxlbSg1MDMsICdERVBFTkRFTkNZX1VOQVZBSUxBQkxFJywgJ+S4muWKoeacjeWKoeaaguaXtuS4jeWPr+eUqOOAgicpIH0pO1xuICAgIGlmIChzY2VuYXJpbyA9PT0gJ2Vycm9yJykgdGhyb3cgbmV3IERvbWFpbkFwaUVycm9yKHsgcHJvYmxlbTogcHJvYmxlbSg1MDAsICdJTlRFUk5BTF9FUlJPUicsICfkuJrliqHmnI3liqHov5Tlm57kuobml6Dms5XlpITnkIbnmoTplJnor6/jgIInKSB9KTtcbiAgICBpZiAobXV0YXRpb24gJiYgc2NlbmFyaW8gPT09ICdjb25mbGljdCcpIHRocm93IG5ldyBEb21haW5BcGlFcnJvcih7IHByb2JsZW06IHByb2JsZW0oNDA5LCAnVkVSU0lPTl9DT05GTElDVCcsICflhoXlrrnlt7Looqvlhbbku5bkurrmm7TmlrDvvIzor7fliLfmlrDlkI7ph43lgZrjgIInKSB9KTtcbiAgICBpZiAobXV0YXRpb24gJiYgc2NlbmFyaW8gPT09ICdwcmVjb25kaXRpb24nKSB0aHJvdyBuZXcgRG9tYWluQXBpRXJyb3IoeyBwcm9ibGVtOiBwcm9ibGVtKDQyOCwgJ1BSRUNPTkRJVElPTl9SRVFVSVJFRCcsICfmraTmk43kvZzpnIDopoHmnIDmlrDniYjmnKzmoIfor4bvvIzor7flhYjliLfmlrDjgIInKSB9KTtcbiAgfVxuXG4gIGZ1bmN0aW9uIHJlcXVpcmVDYXBhYmlsaXR5KGNhcGFiaWxpdHk6IHN0cmluZyk6IHZvaWQge1xuICAgIGlmICghYWN0b3JDYXBhYmlsaXRpZXMuaW5jbHVkZXMoY2FwYWJpbGl0eSkpIHtcbiAgICAgIHRocm93IG5ldyBEb21haW5BcGlFcnJvcih7IHByb2JsZW06IHByb2JsZW0oNDAzLCAnQ0FQQUJJTElUWV9SRVFVSVJFRCcsICflvZPliY3ouqvku73kuI3og73miafooYzmraTmk43kvZzjgIInKSB9KTtcbiAgICB9XG4gIH1cbn1cblxuZnVuY3Rpb24gcGFnZTxUPihpdGVtczogcmVhZG9ubHkgVFtdLCBvcHRpb25zOiBMaXN0T3B0aW9ucyB8IHVuZGVmaW5lZCk6IFJlc291cmNlUGFnZTxUPiB7XG4gIGNvbnN0IHBhZ2VTaXplID0gMjA7XG4gIGNvbnN0IHN0YXJ0ID0gb3B0aW9ucz8uY3Vyc29yID09PSAnZml4dHVyZS1uZXh0JyA/IHBhZ2VTaXplIDogMDtcbiAgY29uc3QgZGF0YSA9IGl0ZW1zLnNsaWNlKHN0YXJ0LCBzdGFydCArIHBhZ2VTaXplKTtcbiAgY29uc3QgaGFzTmV4dCA9IHN0YXJ0ICsgZGF0YS5sZW5ndGggPCBpdGVtcy5sZW5ndGg7XG4gIHJldHVybiB7IGRhdGEsIHBhZ2U6IHsgbmV4dEN1cnNvcjogaGFzTmV4dCA/ICdmaXh0dXJlLW5leHQnIDogbnVsbCwgaGFzTmV4dCB9IH07XG59XG5cbmZ1bmN0aW9uIGZpbHRlckJ5U3RhdHVzPFQgZXh0ZW5kcyB7IHN0YXR1czogc3RyaW5nIH0+KGl0ZW1zOiByZWFkb25seSBUW10sIG9wdGlvbnM6IExpc3RPcHRpb25zIHwgdW5kZWZpbmVkKTogcmVhZG9ubHkgVFtdIHtcbiAgY29uc3QgZmlsdGVyZWQgPSBvcHRpb25zPy5zdGF0dXMgPyBpdGVtcy5maWx0ZXIoKGl0ZW0pID0+IGl0ZW0uc3RhdHVzID09PSBvcHRpb25zLnN0YXR1cykgOiBbLi4uaXRlbXNdO1xuICBjb25zdCBzb3J0ID0gb3B0aW9ucz8uc29ydDtcbiAgaWYgKCFzb3J0KSByZXR1cm4gZmlsdGVyZWQ7XG4gIGNvbnN0IGNsYXVzZXMgPSBzb3J0LnNwbGl0KCcsJykubWFwKChjbGF1c2UpID0+ICh7XG4gICAgZGVzY2VuZGluZzogY2xhdXNlLnN0YXJ0c1dpdGgoJy0nKSxcbiAgICBrZXk6IGNsYXVzZS5zdGFydHNXaXRoKCctJykgPyBjbGF1c2Uuc2xpY2UoMSkgOiBjbGF1c2UsXG4gIH0pKTtcbiAgY29uc3Qgc29ydGVkID0gWy4uLmZpbHRlcmVkXTtcbiAgc29ydGVkLnNvcnQoKGxlZnQ6IFQsIHJpZ2h0OiBUKSA9PiB7XG4gICAgZm9yIChjb25zdCBjbGF1c2Ugb2YgY2xhdXNlcykge1xuICAgICAgY29uc3QgbGVmdFZhbHVlID0gU3RyaW5nKChsZWZ0IGFzIFJlY29yZDxzdHJpbmcsIHVua25vd24+KVtjbGF1c2Uua2V5XSA/PyAnJyk7XG4gICAgICBjb25zdCByaWdodFZhbHVlID0gU3RyaW5nKChyaWdodCBhcyBSZWNvcmQ8c3RyaW5nLCB1bmtub3duPilbY2xhdXNlLmtleV0gPz8gJycpO1xuICAgICAgaWYgKGxlZnRWYWx1ZSA9PT0gcmlnaHRWYWx1ZSkgY29udGludWU7XG4gICAgICBjb25zdCBkaXJlY3Rpb24gPSBsZWZ0VmFsdWUgPCByaWdodFZhbHVlID8gLTEgOiAxO1xuICAgICAgcmV0dXJuIGNsYXVzZS5kZXNjZW5kaW5nID8gLWRpcmVjdGlvbiA6IGRpcmVjdGlvbjtcbiAgICB9XG4gICAgcmV0dXJuIDA7XG4gIH0pO1xuICByZXR1cm4gc29ydGVkO1xufVxuXG5mdW5jdGlvbiByZXN1bHQ8VD4oZGF0YTogVCk6IFJlc291cmNlUmVzdWx0PFQ+IHtcbiAgcmV0dXJuIHsga2luZDogJ3Jlc291cmNlJywgZGF0YSwgZXRhZzogYFwidiR7KGRhdGEgYXMgeyB2ZXJzaW9uPzogbnVtYmVyIH0pLnZlcnNpb24gPz8gMX1cImAsIHJlcXVlc3RJZDogJzAwMDAwMDAwLTAwMDAtNDAwMC04MDAwLTAwMDAwMDAwMDk5OScgfTtcbn1cblxuZnVuY3Rpb24gYXNzZXJ0RXRhZyhyZXNvdXJjZTogeyB2ZXJzaW9uPzogbnVtYmVyIH0sIGV0YWc6IHN0cmluZyk6IHZvaWQge1xuICBpZiAoIWV0YWcpIHRocm93IG5ldyBEb21haW5BcGlFcnJvcih7IHByb2JsZW06IHByb2JsZW0oNDI4LCAnUFJFQ09ORElUSU9OX1JFUVVJUkVEJywgJ+atpOaTjeS9nOmcgOimgeacgOaWsOeJiOacrOagh+ivhu+8jOivt+WFiOWIt+aWsOOAgicpIH0pO1xuICBjb25zdCBleHBlY3RlZCA9IGBcInYke3Jlc291cmNlLnZlcnNpb24gPz8gMX1cImA7XG4gIGlmIChldGFnICE9PSBleHBlY3RlZCkgdGhyb3cgbmV3IERvbWFpbkFwaUVycm9yKHsgcHJvYmxlbTogcHJvYmxlbSg0MDksICdWRVJTSU9OX0NPTkZMSUNUJywgJ+WGheWuueW3suiiq+WFtuS7luS6uuabtOaWsO+8jOivt+WIt+aWsOWQjumHjeWBmuOAgicpIH0pO1xufVxuXG5mdW5jdGlvbiBmaW5kQnlJZDxUIGV4dGVuZHMgeyBpZDogc3RyaW5nIH0+KGl0ZW1zOiByZWFkb25seSBUW10sIGlkOiBzdHJpbmcpOiBUIHtcbiAgY29uc3QgaXRlbSA9IGl0ZW1zLmZpbmQoKGNhbmRpZGF0ZSkgPT4gY2FuZGlkYXRlLmlkID09PSBpZCk7XG4gIGlmICghaXRlbSkgdGhyb3cgbm90Rm91bmQoaWQpO1xuICByZXR1cm4gaXRlbTtcbn1cblxuZnVuY3Rpb24gbm90Rm91bmQoaWQ6IHN0cmluZyk6IERvbWFpbkFwaUVycm9yIHtcbiAgcmV0dXJuIG5ldyBEb21haW5BcGlFcnJvcih7IHByb2JsZW06IHByb2JsZW0oNDA0LCAnUkVTT1VSQ0VfTk9UX0ZPVU5EJywgYOayoeacieaJvuWIsOi1hOa6kCAke2lkfeOAgmApIH0pO1xufVxuXG5mdW5jdGlvbiBwcm9ibGVtKHN0YXR1czogbnVtYmVyLCBjb2RlOiBzdHJpbmcsIHRpdGxlOiBzdHJpbmcpOiB7IHR5cGU6IHN0cmluZzsgdGl0bGU6IHN0cmluZzsgc3RhdHVzOiBudW1iZXI7IGNvZGU6IHN0cmluZzsgcmV0cnlhYmxlOiBib29sZWFuIH0ge1xuICByZXR1cm4geyB0eXBlOiBgdXJuOmF1dG9mbG93OnByb2JsZW06JHtjb2RlLnRvTG93ZXJDYXNlKCl9YCwgdGl0bGUsIHN0YXR1cywgY29kZSwgcmV0cnlhYmxlOiBzdGF0dXMgPj0gNTAwIH07XG59XG5cbmZ1bmN0aW9uIG1ha2VDdXN0b21lcihpbnB1dDogQ3VzdG9tZXJDcmVhdGVJbnB1dCwgYXR0ZW1wdE5vOiBudW1iZXIpOiBDdXN0b21lciB7XG4gIHJldHVybiB7XG4gICAgLi4uaW5wdXQsXG4gICAgaWQ6IGAwMDAwMDAwMC0wMDAwLTQwMDAtODAwMC0ke1N0cmluZyg4MDAgKyBhdHRlbXB0Tm8pLnBhZFN0YXJ0KDEyLCAnMCcpfWAsXG4gICAgb3JnYW5pemF0aW9uSWQ6IE9SR19JRCxcbiAgICB2ZXJzaW9uOiAxLFxuICAgIGNyZWF0ZWRBdDogbm93LFxuICAgIHVwZGF0ZWRBdDogbm93LFxuICAgIHN0YXR1czogJ0RSQUZUJyxcbiAgICBuYW1lOiBpbnB1dC5uYW1lLFxuICAgIGNhcGFiaWxpdGllczogWydjdXN0b21lci5yZWFkJywgJ2N1c3RvbWVyLnVwZGF0ZScsICdjdXN0b21lci5zdWJtaXRBcHByb3ZhbCddLFxuICAgIGFsbG93ZWRUcmFuc2l0aW9uczogWydTVUJNSVRfQVBQUk9WQUwnXSxcbiAgfTtcbn1cblxuZnVuY3Rpb24gYXBwbHlDdXN0b21lckNvbW1hbmQoY3VzdG9tZXI6IEN1c3RvbWVyLCBpbnB1dDogQ3VzdG9tZXJDb21tYW5kSW5wdXQsIGFjdG9yVXNlcklkOiBzdHJpbmcsIGFjdG9yQ2FwYWJpbGl0aWVzOiByZWFkb25seSBzdHJpbmdbXSk6IEN1c3RvbWVyIHtcbiAgY29uc3QgcmVxdWlyZWRDYXBhYmlsaXR5OiBSZWNvcmQ8Q3VzdG9tZXJDb21tYW5kSW5wdXRbJ2FjdGlvbiddLCBzdHJpbmc+ID0ge1xuICAgIFNVQk1JVF9BUFBST1ZBTDogJ2N1c3RvbWVyLnN1Ym1pdEFwcHJvdmFsJyxcbiAgICBBUFBST1ZFOiAnY3VzdG9tZXIuYXBwcm92ZScsXG4gICAgUkVKRUNUOiAnY3VzdG9tZXIucmVqZWN0JyxcbiAgICBSRUFTU0lHTjogJ2N1c3RvbWVyLnJlYXNzaWduJyxcbiAgfTtcbiAgaWYgKCFjdXN0b21lci5hbGxvd2VkVHJhbnNpdGlvbnM/LmluY2x1ZGVzKGlucHV0LmFjdGlvbikpIHtcbiAgICB0aHJvdyBuZXcgRG9tYWluQXBpRXJyb3IoeyBwcm9ibGVtOiBwcm9ibGVtKDQwOSwgJ0NVU1RPTUVSX1RSQU5TSVRJT05fTk9UX0FMTE9XRUQnLCAn5a6i5oi35b2T5YmN54q25oCB5LiN5YWB6K645q2k5Yqo5L2c44CCJykgfSk7XG4gIH1cbiAgaWYgKCFhY3RvckNhcGFiaWxpdGllcy5pbmNsdWRlcyhyZXF1aXJlZENhcGFiaWxpdHlbaW5wdXQuYWN0aW9uXSkgfHwgIWN1c3RvbWVyLmNhcGFiaWxpdGllcz8uaW5jbHVkZXMocmVxdWlyZWRDYXBhYmlsaXR5W2lucHV0LmFjdGlvbl0pKSB7XG4gICAgdGhyb3cgbmV3IERvbWFpbkFwaUVycm9yKHsgcHJvYmxlbTogcHJvYmxlbSg0MDMsICdDQVBBQklMSVRZX1JFUVVJUkVEJywgJ+W9k+WJjei6q+S7veS4jeiDveaJp+ihjOatpOWuouaIt+WKqOS9nOOAgicpIH0pO1xuICB9XG4gIGlmICgoaW5wdXQuYWN0aW9uID09PSAnQVBQUk9WRScgfHwgaW5wdXQuYWN0aW9uID09PSAnUkVKRUNUJykgJiYgY3VzdG9tZXIub3duZXJVc2VySWQgPT09IGFjdG9yVXNlcklkKSB7XG4gICAgdGhyb3cgbmV3IERvbWFpbkFwaUVycm9yKHsgcHJvYmxlbTogcHJvYmxlbSg0MDMsICdTRUxGX0FQUFJPVkFMX05PVF9BTExPV0VEJywgJ+aPkOS6pOiAheS4jeiDveWuoeaJueiHquW3seeahOWuouaIt+OAgicpIH0pO1xuICB9XG4gIGlmIChpbnB1dC5hY3Rpb24gPT09ICdSRUpFQ1QnICYmICFpbnB1dC5yZWFzb24/LnRyaW0oKSkge1xuICAgIHRocm93IG5ldyBEb21haW5BcGlFcnJvcih7IHByb2JsZW06IHByb2JsZW0oNDIyLCAnUkVBU09OX1JFUVVJUkVEJywgJ+mps+WbnuW/hemhu+Whq+WGmeWOn+WboOOAgicpIH0pO1xuICB9XG4gIGlmIChpbnB1dC5hY3Rpb24gPT09ICdSRUFTU0lHTicgJiYgKCFpbnB1dC5hc3NpZ25lZVVzZXJJZCB8fCBpbnB1dC5hc3NpZ25lZVVzZXJJZCA9PT0gY3VzdG9tZXIub3duZXJVc2VySWQpKSB7XG4gICAgdGhyb3cgbmV3IERvbWFpbkFwaUVycm9yKHsgcHJvYmxlbTogcHJvYmxlbSg0MjIsICdBU1NJR05FRV9SRVFVSVJFRCcsICfkuqTmjqXlv4XpobvpgInmi6nkuI3lkIznmoTotJ/otKPkurrjgIInKSB9KTtcbiAgfVxuICBpZiAoaW5wdXQuYWN0aW9uID09PSAnUkVBU1NJR04nKSB7XG4gICAgcmV0dXJuIHsgLi4uY3VzdG9tZXIsIC4uLihpbnB1dC5hc3NpZ25lZVVzZXJJZCA/IHsgb3duZXJVc2VySWQ6IGlucHV0LmFzc2lnbmVlVXNlcklkIH0gOiB7fSksIHZlcnNpb246IGN1c3RvbWVyLnZlcnNpb24gKyAxLCB1cGRhdGVkQXQ6IGxhdGVyIH07XG4gIH1cbiAgaWYgKGlucHV0LmFjdGlvbiA9PT0gJ1NVQk1JVF9BUFBST1ZBTCcpIHtcbiAgICByZXR1cm4geyAuLi5jdXN0b21lciwgc3RhdHVzOiAnUEVORElOR19BUFBST1ZBTCcsIHZlcnNpb246IGN1c3RvbWVyLnZlcnNpb24gKyAxLCB1cGRhdGVkQXQ6IGxhdGVyLCBhcHByb3ZhbFN1bW1hcnk6IHsgbGF0ZXN0T3V0Y29tZTogJ1BFTkRJTkcnLCBhdHRlbXB0SWQ6IGN1c3RvbWVyLmFwcHJvdmFsU3VtbWFyeT8uYXR0ZW1wdElkID8/ICcwMDAwMDAwMC0wMDAwLTQwMDAtODAwMC0wMDAwMDAwMDA1OTknLCBhdHRlbXB0Tm86IChjdXN0b21lci5hcHByb3ZhbFN1bW1hcnk/LmF0dGVtcHRObyA/PyAwKSArIDEsIGNhblJlc3VibWl0OiBmYWxzZSB9LCBhbGxvd2VkVHJhbnNpdGlvbnM6IFsnQVBQUk9WRScsICdSRUpFQ1QnXSB9O1xuICB9XG4gIGlmIChpbnB1dC5hY3Rpb24gPT09ICdBUFBST1ZFJykge1xuICAgIHJldHVybiB7IC4uLmN1c3RvbWVyLCBzdGF0dXM6ICdBUFBST1ZFRCcsIHZlcnNpb246IGN1c3RvbWVyLnZlcnNpb24gKyAxLCB1cGRhdGVkQXQ6IGxhdGVyLCAuLi4oY3VzdG9tZXIuYXBwcm92YWxTdW1tYXJ5ID8geyBhcHByb3ZhbFN1bW1hcnk6IHsgLi4uY3VzdG9tZXIuYXBwcm92YWxTdW1tYXJ5LCBsYXRlc3RPdXRjb21lOiAnQVBQUk9WRUQnLCBjYW5SZXN1Ym1pdDogZmFsc2UgfSB9IDoge30pLCBhbGxvd2VkVHJhbnNpdGlvbnM6IFtdIH07XG4gIH1cbiAgcmV0dXJuIHsgLi4uY3VzdG9tZXIsIHN0YXR1czogJ0RSQUZUJywgdmVyc2lvbjogY3VzdG9tZXIudmVyc2lvbiArIDEsIHVwZGF0ZWRBdDogbGF0ZXIsIC4uLihjdXN0b21lci5hcHByb3ZhbFN1bW1hcnkgPyB7IGFwcHJvdmFsU3VtbWFyeTogeyAuLi5jdXN0b21lci5hcHByb3ZhbFN1bW1hcnksIGxhdGVzdE91dGNvbWU6ICdSRUpFQ1RFRCcsIC4uLihpbnB1dC5yZWFzb24gPyB7IHJlYXNvbjogaW5wdXQucmVhc29uIH0gOiB7fSksIGNhblJlc3VibWl0OiB0cnVlIH0gfSA6IHt9KSwgYWxsb3dlZFRyYW5zaXRpb25zOiBbJ1NVQk1JVF9BUFBST1ZBTCcsICdSRUFTU0lHTiddIH07XG59XG5cbmZ1bmN0aW9uIHVwZGF0ZUN1c3RvbWVyUmVjb3JkKGN1c3RvbWVyOiBDdXN0b21lciwgaW5wdXQ6IEN1c3RvbWVyVXBkYXRlSW5wdXQpOiBDdXN0b21lciB7XG4gIHJldHVybiB7XG4gICAgLi4uY3VzdG9tZXIsXG4gICAgLi4uKGlucHV0Lm5hbWUgIT09IHVuZGVmaW5lZCA/IHsgbmFtZTogaW5wdXQubmFtZSB9IDoge30pLFxuICAgIC4uLihpbnB1dC5vd25lclVzZXJJZCAhPT0gdW5kZWZpbmVkID8geyBvd25lclVzZXJJZDogaW5wdXQub3duZXJVc2VySWQgfSA6IHt9KSxcbiAgICAuLi4oaW5wdXQuYnVzaW5lc3NHcm91cElkICE9PSB1bmRlZmluZWQgPyB7IGJ1c2luZXNzR3JvdXBJZDogaW5wdXQuYnVzaW5lc3NHcm91cElkIH0gOiB7fSksXG4gICAgLi4uKGlucHV0LmNvbnRhY3RzICE9PSB1bmRlZmluZWQgPyB7IGNvbnRhY3RzOiBpbnB1dC5jb250YWN0cyB9IDoge30pLFxuICAgIHZlcnNpb246IGN1c3RvbWVyLnZlcnNpb24gKyAxLFxuICAgIHVwZGF0ZWRBdDogbGF0ZXIsXG4gIH07XG59XG5cbmZ1bmN0aW9uIHVwZGF0ZVByb2R1Y3RSZWNvcmQocHJvZHVjdDogUHJvZHVjdCwgaW5wdXQ6IFByb2R1Y3RVcGRhdGVJbnB1dCk6IFByb2R1Y3Qge1xuICByZXR1cm4ge1xuICAgIC4uLnByb2R1Y3QsXG4gICAgLi4uKGlucHV0Lm5hbWUgIT09IHVuZGVmaW5lZCA/IHsgbmFtZTogaW5wdXQubmFtZSB9IDoge30pLFxuICAgIC4uLihpbnB1dC51bml0ICE9PSB1bmRlZmluZWQgPyB7IHVuaXQ6IGlucHV0LnVuaXQgfSA6IHt9KSxcbiAgICAuLi4oaW5wdXQuZGVzY3JpcHRpb24gIT09IHVuZGVmaW5lZCA/IHsgZGVzY3JpcHRpb246IGlucHV0LmRlc2NyaXB0aW9uIH0gOiB7fSksXG4gICAgLi4uKGlucHV0LmNhdGVnb3J5SWQgIT09IHVuZGVmaW5lZCA/IHsgY2F0ZWdvcnlJZDogaW5wdXQuY2F0ZWdvcnlJZCB9IDoge30pLFxuICAgIC4uLihpbnB1dC5tZXRhZGF0YSAhPT0gdW5kZWZpbmVkID8geyBtZXRhZGF0YTogaW5wdXQubWV0YWRhdGEgfSA6IHt9KSxcbiAgICB2ZXJzaW9uOiBwcm9kdWN0LnZlcnNpb24gKyAxLFxuICAgIHVwZGF0ZWRBdDogbGF0ZXIsXG4gIH07XG59XG5cbmZ1bmN0aW9uIHVwZGF0ZVNrdVJlY29yZChza3U6IFNrdSwgaW5wdXQ6IFNrdVVwZGF0ZUlucHV0KTogU2t1IHtcbiAgcmV0dXJuIHtcbiAgICAuLi5za3UsXG4gICAgLi4uKGlucHV0Lm5hbWUgIT09IHVuZGVmaW5lZCA/IHsgbmFtZTogaW5wdXQubmFtZSB9IDoge30pLFxuICAgIC4uLihpbnB1dC51bml0ICE9PSB1bmRlZmluZWQgPyB7IHVuaXQ6IGlucHV0LnVuaXQgfSA6IHt9KSxcbiAgICAuLi4oaW5wdXQucHJpY2UgIT09IHVuZGVmaW5lZCA/IHsgcHJpY2U6IGlucHV0LnByaWNlIH0gOiB7fSksXG4gICAgLi4uKGlucHV0Lm1ldGFkYXRhICE9PSB1bmRlZmluZWQgPyB7IG1ldGFkYXRhOiBpbnB1dC5tZXRhZGF0YSB9IDoge30pLFxuICAgIHZlcnNpb246IHNrdS52ZXJzaW9uICsgMSxcbiAgICB1cGRhdGVkQXQ6IGxhdGVyLFxuICB9O1xufVxuXG5mdW5jdGlvbiB1cGRhdGVPcmRlclJlY29yZChvcmRlcjogT3JkZXIsIGlucHV0OiBPcmRlclVwZGF0ZUlucHV0KTogT3JkZXIge1xuICByZXR1cm4ge1xuICAgIC4uLm9yZGVyLFxuICAgIC4uLihpbnB1dC5zdGF0dXMgIT09IHVuZGVmaW5lZCA/IHsgc3RhdHVzOiBpbnB1dC5zdGF0dXMgfSA6IHt9KSxcbiAgICAuLi4oaW5wdXQubWV0YWRhdGEgIT09IHVuZGVmaW5lZCA/IHsgbWV0YWRhdGE6IGlucHV0Lm1ldGFkYXRhIH0gOiB7fSksXG4gICAgdmVyc2lvbjogb3JkZXIudmVyc2lvbiArIDEsXG4gICAgdXBkYXRlZEF0OiBsYXRlcixcbiAgfTtcbn1cblxuZnVuY3Rpb24gdHJhbnNpdGlvblN0YXR1cyhhY3Rpb246IHN0cmluZywgY3VycmVudDogT3JkZXJbJ3N0YXR1cyddKTogT3JkZXJbJ3N0YXR1cyddIHtcbiAgaWYgKGFjdGlvbiA9PT0gJ0NPTkZJUk0nICYmIGN1cnJlbnQgPT09ICdEUkFGVCcpIHJldHVybiAnQ09ORklSTUVEJztcbiAgaWYgKGFjdGlvbiA9PT0gJ0ZVTEZJTEwnICYmIGN1cnJlbnQgPT09ICdDT05GSVJNRUQnKSByZXR1cm4gJ0ZVTEZJTExFRCc7XG4gIGlmIChhY3Rpb24gPT09ICdDQU5DRUwnICYmIGN1cnJlbnQgIT09ICdGVUxGSUxMRUQnKSByZXR1cm4gJ0NBTkNFTExFRCc7XG4gIHJldHVybiBjdXJyZW50O1xufVxuIl0sIm1hcHBpbmdzIjoiQUFnQkEsU0FBUyxzQkFBc0I7QUFTL0IsTUFBTSxTQUFTO0FBQ2YsTUFBTSxXQUFXO0FBQ2pCLE1BQU0sY0FBYztBQUNwQixNQUFNLGNBQWM7QUFDcEIsTUFBTSx1QkFBdUI7QUFDN0IsTUFBTSxhQUFhO0FBQ25CLE1BQU0sU0FBUztBQUNmLE1BQU0sV0FBVztBQUVqQixNQUFNLE1BQU07QUFDWixNQUFNLFFBQVE7QUFFZCxTQUFTLHFCQUFxQixhQUF3QztBQUNwRSxTQUFPLGdCQUFnQixjQUNuQixDQUFDLGlCQUFpQixtQkFBbUIsbUJBQW1CLDJCQUEyQixvQkFBb0IsbUJBQW1CLHFCQUFxQixjQUFjLGdCQUFnQixnQkFBZ0Isb0JBQW9CLGdCQUFnQixrQkFBa0Isa0JBQWtCLFlBQVksY0FBYyxZQUFZLElBQzNTLENBQUMsaUJBQWlCLG1CQUFtQixtQkFBbUIsMkJBQTJCLHFCQUFxQixjQUFjLGdCQUFnQixnQkFBZ0Isb0JBQW9CLGdCQUFnQixrQkFBa0Isa0JBQWtCLFlBQVksY0FBYyxZQUFZO0FBQzFRO0FBRU8sZ0JBQVMsdUJBQXVCLFVBQW1DLENBQUMsR0FBYztBQUN2RixNQUFJLFdBQVcsUUFBUSxZQUFZO0FBQ25DLFFBQU0sY0FBYyxRQUFRLGVBQWU7QUFDM0MsUUFBTSxvQkFBb0IscUJBQXFCLFdBQVc7QUFDMUQsTUFBSSxZQUF3QjtBQUFBLElBQzFCO0FBQUEsTUFDRSxJQUFJO0FBQUEsTUFDSixNQUFNO0FBQUEsTUFDTixnQkFBZ0I7QUFBQSxNQUNoQixTQUFTO0FBQUEsTUFDVCxXQUFXO0FBQUEsTUFDWCxXQUFXO0FBQUEsTUFDWCxRQUFRO0FBQUEsTUFDUixhQUFhO0FBQUEsTUFDYixpQkFBaUI7QUFBQSxNQUNqQixVQUFVLENBQUMsRUFBRSxNQUFNLFVBQVUsT0FBTyx1QkFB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