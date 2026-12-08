import 'reflect-metadata';
import pg from 'pg';
import type { FastifyInstance } from 'fastify';
import { createApp } from '../../apps/api/src/main.js';
import { ControlledAuthenticationProvider, hashControlledPassword } from '../../apps/api/src/modules/identity/application/controlled-authentication.provider.js';

describe('Inventory / Receivables HTTP PostgreSQL vertical slice', () => {
  const organizationId = '00000000-0000-4000-8000-000000000701';
  const actorId = '00000000-0000-4000-8000-000000000702';
  let pool: pg.Pool | undefined;
  let app: Awaited<ReturnType<typeof createApp>> | undefined;
  let actorCookie = '';
  let actorCsrf = '';
  let reviewerCookie = '';
  let reviewerCsrf = '';
  let scopedCookie = '';
  let scopedCsrf = '';

  beforeAll(async () => {
    const databaseUrl = process.env.DATABASE_URL;
    if (databaseUrl === undefined) return;
    pool = new pg.Pool({ connectionString: databaseUrl, max: 8 });
    await seed(pool);
    app = await createApp({
      config: { nodeEnv: 'test', databaseUrl, sessionSecret: 's'.repeat(32) },
      authenticationProvider: new ControlledAuthenticationProvider([
        { username: 'be-imp-05-actor@example.test', subject: 'be-imp-05-actor-subject', passwordHash: hashControlledPassword('pw') },
        { username: 'be-imp-05-reviewer@example.test', subject: 'be-imp-05-reviewer-subject', passwordHash: hashControlledPassword('pw') },
        { username: 'be-imp-05-scoped@example.test', subject: 'be-imp-05-scoped-subject', passwordHash: hashControlledPassword('pw') },
      ]),
    });
    await app.init();
    const http = app.getHttpAdapter().getInstance();
    [actorCookie, actorCsrf] = await login(http, 'be-imp-05-actor@example.test');
    [reviewerCookie, reviewerCsrf] = await login(http, 'be-imp-05-reviewer@example.test');
    [scopedCookie, scopedCsrf] = await login(http, 'be-imp-05-scoped@example.test');
  });

  afterAll(async () => { if (app !== undefined) await app.close(); if (pool !== undefined) await pool.end(); });

  it.skipIf(process.env.DATABASE_URL === undefined)('posts inventory and atomically approves or rolls back deposit reservation', async () => {
    if (app === undefined || pool === undefined) return;
    const http = app.getHttpAdapter().getInstance();
    const actorHeaders = { cookie: actorCookie, 'x-csrf-token': actorCsrf };
    const reviewerHeaders = { cookie: reviewerCookie, 'x-csrf-token': reviewerCsrf };
    const product = await http.inject({ method: 'POST', url: '/api/v1/products', headers: { ...actorHeaders, 'idempotency-key': 'be-imp-05-product-1' }, payload: { name: 'Inventory Widget', productCode: 'BE-IMP-05-W', unit: 'PCS' } });
    expect(product.statusCode).toBe(201);
    const sku = await http.inject({ method: 'POST', url: '/api/v1/skus', headers: { ...actorHeaders, 'idempotency-key': 'be-imp-05-sku-1' }, payload: { productId: product.json().id, skuCode: 'BE-IMP-05-SKU', name: 'Inventory Widget SKU', unit: 'PCS' } });
    expect(sku.statusCode).toBe(201);
    const customer = await http.inject({ method: 'POST', url: '/api/v1/customers', headers: { ...actorHeaders, 'idempotency-key': 'be-imp-05-customer-1' }, payload: { name: 'Inventory Customer', ownerUserId: actorId } });
    expect(customer.statusCode).toBe(201);
    const order = await http.inject({ method: 'POST', url: '/api/v1/orders', headers: { ...actorHeaders, 'idempotency-key': 'be-imp-05-order-1' }, payload: { customerId: customer.json().id, orderNo: 'BE-IMP-05-ORDER-1', currency: 'USD', lines: [{ skuId: sku.json().id, quantity: '2', unitPrice: '10.00' }] } });
    expect(order.statusCode).toBe(201);
    const legacyCountsBefore = (await pool.query<{ payments: number; audits: number; outbox: number }>('SELECT (SELECT count(*)::int FROM receivables.payment WHERE organization_id=$1) AS payments,(SELECT count(*)::int FROM audit.audit_event WHERE organization_id=$1) AS audits,(SELECT count(*)::int FROM integration.outbox_event WHERE organization_id=$1) AS outbox', [organizationId])).rows[0]!;
    const missingPaymentTypeRequest = { method: 'POST' as const, url: '/api/v1/payments', headers: { ...actorHeaders, 'idempotency-key': 'be-imp-05-v1-payment-type-required-1' }, payload: { orderId: order.json().id, amount: '20.00', currency: 'USD', method: 'BANK_TRANSFER' } };
    const missingPaymentType = await http.inject(missingPaymentTypeRequest);
    expect(missingPaymentType.statusCode).toBe(409);
    expect(missingPaymentType.json()).toMatchObject({ code: 'STATE_CONFLICT', retryable: false, meta: { resourceType: 'ORGANIZATION', resourceId: organizationId, currentState: 'V1_PAYMENT_TYPE_REQUIRED' } });
    const missingPaymentTypeReplay = await http.inject(missingPaymentTypeRequest);
    expect(missingPaymentTypeReplay.statusCode).toBe(409);
    expect(missingPaymentTypeReplay.json()).toEqual(missingPaymentType.json());
    await expect(pool.query<{ payments: number; audits: number; outbox: number }>('SELECT (SELECT count(*)::int FROM receivables.payment WHERE organization_id=$1) AS payments,(SELECT count(*)::int FROM audit.audit_event WHERE organization_id=$1) AS audits,(SELECT count(*)::int FROM integration.outbox_event WHERE organization_id=$1) AS outbox', [organizationId])).resolves.toMatchObject({ rows: [legacyCountsBefore] });
    const receipt = await http.inject({ method: 'POST', url: '/api/v1/inventory/initial-receipts', headers: { ...actorHeaders, 'idempotency-key': 'be-imp-05-receipt-1' }, payload: { operationType: 'INITIAL_RECEIPT', lines: [{ skuId: sku.json().id, quantity: '5', unit: 'PCS' }] } });
    expect(receipt.statusCode).toBe(201);
    const adjustment = await http.inject({ method: 'POST', url: '/api/v1/inventory/adjustments', headers: { ...actorHeaders, 'idempotency-key': 'be-imp-05-adjustment-reason-1' }, payload: { operationType: 'ADJUSTMENT', reason: '  cycle count  ', lines: [{ skuId: sku.json().id, quantity: '1', unit: 'PCS' }] } });
    expect(adjustment.statusCode).toBe(201);
    await expect(pool.query<{ reason: string | null }>('SELECT reason FROM inventory.operation WHERE organization_id=$1 AND id=$2', [organizationId, adjustment.json().id])).resolves.toMatchObject({ rows: [{ reason: 'cycle count' }] });
    const restoreAdjustment = await http.inject({ method: 'POST', url: '/api/v1/inventory/adjustments', headers: { ...actorHeaders, 'idempotency-key': 'be-imp-05-adjustment-reason-restore-1' }, payload: { operationType: 'ADJUSTMENT', reason: 'restore test state', lines: [{ skuId: sku.json().id, quantity: '-1', unit: 'PCS' }] } });
    expect(restoreAdjustment.statusCode).toBe(201);
    const directIssue = await http.inject({ method: 'POST', url: '/api/v1/inventory/issues', headers: { ...actorHeaders, 'idempotency-key': 'be-imp-05-direct-issue-1' }, payload: { operationType: 'ISSUE', lines: [{ skuId: sku.json().id, quantity: '1', unit: 'PCS' }] } });
    expect(directIssue.statusCode).toBe(409);
    expect(directIssue.json()).toMatchObject({ code: 'STATE_CONFLICT', retryable: false });
    await expect(pool.query<{ on_hand: string; reserved: string }>('SELECT on_hand::text,reserved::text FROM inventory.balance WHERE organization_id=$1 AND sku_id=$2', [organizationId, sku.json().id])).resolves.toMatchObject({ rows: [{ on_hand: '5.000000', reserved: '0.000000' }] });
    const balance = await http.inject({ method: 'GET', url: '/api/v1/inventory/balances?page%5Bsize%5D=10', headers: { cookie: actorCookie } });
    expect(balance.statusCode).toBe(200);
    expect(balance.json().data).toEqual([expect.objectContaining({ skuId: sku.json().id, onHand: '5.000000', reserved: '0.000000', available: '5.000000' })]);
    const payment = await createV2Payment(http, actorHeaders, order.json().id, '20.00', 'be-imp-05-payment-1');
    expect(payment.statusCode).toBe(201);
    const submitted = await http.inject({ method: 'POST', url: '/api/v1/payments/' + payment.json().id + '/submit-review', headers: { ...actorHeaders, 'idempotency-key': 'be-imp-05-submit-1', 'if-match': '"v1"' }, payload: { action: 'SUBMIT_REVIEW' } });
    expect(submitted.statusCode).toBe(200);
    const selfReview = await http.inject({ method: 'POST', url: '/api/v1/payments/' + payment.json().id + '/review', headers: { ...actorHeaders, 'idempotency-key': 'be-imp-05-self-review-1', 'if-match': '"v2"' }, payload: { action: 'APPROVE' } });
    expect(selfReview.statusCode).toBe(403);
    expect(selfReview.json()).toMatchObject({ code: 'PERMISSION_DENIED', retryable: false });
    const duplicateSubmit = await http.inject({ method: 'POST', url: '/api/v1/payments/' + payment.json().id + '/submit-review', headers: { ...actorHeaders, 'idempotency-key': 'be-imp-05-submit-duplicate-1', 'if-match': '"v2"' }, payload: { action: 'SUBMIT_REVIEW' } });
    expect(duplicateSubmit.statusCode).toBe(409);
    expect(duplicateSubmit.json()).toMatchObject({ code: 'INVALID_TRANSITION', retryable: false });
    await expect(pool.query<{ action: string; outcome: string; reason: string | null }>("SELECT action,outcome,reason FROM audit.audit_event WHERE organization_id=$1 AND resource_id=$2 AND outcome='FAILED' ORDER BY created_at", [organizationId, payment.json().id])).resolves.toMatchObject({ rows: [
      { action: 'payment.review', outcome: 'FAILED', reason: 'DUTY_SEPARATION' },
      { action: 'payment.submit-review', outcome: 'FAILED', reason: 'PAYMENT_STATE' },
    ] });
    const pendingPayments = await http.inject({ method: 'GET', url: '/api/v1/payments?filter%5Bstatus%5D=PENDING&filter%5Bstatus%5D=PENDING&page%5Bsize%5D=10', headers: { cookie: actorCookie } });
    expect(pendingPayments.statusCode).toBe(200);
    expect(pendingPayments.json().data).toEqual([expect.objectContaining({ id: payment.json().id, status: 'PENDING' })]);
    const scopedHeaders = { cookie: scopedCookie, 'x-csrf-token': scopedCsrf };
    const scopedList = await http.inject({ method: 'GET', url: '/api/v1/payments?page%5Bsize%5D=10', headers: { cookie: scopedCookie } });
    expect(scopedList.statusCode).toBe(200);
    expect(scopedList.json().data).toEqual([]);
    const scopedGet = await http.inject({ method: 'GET', url: '/api/v1/payments/' + payment.json().id, headers: { cookie: scopedCookie } });
    expect(scopedGet.statusCode).toBe(404);
    const scopedReview = await http.inject({ method: 'POST', url: '/api/v1/payments/' + payment.json().id + '/review', headers: { ...scopedHeaders, 'idempotency-key': 'be-imp-05-scoped-review-1', 'if-match': '"v2"' }, payload: { action: 'APPROVE' } });
    expect(scopedReview.statusCode).toBe(403);
    const approvedRequest = { method: 'POST' as const, url: '/api/v1/payments/' + payment.json().id + '/review', headers: { ...reviewerHeaders, 'idempotency-key': 'be-imp-05-approve-1', 'if-match': '"v2"' }, payload: { action: 'APPROVE' } };
    const approved = await http.inject(approvedRequest);
    expect(approved.statusCode).toBe(200);
    expect(approved.json()).toMatchObject({ status: 'PAID', orderId: order.json().id, version: 3 });
    const approvedReplay = await http.inject(approvedRequest);
    expect(approvedReplay.statusCode).toBe(200);
    expect(approvedReplay.headers['idempotent-replay']).toBe('true');
    const approvedBalance = await http.inject({ method: 'GET', url: '/api/v1/inventory/balances?page%5Bsize%5D=10', headers: { cookie: actorCookie } });
    expect(approvedBalance.json().data).toEqual([expect.objectContaining({ reserved: '2.000000', available: '3.000000' })]);

    const blockedReverse = await http.inject({ method: 'POST', url: '/api/v1/inventory/operations/' + receipt.json().id + '/reverse', headers: { ...actorHeaders, 'idempotency-key': 'be-imp-05-reverse-blocked-1', 'if-match': '"v1"' }, payload: { operationType: 'REVERSAL', lines: [{ skuId: sku.json().id, quantity: '5', unit: 'PCS' }] } });
    expect(blockedReverse.statusCode).toBe(409);
    expect(blockedReverse.json()).toMatchObject({ code: 'REVERSAL_WOULD_VIOLATE_INVARIANT', meta: { violations: [expect.objectContaining({ skuId: sku.json().id, reserved: '2.000000' })] } });

    const secondReceipt = await http.inject({ method: 'POST', url: '/api/v1/inventory/receipts', headers: { ...actorHeaders, 'idempotency-key': 'be-imp-05-receipt-2' }, payload: { operationType: 'RECEIPT', lines: [{ skuId: sku.json().id, quantity: '1', unit: 'PCS' }] } });
    expect(secondReceipt.statusCode).toBe(201);
    const reversed = await http.inject({ method: 'POST', url: '/api/v1/inventory/operations/' + secondReceipt.json().id + '/reverse', headers: { ...actorHeaders, 'idempotency-key': 'be-imp-05-reverse-2', 'if-match': '"v1"' }, payload: { operationType: 'REVERSAL', lines: [{ skuId: sku.json().id, quantity: '1', unit: 'PCS' }] } });
    expect(reversed.statusCode).toBe(201);
    expect(reversed.headers.location).toBe('/api/v1/inventory/operations/' + reversed.json().id);
    expect(reversed.json()).toMatchObject({ operationType: 'REVERSAL', status: 'POSTED', lines: [expect.objectContaining({ quantity: '-1.000000', movementType: 'REVERSAL' })] });
    const originalAfterReverse = await http.inject({ method: 'GET', url: '/api/v1/inventory/operations/' + secondReceipt.json().id, headers: { cookie: actorCookie } });
    expect(originalAfterReverse.statusCode).toBe(200);
    expect(originalAfterReverse.json()).toMatchObject({ status: 'REVERSED', reversalOperationId: reversed.json().id, reversalHref: '/api/v1/inventory/operations/' + reversed.json().id });
    const repeatedReverse = await http.inject({ method: 'POST', url: '/api/v1/inventory/operations/' + secondReceipt.json().id + '/reverse', headers: { ...actorHeaders, 'idempotency-key': 'be-imp-05-reverse-2-repeat', 'if-match': '"v2"' }, payload: { operationType: 'REVERSAL', lines: [{ skuId: sku.json().id, quantity: '1', unit: 'PCS' }] } });
    expect(repeatedReverse.statusCode).toBe(409);
    expect(repeatedReverse.json()).toMatchObject({ code: 'OPERATION_ALREADY_REVERSED', meta: { reversalOperationId: reversed.json().id } });
    const balanceAfterReverse = await http.inject({ method: 'GET', url: '/api/v1/inventory/balances?page%5Bsize%5D=10', headers: { cookie: actorCookie } });
    expect(balanceAfterReverse.json().data).toEqual([expect.objectContaining({ onHand: '5.000000', reserved: '2.000000', available: '3.000000' })]);

    const insufficientOrder = await http.inject({ method: 'POST', url: '/api/v1/orders', headers: { ...actorHeaders, 'idempotency-key': 'be-imp-05-order-2' }, payload: { customerId: customer.json().id, orderNo: 'BE-IMP-05-ORDER-2', currency: 'USD', lines: [{ skuId: sku.json().id, quantity: '10', unitPrice: '10.00' }] } });
    const insufficientPayment = await createV2Payment(http, actorHeaders, insufficientOrder.json().id, '100.00', 'be-imp-05-payment-2');
    const insufficientSubmit = await http.inject({ method: 'POST', url: '/api/v1/payments/' + insufficientPayment.json().id + '/submit-review', headers: { ...actorHeaders, 'idempotency-key': 'be-imp-05-submit-2', 'if-match': '"v1"' }, payload: { action: 'SUBMIT_REVIEW' } });
    expect(insufficientSubmit.statusCode).toBe(200);
    const rejectedApproval = await http.inject({ method: 'POST', url: '/api/v1/payments/' + insufficientPayment.json().id + '/review', headers: { ...reviewerHeaders, 'idempotency-key': 'be-imp-05-approve-2', 'if-match': '"v2"' }, payload: { action: 'APPROVE' } });
    expect(rejectedApproval.statusCode).toBe(409);
    expect(rejectedApproval.json()).toMatchObject({ code: 'INVENTORY_INSUFFICIENT', meta: { shortages: [expect.objectContaining({ requested: '10.000000' })] } });
    const unchanged = await pool.query<{ payment_status: string; order_stage: string; reservation_count: number; reserved: string }>('SELECT p.status AS payment_status,o.stage AS order_stage,(SELECT count(*)::int FROM inventory.reservation r WHERE r.payment_id=p.id) AS reservation_count,(SELECT reserved::text FROM inventory.balance WHERE organization_id=$1 AND sku_id=$2) AS reserved FROM receivables.payment p JOIN orders.order_header o ON o.organization_id=p.organization_id AND o.id=p.order_id WHERE p.id=$3', [organizationId, sku.json().id, insufficientPayment.json().id]);
    expect(unchanged.rows[0]).toEqual({ payment_status: 'PENDING_REVIEW', order_stage: 'INITIAL_CONTACT', reservation_count: 0, reserved: '2.000000' });

    const cancelledOrder = await http.inject({ method: 'POST', url: '/api/v1/orders', headers: { ...actorHeaders, 'idempotency-key': 'be-imp-05-order-cancelled-1' }, payload: { customerId: customer.json().id, orderNo: 'BE-IMP-05-ORDER-CANCELLED', currency: 'USD', lines: [{ skuId: sku.json().id, quantity: '1', unitPrice: '10.00' }] } });
    expect(cancelledOrder.statusCode).toBe(201);
    const cancelledPayment = await createV2Payment(http, actorHeaders, cancelledOrder.json().id, '10.00', 'be-imp-05-payment-cancelled-1');
    expect(cancelledPayment.statusCode).toBe(201);
    const cancelledSubmit = await http.inject({ method: 'POST', url: '/api/v1/payments/' + cancelledPayment.json().id + '/submit-review', headers: { ...actorHeaders, 'idempotency-key': 'be-imp-05-submit-cancelled-1', 'if-match': '"v1"' }, payload: { action: 'SUBMIT_REVIEW' } });
    expect(cancelledSubmit.statusCode).toBe(200);
    const cancelled = await http.inject({ method: 'POST', url: '/api/v1/orders/' + cancelledOrder.json().id + '/transitions', headers: { ...actorHeaders, 'idempotency-key': 'be-imp-05-cancel-order-1', 'if-match': '"v1"' }, payload: { action: 'CANCEL' } });
    expect(cancelled.statusCode).toBe(200);
    const cancelledApproval = await http.inject({ method: 'POST', url: '/api/v1/payments/' + cancelledPayment.json().id + '/review', headers: { ...reviewerHeaders, 'idempotency-key': 'be-imp-05-approve-cancelled-1', 'if-match': '"v2"' }, payload: { action: 'APPROVE' } });
    expect(cancelledApproval.statusCode).toBe(409);
    await expect(pool.query<{ payment_status: string; order_status: string; reservation_count: number }>('SELECT p.status AS payment_status,o.status AS order_status,(SELECT count(*)::int FROM inventory.reservation r WHERE r.payment_id=p.id) AS reservation_count FROM receivables.payment p JOIN orders.order_header o ON o.organization_id=p.organization_id AND o.id=p.order_id WHERE p.id=$1', [cancelledPayment.json().id])).resolves.toMatchObject({ rows: [{ payment_status: 'PENDING_REVIEW', order_status: 'CANCELLED', reservation_count: 0 }] });

    const standaloneReservation = await http.inject({ method: 'POST', url: '/api/v1/inventory/reservations', headers: { ...actorHeaders, 'idempotency-key': 'be-imp-05-release-stale-1' }, payload: { skuId: sku.json().id, quantity: '1', unit: 'PCS' } });
    expect(standaloneReservation.statusCode).toBe(201);
    const staleRelease = await http.inject({ method: 'POST', url: '/api/v1/inventory/reservations/' + standaloneReservation.json().id + '/release', headers: { ...actorHeaders, 'idempotency-key': 'be-imp-05-release-stale-command-1', 'if-match': '"v999"' }, payload: { action: 'RELEASE' } });
    expect(staleRelease.statusCode).toBe(409);
    expect(staleRelease.json()).toMatchObject({ code: 'STATE_CONFLICT', retryable: false });
    await expect(pool.query<{ status: string; version: number }>('SELECT status,version FROM inventory.reservation WHERE organization_id=$1 AND id=$2', [organizationId, standaloneReservation.json().id])).resolves.toMatchObject({ rows: [{ status: 'ACTIVE', version: 1 }] });
    const blockedRelease = await http.inject({ method: 'POST', url: '/api/v1/inventory/reservations/' + standaloneReservation.json().id + '/release', headers: { ...actorHeaders, 'idempotency-key': 'be-imp-05-release-blocked-command-1', 'if-match': '"v1"' }, payload: { action: 'RELEASE' } });
    expect(blockedRelease.statusCode).toBe(409);
    expect(blockedRelease.json()).toMatchObject({ code: 'STATE_CONFLICT', retryable: false });
    await expect(pool.query<{ status: string; version: number }>('SELECT status,version FROM inventory.reservation WHERE organization_id=$1 AND id=$2', [organizationId, standaloneReservation.json().id])).resolves.toMatchObject({ rows: [{ status: 'ACTIVE', version: 1 }] });

    const reversedPayment = await http.inject({ method: 'POST', url: '/api/v1/payments/' + payment.json().id + '/reverse', headers: { ...reviewerHeaders, 'idempotency-key': 'be-imp-05-payment-reverse-1', 'if-match': '"v3"' }, payload: { action: 'REVERSE' } });
    expect(reversedPayment.statusCode).toBe(200);
    await expect(pool.query<{ release_operations: number; release_movements: number; released_quantity: string; reservation_status: string }>('SELECT (SELECT count(*)::int FROM inventory.operation WHERE organization_id=$1 AND operation_type=\'RELEASE\' AND id IN (SELECT operation_id FROM inventory.movement WHERE reservation_id=r.id)) AS release_operations,(SELECT count(*)::int FROM inventory.movement WHERE organization_id=$1 AND reservation_id=r.id AND movement_type=\'RELEASE\') AS release_movements,rl.released_quantity::text,r.status AS reservation_status FROM inventory.reservation r JOIN inventory.reservation_line rl ON rl.organization_id=r.organization_id AND rl.reservation_id=r.id WHERE r.payment_id=$2', [organizationId, payment.json().id])).resolves.toMatchObject({ rows: [{ release_operations: 1, release_movements: 1, released_quantity: '2.000000', reservation_status: 'RELEASED' }] });
  });

  it.skipIf(process.env.DATABASE_URL === undefined)('allows only one concurrent approval to reserve the last unit', async () => {
    if (app === undefined || pool === undefined) return;
    const http = app.getHttpAdapter().getInstance();
    const actorHeaders = { cookie: actorCookie, 'x-csrf-token': actorCsrf };
    const reviewerHeaders = { cookie: reviewerCookie, 'x-csrf-token': reviewerCsrf };
    const product = await http.inject({ method: 'POST', url: '/api/v1/products', headers: { ...actorHeaders, 'idempotency-key': 'be-imp-05-concurrency-product-1' }, payload: { name: 'Concurrency Widget', productCode: 'BE-IMP-05-CONC-W', unit: 'PCS' } });
    expect(product.statusCode).toBe(201);
    const sku = await http.inject({ method: 'POST', url: '/api/v1/skus', headers: { ...actorHeaders, 'idempotency-key': 'be-imp-05-concurrency-sku-1' }, payload: { productId: product.json().id, skuCode: 'BE-IMP-05-CONC-SKU', name: 'Concurrency Widget SKU', unit: 'PCS' } });
    expect(sku.statusCode).toBe(201);
    const customer = await http.inject({ method: 'POST', url: '/api/v1/customers', headers: { ...actorHeaders, 'idempotency-key': 'be-imp-05-concurrency-customer-1' }, payload: { name: 'Concurrency Customer', ownerUserId: actorId } });
    expect(customer.statusCode).toBe(201);
    const receipt = await http.inject({ method: 'POST', url: '/api/v1/inventory/initial-receipts', headers: { ...actorHeaders, 'idempotency-key': 'be-imp-05-concurrency-receipt-1' }, payload: { operationType: 'INITIAL_RECEIPT', lines: [{ skuId: sku.json().id, quantity: '1', unit: 'PCS' }] } });
    expect(receipt.statusCode).toBe(201);
    const orders = await Promise.all([1, 2].map((index) => http.inject({ method: 'POST', url: '/api/v1/orders', headers: { ...actorHeaders, 'idempotency-key': `be-imp-05-concurrency-order-${index}` }, payload: { customerId: customer.json().id, orderNo: `BE-IMP-05-CONC-ORDER-${index}`, currency: 'USD', lines: [{ skuId: sku.json().id, quantity: '1', unitPrice: '10.00' }] } })));
    expect(orders.map((response) => response.statusCode)).toEqual([201, 201]);
    const payments = await Promise.all(orders.map((order, index) => createV2Payment(http, actorHeaders, order.json().id, '10.00', `be-imp-05-concurrency-payment-${index}`)));
    expect(payments.map((response) => response.statusCode)).toEqual([201, 201]);
    const submitted = await Promise.all(payments.map((payment, index) => http.inject({ method: 'POST', url: '/api/v1/payments/' + payment.json().id + '/submit-review', headers: { ...actorHeaders, 'idempotency-key': `be-imp-05-concurrency-submit-${index}`, 'if-match': '"v1"' }, payload: { action: 'SUBMIT_REVIEW' } })));
    expect(submitted.map((response) => response.statusCode)).toEqual([200, 200]);
    const approvals = await Promise.all(payments.map((payment, index) => http.inject({ method: 'POST', url: '/api/v1/payments/' + payment.json().id + '/review', headers: { ...reviewerHeaders, 'idempotency-key': `be-imp-05-concurrency-approve-${index}`, 'if-match': '"v2"' }, payload: { action: 'APPROVE' } })));
    expect(approvals.map((response) => response.statusCode).sort((left, right) => left - right)).toEqual([200, 409]);
    const approved = approvals.find((response) => response.statusCode === 200);
    const insufficient = approvals.find((response) => response.statusCode === 409);
    expect(approved?.json()).toMatchObject({ status: 'PAID' });
    expect(insufficient?.json()).toMatchObject({ code: 'INVENTORY_INSUFFICIENT' });
    await expect(pool.query<{ approved: number; pending_review: number; reservations: number; reserved: string }>('SELECT (SELECT count(*)::int FROM receivables.payment WHERE organization_id=$1 AND order_id = ANY($2::uuid[]) AND status=\'APPROVED\') AS approved,(SELECT count(*)::int FROM receivables.payment WHERE organization_id=$1 AND order_id = ANY($2::uuid[]) AND status=\'PENDING_REVIEW\') AS pending_review,(SELECT count(*)::int FROM inventory.reservation WHERE organization_id=$1 AND order_id = ANY($2::uuid[])) AS reservations,(SELECT reserved::text FROM inventory.balance WHERE organization_id=$1 AND sku_id=$3) AS reserved', [organizationId, orders.map((order) => order.json().id), sku.json().id])).resolves.toMatchObject({ rows: [{ approved: 1, pending_review: 1, reservations: 1, reserved: '1.000000' }] });
  });
});

