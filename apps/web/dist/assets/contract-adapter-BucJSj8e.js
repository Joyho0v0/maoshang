const __vite__mapDeps=(i,m=__vite__mapDeps,d=(m.f||(m.f=["assets/v2-runtime-adapter-CInAwYuY.js","assets/index-CbX1ua_T.js","assets/contract-runtime-vendor-C1VOXTi9.js","assets/index-CuXwaqKL.css"])))=>i.map(i=>d[i]);
var N=Object.defineProperty;var k=(e,n,s)=>n in e?N(e,n,{enumerable:!0,configurable:!0,writable:!0,value:s}):e[n]=s;var C=(e,n,s)=>k(e,typeof n!="symbol"?n+"":n,s);import{A as x,_ as E,c as w}from"./index-CbX1ua_T.js";import{p as M}from"./contract-runtime-vendor-C1VOXTi9.js";const H=`openapi: 3.1.0
info:
  title: Autoflow CRM API
  version: 0.1.0
  description: Non-production Joint Contract v1 plus JC1-IS01 implementation supplement.
  x-contract-version: JC1-v1+JC1-IS01
servers:
  - url: /api/v1
    description: Versioned API base path; deployment host is intentionally unspecified.
security:
  - CookieSession: []
tags:
  - name: auth
  - name: commands
  - name: identity
  - name: customers
  - name: catalog
  - name: orders
  - name: inventory
  - name: payments
  - name: files
  - name: documents
  - name: operations
  - name: audit
paths:
  /auth/csrf:
    get:
      security: []
      tags: [auth]
      operationId: getCsrfToken
      responses:
        '200': { $ref: '#/components/responses/CsrfToken' }
        '400': { $ref: '#/components/responses/Problem' }
        '401': { $ref: '#/components/responses/Problem' }
        '429': { $ref: '#/components/responses/RateLimited' }
        '500': { $ref: '#/components/responses/Problem' }
        '502': { $ref: '#/components/responses/Problem' }
        '503': { $ref: '#/components/responses/Problem' }
  /auth/sessions:
    post:
      security: []
      tags: [auth]
      operationId: createSession
      x-safety: { csrf: required, idempotency: exempt, ifMatch: exempt }
      parameters: [{ $ref: '#/components/parameters/CsrfHeader' }]
      requestBody: { $ref: '#/components/requestBodies/SessionRequest' }
      responses:
        '201': { $ref: '#/components/responses/Session' }
        '400': { $ref: '#/components/responses/Problem' }
        '401': { $ref: '#/components/responses/Problem' }
        '403': { $ref: '#/components/responses/CsrfFailed' }
        '429': { $ref: '#/components/responses/RateLimited' }
        '500': { $ref: '#/components/responses/Problem' }
        '502': { $ref: '#/components/responses/Problem' }
        '503': { $ref: '#/components/responses/Problem' }
  /auth/sessions/current:
    get:
      tags: [auth]
      operationId: getCurrentSession
      responses:
        '200': { $ref: '#/components/responses/Session' }
        '400': { $ref: '#/components/responses/Problem' }
        '401': { $ref: '#/components/responses/Problem' }
        '429': { $ref: '#/components/responses/RateLimited' }
        '500': { $ref: '#/components/responses/Problem' }
        '502': { $ref: '#/components/responses/Problem' }
        '503': { $ref: '#/components/responses/Problem' }
    delete:
      tags: [auth]
      operationId: deleteCurrentSession
      x-safety: { csrf: required, idempotency: exempt, ifMatch: exempt }
      parameters: [{ $ref: '#/components/parameters/CsrfHeader' }]
      responses:
        '204': { $ref: '#/components/responses/NoContent' }
        '400': { $ref: '#/components/responses/Problem' }
        '401': { $ref: '#/components/responses/Problem' }
        '403': { $ref: '#/components/responses/CsrfFailed' }
        '429': { $ref: '#/components/responses/RateLimited' }
        '500': { $ref: '#/components/responses/Problem' }
        '502': { $ref: '#/components/responses/Problem' }
        '503': { $ref: '#/components/responses/Problem' }
  /commands/status:
    get:
      tags: [commands]
      operationId: getCommandStatus
      parameters:
        - { $ref: '#/components/parameters/IdempotencyHeader' }
        - { $ref: '#/components/parameters/CommandOperationHeader' }
      responses:
        '200': { $ref: '#/components/responses/CommandStatus' }
        '400': { $ref: '#/components/responses/Problem' }
        '401': { $ref: '#/components/responses/Problem' }
        '404': { $ref: '#/components/responses/CommandNotFound' }
        '429': { $ref: '#/components/responses/RateLimited' }
        '500': { $ref: '#/components/responses/Problem' }
        '502': { $ref: '#/components/responses/Problem' }
        '503': { $ref: '#/components/responses/Problem' }

  /users/{id}:
    get: { $ref: '#/x-operationTemplates/getUser' }
  /organizations/{id}/users:
    post:
      tags: [identity]
      operationId: createUser
      x-safety: { csrf: required, idempotency: required, ifMatch: exempt }
      parameters:
        - { $ref: '#/components/parameters/ResourceId' }
        - { $ref: '#/components/parameters/CsrfHeader' }
        - { $ref: '#/components/parameters/IdempotencyHeader' }
        - { $ref: '#/components/parameters/RequestIdHeader' }
      requestBody: { $ref: '#/components/requestBodies/UserCreateRequest' }
      responses:
        '201': { $ref: '#/components/responses/CreatedUser' }
        '202': { $ref: '#/components/responses/CommandStatusInProgress' }
        '400': { $ref: '#/components/responses/Problem' }
        '401': { $ref: '#/components/responses/Problem' }
        '403': { $ref: '#/components/responses/Forbidden' }
        '409': { $ref: '#/components/responses/Problem' }
        '428': { $ref: '#/components/responses/PreconditionRequired' }
        '429': { $ref: '#/components/responses/RateLimited' }
        '500': { $ref: '#/components/responses/Problem' }
        '502': { $ref: '#/components/responses/Problem' }
        '503': { $ref: '#/components/responses/Problem' }
  /users/{id}/role-bindings:
    put:
      tags: [identity]
      operationId: updateUserRoleBindings
      x-safety: { csrf: required, idempotency: required, ifMatch: required }
      parameters: [{ $ref: '#/components/parameters/ResourceId' }, { $ref: '#/components/parameters/CsrfHeader' }, { $ref: '#/components/parameters/IdempotencyHeader' }, { $ref: '#/components/parameters/IfMatchHeader' }]
      requestBody: { $ref: '#/components/requestBodies/RoleBindingsUpdateRequest' }
      responses: { '200': { $ref: '#/components/responses/User' }, '202': { $ref: '#/components/responses/CommandStatusInProgress' }, '403': { $ref: '#/components/responses/Forbidden' }, '409': { $ref: '#/components/responses/Problem' }, '428': { $ref: '#/components/responses/PreconditionRequired' }, '400': { $ref: '#/components/responses/Problem' }, '401': { $ref: '#/components/responses/Problem' }, '429': { $ref: '#/components/responses/RateLimited' }, '500': { $ref: '#/components/responses/Problem' }, '502': { $ref: '#/components/responses/Problem' }, '503': { $ref: '#/components/responses/Problem' } }
  /users/{id}/data-scope-grants:
    put:
      tags: [identity]
      operationId: updateUserDataScopeGrants
      x-safety: { csrf: required, idempotency: required, ifMatch: required }
      parameters: [{ $ref: '#/components/parameters/ResourceId' }, { $ref: '#/components/parameters/CsrfHeader' }, { $ref: '#/components/parameters/IdempotencyHeader' }, { $ref: '#/components/parameters/IfMatchHeader' }]
      requestBody: { $ref: '#/components/requestBodies/DataScopeUpdateRequest' }
      responses: { '200': { $ref: '#/components/responses/User' }, '202': { $ref: '#/components/responses/CommandStatusInProgress' }, '403': { $ref: '#/components/responses/Forbidden' }, '409': { $ref: '#/components/responses/Problem' }, '428': { $ref: '#/components/responses/PreconditionRequired' }, '400': { $ref: '#/components/responses/Problem' }, '401': { $ref: '#/components/responses/Problem' }, '429': { $ref: '#/components/responses/RateLimited' }, '500': { $ref: '#/components/responses/Problem' }, '502': { $ref: '#/components/responses/Problem' }, '503': { $ref: '#/components/responses/Problem' } }
  /users/{id}/disable:
    post:
      tags: [identity]
      operationId: disableUser
      x-safety: { csrf: required, idempotency: required, ifMatch: required }
      parameters: [{ $ref: '#/components/parameters/ResourceId' }, { $ref: '#/components/parameters/CsrfHeader' }, { $ref: '#/components/parameters/IdempotencyHeader' }, { $ref: '#/components/parameters/IfMatchHeader' }]
      responses: { '202': { $ref: '#/components/responses/CommandStatusInProgress' }, '403': { $ref: '#/components/responses/Forbidden' }, '409': { $ref: '#/components/responses/Problem' }, '428': { $ref: '#/components/responses/PreconditionRequired' }, '400': { $ref: '#/components/responses/Problem' }, '401': { $ref: '#/components/responses/Problem' }, '429': { $ref: '#/components/responses/RateLimited' }, '500': { $ref: '#/components/responses/Problem' }, '502': { $ref: '#/components/responses/Problem' }, '503': { $ref: '#/components/responses/Problem' } }

  /customers:
    get: { $ref: '#/x-operationTemplates/listCustomers' }
    post:
      tags: [customers]
      operationId: createCustomer
      x-safety: { csrf: required, idempotency: required, ifMatch: exempt }
      parameters: [{ $ref: '#/components/parameters/CsrfHeader' }, { $ref: '#/components/parameters/IdempotencyHeader' }, { $ref: '#/components/parameters/RequestIdHeader' }]
      requestBody: { $ref: '#/components/requestBodies/CustomerCreateRequest' }
      responses: { '201': { $ref: '#/components/responses/CreatedCustomer' }, '202': { $ref: '#/components/responses/CommandStatusInProgress' }, '403': { $ref: '#/components/responses/Forbidden' }, '409': { $ref: '#/components/responses/Problem' }, '428': { $ref: '#/components/responses/PreconditionRequired' }, '400': { $ref: '#/components/responses/Problem' }, '401': { $ref: '#/components/responses/Problem' }, '429': { $ref: '#/components/responses/RateLimited' }, '500': { $ref: '#/components/responses/Problem' }, '502': { $ref: '#/components/responses/Problem' }, '503': { $ref: '#/components/responses/Problem' } }
  /customers/{id}:
    get: { $ref: '#/x-operationTemplates/getCustomer' }
    patch:
      tags: [customers]
      operationId: updateCustomer
      x-safety: { csrf: required, idempotency: required, ifMatch: required }
      parameters: [{ $ref: '#/components/parameters/ResourceId' }, { $ref: '#/components/parameters/CsrfHeader' }, { $ref: '#/components/parameters/IdempotencyHeader' }, { $ref: '#/components/parameters/IfMatchHeader' }]
      requestBody: { $ref: '#/components/requestBodies/CustomerUpdateRequest' }
      responses: { '200': { $ref: '#/components/responses/Customer' }, '202': { $ref: '#/components/responses/CommandStatusInProgress' }, '403': { $ref: '#/components/responses/Forbidden' }, '409': { $ref: '#/components/responses/Problem' }, '428': { $ref: '#/components/responses/PreconditionRequired' }, '400': { $ref: '#/components/responses/Problem' }, '401': { $ref: '#/components/responses/Problem' }, '429': { $ref: '#/components/responses/RateLimited' }, '500': { $ref: '#/components/responses/Problem' }, '502': { $ref: '#/components/responses/Problem' }, '503': { $ref: '#/components/responses/Problem' } }
  /customers/{id}/submit-approval:
    post:
      $ref: '#/x-operationTemplates/customerCommand'
      operationId: submitCustomerApproval
  /customers/{id}/approve:
    post:
      $ref: '#/x-operationTemplates/customerCommand'
      operationId: approveCustomer
  /customers/{id}/reject:
    post:
      $ref: '#/x-operationTemplates/customerCommand'
      operationId: rejectCustomer
  /customers/{id}/reassign:
    post:
      $ref: '#/x-operationTemplates/customerCommand'
      operationId: reassignCustomer

  /products:
    get: { $ref: '#/x-operationTemplates/listProducts' }
    post:
      $ref: '#/x-operationTemplates/createProduct'
      operationId: createProduct
  /products/{id}:
    get: { $ref: '#/x-operationTemplates/getProduct' }
    patch:
      $ref: '#/x-operationTemplates/updateProduct'
      operationId: updateProduct
  /skus:
    get: { $ref: '#/x-operationTemplates/listSkus' }
    post:
      $ref: '#/x-operationTemplates/createSku'
      operationId: createSku
  /skus/{id}:
    get: { $ref: '#/x-operationTemplates/getSku' }
    patch:
      $ref: '#/x-operationTemplates/updateSku'
      operationId: updateSku

  /orders:
    get: { $ref: '#/x-operationTemplates/listOrders' }
    post:
      $ref: '#/x-operationTemplates/createOrder'
      operationId: createOrder
  /orders/{id}:
    get: { $ref: '#/x-operationTemplates/getOrder' }
    patch:
      $ref: '#/x-operationTemplates/updateOrder'
      operationId: updateOrder
  /orders/{id}/transitions:
    post:
      $ref: '#/x-operationTemplates/orderCommand'
      operationId: transitionOrder

  /inventory/balances:
    get:
      $ref: '#/x-operationTemplates/listInventoryBalances'
      operationId: listInventoryBalances
  /inventory/movements:
    get:
      $ref: '#/x-operationTemplates/listInventoryMovements'
      operationId: listInventoryMovements
  /inventory/reservations:
    get:
      $ref: '#/x-operationTemplates/listInventoryReservations'
      operationId: listInventoryReservations
    post:
      $ref: '#/x-operationTemplates/createInventoryReservation'
      operationId: createInventoryReservation
  /inventory/reservations/{id}:
    get: { $ref: '#/x-operationTemplates/getInventory' }
  /inventory/reservations/{id}/release:
    post:
      $ref: '#/x-operationTemplates/inventoryCommand'
      operationId: releaseInventoryReservation
  /inventory/observations:
    get:
      $ref: '#/x-operationTemplates/listInventoryObservations'
      operationId: listInventoryObservations
    post:
      $ref: '#/x-operationTemplates/createInventoryObservation'
      operationId: createInventoryObservation
  /inventory/operations/{id}:
    get: { $ref: '#/x-operationTemplates/getInventoryOperation' }
  /inventory/initial-receipts:
    post:
      $ref: '#/x-operationTemplates/createInventoryOperation'
      operationId: createInitialReceipt
  /inventory/receipts:
    post:
      $ref: '#/x-operationTemplates/createInventoryOperation'
      operationId: createInventoryReceipt
  /inventory/adjustments:
    post:
      $ref: '#/x-operationTemplates/createInventoryOperation'
      operationId: createInventoryAdjustment
  /inventory/issues:
    post:
      $ref: '#/x-operationTemplates/createInventoryOperation'
      operationId: issueInventory
  /inventory/operations/{operationId}/reverse:
    post:
      tags: [inventory]
      operationId: reverseInventoryOperation
      x-safety: { csrf: required, idempotency: required, ifMatch: required }
      parameters: [{ $ref: '#/components/parameters/OperationId' }, { $ref: '#/components/parameters/CsrfHeader' }, { $ref: '#/components/parameters/IdempotencyHeader' }, { $ref: '#/components/parameters/IfMatchHeader' }]
      requestBody: { $ref: '#/components/requestBodies/InventoryCommandRequest' }
      responses: { '201': { $ref: '#/components/responses/CreatedInventoryOperation' }, '202': { $ref: '#/components/responses/CommandStatusInProgress' }, '403': { $ref: '#/components/responses/Forbidden' }, '409': { $ref: '#/components/responses/Problem' }, '428': { $ref: '#/components/responses/PreconditionRequired' }, '400': { $ref: '#/components/responses/Problem' }, '401': { $ref: '#/components/responses/Problem' }, '429': { $ref: '#/components/responses/RateLimited' }, '500': { $ref: '#/components/responses/Problem' }, '502': { $ref: '#/components/responses/Problem' }, '503': { $ref: '#/components/responses/Problem' } }

  /payments:
    get: { $ref: '#/x-operationTemplates/listPayments' }
    post:
      $ref: '#/x-operationTemplates/createPayment'
      operationId: createPayment
  /payments/{id}:
    get: { $ref: '#/x-operationTemplates/getPayment' }
  /payments/{id}/proofs:
    post:
      $ref: '#/x-operationTemplates/paymentCommand'
      operationId: attachPaymentProof
  /payments/{id}/submit-review:
    post:
      $ref: '#/x-operationTemplates/paymentCommand'
      operationId: submitPaymentReview
  /payments/{id}/review:
    post:
      $ref: '#/x-operationTemplates/paymentCommand'
      operationId: reviewPayment
  /payments/{id}/reverse:
    post:
      $ref: '#/x-operationTemplates/paymentCommand'
      operationId: reversePayment

  /files/{id}:
    get: { $ref: '#/x-operationTemplates/getFile' }
  /files/upload-intents:
    post:
      $ref: '#/x-operationTemplates/createUploadIntent'
      operationId: createUploadIntent
  /files/{id}/complete:
    post:
      $ref: '#/x-operationTemplates/completeUpload'
      operationId: completeUpload
  /files/{id}/download-intents:
    post:
      tags: [files]
      operationId: createDownloadIntent
      x-safety: { csrf: required, idempotency: exempt, ifMatch: exempt }
      parameters: [{ $ref: '#/components/parameters/ResourceId' }, { $ref: '#/components/parameters/CsrfHeader' }]
      responses: { '200': { $ref: '#/components/responses/DownloadIntent' }, '403': { $ref: '#/components/responses/Forbidden' }, '404': { $ref: '#/components/responses/Problem' }, '409': { $ref: '#/components/responses/DownloadFileNotReady' }, '400': { $ref: '#/components/responses/Problem' }, '401': { $ref: '#/components/responses/Problem' }, '429': { $ref: '#/components/responses/RateLimited' }, '500': { $ref: '#/components/responses/Problem' }, '502': { $ref: '#/components/responses/Problem' }, '503': { $ref: '#/components/responses/Problem' } }

  /orders/{orderId}/documents:
    get: { $ref: '#/x-operationTemplates/listDocuments' }
    post:
      $ref: '#/x-operationTemplates/createDocument'
      operationId: createDocument
  /documents/{id}:
    get: { $ref: '#/x-operationTemplates/getDocument' }
    patch:
      $ref: '#/x-operationTemplates/updateDocument'
      operationId: updateDocument
  /documents/{id}/versions:
    post:
      $ref: '#/x-operationTemplates/documentCommand'
      operationId: createDocumentVersion
  /documents/{id}/submit:
    post:
      $ref: '#/x-operationTemplates/documentCommand'
      operationId: submitDocument
  /documents/{id}/approve:
    post:
      $ref: '#/x-operationTemplates/documentCommand'
      operationId: approveDocument
  /documents/{id}/reject:
    post:
      $ref: '#/x-operationTemplates/documentCommand'
      operationId: rejectDocument
  /documents/{id}/finalize:
    post:
      $ref: '#/x-operationTemplates/documentCommand'
      operationId: finalizeDocument
  /documents/{id}/issue:
    post:
      $ref: '#/x-operationTemplates/documentCommand'
      operationId: issueDocument
  /documents/{id}/void:
    post:
      $ref: '#/x-operationTemplates/documentCommand'
      operationId: voidDocument

  /tasks:
    get: { $ref: '#/x-operationTemplates/listTasks' }
    post:
      $ref: '#/x-operationTemplates/createTask'
      operationId: createTask
  /tasks/{id}:
    get: { $ref: '#/x-operationTemplates/getTask' }
  /tasks/{id}/complete:
    post:
      $ref: '#/x-operationTemplates/taskCommand'
      operationId: completeTask
  /audit-events:
    get: { $ref: '#/x-operationTemplates/listAudit' }

components:
  securitySchemes:
    CookieSession:
      type: apiKey
      in: cookie
      name: session_id
  parameters:
    ResourceId: { name: id, in: path, required: true, schema: { $ref: '#/components/schemas/Uuid' } }
    OperationId: { name: operationId, in: path, required: true, schema: { $ref: '#/components/schemas/Uuid' } }
    CsrfHeader: { name: X-CSRF-Token, in: header, required: true, schema: { type: string, minLength: 16, maxLength: 512 } }
    IdempotencyHeader: { name: Idempotency-Key, in: header, required: true, schema: { type: string, minLength: 1, maxLength: 128, pattern: '^[\\x21-\\x7E]+$' } }
    IfMatchHeader: { name: If-Match, in: header, required: true, schema: { type: string, pattern: '^"v[1-9][0-9]*"$' } }
    RequestIdHeader: { name: X-Request-ID, in: header, required: false, schema: { $ref: '#/components/schemas/Uuid' } }
    CommandOperationHeader: { name: X-Command-Operation, in: header, required: true, schema: { type: string, minLength: 1, maxLength: 128 } }
    PageAfter: { name: 'page[after]', in: query, required: false, schema: { type: string, minLength: 1, maxLength: 512 } }
    PageSize: { name: 'page[size]', in: query, required: false, schema: { type: integer, minimum: 1, maximum: 100, default: 20 } }
    Sort: { name: sort, in: query, required: false, schema: { type: string, minLength: 1, maxLength: 256, default: '-updatedAt,-id' } }
    Filter: { name: filter, in: query, required: false, style: form, explode: true, schema: { type: array, minItems: 1, maxItems: 20, items: { type: string, minLength: 1, maxLength: 256 } } }
    FilterStatus: { name: 'filter[status]', in: query, required: false, style: form, explode: true, schema: { type: array, minItems: 1, maxItems: 20, items: { type: string, minLength: 1, maxLength: 64 } } }
    FilterGroupId: { name: 'filter[groupId]', in: query, required: false, style: form, explode: true, schema: { type: array, minItems: 1, maxItems: 20, items: { $ref: '#/components/schemas/Uuid' } } }
    FilterOwnerUserId: { name: 'filter[ownerUserId]', in: query, required: false, style: form, explode: true, schema: { type: array, minItems: 1, maxItems: 20, items: { $ref: '#/components/schemas/Uuid' } } }
    FilterSkuId: { name: 'filter[skuId]', in: query, required: false, style: form, explode: true, schema: { type: array, minItems: 1, maxItems: 20, items: { $ref: '#/components/schemas/Uuid' } } }
    FilterLocationId: { name: 'filter[locationId]', in: query, required: false, style: form, explode: true, schema: { type: array, minItems: 1, maxItems: 20, items: { $ref: '#/components/schemas/Uuid' } } }
    FilterOrderId: { name: 'filter[orderId]', in: query, required: false, style: form, explode: true, schema: { type: array, minItems: 1, maxItems: 20, items: { $ref: '#/components/schemas/Uuid' } } }
    FilterActorUserId: { name: 'filter[actorUserId]', in: query, required: false, style: form, explode: true, schema: { type: array, minItems: 1, maxItems: 20, items: { $ref: '#/components/schemas/Uuid' } } }
    FilterAction: { name: 'filter[action]', in: query, required: false, style: form, explode: true, schema: { type: array, minItems: 1, maxItems: 20, items: { type: string, minLength: 1, maxLength: 128 } } }
    FilterResourceType: { name: 'filter[resourceType]', in: query, required: false, style: form, explode: true, schema: { type: array, minItems: 1, maxItems: 20, items: { $ref: '#/components/schemas/ResourceType' } } }
    FilterAssigneeUserId: { name: 'filter[assigneeUserId]', in: query, required: false, style: form, explode: true, schema: { type: array, minItems: 1, maxItems: 20, items: { $ref: '#/components/schemas/Uuid' } } }
  requestBodies:
    JsonObject:
      required: true
      content: { application/json: { schema: { $ref: '#/components/schemas/JsonObject' } } }
    SessionRequest:
      required: true
      content: { application/json: { schema: { $ref: '#/components/schemas/SessionRequest' } } }
    UserCreateRequest: { required: true, content: { application/json: { schema: { $ref: '#/components/schemas/UserCreateRequest' } } } }
    RoleBindingsUpdateRequest: { required: true, content: { application/json: { schema: { $ref: '#/components/schemas/RoleBindingsUpdateRequest' } } } }
    DataScopeUpdateRequest: { required: true, content: { application/json: { schema: { $ref: '#/components/schemas/DataScopeUpdateRequest' } } } }
    CustomerCreateRequest: { required: true, content: { application/json: { schema: { $ref: '#/components/schemas/CustomerCreateRequest' } } } }
    CustomerUpdateRequest: { required: true, content: { application/json: { schema: { $ref: '#/components/schemas/CustomerUpdateRequest' } } } }
    CustomerCommandRequest: { required: true, content: { application/json: { schema: { $ref: '#/components/schemas/CustomerCommandRequest' } } } }
    InventoryCommandRequest: { required: true, content: { application/json: { schema: { $ref: '#/components/schemas/InventoryCommandRequest' } } } }
    ResourceCreateRequest: { required: true, content: { application/json: { schema: { $ref: '#/components/schemas/ResourceCreateRequest' } } } }
    ResourceUpdateRequest: { required: true, content: { application/json: { schema: { $ref: '#/components/schemas/ResourceUpdateRequest' } } } }
    ResourceCommandRequest: { required: true, content: { application/json: { schema: { $ref: '#/components/schemas/ResourceCommandRequest' } } } }
    ProductCreateRequest: { required: true, content: { application/json: { schema: { $ref: '#/components/schemas/ProductCreateRequest' } } } }
    SkuCreateRequest: { required: true, content: { application/json: { schema: { $ref: '#/components/schemas/SkuCreateRequest' } } } }
    OrderCreateRequest: { required: true, content: { application/json: { schema: { $ref: '#/components/schemas/OrderCreateRequest' } } } }
    InventoryReservationCreateRequest: { required: true, content: { application/json: { schema: { $ref: '#/components/schemas/InventoryReservationCreateRequest' } } } }
    InventoryObservationCreateRequest: { required: true, content: { application/json: { schema: { $ref: '#/components/schemas/InventoryObservationCreateRequest' } } } }
    InventoryOperationCreateRequest: { required: true, content: { application/json: { schema: { $ref: '#/components/schemas/InventoryOperationCreateRequest' } } } }
    PaymentCreateRequest: { required: true, content: { application/json: { schema: { $ref: '#/components/schemas/PaymentCreateRequest' } } } }
    FileCreateRequest: { required: true, content: { application/json: { schema: { $ref: '#/components/schemas/FileCreateRequest' } } } }
    TaskCreateRequest: { required: true, content: { application/json: { schema: { $ref: '#/components/schemas/TaskCreateRequest' } } } }
    ProductUpdateRequest: { required: true, content: { application/json: { schema: { $ref: '#/components/schemas/ProductUpdateRequest' } } } }
    SkuUpdateRequest: { required: true, content: { application/json: { schema: { $ref: '#/components/schemas/SkuUpdateRequest' } } } }
    OrderUpdateRequest: { required: true, content: { application/json: { schema: { $ref: '#/components/schemas/OrderUpdateRequest' } } } }
    DocumentUpdateRequest: { required: true, content: { application/json: { schema: { $ref: '#/components/schemas/DocumentUpdateRequest' } } } }
    OrderCommandRequest: { required: true, content: { application/json: { schema: { $ref: '#/components/schemas/OrderCommandRequest' } } } }
    InventoryCommandRequestTyped: { required: true, content: { application/json: { schema: { $ref: '#/components/schemas/InventoryCommandRequestTyped' } } } }
    PaymentCommandRequest: { required: true, content: { application/json: { schema: { $ref: '#/components/schemas/PaymentCommandRequest' } } } }
    DocumentCommandRequest: { required: true, content: { application/json: { schema: { $ref: '#/components/schemas/DocumentCommandRequest' } } } }
    TaskCommandRequest: { required: true, content: { application/json: { schema: { $ref: '#/components/schemas/TaskCommandRequest' } } } }
    FileCommandRequest: { required: true, content: { application/json: { schema: { $ref: '#/components/schemas/FileCommandRequest' } } } }
    DocumentCreateRequest: { required: true, content: { application/json: { schema: { $ref: '#/components/schemas/DocumentCreateRequest' } } } }
  responses:
    Resource: { description: A typed resource envelope., headers: { X-Request-ID: { $ref: '#/components/headers/RequestId' }, ETag: { $ref: '#/components/headers/ETag' }, Location: { $ref: '#/components/headers/Location' }, Idempotent-Replay: { $ref: '#/components/headers/IdempotentReplay' } }, content: { application/json: { schema: { $ref: '#/components/schemas/Resource' } } } }
    CreatedResource: { description: A newly created typed resource envelope., headers: { X-Request-ID: { $ref: '#/components/headers/RequestId' }, ETag: { $ref: '#/components/headers/ETag' }, Location: { $ref: '#/components/headers/Location', x-required: true }, Idempotent-Replay: { $ref: '#/components/headers/IdempotentReplay' } }, content: { application/json: { schema: { $ref: '#/components/schemas/Resource' } } } }
    CreatedProduct: { description: Newly created product., headers: { X-Request-ID: { $ref: '#/components/headers/RequestId' }, ETag: { $ref: '#/components/headers/ETag' }, Location: { $ref: '#/components/headers/Location', x-required: true }, Idempotent-Replay: { $ref: '#/components/headers/IdempotentReplay' } }, content: { application/json: { schema: { $ref: '#/components/schemas/Product' } } } }
    CreatedSku: { description: Newly created SKU., headers: { X-Request-ID: { $ref: '#/components/headers/RequestId' }, ETag: { $ref: '#/components/headers/ETag' }, Location: { $ref: '#/components/headers/Location', x-required: true }, Idempotent-Replay: { $ref: '#/components/headers/IdempotentReplay' } }, content: { application/json: { schema: { $ref: '#/components/schemas/Sku' } } } }
    CreatedOrder: { description: Newly created order., headers: { X-Request-ID: { $ref: '#/components/headers/RequestId' }, ETag: { $ref: '#/components/headers/ETag' }, Location: { $ref: '#/components/headers/Location', x-required: true }, Idempotent-Replay: { $ref: '#/components/headers/IdempotentReplay' } }, content: { application/json: { schema: { $ref: '#/components/schemas/Order' } } } }
    CreatedInventoryReservation: { description: Newly created inventory reservation., headers: { X-Request-ID: { $ref: '#/components/headers/RequestId' }, ETag: { $ref: '#/components/headers/ETag' }, Location: { $ref: '#/components/headers/Location', x-required: true }, Idempotent-Replay: { $ref: '#/components/headers/IdempotentReplay' } }, content: { application/json: { schema: { $ref: '#/components/schemas/InventoryReservation' } } } }
    CreatedInventoryObservation: { description: Newly created inventory observation., headers: { X-Request-ID: { $ref: '#/components/headers/RequestId' }, ETag: { $ref: '#/components/headers/ETag' }, Location: { $ref: '#/components/headers/Location', x-required: true }, Idempotent-Replay: { $ref: '#/components/headers/IdempotentReplay' } }, content: { application/json: { schema: { $ref: '#/components/schemas/InventoryObservation' } } } }
    CreatedPayment: { description: Newly created payment., headers: { X-Request-ID: { $ref: '#/components/headers/RequestId' }, ETag: { $ref: '#/components/headers/ETag' }, Location: { $ref: '#/components/headers/Location', x-required: true }, Idempotent-Replay: { $ref: '#/components/headers/IdempotentReplay' } }, content: { application/json: { schema: { $ref: '#/components/schemas/Payment' } } } }
    CreatedFile: { description: Newly created file resource., headers: { X-Request-ID: { $ref: '#/components/headers/RequestId' }, ETag: { $ref: '#/components/headers/ETag' }, Location: { $ref: '#/components/headers/Location', x-required: true }, Idempotent-Replay: { $ref: '#/components/headers/IdempotentReplay' } }, content: { application/json: { schema: { $ref: '#/components/schemas/File' } } } }
    CreatedUploadIntent: { description: Signed upload intent., headers: { X-Request-ID: { $ref: '#/components/headers/RequestId' }, ETag: { $ref: '#/components/headers/ETag' }, Location: { $ref: '#/components/headers/Location', x-required: true }, Content-Location: { $ref: '#/components/headers/ContentLocation' }, Cache-Control: { $ref: '#/components/headers/CacheControlNoStore' }, Idempotent-Replay: { $ref: '#/components/headers/IdempotentReplay' } }, content: { application/json: { schema: { $ref: '#/components/schemas/UploadIntent' } } } }
    UploadFileTooLarge: { description: Upload declaration exceeds the file size policy., headers: { X-Request-ID: { $ref: '#/components/headers/RequestId' } }, content: { application/problem+json: { schema: { $ref: '#/components/schemas/ProblemFileTooLarge' } } } }
    UploadUnsupportedMediaType: { description: Upload media type is not accepted., headers: { X-Request-ID: { $ref: '#/components/headers/RequestId' } }, content: { application/problem+json: { schema: { $ref: '#/components/schemas/ProblemUnsupportedMediaType' } } } }
    DownloadIntent: { description: Signed download intent., headers: { X-Request-ID: { $ref: '#/components/headers/RequestId' }, Cache-Control: { $ref: '#/components/headers/CacheControlNoStore' } }, content: { application/json: { schema: { $ref: '#/components/schemas/DownloadIntent' } } } }
    DownloadFileNotReady: { description: File is not yet available for download., headers: { X-Request-ID: { $ref: '#/components/headers/RequestId' } }, content: { application/problem+json: { schema: { $ref: '#/components/schemas/ProblemFileNotReady' } } } }
    CreatedDocument: { description: Newly created document., headers: { X-Request-ID: { $ref: '#/components/headers/RequestId' }, ETag: { $ref: '#/components/headers/ETag' }, Location: { $ref: '#/components/headers/Location', x-required: true }, Idempotent-Replay: { $ref: '#/components/headers/IdempotentReplay' } }, content: { application/json: { schema: { $ref: '#/components/schemas/Document' } } } }
    CreatedTask: { description: Newly created task., headers: { X-Request-ID: { $ref: '#/components/headers/RequestId' }, ETag: { $ref: '#/components/headers/ETag' }, Location: { $ref: '#/components/headers/Location', x-required: true }, Idempotent-Replay: { $ref: '#/components/headers/IdempotentReplay' } }, content: { application/json: { schema: { $ref: '#/components/schemas/Task' } } } }
    PageResource: { description: Cursor-paginated typed resources., headers: { X-Request-ID: { $ref: '#/components/headers/RequestId' }, Cache-Control: { schema: { type: string } } }, content: { application/json: { schema: { $ref: '#/components/schemas/PageResource' } } } }
    CustomerPage: { description: Cursor-paginated customers., headers: { X-Request-ID: { $ref: '#/components/headers/RequestId' }, Cache-Control: { schema: { type: string } } }, content: { application/json: { schema: { $ref: '#/components/schemas/CustomerPage' } } } }
    ProductPage: { description: Cursor-paginated products., headers: { X-Request-ID: { $ref: '#/components/headers/RequestId' }, Cache-Control: { schema: { type: string } } }, content: { application/json: { schema: { $ref: '#/components/schemas/ProductPage' } } } }
    SkuPage: { description: Cursor-paginated SKUs., headers: { X-Request-ID: { $ref: '#/components/headers/RequestId' }, Cache-Control: { schema: { type: string } } }, content: { application/json: { schema: { $ref: '#/components/schemas/SkuPage' } } } }
    OrderPage: { description: Cursor-paginated orders., headers: { X-Request-ID: { $ref: '#/components/headers/RequestId' }, Cache-Control: { schema: { type: string } } }, content: { application/json: { schema: { $ref: '#/components/schemas/OrderPage' } } } }
    InventoryPage: { description: Cursor-paginated inventory resources., headers: { X-Request-ID: { $ref: '#/components/headers/RequestId' }, Cache-Control: { schema: { type: string } } }, content: { application/json: { schema: { $ref: '#/components/schemas/InventoryPage' } } } }
    InventoryBalancePage: { description: Cursor-paginated inventory balances., headers: { X-Request-ID: { $ref: '#/components/headers/RequestId' }, Cache-Control: { schema: { type: string } } }, content: { application/json: { schema: { $ref: '#/components/schemas/InventoryBalancePage' } } } }
    InventoryMovementPage: { description: Cursor-paginated inventory movements., headers: { X-Request-ID: { $ref: '#/components/headers/RequestId' }, Cache-Control: { schema: { type: string } } }, content: { application/json: { schema: { $ref: '#/components/schemas/InventoryMovementPage' } } } }
    InventoryReservationPage: { description: Cursor-paginated inventory reservations., headers: { X-Request-ID: { $ref: '#/components/headers/RequestId' }, Cache-Control: { schema: { type: string } } }, content: { application/json: { schema: { $ref: '#/components/schemas/InventoryReservationPage' } } } }
    InventoryObservationPage: { description: Cursor-paginated inventory observations., headers: { X-Request-ID: { $ref: '#/components/headers/RequestId' }, Cache-Control: { schema: { type: string } } }, content: { application/json: { schema: { $ref: '#/components/schemas/InventoryObservationPage' } } } }
    PaymentPage: { description: Cursor-paginated payments., headers: { X-Request-ID: { $ref: '#/components/headers/RequestId' }, Cache-Control: { schema: { type: string } } }, content: { application/json: { schema: { $ref: '#/components/schemas/PaymentPage' } } } }
    DocumentPage: { description: Cursor-paginated documents., headers: { X-Request-ID: { $ref: '#/components/headers/RequestId' }, Cache-Control: { schema: { type: string } } }, content: { application/json: { schema: { $ref: '#/components/schemas/DocumentPage' } } } }
    TaskPage: { description: Cursor-paginated tasks., headers: { X-Request-ID: { $ref: '#/components/headers/RequestId' }, Cache-Control: { schema: { type: string } } }, content: { application/json: { schema: { $ref: '#/components/schemas/TaskPage' } } } }
    AuditEventPage: { description: Cursor-paginated audit events., headers: { X-Request-ID: { $ref: '#/components/headers/RequestId' }, Cache-Control: { schema: { type: string } } }, content: { application/json: { schema: { $ref: '#/components/schemas/AuditEventPage' } } } }
    User: { description: User resource., headers: { X-Request-ID: { $ref: '#/components/headers/RequestId' }, ETag: { $ref: '#/components/headers/ETag' }, Idempotent-Replay: { $ref: '#/components/headers/IdempotentReplay' } }, content: { application/json: { schema: { $ref: '#/components/schemas/User' } } } }
    CreatedUser: { description: Newly created user resource., headers: { X-Request-ID: { $ref: '#/components/headers/RequestId' }, ETag: { $ref: '#/components/headers/ETag' }, Location: { $ref: '#/components/headers/Location', x-required: true }, Idempotent-Replay: { $ref: '#/components/headers/IdempotentReplay' } }, content: { application/json: { schema: { $ref: '#/components/schemas/User' } } } }
    Product: { description: Product resource., headers: { X-Request-ID: { $ref: '#/components/headers/RequestId' }, ETag: { $ref: '#/components/headers/ETag' }, Idempotent-Replay: { $ref: '#/components/headers/IdempotentReplay' } }, content: { application/json: { schema: { $ref: '#/components/schemas/Product' } } } }
    Sku: { description: SKU resource., headers: { X-Request-ID: { $ref: '#/components/headers/RequestId' }, ETag: { $ref: '#/components/headers/ETag' }, Idempotent-Replay: { $ref: '#/components/headers/IdempotentReplay' } }, content: { application/json: { schema: { $ref: '#/components/schemas/Sku' } } } }
    Order: { description: Order resource., headers: { X-Request-ID: { $ref: '#/components/headers/RequestId' }, ETag: { $ref: '#/components/headers/ETag' }, Idempotent-Replay: { $ref: '#/components/headers/IdempotentReplay' } }, content: { application/json: { schema: { $ref: '#/components/schemas/Order' } } } }
    InventoryReservation: { description: Inventory reservation resource., headers: { X-Request-ID: { $ref: '#/components/headers/RequestId' }, ETag: { $ref: '#/components/headers/ETag' }, Idempotent-Replay: { $ref: '#/components/headers/IdempotentReplay' } }, content: { application/json: { schema: { $ref: '#/components/schemas/InventoryReservation' } } } }
    Payment: { description: Payment resource., headers: { X-Request-ID: { $ref: '#/components/headers/RequestId' }, ETag: { $ref: '#/components/headers/ETag' }, Idempotent-Replay: { $ref: '#/components/headers/IdempotentReplay' } }, content: { application/json: { schema: { $ref: '#/components/schemas/Payment' } } } }
    File: { description: File resource., headers: { X-Request-ID: { $ref: '#/components/headers/RequestId' }, ETag: { $ref: '#/components/headers/ETag' }, Idempotent-Replay: { $ref: '#/components/headers/IdempotentReplay' } }, content: { application/json: { schema: { $ref: '#/components/schemas/File' } } } }
    Document: { description: Document resource., headers: { X-Request-ID: { $ref: '#/components/headers/RequestId' }, ETag: { $ref: '#/components/headers/ETag' }, Idempotent-Replay: { $ref: '#/components/headers/IdempotentReplay' } }, content: { application/json: { schema: { $ref: '#/components/schemas/Document' } } } }
    Task: { description: Task resource., headers: { X-Request-ID: { $ref: '#/components/headers/RequestId' }, ETag: { $ref: '#/components/headers/ETag' }, Idempotent-Replay: { $ref: '#/components/headers/IdempotentReplay' } }, content: { application/json: { schema: { $ref: '#/components/schemas/Task' } } } }
    Customer: { description: Customer resource., headers: { X-Request-ID: { $ref: '#/components/headers/RequestId' }, ETag: { $ref: '#/components/headers/ETag' }, Idempotent-Replay: { $ref: '#/components/headers/IdempotentReplay' } }, content: { application/json: { schema: { $ref: '#/components/schemas/Customer' } } } }
    CreatedCustomer: { description: Newly created customer resource., headers: { X-Request-ID: { $ref: '#/components/headers/RequestId' }, ETag: { $ref: '#/components/headers/ETag' }, Location: { $ref: '#/components/headers/Location', x-required: true }, Idempotent-Replay: { $ref: '#/components/headers/IdempotentReplay' } }, content: { application/json: { schema: { $ref: '#/components/schemas/Customer' } } } }
    Session: { description: Session resource., headers: { X-Request-ID: { $ref: '#/components/headers/RequestId' }, Cache-Control: { schema: { type: string, const: no-store }, x-required: true } }, content: { application/json: { schema: { $ref: '#/components/schemas/Session' } } } }
    CsrfToken: { description: Session-bound CSRF token., headers: { X-Request-ID: { $ref: '#/components/headers/RequestId' }, Cache-Control: { schema: { type: string, const: no-store }, x-required: true } }, content: { application/json: { schema: { $ref: '#/components/schemas/CsrfToken' } } } }
    CommandStatus:
      description: Authoritative terminal/current command state.
      headers: { X-Request-ID: { $ref: '#/components/headers/RequestId' }, Retry-After: { schema: { type: string } }, Cache-Control: { schema: { type: string, const: no-store }, x-required: true }, Idempotent-Replay: { $ref: '#/components/headers/IdempotentReplay' }, Content-Location: { $ref: '#/components/headers/ContentLocation' } }
      content:
        application/json:
          schema: { $ref: '#/components/schemas/CommandStatus' }
          examples:
            InProgress: { $ref: '#/components/examples/InProgress' }
            RecoveryRequired: { $ref: '#/components/examples/RecoveryRequired' }
    CommandStatusInProgress:
      description: Command accepted and still in progress.
      headers: { X-Request-ID: { $ref: '#/components/headers/RequestId' }, Retry-After: { schema: { type: string }, x-required: true }, Cache-Control: { schema: { type: string, const: no-store }, x-required: true }, Content-Location: { $ref: '#/components/headers/ContentLocation', x-required: true } }
      content:
        application/json:
          schema: { $ref: '#/components/schemas/CommandStatusInProgress' }
          examples:
            InProgress: { $ref: '#/components/examples/InProgress' }
    InventoryOperation: { description: Inventory operation resource., headers: { X-Request-ID: { $ref: '#/components/headers/RequestId' }, ETag: { $ref: '#/components/headers/ETag' }, Idempotent-Replay: { $ref: '#/components/headers/IdempotentReplay' } }, content: { application/json: { schema: { $ref: '#/components/schemas/InventoryOperation' } } } }
    CreatedInventoryOperation: { description: Newly created inventory operation resource., headers: { X-Request-ID: { $ref: '#/components/headers/RequestId' }, ETag: { $ref: '#/components/headers/ETag' }, Location: { $ref: '#/components/headers/Location', x-required: true }, Idempotent-Replay: { $ref: '#/components/headers/IdempotentReplay' } }, content: { application/json: { schema: { $ref: '#/components/schemas/InventoryOperation' } } } }
    Problem:
      description: RFC 9457 problem response.
      headers: { X-Request-ID: { $ref: '#/components/headers/RequestId' } }
      content:
        application/problem+json:
          schema: { $ref: '#/components/schemas/Problem' }
          examples:
            KeyReused: { $ref: '#/components/examples/KeyReused' }
            InventoryInsufficient: { $ref: '#/components/examples/InventoryInsufficient' }
            OperationAlreadyReversed: { $ref: '#/components/examples/OperationAlreadyReversed' }
            ReversalInvariant: { $ref: '#/components/examples/ReversalInvariant' }
            CustomerApprovalConflict: { $ref: '#/components/examples/CustomerApprovalConflict' }
    NoContent:
      description: Successful response without a representation.
      headers: { X-Request-ID: { $ref: '#/components/headers/RequestId' } }
    Forbidden:
      description: CSRF or permission denied.
      headers: { X-Request-ID: { $ref: '#/components/headers/RequestId' } }
      content: { application/problem+json: { schema: { $ref: '#/components/schemas/Problem' } } }
    RateLimited:
      description: Request rate limit exceeded.
      headers:
        X-Request-ID: { $ref: '#/components/headers/RequestId' }
        Retry-After: { schema: { type: string, pattern: '^[1-9][0-9]*$' }, x-required: true }
      content: { application/problem+json: { schema: { $ref: '#/components/schemas/Problem' } } }
    CsrfFailed:
      description: CSRF is missing or invalid before side effects.
      headers: { X-Request-ID: { $ref: '#/components/headers/RequestId' } }
      content: { application/problem+json: { schema: { $ref: '#/components/schemas/CsrfFailedProblem' }, examples: { CsrfFailed: { $ref: '#/components/examples/CsrfFailed' } } } }
    PreconditionRequired:
      description: A required If-Match or Idempotency-Key header is missing.
      headers: { X-Request-ID: { $ref: '#/components/headers/RequestId' } }
      content: { application/problem+json: { schema: { $ref: '#/components/schemas/PreconditionRequiredProblem' } } }
    CommandNotFound:
      description: Command is not visible to this actor.
      headers: { X-Request-ID: { $ref: '#/components/headers/RequestId' } }
      content: { application/problem+json: { schema: { $ref: '#/components/schemas/CommandNotFoundProblem' }, examples: { CommandNotFound: { $ref: '#/components/examples/CommandNotFound' } } } }
  headers:
    RequestId: { description: Correlation identifier., schema: { $ref: '#/components/schemas/Uuid' }, x-required: true }
    ETag: { description: Strong aggregate version tag., schema: { type: string, pattern: '^"v[1-9][0-9]*"$' }, x-required: true }
    Location: { description: Created resource location., schema: { $ref: '#/components/schemas/Href' } }
    ContentLocation: { description: Command status location., schema: { $ref: '#/components/schemas/Href' } }
    IdempotentReplay: { description: Indicates a terminal result replay., schema: { type: string, enum: ['true'] } }
    CacheControlNoStore: { description: Intent responses must not be cached., schema: { type: string, const: no-store }, x-required: true }
  examples:
    InProgress: { value: { commandId: f8b6e3a9-3a0a-4c1c-b3e3-5d65d08c17e2, operationId: reviewPayment, state: IN_PROGRESS, startedAt: '2026-10-28T05:00:00Z', completedAt: null, expiresAt: '2026-10-29T05:00:00Z', retryAfterMs: 1000, httpStatus: null, resource: null, resultHref: null, problem: null } }
    RecoveryRequired: { value: { commandId: f8b6e3a9-3a0a-4c1c-b3e3-5d65d08c17e2, operationId: reviewPayment, state: RECOVERY_REQUIRED, startedAt: '2026-10-28T05:00:00Z', completedAt: null, expiresAt: '2026-10-29T05:00:00Z', retryAfterMs: 0, httpStatus: null, resource: null, resultHref: null, problem: null } }
    CommandNotFound: { value: { type: 'urn:autoflow:problem:command-not-found', title: Command not found, status: 404, code: COMMAND_NOT_FOUND, requestId: f8b6e3a9-3a0a-4c1c-b3e3-5d65d08c17e2, retryable: false } }
    KeyReused: { value: { type: 'urn:autoflow:problem:idempotency-key-reused', title: Idempotency key reused, status: 409, code: IDEMPOTENCY_KEY_REUSED, requestId: f8b6e3a9-3a0a-4c1c-b3e3-5d65d08c17e2, retryable: false, meta: { operationId: createCustomer, commandStatusHref: /api/v1/commands/status } } }
    CsrfFailed: { value: { type: 'urn:autoflow:problem:csrf-failed', title: CSRF failed, status: 403, code: CSRF_FAILED, requestId: f8b6e3a9-3a0a-4c1c-b3e3-5d65d08c17e2, retryable: true, meta: { refreshHref: /api/v1/auth/csrf } } }
    InventoryInsufficient: { value: { type: 'urn:autoflow:problem:inventory-insufficient', title: Inventory insufficient, status: 409, code: INVENTORY_INSUFFICIENT, requestId: f8b6e3a9-3a0a-4c1c-b3e3-5d65d08c17e2, retryable: false, meta: { shortages: [{ skuId: 2f6a6a3d-90e4-4ff8-b0f3-8a8225e7f019, requested: '3', available: '1', unit: PCS }] } } }
    OperationAlreadyReversed: { value: { type: 'urn:autoflow:problem:operation-already-reversed', title: Operation already reversed, status: 409, code: OPERATION_ALREADY_REVERSED, requestId: f8b6e3a9-3a0a-4c1c-b3e3-5d65d08c17e2, retryable: false, meta: { operationId: f8b6e3a9-3a0a-4c1c-b3e3-5d65d08c17e2, reversalOperationId: f8b6e3a9-3a0a-4c1c-b3e3-5d65d08c17e2, reversalHref: /api/v1/inventory/operations/f8b6e3a9-3a0a-4c1c-b3e3-5d65d08c17e2 } } }
    ReversalInvariant: { value: { type: 'urn:autoflow:problem:reversal-would-violate-invariant', title: Reversal would violate invariant, status: 409, code: REVERSAL_WOULD_VIOLATE_INVARIANT, requestId: f8b6e3a9-3a0a-4c1c-b3e3-5d65d08c17e2, retryable: false, meta: { violations: [{ skuId: 2f6a6a3d-90e4-4ff8-b0f3-8a8225e7f019, locationId: 2f6a6a3d-90e4-4ff8-b0f3-8a8225e7f019, onHand: '1', reserved: '1', delta: '-3', unit: PCS }] } } }
    CustomerApprovalConflict: { value: { type: 'urn:autoflow:problem:customer-approval-state-conflict', title: Customer approval state conflict, status: 409, code: CUSTOMER_APPROVAL_STATE_CONFLICT, requestId: f8b6e3a9-3a0a-4c1c-b3e3-5d65d08c17e2, retryable: false, meta: { customerId: f8b6e3a9-3a0a-4ff8-b0f3-8a8225e7f019, currentCustomerStatus: APPROVED, currentVersion: 3 } } }
  schemas:
    Uuid: { type: string, format: uuid }
    DecimalString: { type: string, pattern: '^-?\\d+(\\.\\d+)?$' }
    JsonObject: { type: object, additionalProperties: true, description: Nested extension object only; never used as a top-level request or response DTO. }
    ResourceType: { type: string, enum: [USER, ORGANIZATION, CUSTOMER, PRODUCT, SKU, ORDER, PAYMENT, FILE, DOCUMENT, TASK, INVENTORY_OPERATION, INVENTORY_RESERVATION, INVENTORY_OBSERVATION] }
    ResourcePayload:
      type: object
      required: [resourceType]
      properties:
        resourceType: { $ref: '#/components/schemas/ResourceType' }
        name: { type: string, minLength: 1, maxLength: 256 }
        description: { type: string, maxLength: 2048 }
        status: { type: string, maxLength: 64 }
        lines: { type: array, maxItems: 1000, items: { $ref: '#/components/schemas/JsonObject' } }
        metadata: { type: object, additionalProperties: true }
      additionalProperties: true
    ResourceCreateRequest:
      type: object
      required: [resourceType, name]
      properties: { resourceType: { $ref: '#/components/schemas/ResourceType' }, name: { type: string, minLength: 1, maxLength: 256 }, description: { type: string, maxLength: 2048 }, metadata: { type: object, additionalProperties: true } }
      additionalProperties: false
    ResourceUpdateRequest:
      type: object
      minProperties: 1
      properties: { name: { type: string, minLength: 1, maxLength: 256 }, description: { type: string, maxLength: 2048 }, status: { type: string, maxLength: 64 }, metadata: { type: object, additionalProperties: true } }
      additionalProperties: false
    ResourceCommandRequest:
      type: object
      required: [action]
      properties: { action: { type: string, minLength: 1, maxLength: 128 }, reason: { type: string, maxLength: 2048 }, metadata: { type: object, additionalProperties: true } }
      additionalProperties: false
    ProductCreateRequest:
      type: object
      required: [name, productCode, unit]
      properties: { name: { type: string, minLength: 1, maxLength: 256 }, productCode: { type: string, minLength: 1, maxLength: 64 }, unit: { type: string, minLength: 1, maxLength: 32 }, description: { type: string, maxLength: 2048 }, categoryId: { $ref: '#/components/schemas/Uuid' }, metadata: { type: object, additionalProperties: true } }
      additionalProperties: false
    SkuCreateRequest:
      type: object
      required: [productId, skuCode, name, unit]
      properties: { productId: { $ref: '#/components/schemas/Uuid' }, skuCode: { type: string, minLength: 1, maxLength: 64 }, name: { type: string, minLength: 1, maxLength: 256 }, unit: { type: string, minLength: 1, maxLength: 32 }, price: { $ref: '#/components/schemas/DecimalString' }, metadata: { type: object, additionalProperties: true } }
      additionalProperties: false
    OrderCreateRequest:
      type: object
      required: [customerId, orderNo, lines, currency]
      properties: { customerId: { $ref: '#/components/schemas/Uuid' }, orderNo: { type: string, minLength: 1, maxLength: 64 }, currency: { type: string, pattern: '^[A-Z]{3}$' }, lines: { type: array, minItems: 1, maxItems: 1000, items: { type: object, required: [skuId, quantity, unitPrice], properties: { skuId: { $ref: '#/components/schemas/Uuid' }, quantity: { $ref: '#/components/schemas/DecimalString' }, unitPrice: { $ref: '#/components/schemas/DecimalString' } }, additionalProperties: false } }, metadata: { type: object, additionalProperties: true } }
      additionalProperties: false
    InventoryReservationCreateRequest:
      type: object
      required: [skuId, quantity, unit]
      properties: { skuId: { $ref: '#/components/schemas/Uuid' }, quantity: { $ref: '#/components/schemas/DecimalString' }, unit: { type: string, minLength: 1, maxLength: 32 }, warehouseId: { $ref: '#/components/schemas/Uuid' } }
      additionalProperties: false
    InventoryObservationCreateRequest:
      type: object
      required: [skuId, observedQuantity, unit]
      properties: { skuId: { $ref: '#/components/schemas/Uuid' }, observedQuantity: { $ref: '#/components/schemas/DecimalString' }, unit: { type: string, minLength: 1, maxLength: 32 }, locationId: { $ref: '#/components/schemas/Uuid' } }
      additionalProperties: false
    InventoryOperationCreateRequest:
      type: object
      required: [operationType, lines]
      properties: { operationType: { type: string, enum: [INITIAL_RECEIPT, RECEIPT, ADJUSTMENT, ISSUE] }, lines: { type: array, minItems: 1, maxItems: 1000, items: { type: object, required: [skuId, quantity], properties: { skuId: { $ref: '#/components/schemas/Uuid' }, quantity: { $ref: '#/components/schemas/DecimalString' }, unit: { type: string, minLength: 1, maxLength: 32 }, locationId: { $ref: '#/components/schemas/Uuid' } }, additionalProperties: false } }, reason: { type: string, maxLength: 2048 } }
      additionalProperties: false
    PaymentCreateRequest:
      type: object
      required: [orderId, amount, currency, method]
      properties: { orderId: { $ref: '#/components/schemas/Uuid' }, amount: { $ref: '#/components/schemas/DecimalString' }, currency: { type: string, pattern: '^[A-Z]{3}$' }, method: { type: string, enum: [BANK_TRANSFER, CASH, CARD, OTHER] }, metadata: { type: object, additionalProperties: true } }
      additionalProperties: false
    FileCreateRequest:
      type: object
      required: [fileName, contentType, sizeBytes]
      properties: { fileName: { type: string, minLength: 1, maxLength: 256 }, contentType: { type: string, minLength: 1, maxLength: 256 }, sizeBytes: { type: integer, minimum: 1 }, checksum: { type: string, minLength: 1, maxLength: 256 }, metadata: { type: object, additionalProperties: true } }
      additionalProperties: false
    TaskCreateRequest:
      type: object
      required: [title, taskType]
      properties: { title: { type: string, minLength: 1, maxLength: 256 }, taskType: { type: string, minLength: 1, maxLength: 128 }, assigneeUserId: { $ref: '#/components/schemas/Uuid' }, dueAt: { type: string, format: date-time }, metadata: { type: object, additionalProperties: true } }
      additionalProperties: false
    ProductUpdateRequest: { type: object, minProperties: 1, properties: { name: { type: string, minLength: 1, maxLength: 256 }, unit: { type: string, minLength: 1, maxLength: 32 }, description: { type: string, maxLength: 2048 }, categoryId: { $ref: '#/components/schemas/Uuid' }, metadata: { type: object, additionalProperties: true } }, additionalProperties: false }
    SkuUpdateRequest: { type: object, minProperties: 1, properties: { name: { type: string, minLength: 1, maxLength: 256 }, unit: { type: string, minLength: 1, maxLength: 32 }, price: { $ref: '#/components/schemas/DecimalString' }, metadata: { type: object, additionalProperties: true } }, additionalProperties: false }
    OrderUpdateRequest: { type: object, minProperties: 1, properties: { status: { type: string, enum: [DRAFT, CONFIRMED, FULFILLED, CANCELLED] }, metadata: { type: object, additionalProperties: true } }, additionalProperties: false }
    DocumentUpdateRequest: { $ref: '#/components/schemas/ResourceUpdateRequest' }
    OrderCommandRequest: { $ref: '#/components/schemas/ResourceCommandRequest' }
    InventoryCommandRequestTyped: { $ref: '#/components/schemas/ResourceCommandRequest' }
    PaymentCommandRequest: { $ref: '#/components/schemas/ResourceCommandRequest' }
    DocumentCommandRequest: { $ref: '#/components/schemas/ResourceCommandRequest' }
    TaskCommandRequest: { $ref: '#/components/schemas/ResourceCommandRequest' }
    FileCommandRequest: { $ref: '#/components/schemas/ResourceCommandRequest' }
    UserCreateRequest:
      type: object
      required: [username, role]
      properties: { username: { type: string, minLength: 1, maxLength: 320 }, role: { type: string, minLength: 1, maxLength: 128 }, organizationId: { $ref: '#/components/schemas/Uuid' } }
      additionalProperties: false
    RoleBindingsUpdateRequest:
      type: object
      required: [bindings]
      properties: { bindings: { type: array, minItems: 1, maxItems: 100, items: { type: string, minLength: 1, maxLength: 128 } } }
      additionalProperties: false
    DataScopeUpdateRequest:
      type: object
      required: [grants]
      properties: { grants: { type: array, maxItems: 100, items: { type: object, required: [scope], properties: { scope: { type: string, minLength: 1, maxLength: 256 } }, additionalProperties: false } } }
      additionalProperties: false
    CustomerCreateRequest:
      type: object
      required: [name, ownerUserId]
      properties: { name: { type: string, minLength: 1, maxLength: 256 }, ownerUserId: { $ref: '#/components/schemas/Uuid' }, businessGroupId: { $ref: '#/components/schemas/Uuid' }, contacts: { type: array, maxItems: 100, items: { $ref: '#/components/schemas/JsonObject' } } }
      additionalProperties: false
    CustomerUpdateRequest:
      type: object
      minProperties: 1
      properties: { name: { type: string, minLength: 1, maxLength: 256 }, ownerUserId: { $ref: '#/components/schemas/Uuid' }, businessGroupId: { $ref: '#/components/schemas/Uuid' }, contacts: { type: array, maxItems: 100, items: { $ref: '#/components/schemas/JsonObject' } } }
      additionalProperties: false
    CustomerCommandRequest:
      type: object
      required: [action]
      properties: { action: { type: string, enum: [SUBMIT_APPROVAL, APPROVE, REJECT, REASSIGN] }, reason: { type: string, maxLength: 2048 }, assigneeUserId: { $ref: '#/components/schemas/Uuid' } }
      additionalProperties: false
    InventoryCommandRequest:
      type: object
      required: [operationType, lines]
      properties: { operationType: { type: string, enum: [INITIAL_RECEIPT, RECEIPT, ADJUSTMENT, ISSUE, REVERSAL] }, lines: { type: array, minItems: 1, maxItems: 1000, items: { type: object, required: [skuId, quantity], properties: { skuId: { $ref: '#/components/schemas/Uuid' }, quantity: { $ref: '#/components/schemas/DecimalString' }, unit: { type: string, minLength: 1, maxLength: 32 } }, additionalProperties: false } } }
      additionalProperties: false
    DocumentCreateRequest:
      type: object
      required: [title, documentType]
      properties: { title: { type: string, minLength: 1, maxLength: 256 }, documentType: { type: string, minLength: 1, maxLength: 128 }, fileId: { $ref: '#/components/schemas/Uuid' }, metadata: { type: object, additionalProperties: true } }
      additionalProperties: false
    PageMeta:
      type: object
      required: [nextCursor, hasNext]
      properties: { nextCursor: { type: [string, 'null'], minLength: 1 }, hasNext: { type: boolean } }
      additionalProperties: true
    PageResource:
      type: object
      required: [data, page]
      properties: { data: { type: array, maxItems: 100, items: { $ref: '#/components/schemas/Resource' } }, page: { $ref: '#/components/schemas/PageMeta' } }
      additionalProperties: true
    DomainResource:
      type: object
      required: [id, organizationId, version, createdAt, updatedAt]
      properties: { id: { $ref: '#/components/schemas/Uuid' }, organizationId: { $ref: '#/components/schemas/Uuid' }, version: { type: integer, minimum: 1 }, createdAt: { type: string, format: date-time }, updatedAt: { type: string, format: date-time }, name: { type: string, minLength: 1, maxLength: 256 }, status: { type: string, minLength: 1, maxLength: 64 }, metadata: { type: object, additionalProperties: true } }
      additionalProperties: true
    Product:
      type: object
      required: [id, organizationId, version, createdAt, updatedAt, name, productCode, unit, status]
      properties: { id: { $ref: '#/components/schemas/Uuid' }, organizationId: { $ref: '#/components/schemas/Uuid' }, version: { type: integer, minimum: 1 }, createdAt: { type: string, format: date-time }, updatedAt: { type: string, format: date-time }, name: { type: string, minLength: 1, maxLength: 256 }, productCode: { type: string, minLength: 1, maxLength: 64 }, unit: { type: string, minLength: 1, maxLength: 32 }, categoryId: { $ref: '#/components/schemas/Uuid' }, description: { type: string, maxLength: 2048 }, status: { type: string, enum: [ACTIVE, INACTIVE] }, metadata: { type: object, additionalProperties: true } }
      additionalProperties: true
    Sku:
      type: object
      required: [id, organizationId, version, createdAt, updatedAt, productId, skuCode, name, unit, trackingMode, baseUnit, lowStockThreshold, status]
      properties: { id: { $ref: '#/components/schemas/Uuid' }, organizationId: { $ref: '#/components/schemas/Uuid' }, version: { type: integer, minimum: 1 }, createdAt: { type: string, format: date-time }, updatedAt: { type: string, format: date-time }, productId: { $ref: '#/components/schemas/Uuid' }, skuCode: { type: string, minLength: 1, maxLength: 64 }, name: { type: string, minLength: 1, maxLength: 256 }, unit: { type: string, minLength: 1, maxLength: 32 }, baseUnit: { type: string, minLength: 1, maxLength: 32 }, trackingMode: { type: string, enum: [NONE, LOT, SERIAL] }, lowStockThreshold: { $ref: '#/components/schemas/DecimalString' }, price: { $ref: '#/components/schemas/DecimalString' }, status: { type: string, enum: [ACTIVE, INACTIVE] }, metadata: { type: object, additionalProperties: true } }
      additionalProperties: true
    Order:
      type: object
      required: [id, organizationId, version, createdAt, updatedAt, customerId, orderNo, currency, status, lines, totalAmount]
      properties: { id: { $ref: '#/components/schemas/Uuid' }, organizationId: { $ref: '#/components/schemas/Uuid' }, version: { type: integer, minimum: 1 }, createdAt: { type: string, format: date-time }, updatedAt: { type: string, format: date-time }, customerId: { $ref: '#/components/schemas/Uuid' }, orderNo: { type: string, minLength: 1, maxLength: 64 }, currency: { type: string, pattern: '^[A-Z]{3}$' }, status: { type: string, enum: [DRAFT, CONFIRMED, FULFILLED, CANCELLED] }, lines: { type: array, items: { type: object, required: [skuId, quantity, unitPrice], properties: { skuId: { $ref: '#/components/schemas/Uuid' }, quantity: { $ref: '#/components/schemas/DecimalString' }, unitPrice: { $ref: '#/components/schemas/DecimalString' } }, additionalProperties: false } }, totalAmount: { $ref: '#/components/schemas/DecimalString' }, metadata: { type: object, additionalProperties: true } }
      additionalProperties: true
    Payment:
      type: object
      required: [id, organizationId, version, createdAt, updatedAt, orderId, amount, currency, method, status]
      properties: { id: { $ref: '#/components/schemas/Uuid' }, organizationId: { $ref: '#/components/schemas/Uuid' }, version: { type: integer, minimum: 1 }, createdAt: { type: string, format: date-time }, updatedAt: { type: string, format: date-time }, orderId: { $ref: '#/components/schemas/Uuid' }, amount: { $ref: '#/components/schemas/DecimalString' }, currency: { type: string, pattern: '^[A-Z]{3}$' }, method: { type: string, enum: [BANK_TRANSFER, CASH, CARD, OTHER] }, status: { type: string, enum: [PENDING, PAID, FAILED, REVERSED] }, metadata: { type: object, additionalProperties: true } }
      additionalProperties: true
    File:
      type: object
      required: [id, organizationId, version, createdAt, updatedAt, fileName, contentType, sizeBytes, status]
      properties: { id: { $ref: '#/components/schemas/Uuid' }, organizationId: { $ref: '#/components/schemas/Uuid' }, version: { type: integer, minimum: 1 }, createdAt: { type: string, format: date-time }, updatedAt: { type: string, format: date-time }, fileName: { type: string, minLength: 1, maxLength: 256 }, contentType: { type: string, minLength: 1, maxLength: 256 }, sizeBytes: { type: integer, minimum: 1 }, checksum: { type: string }, status: { type: string, enum: [PENDING_UPLOAD, UPLOADED, SCANNING, AVAILABLE, REJECTED, QUARANTINED] }, metadata: { type: object, additionalProperties: true } }
      additionalProperties: true
    UploadIntentFile:
      allOf:
        - $ref: '#/components/schemas/File'
        - type: object
          required: [href]
          properties: { href: { $ref: '#/components/schemas/Href' } }
    DownloadIntentFile:
      allOf:
        - $ref: '#/components/schemas/File'
        - type: object
          properties: { status: { const: AVAILABLE } }
    TransferHeaders:
      type: object
      additionalProperties: { type: string }
    UploadTransferPut:
      type: object
      required: [kind, method, locator, expiresAt, headers]
      properties:
        kind: { const: HTTP_PUT }
        method: { const: PUT }
        locator: { type: string, format: uri }
        expiresAt: { type: string, format: date-time }
        headers: { $ref: '#/components/schemas/TransferHeaders' }
      additionalProperties: false
    UploadTransferMultipartPost:
      type: object
      required: [kind, method, locator, expiresAt, headers, formFields, fileField]
      properties:
        kind: { const: HTTP_MULTIPART_POST }
        method: { const: POST }
        locator: { type: string, format: uri }
        expiresAt: { type: string, format: date-time }
        headers: { $ref: '#/components/schemas/TransferHeaders' }
        formFields: { type: object, minProperties: 1, additionalProperties: { type: string } }
        fileField: { type: string, minLength: 1, maxLength: 128 }
      additionalProperties: false
    UploadTransfer:
      oneOf: [{ $ref: '#/components/schemas/UploadTransferPut' }, { $ref: '#/components/schemas/UploadTransferMultipartPost' }]
      discriminator: { propertyName: kind, mapping: { HTTP_PUT: '#/components/schemas/UploadTransferPut', HTTP_MULTIPART_POST: '#/components/schemas/UploadTransferMultipartPost' } }
    DownloadTransfer:
      type: object
      required: [kind, method, locator, expiresAt, headers]
      properties:
        kind: { const: HTTP_GET }
        method: { const: GET }
        locator: { type: string, format: uri }
        expiresAt: { type: string, format: date-time }
        headers: { $ref: '#/components/schemas/TransferHeaders' }
      additionalProperties: false
    UploadIntent:
      type: object
      required: [file, href, transfer]
      properties:
        file: { $ref: '#/components/schemas/UploadIntentFile' }
        href: { $ref: '#/components/schemas/Href' }
        transfer: { $ref: '#/components/schemas/UploadTransfer' }
      additionalProperties: false
    DownloadIntent:
      type: object
      required: [file, href, transfer]
      properties:
        file: { $ref: '#/components/schemas/DownloadIntentFile' }
        href: { $ref: '#/components/schemas/Href' }
        transfer: { $ref: '#/components/schemas/DownloadTransfer' }
      additionalProperties: false
    Document:
      type: object
      required: [id, organizationId, version, createdAt, updatedAt, title, documentType, versionNo, renderStatus, capabilities, status]
      properties: { id: { $ref: '#/components/schemas/Uuid' }, organizationId: { $ref: '#/components/schemas/Uuid' }, version: { type: integer, minimum: 1 }, createdAt: { type: string, format: date-time }, updatedAt: { type: string, format: date-time }, orderId: { $ref: '#/components/schemas/Uuid' }, title: { type: string, minLength: 1, maxLength: 256 }, documentType: { type: string, minLength: 1, maxLength: 128 }, fileId: { $ref: '#/components/schemas/Uuid' }, versionNo: { type: integer, minimum: 1 }, renderStatus: { type: string, enum: [NOT_STARTED, RENDERING, RENDERED, FAILED] }, capabilities: { type: array, items: { $ref: '#/components/schemas/Capability' } }, status: { type: string, enum: [DRAFT, SUBMITTED, APPROVED, REJECTED, FINALIZED, ISSUED, VOID] }, metadata: { type: object, additionalProperties: true } }
      additionalProperties: true
    Task:
      type: object
      required: [id, organizationId, version, createdAt, updatedAt, title, taskType, status]
      properties: { id: { $ref: '#/components/schemas/Uuid' }, organizationId: { $ref: '#/components/schemas/Uuid' }, version: { type: integer, minimum: 1 }, createdAt: { type: string, format: date-time }, updatedAt: { type: string, format: date-time }, title: { type: string, minLength: 1, maxLength: 256 }, taskType: { type: string, minLength: 1, maxLength: 128 }, assigneeUserId: { $ref: '#/components/schemas/Uuid' }, dueAt: { type: string, format: date-time }, status: { type: string, enum: [OPEN, IN_PROGRESS, COMPLETED, CANCELLED] }, metadata: { type: object, additionalProperties: true } }
      additionalProperties: true
    InventoryReservation:
      type: object
      required: [id, organizationId, version, createdAt, updatedAt, skuId, quantity, unit, status]
      properties: { id: { $ref: '#/components/schemas/Uuid' }, organizationId: { $ref: '#/components/schemas/Uuid' }, version: { type: integer, minimum: 1 }, createdAt: { type: string, format: date-time }, updatedAt: { type: string, format: date-time }, skuId: { $ref: '#/components/schemas/Uuid' }, quantity: { $ref: '#/components/schemas/DecimalString' }, unit: { type: string }, status: { type: string, enum: [ACTIVE, RELEASED, EXPIRED] } }
      additionalProperties: true
    InventoryBalance:
      type: object
      required: [id, organizationId, version, createdAt, updatedAt, skuId, locationId, onHand, reserved, available, unit, belowThreshold]
      properties:
        id: { $ref: '#/components/schemas/Uuid' }
        organizationId: { $ref: '#/components/schemas/Uuid' }
        version: { type: integer, minimum: 1 }
        createdAt: { type: string, format: date-time }
        updatedAt: { type: string, format: date-time }
        skuId: { $ref: '#/components/schemas/Uuid' }
        locationId: { $ref: '#/components/schemas/Uuid' }
        onHand: { $ref: '#/components/schemas/DecimalString' }
        reserved: { $ref: '#/components/schemas/DecimalString' }
        available: { $ref: '#/components/schemas/DecimalString' }
        unit: { type: string, minLength: 1, maxLength: 32 }
        belowThreshold: { type: boolean }
      additionalProperties: true
    InventoryMovement:
      type: object
      required: [id, organizationId, version, createdAt, updatedAt, skuId, locationId, quantity, unit, movementType]
      properties:
        id: { $ref: '#/components/schemas/Uuid' }
        organizationId: { $ref: '#/components/schemas/Uuid' }
        version: { type: integer, minimum: 1 }
        createdAt: { type: string, format: date-time }
        updatedAt: { type: string, format: date-time }
        skuId: { $ref: '#/components/schemas/Uuid' }
        locationId: { $ref: '#/components/schemas/Uuid' }
        quantity: { $ref: '#/components/schemas/DecimalString' }
        unit: { type: string, minLength: 1, maxLength: 32 }
        movementType: { type: string, enum: [RECEIPT, ISSUE, ADJUSTMENT, RESERVATION, RELEASE, REVERSAL] }
        operationId: { $ref: '#/components/schemas/Uuid' }
        occurredAt: { type: string, format: date-time }
      additionalProperties: true
    InventoryObservation:
      type: object
      required: [id, organizationId, version, createdAt, updatedAt, skuId, locationId, observedAt, onHand, reserved, available, unit, source]
      properties:
        id: { $ref: '#/components/schemas/Uuid' }
        organizationId: { $ref: '#/components/schemas/Uuid' }
        version: { type: integer, minimum: 1 }
        createdAt: { type: string, format: date-time }
        updatedAt: { type: string, format: date-time }
        skuId: { $ref: '#/components/schemas/Uuid' }
        locationId: { $ref: '#/components/schemas/Uuid' }
        observedAt: { type: string, format: date-time }
        onHand: { $ref: '#/components/schemas/DecimalString' }
        reserved: { $ref: '#/components/schemas/DecimalString' }
        available: { $ref: '#/components/schemas/DecimalString' }
        unit: { type: string, minLength: 1, maxLength: 32 }
        source: { type: string, enum: [COUNT, IMPORT, INTEGRATION, ADJUSTMENT] }
      additionalProperties: true
    AuditEvent:
      type: object
      required: [id, organizationId, version, createdAt, updatedAt, actorUserId, action, resourceType, resourceId]
      properties:
        id: { $ref: '#/components/schemas/Uuid' }
        organizationId: { $ref: '#/components/schemas/Uuid' }
        version: { type: integer, minimum: 1 }
        createdAt: { type: string, format: date-time }
        updatedAt: { type: string, format: date-time }
        actorUserId: { $ref: '#/components/schemas/Uuid' }
        action: { type: string, minLength: 1, maxLength: 128 }
        resourceType: { $ref: '#/components/schemas/ResourceType' }
        resourceId: { $ref: '#/components/schemas/Uuid' }
        details: { type: object, additionalProperties: true }
      additionalProperties: true
    CustomerPage:
      type: object
      required: [data, page]
      properties: { data: { type: array, items: { $ref: '#/components/schemas/Customer' } }, page: { $ref: '#/components/schemas/PageMeta' } }
      additionalProperties: true
    ProductPage: { type: object, required: [data, page], properties: { data: { type: array, items: { $ref: '#/components/schemas/Product' } }, page: { $ref: '#/components/schemas/PageMeta' } }, additionalProperties: true }
    SkuPage: { type: object, required: [data, page], properties: { data: { type: array, items: { $ref: '#/components/schemas/Sku' } }, page: { $ref: '#/components/schemas/PageMeta' } }, additionalProperties: true }
    OrderPage: { type: object, required: [data, page], properties: { data: { type: array, items: { $ref: '#/components/schemas/Order' } }, page: { $ref: '#/components/schemas/PageMeta' } }, additionalProperties: true }
    InventoryPage: { type: object, required: [data, page], properties: { data: { type: array, items: { $ref: '#/components/schemas/DomainResource' } }, page: { $ref: '#/components/schemas/PageMeta' } }, additionalProperties: true }
    InventoryBalancePage: { type: object, required: [data, page], properties: { data: { type: array, items: { $ref: '#/components/schemas/InventoryBalance' } }, page: { $ref: '#/components/schemas/PageMeta' } }, additionalProperties: true }
    InventoryMovementPage: { type: object, required: [data, page], properties: { data: { type: array, items: { $ref: '#/components/schemas/InventoryMovement' } }, page: { $ref: '#/components/schemas/PageMeta' } }, additionalProperties: true }
    InventoryReservationPage: { type: object, required: [data, page], properties: { data: { type: array, items: { $ref: '#/components/schemas/InventoryReservation' } }, page: { $ref: '#/components/schemas/PageMeta' } }, additionalProperties: true }
    InventoryObservationPage: { type: object, required: [data, page], properties: { data: { type: array, items: { $ref: '#/components/schemas/InventoryObservation' } }, page: { $ref: '#/components/schemas/PageMeta' } }, additionalProperties: true }
    PaymentPage: { type: object, required: [data, page], properties: { data: { type: array, items: { $ref: '#/components/schemas/Payment' } }, page: { $ref: '#/components/schemas/PageMeta' } }, additionalProperties: true }
    DocumentPage: { type: object, required: [data, page], properties: { data: { type: array, items: { $ref: '#/components/schemas/Document' } }, page: { $ref: '#/components/schemas/PageMeta' } }, additionalProperties: true }
    TaskPage: { type: object, required: [data, page], properties: { data: { type: array, items: { $ref: '#/components/schemas/Task' } }, page: { $ref: '#/components/schemas/PageMeta' } }, additionalProperties: true }
    AuditEventPage: { type: object, required: [data, page], properties: { data: { type: array, items: { $ref: '#/components/schemas/AuditEvent' } }, page: { $ref: '#/components/schemas/PageMeta' } }, additionalProperties: true }
    User:
      type: object
      required: [id, organizationId, version, createdAt, updatedAt, username, role, status]
      properties:
        id: { $ref: '#/components/schemas/Uuid' }
        organizationId: { $ref: '#/components/schemas/Uuid' }
        version: { type: integer, minimum: 1 }
        createdAt: { type: string, format: date-time }
        updatedAt: { type: string, format: date-time }
        username: { type: string, minLength: 1, maxLength: 320 }
        role: { type: string, minLength: 1, maxLength: 128 }
        status: { type: string, enum: [ACTIVE, DISABLED] }
      additionalProperties: true
    Money:
      type: object
      required: [amount, currency]
      properties: { amount: { $ref: '#/components/schemas/DecimalString' }, currency: { type: string, pattern: '^[A-Z]{3}$' } }
      additionalProperties: false
    Quantity:
      type: object
      required: [value, unit]
      properties: { value: { $ref: '#/components/schemas/DecimalString' }, unit: { type: string, minLength: 1, maxLength: 32 } }
      additionalProperties: false
    ResourceMeta:
      type: object
      required: [id, organizationId, version, createdAt, updatedAt]
      properties: { id: { $ref: '#/components/schemas/Uuid' }, organizationId: { $ref: '#/components/schemas/Uuid' }, version: { type: integer, minimum: 1 }, createdAt: { type: string, format: date-time }, updatedAt: { type: string, format: date-time } }
      additionalProperties: true
    Resource:
      type: object
      required: [id, version, href, data]
      properties: { id: { $ref: '#/components/schemas/Uuid' }, version: { type: integer, minimum: 1 }, href: { $ref: '#/components/schemas/Href' }, data: { $ref: '#/components/schemas/ResourcePayload' } }
      additionalProperties: true
    Capability: { type: string, pattern: '^[a-z][a-z0-9.:-]{1,127}$' }
    SessionRequest:
      type: object
      required: [provider]
      properties: { provider: { type: string, enum: [LOCAL_PASSWORD, OIDC_SSO] }, username: { type: string, minLength: 1, maxLength: 320 }, password: { type: string, minLength: 1, maxLength: 1024 }, authorizationCode: { type: string, minLength: 1, maxLength: 4096 } }
      additionalProperties: false
    Session:
      type: object
      required: [user, organizationId, capabilities, scopeSummary, csrfToken, authzVersion, sessionEpoch]
      properties: { user: { $ref: '#/components/schemas/Resource' }, organizationId: { $ref: '#/components/schemas/Uuid' }, capabilities: { type: array, items: { $ref: '#/components/schemas/Capability' } }, scopeSummary: { $ref: '#/components/schemas/JsonObject' }, csrfToken: { type: string, minLength: 16 }, authzVersion: { type: integer, minimum: 1 }, sessionEpoch: { type: integer, minimum: 1 } }
      additionalProperties: false
    CsrfToken:
      type: object
      required: [csrfToken, expiresAt]
      properties: { csrfToken: { type: string, minLength: 16 }, expiresAt: { type: string, format: date-time } }
      additionalProperties: false
    ProblemViolation:
      type: object
      required: [field, code, message]
      properties: { field: { type: string, maxLength: 256 }, code: { type: string, pattern: '^[A-Z][A-Z0-9_]{2,63}$' }, message: { type: string, maxLength: 500 } }
      additionalProperties: true
    VersionConflictMeta:
      type: object
      required: [currentVersion, currentEtag, resourceHref]
      properties: { currentVersion: { type: integer, minimum: 1 }, currentEtag: { type: string, pattern: '^"v[1-9][0-9]*"$' }, resourceHref: { type: string, pattern: '^/api/v1/' } }
      additionalProperties: false
    InventoryShortage:
      type: object
      required: [skuId, requested, available, unit]
      properties: { skuId: { $ref: '#/components/schemas/Uuid' }, requested: { $ref: '#/components/schemas/DecimalString' }, available: { $ref: '#/components/schemas/DecimalString' }, unit: { type: string } }
      additionalProperties: false
    InventoryInsufficientMeta:
      type: object
      required: [shortages]
      properties: { shortages: { type: array, minItems: 1, items: { $ref: '#/components/schemas/InventoryShortage' } } }
      additionalProperties: false
    ReversalViolation:
      type: object
      required: [skuId, locationId, onHand, reserved, delta, unit]
      properties: { skuId: { $ref: '#/components/schemas/Uuid' }, locationId: { $ref: '#/components/schemas/Uuid' }, onHand: { $ref: '#/components/schemas/DecimalString' }, reserved: { $ref: '#/components/schemas/DecimalString' }, delta: { $ref: '#/components/schemas/DecimalString' }, unit: { type: string } }
      additionalProperties: false
    ReversalInvariantMeta:
      type: object
      required: [violations]
      properties: { violations: { type: array, minItems: 1, items: { $ref: '#/components/schemas/ReversalViolation' } } }
      additionalProperties: false
    CustomerApprovalConflictMeta:
      type: object
      required: [customerId, currentCustomerStatus, currentVersion]
      properties: { customerId: { $ref: '#/components/schemas/Uuid' }, currentCustomerStatus: { type: string, enum: [DRAFT, PENDING_APPROVAL, APPROVED, INACTIVE] }, currentApprovalAttemptId: { $ref: '#/components/schemas/Uuid' }, currentVersion: { type: integer, minimum: 1 } }
      additionalProperties: false
    CsrfFailedMeta:
      type: object
      required: [refreshHref]
      properties: { refreshHref: { const: /api/v1/auth/csrf } }
      additionalProperties: false
    IdempotencyKeyReusedMeta:
      type: object
      required: [operationId, commandStatusHref]
      properties: { operationId: { type: string, minLength: 1 }, commandStatusHref: { $ref: '#/components/schemas/Href' } }
      additionalProperties: false
    StateConflictMeta:
      type: object
      required: [resourceType, resourceId, currentState]
      properties: { resourceType: { type: string }, resourceId: { $ref: '#/components/schemas/Uuid' }, currentState: { type: string } }
      additionalProperties: false
    FileNotReadyMeta:
      type: object
      required: [fileId, state, statusHref]
      properties: { fileId: { $ref: '#/components/schemas/Uuid' }, state: { type: string }, statusHref: { $ref: '#/components/schemas/Href' } }
      additionalProperties: false
    OperationAlreadyReversedMeta:
      type: object
      required: [operationId, reversalOperationId, reversalHref]
      properties: { operationId: { $ref: '#/components/schemas/Uuid' }, reversalOperationId: { $ref: '#/components/schemas/Uuid' }, reversalHref: { $ref: '#/components/schemas/Href' } }
      additionalProperties: false
    ReversalNotAllowedMeta:
      type: object
      required: [operationId, operationType, currentStatus]
      properties: { operationId: { $ref: '#/components/schemas/Uuid' }, operationType: { type: string }, currentStatus: { type: string } }
      additionalProperties: false
    ValidationMeta:
      type: object
      required: [violations]
      properties: { violations: { type: array, minItems: 1, maxItems: 100, items: { $ref: '#/components/schemas/ProblemViolation' } } }
      additionalProperties: false
    ProblemFields:
      type: object
      required: [type, title, status, code, requestId, retryable]
      properties:
        type: { type: string, format: uri }
        title: { type: string, minLength: 1, maxLength: 200 }
        status: { type: integer, minimum: 400, maximum: 599 }
        detail: { type: string, maxLength: 2048 }
        instance: { type: string, format: uri-reference }
        code: { type: string, pattern: '^[A-Z][A-Z0-9_]{2,63}$' }
        requestId: { $ref: '#/components/schemas/Uuid' }
        traceId: { type: string, maxLength: 128 }
        retryable: { type: boolean }
        violations: { type: array, minItems: 1, maxItems: 100, items: { $ref: '#/components/schemas/ProblemViolation' } }
        meta: { oneOf: [{ $ref: '#/components/schemas/TypedProblemMeta' }, { type: 'null' }] }
      additionalProperties: true
    ProblemInvalidCursor:
      allOf:
        - $ref: '#/components/schemas/ProblemFields'
        - type: object
          properties: { status: { const: 400 }, code: { const: INVALID_CURSOR }, meta: { const: null } }
    ProblemUnknownFilter:
      allOf:
        - $ref: '#/components/schemas/ProblemFields'
        - type: object
          properties: { status: { const: 400 }, code: { const: UNKNOWN_FILTER }, meta: { const: null } }
    ProblemInvalidTransition:
      allOf:
        - $ref: '#/components/schemas/ProblemFields'
        - type: object
          properties: { status: { const: 409 }, code: { const: INVALID_TRANSITION }, meta: { const: null } }
    ProblemAuthenticationRequired:
      allOf:
        - $ref: '#/components/schemas/ProblemFields'
        - type: object
          properties: { status: { const: 401 }, code: { const: AUTHENTICATION_REQUIRED }, meta: { const: null } }
    ProblemSessionExpired:
      allOf:
        - $ref: '#/components/schemas/ProblemFields'
        - type: object
          properties: { status: { const: 401 }, code: { const: SESSION_EXPIRED }, meta: { const: null } }
    ProblemInvalidCredentials:
      allOf:
        - $ref: '#/components/schemas/ProblemFields'
        - type: object
          properties: { status: { const: 401 }, code: { const: INVALID_CREDENTIALS }, meta: { const: null } }
    ProblemPermissionDenied:
      allOf:
        - $ref: '#/components/schemas/ProblemFields'
        - type: object
          properties: { status: { const: 403 }, code: { const: PERMISSION_DENIED }, meta: { const: null } }
    ProblemResourceNotFound:
      allOf:
        - $ref: '#/components/schemas/ProblemFields'
        - type: object
          properties: { status: { const: 404 }, code: { const: RESOURCE_NOT_FOUND }, meta: { const: null } }
    ProblemDuplicateBusinessKey:
      allOf:
        - $ref: '#/components/schemas/ProblemFields'
        - type: object
          properties: { status: { const: 409 }, code: { const: DUPLICATE_BUSINESS_KEY }, meta: { const: null } }
    ProblemFileTooLarge:
      allOf:
        - $ref: '#/components/schemas/ProblemFields'
        - type: object
          properties: { status: { const: 413 }, code: { const: FILE_TOO_LARGE }, meta: { const: null } }
    ProblemUnsupportedMediaType:
      allOf:
        - $ref: '#/components/schemas/ProblemFields'
        - type: object
          properties: { status: { const: 415 }, code: { const: UNSUPPORTED_MEDIA_TYPE }, meta: { const: null } }
    ProblemBusinessRuleViolation:
      allOf:
        - $ref: '#/components/schemas/ProblemFields'
        - type: object
          properties: { status: { const: 409 }, code: { const: BUSINESS_RULE_VIOLATION }, meta: { const: null } }
    ProblemDocumentInvalid:
      allOf:
        - $ref: '#/components/schemas/ProblemFields'
        - type: object
          properties: { status: { const: 409 }, code: { const: DOCUMENT_INVALID }, meta: { const: null } }
    ProblemRateLimited:
      allOf:
        - $ref: '#/components/schemas/ProblemFields'
        - type: object
          properties: { status: { const: 429 }, code: { const: RATE_LIMITED }, meta: { const: null } }
    ProblemDependencyFailure:
      allOf:
        - $ref: '#/components/schemas/ProblemFields'
        - type: object
          properties: { status: { const: 502 }, code: { const: DEPENDENCY_FAILURE }, meta: { const: null } }
    ProblemDependencyUnavailable:
      allOf:
        - $ref: '#/components/schemas/ProblemFields'
        - type: object
          properties: { status: { const: 503 }, code: { const: DEPENDENCY_UNAVAILABLE }, meta: { const: null } }
    ProblemInternalError:
      allOf:
        - $ref: '#/components/schemas/ProblemFields'
        - type: object
          properties: { status: { enum: [500, 502, 503] }, code: { const: INTERNAL_ERROR }, meta: { const: null } }
    ProblemValidationFailed:
      allOf:
        - $ref: '#/components/schemas/ProblemFields'
        - type: object
          required: [violations, meta]
          properties: { status: { enum: [400, 422] }, code: { const: VALIDATION_FAILED }, meta: { $ref: '#/components/schemas/ValidationMeta' } }
    ProblemVersionConflict:
      allOf:
        - $ref: '#/components/schemas/ProblemFields'
        - type: object
          required: [meta]
          properties: { status: { const: 409 }, code: { const: VERSION_CONFLICT }, meta: { $ref: '#/components/schemas/VersionConflictMeta' } }
    ProblemStateConflict:
      allOf:
        - $ref: '#/components/schemas/ProblemFields'
        - type: object
          required: [meta]
          properties: { status: { const: 409 }, code: { const: STATE_CONFLICT }, meta: { $ref: '#/components/schemas/StateConflictMeta' } }
    ProblemIdempotencyKeyReused:
      allOf:
        - $ref: '#/components/schemas/ProblemFields'
        - type: object
          required: [meta]
          properties: { status: { const: 409 }, code: { const: IDEMPOTENCY_KEY_REUSED }, meta: { $ref: '#/components/schemas/IdempotencyKeyReusedMeta' } }
    ProblemInventoryInsufficient:
      allOf:
        - $ref: '#/components/schemas/ProblemFields'
        - type: object
          required: [meta]
          properties: { status: { const: 409 }, code: { const: INVENTORY_INSUFFICIENT }, meta: { $ref: '#/components/schemas/InventoryInsufficientMeta' } }
    ProblemFileNotReady:
      allOf:
        - $ref: '#/components/schemas/ProblemFields'
        - type: object
          required: [meta]
          properties: { status: { const: 409 }, code: { const: FILE_NOT_READY }, meta: { $ref: '#/components/schemas/FileNotReadyMeta' } }
    ProblemAlreadyReversed:
      allOf:
        - $ref: '#/components/schemas/ProblemFields'
        - type: object
          required: [meta]
          properties: { status: { const: 409 }, code: { const: OPERATION_ALREADY_REVERSED }, meta: { $ref: '#/components/schemas/OperationAlreadyReversedMeta' } }
    ProblemReversalInvariant:
      allOf:
        - $ref: '#/components/schemas/ProblemFields'
        - type: object
          required: [meta]
          properties: { status: { const: 409 }, code: { const: REVERSAL_WOULD_VIOLATE_INVARIANT }, meta: { $ref: '#/components/schemas/ReversalInvariantMeta' } }
    ProblemReversalNotAllowed:
      allOf:
        - $ref: '#/components/schemas/ProblemFields'
        - type: object
          required: [meta]
          properties: { status: { const: 409 }, code: { const: REVERSAL_NOT_ALLOWED }, meta: { $ref: '#/components/schemas/ReversalNotAllowedMeta' } }
    ProblemCustomerApprovalConflict:
      allOf:
        - $ref: '#/components/schemas/ProblemFields'
        - type: object
          required: [meta]
          properties: { status: { const: 409 }, code: { const: CUSTOMER_APPROVAL_STATE_CONFLICT }, meta: { $ref: '#/components/schemas/CustomerApprovalConflictMeta' } }
    ProblemCsrfFailed:
      allOf:
        - $ref: '#/components/schemas/ProblemFields'
        - type: object
          required: [meta]
          properties: { status: { const: 403 }, code: { const: CSRF_FAILED }, meta: { $ref: '#/components/schemas/CsrfFailedMeta' } }
    Problem:
      type: object
      required: [type, title, status, code, requestId, retryable]
      properties:
        type: { type: string, format: uri }
        title: { type: string, minLength: 1, maxLength: 200 }
        status: { type: integer, minimum: 400, maximum: 599 }
        detail: { type: string, maxLength: 2048 }
        instance: { type: string, format: uri-reference }
        code: { type: string, pattern: '^[A-Z][A-Z0-9_]{2,63}$' }
        requestId: { $ref: '#/components/schemas/Uuid' }
        traceId: { type: string, maxLength: 128 }
        retryable: { type: boolean }
        violations: { type: array, minItems: 1, maxItems: 100, items: { $ref: '#/components/schemas/ProblemViolation' } }
        meta: { oneOf: [{ $ref: '#/components/schemas/TypedProblemMeta' }, { type: 'null' }] }
      oneOf:
        - { $ref: '#/components/schemas/ProblemInvalidCursor' }
        - { $ref: '#/components/schemas/ProblemUnknownFilter' }
        - { $ref: '#/components/schemas/ProblemInvalidTransition' }
        - { $ref: '#/components/schemas/ProblemAuthenticationRequired' }
        - { $ref: '#/components/schemas/ProblemSessionExpired' }
        - { $ref: '#/components/schemas/ProblemInvalidCredentials' }
        - { $ref: '#/components/schemas/ProblemPermissionDenied' }
        - { $ref: '#/components/schemas/ProblemResourceNotFound' }
        - { $ref: '#/components/schemas/CommandNotFoundProblem' }
        - { $ref: '#/components/schemas/PreconditionRequiredProblem' }
        - { $ref: '#/components/schemas/ProblemValidationFailed' }
        - { $ref: '#/components/schemas/ProblemVersionConflict' }
        - { $ref: '#/components/schemas/ProblemStateConflict' }
        - { $ref: '#/components/schemas/ProblemIdempotencyKeyReused' }
        - { $ref: '#/components/schemas/ProblemInventoryInsufficient' }
        - { $ref: '#/components/schemas/ProblemFileNotReady' }
        - { $ref: '#/components/schemas/ProblemAlreadyReversed' }
        - { $ref: '#/components/schemas/ProblemReversalInvariant' }
        - { $ref: '#/components/schemas/ProblemReversalNotAllowed' }
        - { $ref: '#/components/schemas/ProblemCustomerApprovalConflict' }
        - { $ref: '#/components/schemas/ProblemCsrfFailed' }
        - { $ref: '#/components/schemas/ProblemDuplicateBusinessKey' }
        - { $ref: '#/components/schemas/ProblemFileTooLarge' }
        - { $ref: '#/components/schemas/ProblemUnsupportedMediaType' }
        - { $ref: '#/components/schemas/ProblemBusinessRuleViolation' }
        - { $ref: '#/components/schemas/ProblemDocumentInvalid' }
        - { $ref: '#/components/schemas/ProblemRateLimited' }
        - { $ref: '#/components/schemas/ProblemDependencyFailure' }
        - { $ref: '#/components/schemas/ProblemDependencyUnavailable' }
        - { $ref: '#/components/schemas/ProblemInternalError' }
    CsrfFailedProblem: { $ref: '#/components/schemas/ProblemCsrfFailed' }
    PreconditionRequiredProblem:
      allOf:
        - $ref: '#/components/schemas/ProblemFields'
        - type: object
          properties: { status: { const: 428 }, code: { const: PRECONDITION_REQUIRED }, meta: { type: 'null' } }
    CommandNotFoundProblem:
      allOf:
        - $ref: '#/components/schemas/ProblemFields'
        - type: object
          properties: { status: { const: 404 }, code: { const: COMMAND_NOT_FOUND }, meta: { type: 'null' } }
    TypedProblemMeta:
      oneOf: [{ $ref: '#/components/schemas/VersionConflictMeta' }, { $ref: '#/components/schemas/InventoryInsufficientMeta' }, { $ref: '#/components/schemas/ReversalInvariantMeta' }, { $ref: '#/components/schemas/CustomerApprovalConflictMeta' }, { $ref: '#/components/schemas/CsrfFailedMeta' }, { $ref: '#/components/schemas/IdempotencyKeyReusedMeta' }, { $ref: '#/components/schemas/StateConflictMeta' }, { $ref: '#/components/schemas/FileNotReadyMeta' }, { $ref: '#/components/schemas/OperationAlreadyReversedMeta' }, { $ref: '#/components/schemas/ReversalNotAllowedMeta' }, { $ref: '#/components/schemas/ValidationMeta' }]
    ResourceReference:
      type: object
      required: [type, id, href]
      properties: { type: { $ref: '#/components/schemas/ResourceType' }, id: { $ref: '#/components/schemas/Uuid' }, version: { type: integer, minimum: 1 }, href: { $ref: '#/components/schemas/Href' } }
      additionalProperties: false
    CommandStatusBase:
      type: object
      required: [commandId, operationId, state, startedAt, completedAt, expiresAt, retryAfterMs, httpStatus, resource, resultHref, problem]
      properties: { commandId: { $ref: '#/components/schemas/Uuid' }, operationId: { type: string }, state: { type: string }, startedAt: { type: string, format: date-time }, completedAt: { type: [string, 'null'], format: date-time }, expiresAt: { type: string, format: date-time }, retryAfterMs: { type: integer, minimum: 0 }, httpStatus: { type: [integer, 'null'], minimum: 200, maximum: 599 }, resource: { oneOf: [{ $ref: '#/components/schemas/ResourceReference' }, { type: 'null' }] }, resultHref: { type: [string, 'null'], pattern: '^/api/v1/' }, problem: { oneOf: [{ $ref: '#/components/schemas/Problem' }, { type: 'null' }] } }
      additionalProperties: false
    CommandStatusInProgress:
      allOf:
        - $ref: '#/components/schemas/CommandStatusBase'
        - type: object
          required: [state, retryAfterMs, completedAt, httpStatus, resource, resultHref, problem]
          properties: { state: { const: IN_PROGRESS }, retryAfterMs: { type: integer, minimum: 1 }, completedAt: { type: 'null' }, httpStatus: { type: 'null' }, resource: { type: 'null' }, resultHref: { type: 'null' }, problem: { type: 'null' } }
    CommandStatusRecovery:
      allOf:
        - $ref: '#/components/schemas/CommandStatusBase'
        - type: object
          required: [state, retryAfterMs, completedAt, httpStatus, resource, resultHref, problem]
          properties: { state: { const: RECOVERY_REQUIRED }, retryAfterMs: { const: 0 }, completedAt: { type: 'null' }, httpStatus: { type: 'null' }, resource: { type: 'null' }, resultHref: { type: 'null' }, problem: { type: 'null' } }
    CommandStatusSucceeded:
      allOf:
        - $ref: '#/components/schemas/CommandStatusBase'
        - type: object
          required: [state, completedAt, httpStatus, resource, resultHref, problem]
          properties: { state: { const: SUCCEEDED }, completedAt: { type: string, format: date-time }, httpStatus: { type: integer, minimum: 200, maximum: 299 }, resource: { $ref: '#/components/schemas/ResourceReference' }, resultHref: { type: 'null' }, problem: { type: 'null' } }
    CommandStatusFailed:
      allOf:
        - $ref: '#/components/schemas/CommandStatusBase'
        - type: object
          required: [state, completedAt, httpStatus, resource, resultHref, problem]
          properties: { state: { const: FAILED }, completedAt: { type: string, format: date-time }, httpStatus: { type: integer, minimum: 400, maximum: 599 }, resource: { type: 'null' }, resultHref: { type: 'null' }, problem: { $ref: '#/components/schemas/Problem' } }
    CommandStatus:
      oneOf: [{ $ref: '#/components/schemas/CommandStatusInProgress' }, { $ref: '#/components/schemas/CommandStatusRecovery' }, { $ref: '#/components/schemas/CommandStatusSucceeded' }, { $ref: '#/components/schemas/CommandStatusFailed' }]
      discriminator: { propertyName: state, mapping: { IN_PROGRESS: '#/components/schemas/CommandStatusInProgress', RECOVERY_REQUIRED: '#/components/schemas/CommandStatusRecovery', SUCCEEDED: '#/components/schemas/CommandStatusSucceeded', FAILED: '#/components/schemas/CommandStatusFailed' } }
    CustomerApprovalSummary:
      type: object
      required: [latestOutcome, attemptId, attemptNo, canResubmit]
      properties: { latestOutcome: { type: string, enum: [PENDING, APPROVED, REJECTED] }, attemptId: { $ref: '#/components/schemas/Uuid' }, attemptNo: { type: integer, minimum: 1 }, reason: { type: string }, decidedAt: { type: string, format: date-time }, decidedBy: { $ref: '#/components/schemas/Uuid' }, canResubmit: { type: boolean } }
      additionalProperties: false
    Customer:
      type: object
      required: [id, organizationId, version, createdAt, updatedAt, status, capabilities]
      properties:
        id: { $ref: '#/components/schemas/Uuid' }
        organizationId: { $ref: '#/components/schemas/Uuid' }
        version: { type: integer, minimum: 1 }
        createdAt: { type: string, format: date-time }
        updatedAt: { type: string, format: date-time }
        status: { type: string, enum: [DRAFT, PENDING_APPROVAL, APPROVED, INACTIVE] }
        ownerUserId: { $ref: '#/components/schemas/Uuid' }
        businessGroupId: { $ref: '#/components/schemas/Uuid' }
        contacts: { type: array, items: { $ref: '#/components/schemas/JsonObject' } }
        approvalSummary: { $ref: '#/components/schemas/CustomerApprovalSummary' }
        capabilities: { type: array, items: { $ref: '#/components/schemas/Capability' } }
      additionalProperties: true
    InventoryOperationLine:
      type: object
      required: [skuId, locationId, quantity, unit]
      properties:
        skuId: { $ref: '#/components/schemas/Uuid' }
        locationId: { $ref: '#/components/schemas/Uuid' }
        quantity: { $ref: '#/components/schemas/DecimalString' }
        unit: { type: string, minLength: 1, maxLength: 32 }
        reversalOfLineId: { $ref: '#/components/schemas/Uuid' }
        movementType: { type: string, enum: [RECEIPT, ISSUE, ADJUSTMENT, RESERVATION, RELEASE, REVERSAL] }
      additionalProperties: true
    InventoryOperation:
      type: object
      required: [id, organizationId, version, createdAt, updatedAt, operationType, status, lines]
      properties:
        id: { $ref: '#/components/schemas/Uuid' }
        organizationId: { $ref: '#/components/schemas/Uuid' }
        version: { type: integer, minimum: 1 }
        createdAt: { type: string, format: date-time }
        updatedAt: { type: string, format: date-time }
        operationType: { type: string, enum: [INITIAL_RECEIPT, RECEIPT, ADJUSTMENT, ISSUE, REVERSAL] }
        status: { type: string, enum: [DRAFT, POSTED, REVERSED, CANCELLED] }
        reversalOperationId: { $ref: '#/components/schemas/Uuid' }
        reversalHref: { type: string, pattern: '^/api/v1/' }
        lines: { type: array, minItems: 1, items: { $ref: '#/components/schemas/InventoryOperationLine' } }
      additionalProperties: true
    Href: { type: string, pattern: '^/api/v1/' }
x-operationTemplates:
  genericParameters: [{ $ref: '#/components/parameters/ResourceId' }]
  getUser: { tags: [identity], operationId: getUser, parameters: [{ $ref: '#/components/parameters/ResourceId' }], responses: { '200': { $ref: '#/components/responses/User' }, '404': { $ref: '#/components/responses/Problem' }, '400': { $ref: '#/components/responses/Problem' }, '401': { $ref: '#/components/responses/Problem' }, '429': { $ref: '#/components/responses/RateLimited' }, '500': { $ref: '#/components/responses/Problem' }, '502': { $ref: '#/components/responses/Problem' }, '503': { $ref: '#/components/responses/Problem' } } }
  listCustomers: { tags: [customers], operationId: listCustomers, parameters: [{ $ref: '#/components/parameters/PageAfter' }, { $ref: '#/components/parameters/PageSize' }, { $ref: '#/components/parameters/Sort' }, { $ref: '#/components/parameters/FilterStatus' }, { $ref: '#/components/parameters/FilterGroupId' }, { $ref: '#/components/parameters/FilterOwnerUserId' }], responses: { '200': { $ref: '#/components/responses/CustomerPage' }, '400': { $ref: '#/components/responses/Problem' }, '401': { $ref: '#/components/responses/Problem' }, '429': { $ref: '#/components/responses/RateLimited' }, '500': { $ref: '#/components/responses/Problem' }, '502': { $ref: '#/components/responses/Problem' }, '503': { $ref: '#/components/responses/Problem' } } }
  getCustomer: { tags: [customers], operationId: getCustomer, parameters: [{ $ref: '#/components/parameters/ResourceId' }], responses: { '200': { $ref: '#/components/responses/Customer' }, '404': { $ref: '#/components/responses/Problem' }, '400': { $ref: '#/components/responses/Problem' }, '401': { $ref: '#/components/responses/Problem' }, '429': { $ref: '#/components/responses/RateLimited' }, '500': { $ref: '#/components/responses/Problem' }, '502': { $ref: '#/components/responses/Problem' }, '503': { $ref: '#/components/responses/Problem' } } }
  customerCommand:
    tags: [customers]
    operationId: customerCommand
    x-safety: { csrf: required, idempotency: required, ifMatch: required }
    parameters: [{ $ref: '#/components/parameters/ResourceId' }, { $ref: '#/components/parameters/CsrfHeader' }, { $ref: '#/components/parameters/IdempotencyHeader' }, { $ref: '#/components/parameters/IfMatchHeader' }]
    requestBody: { $ref: '#/components/requestBodies/CustomerCommandRequest' }
    responses: { '200': { $ref: '#/components/responses/Customer' }, '202': { $ref: '#/components/responses/CommandStatusInProgress' }, '403': { $ref: '#/components/responses/Forbidden' }, '409': { $ref: '#/components/responses/Problem' }, '428': { $ref: '#/components/responses/PreconditionRequired' }, '400': { $ref: '#/components/responses/Problem' }, '401': { $ref: '#/components/responses/Problem' }, '429': { $ref: '#/components/responses/RateLimited' }, '500': { $ref: '#/components/responses/Problem' }, '502': { $ref: '#/components/responses/Problem' }, '503': { $ref: '#/components/responses/Problem' } }
  createResource:
    tags: [operations]
    operationId: createResource
    x-safety: { csrf: required, idempotency: required, ifMatch: exempt }
    parameters: [{ $ref: '#/components/parameters/CsrfHeader' }, { $ref: '#/components/parameters/IdempotencyHeader' }]
    requestBody: { $ref: '#/components/requestBodies/ResourceCreateRequest' }
    responses: { '201': { $ref: '#/components/responses/CreatedResource' }, '202': { $ref: '#/components/responses/CommandStatusInProgress' }, '403': { $ref: '#/components/responses/Forbidden' }, '409': { $ref: '#/components/responses/Problem' }, '428': { $ref: '#/components/responses/PreconditionRequired' }, '400': { $ref: '#/components/responses/Problem' }, '401': { $ref: '#/components/responses/Problem' }, '429': { $ref: '#/components/responses/RateLimited' }, '500': { $ref: '#/components/responses/Problem' }, '502': { $ref: '#/components/responses/Problem' }, '503': { $ref: '#/components/responses/Problem' } }
  createProduct: { $ref: '#/x-operationTemplates/createResource', requestBody: { $ref: '#/components/requestBodies/ProductCreateRequest' }, responses: { '201': { $ref: '#/components/responses/CreatedProduct' }, '202': { $ref: '#/components/responses/CommandStatusInProgress' }, '403': { $ref: '#/components/responses/Forbidden' }, '409': { $ref: '#/components/responses/Problem' }, '428': { $ref: '#/components/responses/PreconditionRequired' }, '400': { $ref: '#/components/responses/Problem' }, '401': { $ref: '#/components/responses/Problem' }, '429': { $ref: '#/components/responses/RateLimited' }, '500': { $ref: '#/components/responses/Problem' }, '502': { $ref: '#/components/responses/Problem' }, '503': { $ref: '#/components/responses/Problem' } } }
  createSku: { $ref: '#/x-operationTemplates/createResource', requestBody: { $ref: '#/components/requestBodies/SkuCreateRequest' }, responses: { '201': { $ref: '#/components/responses/CreatedSku' }, '202': { $ref: '#/components/responses/CommandStatusInProgress' }, '403': { $ref: '#/components/responses/Forbidden' }, '409': { $ref: '#/components/responses/Problem' }, '428': { $ref: '#/components/responses/PreconditionRequired' }, '400': { $ref: '#/components/responses/Problem' }, '401': { $ref: '#/components/responses/Problem' }, '429': { $ref: '#/components/responses/RateLimited' }, '500': { $ref: '#/components/responses/Problem' }, '502': { $ref: '#/components/responses/Problem' }, '503': { $ref: '#/components/responses/Problem' } } }
  createOrder: { $ref: '#/x-operationTemplates/createResource', requestBody: { $ref: '#/components/requestBodies/OrderCreateRequest' }, responses: { '201': { $ref: '#/components/responses/CreatedOrder' }, '202': { $ref: '#/components/responses/CommandStatusInProgress' }, '403': { $ref: '#/components/responses/Forbidden' }, '409': { $ref: '#/components/responses/Problem' }, '428': { $ref: '#/components/responses/PreconditionRequired' }, '400': { $ref: '#/components/responses/Problem' }, '401': { $ref: '#/components/responses/Problem' }, '429': { $ref: '#/components/responses/RateLimited' }, '500': { $ref: '#/components/responses/Problem' }, '502': { $ref: '#/components/responses/Problem' }, '503': { $ref: '#/components/responses/Problem' } } }
  createInventoryReservation: { $ref: '#/x-operationTemplates/createResource', requestBody: { $ref: '#/components/requestBodies/InventoryReservationCreateRequest' }, responses: { '201': { $ref: '#/components/responses/CreatedInventoryReservation' }, '202': { $ref: '#/components/responses/CommandStatusInProgress' }, '403': { $ref: '#/components/responses/Forbidden' }, '409': { $ref: '#/components/responses/Problem' }, '428': { $ref: '#/components/responses/PreconditionRequired' }, '400': { $ref: '#/components/responses/Problem' }, '401': { $ref: '#/components/responses/Problem' }, '429': { $ref: '#/components/responses/RateLimited' }, '500': { $ref: '#/components/responses/Problem' }, '502': { $ref: '#/components/responses/Problem' }, '503': { $ref: '#/components/responses/Problem' } } }
  createInventoryObservation: { $ref: '#/x-operationTemplates/createResource', requestBody: { $ref: '#/components/requestBodies/InventoryObservationCreateRequest' }, responses: { '201': { $ref: '#/components/responses/CreatedInventoryObservation' }, '202': { $ref: '#/components/responses/CommandStatusInProgress' }, '403': { $ref: '#/components/responses/Forbidden' }, '409': { $ref: '#/components/responses/Problem' }, '428': { $ref: '#/components/responses/PreconditionRequired' }, '400': { $ref: '#/components/responses/Problem' }, '401': { $ref: '#/components/responses/Problem' }, '429': { $ref: '#/components/responses/RateLimited' }, '500': { $ref: '#/components/responses/Problem' }, '502': { $ref: '#/components/responses/Problem' }, '503': { $ref: '#/components/responses/Problem' } } }
  createInventoryOperation: { $ref: '#/x-operationTemplates/createResource', requestBody: { $ref: '#/components/requestBodies/InventoryOperationCreateRequest' }, responses: { '201': { $ref: '#/components/responses/CreatedInventoryOperation' }, '202': { $ref: '#/components/responses/CommandStatusInProgress' }, '403': { $ref: '#/components/responses/Forbidden' }, '409': { $ref: '#/components/responses/Problem' }, '428': { $ref: '#/components/responses/PreconditionRequired' }, '400': { $ref: '#/components/responses/Problem' }, '401': { $ref: '#/components/responses/Problem' }, '429': { $ref: '#/components/responses/RateLimited' }, '500': { $ref: '#/components/responses/Problem' }, '502': { $ref: '#/components/responses/Problem' }, '503': { $ref: '#/components/responses/Problem' } } }
  createFile: { $ref: '#/x-operationTemplates/createResource', requestBody: { $ref: '#/components/requestBodies/FileCreateRequest' }, responses: { '201': { $ref: '#/components/responses/CreatedFile' }, '202': { $ref: '#/components/responses/CommandStatusInProgress' }, '403': { $ref: '#/components/responses/Forbidden' }, '409': { $ref: '#/components/responses/Problem' }, '428': { $ref: '#/components/responses/PreconditionRequired' }, '400': { $ref: '#/components/responses/Problem' }, '401': { $ref: '#/components/responses/Problem' }, '429': { $ref: '#/components/responses/RateLimited' }, '500': { $ref: '#/components/responses/Problem' }, '502': { $ref: '#/components/responses/Problem' }, '503': { $ref: '#/components/responses/Problem' } } }
  createUploadIntent: { tags: [files], operationId: createUploadIntent, x-safety: { csrf: required, idempotency: required, ifMatch: exempt }, parameters: [{ $ref: '#/components/parameters/CsrfHeader' }, { $ref: '#/components/parameters/IdempotencyHeader' }], requestBody: { $ref: '#/components/requestBodies/FileCreateRequest' }, responses: { '201': { $ref: '#/components/responses/CreatedUploadIntent' }, '400': { $ref: '#/components/responses/Problem' }, '401': { $ref: '#/components/responses/Problem' }, '403': { $ref: '#/components/responses/Forbidden' }, '409': { $ref: '#/components/responses/Problem' }, '413': { $ref: '#/components/responses/UploadFileTooLarge' }, '415': { $ref: '#/components/responses/UploadUnsupportedMediaType' }, '428': { $ref: '#/components/responses/PreconditionRequired' }, '429': { $ref: '#/components/responses/RateLimited' }, '500': { $ref: '#/components/responses/Problem' }, '502': { $ref: '#/components/responses/Problem' }, '503': { $ref: '#/components/responses/Problem' } } }
  createPayment: { $ref: '#/x-operationTemplates/createResource', requestBody: { $ref: '#/components/requestBodies/PaymentCreateRequest' }, responses: { '201': { $ref: '#/components/responses/CreatedPayment' }, '202': { $ref: '#/components/responses/CommandStatusInProgress' }, '403': { $ref: '#/components/responses/Forbidden' }, '409': { $ref: '#/components/responses/Problem' }, '428': { $ref: '#/components/responses/PreconditionRequired' }, '400': { $ref: '#/components/responses/Problem' }, '401': { $ref: '#/components/responses/Problem' }, '429': { $ref: '#/components/responses/RateLimited' }, '500': { $ref: '#/components/responses/Problem' }, '502': { $ref: '#/components/responses/Problem' }, '503': { $ref: '#/components/responses/Problem' } } }
  createTask: { $ref: '#/x-operationTemplates/createResource', requestBody: { $ref: '#/components/requestBodies/TaskCreateRequest' }, responses: { '201': { $ref: '#/components/responses/CreatedTask' }, '202': { $ref: '#/components/responses/CommandStatusInProgress' }, '403': { $ref: '#/components/responses/Forbidden' }, '409': { $ref: '#/components/responses/Problem' }, '428': { $ref: '#/components/responses/PreconditionRequired' }, '400': { $ref: '#/components/responses/Problem' }, '401': { $ref: '#/components/responses/Problem' }, '429': { $ref: '#/components/responses/RateLimited' }, '500': { $ref: '#/components/responses/Problem' }, '502': { $ref: '#/components/responses/Problem' }, '503': { $ref: '#/components/responses/Problem' } } }
  updateResource:
    tags: [operations]
    operationId: updateResource
    x-safety: { csrf: required, idempotency: required, ifMatch: required }
    parameters: [{ $ref: '#/components/parameters/ResourceId' }, { $ref: '#/components/parameters/CsrfHeader' }, { $ref: '#/components/parameters/IdempotencyHeader' }, { $ref: '#/components/parameters/IfMatchHeader' }]
    requestBody: { $ref: '#/components/requestBodies/ResourceUpdateRequest' }
    responses: { '200': { $ref: '#/components/responses/Resource' }, '202': { $ref: '#/components/responses/CommandStatusInProgress' }, '403': { $ref: '#/components/responses/Forbidden' }, '409': { $ref: '#/components/responses/Problem' }, '428': { $ref: '#/components/responses/PreconditionRequired' }, '400': { $ref: '#/components/responses/Problem' }, '401': { $ref: '#/components/responses/Problem' }, '429': { $ref: '#/components/responses/RateLimited' }, '500': { $ref: '#/components/responses/Problem' }, '502': { $ref: '#/components/responses/Problem' }, '503': { $ref: '#/components/responses/Problem' } }
  updateProduct: { $ref: '#/x-operationTemplates/updateResource', requestBody: { $ref: '#/components/requestBodies/ProductUpdateRequest' }, responses: { '200': { $ref: '#/components/responses/Product' }, '202': { $ref: '#/components/responses/CommandStatusInProgress' }, '403': { $ref: '#/components/responses/Forbidden' }, '409': { $ref: '#/components/responses/Problem' }, '428': { $ref: '#/components/responses/PreconditionRequired' }, '400': { $ref: '#/components/responses/Problem' }, '401': { $ref: '#/components/responses/Problem' }, '429': { $ref: '#/components/responses/RateLimited' }, '500': { $ref: '#/components/responses/Problem' }, '502': { $ref: '#/components/responses/Problem' }, '503': { $ref: '#/components/responses/Problem' } } }
  updateSku: { $ref: '#/x-operationTemplates/updateResource', requestBody: { $ref: '#/components/requestBodies/SkuUpdateRequest' }, responses: { '200': { $ref: '#/components/responses/Sku' }, '202': { $ref: '#/components/responses/CommandStatusInProgress' }, '403': { $ref: '#/components/responses/Forbidden' }, '409': { $ref: '#/components/responses/Problem' }, '428': { $ref: '#/components/responses/PreconditionRequired' }, '400': { $ref: '#/components/responses/Problem' }, '401': { $ref: '#/components/responses/Problem' }, '429': { $ref: '#/components/responses/RateLimited' }, '500': { $ref: '#/components/responses/Problem' }, '502': { $ref: '#/components/responses/Problem' }, '503': { $ref: '#/components/responses/Problem' } } }
  updateOrder: { $ref: '#/x-operationTemplates/updateResource', requestBody: { $ref: '#/components/requestBodies/OrderUpdateRequest' }, responses: { '200': { $ref: '#/components/responses/Order' }, '202': { $ref: '#/components/responses/CommandStatusInProgress' }, '403': { $ref: '#/components/responses/Forbidden' }, '409': { $ref: '#/components/responses/Problem' }, '428': { $ref: '#/components/responses/PreconditionRequired' }, '400': { $ref: '#/components/responses/Problem' }, '401': { $ref: '#/components/responses/Problem' }, '429': { $ref: '#/components/responses/RateLimited' }, '500': { $ref: '#/components/responses/Problem' }, '502': { $ref: '#/components/responses/Problem' }, '503': { $ref: '#/components/responses/Problem' } } }
  updateDocument: { $ref: '#/x-operationTemplates/updateResource', requestBody: { $ref: '#/components/requestBodies/DocumentUpdateRequest' }, responses: { '200': { $ref: '#/components/responses/Document' }, '202': { $ref: '#/components/responses/CommandStatusInProgress' }, '403': { $ref: '#/components/responses/Forbidden' }, '409': { $ref: '#/components/responses/Problem' }, '428': { $ref: '#/components/responses/PreconditionRequired' }, '400': { $ref: '#/components/responses/Problem' }, '401': { $ref: '#/components/responses/Problem' }, '429': { $ref: '#/components/responses/RateLimited' }, '500': { $ref: '#/components/responses/Problem' }, '502': { $ref: '#/components/responses/Problem' }, '503': { $ref: '#/components/responses/Problem' } } }
  updateCommand:
    tags: [operations]
    operationId: updateCommand
    x-safety: { csrf: required, idempotency: required, ifMatch: required }
    parameters: [{ $ref: '#/components/parameters/ResourceId' }, { $ref: '#/components/parameters/CsrfHeader' }, { $ref: '#/components/parameters/IdempotencyHeader' }, { $ref: '#/components/parameters/IfMatchHeader' }]
    requestBody: { $ref: '#/components/requestBodies/ResourceCommandRequest' }
    responses: { '200': { $ref: '#/components/responses/Resource' }, '202': { $ref: '#/components/responses/CommandStatusInProgress' }, '403': { $ref: '#/components/responses/Forbidden' }, '409': { $ref: '#/components/responses/Problem' }, '428': { $ref: '#/components/responses/PreconditionRequired' }, '400': { $ref: '#/components/responses/Problem' }, '401': { $ref: '#/components/responses/Problem' }, '429': { $ref: '#/components/responses/RateLimited' }, '500': { $ref: '#/components/responses/Problem' }, '502': { $ref: '#/components/responses/Problem' }, '503': { $ref: '#/components/responses/Problem' } }
  orderCommand: { $ref: '#/x-operationTemplates/updateCommand', requestBody: { $ref: '#/components/requestBodies/OrderCommandRequest' }, responses: { '200': { $ref: '#/components/responses/Order' }, '202': { $ref: '#/components/responses/CommandStatusInProgress' }, '403': { $ref: '#/components/responses/Forbidden' }, '409': { $ref: '#/components/responses/Problem' }, '428': { $ref: '#/components/responses/PreconditionRequired' }, '400': { $ref: '#/components/responses/Problem' }, '401': { $ref: '#/components/responses/Problem' }, '429': { $ref: '#/components/responses/RateLimited' }, '500': { $ref: '#/components/responses/Problem' }, '502': { $ref: '#/components/responses/Problem' }, '503': { $ref: '#/components/responses/Problem' } } }
  paymentCommand: { $ref: '#/x-operationTemplates/updateCommand', requestBody: { $ref: '#/components/requestBodies/PaymentCommandRequest' }, responses: { '200': { $ref: '#/components/responses/Payment' }, '202': { $ref: '#/components/responses/CommandStatusInProgress' }, '403': { $ref: '#/components/responses/Forbidden' }, '409': { $ref: '#/components/responses/Problem' }, '428': { $ref: '#/components/responses/PreconditionRequired' }, '400': { $ref: '#/components/responses/Problem' }, '401': { $ref: '#/components/responses/Problem' }, '429': { $ref: '#/components/responses/RateLimited' }, '500': { $ref: '#/components/responses/Problem' }, '502': { $ref: '#/components/responses/Problem' }, '503': { $ref: '#/components/responses/Problem' } } }
  documentCommand: { $ref: '#/x-operationTemplates/updateCommand', requestBody: { $ref: '#/components/requestBodies/DocumentCommandRequest' }, responses: { '200': { $ref: '#/components/responses/Document' }, '202': { $ref: '#/components/responses/CommandStatusInProgress' }, '403': { $ref: '#/components/responses/Forbidden' }, '409': { $ref: '#/components/responses/Problem' }, '428': { $ref: '#/components/responses/PreconditionRequired' }, '400': { $ref: '#/components/responses/Problem' }, '401': { $ref: '#/components/responses/Problem' }, '429': { $ref: '#/components/responses/RateLimited' }, '500': { $ref: '#/components/responses/Problem' }, '502': { $ref: '#/components/responses/Problem' }, '503': { $ref: '#/components/responses/Problem' } } }
  taskCommand: { $ref: '#/x-operationTemplates/updateCommand', requestBody: { $ref: '#/components/requestBodies/TaskCommandRequest' }, responses: { '200': { $ref: '#/components/responses/Task' }, '202': { $ref: '#/components/responses/CommandStatusInProgress' }, '403': { $ref: '#/components/responses/Forbidden' }, '409': { $ref: '#/components/responses/Problem' }, '428': { $ref: '#/components/responses/PreconditionRequired' }, '400': { $ref: '#/components/responses/Problem' }, '401': { $ref: '#/components/responses/Problem' }, '429': { $ref: '#/components/responses/RateLimited' }, '500': { $ref: '#/components/responses/Problem' }, '502': { $ref: '#/components/responses/Problem' }, '503': { $ref: '#/components/responses/Problem' } } }
  inventoryCommand: { $ref: '#/x-operationTemplates/updateCommand', requestBody: { $ref: '#/components/requestBodies/InventoryCommandRequestTyped' }, responses: { '200': { $ref: '#/components/responses/InventoryOperation' }, '202': { $ref: '#/components/responses/CommandStatusInProgress' }, '403': { $ref: '#/components/responses/Forbidden' }, '409': { $ref: '#/components/responses/Problem' }, '428': { $ref: '#/components/responses/PreconditionRequired' }, '400': { $ref: '#/components/responses/Problem' }, '401': { $ref: '#/components/responses/Problem' }, '429': { $ref: '#/components/responses/RateLimited' }, '500': { $ref: '#/components/responses/Problem' }, '502': { $ref: '#/components/responses/Problem' }, '503': { $ref: '#/components/responses/Problem' } } }
  fileCommand: { $ref: '#/x-operationTemplates/updateCommand', requestBody: { $ref: '#/components/requestBodies/FileCommandRequest' }, responses: { '200': { $ref: '#/components/responses/File' }, '202': { $ref: '#/components/responses/CommandStatusInProgress' }, '403': { $ref: '#/components/responses/Forbidden' }, '409': { $ref: '#/components/responses/Problem' }, '428': { $ref: '#/components/responses/PreconditionRequired' }, '400': { $ref: '#/components/responses/Problem' }, '401': { $ref: '#/components/responses/Problem' }, '429': { $ref: '#/components/responses/RateLimited' }, '500': { $ref: '#/components/responses/Problem' }, '502': { $ref: '#/components/responses/Problem' }, '503': { $ref: '#/components/responses/Problem' } } }
  completeUpload: { $ref: '#/x-operationTemplates/fileCommand', responses: { '200': { $ref: '#/components/responses/File' }, '202': { $ref: '#/components/responses/CommandStatusInProgress' }, '403': { $ref: '#/components/responses/Forbidden' }, '404': { $ref: '#/components/responses/Problem' }, '409': { $ref: '#/components/responses/Problem' }, '428': { $ref: '#/components/responses/PreconditionRequired' }, '400': { $ref: '#/components/responses/Problem' }, '401': { $ref: '#/components/responses/Problem' }, '429': { $ref: '#/components/responses/RateLimited' }, '500': { $ref: '#/components/responses/Problem' }, '502': { $ref: '#/components/responses/Problem' }, '503': { $ref: '#/components/responses/Problem' } } }
  listProducts: { tags: [catalog], operationId: listProducts, parameters: [{ $ref: '#/components/parameters/PageAfter' }, { $ref: '#/components/parameters/PageSize' }, { $ref: '#/components/parameters/Sort' }, { $ref: '#/components/parameters/FilterStatus' }], responses: { '200': { $ref: '#/components/responses/ProductPage' }, '400': { $ref: '#/components/responses/Problem' }, '401': { $ref: '#/components/responses/Problem' }, '429': { $ref: '#/components/responses/RateLimited' }, '500': { $ref: '#/components/responses/Problem' }, '502': { $ref: '#/components/responses/Problem' }, '503': { $ref: '#/components/responses/Problem' } } }
  getProduct: { tags: [catalog], operationId: getProduct, parameters: [{ $ref: '#/components/parameters/ResourceId' }], responses: { '200': { $ref: '#/components/responses/Product' }, '404': { $ref: '#/components/responses/Problem' }, '400': { $ref: '#/components/responses/Problem' }, '401': { $ref: '#/components/responses/Problem' }, '429': { $ref: '#/components/responses/RateLimited' }, '500': { $ref: '#/components/responses/Problem' }, '502': { $ref: '#/components/responses/Problem' }, '503': { $ref: '#/components/responses/Problem' } } }
  listSkus: { tags: [catalog], operationId: listSkus, parameters: [{ $ref: '#/components/parameters/PageAfter' }, { $ref: '#/components/parameters/PageSize' }, { $ref: '#/components/parameters/Sort' }, { $ref: '#/components/parameters/FilterStatus' }], responses: { '200': { $ref: '#/components/responses/SkuPage' }, '400': { $ref: '#/components/responses/Problem' }, '401': { $ref: '#/components/responses/Problem' }, '429': { $ref: '#/components/responses/RateLimited' }, '500': { $ref: '#/components/responses/Problem' }, '502': { $ref: '#/components/responses/Problem' }, '503': { $ref: '#/components/responses/Problem' } } }
  getSku: { tags: [catalog], operationId: getSku, parameters: [{ $ref: '#/components/parameters/ResourceId' }], responses: { '200': { $ref: '#/components/responses/Sku' }, '404': { $ref: '#/components/responses/Problem' }, '400': { $ref: '#/components/responses/Problem' }, '401': { $ref: '#/components/responses/Problem' }, '429': { $ref: '#/components/responses/RateLimited' }, '500': { $ref: '#/components/responses/Problem' }, '502': { $ref: '#/components/responses/Problem' }, '503': { $ref: '#/components/responses/Problem' } } }
  listOrders: { tags: [orders], operationId: listOrders, parameters: [{ $ref: '#/components/parameters/PageAfter' }, { $ref: '#/components/parameters/PageSize' }, { $ref: '#/components/parameters/Sort' }, { $ref: '#/components/parameters/FilterStatus' }], responses: { '200': { $ref: '#/components/responses/OrderPage' }, '400': { $ref: '#/components/responses/Problem' }, '401': { $ref: '#/components/responses/Problem' }, '429': { $ref: '#/components/responses/RateLimited' }, '500': { $ref: '#/components/responses/Problem' }, '502': { $ref: '#/components/responses/Problem' }, '503': { $ref: '#/components/responses/Problem' } } }
  getOrder: { tags: [orders], operationId: getOrder, parameters: [{ $ref: '#/components/parameters/ResourceId' }], responses: { '200': { $ref: '#/components/responses/Order' }, '404': { $ref: '#/components/responses/Problem' }, '400': { $ref: '#/components/responses/Problem' }, '401': { $ref: '#/components/responses/Problem' }, '429': { $ref: '#/components/responses/RateLimited' }, '500': { $ref: '#/components/responses/Problem' }, '502': { $ref: '#/components/responses/Problem' }, '503': { $ref: '#/components/responses/Problem' } } }
  listInventory: { tags: [inventory], operationId: listInventory, parameters: [{ $ref: '#/components/parameters/PageAfter' }, { $ref: '#/components/parameters/PageSize' }, { $ref: '#/components/parameters/Sort' }, { $ref: '#/components/parameters/FilterStatus' }, { $ref: '#/components/parameters/FilterSkuId' }, { $ref: '#/components/parameters/FilterLocationId' }], responses: { '200': { $ref: '#/components/responses/InventoryPage' }, '400': { $ref: '#/components/responses/Problem' }, '401': { $ref: '#/components/responses/Problem' }, '429': { $ref: '#/components/responses/RateLimited' }, '500': { $ref: '#/components/responses/Problem' }, '502': { $ref: '#/components/responses/Problem' }, '503': { $ref: '#/components/responses/Problem' } } }
  listInventoryBalances: { $ref: '#/x-operationTemplates/listInventory', responses: { '200': { $ref: '#/components/responses/InventoryBalancePage' }, '400': { $ref: '#/components/responses/Problem' }, '401': { $ref: '#/components/responses/Problem' }, '429': { $ref: '#/components/responses/RateLimited' }, '500': { $ref: '#/components/responses/Problem' }, '502': { $ref: '#/components/responses/Problem' }, '503': { $ref: '#/components/responses/Problem' } } }
  listInventoryMovements: { $ref: '#/x-operationTemplates/listInventory', responses: { '200': { $ref: '#/components/responses/InventoryMovementPage' }, '400': { $ref: '#/components/responses/Problem' }, '401': { $ref: '#/components/responses/Problem' }, '429': { $ref: '#/components/responses/RateLimited' }, '500': { $ref: '#/components/responses/Problem' }, '502': { $ref: '#/components/responses/Problem' }, '503': { $ref: '#/components/responses/Problem' } } }
  listInventoryReservations: { $ref: '#/x-operationTemplates/listInventory', responses: { '200': { $ref: '#/components/responses/InventoryReservationPage' }, '400': { $ref: '#/components/responses/Problem' }, '401': { $ref: '#/components/responses/Problem' }, '429': { $ref: '#/components/responses/RateLimited' }, '500': { $ref: '#/components/responses/Problem' }, '502': { $ref: '#/components/responses/Problem' }, '503': { $ref: '#/components/responses/Problem' } } }
  listInventoryObservations: { $ref: '#/x-operationTemplates/listInventory', responses: { '200': { $ref: '#/components/responses/InventoryObservationPage' }, '400': { $ref: '#/components/responses/Problem' }, '401': { $ref: '#/components/responses/Problem' }, '429': { $ref: '#/components/responses/RateLimited' }, '500': { $ref: '#/components/responses/Problem' }, '502': { $ref: '#/components/responses/Problem' }, '503': { $ref: '#/components/responses/Problem' } } }
  getInventory: { tags: [inventory], operationId: getInventory, parameters: [{ $ref: '#/components/parameters/ResourceId' }], responses: { '200': { $ref: '#/components/responses/InventoryReservation' }, '404': { $ref: '#/components/responses/Problem' }, '400': { $ref: '#/components/responses/Problem' }, '401': { $ref: '#/components/responses/Problem' }, '429': { $ref: '#/components/responses/RateLimited' }, '500': { $ref: '#/components/responses/Problem' }, '502': { $ref: '#/components/responses/Problem' }, '503': { $ref: '#/components/responses/Problem' } } }
  getInventoryOperation: { tags: [inventory], operationId: getInventoryOperation, parameters: [{ $ref: '#/components/parameters/ResourceId' }], responses: { '200': { $ref: '#/components/responses/InventoryOperation' }, '404': { $ref: '#/components/responses/Problem' }, '400': { $ref: '#/components/responses/Problem' }, '401': { $ref: '#/components/responses/Problem' }, '429': { $ref: '#/components/responses/RateLimited' }, '500': { $ref: '#/components/responses/Problem' }, '502': { $ref: '#/components/responses/Problem' }, '503': { $ref: '#/components/responses/Problem' } } }
  listPayments: { tags: [payments], operationId: listPayments, parameters: [{ $ref: '#/components/parameters/PageAfter' }, { $ref: '#/components/parameters/PageSize' }, { $ref: '#/components/parameters/Sort' }, { $ref: '#/components/parameters/FilterStatus' }, { $ref: '#/components/parameters/FilterOrderId' }], responses: { '200': { $ref: '#/components/responses/PaymentPage' }, '400': { $ref: '#/components/responses/Problem' }, '401': { $ref: '#/components/responses/Problem' }, '429': { $ref: '#/components/responses/RateLimited' }, '500': { $ref: '#/components/responses/Problem' }, '502': { $ref: '#/components/responses/Problem' }, '503': { $ref: '#/components/responses/Problem' } } }
  getPayment: { tags: [payments], operationId: getPayment, parameters: [{ $ref: '#/components/parameters/ResourceId' }], responses: { '200': { $ref: '#/components/responses/Payment' }, '404': { $ref: '#/components/responses/Problem' }, '400': { $ref: '#/components/responses/Problem' }, '401': { $ref: '#/components/responses/Problem' }, '429': { $ref: '#/components/responses/RateLimited' }, '500': { $ref: '#/components/responses/Problem' }, '502': { $ref: '#/components/responses/Problem' }, '503': { $ref: '#/components/responses/Problem' } } }
  getFile: { tags: [files], operationId: getFile, parameters: [{ $ref: '#/components/parameters/ResourceId' }], responses: { '200': { $ref: '#/components/responses/File' }, '404': { $ref: '#/components/responses/Problem' }, '400': { $ref: '#/components/responses/Problem' }, '401': { $ref: '#/components/responses/Problem' }, '429': { $ref: '#/components/responses/RateLimited' }, '500': { $ref: '#/components/responses/Problem' }, '502': { $ref: '#/components/responses/Problem' }, '503': { $ref: '#/components/responses/Problem' } } }
  listDocuments: { tags: [documents], operationId: listDocuments, parameters: [{ name: orderId, in: path, required: true, schema: { $ref: '#/components/schemas/Uuid' } }, { $ref: '#/components/parameters/PageAfter' }, { $ref: '#/components/parameters/PageSize' }, { $ref: '#/components/parameters/Sort' }, { $ref: '#/components/parameters/FilterStatus' }], responses: { '200': { $ref: '#/components/responses/DocumentPage' }, '400': { $ref: '#/components/responses/Problem' }, '401': { $ref: '#/components/responses/Problem' }, '429': { $ref: '#/components/responses/RateLimited' }, '500': { $ref: '#/components/responses/Problem' }, '502': { $ref: '#/components/responses/Problem' }, '503': { $ref: '#/components/responses/Problem' } } }
  getDocument: { tags: [documents], operationId: getDocument, parameters: [{ $ref: '#/components/parameters/ResourceId' }], responses: { '200': { $ref: '#/components/responses/Document' }, '404': { $ref: '#/components/responses/Problem' }, '400': { $ref: '#/components/responses/Problem' }, '401': { $ref: '#/components/responses/Problem' }, '429': { $ref: '#/components/responses/RateLimited' }, '500': { $ref: '#/components/responses/Problem' }, '502': { $ref: '#/components/responses/Problem' }, '503': { $ref: '#/components/responses/Problem' } } }
  listTasks: { tags: [operations], operationId: listTasks, parameters: [{ $ref: '#/components/parameters/PageAfter' }, { $ref: '#/components/parameters/PageSize' }, { $ref: '#/components/parameters/Sort' }, { $ref: '#/components/parameters/FilterStatus' }, { $ref: '#/components/parameters/FilterAssigneeUserId' }], responses: { '200': { $ref: '#/components/responses/TaskPage' }, '400': { $ref: '#/components/responses/Problem' }, '401': { $ref: '#/components/responses/Problem' }, '429': { $ref: '#/components/responses/RateLimited' }, '500': { $ref: '#/components/responses/Problem' }, '502': { $ref: '#/components/responses/Problem' }, '503': { $ref: '#/components/responses/Problem' } } }
  getTask: { tags: [operations], operationId: getTask, parameters: [{ $ref: '#/components/parameters/ResourceId' }], responses: { '200': { $ref: '#/components/responses/Task' }, '404': { $ref: '#/components/responses/Problem' }, '400': { $ref: '#/components/responses/Problem' }, '401': { $ref: '#/components/responses/Problem' }, '429': { $ref: '#/components/responses/RateLimited' }, '500': { $ref: '#/components/responses/Problem' }, '502': { $ref: '#/components/responses/Problem' }, '503': { $ref: '#/components/responses/Problem' } } }
  listAudit: { tags: [audit], operationId: listAuditEvents, parameters: [{ $ref: '#/components/parameters/PageAfter' }, { $ref: '#/components/parameters/PageSize' }, { $ref: '#/components/parameters/Sort' }, { $ref: '#/components/parameters/FilterActorUserId' }, { $ref: '#/components/parameters/FilterAction' }, { $ref: '#/components/parameters/FilterResourceType' }], responses: { '200': { $ref: '#/components/responses/AuditEventPage' }, '400': { $ref: '#/components/responses/Problem' }, '401': { $ref: '#/components/responses/Problem' }, '429': { $ref: '#/components/responses/RateLimited' }, '500': { $ref: '#/components/responses/Problem' }, '502': { $ref: '#/components/responses/Problem' }, '503': { $ref: '#/components/responses/Problem' } } }
  createDocument:
    tags: [documents]
    operationId: createDocument
    x-safety: { csrf: required, idempotency: required, ifMatch: required }
    parameters: [{ name: orderId, in: path, required: true, schema: { $ref: '#/components/schemas/Uuid' } }, { $ref: '#/components/parameters/CsrfHeader' }, { $ref: '#/components/parameters/IdempotencyHeader' }, { $ref: '#/components/parameters/IfMatchHeader' }]
    requestBody: { $ref: '#/components/requestBodies/DocumentCreateRequest' }
    responses: { '201': { $ref: '#/components/responses/CreatedDocument' }, '202': { $ref: '#/components/responses/CommandStatusInProgress' }, '403': { $ref: '#/components/responses/Forbidden' }, '409': { $ref: '#/components/responses/Problem' }, '428': { $ref: '#/components/responses/PreconditionRequired' }, '400': { $ref: '#/components/responses/Problem' }, '401': { $ref: '#/components/responses/Problem' }, '429': { $ref: '#/components/responses/RateLimited' }, '500': { $ref: '#/components/responses/Problem' }, '502': { $ref: '#/components/responses/Problem' }, '503': { $ref: '#/components/responses/Problem' } }
`,O=M(H),j=K(O);class _{constructor(n){C(this,"baseUrl");C(this,"fetchImpl");this.options=n,this.baseUrl=(n.baseUrl??"/api/v1").replace(/\/$/,""),this.fetchImpl=n.fetch??globalThis.fetch.bind(globalThis)}async call(n,s={}){const t=j[n];if(t===void 0)throw new Error(`Unknown generated operationId: ${String(n)}.`);B(t,s,this.options.validator);const o=J(t.path,s.pathParams),r=/^https?:\/\//i.test(this.baseUrl),p=r?new URL(`${this.baseUrl}${o}`):new URL(`${this.baseUrl}${o}`,"http://contract-client.invalid"),a={...s.query};for(const[u,h]of Object.entries(t.queryParams))a[u]===void 0&&d(h.schema)&&h.schema.default!==void 0&&(a[u]=h.schema.default);for(const[u,h]of Object.entries(a))if(h!==void 0)if(Array.isArray(h))for(const P of h)p.searchParams.append(u,String(P));else p.searchParams.set(u,String(h));const i=new Headers({Accept:"application/json",...s.headers}),m=s.body!==void 0;m&&!i.has("content-type")&&i.set("content-type","application/json");const f=await this.fetchImpl(r?p.toString():`${p.pathname}${p.search}`,{method:t.method.toUpperCase(),credentials:"include",headers:i,...m?{body:JSON.stringify(s.body)}:{}}),l=t.responses[String(f.status)];if(l===void 0)throw new Error(`Unexpected HTTP ${f.status} response.`);const c=await V(f);if(z(f,l,this.options.validator),l.schema===void 0&&c!==void 0)throw new Error(`Unexpected response body for HTTP ${f.status}.`);const $=X(f,l);if(!f.ok){const u=l.schema;throw!d(c)||typeof c.status!="number"||c.status!==f.status?new Error(`Problem status does not match HTTP status ${f.status}.`):u===void 0||!this.options.validator.validate(u,c)?new Error(`Invalid ${u??"error"} response.`):new x(f.status,c,$)}if(l.schema!==void 0&&!this.options.validator.validate(l.schema,c))throw new Error(`Invalid ${l.schema} response.`);if(n==="createUploadIntent"&&f.status===201&&d(c)){const u=c.href;if($.Location!==u)throw new Error("Upload intent Location must equal body href.");if($["Content-Location"]!==void 0&&$["Content-Location"]!==u)throw new Error("Upload intent Content-Location must equal body href.")}return{status:f.status,data:c,headers:$}}}function B(e,n,s){var p;const t=n.pathParams??{};for(const a of Object.keys(e.pathParams)){const i=t[a];if(i===void 0)throw new Error(`Missing path parameter: ${a}`);const m=(p=e.pathParams[a])==null?void 0:p.schema;if(m!==void 0&&!I(m,i,s))throw new Error(`Invalid path parameter: ${a}`)}for(const a of Object.keys(t))if(!(a in e.pathParams))throw new Error(`Unknown path parameter: ${a}`);const o=n.query??{};for(const a of Object.keys(e.queryParams)){const i=e.queryParams[a],m=o[a];if(i!=null&&i.required&&m===void 0)throw new Error(`Missing query parameter: ${a}`);if(m!==void 0&&(i==null?void 0:i.schema)!==void 0&&!I(i.schema,m,s))throw new Error(`Invalid query parameter: ${a}`)}for(const a of Object.keys(o))if(!(a in e.queryParams))throw new Error(`Unknown query parameter: ${a}`);const r=n.headers??{};for(const[a,i]of Object.entries(e.headers)){const m=G(r,a);if(i.required&&m===void 0)throw new Error(`Missing required header: ${a}`);if(m!==void 0&&i.schema!==void 0&&!I(i.schema,m,s))throw new Error(`Invalid header: ${a}`)}if(e.requestSchema!==void 0){if(n.body===void 0||!s.validate(e.requestSchema,n.body))throw new Error(`Invalid ${e.requestSchema} request body.`)}else if(n.body!==void 0)throw new Error(`Operation ${e.path} does not accept a request body.`)}function I(e,n,s){return typeof e=="string"?s.validate(e,n):s.validateSchema(e,n)}async function V(e){const n=await e.text();if(n.length!==0)try{return JSON.parse(n)}catch{throw new Error("Response body is not valid JSON.")}}function z(e,n,s){var t,o;if(n.contentType!==void 0&&((o=(t=e.headers.get("content-type"))==null?void 0:t.split(";",1)[0])==null?void 0:o.trim())!==n.contentType)throw new Error(`Unexpected response content type: ${e.headers.get("content-type")??"missing"}.`);if(n.schema===void 0&&e.headers.has("content-type"))throw new Error("Unexpected response content type for a bodyless response.");for(const[r,p]of Object.entries(n.headers)){const a=e.headers.get(r);if(a===null){if(p.required)throw new Error(`Missing required response header: ${r}`);continue}if(p.schema!==void 0&&!I(p.schema,a,s))throw new Error(`Invalid response header ${r}.`)}}function X(e,n){return Object.fromEntries(Object.keys(n.headers).flatMap(s=>{const t=e.headers.get(s);return t===null?[]:[[s,t]]}))}function G(e,n){var t;const s=n.toLowerCase();return(t=Object.entries(e).find(([o])=>o.toLowerCase()===s))==null?void 0:t[1]}function J(e,n){return e.replace(/\{([^}]+)\}/g,(s,t)=>{const o=n==null?void 0:n[t];if(o===void 0)throw new Error(`Missing path parameter: ${t}`);return encodeURIComponent(o)})}function K(e){const n=d(e["x-operationTemplates"])?e["x-operationTemplates"]:{},s=d(e.paths)?e.paths:{},t={};for(const[o,r]of Object.entries(s))if(!(!d(r)||r.$ref!==void 0))for(const p of["get","put","post","delete","patch","options","head","trace"]){const a=r[p];if(!d(a))continue;const i=D(a,n);typeof i.operationId=="string"&&(t[i.operationId]=Y(e,o,p.toUpperCase(),i))}return t}function D(e,n){if(typeof e.$ref!="string")return e;const s=n[e.$ref.slice(23)];if(!d(s))throw new Error(`Unknown operation template ${e.$ref}.`);const{$ref:t,...o}=s,r=typeof s.$ref=="string"?D(s,n):s,{$ref:p,...a}=e;return{...r,...o,...a}}function Y(e,n,s,t){const o=Array.isArray(t.parameters)?t.parameters.map(m=>g(e,m)).filter(d):[],r=t.requestBody===void 0?void 0:g(e,t.requestBody),p=d(t.responses)?Object.fromEntries(Object.entries(t.responses).map(([m,f])=>{const l=g(e,f),c=d(l.content)?l.content:void 0,$=(c==null?void 0:c["application/json"])!==void 0?"application/json":(c==null?void 0:c["application/problem+json"])!==void 0?"application/problem+json":void 0,u=$===void 0||c===void 0?void 0:c[$],h=d(u)&&d(u.schema)?b(u.schema):void 0,P=d(l.headers)?Object.fromEntries(Object.entries(l.headers).map(([y,F])=>{const R=g(e,F),q=d(R.schema)?R.schema:void 0;return[y,{required:R["x-required"]===!0,...q===void 0?{}:{schema:b(q)??q}}]})):{};return[m,{...h===void 0?{}:{schema:h},...$===void 0?{}:{contentType:$},headers:P,requiredHeaders:Object.entries(P).filter(([,y])=>y.required).map(([y])=>y)}]})):{},a=d(r==null?void 0:r.content)?r.content["application/json"]:void 0,i=d(a)&&d(a.schema)?b(a.schema):void 0;return{method:s,path:n,pathParams:Object.fromEntries(o.filter(m=>m.in==="path").map(m=>[String(m.name),v(m)])),queryParams:Object.fromEntries(o.filter(m=>m.in==="query").map(m=>[String(m.name),v(m)])),headers:Object.fromEntries(o.filter(m=>m.in==="header").map(m=>[String(m.name),v(m)])),...i===void 0?{}:{requestSchema:i},responses:p}}function v(e){const n=d(e.schema)?e.schema:void 0;return{required:e.required===!0,...n===void 0?{}:{schema:b(n)??n},...typeof(n==null?void 0:n.type)=="string"?{type:n.type}:{}}}function g(e,n){if(!d(n)||typeof n.$ref!="string"||!n.$ref.startsWith("#/"))return d(n)?n:{};const s=n.$ref.slice(2).split("/").reduce((t,o)=>d(t)?t[o]:void 0,e);return d(s)?{...s,...n}:n}function b(e){const n="#/components/schemas/";return typeof(e==null?void 0:e.$ref)=="string"&&e.$ref.startsWith(n)?e.$ref.slice(n.length):void 0}function d(e){return typeof e=="object"&&e!==null&&!Array.isArray(e)}const Z=w(O),T="/api/v1";function ie(e={}){const n=e.fetch??globalThis.fetch.bind(globalThis);let s;async function t(o,r,p){return new _({baseUrl:e.baseUrl??T,validator:Z,fetch:async(i,m)=>{const f={...m};return p!==void 0&&(f.signal=p),n(i,f)}}).call(o,r)}return{async bootstrap(o){const r=await t("getCsrfToken",{},o);s=r.data.csrfToken;try{const p=await t("getCurrentSession",{},o);return s=p.data.csrfToken,{authenticated:!0,user:S(p.data),identity:A(p.data),csrfToken:p.data.csrfToken}}catch(p){if(p instanceof x&&p.status===401)return{authenticated:!1,csrfToken:r.data.csrfToken};throw p}},async login(o,r){s=(await t("getCsrfToken",{},r)).data.csrfToken;const a=await t("createSession",{headers:{"X-CSRF-Token":s},body:{provider:"LOCAL_PASSWORD",username:o.email,password:o.password}},r);return s=a.data.csrfToken,{user:S(a.data),identity:A(a.data),csrfToken:a.data.csrfToken}},async logout(o,r){const p=r??s;if(p===void 0)throw new Error("CSRF token is required before logout.");await t("deleteCurrentSession",{headers:{"X-CSRF-Token":p}},o),s=void 0},async rotateCsrf(o){const r=await t("getCsrfToken",{},o);return s=r.data.csrfToken,{csrfToken:r.data.csrfToken}},async rotateCsrfV2(o){const{requestV2:r}=await E(async()=>{const{requestV2:a}=await import("./v2-runtime-adapter-CInAwYuY.js");return{requestV2:a}},__vite__mapDeps([0,1,2,3]));return{csrfToken:(await r({apiVersion:"v2",method:"GET",href:"/api/v2/auth/csrf",operationId:"getCsrfTokenV2",requiresCsrf:!1},n,o,e.baseUrl)).data.csrfToken}},async request(o,r){if(o.apiVersion==="v2"){const{requestV2:i}=await E(async()=>{const{requestV2:m}=await import("./v2-runtime-adapter-CInAwYuY.js");return{requestV2:m}},__vite__mapDeps([0,1,2,3]));return i(o,n,r,e.baseUrl)}const p=W(o);return await t(p.operationId,p.input,r)}}}function W(e){const n=typeof location>"u"?"http://localhost":location.origin,s=new URL(e.href,n);if(s.origin!==n||!s.pathname.startsWith(`${T}/`))throw new Error(`Unsafe API href: ${e.href}`);const t=s.pathname.slice(T.length)||"/",o=e.method.toLowerCase(),r=Object.entries(j),p=e.operationId===void 0?void 0:r.find(([c])=>c===e.operationId);if(e.operationId!==void 0&&p===void 0)throw new Error(`Unknown generated operationId: ${e.operationId}.`);const i=(p===void 0?r:[p]).sort((c,$)=>$[1].path.length-c[1].path.length).map(([c,$])=>({operationId:c,operation:$,match:Q($.path,t)})).find(c=>c.operation.method.toLowerCase()===o&&c.match!==void 0);if(i===void 0||i.match===void 0)throw e.operationId!==void 0?new Error(`operationId ${e.operationId} does not match ${e.method} ${t}.`):new Error(`No generated operation matches ${e.method} ${t}.`);const m=ee(s.searchParams,i.operation.queryParams),f=e.body===void 0?void 0:typeof e.body=="string"?se(e.body):e.body,l={pathParams:i.match,...Object.keys(m).length>0?{query:m}:{},...e.headers!==void 0?{headers:e.headers}:{},...f!==void 0?{body:f}:{}};return{operationId:i.operationId,input:l}}function Q(e,n){const s=[],t=e.split("/").map(r=>r.startsWith("{")&&r.endsWith("}")?(s.push(r.slice(1,-1)),"([^/]+)"):re(r)).join("/"),o=new RegExp(`^${t}$`).exec(n);if(o!==null)return Object.fromEntries(s.map((r,p)=>[r,decodeURIComponent(o[p+1]??"")]))}function ee(e,n){const s={};for(const[t,o]of e.entries()){if(!(t in n))throw new Error(`Unknown query parameter: ${t}`);const r=s[t];r===void 0?s[t]=o:Array.isArray(r)?r.push(o):s[t]=[r,o]}return Object.fromEntries(Object.entries(s).map(([t,o])=>[t,ne(o,n[t],t)]))}function ne(e,n,s){if(n===void 0)throw new Error("Unknown query parameter.");const t=n.schema,o=U(t)?t:void 0,r=n.type??(typeof(o==null?void 0:o.type)=="string"?o.type:void 0);if(r==="array"){const p=Array.isArray(e)?e:[e],a=U(o==null?void 0:o.items)?o.items:void 0,i=typeof(a==null?void 0:a.type)=="string"?a.type:"string";return p.map(m=>L(m,i,s))}if(Array.isArray(e))throw new Error(`Repeated scalar query parameter: ${s}`);return L(Array.isArray(e)?e[0]??"":e,r??"string",s)}function L(e,n,s){if(n==="integer"){const t=Number(e);if(!Number.isInteger(t))throw new Error(`Invalid integer query parameter: ${s}`);return t}if(n==="number"){const t=Number(e);if(!Number.isFinite(t))throw new Error(`Invalid number query parameter: ${s}`);return t}if(n==="boolean"){if(e==="true")return!0;if(e==="false")return!1;throw new Error(`Invalid boolean query parameter: ${s}`)}return e}function se(e){try{return JSON.parse(e)}catch{throw new Error("Canonical request body is not valid JSON.")}}function S(e){const n=e.user.data,s=te(n.role),t=oe(n.displayName,n.name,n.username);if(t===void 0)throw new Error("Session user is missing a display name.");return{id:e.user.id,organizationId:e.organizationId,displayName:t,...s===void 0?{}:{role:s}}}function A(e){return{userId:e.user.id,organizationId:e.organizationId,capabilities:[...e.capabilities],scopeSummary:{...e.scopeSummary},authzVersion:e.authzVersion,serverSessionEpoch:e.sessionEpoch}}function te(e){if(e==="super-admin"||e==="team-admin"||e==="sales"||e==="customer")return e;if(e==="SUPER_ADMIN")return"super-admin";if(e==="GROUP_LEADER"||e==="TEAM_ADMIN")return"team-admin"}function oe(...e){return e.find(n=>typeof n=="string"&&n.length>0)}function re(e){return e.replace(/[.*+?^${}()|[\]\\]/g,"\\$&")}function U(e){return typeof e=="object"&&e!==null&&!Array.isArray(e)}export{ie as createGeneratedContractAdapter};