async function login(http: FastifyInstance, username: string): Promise<[string, string]> {
  const csrf = await http.inject({ method: 'GET', url: '/api/v1/auth/csrf' });
  const bootstrapCookie = cookieFrom(csrf.headers['set-cookie']);
  const csrfToken = csrf.json<{ csrfToken: string }>().csrfToken;
  const login = await http.inject({ method: 'POST', url: '/api/v1/auth/sessions', headers: { cookie: bootstrapCookie, 'x-csrf-token': csrfToken }, payload: { provider: 'LOCAL_PASSWORD', username, password: 'pw' } });
  expect(login.statusCode).toBe(201);
  return [cookieFrom(login.headers['set-cookie']), login.json().csrfToken as string];
}

function cookieFrom(value: string | string[] | undefined): string { const first = Array.isArray(value) ? value[0] : value; return (first ?? '').split(';')[0] ?? ''; }

async function createV2Payment(http: FastifyInstance, headers: Record<string, string>, orderId: string, amount: string, key: string): Promise<Awaited<ReturnType<FastifyInstance['inject']>>> {
  const [whole, fraction = ''] = amount.split('.');
  return http.inject({ method: 'POST', url: '/api/v2/payments', headers: { ...headers, 'x-request-id': '00000000-0000-4000-8000-000000000730', 'idempotency-key': key }, payload: { orderId, paymentType: 'DEPOSIT', amount: `${whole}.${fraction.padEnd(4, '0')}`, currency: 'USD', method: 'BANK_TRANSFER' } });
}

async function seed(pool: pg.Pool): Promise<void> {
  await pool.query('INSERT INTO org.organization (id,code,name) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING', [organizationIdForSeed(), 'be-imp-05', 'BE IMP 05']);
  for (const [id, subject, username, roleBindingId, scopeIds] of [[actorIdForSeed(), 'be-imp-05-actor-subject', 'be-imp-05-actor@example.test', '00000000-0000-4000-8000-000000000708', ['00000000-0000-4000-8000-000000000709', '00000000-0000-4000-8000-00000000070a', '00000000-0000-4000-8000-00000000070b', '00000000-0000-4000-8000-00000000070c']], [reviewerIdForSeed(), 'be-imp-05-reviewer-subject', 'be-imp-05-reviewer@example.test', '00000000-0000-4000-8000-00000000070d', ['00000000-0000-4000-8000-00000000070e', '00000000-0000-4000-8000-00000000070f', '00000000-0000-4000-8000-000000000710', '00000000-0000-4000-8000-000000000711']]] as const) {
    await pool.query('INSERT INTO iam.user_account (id,organization_id,provider,provider_subject,username_normalized,display_name) VALUES ($1,$2,\'LOCAL_PASSWORD\',$3,$4,$5) ON CONFLICT DO NOTHING', [id, organizationIdForSeed(), subject, username, username]);
    await pool.query('INSERT INTO iam.user_role_binding (id,organization_id,user_id,role_id) VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING', [roleBindingId, organizationIdForSeed(), id, '00000000-0000-4000-8000-000000001001']);
    for (const [scopeId, resourceType] of [[scopeIds[0], 'ORGANIZATION'], [scopeIds[1], 'CUSTOMER'], [scopeIds[2], 'ORDER'], [scopeIds[3], 'INVENTORY']] as const) await pool.query('INSERT INTO iam.user_data_scope (id,organization_id,user_id,resource_type,scope_type) VALUES ($1,$2,$3,$4,\'ALL_ORG\') ON CONFLICT DO NOTHING', [scopeId, organizationIdForSeed(), id, resourceType]);
  }
  await pool.query('INSERT INTO org.business_group (id,organization_id,code,name) VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING', [groupIdForSeed(), organizationIdForSeed(), 'BE-IMP-05-GROUP', 'BE IMP 05 Group']);
  await pool.query('INSERT INTO org.business_group (id,organization_id,code,name) VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING', [otherGroupIdForSeed(), organizationIdForSeed(), 'BE-IMP-05-OTHER-GROUP', 'BE IMP 05 Other Group']);
  await pool.query('INSERT INTO org.membership (id,organization_id,user_id,business_group_id,is_primary) VALUES ($1,$2,$3,$4,true) ON CONFLICT DO NOTHING', ['00000000-0000-4000-8000-000000000705', organizationIdForSeed(), actorIdForSeed(), groupIdForSeed()]);
  await pool.query('INSERT INTO iam.user_account (id,organization_id,provider,provider_subject,username_normalized,display_name) VALUES ($1,$2,\'LOCAL_PASSWORD\',$3,$4,$5) ON CONFLICT DO NOTHING', [scopedUserIdForSeed(), organizationIdForSeed(), 'be-imp-05-scoped-subject', 'be-imp-05-scoped@example.test', 'Scoped User']);
  await pool.query('INSERT INTO iam.user_role_binding (id,organization_id,user_id,role_id) VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING', ['00000000-0000-4000-8000-000000000713', organizationIdForSeed(), scopedUserIdForSeed(), '00000000-0000-4000-8000-000000001002']);
  await pool.query('INSERT INTO iam.user_data_scope (id,organization_id,user_id,resource_type,scope_type) VALUES ($1,$2,$3,\'ORDER\',\'GROUP_SET\') ON CONFLICT DO NOTHING', ['00000000-0000-4000-8000-000000000714', organizationIdForSeed(), scopedUserIdForSeed()]);
  await pool.query('INSERT INTO iam.data_scope_group (scope_id,organization_id,group_id) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING', ['00000000-0000-4000-8000-000000000714', organizationIdForSeed(), otherGroupIdForSeed()]);
}
function organizationIdForSeed(): string { return '00000000-0000-4000-8000-000000000701'; }
function actorIdForSeed(): string { return '00000000-0000-4000-8000-000000000702'; }
function reviewerIdForSeed(): string { return '00000000-0000-4000-8000-000000000703'; }
function groupIdForSeed(): string { return '00000000-0000-4000-8000-000000000704'; }
function otherGroupIdForSeed(): string { return '00000000-0000-4000-8000-000000000715'; }
function scopedUserIdForSeed(): string { return '00000000-0000-4000-8000-000000000712'; }
