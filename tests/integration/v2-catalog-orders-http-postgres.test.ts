import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import pg from 'pg';
import { vi } from 'vitest';
import { createApp } from '../../apps/api/src/main.js';
import { ControlledAuthenticationProvider, hashControlledPassword } from '../../apps/api/src/modules/identity/application/controlled-authentication.provider.js';
import { SessionService } from '../../apps/api/src/modules/identity/application/session.service.js';
import { IdempotencyOwnershipLostError, IDEMPOTENCY_REPOSITORY, type PostgresIdempotencyRepository } from '../../apps/api/src/modules/integration/idempotency/postgres-idempotency-repository.js';
import { InventoryLifecycleService } from '../../apps/api/src/modules/inventory/application/inventory-lifecycle.service.js';
import { PostgresInventoryStore } from '../../apps/api/src/modules/inventory/infrastructure/postgres-inventory.store.js';

type RealDeadlockCycleEvidence = {
  cycleCount: number;
  repositoryPid: number;
  peerPid: number;
  mutualWaitSnapshots: number;
  peerVictimCode: string | null;
};

function quoteIdentifier(value: string): string {
  return `"${value.replaceAll('"', '""')}"`;
}

async function runRealDeadlockCycles(input: {
  pool: pg.Pool;
  organizationId: string;
  cycleCount: number;
  triggerName: string;
  functionName: string;
  repositoryApplicationName: string;
  peerApplicationName: string;
  lockA: string;
  lockB: string;
  executeCommand: () => Promise<unknown>;
}): Promise<{ response: unknown; evidence: RealDeadlockCycleEvidence }> {
  const triggerName = quoteIdentifier(input.triggerName);
  const functionName = quoteIdentifier(input.functionName);
  const peer = new pg.Client({ connectionString: process.env.DATABASE_URL, application_name: input.peerApplicationName });
  const monitor = new pg.Client({ connectionString: process.env.DATABASE_URL, application_name: `${input.peerApplicationName}-monitor` });
  let releasePeer!: () => void;
  const peerRelease = new Promise<void>((resolve) => { releasePeer = resolve; });
  let peerStop = false;
  let peerVictimCode: string | null = null;
  let cycleCount = 0;
  let repositoryPid = 0;
  let peerPid = 0;
  const mutualWaitSnapshots: Array<{ repositoryPid: number; peerPid: number }> = [];
  let peerLoop: Promise<void>;
  let monitorLoop: Promise<void>;
  let response: unknown;
  try {
    await peer.connect();
    await monitor.connect();
    await peer.query("SELECT set_config('deadlock_timeout', '30s', false)");
    await peer.query(`SELECT pg_advisory_lock($1::bigint)`, [input.lockA]);
    peerPid = (await peer.query<{ pid: number }>('SELECT pg_backend_pid() AS pid')).rows[0]!.pid;
    await input.pool.query(`DROP TRIGGER IF EXISTS ${triggerName} ON inventory.observation`);
    await input.pool.query(`DROP FUNCTION IF EXISTS ${functionName}()`);
    await input.pool.query(`CREATE FUNCTION ${functionName}() RETURNS trigger LANGUAGE plpgsql AS $gate4$
      BEGIN
        IF NEW.organization_id = '${input.organizationId}'::uuid THEN
          PERFORM set_config('application_name', '${input.repositoryApplicationName}', true);
          PERFORM set_config('deadlock_timeout', '50ms', true);
          PERFORM pg_advisory_xact_lock(${input.lockB}::bigint);
          PERFORM pg_advisory_xact_lock(${input.lockA}::bigint);
        END IF;
        RETURN NEW;
      END;
    $gate4$`);
    await input.pool.query(`CREATE TRIGGER ${triggerName} BEFORE INSERT ON inventory.observation FOR EACH ROW EXECUTE FUNCTION ${functionName}()`);

    peerLoop = (async () => {
      for (let cycle = 0; cycle < input.cycleCount; cycle += 1) {
        let sawRepositoryLock = false;
        for (let poll = 0; poll < 2_000; poll += 1) {
          const lock = await peer.query<{ acquired: boolean }>('SELECT pg_try_advisory_lock($1::bigint) AS acquired', [input.lockB]);
          if (lock.rows[0]?.acquired === false) {
            sawRepositoryLock = true;
            break;
          }
          if (lock.rows[0]?.acquired === true) await peer.query('SELECT pg_advisory_unlock($1::bigint)', [input.lockB]);
          await sleep(2);
        }
        if (!sawRepositoryLock) throw new Error(`Repository did not acquire advisory lock B before real deadlock cycle ${cycle + 1}.`);
        try {
          await peer.query('SELECT pg_advisory_lock($1::bigint)', [input.lockB]);
        } catch (error) {
          peerVictimCode = typeof error === 'object' && error !== null && 'code' in error && typeof (error as { code?: unknown }).code === 'string'
            ? (error as { code: string }).code
            : 'UNKNOWN';
          throw error;
        }
        await peer.query('SELECT pg_advisory_unlock($1::bigint)', [input.lockB]);
        cycleCount += 1;
      }
      await peerRelease;
      await peer.query('SELECT pg_advisory_unlock($1::bigint)', [input.lockA]);
    })();

    monitorLoop = (async () => {
      let lastSnapshotAt = 0;
      while (!peerStop) {
        const rows = await monitor.query<{
          pid: number;
          application_name: string;
          wait_event_type: string | null;
          wait_event: string | null;
          blockers: number[];
        }>(`SELECT pid,application_name,wait_event_type,wait_event,pg_blocking_pids(pid) AS blockers
              FROM pg_stat_activity
             WHERE datname=current_database() AND application_name = ANY($1::text[])`, [[input.repositoryApplicationName, input.peerApplicationName]]);
        const repository = rows.rows.find((row) => row.application_name === input.repositoryApplicationName);
        const peerRow = rows.rows.find((row) => row.application_name === input.peerApplicationName);
        if (repository !== undefined && peerRow !== undefined
          && repository.wait_event_type === 'Lock' && repository.wait_event === 'advisory'
          && peerRow.wait_event_type === 'Lock' && peerRow.wait_event === 'advisory'
          && repository.blockers.includes(peerRow.pid) && peerRow.blockers.includes(repository.pid)
          && Date.now() - lastSnapshotAt > 20) {
          repositoryPid = repository.pid;
          mutualWaitSnapshots.push({ repositoryPid: repository.pid, peerPid: peerRow.pid });
          lastSnapshotAt = Date.now();
        }
        await sleep(2);
      }
    })();

    response = await input.executeCommand();
    releasePeer();
    await peerLoop;
    return {
      response,
      evidence: {
        cycleCount,
        repositoryPid,
        peerPid,
        mutualWaitSnapshots: mutualWaitSnapshots.length,
        peerVictimCode,
      },
    };
  } finally {
    peerStop = true;
    releasePeer();
    await Promise.allSettled([peerLoop!, monitorLoop!]);
    await peer.query('SELECT pg_advisory_unlock($1::bigint)', [input.lockA]).catch(() => undefined);
    await input.pool.query(`DROP TRIGGER IF EXISTS ${triggerName} ON inventory.observation`).catch(() => undefined);
    await input.pool.query(`DROP FUNCTION IF EXISTS ${functionName}()`).catch(() => undefined);
    await peer.end().catch(() => undefined);
    await monitor.end().catch(() => undefined);
  }
}

describe('Catalog + Orders v2 HTTP PostgreSQL runtime', () => {
  const organizationId = '00000000-0000-4000-8000-000000000701';
  const actorId = '00000000-0000-4000-8000-000000000702';
  const actorBId = '00000000-0000-4000-8000-000000000714';
  const groupId = '00000000-0000-4000-8000-000000000703';
  const otherGroupId = '00000000-0000-4000-8000-000000000717';
  const scopeGroupUserId = '00000000-0000-4000-8000-000000000718';
  const scopeOtherUserId = '00000000-0000-4000-8000-000000000719';
  const scopeOwnUserId = '00000000-0000-4000-8000-000000000720';
  const scopeEmptyUserId = '00000000-0000-4000-8000-000000000721';
  const scopeOrderOtherUserId = '00000000-0000-4000-8000-000000000722';
  const permissionlessUserId = '00000000-0000-4000-8000-000000000760';
  const customerId = '00000000-0000-4000-8000-000000000704';
  const imageFileId = '00000000-0000-4000-8000-000000000711';
  const replacementImageFileId = '00000000-0000-4000-8000-000000000712';
  const notReadyFileId = '00000000-0000-4000-8000-000000000713';
  let pool: pg.Pool | undefined;
  let app: Awaited<ReturnType<typeof createApp>> | undefined;
  let cookie = '';
  let csrfToken = '';
  let actorBCookie = '';
  let actorBCsrfToken = '';
  let permissionlessCookie = '';
  let permissionlessCsrfToken = '';
  const scopedSessions = new Map<string, readonly [string, string]>();

  beforeAll(async () => {
    const databaseUrl = process.env.DATABASE_URL;
    if (databaseUrl === undefined) return;
    pool = new pg.Pool({ connectionString: databaseUrl, max: 8 });
    await seed(pool);
    app = await createApp({
      config: { nodeEnv: 'test', databaseUrl, sessionSecret: 's'.repeat(32) },
      authenticationProvider: new ControlledAuthenticationProvider([
        { username: 'v2@example.test', subject: 'v2-subject', passwordHash: hashControlledPassword('pw') },
        { username: 'v2-actor-b@example.test', subject: 'v2-actor-b-subject', passwordHash: hashControlledPassword('pw-b') },
        { username: 'v2-scope-group@example.test', subject: 'v2-scope-group-subject', passwordHash: hashControlledPassword('scope-pw') },
        { username: 'v2-scope-other@example.test', subject: 'v2-scope-other-subject', passwordHash: hashControlledPassword('scope-pw') },
        { username: 'v2-scope-own@example.test', subject: 'v2-scope-own-subject', passwordHash: hashControlledPassword('scope-pw') },
        { username: 'v2-scope-empty@example.test', subject: 'v2-scope-empty-subject', passwordHash: hashControlledPassword('scope-pw') },
        { username: 'v2-scope-order-other@example.test', subject: 'v2-scope-order-other-subject', passwordHash: hashControlledPassword('scope-pw') },
        { username: 'v2-permissionless@example.test', subject: 'v2-permissionless-subject', passwordHash: hashControlledPassword('permissionless-pw') },
      ]),
    });
    await app.init();
    const http = app.getHttpAdapter().getInstance();
    const csrf = await http.inject({ method: 'GET', url: '/api/v1/auth/csrf' });
    const bootstrapCookie = cookieFrom(csrf.headers['set-cookie']);
    const login = await http.inject({
      method: 'POST',
      url: '/api/v1/auth/sessions',
      headers: { cookie: bootstrapCookie, 'x-csrf-token': csrf.json().csrfToken },
      payload: { provider: 'LOCAL_PASSWORD', username: 'v2@example.test', password: 'pw' },
    });
    expect(login.statusCode).toBe(201);
    cookie = cookieFrom(login.headers['set-cookie']);
    csrfToken = login.json().csrfToken as string;
    const actorBCsrf = await http.inject({ method: 'GET', url: '/api/v1/auth/csrf' });
    const actorBBootstrapCookie = cookieFrom(actorBCsrf.headers['set-cookie']);
    const actorBLogin = await http.inject({
      method: 'POST',
      url: '/api/v1/auth/sessions',
      headers: { cookie: actorBBootstrapCookie, 'x-csrf-token': actorBCsrf.json().csrfToken },
      payload: { provider: 'LOCAL_PASSWORD', username: 'v2-actor-b@example.test', password: 'pw-b' },
    });
    expect(actorBLogin.statusCode).toBe(201);
    actorBCookie = cookieFrom(actorBLogin.headers['set-cookie']);
    actorBCsrfToken = actorBLogin.json().csrfToken as string;
    const sessionService = app!.get(SessionService);
    const loginScoped = async (username: string): Promise<readonly [string, string]> => {
      const session = await sessionService.createSession({ provider: 'LOCAL_PASSWORD', username, password: 'scope-pw' });
      return [`session_id=${session.sessionToken}`, session.document.csrfToken];
    };
    for (const username of ['v2-scope-group@example.test', 'v2-scope-other@example.test', 'v2-scope-own@example.test', 'v2-scope-empty@example.test', 'v2-scope-order-other@example.test']) scopedSessions.set(username, await loginScoped(username));
    const permissionlessSession = await sessionService.createSession({ provider: 'LOCAL_PASSWORD', username: 'v2-permissionless@example.test', password: 'permissionless-pw' });
    permissionlessCookie = `session_id=${permissionlessSession.sessionToken}`;
    permissionlessCsrfToken = permissionlessSession.document.csrfToken;
  });

  afterAll(async () => {
    if (app !== undefined) await app.close();
    if (pool !== undefined) await pool.end();
  });

  it.skipIf(process.env.DATABASE_URL === undefined)('executes v2 product, SKU and order commands with versioned replay', async () => {
    if (app === undefined || pool === undefined) return;
    const http = app.getHttpAdapter().getInstance();
    const mutationHeaders = { cookie, 'x-csrf-token': csrfToken };

    const csrfFailure = await http.inject({
      method: 'POST',
      url: '/api/v2/products',
      headers: { cookie, 'idempotency-key': 'v2-csrf-rejection-1' },
      payload: { productCode: 'V2-CSRF-REJECTED', name: 'CSRF rejected', unit: 'PCS' },
    });
    expect(csrfFailure.statusCode).toBe(403);
    expect(csrfFailure.json()).toMatchObject({ status: 403, code: 'CSRF_FAILED', retryable: true, meta: { kind: 'CSRF', refreshHref: '/api/v2/auth/csrf' } });
    expect(csrfFailure.headers['cache-control']).toBe('no-store');
    expect(csrfFailure.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/i);

    const missingProductKey = await http.inject({
      method: 'POST',
      url: '/api/v2/products',
      headers: { ...mutationHeaders },
      payload: { productCode: 'V2-P-MISSING-KEY', name: 'Missing idempotency key', unit: 'PCS' },
    });
    expect(missingProductKey.statusCode).toBe(400);
    expect(missingProductKey.json()).toMatchObject({ status: 400, code: 'VALIDATION_FAILED' });

    const missingReceiptKey = await http.inject({
      method: 'POST',
      url: '/api/v2/inventory/receipts',
      headers: { ...mutationHeaders },
      payload: { action: 'RECEIPT', lines: [{ skuId: actorId, locationId: groupId, quantity: '1.000000' }] },
    });
    expect(missingReceiptKey.statusCode).toBe(400);
    expect(missingReceiptKey.json()).toMatchObject({ status: 400, code: 'VALIDATION_FAILED' });

    const productRequest = {
      method: 'POST' as const,
      url: '/api/v2/products',
      headers: { ...mutationHeaders, 'idempotency-key': 'v2-product-command-1' },
      payload: { productCode: 'V2-P-1', name: 'V2 Product', unit: 'PCS' },
    };
    const product = await http.inject(productRequest);
    expect(product.statusCode).toBe(201);
    expect(product.headers.location).toBe(`/api/v2/products/${product.json().id}`);
    expect(product.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/i);
    expect(product.headers.etag).toBe('"v1"');
    const productReplay = await http.inject(productRequest);
    expect(productReplay.statusCode).toBe(201);
    expect(productReplay.headers['idempotent-replay']).toBe('true');

    for (const [productCode, name, key] of [['V2-P-ALPHA', 'Alpha', 'v2-product-alpha-1'], ['V2-P-ZULU', 'Zulu', 'v2-product-zulu-1'] as const]) {
      const created = await http.inject({ method: 'POST', url: '/api/v2/products', headers: { ...mutationHeaders, 'idempotency-key': key }, payload: { productCode, name, unit: 'PCS' } });
      expect(created.statusCode).toBe(201);
    }
    const productsByName = await http.inject({ method: 'GET', url: '/api/v2/products?sort=name&page%5Bsize%5D=100', headers: { cookie } });
    expect(productsByName.statusCode).toBe(200);
    expect(productsByName.json().data.map((product: { name: string }) => product.name)).toEqual(['Alpha', 'V2 Product', 'Zulu']);
    for (const sort of ['name', '-name', 'status', '-status', 'id', '-id', 'createdAt', '-createdAt', 'updatedAt', '-updatedAt', '-updatedAt,-id']) {
      const response = await http.inject({ method: 'GET', url: `/api/v2/products?sort=${sort}&page%5Bsize%5D=100`, headers: { cookie } });
      expect(response.statusCode, `Product sort ${sort}`).toBe(200);
    }
    const unknownQuery = await http.inject({ method: 'GET', url: '/api/v2/products?unknown=1', headers: { cookie } });
    expect(unknownQuery.statusCode).toBe(400);
    expect(unknownQuery.json()).toMatchObject({ code: 'VALIDATION_FAILED', meta: { violations: [{ field: 'unknown' }] } });
    const duplicateSort = await http.inject({ method: 'GET', url: '/api/v2/products?sort=name&sort=-name', headers: { cookie } });
    expect(duplicateSort.statusCode).toBe(400);
    expect(duplicateSort.json()).toMatchObject({ code: 'VALIDATION_FAILED', meta: { violations: [{ field: 'sort' }] } });
    const firstProductPage = await http.inject({ method: 'GET', url: '/api/v2/products?sort=name&page%5Bsize%5D=1', headers: { cookie } });
    const nameCursor = firstProductPage.json().page.nextCursor as string;
    const cursorSortReuse = await http.inject({ method: 'GET', url: `/api/v2/products?sort=-name&page%5Bafter%5D=${encodeURIComponent(nameCursor)}`, headers: { cookie } });
    expect(cursorSortReuse.statusCode).toBe(400);
    expect(cursorSortReuse.json()).toMatchObject({ code: 'VALIDATION_FAILED', meta: { kind: 'VALIDATION', violations: [{ field: 'page[after]', code: 'INVALID_CURSOR' }] } });

    const notReadyStatus = await http.inject({ method: 'GET', url: `/api/v2/files/${notReadyFileId}`, headers: { cookie } });
    expect(notReadyStatus.statusCode).toBe(200);
    expect(notReadyStatus.json()).toMatchObject({ id: notReadyFileId, status: 'SCANNING', href: `/api/v2/files/${notReadyFileId}` });
    const notReadyDownload = await http.inject({ method: 'POST', url: `/api/v2/files/${notReadyFileId}/download-intents`, headers: mutationHeaders });
    expect(notReadyDownload.statusCode).toBe(409);
    expect(notReadyDownload.json()).toMatchObject({ status: 409, code: 'FILE_NOT_READY', retryable: true, meta: { kind: 'FILE_NOT_READY', fileId: notReadyFileId, state: 'SCANNING', statusHref: `/api/v2/files/${notReadyFileId}` } });
    expect(notReadyDownload.headers['cache-control']).toBe('no-store');

    const sku = await http.inject({
      method: 'POST',
      url: '/api/v2/skus',
      headers: { ...mutationHeaders, 'idempotency-key': 'v2-sku-command-1' },
      payload: { productId: product.json().id, skuCode: 'V2-SKU-1', name: 'V2 SKU', unit: 'PCS', standardizationMode: 'STRICT' },
    });
    expect(sku.statusCode).toBe(201);
    expect(sku.json()).toMatchObject({ trackingMode: 'NONE', baseUnit: 'PCS', standardizationMode: 'STRICT', lowStockThreshold: '0.000000' });
    const skusByCode = await http.inject({ method: 'GET', url: '/api/v2/skus?sort=skuCode&page%5Bsize%5D=100', headers: { cookie } });
    expect(skusByCode.statusCode).toBe(200);
    expect(skusByCode.json().data.map((value: { skuCode: string }) => value.skuCode)).toEqual(['V2-SKU-1']);
    for (const sort of ['skuCode', '-skuCode', 'name', '-name', 'status', '-status', 'id', '-id', 'createdAt', '-createdAt', 'updatedAt', '-updatedAt', '-updatedAt,-id']) {
      const response = await http.inject({ method: 'GET', url: `/api/v2/skus?sort=${sort}&page%5Bsize%5D=100`, headers: { cookie } });
      expect(response.statusCode, `SKU sort ${sort}`).toBe(200);
    }
    const duplicateSkuFilter = await http.inject({ method: 'GET', url: '/api/v2/skus?filter%5Bstatus%5D=ACTIVE&filter%5Bstatus%5D=INACTIVE', headers: { cookie } });
    expect(duplicateSkuFilter.statusCode).toBe(400);
    expect(duplicateSkuFilter.json()).toMatchObject({ code: 'VALIDATION_FAILED', meta: { violations: [{ field: 'filter[status]', code: 'DUPLICATE_QUERY_PARAMETER' }] } });
    for (const [skuCode, name, key] of [['V2-SKU-2', 'V2 SKU 2', 'v2-sku-command-2'], ['V2-SKU-3', 'V2 SKU 3', 'v2-sku-command-3'] as const]) {
      const extraSku = await http.inject({ method: 'POST', url: '/api/v2/skus', headers: { ...mutationHeaders, 'idempotency-key': key }, payload: { productId: product.json().id, skuCode, name, unit: 'PCS', standardizationMode: 'STRICT' } });
      expect(extraSku.statusCode).toBe(201);
    }
    const policyValidFrom = new Date(Date.now() - 1000).toISOString();
    const policy = await http.inject({
      method: 'PATCH',
      url: `/api/v2/skus/${sku.json().id}`,
      headers: { ...mutationHeaders, 'idempotency-key': 'v2-sku-policy-create-1', 'if-match': '"v1"' },
      payload: { pricePolicy: { action: 'CREATE', currency: 'USD', unitPrice: '10.0000', validFrom: policyValidFrom, validTo: null, isPrimary: true, riskBufferBps: 25 } },
    });
    expect(policy.statusCode).toBe(200);
    expect(policy.json()).toMatchObject({ version: 2, pricePolicies: [{ version: 1, currency: 'USD', unitPrice: '10.0000', isPrimary: true, riskBufferBps: 25, lifecycle: 'ACTIVE' }] });
    const policyId = policy.json().pricePolicies[0].policyId as string;
    const policyReplay = await http.inject({
      method: 'PATCH',
      url: `/api/v2/skus/${sku.json().id}`,
      headers: { ...mutationHeaders, 'idempotency-key': 'v2-sku-policy-create-1', 'if-match': '"v1"' },
      payload: { pricePolicy: { action: 'CREATE', currency: 'USD', unitPrice: '10.0000', validFrom: policyValidFrom, validTo: null, isPrimary: true, riskBufferBps: 25 } },
    });
    expect(policyReplay.statusCode).toBe(200);
    expect(policyReplay.headers['idempotent-replay']).toBe('true');

    const sameCurrencyOrder = await http.inject({
      method: 'POST',
      url: '/api/v2/orders',
      headers: { ...mutationHeaders, 'idempotency-key': 'v2-standard-order-usd-1' },
      payload: { customerId, orderNo: 'V2-SO-USD-1', currency: 'USD', lines: [{ itemKind: 'STANDARD', skuId: sku.json().id, quantity: '2' }] },
    });
    expect(sameCurrencyOrder.statusCode).toBe(201);
    expect(sameCurrencyOrder.json().lines[0]).toMatchObject({ itemKind: 'STANDARD', currency: 'USD', effectiveUnitPrice: '10.0000', priceSnapshot: { sourceKind: 'CATALOG_POLICY', sourceCurrency: 'USD', sourceUnitPrice: '10.0000' }, fxSnapshot: null });
    await pool.query(`INSERT INTO catalog.exchange_rate_snapshot (id,organization_id,base_currency,quote_currency,rate,source,captured_at,snapshot) VALUES ($1,$2,'USD','EUR',0.920000000000,'test-rate',clock_timestamp(),'{}'::jsonb)`, ['00000000-0000-4000-8000-000000000710', organizationId]);
    const crossCurrencyOrder = await http.inject({
      method: 'POST',
      url: '/api/v2/orders',
      headers: { ...mutationHeaders, 'idempotency-key': 'v2-standard-order-eur-1' },
      payload: { customerId, orderNo: 'V2-SO-EUR-1', currency: 'EUR', lines: [{ itemKind: 'STANDARD', skuId: sku.json().id, quantity: '2' }] },
    });
    expect(crossCurrencyOrder.statusCode).toBe(201);
    expect(crossCurrencyOrder.json().lines[0]).toMatchObject({ itemKind: 'STANDARD', currency: 'EUR', priceSnapshot: { sourceCurrency: 'USD' }, fxSnapshot: { baseCurrency: 'USD', quoteCurrency: 'EUR', riskBufferBps: 25 } });
    const crossCurrencyOrderClone = await http.inject({
      method: 'POST',
      url: '/api/v2/orders',
      headers: { ...mutationHeaders, 'idempotency-key': 'v2-standard-order-eur-2' },
      payload: { customerId, orderNo: 'V2-SO-EUR-2', currency: 'EUR', lines: [{ itemKind: 'STANDARD', skuId: sku.json().id, quantity: '2' }] },
    });
    expect(crossCurrencyOrderClone.statusCode).toBe(201);
    const crossSnapshotRows = (await pool.query<{ order_id: string; price_snapshot_v2_id: string; fx_snapshot_v2_id: string }>('SELECT order_id,price_snapshot_v2_id,fx_snapshot_v2_id FROM orders.order_item WHERE organization_id=$1 AND order_id=ANY($2::uuid[]) ORDER BY order_id', [organizationId, [crossCurrencyOrder.json().id, crossCurrencyOrderClone.json().id]])).rows;
    expect(crossSnapshotRows).toHaveLength(2);
    expect(new Set(crossSnapshotRows.map((row) => row.price_snapshot_v2_id)).size).toBe(2);
    expect(new Set(crossSnapshotRows.map((row) => row.fx_snapshot_v2_id)).size).toBe(2);
    const actorScopedLineId = crossCurrencyOrder.json().lines[0].lineId as string;
    const actorScopedOrderId = crossCurrencyOrder.json().id as string;
    const actorScopedPayload = { lines: [{ itemKind: 'STANDARD', lineId: actorScopedLineId, skuId: sku.json().id, quantity: '2', imageFileId: null }] };
    const frozenApplicationNow = new Date('2026-01-01T00:00:00.123Z').valueOf();
    const actorScopedBefore = (await pool.query<{ price: number; fx: number; audits: number; outbox: number }>('SELECT (SELECT count(*)::int FROM catalog.price_snapshot_v2 WHERE organization_id=$1) AS price,(SELECT count(*)::int FROM orders.fx_snapshot_v2 WHERE organization_id=$1) AS fx,(SELECT count(*)::int FROM audit.audit_event WHERE organization_id=$1 AND resource_type=\'ORDER\' AND resource_id=$2 AND action=\'order.updated\') AS audits,(SELECT count(*)::int FROM integration.outbox_event WHERE organization_id=$1 AND aggregate_type=\'ORDER\' AND aggregate_id=$2 AND event_type=\'order.updated\') AS outbox', [organizationId, actorScopedOrderId])).rows[0]!;
    const actorScopedPriceIdsBefore = new Set((await pool.query<{ id: string }>('SELECT id FROM catalog.price_snapshot_v2 WHERE organization_id=$1', [organizationId])).rows.map((row) => row.id));
    const actorScopedFxIdsBefore = new Set((await pool.query<{ id: string }>('SELECT id FROM orders.fx_snapshot_v2 WHERE organization_id=$1', [organizationId])).rows.map((row) => row.id));
    vi.spyOn(Date, 'now').mockReturnValue(frozenApplicationNow);
    try {
      const actorAEdit = await http.inject({ method: 'PATCH', url: `/api/v2/orders/${actorScopedOrderId}`, headers: { ...mutationHeaders, 'idempotency-key': 'v2-actor-shared-key', 'if-match': '"v1"' }, payload: actorScopedPayload });
      expect(actorAEdit.statusCode).toBe(200);
      const actorBEdit = await http.inject({ method: 'PATCH', url: `/api/v2/orders/${actorScopedOrderId}`, headers: { cookie: actorBCookie, 'x-csrf-token': actorBCsrfToken, 'idempotency-key': 'v2-actor-shared-key', 'if-match': '"v2"' }, payload: actorScopedPayload });
      expect(actorBEdit.statusCode).toBe(200);
    } finally {
      vi.restoreAllMocks();
    }
    const actorScopedRows = (await pool.query<{ actor_user_id: string; command_id: string; state: string }>('SELECT r.actor_user_id,r.id AS command_id,r.state FROM integration.idempotency_record r WHERE r.organization_id=$1 AND r.operation_id=\'updateOrderV2\' AND r.key_hash=digest($2,\'sha256\') ORDER BY r.actor_user_id', [organizationId, 'v2-actor-shared-key'])).rows;
    expect(actorScopedRows).toHaveLength(2);
    expect(actorScopedRows.map((row) => row.actor_user_id).sort()).toEqual([actorBId, actorId].sort());
    expect(new Set(actorScopedRows.map((row) => row.command_id)).size).toBe(2);
    expect(new Set(actorScopedRows.map((row) => row.state))).toEqual(new Set(['SUCCEEDED']));
    const actorScopedPriceIdsAfter = new Set((await pool.query<{ id: string }>('SELECT id FROM catalog.price_snapshot_v2 WHERE organization_id=$1', [organizationId])).rows.map((row) => row.id));
    const actorScopedFxIdsAfter = new Set((await pool.query<{ id: string }>('SELECT id FROM orders.fx_snapshot_v2 WHERE organization_id=$1', [organizationId])).rows.map((row) => row.id));
    const newPriceSnapshotIds = [...actorScopedPriceIdsAfter].filter((id) => !actorScopedPriceIdsBefore.has(id));
    const newFxSnapshotIds = [...actorScopedFxIdsAfter].filter((id) => !actorScopedFxIdsBefore.has(id));
    expect(newPriceSnapshotIds).toHaveLength(2);
    expect(newFxSnapshotIds).toHaveLength(2);
    console.info(`P1_05_01_ACTOR_COMMANDS ${JSON.stringify({ actorScopedRows, newPriceSnapshotIds, newFxSnapshotIds })}`);
    const actorScopedEffects = (await pool.query<{ version: number; audits: number; outbox: number; snapshots: number; fx: number }>('SELECT (SELECT version FROM orders.order_header WHERE organization_id=$1 AND id=$2)::int AS version,(SELECT count(*)::int FROM audit.audit_event WHERE organization_id=$1 AND resource_type=\'ORDER\' AND resource_id=$2 AND action=\'order.updated\') AS audits,(SELECT count(*)::int FROM integration.outbox_event WHERE organization_id=$1 AND aggregate_type=\'ORDER\' AND aggregate_id=$2 AND event_type=\'order.updated\') AS outbox,(SELECT count(*)::int FROM catalog.price_snapshot_v2 WHERE organization_id=$1) AS snapshots,(SELECT count(*)::int FROM orders.fx_snapshot_v2 WHERE organization_id=$1) AS fx', [organizationId, actorScopedOrderId])).rows[0]!;
    expect(actorScopedEffects.version).toBe(3);
    expect(actorScopedEffects.audits).toBe(actorScopedBefore.audits + 2);
    expect(actorScopedEffects.outbox).toBe(actorScopedBefore.outbox + 2);
    expect(actorScopedEffects.snapshots).toBe(actorScopedBefore.price + 2);
    expect(actorScopedEffects.fx).toBe(actorScopedBefore.fx + 2);
    const actorAReplay = await http.inject({ method: 'PATCH', url: `/api/v2/orders/${actorScopedOrderId}`, headers: { ...mutationHeaders, 'idempotency-key': 'v2-actor-shared-key', 'if-match': '"v1"' }, payload: actorScopedPayload });
    const actorBReplay = await http.inject({ method: 'PATCH', url: `/api/v2/orders/${actorScopedOrderId}`, headers: { cookie: actorBCookie, 'x-csrf-token': actorBCsrfToken, 'idempotency-key': 'v2-actor-shared-key', 'if-match': '"v2"' }, payload: actorScopedPayload });
    expect(actorAReplay.statusCode).toBe(200);
    expect(actorBReplay.statusCode).toBe(200);
    expect(actorAReplay.headers['idempotent-replay']).toBe('true');
    expect(actorBReplay.headers['idempotent-replay']).toBe('true');
    const actorScopedReplayEffects = (await pool.query<{ version: number; audits: number; outbox: number; snapshots: number; fx: number }>('SELECT (SELECT version FROM orders.order_header WHERE organization_id=$1 AND id=$2)::int AS version,(SELECT count(*)::int FROM audit.audit_event WHERE organization_id=$1 AND resource_type=\'ORDER\' AND resource_id=$2 AND action=\'order.updated\') AS audits,(SELECT count(*)::int FROM integration.outbox_event WHERE organization_id=$1 AND aggregate_type=\'ORDER\' AND aggregate_id=$2 AND event_type=\'order.updated\') AS outbox,(SELECT count(*)::int FROM catalog.price_snapshot_v2 WHERE organization_id=$1) AS snapshots,(SELECT count(*)::int FROM orders.fx_snapshot_v2 WHERE organization_id=$1) AS fx', [organizationId, actorScopedOrderId])).rows[0]!;
    expect(actorScopedReplayEffects).toEqual(actorScopedEffects);
    console.info(`P1_05_01_REPLAY_EFFECTS ${JSON.stringify({ actorAStatus: actorAReplay.statusCode, actorBStatus: actorBReplay.statusCode, actorAReplay: actorAReplay.headers['idempotent-replay'], actorBReplay: actorBReplay.headers['idempotent-replay'], effects: actorScopedReplayEffects })}`);
    const policyReplacement = await http.inject({
      method: 'PATCH',
      url: `/api/v2/skus/${sku.json().id}`,
      headers: { ...mutationHeaders, 'idempotency-key': 'v2-sku-policy-replace-1', 'if-match': '"v2"' },
      payload: { pricePolicy: { action: 'REPLACE', policyId, version: 1, currency: 'USD', unitPrice: '11.0000', validFrom: policyValidFrom, validTo: null, isPrimary: true, riskBufferBps: 25 } },
    });
    expect(policyReplacement.statusCode).toBe(200);
    expect(policyReplacement.json()).toMatchObject({ version: 3, pricePolicies: [{ policyId, version: 2, unitPrice: '11.0000' }] });
    const stalePolicy = await http.inject({
      method: 'PATCH',
      url: `/api/v2/skus/${sku.json().id}`,
      headers: { ...mutationHeaders, 'idempotency-key': 'v2-sku-policy-stale-1', 'if-match': '"v3"' },
      payload: { pricePolicy: { action: 'REPLACE', policyId, version: 1, currency: 'USD', unitPrice: '12.0000', validFrom: policyValidFrom, validTo: null, isPrimary: true, riskBufferBps: 25 } },
    });
    expect(stalePolicy.statusCode).toBe(409);
    expect(stalePolicy.json()).toMatchObject({ code: 'VERSION_CONFLICT' });

    const order = await http.inject({
      method: 'POST',
      url: '/api/v2/orders',
      headers: { ...mutationHeaders, 'idempotency-key': 'v2-order-command-1' },
      payload: { customerId, orderNo: 'V2-SO-1', currency: 'USD', lines: [{ itemKind: 'NON_STANDARD', name: 'Custom item', unit: 'PCS', quantity: '2', quotedUnitPrice: '3.50', standardizationMode: 'SIMPLE' }] },
    });
    expect(order.statusCode).toBe(201);
    expect(order.json()).toMatchObject({ status: 'DRAFT', stage: 'INITIAL_CONTACT', capabilities: expect.arrayContaining(['order.update', 'order.transition']), allowedTransitions: [{ action: 'ADVANCE', toStage: 'QUOTING' }, { action: 'CANCEL' }] });
    expect(order.json().lines[0]).toMatchObject({ itemKind: 'NON_STANDARD', currency: 'USD', fxSnapshot: null, priceSnapshot: { sourceKind: 'MANUAL_QUOTE', sourceCurrency: 'USD' } });
    const ordersByNumber = await http.inject({ method: 'GET', url: '/api/v2/orders?sort=orderNo&page%5Bsize%5D=100', headers: { cookie } });
    expect(ordersByNumber.statusCode).toBe(200);
    expect(ordersByNumber.json().data.map((value: { orderNo: string }) => value.orderNo)).toEqual(['V2-SO-1', 'V2-SO-EUR-1', 'V2-SO-EUR-2', 'V2-SO-USD-1']);
    for (const sort of ['orderNo', '-orderNo', 'status', '-status', 'id', '-id', 'createdAt', '-createdAt', 'updatedAt', '-updatedAt', '-updatedAt,-id']) {
      const response = await http.inject({ method: 'GET', url: `/api/v2/orders?sort=${sort}&page%5Bsize%5D=100`, headers: { cookie } });
      expect(response.statusCode, `Order sort ${sort}`).toBe(200);
    }
    const duplicateOrderPageSize = await http.inject({ method: 'GET', url: '/api/v2/orders?page%5Bsize%5D=1&page%5Bsize%5D=2', headers: { cookie } });
    expect(duplicateOrderPageSize.statusCode).toBe(400);
    expect(duplicateOrderPageSize.json()).toMatchObject({ code: 'VALIDATION_FAILED', meta: { violations: [{ field: 'page[size]', code: 'DUPLICATE_QUERY_PARAMETER' }] } });

    // Exercise the actual PostgreSQL precision boundary. pg's default Date parser rounds
    // timestamptz to milliseconds, while the keyset predicate must retain all six digits.
    await pool.query(`WITH ranked AS (SELECT id, row_number() OVER (ORDER BY id) AS rn FROM catalog.product WHERE organization_id=$1)
      UPDATE catalog.product p SET created_at=timestamp with time zone '2026-01-01 00:00:00+00' + GREATEST(ranked.rn - 2, 0) * interval '1 microsecond', updated_at=timestamp with time zone '2026-01-01 00:00:00+00' + GREATEST(ranked.rn - 2, 0) * interval '1 microsecond'
      FROM ranked WHERE p.id=ranked.id`, [organizationId]);
    await pool.query(`WITH ranked AS (SELECT id, row_number() OVER (ORDER BY id) AS rn FROM catalog.sku WHERE organization_id=$1)
      UPDATE catalog.sku s SET created_at=timestamp with time zone '2026-01-01 00:00:00+00' + GREATEST(ranked.rn - 2, 0) * interval '1 microsecond', updated_at=timestamp with time zone '2026-01-01 00:00:00+00' + GREATEST(ranked.rn - 2, 0) * interval '1 microsecond'
      FROM ranked WHERE s.id=ranked.id`, [organizationId]);
    await pool.query(`WITH ranked AS (SELECT id, row_number() OVER (ORDER BY id) AS rn FROM orders.order_header WHERE organization_id=$1)
      UPDATE orders.order_header o SET created_at=timestamp with time zone '2026-01-01 00:00:00+00' + GREATEST(ranked.rn - 2, 0) * interval '1 microsecond', updated_at=timestamp with time zone '2026-01-01 00:00:00+00' + GREATEST(ranked.rn - 2, 0) * interval '1 microsecond'
      FROM ranked WHERE o.id=ranked.id`, [organizationId]);
    const collectPageIds = async (path: string, sort: string, expectedCount: number): Promise<string[]> => {
      const ids: string[] = [];
      let after: string | undefined;
      for (let page = 0; page < expectedCount + 2; page += 1) {
        const query = new URLSearchParams({ sort, 'page[size]': '1' });
        if (after !== undefined) query.set('page[after]', after);
        const response = await http.inject({ method: 'GET', url: `${path}?${query.toString()}`, headers: { cookie } });
        expect(response.statusCode, `${path} sort=${sort} page=${page}`).toBe(200);
        const body = response.json() as { data: Array<{ id: string }>; page: { hasNext: boolean; nextCursor: string | null } };
        ids.push(...body.data.map((item) => item.id));
        if (!body.page.hasNext) {
          expect(body.page.nextCursor).toBeNull();
          expect(ids).toHaveLength(expectedCount);
          expect(new Set(ids).size).toBe(expectedCount);
          return ids;
        }
        expect(body.page.nextCursor).toEqual(expect.any(String));
        expect(body.page.nextCursor).not.toBe(after);
        after = body.page.nextCursor!;
      }
      throw new Error(`keyset pagination did not terminate for ${path} sort=${sort}`);
    };
    for (const sort of ['createdAt', '-createdAt', 'updatedAt', '-updatedAt', '-updatedAt,-id']) await collectPageIds('/api/v2/products', sort, 3);
    for (const sort of ['createdAt', '-createdAt', 'updatedAt', '-updatedAt', '-updatedAt,-id']) await collectPageIds('/api/v2/skus', sort, 3);
    for (const sort of ['createdAt', '-createdAt', 'updatedAt', '-updatedAt', '-updatedAt,-id']) await collectPageIds('/api/v2/orders', sort, 4);

    const snapshotOrder = await http.inject({
      method: 'POST',
      url: '/api/v2/orders',
      headers: { ...mutationHeaders, 'idempotency-key': 'v2-snapshot-order-1' },
      payload: { customerId, orderNo: 'V2-SO-SNAPSHOT-1', currency: 'USD', lines: [{ itemKind: 'NON_STANDARD', name: 'Custom item', unit: 'PCS', quantity: '2', quotedUnitPrice: '3.50', standardizationMode: 'SIMPLE' }] },
    });
    expect(snapshotOrder.statusCode).toBe(201);
    const snapshotOrderId = snapshotOrder.json().id as string;
    const snapshotLineId = snapshotOrder.json().lines[0].lineId as string;
    const initialOrderId = order.json().id as string;
    const sameFactOrderSnapshots = (await pool.query<{ order_id: string; snapshot_id: string }>('SELECT order_id,price_snapshot_v2_id AS snapshot_id FROM orders.order_item WHERE organization_id=$1 AND order_id=ANY($2::uuid[]) ORDER BY order_id', [organizationId, [initialOrderId, snapshotOrderId]])).rows;
    expect(sameFactOrderSnapshots).toHaveLength(2);
    expect(new Set(sameFactOrderSnapshots.map((row) => row.snapshot_id)).size).toBe(2);
    const beforeSnapshotEdit = (await pool.query<{ id: string; fingerprint: string }>('SELECT ps.id,ps.fingerprint FROM orders.order_item oi JOIN catalog.price_snapshot_v2 ps ON ps.organization_id=oi.organization_id AND ps.id=oi.price_snapshot_v2_id WHERE oi.organization_id=$1 AND oi.order_id=$2', [organizationId, snapshotOrderId])).rows[0]!;
    const beforeSnapshotEffects = {
      snapshots: (await pool.query<{ count: number }>('SELECT count(*)::int AS count FROM catalog.price_snapshot_v2 WHERE organization_id=$1', [organizationId])).rows[0]!.count,
      audits: (await pool.query<{ count: number }>(`SELECT count(*)::int AS count FROM audit.audit_event WHERE organization_id=$1 AND resource_type='ORDER' AND resource_id=$2 AND action='order.updated'`, [organizationId, snapshotOrderId])).rows[0]!.count,
      outbox: (await pool.query<{ count: number }>(`SELECT count(*)::int AS count FROM integration.outbox_event WHERE organization_id=$1 AND aggregate_type='ORDER' AND aggregate_id=$2 AND event_type='order.updated'`, [organizationId, snapshotOrderId])).rows[0]!.count,
    };
    const snapshotEdit = await http.inject({
      method: 'PATCH',
      url: `/api/v2/orders/${snapshotOrderId}`,
      headers: { ...mutationHeaders, 'idempotency-key': 'v2-snapshot-order-edit-1', 'if-match': '"v1"' },
      payload: { lines: [{ itemKind: 'NON_STANDARD', lineId: snapshotLineId, name: 'Custom item', unit: 'PCS', quantity: '2', quotedUnitPrice: '3.50', standardizationMode: 'SIMPLE', imageFileId: null }] },
    });
    expect(snapshotEdit.statusCode).toBe(200);
    const afterSnapshotEdit = (await pool.query<{ id: string; fingerprint: string; count: string }>('SELECT oi.price_snapshot_v2_id AS id,ps.fingerprint,(SELECT count(*)::text FROM catalog.price_snapshot_v2 WHERE organization_id=$1 AND fingerprint=$2) FROM orders.order_item oi JOIN catalog.price_snapshot_v2 ps ON ps.organization_id=oi.organization_id AND ps.id=oi.price_snapshot_v2_id WHERE oi.organization_id=$1 AND oi.order_id=$3', [organizationId, beforeSnapshotEdit.fingerprint, snapshotOrderId])).rows[0]!;
    expect(afterSnapshotEdit.id).not.toBe(beforeSnapshotEdit.id);
    await expect(pool.query('SELECT id FROM catalog.price_snapshot_v2 WHERE organization_id=$1 AND id=$2', [organizationId, beforeSnapshotEdit.id])).resolves.toMatchObject({ rows: [{ id: beforeSnapshotEdit.id }] });
    expect(afterSnapshotEdit.count).toBe('1');
    const afterSnapshotEffects = {
      snapshots: (await pool.query<{ count: number }>('SELECT count(*)::int AS count FROM catalog.price_snapshot_v2 WHERE organization_id=$1', [organizationId])).rows[0]!.count,
      audits: (await pool.query<{ count: number }>(`SELECT count(*)::int AS count FROM audit.audit_event WHERE organization_id=$1 AND resource_type='ORDER' AND resource_id=$2 AND action='order.updated'`, [organizationId, snapshotOrderId])).rows[0]!.count,
      outbox: (await pool.query<{ count: number }>(`SELECT count(*)::int AS count FROM integration.outbox_event WHERE organization_id=$1 AND aggregate_type='ORDER' AND aggregate_id=$2 AND event_type='order.updated'`, [organizationId, snapshotOrderId])).rows[0]!.count,
    };
    expect(afterSnapshotEffects).toEqual({ snapshots: beforeSnapshotEffects.snapshots + 1, audits: beforeSnapshotEffects.audits + 1, outbox: beforeSnapshotEffects.outbox + 1 });
    const snapshotEditReplay = await http.inject({
      method: 'PATCH',
      url: `/api/v2/orders/${snapshotOrderId}`,
      headers: { ...mutationHeaders, 'idempotency-key': 'v2-snapshot-order-edit-1', 'if-match': '"v1"' },
      payload: { lines: [{ itemKind: 'NON_STANDARD', lineId: snapshotLineId, name: 'Custom item', unit: 'PCS', quantity: '2', quotedUnitPrice: '3.50', standardizationMode: 'SIMPLE', imageFileId: null }] },
    });
    expect(snapshotEditReplay.statusCode).toBe(200);
    expect(snapshotEditReplay.headers['idempotent-replay']).toBe('true');
    await expect(pool.query<{ count: number }>('SELECT count(*)::int AS count FROM catalog.price_snapshot_v2 WHERE organization_id=$1', [organizationId])).resolves.toMatchObject({ rows: [{ count: afterSnapshotEffects.snapshots }] });
    await expect(pool.query<{ count: number }>(`SELECT count(*)::int AS count FROM audit.audit_event WHERE organization_id=$1 AND resource_type='ORDER' AND resource_id=$2 AND action='order.updated'`, [organizationId, snapshotOrderId])).resolves.toMatchObject({ rows: [{ count: afterSnapshotEffects.audits }] });
    await expect(pool.query<{ count: number }>(`SELECT count(*)::int AS count FROM integration.outbox_event WHERE organization_id=$1 AND aggregate_type='ORDER' AND aggregate_id=$2 AND event_type='order.updated'`, [organizationId, snapshotOrderId])).resolves.toMatchObject({ rows: [{ count: afterSnapshotEffects.outbox }] });

    const orderId = order.json().id as string;
    const read = await http.inject({ method: 'GET', url: `/api/v2/orders/${orderId}`, headers: { cookie } });
    expect(read.statusCode).toBe(200);
    expect(read.headers.etag).toBe('"v1"');
    const patch = await http.inject({
      method: 'PATCH',
      url: `/api/v2/orders/${orderId}`,
      headers: { ...mutationHeaders, 'idempotency-key': 'v2-order-edit-1', 'if-match': '"v1"' },
      payload: { metadata: { source: 'v2-test' }, lines: [{ itemKind: 'NON_STANDARD', lineId: order.json().lines[0].lineId, name: 'Custom item revised', unit: 'PCS', quantity: '1', quotedUnitPrice: '4.00', standardizationMode: 'SIMPLE', imageFileId }] },
    });
    expect(patch.statusCode).toBe(200);
    expect(patch.json().metadata).toEqual({ source: 'v2-test' });
    expect(patch.json().totalAmount).toBe('4.0000');
    await expect(pool.query('SELECT resource_type,resource_id,purpose,resource_owner_id FROM files.file_link WHERE organization_id=$1 AND file_id=$2', [organizationId, imageFileId])).resolves.toMatchObject({ rows: [{ resource_type: 'ORDER', resource_id: orderId, purpose: 'IMAGE', resource_owner_id: actorId }] });

    const replaceImage = await http.inject({
      method: 'PATCH',
      url: `/api/v2/orders/${orderId}`,
      headers: { ...mutationHeaders, 'idempotency-key': 'v2-order-image-replace-1', 'if-match': '"v2"' },
      payload: { lines: [{ itemKind: 'NON_STANDARD', lineId: order.json().lines[0].lineId, name: 'Custom item replaced', unit: 'PCS', quantity: '1', quotedUnitPrice: '5.00', standardizationMode: 'SIMPLE', imageFileId: replacementImageFileId }] },
    });
    expect(replaceImage.statusCode).toBe(200);
    await expect(pool.query('SELECT file_id FROM files.file_link WHERE organization_id=$1 AND resource_type=\'ORDER\' AND resource_id=$2 AND purpose=\'IMAGE\' ORDER BY file_id', [organizationId, orderId])).resolves.toMatchObject({ rows: [{ file_id: replacementImageFileId }] });
    const replaceReplay = await http.inject({
      method: 'PATCH',
      url: `/api/v2/orders/${orderId}`,
      headers: { ...mutationHeaders, 'idempotency-key': 'v2-order-image-replace-1', 'if-match': '"v2"' },
      payload: { lines: [{ itemKind: 'NON_STANDARD', lineId: order.json().lines[0].lineId, name: 'Custom item replaced', unit: 'PCS', quantity: '1', quotedUnitPrice: '5.00', standardizationMode: 'SIMPLE', imageFileId: replacementImageFileId }] },
    });
    expect(replaceReplay.statusCode).toBe(200);
    await expect(pool.query('SELECT count(*)::int AS count FROM files.file_link WHERE organization_id=$1 AND resource_type=\'ORDER\' AND resource_id=$2 AND purpose=\'IMAGE\'', [organizationId, orderId])).resolves.toMatchObject({ rows: [{ count: 1 }] });
    const removeImage = await http.inject({
      method: 'PATCH',
      url: `/api/v2/orders/${orderId}`,
      headers: { ...mutationHeaders, 'idempotency-key': 'v2-order-image-remove-1', 'if-match': '"v3"' },
      payload: { lines: [{ itemKind: 'NON_STANDARD', lineId: order.json().lines[0].lineId, name: 'Custom item without image', unit: 'PCS', quantity: '1', quotedUnitPrice: '5.00', standardizationMode: 'SIMPLE', imageFileId: null }] },
    });
    expect(removeImage.statusCode).toBe(200);
    await expect(pool.query('SELECT count(*)::int AS count FROM files.file_link WHERE organization_id=$1 AND resource_type=\'ORDER\' AND resource_id=$2 AND purpose=\'IMAGE\'', [organizationId, orderId])).resolves.toMatchObject({ rows: [{ count: 0 }] });
    const rollbackImage = await http.inject({
      method: 'PATCH',
      url: `/api/v2/orders/${orderId}`,
      headers: { ...mutationHeaders, 'idempotency-key': 'v2-order-image-rollback-1', 'if-match': '"v4"' },
      payload: { lines: [{ itemKind: 'NON_STANDARD', lineId: order.json().lines[0].lineId, name: 'Should rollback', unit: 'PCS', quantity: '1', quotedUnitPrice: '6.00', standardizationMode: 'SIMPLE', imageFileId: notReadyFileId }] },
    });
    expect(rollbackImage.statusCode).toBe(409);
    await expect(pool.query('SELECT count(*)::int AS count FROM files.file_link WHERE organization_id=$1 AND resource_type=\'ORDER\' AND resource_id=$2 AND purpose=\'IMAGE\'', [organizationId, orderId])).resolves.toMatchObject({ rows: [{ count: 0 }] });

    const cancelled = await http.inject({
      method: 'POST',
      url: `/api/v2/orders/${orderId}/transitions`,
      headers: { ...mutationHeaders, 'idempotency-key': 'v2-order-cancel-1', 'if-match': '"v4"' },
      payload: { action: 'CANCEL' },
    });
    expect(cancelled.statusCode).toBe(200);
    expect(cancelled.json()).toMatchObject({ status: 'CANCELLED', allowedTransitions: [], capabilities: [] });

    const invalidQuery = await http.inject({ method: 'GET', url: '/api/v2/products?sort=not-allowlisted', headers: { cookie } });
    expect(invalidQuery.statusCode).toBe(400);
    expect(invalidQuery.json()).toMatchObject({ code: 'VALIDATION_FAILED' });

    const repository = app.get<PostgresIdempotencyRepository>(IDEMPOTENCY_REPOSITORY);
    type FenceOwnerHook = (client: unknown, claim: unknown) => Promise<unknown>;
    const fenced = repository as unknown as { fenceOwner: FenceOwnerHook };
    const originalFenceOwner = fenced.fenceOwner.bind(repository);
    fenced.fenceOwner = async () => { throw new IdempotencyOwnershipLostError(); };
    const ownershipLossRequest = {
      method: 'POST' as const,
      url: '/api/v2/products',
      headers: { ...mutationHeaders, 'idempotency-key': 'v2-owner-loss-1' },
      payload: { productCode: 'V2-OWNER-LOSS', name: 'Owner loss', unit: 'PCS' },
    };
    const ownershipLoss = await http.inject(ownershipLossRequest);
    expect(ownershipLoss.statusCode).toBe(503);
    expect(ownershipLoss.json()).toMatchObject({ status: 503, code: 'DEPENDENCY_UNAVAILABLE', retryable: true });
    expect(ownershipLoss.headers['cache-control']).toBe('no-store');
    expect(ownershipLoss.headers['content-location']).toBeUndefined();
    expect(ownershipLoss.headers['retry-after']).toBeUndefined();
    await expect(pool.query<{ state: string; http_status: number | null; problem_body: unknown }>("SELECT state,http_status,problem_body FROM integration.idempotency_record WHERE organization_id=$1 AND actor_user_id=$2 AND operation_id='createProductV2' AND key_hash=digest('v2-owner-loss-1','sha256')", [organizationId, actorId])).resolves.toSatisfy((result) => result.rows[0]?.state === 'IN_PROGRESS' && result.rows[0]?.http_status === null && result.rows[0]?.problem_body === null);
    await expect(pool.query('SELECT count(*)::int AS count FROM catalog.product WHERE organization_id=$1 AND product_code=$2', [organizationId, 'V2-OWNER-LOSS'])).resolves.toMatchObject({ rows: [{ count: 0 }] });
    fenced.fenceOwner = originalFenceOwner;
    const ownershipRecovered = await http.inject(ownershipLossRequest);
    expect(ownershipRecovered.statusCode).toBe(201);
  });

  it.skipIf(process.env.DATABASE_URL === undefined)('executes the v2 strict inventory and deposit reservation lifecycle over HTTP and PostgreSQL', async () => {
    if (app === undefined || pool === undefined) return;
    const database = pool;
    const http = app.getHttpAdapter().getInstance();
    const mutationHeaders = { cookie, 'x-csrf-token': csrfToken };
    const defaultLocationId = '00000000-0000-4000-8000-000000000720';
    await pool.query(`INSERT INTO inventory.location (id,organization_id,code,name) VALUES ($1,$2,'DEFAULT','Default warehouse') ON CONFLICT (organization_id,code) DO NOTHING`, [defaultLocationId, organizationId]);

    const product = await http.inject({
      method: 'POST',
      url: '/api/v2/products',
      headers: { ...mutationHeaders, 'idempotency-key': 'v2-inventory-product-1' },
      payload: { productCode: 'V2-INV-P-1', name: 'Inventory product', unit: 'PCS' },
    });
    expect(product.statusCode).toBe(201);
    const sku = await http.inject({
      method: 'POST',
      url: '/api/v2/skus',
      headers: { ...mutationHeaders, 'idempotency-key': 'v2-inventory-sku-1' },
      payload: { productId: product.json().id, skuCode: 'V2-INV-SKU-1', name: 'Inventory SKU', unit: 'PCS', standardizationMode: 'STRICT' },
    });
    expect(sku.statusCode).toBe(201);
    const policy = await http.inject({
      method: 'PATCH',
      url: `/api/v2/skus/${sku.json().id}`,
      headers: { ...mutationHeaders, 'idempotency-key': 'v2-inventory-policy-1', 'if-match': '"v1"' },
      payload: { pricePolicy: { action: 'CREATE', currency: 'USD', unitPrice: '10.0000', validFrom: new Date(Date.now() - 1000).toISOString(), validTo: null, isPrimary: true, riskBufferBps: 0 } },
    });
    expect(policy.statusCode).toBe(200);
    const order = await http.inject({
      method: 'POST',
      url: '/api/v2/orders',
      headers: { ...mutationHeaders, 'idempotency-key': 'v2-inventory-order-1' },
      payload: { customerId, orderNo: 'V2-INV-ORDER-1', currency: 'USD', lines: [{ itemKind: 'STANDARD', skuId: sku.json().id, quantity: '2' }] },
    });
    expect(order.statusCode).toBe(201);
    const orderId = order.json().id as string;
    for (const [toStage, key, version] of [['QUOTING', 'v2-inventory-order-quoting', 1], ['QUOTE_FOLLOW_UP', 'v2-inventory-order-follow-up', 2], ['DEPOSIT_PENDING', 'v2-inventory-order-deposit-pending', 3] as const]) {
      const transition = await http.inject({
        method: 'POST',
        url: `/api/v2/orders/${orderId}/transitions`,
        headers: { ...mutationHeaders, 'idempotency-key': key, 'if-match': `"v${version}"` },
        payload: { action: 'ADVANCE', toStage },
      });
      expect(transition.statusCode, `advance order to ${toStage}: ${JSON.stringify(transition.json())}`).toBe(200);
    }

    const receipt = await http.inject({
      method: 'POST',
      url: '/api/v2/inventory/initial-receipts',
      headers: { ...mutationHeaders, 'x-request-id': '00000000-0000-4000-8000-000000000721', 'idempotency-key': 'v2-inventory-receipt-1' },
      payload: { action: 'INITIAL_RECEIPT', note: 'Initial strict stock', lines: [{ skuId: sku.json().id, locationId: defaultLocationId, quantity: '2.000000' }] },
    });
    expect(receipt.statusCode, JSON.stringify(receipt.json())).toBe(201);
    expect(receipt.json()).toMatchObject({ operationType: 'INITIAL_RECEIPT', lines: [{ quantity: '2.000000', onHandDelta: '2.000000' }] });

    const payment = await http.inject({
      method: 'POST',
      url: '/api/v2/payments',
      headers: { ...mutationHeaders, 'x-request-id': '00000000-0000-4000-8000-000000000722', 'idempotency-key': 'v2-inventory-payment-1' },
      payload: { orderId, paymentType: 'DEPOSIT', amount: '20.0000', currency: 'USD', method: 'BANK_TRANSFER' },
    });
    expect(payment.statusCode, JSON.stringify(payment.json())).toBe(201);
    expect(payment.json()).toMatchObject({ paymentType: 'DEPOSIT', status: 'PENDING', createdBy: actorId, submittedBy: null });
    const paymentId = payment.json().id as string;

    const staleSubmitRequest = {
      method: 'POST' as const,
      url: `/api/v2/payments/${paymentId}/submit-review`,
      headers: { ...mutationHeaders, 'x-request-id': '00000000-0000-4000-8000-000000000733', 'idempotency-key': 'v2-inventory-payment-submit-stale-1', 'if-match': '"v999"' },
      payload: { action: 'SUBMIT_REVIEW' },
    };
    const staleSubmit = await http.inject(staleSubmitRequest);
    expect(staleSubmit.statusCode, JSON.stringify(staleSubmit.json())).toBe(409);
    expect(staleSubmit.json()).toMatchObject({ status: 409, code: 'VERSION_CONFLICT', retryable: false, meta: { kind: 'VERSION_CONFLICT', currentVersion: 1, currentEtag: '"v1"', resourceHref: `/api/v2/payments/${paymentId}` } });
    const staleSubmitReplay = await http.inject(staleSubmitRequest);
    expect(staleSubmitReplay.statusCode).toBe(409);
    expect(staleSubmitReplay.json()).toEqual(staleSubmit.json());

    const submitted = await http.inject({
      method: 'POST',
      url: `/api/v2/payments/${paymentId}/submit-review`,
      headers: { ...mutationHeaders, 'x-request-id': '00000000-0000-4000-8000-000000000723', 'idempotency-key': 'v2-inventory-payment-submit-1', 'if-match': '"v1"' },
      payload: { action: 'SUBMIT_REVIEW' },
    });
    expect(submitted.statusCode).toBe(200);
    expect(submitted.json()).toMatchObject({ status: 'PENDING_REVIEW', version: 2, createdBy: actorId, submittedBy: actorId, submittedAt: expect.any(String) });

    const approved = await http.inject({
      method: 'POST',
      url: `/api/v2/payments/${paymentId}/review`,
      headers: { cookie: actorBCookie, 'x-csrf-token': actorBCsrfToken, 'x-request-id': '00000000-0000-4000-8000-000000000724', 'idempotency-key': 'v2-inventory-payment-approve-1', 'if-match': '"v2"' },
      payload: { action: 'APPROVE', note: 'Reviewed by separate approver' },
    });
    expect(approved.statusCode).toBe(200);
    expect(approved.json()).toMatchObject({ status: 'APPROVED', version: 3, reviewHistory: expect.arrayContaining([expect.objectContaining({ action: 'APPROVE', note: 'Reviewed by separate approver', fromStatus: 'PENDING_REVIEW', toStatus: 'APPROVED' })]) });

    const reservationRow = (await pool.query<{ id: string; version: number }>('SELECT id,version FROM inventory.reservation WHERE organization_id=$1 AND payment_id=$2', [organizationId, paymentId])).rows[0];
    expect(reservationRow).toBeDefined();
    const reservationLineId = (await pool.query<{ id: string }>('SELECT id FROM inventory.reservation_line WHERE organization_id=$1 AND reservation_id=$2', [organizationId, reservationRow!.id])).rows[0]!.id;
    const staleReleaseRequest = {
      method: 'POST' as const,
      url: `/api/v2/inventory/reservations/${reservationRow!.id}/release`,
      headers: { ...mutationHeaders, 'x-request-id': '00000000-0000-4000-8000-000000000734', 'idempotency-key': 'v2-inventory-release-stale-1', 'if-match': '"v999"' },
      payload: { action: 'RELEASE', reasonCode: 'USER_RELEASE', note: 'Stale release', lines: [{ reservationLineId, quantity: '0.500000' }] },
    };
    const staleRelease = await http.inject(staleReleaseRequest);
    expect(staleRelease.statusCode, JSON.stringify(staleRelease.json())).toBe(409);
    expect(staleRelease.json()).toMatchObject({ status: 409, code: 'VERSION_CONFLICT', retryable: false, meta: { kind: 'VERSION_CONFLICT', currentVersion: 1, currentEtag: '"v1"', resourceHref: `/api/v2/inventory/reservations/${reservationRow!.id}` } });
    const staleReleaseReplay = await http.inject(staleReleaseRequest);
    expect(staleReleaseReplay.statusCode).toBe(409);
    expect(staleReleaseReplay.json()).toEqual(staleRelease.json());
    const release = await http.inject({
      method: 'POST',
      url: `/api/v2/inventory/reservations/${reservationRow!.id}/release`,
      headers: { ...mutationHeaders, 'x-request-id': '00000000-0000-4000-8000-000000000725', 'idempotency-key': 'v2-inventory-release-1', 'if-match': '"v1"' },
      payload: { action: 'RELEASE', reasonCode: 'USER_RELEASE', note: 'Partial release', lines: [{ reservationLineId, quantity: '0.500000' }] },
    });
    expect(release.statusCode).toBe(200);
    expect(release.json()).toMatchObject({ reservation: { id: reservationRow!.id, version: 2, status: 'ACTIVE', lines: [{ id: reservationLineId, activeQuantity: '1.500000', consumedQuantity: '0.000000', releasedQuantity: '0.500000' }] }, operation: { operationType: 'RELEASE', reservationId: reservationRow!.id, lines: [{ reservationLineId, quantity: '0.500000', reservedDelta: '-0.500000' }] } });

    const issue = await http.inject({
      method: 'POST',
      url: `/api/v2/inventory/reservations/${reservationRow!.id}/issue`,
      headers: { ...mutationHeaders, 'x-request-id': '00000000-0000-4000-8000-000000000726', 'idempotency-key': 'v2-inventory-issue-1', 'if-match': '"v2"' },
      payload: { action: 'ISSUE', lines: [{ reservationLineId, quantity: '1.500000' }] },
    });
    expect(issue.statusCode).toBe(200);
    expect(issue.json()).toMatchObject({ reservation: { id: reservationRow!.id, version: 3, status: 'CONSUMED', lines: [{ id: reservationLineId, activeQuantity: '0.000000', consumedQuantity: '1.500000', releasedQuantity: '0.500000' }] }, operation: { operationType: 'ISSUE', reservationId: reservationRow!.id, lines: [{ reservationLineId, quantity: '1.500000', onHandDelta: '-1.500000', reservedDelta: '-1.500000' }] } });

    const reservation = await http.inject({ method: 'GET', url: `/api/v2/inventory/reservations/${reservationRow!.id}`, headers: { cookie } });
    expect(reservation.statusCode).toBe(200);
    expect(reservation.headers.etag).toBe('"v3"');
    const operation = await http.inject({ method: 'GET', url: `/api/v2/inventory/operations/${issue.json().operation.id}`, headers: { cookie } });
    expect(operation.statusCode).toBe(200);
    const counts = (await pool.query<{ movements: number; audits: number; outbox: number; on_hand: string; reserved: string; active: string; consumed: string; released: string }>(`SELECT (SELECT count(*)::int FROM inventory.movement WHERE organization_id=$1 AND reservation_id=$2) AS movements,(SELECT count(*)::int FROM audit.audit_event WHERE organization_id=$1 AND resource_type IN ('INVENTORY','PAYMENT','ORDER') AND resource_id IN ($2,$3,$4)) AS audits,(SELECT count(*)::int FROM integration.outbox_event WHERE organization_id=$1 AND aggregate_id IN ($2,$3,$4)) AS outbox,(SELECT on_hand::text FROM inventory.balance WHERE organization_id=$1 AND sku_id=$5 AND location_id=$6) AS on_hand,(SELECT reserved::text FROM inventory.balance WHERE organization_id=$1 AND sku_id=$5 AND location_id=$6) AS reserved,(SELECT active_quantity::text FROM inventory.reservation_line WHERE organization_id=$1 AND id=$7) AS active,(SELECT consumed_quantity::text FROM inventory.reservation_line WHERE organization_id=$1 AND id=$7) AS consumed,(SELECT released_quantity::text FROM inventory.reservation_line WHERE organization_id=$1 AND id=$7) AS released`, [organizationId, reservationRow!.id, paymentId, orderId, sku.json().id, defaultLocationId, reservationLineId])).rows[0]!;
    expect(counts).toMatchObject({ movements: 3, audits: expect.any(Number), outbox: expect.any(Number), on_hand: '0.500000', reserved: '0.000000', active: '0.000000', consumed: '1.500000', released: '0.500000' });
    expect(operation.json()).toMatchObject({ id: issue.json().operation.id, operationType: 'ISSUE', reservationId: reservationRow!.id });

    const simpleSku = await http.inject({
      method: 'POST',
      url: '/api/v2/skus',
      headers: { ...mutationHeaders, 'idempotency-key': 'v2-inventory-simple-sku-1' },
      payload: { productId: product.json().id, skuCode: 'V2-INV-SIMPLE-1', name: 'Simple inventory SKU', unit: 'PCS', standardizationMode: 'SIMPLE' },
    });
    const noneSku = await http.inject({
      method: 'POST',
      url: '/api/v2/skus',
      headers: { ...mutationHeaders, 'idempotency-key': 'v2-inventory-none-sku-1' },
      payload: { productId: product.json().id, skuCode: 'V2-INV-NONE-1', name: 'None inventory SKU', unit: 'PCS', standardizationMode: 'NONE' },
    });
    expect(simpleSku.statusCode).toBe(201);
    expect(noneSku.statusCode).toBe(201);
    const unclassifiedSkuId = '00000000-0000-4000-8000-000000000731';
    await pool.query(`INSERT INTO catalog.sku (id,organization_id,product_id,sku_code,name,unit,base_unit,tracking_mode,standardization_mode,metadata) VALUES ($1,$2,$3,'V2-INV-UNCLASSIFIED-1','Unclassified inventory SKU','PCS','PCS','NONE',NULL,'{}'::jsonb) ON CONFLICT DO NOTHING`, [unclassifiedSkuId, organizationId, product.json().id]);
    const unsupportedBefore = (await pool.query<{ operations: number; movements: number; audits: number; outbox: number }>(`SELECT (SELECT count(*)::int FROM inventory.operation WHERE organization_id=$1) AS operations,(SELECT count(*)::int FROM inventory.movement WHERE organization_id=$1) AS movements,(SELECT count(*)::int FROM audit.audit_event WHERE organization_id=$1) AS audits,(SELECT count(*)::int FROM integration.outbox_event WHERE organization_id=$1) AS outbox`, [organizationId])).rows[0]!;
    const assertUnsupported = async (skuId: string, currentState: string, key: string): Promise<void> => {
      const request = { method: 'POST' as const, url: '/api/v2/inventory/initial-receipts', headers: { ...mutationHeaders, 'x-request-id': '00000000-0000-4000-8000-000000000731', 'idempotency-key': key }, payload: { action: 'INITIAL_RECEIPT', note: `Rejected ${currentState}`, lines: [{ skuId, locationId: defaultLocationId, quantity: '1.000000' }] } };
      const first = await http.inject(request);
      expect(first.statusCode, JSON.stringify(first.json())).toBe(409);
      expect(first.json()).toMatchObject({ status: 409, code: 'STATE_CONFLICT', retryable: false, meta: { kind: 'STATE_CONFLICT', resourceType: 'SKU', resourceId: skuId, currentState } });
      const replay = await http.inject(request);
      expect(replay.statusCode).toBe(409);
      expect(replay.json()).toEqual(first.json());
    };
    await assertUnsupported(simpleSku.json().id as string, 'SIMPLE', 'v2-inventory-simple-receipt-1');
    await assertUnsupported(noneSku.json().id as string, 'NONE', 'v2-inventory-none-receipt-1');
    await assertUnsupported(unclassifiedSkuId, 'UNCLASSIFIED', 'v2-inventory-unclassified-receipt-1');
    const unsupportedAfter = (await pool.query<{ operations: number; movements: number; audits: number; outbox: number }>(`SELECT (SELECT count(*)::int FROM inventory.operation WHERE organization_id=$1) AS operations,(SELECT count(*)::int FROM inventory.movement WHERE organization_id=$1) AS movements,(SELECT count(*)::int FROM audit.audit_event WHERE organization_id=$1) AS audits,(SELECT count(*)::int FROM integration.outbox_event WHERE organization_id=$1) AS outbox`, [organizationId])).rows[0]!;
    expect(unsupportedAfter).toEqual(unsupportedBefore);

    const paymentFactsBefore = (await pool.query<{ payments: number; audits: number; outbox: number }>(`SELECT (SELECT count(*)::int FROM receivables.payment WHERE organization_id=$1) AS payments,(SELECT count(*)::int FROM audit.audit_event WHERE organization_id=$1 AND action='payment.created') AS audits,(SELECT count(*)::int FROM integration.outbox_event WHERE organization_id=$1 AND event_type='payment.created') AS outbox`, [organizationId])).rows[0]!;
    const currencyRequest = { method: 'POST' as const, url: '/api/v2/payments', headers: { ...mutationHeaders, 'idempotency-key': 'v2-invalid-payment-currency-1', 'x-request-id': '00000000-0000-4000-8000-000000000732' }, payload: { orderId, paymentType: 'DEPOSIT', amount: '20.0000', currency: 'EUR', method: 'BANK_TRANSFER' } };
    const currencyConflict = await http.inject(currencyRequest);
    expect(currencyConflict.statusCode, JSON.stringify(currencyConflict.json())).toBe(409);
    expect(currencyConflict.json()).toMatchObject({ status: 409, code: 'STATE_CONFLICT', retryable: false, meta: { kind: 'STATE_CONFLICT', resourceType: 'ORDER', resourceId: orderId, currentState: 'CURRENCY_MISMATCH' } });
    const currencyReplay = await http.inject(currencyRequest);
    expect(currencyReplay.statusCode).toBe(409);
    expect(currencyReplay.json()).toEqual(currencyConflict.json());
    const paymentFactsAfter = (await pool.query<{ payments: number; audits: number; outbox: number }>(`SELECT (SELECT count(*)::int FROM receivables.payment WHERE organization_id=$1) AS payments,(SELECT count(*)::int FROM audit.audit_event WHERE organization_id=$1 AND action='payment.created') AS audits,(SELECT count(*)::int FROM integration.outbox_event WHERE organization_id=$1 AND event_type='payment.created') AS outbox`, [organizationId])).rows[0]!;
    expect(paymentFactsAfter).toEqual(paymentFactsBefore);

    const unsupportedDepositFacts = async (): Promise<{ reservations: number; operations: number; movements: number; audits: number; outbox: number }> => (await database.query<{ reservations: number; operations: number; movements: number; audits: number; outbox: number }>(`SELECT (SELECT count(*)::int FROM inventory.reservation WHERE organization_id=$1) AS reservations,(SELECT count(*)::int FROM inventory.operation WHERE organization_id=$1) AS operations,(SELECT count(*)::int FROM inventory.movement WHERE organization_id=$1) AS movements,(SELECT count(*)::int FROM audit.audit_event WHERE organization_id=$1) AS audits,(SELECT count(*)::int FROM integration.outbox_event WHERE organization_id=$1) AS outbox`, [organizationId])).rows[0]!;
    const assertUnsupportedDeposit = async (skuId: string, mode: 'SIMPLE' | 'NONE' | 'UNCLASSIFIED', keySuffix: string): Promise<void> => {
      if (mode === 'UNCLASSIFIED') await database.query('UPDATE catalog.sku SET standardization_mode=\'STRICT\' WHERE organization_id=$1 AND id=$2', [organizationId, skuId]);
      const policy = await http.inject({
        method: 'PATCH',
        url: `/api/v2/skus/${skuId}`,
        headers: { ...mutationHeaders, 'idempotency-key': `v2-unsupported-policy-${keySuffix}`, 'if-match': '"v1"' },
        payload: { pricePolicy: { action: 'CREATE', currency: 'USD', unitPrice: '1.0000', validFrom: new Date(Date.now() - 1000).toISOString(), validTo: null, isPrimary: true, riskBufferBps: 0 } },
      });
      expect(policy.statusCode, JSON.stringify(policy.json())).toBe(200);
      const order = await http.inject({
        method: 'POST',
        url: '/api/v2/orders',
        headers: { ...mutationHeaders, 'idempotency-key': `v2-unsupported-order-${keySuffix}` },
        payload: { customerId, orderNo: `V2-UNSUPPORTED-${keySuffix}`, currency: 'USD', lines: [{ itemKind: 'STANDARD', skuId, quantity: '1' }] },
      });
      expect(order.statusCode, JSON.stringify(order.json())).toBe(201);
      const orderId = order.json().id as string;
      if (mode === 'UNCLASSIFIED') await database.query('UPDATE catalog.sku SET standardization_mode=NULL WHERE organization_id=$1 AND id=$2', [organizationId, skuId]);
      for (const [toStage, key, version] of [['QUOTING', `v2-unsupported-order-quoting-${keySuffix}`, 1], ['QUOTE_FOLLOW_UP', `v2-unsupported-order-follow-up-${keySuffix}`, 2], ['DEPOSIT_PENDING', `v2-unsupported-order-deposit-pending-${keySuffix}`, 3] as const]) {
        const transition = await http.inject({ method: 'POST', url: `/api/v2/orders/${orderId}/transitions`, headers: { ...mutationHeaders, 'idempotency-key': key, 'if-match': `"v${version}"` }, payload: { action: 'ADVANCE', toStage } });
        expect(transition.statusCode, JSON.stringify(transition.json())).toBe(200);
      }
      const payment = await http.inject({
        method: 'POST',
        url: '/api/v2/payments',
        headers: { ...mutationHeaders, 'x-request-id': `00000000-0000-4000-8000-${keySuffix === 'simple' ? '000000000735' : keySuffix === 'none' ? '000000000736' : '000000000746'}`, 'idempotency-key': `v2-unsupported-payment-${keySuffix}` },
        payload: { orderId, paymentType: 'DEPOSIT', amount: '1.0000', currency: 'USD', method: 'BANK_TRANSFER' },
      });
      expect(payment.statusCode, JSON.stringify(payment.json())).toBe(201);
      const paymentId = payment.json().id as string;
      const submit = await http.inject({ method: 'POST', url: `/api/v2/payments/${paymentId}/submit-review`, headers: { ...mutationHeaders, 'x-request-id': `00000000-0000-4000-8000-${keySuffix === 'simple' ? '000000000737' : keySuffix === 'none' ? '000000000738' : '000000000747'}`, 'idempotency-key': `v2-unsupported-submit-${keySuffix}`, 'if-match': '"v1"' }, payload: { action: 'SUBMIT_REVIEW' } });
      expect(submit.statusCode, JSON.stringify(submit.json())).toBe(200);
      const before = await unsupportedDepositFacts();
      const approveRequest = { method: 'POST' as const, url: `/api/v2/payments/${paymentId}/review`, headers: { cookie: actorBCookie, 'x-csrf-token': actorBCsrfToken, 'x-request-id': `00000000-0000-4000-8000-${keySuffix === 'simple' ? '000000000739' : keySuffix === 'none' ? '000000000740' : '000000000748'}`, 'idempotency-key': `v2-unsupported-approve-${keySuffix}`, 'if-match': '"v2"' }, payload: { action: 'APPROVE', note: `Unsupported ${mode} approval` } };
      const approve = await http.inject(approveRequest);
      expect(approve.statusCode, JSON.stringify(approve.json())).toBe(409);
      expect(approve.json()).toMatchObject({ status: 409, code: 'STATE_CONFLICT', retryable: false, meta: { kind: 'STATE_CONFLICT', resourceType: 'SKU', resourceId: skuId, currentState: mode } });
      const replay = await http.inject(approveRequest);
      expect(replay.statusCode).toBe(409);
      expect(replay.json()).toEqual(approve.json());
      const state = (await database.query<{ payment_status: string; payment_version: number; order_stage: string; order_version: number }>('SELECT p.status AS payment_status,p.version AS payment_version,o.stage AS order_stage,o.version AS order_version FROM receivables.payment p JOIN orders.order_header o ON o.organization_id=p.organization_id AND o.id=p.order_id WHERE p.organization_id=$1 AND p.id=$2', [organizationId, paymentId])).rows[0]!;
      expect(state).toMatchObject({ payment_status: 'PENDING_REVIEW', payment_version: 2, order_stage: 'DEPOSIT_PENDING', order_version: 4 });
      await expect(unsupportedDepositFacts()).resolves.toEqual(before);
    };
    await assertUnsupportedDeposit(simpleSku.json().id as string, 'SIMPLE', 'simple');
    await assertUnsupportedDeposit(noneSku.json().id as string, 'NONE', 'none');
    await assertUnsupportedDeposit(unclassifiedSkuId, 'UNCLASSIFIED', 'unclassified');

    const nonStandardOrder = await http.inject({
      method: 'POST',
      url: '/api/v2/orders',
      headers: { ...mutationHeaders, 'idempotency-key': 'v2-unsupported-order-nonstandard' },
      payload: { customerId, orderNo: 'V2-UNSUPPORTED-NONSTANDARD', currency: 'USD', lines: [{ itemKind: 'NON_STANDARD', name: 'Simple quoted item', unit: 'PCS', quantity: '1', quotedUnitPrice: '1.0000', standardizationMode: 'SIMPLE' }] },
    });
    expect(nonStandardOrder.statusCode).toBe(201);
    const nonStandardOrderId = nonStandardOrder.json().id as string;
    for (const [toStage, key, version] of [['QUOTING', 'v2-unsupported-nonstandard-quoting', 1], ['QUOTE_FOLLOW_UP', 'v2-unsupported-nonstandard-follow-up', 2], ['DEPOSIT_PENDING', 'v2-unsupported-nonstandard-deposit-pending', 3] as const]) {
      const transition = await http.inject({ method: 'POST', url: `/api/v2/orders/${nonStandardOrderId}/transitions`, headers: { ...mutationHeaders, 'idempotency-key': key, 'if-match': `"v${version}"` }, payload: { action: 'ADVANCE', toStage } });
      expect(transition.statusCode, JSON.stringify(transition.json())).toBe(200);
    }
    const nonStandardPayment = await http.inject({ method: 'POST', url: '/api/v2/payments', headers: { ...mutationHeaders, 'x-request-id': '00000000-0000-4000-8000-000000000741', 'idempotency-key': 'v2-unsupported-nonstandard-payment' }, payload: { orderId: nonStandardOrderId, paymentType: 'DEPOSIT', amount: '1.0000', currency: 'USD', method: 'BANK_TRANSFER' } });
    expect(nonStandardPayment.statusCode).toBe(201);
    const nonStandardPaymentId = nonStandardPayment.json().id as string;
    const nonStandardSubmit = await http.inject({ method: 'POST', url: `/api/v2/payments/${nonStandardPaymentId}/submit-review`, headers: { ...mutationHeaders, 'x-request-id': '00000000-0000-4000-8000-000000000742', 'idempotency-key': 'v2-unsupported-nonstandard-submit', 'if-match': '"v1"' }, payload: { action: 'SUBMIT_REVIEW' } });
    expect(nonStandardSubmit.statusCode).toBe(200);
    const nonStandardBefore = await unsupportedDepositFacts();
    const nonStandardApproveRequest = { method: 'POST' as const, url: `/api/v2/payments/${nonStandardPaymentId}/review`, headers: { cookie: actorBCookie, 'x-csrf-token': actorBCsrfToken, 'x-request-id': '00000000-0000-4000-8000-000000000743', 'idempotency-key': 'v2-unsupported-nonstandard-approve', 'if-match': '"v2"' }, payload: { action: 'APPROVE', note: 'No strict lines' } };
    const nonStandardApprove = await http.inject(nonStandardApproveRequest);
    expect(nonStandardApprove.statusCode, JSON.stringify(nonStandardApprove.json())).toBe(409);
    expect(nonStandardApprove.json()).toMatchObject({ status: 409, code: 'STATE_CONFLICT', retryable: false, meta: { kind: 'STATE_CONFLICT', resourceType: 'ORDER', resourceId: nonStandardOrderId, currentState: 'NO_STRICT_DEPOSIT_LINES' } });
    const nonStandardReplay = await http.inject(nonStandardApproveRequest);
    expect(nonStandardReplay.statusCode).toBe(409);
    expect(nonStandardReplay.json()).toEqual(nonStandardApprove.json());
    const nonStandardState = (await pool.query<{ payment_status: string; payment_version: number; order_stage: string; order_version: number }>('SELECT p.status AS payment_status,p.version AS payment_version,o.stage AS order_stage,o.version AS order_version FROM receivables.payment p JOIN orders.order_header o ON o.organization_id=p.organization_id AND o.id=p.order_id WHERE p.organization_id=$1 AND p.id=$2', [organizationId, nonStandardPaymentId])).rows[0]!;
    expect(nonStandardState).toMatchObject({ payment_status: 'PENDING_REVIEW', payment_version: 2, order_stage: 'DEPOSIT_PENDING', order_version: 4 });
    await expect(unsupportedDepositFacts()).resolves.toEqual(nonStandardBefore);

    const zeroMovementOperationId = '00000000-0000-4000-8000-000000000744';
    await database.query('INSERT INTO inventory.operation (id,organization_id,operation_type,actor_user_id) VALUES ($1,$2,\'RECEIPT\',$3)', [zeroMovementOperationId, organizationId, actorId]);
    const zeroMovementBefore = await unsupportedDepositFacts();
    const zeroMovementReverseRequest = { method: 'POST' as const, url: `/api/v2/inventory/operations/${zeroMovementOperationId}/reverse`, headers: { ...mutationHeaders, 'x-request-id': '00000000-0000-4000-8000-000000000745', 'idempotency-key': 'v2-zero-movement-reverse-1', 'if-match': '"v1"' }, payload: { action: 'REVERSE', reasonCode: 'WRONG_QUANTITY', note: 'No movement reversal' } };
    const zeroMovementReverse = await http.inject(zeroMovementReverseRequest);
    expect(zeroMovementReverse.statusCode, JSON.stringify(zeroMovementReverse.json())).toBe(409);
    expect(zeroMovementReverse.json()).toMatchObject({ status: 409, code: 'STATE_CONFLICT', retryable: false, meta: { kind: 'STATE_CONFLICT', resourceType: 'INVENTORY_OPERATION', resourceId: zeroMovementOperationId, currentState: 'POSTED' } });
    const zeroMovementReplay = await http.inject(zeroMovementReverseRequest);
    expect(zeroMovementReplay.statusCode).toBe(409);
    expect(zeroMovementReplay.json()).toEqual(zeroMovementReverse.json());
    await expect(unsupportedDepositFacts()).resolves.toEqual(zeroMovementBefore);

    // Force the real repository transaction to exhaust its bounded
    // serialization retries.  The trigger is test-only and is removed before
    // the takeover, so the second HTTP request exercises the actual
    // RECOVERY_REQUIRED -> takeover -> terminal replay path.
    const recoveryFunction = 'gate4_v2_retry_exhaustion';
    const recoveryTrigger = 'gate4_v2_retry_exhaustion_trigger';
    await pool.query(`DROP TRIGGER IF EXISTS ${recoveryTrigger} ON inventory.observation`);
    await pool.query(`DROP FUNCTION IF EXISTS ${recoveryFunction}()`);
    await pool.query(`CREATE FUNCTION ${recoveryFunction}() RETURNS trigger LANGUAGE plpgsql AS $gate4$
      BEGIN
        IF NEW.organization_id = '${organizationId}'::uuid THEN
          RAISE EXCEPTION 'gate4 deterministic serialization failure' USING ERRCODE = '40001';
        END IF;
        RETURN NEW;
      END;
    $gate4$`);
    await pool.query(`CREATE TRIGGER ${recoveryTrigger} BEFORE INSERT ON inventory.observation FOR EACH ROW EXECUTE FUNCTION ${recoveryFunction}()`);
    const recoveryKey = 'v2-retry-exhaustion-recovery-1';
    const recoveryRequest = {
      method: 'POST' as const,
      url: '/api/v2/inventory/observations',
      headers: { ...mutationHeaders, 'x-request-id': '00000000-0000-4000-8000-000000000782', 'idempotency-key': recoveryKey },
      payload: { skuId: simpleSku.json().id as string, note: 'Retry exhaustion recovery probe', observedAt: new Date().toISOString(), availabilityStatus: 'AVAILABLE' },
    };
    const recoveryBefore = (await pool.query<{ observations: number; audits: number; outbox: number }>(`SELECT (SELECT count(*)::int FROM inventory.observation WHERE organization_id=$1) AS observations,(SELECT count(*)::int FROM audit.audit_event WHERE organization_id=$1 AND action='inventory.observation.created') AS audits,(SELECT count(*)::int FROM integration.outbox_event WHERE organization_id=$1 AND event_type='inventory.observation.created') AS outbox`, [organizationId])).rows[0]!;
    const recoveryFailure = await http.inject(recoveryRequest);
    expect(recoveryFailure.statusCode, JSON.stringify(recoveryFailure.json())).toBe(503);
    expect(recoveryFailure.json()).toMatchObject({ status: 503, code: 'DEPENDENCY_UNAVAILABLE', retryable: true, meta: { kind: 'IDEMPOTENCY', operationId: 'createSimpleInventoryObservationV2', commandStatusHref: '/api/v2/commands/status' } });
    expect(recoveryFailure.headers['cache-control']).toBe('no-store');
    expect(recoveryFailure.headers['content-location']).toBe('/api/v2/commands/status');
    expect(recoveryFailure.headers['retry-after']).toBe('1');
    const recoveryStatus = await http.inject({ method: 'GET', url: '/api/v2/commands/status', headers: { cookie, 'idempotency-key': recoveryKey, 'x-command-operation': 'createSimpleInventoryObservationV2' } });
    expect(recoveryStatus.statusCode, JSON.stringify(recoveryStatus.json())).toBe(200);
    expect(recoveryStatus.json()).toMatchObject({ state: 'RECOVERY_REQUIRED', operationId: 'createSimpleInventoryObservationV2', resource: null, resultHref: null, problem: null });
    await pool.query(`DROP TRIGGER ${recoveryTrigger} ON inventory.observation`);
    await pool.query(`DROP FUNCTION ${recoveryFunction}()`);
    await pool.query(`UPDATE integration.idempotency_record SET lease_expires_at=clock_timestamp()-interval '1 second' WHERE organization_id=$1 AND actor_user_id=$2 AND operation_id='createSimpleInventoryObservationV2' AND key_hash=digest($3,'sha256')`, [organizationId, actorId, recoveryKey]);
    const recoveredObservation = await http.inject(recoveryRequest);
    expect(recoveredObservation.statusCode, JSON.stringify(recoveredObservation.json())).toBe(201);
    expect(recoveredObservation.headers.location).toBe(`/api/v2/inventory/observations/${recoveredObservation.json().id}`);
    const recoveredReplay = await http.inject(recoveryRequest);
    expect(recoveredReplay.statusCode).toBe(201);
    expect(recoveredReplay.headers['idempotent-replay']).toBe('true');
    const recoveryAfter = (await pool.query<{ observations: number; audits: number; outbox: number }>(`SELECT (SELECT count(*)::int FROM inventory.observation WHERE organization_id=$1) AS observations,(SELECT count(*)::int FROM audit.audit_event WHERE organization_id=$1 AND action='inventory.observation.created') AS audits,(SELECT count(*)::int FROM integration.outbox_event WHERE organization_id=$1 AND event_type='inventory.observation.created') AS outbox`, [organizationId])).rows[0]!;
    expect(recoveryAfter).toEqual({ observations: recoveryBefore.observations + 1, audits: recoveryBefore.audits + 1, outbox: recoveryBefore.outbox + 1 });

    // Repeat the complete recovery chain using a real two-connection
    // advisory-lock cycle. The repository transaction acquires lock B and
    // waits for peer-held lock A; the peer observes B and waits for B. The
    // repository has a shorter deadlock detector timeout, so every bounded
    // attempt must itself receive PostgreSQL SQLSTATE 40P01. No trigger
    // raises a synthetic SQLSTATE and no callback injects an error.
    const deadlockFunction = `gate4_v2_real_deadlock_${randomUUID().replaceAll('-', '')}`;
    const deadlockTrigger = `${deadlockFunction}_trigger`;
    const deadlockKey = 'v2-real-deadlock-retry-exhaustion-recovery-1';
    const deadlockRequest = {
      method: 'POST' as const,
      url: '/api/v2/inventory/observations',
      headers: { ...mutationHeaders, 'x-request-id': '00000000-0000-4000-8000-000000000783', 'idempotency-key': deadlockKey },
      payload: { skuId: simpleSku.json().id as string, note: 'Real deadlock retry exhaustion recovery probe', observedAt: new Date().toISOString(), availabilityStatus: 'AVAILABLE' },
    };
    const deadlockBefore = (await pool.query<{
      observations: number;
      operations: number;
      movements: number;
      balances: number;
      reservations: number;
      audits: number;
      outbox: number;
    }>(`SELECT
        (SELECT count(*)::int FROM inventory.observation WHERE organization_id=$1) AS observations,
        (SELECT count(*)::int FROM inventory.operation WHERE organization_id=$1) AS operations,
        (SELECT count(*)::int FROM inventory.movement WHERE organization_id=$1) AS movements,
        (SELECT count(*)::int FROM inventory.balance WHERE organization_id=$1) AS balances,
        (SELECT count(*)::int FROM inventory.reservation WHERE organization_id=$1) AS reservations,
        (SELECT count(*)::int FROM audit.audit_event WHERE organization_id=$1) AS audits,
        (SELECT count(*)::int FROM integration.outbox_event WHERE organization_id=$1) AS outbox`, [organizationId])).rows[0]!;
    const deadlockLockA = BigInt(`0x${randomUUID().replaceAll('-', '').slice(0, 15)}`).toString();
    const deadlockLockB = BigInt(`0x${randomUUID().replaceAll('-', '').slice(0, 15)}`).toString();
    const deadlockRepositoryApplicationName = `g4-real-deadlock-repo-${randomUUID().replaceAll('-', '').slice(0, 12)}`;
    const deadlockPeerApplicationName = `g4-real-deadlock-peer-${randomUUID().replaceAll('-', '').slice(0, 12)}`;
    const deadlockRun = await runRealDeadlockCycles({
      pool,
      organizationId,
      cycleCount: 3,
      triggerName: deadlockTrigger,
      functionName: deadlockFunction,
      repositoryApplicationName: deadlockRepositoryApplicationName,
      peerApplicationName: deadlockPeerApplicationName,
      lockA: deadlockLockA,
      lockB: deadlockLockB,
      executeCommand: () => http.inject(deadlockRequest),
    });
    const deadlockFailure = deadlockRun.response as Awaited<ReturnType<typeof http.inject>>;
    expect(deadlockFailure.statusCode, JSON.stringify(deadlockFailure.json())).toBe(503);
    expect(deadlockFailure.json()).toMatchObject({ status: 503, code: 'DEPENDENCY_UNAVAILABLE', retryable: true, meta: { kind: 'IDEMPOTENCY', operationId: 'createSimpleInventoryObservationV2', commandStatusHref: '/api/v2/commands/status' } });
    expect(deadlockFailure.headers['x-request-id']).toBe(deadlockRequest.headers['x-request-id']);
    expect(deadlockFailure.headers['idempotent-replay']).toBeUndefined();
    expect(deadlockFailure.headers['cache-control']).toBe('no-store');
    expect(deadlockFailure.headers['content-location']).toBe('/api/v2/commands/status');
    expect(deadlockFailure.headers['retry-after']).toBe('1');
    expect(deadlockRun.evidence.cycleCount).toBe(3);
    expect(deadlockRun.evidence.mutualWaitSnapshots).toBeGreaterThanOrEqual(3);
    expect(deadlockRun.evidence.peerVictimCode).toBeNull();
    expect(deadlockRun.evidence.repositoryPid).toBeGreaterThan(0);
    expect(deadlockRun.evidence.peerPid).toBeGreaterThan(0);
    expect(deadlockRun.evidence.repositoryPid).not.toBe(deadlockRun.evidence.peerPid);
    const deadlockStatus = await http.inject({ method: 'GET', url: '/api/v2/commands/status', headers: { cookie, 'idempotency-key': deadlockKey, 'x-command-operation': 'createSimpleInventoryObservationV2' } });
    expect(deadlockStatus.statusCode, JSON.stringify(deadlockStatus.json())).toBe(200);
    expect(deadlockStatus.json()).toMatchObject({ state: 'RECOVERY_REQUIRED', operationId: 'createSimpleInventoryObservationV2', resource: null, resultHref: null, problem: null });
    const deadlockAttempt = (await pool.query<{ state: string; attempt_count: number; last_internal_error_code: string | null }>('SELECT state,attempt_count,last_internal_error_code FROM integration.idempotency_record WHERE organization_id=$1 AND actor_user_id=$2 AND operation_id=$3 AND key_hash=digest($4,\'sha256\')', [organizationId, actorId, 'createSimpleInventoryObservationV2', deadlockKey])).rows[0]!;
    expect(deadlockAttempt).toMatchObject({ state: 'IN_PROGRESS', attempt_count: 1, last_internal_error_code: 'TRANSACTION_RETRY_EXHAUSTED' });
    await pool.query(`UPDATE integration.idempotency_record SET lease_expires_at=clock_timestamp()-interval '1 second' WHERE organization_id=$1 AND actor_user_id=$2 AND operation_id='createSimpleInventoryObservationV2' AND key_hash=digest($3,'sha256')`, [organizationId, actorId, deadlockKey]);
    const deadlockRecovered = await http.inject(deadlockRequest);
    expect(deadlockRecovered.statusCode, JSON.stringify(deadlockRecovered.json())).toBe(201);
    const deadlockReplay = await http.inject(deadlockRequest);
    expect(deadlockReplay.statusCode).toBe(201);
    expect(deadlockReplay.headers['idempotent-replay']).toBe('true');
    expect(deadlockReplay.json()).toEqual(deadlockRecovered.json());
    const deadlockAfter = (await pool.query<typeof deadlockBefore>(`SELECT
        (SELECT count(*)::int FROM inventory.observation WHERE organization_id=$1) AS observations,
        (SELECT count(*)::int FROM inventory.operation WHERE organization_id=$1) AS operations,
        (SELECT count(*)::int FROM inventory.movement WHERE organization_id=$1) AS movements,
        (SELECT count(*)::int FROM inventory.balance WHERE organization_id=$1) AS balances,
        (SELECT count(*)::int FROM inventory.reservation WHERE organization_id=$1) AS reservations,
        (SELECT count(*)::int FROM audit.audit_event WHERE organization_id=$1) AS audits,
        (SELECT count(*)::int FROM integration.outbox_event WHERE organization_id=$1) AS outbox`, [organizationId])).rows[0]!;
    expect(deadlockAfter).toEqual({
      observations: deadlockBefore.observations + 1,
      operations: deadlockBefore.operations,
      movements: deadlockBefore.movements,
      balances: deadlockBefore.balances,
      reservations: deadlockBefore.reservations,
      audits: deadlockBefore.audits + 1,
      outbox: deadlockBefore.outbox + 1,
    });
    const deadlockTerminal = (await pool.query<{ state: string; attempt_count: number }>('SELECT state,attempt_count FROM integration.idempotency_record WHERE organization_id=$1 AND actor_user_id=$2 AND operation_id=$3 AND key_hash=digest($4,\'sha256\')', [organizationId, actorId, 'createSimpleInventoryObservationV2', deadlockKey])).rows[0]!;
    expect(deadlockTerminal).toEqual({ state: 'SUCCEEDED', attempt_count: 2 });
    console.info(`G4_P2_REAL_40P01_HTTP ${JSON.stringify({ failureStatus: deadlockFailure.statusCode, statusState: deadlockStatus.json().state, recoveryStatus: deadlockRecovered.statusCode, replayStatus: deadlockReplay.statusCode, evidence: deadlockRun.evidence, effects: deadlockAfter })}`);
  });

  it.skipIf(process.env.DATABASE_URL === undefined)('enforces the v2 reservation scope intersection for list, get and commands', async () => {
    if (app === undefined || pool === undefined) return;
    const http = app.getHttpAdapter().getInstance();
    const mutationHeaders = { cookie, 'x-csrf-token': csrfToken };
    const reservation = (await pool.query<{ id: string; version: number; order_id: string; payment_id: string }>(`SELECT id,version,order_id,payment_id FROM inventory.reservation WHERE organization_id=$1 AND order_id IS NOT NULL AND payment_id IS NOT NULL ORDER BY created_at DESC,id DESC LIMIT 1`, [organizationId])).rows[0];
    expect(reservation).toBeDefined();
    await pool.query('UPDATE orders.order_header SET owner_user_id=$3,business_group_id=$4 WHERE organization_id=$1 AND id=$2', [organizationId, reservation!.order_id, scopeOwnUserId, groupId]);
    const line = (await pool.query<{ id: string }>('SELECT id FROM inventory.reservation_line WHERE organization_id=$1 AND reservation_id=$2 ORDER BY id LIMIT 1', [organizationId, reservation!.id])).rows[0];
    expect(line).toBeDefined();
    const crossOrganizationId = '00000000-0000-4000-8000-000000000780';
    const crossActorId = '00000000-0000-4000-8000-000000000781';
    const crossCustomerId = '00000000-0000-4000-8000-000000000782';
    const crossProductId = '00000000-0000-4000-8000-000000000783';
    const crossSkuId = '00000000-0000-4000-8000-000000000784';
    const crossLocationId = '00000000-0000-4000-8000-000000000785';
    const crossOrderId = '00000000-0000-4000-8000-000000000786';
    const crossPaymentId = '00000000-0000-4000-8000-000000000787';
    const crossReservationId = '00000000-0000-4000-8000-000000000788';
    const crossLineId = '00000000-0000-4000-8000-000000000789';
    await pool.query('INSERT INTO org.organization (id,code,name) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING', [crossOrganizationId, 'V2-P2-CROSS-ORG', 'V2 P2 Cross Organization']);
    await pool.query(`INSERT INTO iam.user_account (id,organization_id,provider,provider_subject,username_normalized,display_name) VALUES ($1,$2,'LOCAL_PASSWORD','v2-cross-actor','v2-cross-actor@example.test','V2 Cross Actor') ON CONFLICT DO NOTHING`, [crossActorId, crossOrganizationId]);
    await pool.query(`INSERT INTO crm.customer (id,organization_id,name,owner_user_id,status) VALUES ($1,$2,'V2 Cross Customer',$3,'APPROVED') ON CONFLICT DO NOTHING`, [crossCustomerId, crossOrganizationId, crossActorId]);
    await pool.query(`INSERT INTO catalog.product (id,organization_id,product_code,name,unit,status,metadata) VALUES ($1,$2,'V2-CROSS-PRODUCT','V2 Cross Product','PCS','ACTIVE','{}'::jsonb) ON CONFLICT DO NOTHING`, [crossProductId, crossOrganizationId]);
    await pool.query(`INSERT INTO catalog.sku (id,organization_id,product_id,sku_code,name,unit,base_unit,tracking_mode,standardization_mode,low_stock_threshold,price,status,metadata) VALUES ($1,$2,$3,'V2-CROSS-SKU','V2 Cross SKU','PCS','PCS','NONE','STRICT',0,1.0000,'ACTIVE','{}'::jsonb) ON CONFLICT DO NOTHING`, [crossSkuId, crossOrganizationId, crossProductId]);
    await pool.query(`INSERT INTO inventory.location (id,organization_id,code,name) VALUES ($1,$2,'CROSS','Cross location') ON CONFLICT DO NOTHING`, [crossLocationId, crossOrganizationId]);
    await pool.query(`INSERT INTO orders.order_header (id,organization_id,customer_id,order_no,owner_user_id,currency,total_amount) VALUES ($1,$2,$3,'V2-CROSS-ORDER',$4,'USD',1.0000) ON CONFLICT DO NOTHING`, [crossOrderId, crossOrganizationId, crossCustomerId, crossActorId]);
    await pool.query(`INSERT INTO receivables.payment (id,organization_id,order_id,payment_type,amount,currency,method,status,submitted_by,created_by) VALUES ($1,$2,$3,'DEPOSIT',1.0000,'USD','CASH','PENDING',$4,$4) ON CONFLICT DO NOTHING`, [crossPaymentId, crossOrganizationId, crossOrderId, crossActorId]);
    await pool.query(`INSERT INTO inventory.reservation (id,organization_id,order_id,payment_id,status) VALUES ($1,$2,$3,$4,'ACTIVE') ON CONFLICT DO NOTHING`, [crossReservationId, crossOrganizationId, crossOrderId, crossPaymentId]);
    await pool.query(`INSERT INTO inventory.reservation_line (id,organization_id,reservation_id,sku_id,location_id,quantity,unit) VALUES ($1,$2,$3,$4,$5,1.000000,'PCS') ON CONFLICT DO NOTHING`, [crossLineId, crossOrganizationId, crossReservationId, crossSkuId, crossLocationId]);
    const crossOrganizationList = await http.inject({ method: 'GET', url: '/api/v2/inventory/reservations?page%5Bsize%5D=100', headers: { cookie } });
    expect(crossOrganizationList.statusCode).toBe(200);
    expect(crossOrganizationList.json().data.some((value: { id: string }) => value.id === crossReservationId)).toBe(false);
    for (const [method, url, key] of [
      ['GET', `/api/v2/inventory/reservations/${crossReservationId}`, undefined],
      ['POST', `/api/v2/inventory/reservations/${crossReservationId}/release`, 'g4-p2-cross-release'],
      ['POST', `/api/v2/inventory/reservations/${crossReservationId}/issue`, 'g4-p2-cross-issue'],
    ] as const) {
      const action = url.endsWith('/issue') ? 'ISSUE' : 'RELEASE';
      const response = await http.inject({ method, url, headers: key === undefined ? { cookie } : { ...mutationHeaders, 'x-request-id': key === 'g4-p2-cross-release' ? '00000000-0000-4000-8000-000000000790' : '00000000-0000-4000-8000-000000000791', 'idempotency-key': key, 'if-match': '"v1"' }, ...(method === 'POST' ? { payload: action === 'ISSUE' ? { action, lines: [{ reservationLineId: crossLineId, quantity: '1.000000' }] } : { action, reasonCode: 'USER_RELEASE', note: 'Cross organization scope probe', lines: [{ reservationLineId: crossLineId, quantity: '1.000000' }] } } : {}) });
      expect(response.statusCode, `${method} ${url}: ${JSON.stringify(response.json())}`).toBe(404);
    }
    const crossPaymentList = await http.inject({ method: 'GET', url: '/api/v2/payments?page%5Bsize%5D=100', headers: { cookie } });
    expect(crossPaymentList.statusCode).toBe(200);
    expect(crossPaymentList.json().data.some((value: { id: string }) => value.id === crossPaymentId)).toBe(false);
    const crossPaymentGet = await http.inject({ method: 'GET', url: `/api/v2/payments/${crossPaymentId}`, headers: { cookie } });
    expect(crossPaymentGet.statusCode).toBe(404);
    const cases = [
      { name: 'all-org', session: [cookie, csrfToken] as const, list: true, visible: true },
      { name: 'group-in', session: scopedSessions.get('v2-scope-group@example.test')!, list: true, visible: true },
      { name: 'group-out', session: scopedSessions.get('v2-scope-other@example.test')!, list: false, visible: false },
      { name: 'own-owner', session: scopedSessions.get('v2-scope-own@example.test')!, list: true, visible: true },
      { name: 'empty-group', session: scopedSessions.get('v2-scope-empty@example.test')!, list: false, visible: false },
      { name: 'order-out', session: scopedSessions.get('v2-scope-order-other@example.test')!, list: false, visible: false },
    ] as const;
    for (const testCase of cases) {
      const [sessionCookie, sessionCsrf] = testCase.session;
      const list = await http.inject({ method: 'GET', url: '/api/v2/inventory/reservations?page%5Bsize%5D=100', headers: { cookie: sessionCookie } });
      expect(list.statusCode, `${testCase.name} list`).toBe(200);
      expect(list.json().data.some((row: { id: string }) => row.id === reservation!.id), `${testCase.name} list visibility`).toBe(testCase.list);
      const get = await http.inject({ method: 'GET', url: `/api/v2/inventory/reservations/${reservation!.id}`, headers: { cookie: sessionCookie } });
      expect(get.statusCode, `${testCase.name} get`).toBe(testCase.visible ? 200 : 404);
      const commandHeaders = { cookie: sessionCookie, 'x-csrf-token': sessionCsrf, 'if-match': '"v999"' };
      const commandBody = { action: 'RELEASE', reasonCode: 'USER_RELEASE', note: 'Scope probe', lines: [{ reservationLineId: line!.id, quantity: '0.100000' }] };
      const release = await http.inject({ method: 'POST', url: `/api/v2/inventory/reservations/${reservation!.id}/release`, headers: { ...commandHeaders, 'x-request-id': '00000000-0000-4000-8000-000000000780', 'idempotency-key': `g4-p2-scope-release-${testCase.name}` }, payload: commandBody });
      const issue = await http.inject({ method: 'POST', url: `/api/v2/inventory/reservations/${reservation!.id}/issue`, headers: { ...commandHeaders, 'x-request-id': '00000000-0000-4000-8000-000000000781', 'idempotency-key': `g4-p2-scope-issue-${testCase.name}` }, payload: { action: 'ISSUE', lines: commandBody.lines } });
      expect(release.statusCode, `${testCase.name} release`).toBe(testCase.visible ? 409 : 404);
      expect(issue.statusCode, `${testCase.name} issue`).toBe(testCase.visible ? 409 : 404);
      const payments = await http.inject({ method: 'GET', url: '/api/v2/payments?page%5Bsize%5D=100', headers: { cookie: sessionCookie } });
      expect(payments.statusCode, `${testCase.name} payment list`).toBe(200);
      expect(payments.json().data.some((row: { id: string }) => row.id === reservation!.payment_id)).toBe(testCase.visible);
      const payment = await http.inject({ method: 'GET', url: `/api/v2/payments/${reservation!.payment_id}`, headers: { cookie: sessionCookie } });
      expect(payment.statusCode, `${testCase.name} payment get`).toBe(testCase.visible ? 200 : 404);
    }

    const ownSession = scopedSessions.get('v2-scope-own@example.test')!;
    const ownOtherSession = scopedSessions.get('v2-scope-other@example.test')!;
    const ownEmptySession = scopedSessions.get('v2-scope-empty@example.test')!;
    const ownOrderId = randomUUID();
    const ownNonOwnerOrderId = randomUUID();
    const ownCreatePaymentKey = `g4-p2-payment-own-create-${randomUUID()}`;
    await pool.query(`INSERT INTO orders.order_header (id,organization_id,customer_id,order_no,owner_user_id,business_group_id,currency,total_amount) VALUES ($1,$2,$3,$4,$5,$6,'USD',1.0000)`, [ownOrderId, organizationId, customerId, `G4-P2-OWN-PAYMENT-${randomUUID()}`, scopeOwnUserId, groupId]);
    await pool.query(`INSERT INTO orders.order_header (id,organization_id,customer_id,order_no,owner_user_id,business_group_id,currency,total_amount) VALUES ($1,$2,$3,$4,$5,$6,'USD',1.0000)`, [ownNonOwnerOrderId, organizationId, customerId, `G4-P2-OWN-NONOWNER-${randomUUID()}`, actorId, groupId]);
    const ownFileId = randomUUID();
    await pool.query(`INSERT INTO files.file_object (id,organization_id,created_by,business_group_id,object_key,original_name,declared_content_type,declared_size_bytes,status,metadata) VALUES ($1,$2,$3,$4,$5,'scope-own-proof.png','image/png',12,'AVAILABLE','{}'::jsonb)`, [ownFileId, organizationId, scopeOwnUserId, groupId, `g4-p2-own-proof-${ownFileId}`]);
    const ownCreate = await http.inject({ method: 'POST', url: '/api/v2/payments', headers: { cookie: ownSession[0], 'x-csrf-token': ownSession[1], 'x-request-id': randomUUID(), 'idempotency-key': ownCreatePaymentKey }, payload: { orderId: ownOrderId, paymentType: 'DEPOSIT', amount: '1.0000', currency: 'USD', method: 'BANK_TRANSFER' } });
    expect(ownCreate.statusCode, JSON.stringify(ownCreate.json())).toBe(201);
    const ownPaymentId = ownCreate.json().id as string;
    const ownProof = await http.inject({ method: 'POST', url: `/api/v2/payments/${ownPaymentId}/proofs`, headers: { cookie: ownSession[0], 'x-csrf-token': ownSession[1], 'x-request-id': randomUUID(), 'idempotency-key': `g4-p2-payment-own-proof-${randomUUID()}`, 'if-match': '"v1"' }, payload: { action: 'ATTACH_PROOF', fileId: ownFileId } });
    expect(ownProof.statusCode, JSON.stringify(ownProof.json())).toBe(200);
    const ownSubmit = await http.inject({ method: 'POST', url: `/api/v2/payments/${ownPaymentId}/submit-review`, headers: { cookie: ownSession[0], 'x-csrf-token': ownSession[1], 'x-request-id': randomUUID(), 'idempotency-key': `g4-p2-payment-own-submit-${randomUUID()}`, 'if-match': '"v2"' }, payload: { action: 'SUBMIT_REVIEW' } });
    expect(ownSubmit.statusCode, JSON.stringify(ownSubmit.json())).toBe(200);

    const ownReviewPaymentId = randomUUID();
    await pool.query(`INSERT INTO receivables.payment (id,organization_id,order_id,payment_type,amount,currency,method,status,version,created_by,submitted_by,submitted_at) VALUES ($1,$2,$3,'DEPOSIT',1.0000,'USD','CASH','PENDING_REVIEW',1,$4,$5,clock_timestamp())`, [ownReviewPaymentId, organizationId, ownOrderId, actorBId, actorBId]);
    const ownReview = await http.inject({ method: 'POST', url: `/api/v2/payments/${ownReviewPaymentId}/review`, headers: { cookie: ownSession[0], 'x-csrf-token': ownSession[1], 'x-request-id': randomUUID(), 'idempotency-key': `g4-p2-payment-own-review-${randomUUID()}`, 'if-match': '"v1"' }, payload: { action: 'REJECT', reason: 'Scope matrix review rejection' } });
    expect(ownReview.statusCode, JSON.stringify(ownReview.json())).toBe(200);

    const ownReversePaymentId = randomUUID();
    await pool.query(`INSERT INTO receivables.payment (id,organization_id,order_id,payment_type,amount,currency,method,status,version,created_by,submitted_by,submitted_at) VALUES ($1,$2,$3,'DEPOSIT',1.0000,'USD','CASH','APPROVED',1,$4,$5,clock_timestamp())`, [ownReversePaymentId, organizationId, ownOrderId, actorBId, actorBId]);
    const ownReverse = await http.inject({ method: 'POST', url: `/api/v2/payments/${ownReversePaymentId}/reverse`, headers: { cookie: ownSession[0], 'x-csrf-token': ownSession[1], 'x-request-id': randomUUID(), 'idempotency-key': `g4-p2-payment-own-reverse-${randomUUID()}`, 'if-match': '"v1"' }, payload: { action: 'REVERSE', reason: 'Scope matrix payment reversal' } });
    expect(ownReverse.statusCode, JSON.stringify(ownReverse.json())).toBe(200);

    const hiddenPaymentCommands = [
      { suffix: 'proof', url: `/api/v2/payments/${ownPaymentId}/proofs`, payload: { action: 'ATTACH_PROOF', fileId: ownFileId }, version: '"v3"' },
      { suffix: 'submit', url: `/api/v2/payments/${ownPaymentId}/submit-review`, payload: { action: 'SUBMIT_REVIEW' }, version: '"v3"' },
      { suffix: 'review', url: `/api/v2/payments/${ownReviewPaymentId}/review`, payload: { action: 'REJECT', reason: 'Hidden review' }, version: '"v1"' },
      { suffix: 'reverse', url: `/api/v2/payments/${ownReversePaymentId}/reverse`, payload: { action: 'REVERSE', reason: 'Hidden reverse' }, version: '"v1"' },
    ] as const;
    const paymentCreateBody = (orderId: string) => ({ orderId, paymentType: 'DEPOSIT', amount: '1.0000', currency: 'USD', method: 'CASH' });
    const database = pool;
    const hiddenCreateFacts = async () => (await database.query<{ payments: number; proofs: number; reviews: number; orders: number; reservations: number; operations: number; movements: number; audits: number; outbox: number }>(`SELECT
      (SELECT count(*)::int FROM receivables.payment WHERE organization_id=$1) AS payments,
      (SELECT count(*)::int FROM receivables.payment_proof WHERE organization_id=$1) AS proofs,
      (SELECT count(*)::int FROM receivables.review WHERE organization_id=$1) AS reviews,
      (SELECT count(*)::int FROM orders.order_header WHERE organization_id=$1) AS orders,
      (SELECT count(*)::int FROM inventory.reservation WHERE organization_id=$1) AS reservations,
      (SELECT count(*)::int FROM inventory.operation WHERE organization_id=$1) AS operations,
      (SELECT count(*)::int FROM inventory.movement WHERE organization_id=$1) AS movements,
      (SELECT count(*)::int FROM audit.audit_event WHERE organization_id=$1) AS audits,
      (SELECT count(*)::int FROM integration.outbox_event WHERE organization_id=$1) AS outbox`, [organizationId])).rows[0]!;
    const hiddenCreateFactsBefore = await hiddenCreateFacts();
    const hiddenCreateCases = [
      { name: 'own-non-owner', session: ownSession, orderId: ownNonOwnerOrderId },
      { name: 'group-out', session: ownOtherSession, orderId: ownOrderId },
      { name: 'empty-group', session: ownEmptySession, orderId: ownOrderId },
    ] as const;
    for (const testCase of hiddenCreateCases) {
      if (testCase.name !== 'own-non-owner') {
        for (const command of hiddenPaymentCommands) {
          const response = await http.inject({ method: 'POST', url: command.url, headers: { cookie: testCase.session[0], 'x-csrf-token': testCase.session[1], 'x-request-id': randomUUID(), 'idempotency-key': `g4-p2-payment-hidden-${testCase.name}-${command.suffix}-${randomUUID()}`, 'if-match': command.version }, payload: command.payload });
          expect(response.statusCode, `${testCase.name} ${command.suffix}: ${JSON.stringify(response.json())}`).toBe(404);
        }
      }
      const key = `g4-p2-payment-hidden-${testCase.name}-create`;
      const request = { method: 'POST' as const, url: '/api/v2/payments', headers: { cookie: testCase.session[0], 'x-csrf-token': testCase.session[1], 'x-request-id': randomUUID(), 'idempotency-key': key }, payload: paymentCreateBody(testCase.orderId) };
      const first = await http.inject(request);
      expect(first.statusCode, `${testCase.name} create: ${JSON.stringify(first.json())}`).toBe(404);
      expect(first.json()).toMatchObject({ status: 404, code: 'RESOURCE_NOT_FOUND', retryable: false });
      expect(first.json().meta).toBeUndefined();
      expect(first.headers['idempotent-replay']).toBeUndefined();
      expect(first.headers['cache-control']).toBe('no-store');
      expect(first.headers['x-request-id']).toBe(request.headers['x-request-id']);
      expect(first.headers.location).toBeUndefined();
      expect(first.headers['content-location']).toBeUndefined();
      expect(first.headers.etag).toBeUndefined();
      expect(first.headers['retry-after']).toBeUndefined();
      const replay = await http.inject(request);
      expect(replay.statusCode).toBe(404);
      expect(replay.json()).toEqual(first.json());
      expect(replay.headers['idempotent-replay']).toBe('true');
      expect(replay.headers.location).toBeUndefined();
      expect(replay.headers['content-location']).toBeUndefined();
      expect(replay.headers.etag).toBeUndefined();
      expect(replay.headers['retry-after']).toBeUndefined();
      const keyReuse = await http.inject({ ...request, payload: { ...paymentCreateBody(testCase.orderId), amount: '2.0000' } });
      expect(keyReuse.statusCode, `${testCase.name} key reuse: ${JSON.stringify(keyReuse.json())}`).toBe(409);
      expect(keyReuse.json()).toMatchObject({ status: 409, code: 'IDEMPOTENCY_KEY_REUSED', retryable: false, meta: { kind: 'IDEMPOTENCY', operationId: 'createPaymentV2', commandStatusHref: '/api/v2/commands/status' } });
    }
    const missingCreateRequest = { method: 'POST' as const, url: '/api/v2/payments', headers: { ...mutationHeaders, 'x-request-id': randomUUID(), 'idempotency-key': `g4-p2-payment-missing-create-${randomUUID()}` }, payload: paymentCreateBody(randomUUID()) };
    const missingCreate = await http.inject(missingCreateRequest);
    expect(missingCreate.statusCode, JSON.stringify(missingCreate.json())).toBe(404);
    expect(missingCreate.json()).toMatchObject({ status: 404, code: 'RESOURCE_NOT_FOUND', retryable: false });
    expect(missingCreate.json().meta).toBeUndefined();
    expect(missingCreate.headers['idempotent-replay']).toBeUndefined();
    expect(missingCreate.headers['cache-control']).toBe('no-store');
    expect(missingCreate.headers.location).toBeUndefined();
    expect(missingCreate.headers['content-location']).toBeUndefined();
    expect(missingCreate.headers.etag).toBeUndefined();
    expect(missingCreate.headers['retry-after']).toBeUndefined();
    const missingCreateReplay = await http.inject(missingCreateRequest);
    expect(missingCreateReplay.statusCode).toBe(404);
    expect(missingCreateReplay.json()).toEqual(missingCreate.json());
    expect(missingCreateReplay.headers['idempotent-replay']).toBe('true');
    const missingCreateKeyReuse = await http.inject({ ...missingCreateRequest, payload: paymentCreateBody(randomUUID()) });
    expect(missingCreateKeyReuse.statusCode).toBe(409);
    expect(missingCreateKeyReuse.json()).toMatchObject({ status: 409, code: 'IDEMPOTENCY_KEY_REUSED', retryable: false, meta: { kind: 'IDEMPOTENCY', operationId: 'createPaymentV2', commandStatusHref: '/api/v2/commands/status' } });
    const crossCreateRequest = { method: 'POST' as const, url: '/api/v2/payments', headers: { ...mutationHeaders, 'x-request-id': randomUUID(), 'idempotency-key': `g4-p2-payment-cross-create-${randomUUID()}` }, payload: paymentCreateBody(crossOrderId) };
    const crossCreate = await http.inject(crossCreateRequest);
    expect(crossCreate.statusCode, JSON.stringify(crossCreate.json())).toBe(404);
    expect(crossCreate.json()).toMatchObject({ status: 404, code: 'RESOURCE_NOT_FOUND', retryable: false });
    expect(crossCreate.json().meta).toBeUndefined();
    expect(crossCreate.headers['idempotent-replay']).toBeUndefined();
    expect(crossCreate.headers['cache-control']).toBe('no-store');
    expect(crossCreate.headers.location).toBeUndefined();
    expect(crossCreate.headers['content-location']).toBeUndefined();
    expect(crossCreate.headers.etag).toBeUndefined();
    expect(crossCreate.headers['retry-after']).toBeUndefined();
    const crossCreateReplay = await http.inject(crossCreateRequest);
    expect(crossCreateReplay.statusCode).toBe(404);
    expect(crossCreateReplay.json()).toEqual(crossCreate.json());
    expect(crossCreateReplay.headers['idempotent-replay']).toBe('true');
    const crossCreateKeyReuse = await http.inject({ ...crossCreateRequest, payload: { ...paymentCreateBody(crossOrderId), amount: '2.0000' } });
    expect(crossCreateKeyReuse.statusCode).toBe(409);
    expect(crossCreateKeyReuse.json()).toMatchObject({ status: 409, code: 'IDEMPOTENCY_KEY_REUSED', retryable: false, meta: { kind: 'IDEMPOTENCY', operationId: 'createPaymentV2', commandStatusHref: '/api/v2/commands/status' } });
    const permissionDenied = await http.inject({ method: 'POST', url: '/api/v2/payments', headers: { cookie: permissionlessCookie, 'x-csrf-token': permissionlessCsrfToken, 'x-request-id': randomUUID(), 'idempotency-key': `g4-p2-payment-permission-${randomUUID()}` }, payload: paymentCreateBody(ownOrderId) });
    expect(permissionDenied.statusCode, JSON.stringify(permissionDenied.json())).toBe(403);
    expect(permissionDenied.json()).toMatchObject({ status: 403, code: 'PERMISSION_DENIED', retryable: false });
    for (const command of hiddenPaymentCommands) {
      const response = await http.inject({ method: 'POST', url: command.url.replace(ownPaymentId, crossPaymentId).replace(ownReviewPaymentId, crossPaymentId).replace(ownReversePaymentId, crossPaymentId), headers: { ...mutationHeaders, 'x-request-id': randomUUID(), 'idempotency-key': `g4-p2-payment-cross-${command.suffix}-${randomUUID()}`, 'if-match': '"v1"' }, payload: command.payload });
      expect(response.statusCode, `cross ${command.suffix}: ${JSON.stringify(response.json())}`).toBe(404);
    }
    const hiddenCreateFactsAfter = await hiddenCreateFacts();
    expect(hiddenCreateFactsAfter).toEqual(hiddenCreateFactsBefore);
    console.info(`G4_P2_SCOPE_MATRIX ${JSON.stringify(cases.map(({ name, list, visible }) => ({ name, list, visible })))}`);
  });

  it.skipIf(process.env.DATABASE_URL === undefined)('fails closed for non-ALL_ORG access to ownerless inventory aggregates', async () => {
    if (app === undefined || pool === undefined) return;
    const http = app.getHttpAdapter().getInstance();
    const balance = (await pool.query<{ id: string }>('SELECT id FROM inventory.balance WHERE organization_id=$1 ORDER BY updated_at DESC,id DESC LIMIT 1', [organizationId])).rows[0];
    const movement = (await pool.query<{ id: string }>('SELECT id FROM inventory.movement WHERE organization_id=$1 ORDER BY occurred_at DESC,id DESC LIMIT 1', [organizationId])).rows[0];
    const observation = (await pool.query<{ id: string }>('SELECT id FROM inventory.observation WHERE organization_id=$1 AND note IS NOT NULL ORDER BY observed_at DESC,id DESC LIMIT 1', [organizationId])).rows[0];
    const operation = (await pool.query<{ id: string }>(`SELECT op.id
      FROM inventory.operation op
      JOIN inventory.movement m ON m.organization_id=op.organization_id AND m.operation_id=op.id
      WHERE op.organization_id=$1
        AND op.operation_type IN ('RECEIPT','INITIAL_RECEIPT','ADJUSTMENT','ISSUE','RELEASE','EXPIRY_RELEASE')
      ORDER BY op.created_at DESC,op.id DESC LIMIT 1`, [organizationId])).rows[0];
    expect(balance).toBeDefined();
    expect(movement).toBeDefined();
    expect(observation).toBeDefined();
    expect(operation).toBeDefined();
    const allBalances = await http.inject({ method: 'GET', url: '/api/v2/inventory/balances?page%5Bsize%5D=100', headers: { cookie } });
    const allMovements = await http.inject({ method: 'GET', url: '/api/v2/inventory/movements?page%5Bsize%5D=100', headers: { cookie } });
    const allObservations = await http.inject({ method: 'GET', url: '/api/v2/inventory/observations?page%5Bsize%5D=100', headers: { cookie } });
    const allOperation = await http.inject({ method: 'GET', url: `/api/v2/inventory/operations/${operation!.id}`, headers: { cookie } });
    const allObservation = await http.inject({ method: 'GET', url: `/api/v2/inventory/observations/${observation!.id}`, headers: { cookie } });
    expect(allBalances.statusCode).toBe(200);
    expect(allMovements.statusCode).toBe(200);
    expect(allObservations.statusCode).toBe(200);
    expect(allBalances.json().data.some((row: { id: string }) => row.id === balance!.id)).toBe(true);
    expect(allMovements.json().data.some((row: { id: string }) => row.id === movement!.id)).toBe(true);
    expect(allObservations.json().data.some((row: { id: string }) => row.id === observation!.id)).toBe(true);
    expect(allOperation.statusCode, JSON.stringify(allOperation.json())).toBe(200);
    expect(allObservation.statusCode).toBe(200);
    for (const [name, session] of [
      ['group-in', scopedSessions.get('v2-scope-group@example.test')!],
      ['own', scopedSessions.get('v2-scope-own@example.test')!],
      ['empty-group', scopedSessions.get('v2-scope-empty@example.test')!],
    ] as const) {
      const listHeaders = { cookie: session[0] };
      const balances = await http.inject({ method: 'GET', url: '/api/v2/inventory/balances?page%5Bsize%5D=100', headers: listHeaders });
      const movements = await http.inject({ method: 'GET', url: '/api/v2/inventory/movements?page%5Bsize%5D=100', headers: listHeaders });
      const observations = await http.inject({ method: 'GET', url: '/api/v2/inventory/observations?page%5Bsize%5D=100', headers: listHeaders });
      expect(balances.statusCode, `${name} balances`).toBe(200);
      expect(movements.statusCode, `${name} movements`).toBe(200);
      expect(observations.statusCode, `${name} observations`).toBe(200);
      expect(balances.json().data, `${name} balance rows`).toEqual([]);
      expect(movements.json().data, `${name} movement rows`).toEqual([]);
      expect(observations.json().data, `${name} observation rows`).toEqual([]);
      expect((await http.inject({ method: 'GET', url: `/api/v2/inventory/operations/${operation!.id}`, headers: listHeaders })).statusCode, `${name} operation`).toBe(404);
      expect((await http.inject({ method: 'GET', url: `/api/v2/inventory/observations/${observation!.id}`, headers: listHeaders })).statusCode, `${name} observation`).toBe(404);
    }
    console.info(`G4_P2_OWNERLESS_AGGREGATES ${JSON.stringify({ allOrg: { balance: balance!.id, movement: movement!.id, observation: observation!.id, operation: operation!.id }, nonAllOrg: ['group-in', 'own', 'empty-group'] })}`);
  });

  it.skipIf(process.env.DATABASE_URL === undefined)('runs multi-tenant expiry/reconciliation twice and records representative EXPLAIN plans', async () => {
    if (pool === undefined) return;
    const lifecycle = new InventoryLifecycleService(pool, new PostgresInventoryStore(pool));
    const secondOrganizationId = '00000000-0000-4000-8000-000000000764';
    const secondActorId = '00000000-0000-4000-8000-000000000765';
    await pool.query('INSERT INTO org.organization (id,code,name) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING', [secondOrganizationId, 'V2-P2-SECOND', 'V2 P2 Second']);
    await pool.query(`INSERT INTO iam.user_account (id,organization_id,provider,provider_subject,username_normalized,display_name) VALUES ($1,$2,'LOCAL_PASSWORD','g4-p2-second-subject','g4-p2-second@example.test','G4 P2 Second') ON CONFLICT DO NOTHING`, [secondActorId, secondOrganizationId]);
    const tenants = await lifecycle.listExpiryTenants();
    expect(tenants.map((tenant) => tenant.organizationId)).toEqual([...tenants].map((tenant) => tenant.organizationId).sort());
    expect(tenants.every((tenant) => 'actor' in tenant || 'failure' in tenant)).toBe(true);

    const strict = (await pool.query<{ sku_id: string; location_id: string; order_id: string; payment_id: string }>(`SELECT rl.sku_id,rl.location_id,r.order_id,r.payment_id FROM inventory.reservation r JOIN inventory.reservation_line rl ON rl.organization_id=r.organization_id AND rl.reservation_id=r.id WHERE r.organization_id=$1 AND r.status='CONSUMED' ORDER BY r.created_at DESC,r.id DESC LIMIT 1`, [organizationId])).rows[0];
    expect(strict).toBeDefined();
    const expiryReservationId = '00000000-0000-4000-8000-000000000766';
    const expiryLineId = '00000000-0000-4000-8000-000000000767';
    const expiryOperationId = '00000000-0000-4000-8000-000000000768';
    const expiryMovementId = '00000000-0000-4000-8000-000000000769';
    await pool.query('UPDATE inventory.balance SET reserved=0.500000,version=version+1 WHERE organization_id=$1 AND sku_id=$2 AND location_id=$3', [organizationId, strict!.sku_id, strict!.location_id]);
    await pool.query(`INSERT INTO inventory.reservation (id,organization_id,order_id,payment_id,status,expires_at) VALUES ($1,$2,$3,$4,'ACTIVE',clock_timestamp()-interval '1 minute')`, [expiryReservationId, organizationId, strict!.order_id, strict!.payment_id]);
    await pool.query(`INSERT INTO inventory.reservation_line (id,organization_id,reservation_id,sku_id,location_id,quantity,unit) VALUES ($1,$2,$3,$4,$5,0.500000,'PCS')`, [expiryLineId, organizationId, expiryReservationId, strict!.sku_id, strict!.location_id]);
    await pool.query(`INSERT INTO inventory.operation (id,organization_id,operation_type,actor_user_id,reason_code,note,reservation_id) VALUES ($1,$2,'RESERVATION',$3,'DEPOSIT_APPROVAL','P2 expiry seed',$4)`, [expiryOperationId, organizationId, actorId, expiryReservationId]);
    await pool.query(`INSERT INTO inventory.movement (id,organization_id,sku_id,location_id,operation_id,reservation_id,reservation_line_id,movement_type,quantity,unit,on_hand_delta,reserved_delta) VALUES ($1,$2,$3,$4,$5,$6,$7,'RESERVATION',0.500000,'PCS',0.000000,0.500000)`, [expiryMovementId, organizationId, strict!.sku_id, strict!.location_id, expiryOperationId, expiryReservationId, expiryLineId]);
    // Keep the expiry access path representative as well.  These rows are
    // rolled back with the EXPLAIN transaction below, so they cannot affect
    // the lifecycle assertions or leave test data behind.
    const servicePrincipal = (await pool.query<{ id: string }>('SELECT id FROM iam.service_principal WHERE organization_id=$1 AND service_code=$2', [organizationId, 'INVENTORY_LIFECYCLE_WORKER'])).rows[0];
    expect(servicePrincipal).toBeDefined();
    const expiryActor = { kind: 'SERVICE' as const, servicePrincipalId: servicePrincipal!.id, serviceCode: 'INVENTORY_LIFECYCLE_WORKER' as const };
    const firstExpiry = await lifecycle.expireReservations({ organizationId, actor: expiryActor, requestId: '00000000-0000-4000-8000-000000000770' });
    const secondExpiry = await lifecycle.expireReservations({ organizationId, actor: expiryActor, requestId: '00000000-0000-4000-8000-000000000771' });
    expect(firstExpiry).toEqual({ examined: 1, released: 1, skipped: 0 });
    expect(secondExpiry).toEqual({ examined: 0, released: 0, skipped: 0 });
    await expect(pool.query<{ status: string; releases: number; active: string; released: string }>(`SELECT r.status,(SELECT count(*)::int FROM inventory.movement m WHERE m.organization_id=r.organization_id AND m.reservation_id=r.id AND m.movement_type='EXPIRY_RELEASE') AS releases,rl.active_quantity::text AS active,rl.released_quantity::text AS released FROM inventory.reservation r JOIN inventory.reservation_line rl ON rl.organization_id=r.organization_id AND rl.reservation_id=r.id WHERE r.organization_id=$1 AND r.id=$2`, [organizationId, expiryReservationId])).resolves.toMatchObject({ rows: [{ status: 'EXPIRED', releases: 1, active: '0.000000', released: '0.500000' }] });
    const reconciliationOne = await lifecycle.reconcile(organizationId);
    const reconciliationTwo = await lifecycle.reconcile(organizationId);
    expect(reconciliationOne).toMatchObject({ healthy: true, checked: expect.any(Number), mismatches: [] });
    expect(reconciliationTwo).toEqual(reconciliationOne);

    const explain = await pool.connect();
    try {
      await explain.query('BEGIN');
      await explain.query('CREATE TEMP TABLE gate4_explain_operations (id uuid PRIMARY KEY) ON COMMIT DROP');
      await explain.query('INSERT INTO gate4_explain_operations (id) SELECT gen_random_uuid() FROM generate_series(1,2000)');
      await explain.query(`INSERT INTO inventory.operation (id,organization_id,operation_type,actor_user_id) SELECT id,$1,'RECEIPT',$2 FROM gate4_explain_operations`, [organizationId, actorId]);
      await explain.query(`INSERT INTO inventory.movement (id,organization_id,sku_id,location_id,operation_id,movement_type,quantity,unit,on_hand_delta,reserved_delta) SELECT gen_random_uuid(),$1,$2,$3,id,'RECEIPT',0.000001,'PCS',0.000001,0.000000 FROM gate4_explain_operations`, [organizationId, strict!.sku_id, strict!.location_id]);
      await explain.query(`INSERT INTO inventory.location (id,organization_id,code,name) SELECT gen_random_uuid(),$1,'EXPLAIN-' || g,'Explain location ' || g FROM generate_series(1,2000) AS g`, [organizationId]);
      await explain.query(`INSERT INTO inventory.balance (id,organization_id,sku_id,location_id,on_hand,reserved,unit) SELECT gen_random_uuid(),$1,$2,id,0.000000,0.000000,'PCS' FROM inventory.location WHERE organization_id=$1 AND code LIKE 'EXPLAIN-%'`, [organizationId, strict!.sku_id]);
      await explain.query(`INSERT INTO receivables.payment (id,organization_id,order_id,payment_type,amount,currency,method,status,submitted_by,created_by) SELECT gen_random_uuid(),$1,$2,'DEPOSIT',1.0000,'USD','CASH','PENDING_REVIEW',$3,$3 FROM generate_series(1,2000)`, [organizationId, strict!.order_id, actorId]);
      await explain.query(`INSERT INTO inventory.reservation (id,organization_id,status,expires_at) SELECT gen_random_uuid(),$1,'ACTIVE',clock_timestamp()-interval '1 minute' FROM generate_series(1,2000)`, [organizationId]);
      await explain.query('ANALYZE inventory.balance');
      await explain.query('ANALYZE inventory.movement');
      await explain.query('ANALYZE receivables.payment');
      await explain.query('ANALYZE inventory.reservation');
      const plans: Record<string, unknown> = {};
      for (const [name, query, values] of [
        ['balance', 'SELECT id FROM inventory.balance WHERE organization_id=$1 AND sku_id=$2 AND location_id=$3 ORDER BY updated_at DESC,id LIMIT 50', [organizationId, strict!.sku_id, strict!.location_id]],
        ['movement', 'SELECT id FROM inventory.movement WHERE organization_id=$1 AND sku_id=$2 AND location_id=$3 ORDER BY occurred_at DESC,id LIMIT 50', [organizationId, strict!.sku_id, strict!.location_id]],
        ['payment', 'SELECT id FROM receivables.payment WHERE organization_id=$1 AND status=$2 ORDER BY updated_at DESC,id LIMIT 50', [organizationId, 'PENDING_REVIEW']],
        ['expiringReservation', `SELECT id FROM inventory.reservation WHERE organization_id=$1 AND status='ACTIVE' AND expires_at IS NOT NULL AND expires_at <= clock_timestamp() ORDER BY expires_at,id LIMIT 50`, [organizationId]],
      ] as const) {
        const result = await explain.query<{ 'QUERY PLAN': Array<{ Plan: unknown }> }>(`EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) ${query}`, [...values]);
        plans[name] = result.rows[0]?.['QUERY PLAN']?.[0]?.Plan;
        expect(plans[name]).toBeDefined();
        const nodes: Record<string, unknown>[] = [];
        const visit = (node: unknown): void => {
          if (typeof node !== 'object' || node === null || Array.isArray(node)) return;
          const record = node as Record<string, unknown>;
          nodes.push(record);
          if (Array.isArray(record.Plans)) for (const child of record.Plans) visit(child);
        };
        visit(plans[name]);
        expect(nodes.length, `${name} plan nodes`).toBeGreaterThan(0);
        expect(nodes.every((node) => typeof node['Actual Total Time'] === 'number' && typeof node['Actual Rows'] === 'number' && typeof node['Actual Loops'] === 'number' && typeof node['Shared Hit Blocks'] === 'number' && typeof node['Shared Read Blocks'] === 'number'), `${name} plan timing/rows/buffers`).toBe(true);
        expect(Number((plans[name] as Record<string, unknown>)['Actual Rows']), `${name} bounded result`).toBeLessThanOrEqual(50);
        expect(Number((plans[name] as Record<string, unknown>)['Actual Total Time']), `${name} execution upper bound`).toBeLessThan(1000);
        const expectedIndexes: Record<string, string> = { balance: 'inventory_balance_location_idx', movement: 'inventory_movement_location_idx', payment: 'receivables_payment_keyset_idx', expiringReservation: 'inventory_reservation_expiry_idx' };
        expect(nodes.some((node) => node['Index Name'] === expectedIndexes[name]), `${name} index`).toBe(true);
      }
      const representativeCounts = (await explain.query<{ balances: string; movements: string; pending_review_payments: string; expiring_reservations: string }>(`SELECT
        (SELECT count(*)::text FROM inventory.balance WHERE organization_id=$1) AS balances,
        (SELECT count(*)::text FROM inventory.movement WHERE organization_id=$1) AS movements,
        (SELECT count(*)::text FROM receivables.payment WHERE organization_id=$1 AND status='PENDING_REVIEW') AS pending_review_payments,
        (SELECT count(*)::text FROM inventory.reservation WHERE organization_id=$1 AND status='ACTIVE' AND expires_at <= clock_timestamp()) AS expiring_reservations`, [organizationId])).rows[0]!;
      for (const [name, count] of Object.entries(representativeCounts)) expect(Number(count), `${name} representative fixture`).toBeGreaterThanOrEqual(2000);
      console.info(`G4_P2_EXPLAIN ${JSON.stringify({ representativeCounts, queries: ['balance', 'movement', 'pendingReviewPayment', 'expiringReservation'], plans })}`);
      await explain.query('ROLLBACK');
    } finally {
      explain.release();
    }
  });

  it.skipIf(process.env.DATABASE_URL === undefined)('aggregates repeated legacy-null v1 order lines atomically during deposit approval', async () => {
    if (app === undefined || pool === undefined) return;
    const http = app.getHttpAdapter().getInstance();
    const mutationHeaders = { cookie, 'x-csrf-token': csrfToken };
    const defaultLocationSeedId = '00000000-0000-4000-8000-000000000753';
    const legacyProduct = await http.inject({ method: 'POST', url: '/api/v1/products', headers: { ...mutationHeaders, 'idempotency-key': 'v1-legacy-null-product-1' }, payload: { productCode: 'V1-LEGACY-NULL-PRODUCT', name: 'V1 legacy null product', unit: 'PCS' } });
    expect(legacyProduct.statusCode, JSON.stringify(legacyProduct.json())).toBe(201);
    const legacySku = await http.inject({ method: 'POST', url: '/api/v1/skus', headers: { ...mutationHeaders, 'idempotency-key': 'v1-legacy-null-sku-1' }, payload: { productId: legacyProduct.json().id, skuCode: 'V1-LEGACY-NULL-SKU', name: 'V1 legacy null SKU', unit: 'PCS' } });
    expect(legacySku.statusCode, JSON.stringify(legacySku.json())).toBe(201);
    const legacySkuId = legacySku.json().id as string;
    const defaultLocationId = (await pool.query<{ id: string }>(`INSERT INTO inventory.location (id,organization_id,code,name) VALUES ($1,$2,'DEFAULT','Default location') ON CONFLICT (organization_id,code) DO UPDATE SET updated_at=clock_timestamp() RETURNING id`, [defaultLocationSeedId, organizationId])).rows[0]!.id;
    await pool.query(`INSERT INTO inventory.balance (id,organization_id,sku_id,location_id,on_hand,reserved,unit) VALUES ($1,$2,$3,$4,5.000000,0.000000,'PCS') ON CONFLICT (organization_id,sku_id,location_id) DO UPDATE SET on_hand=5.000000,reserved=0.000000,unit='PCS'`, ['00000000-0000-4000-8000-000000000754', organizationId, legacySkuId, defaultLocationId]);

    const createLegacyOrder = async (orderNo: string, key: string): Promise<string> => {
      const order = await http.inject({
        method: 'POST',
        url: '/api/v1/orders',
        headers: { ...mutationHeaders, 'idempotency-key': key },
        payload: { customerId, orderNo, currency: 'USD', lines: [{ skuId: legacySkuId, quantity: '1', unitPrice: '1.00' }, { skuId: legacySkuId, quantity: '2', unitPrice: '1.00' }] },
      });
      expect(order.statusCode, JSON.stringify(order.json())).toBe(201);
      const orderId = order.json().id as string;
      for (const [action, actionKey, version] of [['QUOTING', `${key}-quoting`, 1], ['QUOTE_FOLLOW_UP', `${key}-follow-up`, 2], ['DEPOSIT_PENDING', `${key}-deposit-pending`, 3] as const]) {
        const transition = await http.inject({ method: 'POST', url: `/api/v1/orders/${orderId}/transitions`, headers: { ...mutationHeaders, 'idempotency-key': actionKey, 'if-match': `"v${version}"` }, payload: { action } });
        expect(transition.statusCode, JSON.stringify(transition.json())).toBe(200);
      }
      return orderId;
    };

    const seedLegacyPayment = async (orderId: string, paymentId: string): Promise<void> => {
      await pool!.query(`INSERT INTO receivables.payment (id,organization_id,order_id,payment_type,amount,currency,method,status,submitted_by,created_by,metadata) VALUES ($1,$2,$3,'DEPOSIT',3.0000,'USD','BANK_TRANSFER','PENDING',$4,$4,'{}'::jsonb)`, [paymentId, organizationId, orderId, actorId]);
    };
    const submitAndApprove = async (orderId: string, paymentId: string, keyPrefix: string): Promise<{ approve: Awaited<ReturnType<typeof http.inject>>; approveRequest: { method: 'POST'; url: string; headers: Record<string, string>; payload: { action: string } } }> => {
      const submit = await http.inject({ method: 'POST', url: `/api/v1/payments/${paymentId}/submit-review`, headers: { ...mutationHeaders, 'x-request-id': '00000000-0000-4000-8000-000000000755', 'idempotency-key': `${keyPrefix}-submit`, 'if-match': '"v1"' }, payload: { action: 'SUBMIT_REVIEW' } });
      expect(submit.statusCode, JSON.stringify(submit.json())).toBe(200);
      const approveRequest = { method: 'POST' as const, url: `/api/v1/payments/${paymentId}/review`, headers: { cookie: actorBCookie, 'x-csrf-token': actorBCsrfToken, 'x-request-id': '00000000-0000-4000-8000-000000000756', 'idempotency-key': `${keyPrefix}-approve`, 'if-match': '"v2"' }, payload: { action: 'APPROVE' } };
      const approve = await http.inject(approveRequest);
      return { approve, approveRequest };
    };

    const firstOrderId = await createLegacyOrder('V1-LEGACY-NULL-AGGREGATE-1', 'v1-legacy-null-aggregate-1');
    const firstPaymentId = '00000000-0000-4000-8000-000000000757';
    await seedLegacyPayment(firstOrderId, firstPaymentId);
    const first = await submitAndApprove(firstOrderId, firstPaymentId, 'v1-legacy-null-payment-1');
    expect(first.approve.statusCode, JSON.stringify(first.approve.json())).toBe(200);
    const firstFacts = (await pool.query<{ reserved: string; quantity: string; reservation_count: number; operation_count: number; movement_count: number }>(`SELECT b.reserved::text AS reserved,COALESCE(sum(rl.quantity),0)::text AS quantity,(SELECT count(*)::int FROM inventory.reservation WHERE organization_id=$1 AND order_id=$2) AS reservation_count,(SELECT count(*)::int FROM inventory.operation o JOIN inventory.reservation r ON r.organization_id=o.organization_id AND r.id=o.reservation_id WHERE o.organization_id=$1 AND r.order_id=$2) AS operation_count,(SELECT count(*)::int FROM inventory.movement m JOIN inventory.reservation r ON r.organization_id=m.organization_id AND r.id=m.reservation_id WHERE m.organization_id=$1 AND r.order_id=$2) AS movement_count FROM inventory.balance b LEFT JOIN inventory.reservation r ON r.organization_id=b.organization_id AND r.order_id=$2 LEFT JOIN inventory.reservation_line rl ON rl.organization_id=r.organization_id AND rl.reservation_id=r.id WHERE b.organization_id=$1 AND b.sku_id=$3 AND b.location_id=$4 GROUP BY b.reserved`, [organizationId, firstOrderId, legacySkuId, defaultLocationId])).rows[0]!;
    expect(firstFacts).toEqual({ reserved: '3.000000', quantity: '3.000000', reservation_count: 1, operation_count: 1, movement_count: 1 });

    const secondOrderId = await createLegacyOrder('V1-LEGACY-NULL-AGGREGATE-2', 'v1-legacy-null-aggregate-2');
    const secondPaymentId = '00000000-0000-4000-8000-000000000758';
    await seedLegacyPayment(secondOrderId, secondPaymentId);
    const beforeSecond = (await pool.query<{ reserved: string; reservations: number; operations: number; movements: number; audits: number; outbox: number }>(`SELECT b.reserved::text AS reserved,(SELECT count(*)::int FROM inventory.reservation WHERE organization_id=$1 AND order_id=$2) AS reservations,(SELECT count(*)::int FROM inventory.operation o JOIN inventory.reservation r ON r.organization_id=o.organization_id AND r.id=o.reservation_id WHERE o.organization_id=$1 AND r.order_id=$2) AS operations,(SELECT count(*)::int FROM inventory.movement m JOIN inventory.reservation r ON r.organization_id=m.organization_id AND r.id=m.reservation_id WHERE m.organization_id=$1 AND r.order_id=$2) AS movements,(SELECT count(*)::int FROM audit.audit_event WHERE organization_id=$1 AND resource_type='PAYMENT' AND resource_id=$3 AND action='payment.approved') AS audits,(SELECT count(*)::int FROM integration.outbox_event WHERE organization_id=$1 AND aggregate_id=$3 AND event_type='payment.approved') AS outbox FROM inventory.balance b WHERE b.organization_id=$1 AND b.sku_id=$4 AND b.location_id=$5`, [organizationId, secondOrderId, secondPaymentId, legacySkuId, defaultLocationId])).rows[0]!;
    const second = await submitAndApprove(secondOrderId, secondPaymentId, 'v1-legacy-null-payment-2');
    expect(second.approve.statusCode, JSON.stringify(second.approve.json())).toBe(409);
    expect(second.approve.json()).toMatchObject({ status: 409, code: 'INVENTORY_INSUFFICIENT' });
    const secondReplay = await http.inject(second.approveRequest);
    expect(secondReplay.statusCode).toBe(409);
    expect(secondReplay.json()).toEqual(second.approve.json());
    const secondState = (await pool.query<{ payment_status: string; payment_version: number; order_stage: string; order_version: number; reserved: string; reservations: number; operations: number; movements: number; audits: number; outbox: number }>(`SELECT p.status AS payment_status,p.version AS payment_version,o.stage AS order_stage,o.version AS order_version,b.reserved::text AS reserved,(SELECT count(*)::int FROM inventory.reservation WHERE organization_id=$1 AND order_id=$2) AS reservations,(SELECT count(*)::int FROM inventory.operation op JOIN inventory.reservation r ON r.organization_id=op.organization_id AND r.id=op.reservation_id WHERE op.organization_id=$1 AND r.order_id=$2) AS operations,(SELECT count(*)::int FROM inventory.movement m JOIN inventory.reservation r ON r.organization_id=m.organization_id AND r.id=m.reservation_id WHERE m.organization_id=$1 AND r.order_id=$2) AS movements,(SELECT count(*)::int FROM audit.audit_event WHERE organization_id=$1 AND resource_type='PAYMENT' AND resource_id=$3 AND action='payment.approved') AS audits,(SELECT count(*)::int FROM integration.outbox_event WHERE organization_id=$1 AND aggregate_id=$3 AND event_type='payment.approved') AS outbox FROM receivables.payment p JOIN orders.order_header o ON o.organization_id=p.organization_id AND o.id=p.order_id JOIN inventory.balance b ON b.organization_id=p.organization_id AND b.sku_id=$4 AND b.location_id=$5 WHERE p.organization_id=$1 AND p.id=$3`, [organizationId, secondOrderId, secondPaymentId, legacySkuId, defaultLocationId])).rows[0]!;
    expect(secondState).toEqual({ payment_status: 'PENDING_REVIEW', payment_version: 2, order_stage: 'DEPOSIT_PENDING', order_version: 4, reserved: '3.000000', reservations: 0, operations: 0, movements: 0, audits: 0, outbox: 0 });
    expect(beforeSecond).toEqual({ reserved: '3.000000', reservations: 0, operations: 0, movements: 0, audits: 0, outbox: 0 });
  });

  it.skipIf(process.env.DATABASE_URL === undefined)('serializes reservation commands and order cancellation against payment review', async () => {
    if (app === undefined || pool === undefined) return;
    const http = app.getHttpAdapter().getInstance();
    const mutationHeaders = { cookie, 'x-csrf-token': csrfToken };
    const approved = (await pool.query<{ order_id: string; payment_id: string }>(`SELECT p.order_id,p.id AS payment_id FROM receivables.payment p JOIN orders.order_header o ON o.organization_id=p.organization_id AND o.id=p.order_id WHERE p.organization_id=$1 AND p.payment_type='DEPOSIT' AND p.status='APPROVED' ORDER BY p.updated_at DESC,p.id DESC LIMIT 1`, [organizationId])).rows[0];
    expect(approved).toBeDefined();
    const raceProductId = '00000000-0000-4000-8000-0000000007a1';
    const raceSkuId = '00000000-0000-4000-8000-0000000007a2';
    const raceLocationId = '00000000-0000-4000-8000-0000000007a3';
    const raceReservationId = '00000000-0000-4000-8000-0000000007a4';
    const raceLineId = '00000000-0000-4000-8000-0000000007a5';
    const raceOperationId = '00000000-0000-4000-8000-0000000007a6';
    const raceMovementId = '00000000-0000-4000-8000-0000000007a7';
    await pool.query(`INSERT INTO catalog.product (id,organization_id,product_code,name,unit,status,metadata) VALUES ($1,$2,'G4-P2-RACE-PRODUCT','G4 P2 race product','PCS','ACTIVE','{}'::jsonb) ON CONFLICT DO NOTHING`, [raceProductId, organizationId]);
    await pool.query(`INSERT INTO catalog.sku (id,organization_id,product_id,sku_code,name,unit,base_unit,tracking_mode,standardization_mode,low_stock_threshold,price,status,metadata) VALUES ($1,$2,$3,'G4-P2-RACE-SKU','G4 P2 race SKU','PCS','PCS','NONE','STRICT',0,1,'ACTIVE','{}'::jsonb) ON CONFLICT DO NOTHING`, [raceSkuId, organizationId, raceProductId]);
    await pool.query(`INSERT INTO inventory.location (id,organization_id,code,name) VALUES ($1,$2,'G4-P2-RACE','G4 P2 race location') ON CONFLICT DO NOTHING`, [raceLocationId, organizationId]);
    await pool.query(`INSERT INTO inventory.balance (id,organization_id,sku_id,location_id,on_hand,reserved,unit) VALUES ('00000000-0000-4000-8000-0000000007a8',$1,$2,$3,1.000000,1.000000,'PCS') ON CONFLICT (organization_id,sku_id,location_id) DO UPDATE SET on_hand=1.000000,reserved=1.000000,version=inventory.balance.version+1`, [organizationId, raceSkuId, raceLocationId]);
    await pool.query(`INSERT INTO inventory.reservation (id,organization_id,order_id,payment_id,status,version) VALUES ($1,$2,$3,$4,'ACTIVE',1) ON CONFLICT DO NOTHING`, [raceReservationId, organizationId, approved!.order_id, approved!.payment_id]);
    await pool.query(`INSERT INTO inventory.reservation_line (id,organization_id,reservation_id,sku_id,location_id,quantity,unit) VALUES ($1,$2,$3,$4,$5,1.000000,'PCS') ON CONFLICT DO NOTHING`, [raceLineId, organizationId, raceReservationId, raceSkuId, raceLocationId]);
    await pool.query(`INSERT INTO inventory.operation (id,organization_id,operation_type,actor_user_id,reason_code,note,reservation_id) VALUES ($1,$2,'RESERVATION',$3,'DEPOSIT_APPROVAL','G4 P2 race seed',$4) ON CONFLICT DO NOTHING`, [raceOperationId, organizationId, actorId, raceReservationId]);
    await pool.query(`INSERT INTO inventory.movement (id,organization_id,sku_id,location_id,operation_id,reservation_id,reservation_line_id,movement_type,quantity,unit,on_hand_delta,reserved_delta) VALUES ($1,$2,$3,$4,$5,$6,$7,'RESERVATION',1.000000,'PCS',0.000000,1.000000) ON CONFLICT DO NOTHING`, [raceMovementId, organizationId, raceSkuId, raceLocationId, raceOperationId, raceReservationId, raceLineId]);
    const releaseRequest = {
      method: 'POST' as const,
      url: `/api/v2/inventory/reservations/${raceReservationId}/release`,
      headers: { ...mutationHeaders, 'x-request-id': '00000000-0000-4000-8000-0000000007a9', 'idempotency-key': 'g4-p2-race-release', 'if-match': '"v1"' },
      payload: { action: 'RELEASE', reasonCode: 'USER_RELEASE', note: 'G4 P2 release race', lines: [{ reservationLineId: raceLineId, quantity: '1.000000' }] },
    };
    const issueRequest = {
      method: 'POST' as const,
      url: `/api/v2/inventory/reservations/${raceReservationId}/issue`,
      headers: { ...mutationHeaders, 'x-request-id': '00000000-0000-4000-8000-0000000007aa', 'idempotency-key': 'g4-p2-race-issue', 'if-match': '"v1"' },
      payload: { action: 'ISSUE', lines: [{ reservationLineId: raceLineId, quantity: '1.000000' }] },
    };
    const [release, issue] = await Promise.all([http.inject(releaseRequest), http.inject(issueRequest)]);
    expect([release.statusCode, issue.statusCode].sort((left, right) => left - right)).toEqual([200, 409]);
    const raceProjection = (await pool.query<{ status: string; version: number; active: string; consumed: string; released: string; movements: number }>(`SELECT r.status,r.version,rl.active_quantity::text AS active,rl.consumed_quantity::text AS consumed,rl.released_quantity::text AS released,(SELECT count(*)::int FROM inventory.movement WHERE organization_id=r.organization_id AND reservation_id=r.id) AS movements FROM inventory.reservation r JOIN inventory.reservation_line rl ON rl.organization_id=r.organization_id AND rl.reservation_id=r.id WHERE r.organization_id=$1 AND r.id=$2`, [organizationId, raceReservationId])).rows[0]!;
    expect(raceProjection).toMatchObject({ version: 2, active: '0.000000', movements: 2 });
    expect(['RELEASED', 'CONSUMED']).toContain(raceProjection.status);
    expect(Number(raceProjection.consumed) + Number(raceProjection.released)).toBe(1);
    expect((await http.inject(releaseRequest)).statusCode).toBe(release.statusCode);
    expect((await http.inject(issueRequest)).statusCode).toBe(issue.statusCode);

    const cancelCandidate = (await pool.query<{ order_id: string; payment_id: string; order_version: number; payment_version: number }>(`SELECT o.id AS order_id,p.id AS payment_id,o.version AS order_version,p.version AS payment_version FROM orders.order_header o JOIN receivables.payment p ON p.organization_id=o.organization_id AND p.order_id=o.id WHERE o.organization_id=$1 AND o.order_no='V2-UNSUPPORTED-simple' AND o.stage='DEPOSIT_PENDING' AND p.status='PENDING_REVIEW' LIMIT 1`, [organizationId])).rows[0];
    expect(cancelCandidate).toBeDefined();
    const cancelRequest = { method: 'POST' as const, url: `/api/v2/orders/${cancelCandidate!.order_id}/transitions`, headers: { ...mutationHeaders, 'idempotency-key': 'g4-p2-race-order-cancel', 'if-match': `"v${cancelCandidate!.order_version}"` }, payload: { action: 'CANCEL' } };
    const approveRequest = { method: 'POST' as const, url: `/api/v2/payments/${cancelCandidate!.payment_id}/review`, headers: { cookie: actorBCookie, 'x-csrf-token': actorBCsrfToken, 'x-request-id': '00000000-0000-4000-8000-0000000007ab', 'idempotency-key': 'g4-p2-race-payment-approve', 'if-match': `"v${cancelCandidate!.payment_version}"` }, payload: { action: 'APPROVE', note: 'G4 P2 order/payment race' } };
    const [cancel, approve] = await Promise.all([http.inject(cancelRequest), http.inject(approveRequest)]);
    expect([cancel.statusCode, approve.statusCode].sort((left, right) => left - right)).toEqual([200, 409]);
    expect((await pool.query<{ status: string }>('SELECT status FROM orders.order_header WHERE organization_id=$1 AND id=$2', [organizationId, cancelCandidate!.order_id])).rows[0]).toEqual({ status: 'CANCELLED' });
    expect((await pool.query<{ status: string; version: number }>('SELECT status,version FROM receivables.payment WHERE organization_id=$1 AND id=$2', [organizationId, cancelCandidate!.payment_id])).rows[0]).toEqual({ status: 'PENDING_REVIEW', version: cancelCandidate!.payment_version });
    expect((await pool.query<{ count: number }>('SELECT count(*)::int AS count FROM inventory.reservation WHERE organization_id=$1 AND payment_id=$2', [organizationId, cancelCandidate!.payment_id])).rows[0]).toEqual({ count: 0 });
    console.info(`G4_P2_BUSINESS_RACES ${JSON.stringify({ reservation: [release.statusCode, issue.statusCode], orderPayment: [cancel.statusCode, approve.statusCode], reservationProjection: raceProjection })}`);
  });

  it.skipIf(process.env.DATABASE_URL === undefined)('forces both reservation race orderings and verifies replay bodies, headers, and effects', async () => {
    if (app === undefined || pool === undefined) return;
    const http = app.getHttpAdapter().getInstance();
    const mutationHeaders = { cookie, 'x-csrf-token': csrfToken };
    const approved = (await pool.query<{ order_id: string; payment_id: string }>(`SELECT p.order_id,p.id AS payment_id FROM receivables.payment p WHERE p.organization_id=$1 AND p.status='APPROVED' ORDER BY p.updated_at DESC,p.id DESC LIMIT 1`, [organizationId])).rows[0];
    expect(approved).toBeDefined();
    const skuId = randomUUID();
    const productId = randomUUID();
    const locationId = randomUUID();
    const nonce = randomUUID().slice(0, 8);
    await pool.query(`INSERT INTO catalog.product (id,organization_id,product_code,name,unit,status,metadata) VALUES ($1,$2,$3,$4,'PCS','ACTIVE','{}'::jsonb)`, [productId, organizationId, `G4-P2-CTRL-P-${nonce}`, `G4 P2 controlled product ${nonce}`]);
    await pool.query(`INSERT INTO catalog.sku (id,organization_id,product_id,sku_code,name,unit,base_unit,tracking_mode,standardization_mode,low_stock_threshold,price,status,metadata) VALUES ($1,$2,$3,$4,$5,'PCS','PCS','NONE','STRICT',0,1,'ACTIVE','{}'::jsonb)`, [skuId, organizationId, productId, `G4-P2-CTRL-SKU-${nonce}`, `G4 P2 controlled SKU ${nonce}`]);
    await pool.query(`INSERT INTO inventory.location (id,organization_id,code,name) VALUES ($1,$2,$3,$4)`, [locationId, organizationId, `G4-P2-CTRL-${nonce}`, `G4 P2 controlled location ${nonce}`]);
    const balanceId = randomUUID();
    await pool.query(`INSERT INTO inventory.balance (id,organization_id,sku_id,location_id,on_hand,reserved,unit) VALUES ($1,$2,$3,$4,1.000000,1.000000,'PCS')`, [balanceId, organizationId, skuId, locationId]);

    const scenarios = [
      { name: 'release-first', first: 'RELEASE' as const },
      { name: 'issue-first', first: 'ISSUE' as const },
    ];
    const observed: Record<string, unknown> = {};
    for (const scenario of scenarios) {
      const reservationId = randomUUID();
      const lineId = randomUUID();
      const operationId = randomUUID();
      const movementId = randomUUID();
      const releaseKey = `g4-p2-controlled-${nonce}-${scenario.name}-release`;
      const issueKey = `g4-p2-controlled-${nonce}-${scenario.name}-issue`;
      await pool.query(`UPDATE inventory.balance SET on_hand=1.000000,reserved=1.000000,version=version+1,updated_at=clock_timestamp() WHERE organization_id=$1 AND id=$2`, [organizationId, balanceId]);
      await pool.query(`INSERT INTO inventory.reservation (id,organization_id,order_id,payment_id,status,version) VALUES ($1,$2,$3,$4,'ACTIVE',1)`, [reservationId, organizationId, approved!.order_id, approved!.payment_id]);
      await pool.query(`INSERT INTO inventory.reservation_line (id,organization_id,reservation_id,sku_id,location_id,quantity,unit) VALUES ($1,$2,$3,$4,$5,1.000000,'PCS')`, [lineId, organizationId, reservationId, skuId, locationId]);
      await pool.query(`INSERT INTO inventory.operation (id,organization_id,operation_type,actor_user_id,reason_code,note,reservation_id) VALUES ($1,$2,'RESERVATION',$3,'DEPOSIT_APPROVAL',$4,$5)`, [operationId, organizationId, actorId, `G4 P2 controlled seed ${scenario.name}`, reservationId]);
      await pool.query(`INSERT INTO inventory.movement (id,organization_id,sku_id,location_id,operation_id,reservation_id,reservation_line_id,movement_type,quantity,unit,on_hand_delta,reserved_delta) VALUES ($1,$2,$3,$4,$5,$6,$7,'RESERVATION',1.000000,'PCS',0.000000,1.000000)`, [movementId, organizationId, skuId, locationId, operationId, reservationId, lineId]);
      const releaseRequest = {
        method: 'POST' as const,
        url: `/api/v2/inventory/reservations/${reservationId}/release`,
        headers: { ...mutationHeaders, 'x-request-id': randomUUID(), 'idempotency-key': releaseKey, 'if-match': '"v1"' },
        payload: { action: 'RELEASE', reasonCode: 'USER_RELEASE', note: `G4 P2 controlled ${scenario.name}`, lines: [{ reservationLineId: lineId, quantity: '1.000000' }] },
      };
      const issueRequest = {
        method: 'POST' as const,
        url: `/api/v2/inventory/reservations/${reservationId}/issue`,
        headers: { ...mutationHeaders, 'x-request-id': randomUUID(), 'idempotency-key': issueKey, 'if-match': '"v1"' },
        payload: { action: 'ISSUE', lines: [{ reservationLineId: lineId, quantity: '1.000000' }] },
      };
      const firstRequest = scenario.first === 'RELEASE' ? releaseRequest : issueRequest;
      const secondRequest = scenario.first === 'RELEASE' ? issueRequest : releaseRequest;
      const blocker = await pool.connect();
      let first: Awaited<ReturnType<typeof http.inject>>;
      let second: Awaited<ReturnType<typeof http.inject>>;
      try {
        await blocker.query('BEGIN');
        await blocker.query('SELECT id FROM inventory.balance WHERE organization_id=$1 AND id=$2 FOR UPDATE', [organizationId, balanceId]);
        const firstPromise = http.inject(firstRequest);
        await waitForPostgresLockWait(pool, 1, 'inventory.balance');
        const secondPromise = http.inject(secondRequest);
        await waitForPostgresLockWait(pool, 2, '');
        await blocker.query('COMMIT');
        [first, second] = await Promise.all([firstPromise, secondPromise]);
      } finally {
        await blocker.query('ROLLBACK').catch(() => undefined);
        blocker.release();
      }
      expect(first!.statusCode, `${scenario.name} first: ${JSON.stringify(first!.json())}`).toBe(200);
      expect(second!.statusCode, `${scenario.name} second: ${JSON.stringify(second!.json())}`).toBe(409);
      expect(first!.headers['cache-control']).toBe('no-store');
      expect(second!.headers['cache-control']).toBe('no-store');
      expect(first!.json()).toMatchObject({ reservation: { id: reservationId, version: 2 }, operation: { operationType: scenario.first } });
      expect(second!.json()).toMatchObject({ status: 409, code: 'VERSION_CONFLICT', retryable: false, meta: { kind: 'VERSION_CONFLICT', currentVersion: 2, currentEtag: '"v2"', resourceHref: `/api/v2/inventory/reservations/${reservationId}` } });
      const effects = async (): Promise<{ operations: number; movements: number; audits: number; outbox: number }> => (await pool!.query<{ operations: number; movements: number; audits: number; outbox: number }>(`SELECT (SELECT count(*)::int FROM inventory.operation WHERE organization_id=$1 AND reservation_id=$2) AS operations,(SELECT count(*)::int FROM inventory.movement WHERE organization_id=$1 AND reservation_id=$2) AS movements,(SELECT count(*)::int FROM audit.audit_event WHERE organization_id=$1 AND resource_type='INVENTORY' AND resource_id=$2) AS audits,(SELECT count(*)::int FROM integration.outbox_event WHERE organization_id=$1 AND aggregate_id=$2) AS outbox`, [organizationId, reservationId])).rows[0]!;
      const beforeReplay = await effects();
      expect(beforeReplay).toEqual({ operations: 2, movements: 2, audits: 1, outbox: 1 });
      const releaseReplay = await http.inject(releaseRequest);
      const issueReplay = await http.inject(issueRequest);
      expect(releaseReplay.statusCode).toBe(releaseRequest === firstRequest ? first!.statusCode : second!.statusCode);
      expect(issueReplay.statusCode).toBe(issueRequest === firstRequest ? first!.statusCode : second!.statusCode);
      expect(releaseReplay.headers['idempotent-replay']).toBe('true');
      expect(issueReplay.headers['idempotent-replay']).toBe('true');
      expect(releaseReplay.json()).toEqual(releaseRequest === firstRequest ? first!.json() : second!.json());
      expect(issueReplay.json()).toEqual(issueRequest === firstRequest ? first!.json() : second!.json());
      await expect(effects()).resolves.toEqual(beforeReplay);
      const projection = (await pool.query<{ status: string; version: number; active: string; consumed: string; released: string }>(`SELECT r.status,r.version,rl.active_quantity::text AS active,rl.consumed_quantity::text AS consumed,rl.released_quantity::text AS released FROM inventory.reservation r JOIN inventory.reservation_line rl ON rl.organization_id=r.organization_id AND rl.reservation_id=r.id WHERE r.organization_id=$1 AND r.id=$2`, [organizationId, reservationId])).rows[0]!;
      expect(projection).toEqual({ status: scenario.first === 'ISSUE' ? 'CONSUMED' : 'RELEASED', version: 2, active: '0.000000', consumed: scenario.first === 'ISSUE' ? '1.000000' : '0.000000', released: scenario.first === 'RELEASE' ? '1.000000' : '0.000000' });
      observed[scenario.name] = { firstStatus: first!.statusCode, secondStatus: second!.statusCode, projection, effects: beforeReplay, releaseReplay: releaseReplay.headers['idempotent-replay'], issueReplay: issueReplay.headers['idempotent-replay'] };
    }

    const strictSku = (await pool.query<{ id: string }>('SELECT id FROM catalog.sku WHERE organization_id=$1 AND sku_code=$2', [organizationId, 'V2-SKU-1'])).rows[0];
    const defaultLocation = (await pool.query<{ id: string }>('SELECT id FROM inventory.location WHERE organization_id=$1 AND code=$2', [organizationId, 'DEFAULT'])).rows[0];
    expect(strictSku).toBeDefined();
    expect(defaultLocation).toBeDefined();
    const orderPaymentScenarios = [
      { name: 'cancel-first', first: 'CANCEL' as const },
      { name: 'approve-first', first: 'APPROVE' as const },
    ];
    for (const scenario of orderPaymentScenarios) {
      const orderKey = `g4-p2-controlled-${nonce}-${scenario.name}-order`;
      const order = await http.inject({ method: 'POST', url: '/api/v2/orders', headers: { ...mutationHeaders, 'idempotency-key': orderKey }, payload: { customerId, orderNo: `G4-P2-CONTROLLED-${scenario.name}-${nonce}`, currency: 'USD', lines: [{ itemKind: 'STANDARD', skuId: strictSku!.id, quantity: '1' }] } });
      expect(order.statusCode, JSON.stringify(order.json())).toBe(201);
      const orderId = order.json().id as string;
      for (const [toStage, key, version] of [['QUOTING', `${orderKey}-quoting`, 1], ['QUOTE_FOLLOW_UP', `${orderKey}-follow-up`, 2], ['DEPOSIT_PENDING', `${orderKey}-deposit-pending`, 3] as const]) {
        const transition = await http.inject({ method: 'POST', url: `/api/v2/orders/${orderId}/transitions`, headers: { ...mutationHeaders, 'idempotency-key': key, 'if-match': `"v${version}"` }, payload: { action: 'ADVANCE', toStage } });
        expect(transition.statusCode, JSON.stringify(transition.json())).toBe(200);
      }
      await pool.query(`INSERT INTO inventory.balance (id,organization_id,sku_id,location_id,on_hand,reserved,unit) VALUES ($1,$2,$3,$4,1.000000,0.000000,'PCS') ON CONFLICT (organization_id,sku_id,location_id) DO UPDATE SET on_hand=1.000000,reserved=0.000000,updated_at=clock_timestamp()`, [randomUUID(), organizationId, strictSku!.id, defaultLocation!.id]);
      const payment = await http.inject({ method: 'POST', url: '/api/v2/payments', headers: { ...mutationHeaders, 'x-request-id': randomUUID(), 'idempotency-key': `${orderKey}-payment` }, payload: { orderId, paymentType: 'DEPOSIT', amount: '1.0000', currency: 'USD', method: 'BANK_TRANSFER' } });
      expect(payment.statusCode, JSON.stringify(payment.json())).toBe(201);
      const paymentId = payment.json().id as string;
      const submit = await http.inject({ method: 'POST', url: `/api/v2/payments/${paymentId}/submit-review`, headers: { ...mutationHeaders, 'x-request-id': randomUUID(), 'idempotency-key': `${orderKey}-submit`, 'if-match': '"v1"' }, payload: { action: 'SUBMIT_REVIEW' } });
      expect(submit.statusCode, JSON.stringify(submit.json())).toBe(200);
      const cancelRequest = { method: 'POST' as const, url: `/api/v2/orders/${orderId}/transitions`, headers: { ...mutationHeaders, 'x-request-id': randomUUID(), 'idempotency-key': `${orderKey}-cancel`, 'if-match': '"v4"' }, payload: { action: 'CANCEL' } };
      const approveRequest = { method: 'POST' as const, url: `/api/v2/payments/${paymentId}/review`, headers: { cookie: actorBCookie, 'x-csrf-token': actorBCsrfToken, 'x-request-id': randomUUID(), 'idempotency-key': `${orderKey}-approve`, 'if-match': '"v2"' }, payload: { action: 'APPROVE', note: `G4 P2 controlled ${scenario.name}` } };
      const firstRequest = scenario.first === 'CANCEL' ? cancelRequest : approveRequest;
      const secondRequest = scenario.first === 'CANCEL' ? approveRequest : cancelRequest;
      const blocker = await pool.connect();
      let first: Awaited<ReturnType<typeof http.inject>>;
      let second: Awaited<ReturnType<typeof http.inject>>;
      try {
        await blocker.query('BEGIN');
        await blocker.query('SELECT id FROM orders.order_header WHERE organization_id=$1 AND id=$2 FOR UPDATE', [organizationId, orderId]);
        const firstPromise = http.inject(firstRequest);
        await waitForPostgresLockWait(pool, 1, 'orders.order_header');
        const secondPromise = http.inject(secondRequest);
        await waitForPostgresLockWait(pool, 2, '');
        await blocker.query('COMMIT');
        [first, second] = await Promise.all([firstPromise, secondPromise]);
      } finally {
        await blocker.query('ROLLBACK').catch(() => undefined);
        blocker.release();
      }
      expect(first!.statusCode, `${scenario.name} first: ${JSON.stringify(first!.json())}`).toBe(200);
      expect(second!.statusCode, `${scenario.name} second: ${JSON.stringify(second!.json())}`).toBe(409);
      expect(first!.headers['cache-control']).toBe('no-store');
      expect(second!.headers['cache-control']).toBe('no-store');
      expect(first!.json()).not.toEqual(second!.json());
      expect(second!.json()).toMatchObject({ status: 409, code: scenario.first === 'CANCEL' ? 'STATE_CONFLICT' : 'VERSION_CONFLICT', retryable: false });
      const beforeReplay = (await pool.query<{ order_status: string; order_stage: string; order_version: number; payment_status: string; payment_version: number; reservations: number; operations: number; movements: number }>(`SELECT o.status AS order_status,o.stage AS order_stage,o.version AS order_version,p.status AS payment_status,p.version AS payment_version,(SELECT count(*)::int FROM inventory.reservation WHERE organization_id=$1 AND payment_id=$3) AS reservations,(SELECT count(*)::int FROM inventory.operation WHERE organization_id=$1 AND reservation_id IN (SELECT id FROM inventory.reservation WHERE organization_id=$1 AND payment_id=$3)) AS operations,(SELECT count(*)::int FROM inventory.movement WHERE organization_id=$1 AND reservation_id IN (SELECT id FROM inventory.reservation WHERE organization_id=$1 AND payment_id=$3)) AS movements FROM orders.order_header o JOIN receivables.payment p ON p.organization_id=o.organization_id AND p.order_id=o.id WHERE o.organization_id=$1 AND o.id=$2 AND p.id=$3`, [organizationId, orderId, paymentId])).rows[0]!;
      expect(beforeReplay).toMatchObject(scenario.first === 'CANCEL' ? { order_status: 'CANCELLED', order_stage: 'DEPOSIT_PENDING', order_version: 5, payment_status: 'PENDING_REVIEW', payment_version: 2, reservations: 0, operations: 0, movements: 0 } : { order_status: 'CONFIRMED', order_stage: 'DEPOSIT_CONFIRMED', order_version: 5, payment_status: 'APPROVED', payment_version: 3, reservations: 1, operations: 1, movements: 1 });
      const cancelReplay = await http.inject(cancelRequest);
      const approveReplay = await http.inject(approveRequest);
      expect(cancelReplay.statusCode).toBe(cancelRequest === firstRequest ? first!.statusCode : second!.statusCode);
      expect(approveReplay.statusCode).toBe(approveRequest === firstRequest ? first!.statusCode : second!.statusCode);
      expect(cancelReplay.headers['idempotent-replay']).toBe('true');
      expect(approveReplay.headers['idempotent-replay']).toBe('true');
      expect(cancelReplay.json()).toEqual(cancelRequest === firstRequest ? first!.json() : second!.json());
      expect(approveReplay.json()).toEqual(approveRequest === firstRequest ? first!.json() : second!.json());
      const afterReplay = (await pool.query<typeof beforeReplay>(`SELECT o.status AS order_status,o.stage AS order_stage,o.version AS order_version,p.status AS payment_status,p.version AS payment_version,(SELECT count(*)::int FROM inventory.reservation WHERE organization_id=$1 AND payment_id=$3) AS reservations,(SELECT count(*)::int FROM inventory.operation WHERE organization_id=$1 AND reservation_id IN (SELECT id FROM inventory.reservation WHERE organization_id=$1 AND payment_id=$3)) AS operations,(SELECT count(*)::int FROM inventory.movement WHERE organization_id=$1 AND reservation_id IN (SELECT id FROM inventory.reservation WHERE organization_id=$1 AND payment_id=$3)) AS movements FROM orders.order_header o JOIN receivables.payment p ON p.organization_id=o.organization_id AND p.order_id=o.id WHERE o.organization_id=$1 AND o.id=$2 AND p.id=$3`, [organizationId, orderId, paymentId])).rows[0]!;
      expect(afterReplay).toEqual(beforeReplay);
      observed[`orderPayment:${scenario.name}`] = { firstStatus: first!.statusCode, secondStatus: second!.statusCode, firstCode: first!.json().code ?? null, secondCode: second!.json().code ?? null, projection: beforeReplay, cancelReplay: cancelReplay.headers['idempotent-replay'], approveReplay: approveReplay.headers['idempotent-replay'] };
    }
    console.info(`G4_P2_CONTROLLED_RESERVATION_RACES ${JSON.stringify(observed)}`);
  }, 30000);

  it.skipIf(process.env.DATABASE_URL === undefined)('forces expiry against release and issue in both lock orderings', async () => {
    if (app === undefined || pool === undefined) return;
    const http = app.getHttpAdapter().getInstance();
    const mutationHeaders = { cookie, 'x-csrf-token': csrfToken };
    const approved = (await pool.query<{ order_id: string; payment_id: string }>(`SELECT p.order_id,p.id AS payment_id FROM receivables.payment p WHERE p.organization_id=$1 AND p.status='APPROVED' ORDER BY p.updated_at DESC,p.id DESC LIMIT 1`, [organizationId])).rows[0];
    expect(approved).toBeDefined();
    const productId = randomUUID();
    const skuId = randomUUID();
    const locationId = randomUUID();
    const nonce = randomUUID().slice(0, 8);
    await pool.query(`INSERT INTO catalog.product (id,organization_id,product_code,name,unit,status,metadata) VALUES ($1,$2,$3,$4,'PCS','ACTIVE','{}'::jsonb)`, [productId, organizationId, `G4-P2-EXPIRY-P-${nonce}`, `G4 P2 expiry product ${nonce}`]);
    await pool.query(`INSERT INTO catalog.sku (id,organization_id,product_id,sku_code,name,unit,base_unit,tracking_mode,standardization_mode,low_stock_threshold,price,status,metadata) VALUES ($1,$2,$3,$4,$5,'PCS','PCS','NONE','STRICT',0,1,'ACTIVE','{}'::jsonb)`, [skuId, organizationId, productId, `G4-P2-EXPIRY-SKU-${nonce}`, `G4 P2 expiry SKU ${nonce}`]);
    await pool.query(`INSERT INTO inventory.location (id,organization_id,code,name) VALUES ($1,$2,$3,$4)`, [locationId, organizationId, `G4-P2-EXPIRY-${nonce}`, `G4 P2 expiry location ${nonce}`]);
    const balanceId = randomUUID();
    await pool.query(`INSERT INTO inventory.balance (id,organization_id,sku_id,location_id,on_hand,reserved,unit) VALUES ($1,$2,$3,$4,1.000000,1.000000,'PCS')`, [balanceId, organizationId, skuId, locationId]);

    const lifecycle = new InventoryLifecycleService(pool, new PostgresInventoryStore(pool));
    const servicePrincipal = (await pool.query<{ id: string }>('SELECT id FROM iam.service_principal WHERE organization_id=$1 AND service_code=$2 AND status=\'ACTIVE\'', [organizationId, 'INVENTORY_LIFECYCLE_WORKER'])).rows[0];
    expect(servicePrincipal).toBeDefined();
    const actor = { kind: 'SERVICE' as const, servicePrincipalId: servicePrincipal!.id, serviceCode: 'INVENTORY_LIFECYCLE_WORKER' as const };
    const scenarios = [
      { name: 'release-first', command: 'RELEASE' as const, first: 'COMMAND' as const },
      { name: 'expiry-first-release', command: 'RELEASE' as const, first: 'EXPIRY' as const },
      { name: 'issue-first', command: 'ISSUE' as const, first: 'COMMAND' as const },
      { name: 'expiry-first-issue', command: 'ISSUE' as const, first: 'EXPIRY' as const },
    ];
    const observed: Record<string, unknown> = {};

    for (const scenario of scenarios) {
      const reservationId = randomUUID();
      const lineId = randomUUID();
      const operationId = randomUUID();
      const movementId = randomUUID();
      const commandKey = `g4-p2-expiry-race-${nonce}-${scenario.name}`;
      await pool.query(`UPDATE inventory.balance SET on_hand=1.000000,reserved=1.000000,version=version+1,updated_at=clock_timestamp() WHERE organization_id=$1 AND id=$2`, [organizationId, balanceId]);
      await pool.query(`INSERT INTO inventory.reservation (id,organization_id,order_id,payment_id,status,expires_at,version) VALUES ($1,$2,$3,$4,'ACTIVE',clock_timestamp()-interval '1 minute',1)`, [reservationId, organizationId, approved!.order_id, approved!.payment_id]);
      await pool.query(`INSERT INTO inventory.reservation_line (id,organization_id,reservation_id,sku_id,location_id,quantity,unit) VALUES ($1,$2,$3,$4,$5,1.000000,'PCS')`, [lineId, organizationId, reservationId, skuId, locationId]);
      await pool.query(`INSERT INTO inventory.operation (id,organization_id,operation_type,actor_user_id,reason_code,note,reservation_id) VALUES ($1,$2,'RESERVATION',$3,'DEPOSIT_APPROVAL',$4,$5)`, [operationId, organizationId, actorId, `G4 P2 expiry race seed ${scenario.name}`, reservationId]);
      await pool.query(`INSERT INTO inventory.movement (id,organization_id,sku_id,location_id,operation_id,reservation_id,reservation_line_id,movement_type,quantity,unit,on_hand_delta,reserved_delta) VALUES ($1,$2,$3,$4,$5,$6,$7,'RESERVATION',1.000000,'PCS',0.000000,1.000000)`, [movementId, organizationId, skuId, locationId, operationId, reservationId, lineId]);
      const commandRequest = {
        method: 'POST' as const,
        url: `/api/v2/inventory/reservations/${reservationId}/${scenario.command === 'ISSUE' ? 'issue' : 'release'}`,
        headers: { ...mutationHeaders, 'x-request-id': randomUUID(), 'idempotency-key': commandKey, 'if-match': '"v1"' },
        payload: scenario.command === 'ISSUE' ? { action: 'ISSUE', lines: [{ reservationLineId: lineId, quantity: '1.000000' }] } : { action: 'RELEASE', reasonCode: 'USER_RELEASE', note: `G4 P2 expiry race ${scenario.name}`, lines: [{ reservationLineId: lineId, quantity: '1.000000' }] },
      };
      const blocker = await pool.connect();
      let command: Awaited<ReturnType<typeof http.inject>>;
      let expiry: Awaited<ReturnType<typeof lifecycle.expireReservations>>;
      try {
        await blocker.query('BEGIN');
        await blocker.query('SELECT id FROM orders.order_header WHERE organization_id=$1 AND id=$2 FOR UPDATE', [organizationId, approved!.order_id]);
        let commandPromise: Promise<Awaited<ReturnType<typeof http.inject>>>;
        let expiryPromise: Promise<Awaited<ReturnType<typeof lifecycle.expireReservations>>>;
        if (scenario.first === 'COMMAND') {
          commandPromise = http.inject(commandRequest);
          await waitForPostgresLockWait(pool, 1, 'orders.order_header');
          expiryPromise = lifecycle.expireReservations({ organizationId, actor, requestId: randomUUID() });
        } else {
          expiryPromise = lifecycle.expireReservations({ organizationId, actor, requestId: randomUUID() });
          await waitForPostgresLockWait(pool, 1, 'orders.order_header');
          commandPromise = http.inject(commandRequest);
        }
        await waitForPostgresLockWait(pool, 2, '');
        const secondPromise = scenario.first === 'COMMAND' ? expiryPromise : commandPromise;
        await blocker.query('COMMIT');
        if (scenario.first === 'COMMAND') {
          [command, expiry] = await Promise.all([commandPromise, secondPromise as Promise<Awaited<ReturnType<typeof lifecycle.expireReservations>>>]);
        } else {
          [expiry, command] = await Promise.all([expiryPromise, secondPromise as Promise<Awaited<ReturnType<typeof http.inject>>>]);
        }
      } finally {
        await blocker.query('ROLLBACK').catch(() => undefined);
        blocker.release();
      }

      expect(expiry).toBeDefined();
      const expiryWon = scenario.first === 'EXPIRY';
      expect(command!.statusCode, `${scenario.name}: ${JSON.stringify(command!.json())}`).toBe(expiryWon ? 409 : 200);
      expect(expiry).toEqual(expiryWon ? { examined: 1, released: 1, skipped: 0 } : { examined: 1, released: 0, skipped: 1 });
      expect(command!.headers['cache-control']).toBe('no-store');
      if (expiryWon) {
        expect(command!.json()).toMatchObject({ status: 409, code: 'VERSION_CONFLICT', retryable: false, meta: { kind: 'VERSION_CONFLICT', currentVersion: 2, currentEtag: '"v2"', resourceHref: `/api/v2/inventory/reservations/${reservationId}` } });
      } else {
        expect(command!.json()).toMatchObject({ reservation: { id: reservationId, version: 2 }, operation: { operationType: scenario.command } });
      }
      const effects = async (): Promise<{ operations: number; movements: number; audits: number; outbox: number }> => (await pool!.query<{ operations: number; movements: number; audits: number; outbox: number }>(`SELECT (SELECT count(*)::int FROM inventory.operation WHERE organization_id=$1 AND reservation_id=$2) AS operations,(SELECT count(*)::int FROM inventory.movement WHERE organization_id=$1 AND reservation_id=$2) AS movements,(SELECT count(*)::int FROM audit.audit_event WHERE organization_id=$1 AND resource_type='INVENTORY' AND resource_id=$2) AS audits,(SELECT count(*)::int FROM integration.outbox_event WHERE organization_id=$1 AND aggregate_id=$2) AS outbox`, [organizationId, reservationId])).rows[0]!;
      const beforeReplay = await effects();
      expect(beforeReplay).toEqual({ operations: 2, movements: 2, audits: 1, outbox: 1 });
      const replay = await http.inject(commandRequest);
      expect(replay.statusCode).toBe(command!.statusCode);
      expect(replay.json()).toEqual(command!.json());
      expect(replay.headers['idempotent-replay']).toBe('true');
      await expect(effects()).resolves.toEqual(beforeReplay);
      const projection = (await pool.query<{ status: string; version: number; active: string; consumed: string; released: string; reserved: string }>(`SELECT r.status,r.version,rl.active_quantity::text AS active,rl.consumed_quantity::text AS consumed,rl.released_quantity::text AS released,b.reserved::text AS reserved FROM inventory.reservation r JOIN inventory.reservation_line rl ON rl.organization_id=r.organization_id AND rl.reservation_id=r.id JOIN inventory.balance b ON b.organization_id=rl.organization_id AND b.sku_id=rl.sku_id AND b.location_id=rl.location_id WHERE r.organization_id=$1 AND r.id=$2`, [organizationId, reservationId])).rows[0]!;
      expect(projection).toEqual({ status: expiryWon ? 'EXPIRED' : scenario.command === 'ISSUE' ? 'CONSUMED' : 'RELEASED', version: 2, active: '0.000000', consumed: expiryWon ? '0.000000' : scenario.command === 'ISSUE' ? '1.000000' : '0.000000', released: scenario.command === 'RELEASE' || expiryWon ? '1.000000' : '0.000000', reserved: '0.000000' });
      observed[scenario.name] = { commandStatus: command!.statusCode, expiry, replayStatus: replay.statusCode, replayHeader: replay.headers['idempotent-replay'], projection, effects: beforeReplay };
    }
    console.info(`G4_P2_EXPIRY_RACES ${JSON.stringify(observed)}`);
  }, 60000);

  it.skipIf(process.env.DATABASE_URL === undefined)('serializes expiry against inventory receipt reversal in both lock orderings', async () => {
    if (app === undefined || pool === undefined) return;
    const http = app.getHttpAdapter().getInstance();
    const mutationHeaders = { cookie, 'x-csrf-token': csrfToken };
    const approved = (await pool.query<{ order_id: string; payment_id: string }>(`SELECT p.order_id,p.id AS payment_id FROM receivables.payment p WHERE p.organization_id=$1 AND p.status='APPROVED' ORDER BY p.updated_at DESC,p.id DESC LIMIT 1`, [organizationId])).rows[0];
    expect(approved).toBeDefined();
    const productId = randomUUID();
    const skuId = randomUUID();
    const locationId = randomUUID();
    const nonce = randomUUID().slice(0, 8);
    await pool.query(`INSERT INTO catalog.product (id,organization_id,product_code,name,unit,status,metadata) VALUES ($1,$2,$3,$4,'PCS','ACTIVE','{}'::jsonb)`, [productId, organizationId, `G4-P2-REVERSE-P-${nonce}`, `G4 P2 reverse product ${nonce}`]);
    await pool.query(`INSERT INTO catalog.sku (id,organization_id,product_id,sku_code,name,unit,base_unit,tracking_mode,standardization_mode,low_stock_threshold,price,status,metadata) VALUES ($1,$2,$3,$4,$5,'PCS','PCS','NONE','STRICT',0,1,'ACTIVE','{}'::jsonb)`, [skuId, organizationId, productId, `G4-P2-REVERSE-SKU-${nonce}`, `G4 P2 reverse SKU ${nonce}`]);
    await pool.query(`INSERT INTO inventory.location (id,organization_id,code,name) VALUES ($1,$2,$3,$4)`, [locationId, organizationId, `G4-P2-REVERSE-${nonce}`, `G4 P2 reverse location ${nonce}`]);
    const balanceId = randomUUID();
    await pool.query(`INSERT INTO inventory.balance (id,organization_id,sku_id,location_id,on_hand,reserved,unit) VALUES ($1,$2,$3,$4,2.000000,1.000000,'PCS')`, [balanceId, organizationId, skuId, locationId]);
    const lifecycle = new InventoryLifecycleService(pool, new PostgresInventoryStore(pool));
    const servicePrincipal = (await pool.query<{ id: string }>('SELECT id FROM iam.service_principal WHERE organization_id=$1 AND service_code=$2 AND status=\'ACTIVE\'', [organizationId, 'INVENTORY_LIFECYCLE_WORKER'])).rows[0];
    expect(servicePrincipal).toBeDefined();
    const actor = { kind: 'SERVICE' as const, servicePrincipalId: servicePrincipal!.id, serviceCode: 'INVENTORY_LIFECYCLE_WORKER' as const };
    const observed: Record<string, unknown> = {};
    for (const first of ['REVERSE', 'EXPIRY'] as const) {
      const reservationId = randomUUID();
      const lineId = randomUUID();
      const receiptOperationId = randomUUID();
      const receiptMovementId = randomUUID();
      const key = `g4-p2-expiry-reverse-${nonce}-${first.toLowerCase()}`;
      await pool.query(`UPDATE inventory.balance SET on_hand=2.000000,reserved=1.000000,version=version+1,updated_at=clock_timestamp() WHERE organization_id=$1 AND id=$2`, [organizationId, balanceId]);
      await pool.query(`INSERT INTO inventory.reservation (id,organization_id,order_id,payment_id,status,expires_at,version) VALUES ($1,$2,$3,$4,'ACTIVE',clock_timestamp()-interval '1 minute',1)`, [reservationId, organizationId, approved!.order_id, approved!.payment_id]);
      await pool.query(`INSERT INTO inventory.reservation_line (id,organization_id,reservation_id,sku_id,location_id,quantity,unit) VALUES ($1,$2,$3,$4,$5,1.000000,'PCS')`, [lineId, organizationId, reservationId, skuId, locationId]);
      await pool.query(`INSERT INTO inventory.operation (id,organization_id,operation_type,actor_user_id,reason_code,note) VALUES ($1,$2,'RECEIPT',$3,'INITIAL_RECEIPT',$4)`, [receiptOperationId, organizationId, actorId, `G4 P2 reverse seed ${first}`]);
      await pool.query(`INSERT INTO inventory.movement (id,organization_id,sku_id,location_id,operation_id,movement_type,quantity,unit,on_hand_delta,reserved_delta) VALUES ($1,$2,$3,$4,$5,'RECEIPT',1.000000,'PCS',1.000000,0.000000)`, [receiptMovementId, organizationId, skuId, locationId, receiptOperationId]);
      const reverseRequest = { method: 'POST' as const, url: `/api/v2/inventory/operations/${receiptOperationId}/reverse`, headers: { ...mutationHeaders, 'x-request-id': randomUUID(), 'idempotency-key': key, 'if-match': '"v1"' }, payload: { action: 'REVERSE', reasonCode: 'WRONG_QUANTITY', note: `G4 P2 expiry reverse ${first}` } };
      const blocker = await pool.connect();
      let reverse: Awaited<ReturnType<typeof http.inject>>;
      let expiry: Awaited<ReturnType<typeof lifecycle.expireReservations>>;
      try {
        await blocker.query('BEGIN');
        await blocker.query('SELECT id FROM inventory.balance WHERE organization_id=$1 AND id=$2 FOR UPDATE', [organizationId, balanceId]);
        let reversePromise: Promise<Awaited<ReturnType<typeof http.inject>>>;
        let expiryPromise: Promise<Awaited<ReturnType<typeof lifecycle.expireReservations>>>;
        if (first === 'REVERSE') {
          reversePromise = http.inject(reverseRequest);
          await waitForPostgresLockWait(pool, 1, 'inventory.balance');
          expiryPromise = lifecycle.expireReservations({ organizationId, actor, requestId: randomUUID() });
        } else {
          expiryPromise = lifecycle.expireReservations({ organizationId, actor, requestId: randomUUID() });
          await waitForPostgresLockWait(pool, 1, 'inventory.balance');
          reversePromise = http.inject(reverseRequest);
        }
        await waitForPostgresLockWait(pool, 2, '');
        await blocker.query('COMMIT');
        if (first === 'REVERSE') [reverse, expiry] = await Promise.all([reversePromise, expiryPromise]);
        else [expiry, reverse] = await Promise.all([expiryPromise, reversePromise]);
      } finally {
        await blocker.query('ROLLBACK').catch(() => undefined);
        blocker.release();
      }
      expect(reverse!.statusCode, `${first}: ${JSON.stringify(reverse!.json())}`).toBe(201);
      expect(expiry).toEqual({ examined: 1, released: 1, skipped: 0 });
      expect(reverse!.json()).toMatchObject({ operationType: 'REVERSAL', version: 1 });
      const reversalOperation = (await pool.query<{ id: string }>('SELECT reversal_operation_id AS id FROM inventory.operation_reversal WHERE organization_id=$1 AND operation_id=$2', [organizationId, receiptOperationId])).rows[0];
      expect(reversalOperation).toBeDefined();
      const effects = (await pool.query<{ receipt_operations: number; reversal_operations: number; expiry_operations: number; receipt_movements: number; reversal_movements: number; expiry_movements: number; reversal_audits: number; reversal_outbox: number }>(`SELECT (SELECT count(*)::int FROM inventory.operation WHERE organization_id=$1 AND id=$3) AS receipt_operations,(SELECT count(*)::int FROM inventory.operation WHERE organization_id=$1 AND reversal_of_operation_id=$3) AS reversal_operations,(SELECT count(*)::int FROM inventory.operation WHERE organization_id=$1 AND reservation_id=$2 AND operation_type='EXPIRY_RELEASE') AS expiry_operations,(SELECT count(*)::int FROM inventory.movement WHERE organization_id=$1 AND operation_id=$3) AS receipt_movements,(SELECT count(*)::int FROM inventory.movement WHERE organization_id=$1 AND operation_id=(SELECT reversal_operation_id FROM inventory.operation_reversal WHERE organization_id=$1 AND operation_id=$3)) AS reversal_movements,(SELECT count(*)::int FROM inventory.movement WHERE organization_id=$1 AND reservation_id=$2) AS expiry_movements,(SELECT count(*)::int FROM audit.audit_event WHERE organization_id=$1 AND action='inventory.operation.reversed' AND resource_id=$3) AS reversal_audits,(SELECT count(*)::int FROM integration.outbox_event WHERE organization_id=$1 AND event_type='inventory.operation.reversed' AND payload->>'operationId'=$3::text) AS reversal_outbox`, [organizationId, reservationId, receiptOperationId])).rows[0]!;
      expect(effects).toEqual({ receipt_operations: 1, reversal_operations: 1, expiry_operations: 1, receipt_movements: 1, reversal_movements: 1, expiry_movements: 1, reversal_audits: 1, reversal_outbox: 1 });
      const replay = await http.inject(reverseRequest);
      expect(replay.statusCode).toBe(201);
      expect(replay.json()).toEqual(reverse!.json());
      expect(replay.headers['idempotent-replay']).toBe('true');
      const projection = (await pool.query<{ reservation_status: string; receipt_status: string; on_hand: string; reserved: string }>(`SELECT r.status AS reservation_status,o.status AS receipt_status,b.on_hand::text,b.reserved::text FROM inventory.reservation r JOIN inventory.operation o ON o.organization_id=r.organization_id AND o.id=$3 JOIN inventory.balance b ON b.organization_id=r.organization_id AND b.id=$4 WHERE r.organization_id=$1 AND r.id=$2`, [organizationId, reservationId, receiptOperationId, balanceId])).rows[0]!;
      expect(projection).toEqual({ reservation_status: 'EXPIRED', receipt_status: 'REVERSED', on_hand: '1.000000', reserved: '0.000000' });
      observed[first] = { reverseStatus: reverse!.statusCode, expiry, replayHeader: replay.headers['idempotent-replay'], effects, projection };
    }
    console.info(`G4_P2_EXPIRY_REVERSE_RACES ${JSON.stringify(observed)}`);
  }, 60000);

  it.skipIf(process.env.DATABASE_URL === undefined)('fails closed for reservation-linked reversal before any business side effect', async () => {
    if (app === undefined || pool === undefined) return;
    const http = app.getHttpAdapter().getInstance();
    const mutationHeaders = { cookie, 'x-csrf-token': csrfToken };
    const source = (await pool.query<{ reservation_id: string; reservation_line_id: string; sku_id: string; location_id: string; unit: string }>(`SELECT r.id AS reservation_id,rl.id AS reservation_line_id,rl.sku_id,rl.location_id,rl.unit FROM inventory.reservation r JOIN inventory.reservation_line rl ON rl.organization_id=r.organization_id AND rl.reservation_id=r.id WHERE r.organization_id=$1 AND r.order_id IS NOT NULL AND r.payment_id IS NOT NULL ORDER BY r.updated_at DESC,r.id DESC LIMIT 1`, [organizationId])).rows[0];
    expect(source).toBeDefined();
    const cases = [
      { association: 'operation' as const, operationType: 'ISSUE' as const, movementType: 'ISSUE' as const, onHandDelta: '-0.500000', reservedDelta: '-0.500000' },
      { association: 'operation' as const, operationType: 'RELEASE' as const, movementType: 'RELEASE' as const, onHandDelta: '0.000000', reservedDelta: '-0.500000' },
      { association: 'operation' as const, operationType: 'EXPIRY_RELEASE' as const, movementType: 'EXPIRY_RELEASE' as const, onHandDelta: '0.000000', reservedDelta: '-0.500000' },
      { association: 'none' as const, operationType: 'ISSUE' as const, movementType: 'ISSUE' as const, onHandDelta: '-0.500000', reservedDelta: '-0.500000' },
      { association: 'none' as const, operationType: 'RELEASE' as const, movementType: 'RELEASE' as const, onHandDelta: '0.000000', reservedDelta: '-0.500000' },
      { association: 'none' as const, operationType: 'EXPIRY_RELEASE' as const, movementType: 'EXPIRY_RELEASE' as const, onHandDelta: '0.000000', reservedDelta: '-0.500000' },
      { association: 'legacy-movement' as const, operationType: 'RECEIPT' as const, movementType: 'RECEIPT' as const, onHandDelta: '0.500000', reservedDelta: '0.000000' },
    ];
    for (const [index, testCase] of cases.entries()) {
      const operationId = randomUUID();
      const movementId = randomUUID();
      const operationReservationId = testCase.association === 'operation' ? source!.reservation_id : null;
      const movementReservationId = testCase.association === 'operation' ? source!.reservation_id : null;
      const movementReservationLineId = testCase.association === 'operation' || testCase.association === 'legacy-movement' ? source!.reservation_line_id : null;
      await pool.query(`INSERT INTO inventory.operation (id,organization_id,operation_type,actor_user_id,reason_code,note,reservation_id) VALUES ($1,$2,$3,$4,$5,$6,$7)`, [operationId, organizationId, testCase.operationType, actorId, testCase.operationType === 'EXPIRY_RELEASE' ? 'EXPIRY' : 'WRONG_QUANTITY', `G4 R8 linked reversal ${testCase.operationType}`, operationReservationId]);
      await pool.query(`INSERT INTO inventory.movement (id,organization_id,sku_id,location_id,operation_id,reservation_id,reservation_line_id,movement_type,quantity,on_hand_delta,reserved_delta,unit) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,0.500000,$9::numeric,$10::numeric,$11)`, [movementId, organizationId, source!.sku_id, source!.location_id, operationId, movementReservationId, movementReservationLineId, testCase.movementType, testCase.onHandDelta, testCase.reservedDelta, source!.unit]);
      const before = (await pool.query<{ version: number; active: string; consumed: string; released: string; operation_count: number; movement_count: number; reversal_count: number; reversal_audit_count: number; reversal_outbox_count: number }>(`SELECT r.version,rl.active_quantity::text AS active,rl.consumed_quantity::text AS consumed,rl.released_quantity::text AS released,(SELECT count(*)::int FROM inventory.operation WHERE organization_id=$1 AND id=$2) AS operation_count,(SELECT count(*)::int FROM inventory.movement WHERE organization_id=$1 AND operation_id=$2) AS movement_count,(SELECT count(*)::int FROM inventory.operation WHERE organization_id=$1 AND reversal_of_operation_id=$2) AS reversal_count,(SELECT count(*)::int FROM audit.audit_event WHERE organization_id=$1 AND action='inventory.operation.reversed' AND resource_id=$2) AS reversal_audit_count,(SELECT count(*)::int FROM integration.outbox_event WHERE organization_id=$1 AND event_type='inventory.operation.reversed' AND payload->>'operationId'=$2::text) AS reversal_outbox_count FROM inventory.reservation r JOIN inventory.reservation_line rl ON rl.organization_id=r.organization_id AND rl.reservation_id=r.id WHERE r.organization_id=$1 AND r.id=$3 AND rl.id=$4`, [organizationId, operationId, source!.reservation_id, source!.reservation_line_id])).rows[0];
      const request = { method: 'POST' as const, url: `/api/v2/inventory/operations/${operationId}/reverse`, headers: { ...mutationHeaders, 'x-request-id': randomUUID(), 'idempotency-key': `g4-r8-linked-reversal-${index}-${randomUUID()}`, 'if-match': '"v1"' }, payload: { action: 'REVERSE', reasonCode: 'WRONG_QUANTITY', note: `Reject linked ${testCase.operationType}` } };
      const first = await http.inject(request);
      expect(first.statusCode, `${testCase.operationType}: ${JSON.stringify(first.json())}`).toBe(409);
      expect(first.json()).toMatchObject({ status: 409, code: 'STATE_CONFLICT', retryable: false, meta: { kind: 'STATE_CONFLICT', resourceType: 'INVENTORY_OPERATION', resourceId: operationId, currentState: 'RESERVATION_LINKED_REVERSAL_UNAVAILABLE' } });
      expect(first.headers['idempotent-replay']).toBeUndefined();
      const replay = await http.inject(request);
      expect(replay.statusCode).toBe(409);
      expect(replay.json()).toEqual(first.json());
      expect(replay.headers['idempotent-replay']).toBe('true');
      const keyReuse = await http.inject({ ...request, payload: { ...request.payload, note: `${request.payload.note} changed` } });
      expect(keyReuse.statusCode, `${testCase.operationType}/${testCase.association} key reuse: ${JSON.stringify(keyReuse.json())}`).toBe(409);
      expect(keyReuse.json()).toMatchObject({ status: 409, code: 'IDEMPOTENCY_KEY_REUSED' });
      const after = (await pool.query<{ version: number; active: string; consumed: string; released: string; operation_count: number; movement_count: number; reversal_count: number; reversal_audit_count: number; reversal_outbox_count: number }>(`SELECT r.version,rl.active_quantity::text AS active,rl.consumed_quantity::text AS consumed,rl.released_quantity::text AS released,(SELECT count(*)::int FROM inventory.operation WHERE organization_id=$1 AND id=$2) AS operation_count,(SELECT count(*)::int FROM inventory.movement WHERE organization_id=$1 AND operation_id=$2) AS movement_count,(SELECT count(*)::int FROM inventory.operation WHERE organization_id=$1 AND reversal_of_operation_id=$2) AS reversal_count,(SELECT count(*)::int FROM audit.audit_event WHERE organization_id=$1 AND action='inventory.operation.reversed' AND resource_id=$2) AS reversal_audit_count,(SELECT count(*)::int FROM integration.outbox_event WHERE organization_id=$1 AND event_type='inventory.operation.reversed' AND payload->>'operationId'=$2::text) AS reversal_outbox_count FROM inventory.reservation r JOIN inventory.reservation_line rl ON rl.organization_id=r.organization_id AND rl.reservation_id=r.id WHERE r.organization_id=$1 AND r.id=$3 AND rl.id=$4`, [organizationId, operationId, source!.reservation_id, source!.reservation_line_id])).rows[0];
      expect(after).toEqual(before);
    }
  }, 60000);

  async function seed(database: pg.Pool): Promise<void> {
    await database.query('INSERT INTO org.organization (id, code, name) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING', [organizationId, 'v2-formal', 'V2 Formal']);
    await database.query(`INSERT INTO iam.user_account (id, organization_id, provider, provider_subject, username_normalized, display_name) VALUES ($1,$2,'LOCAL_PASSWORD','v2-subject','v2@example.test','V2 User') ON CONFLICT DO NOTHING`, [actorId, organizationId]);
    await database.query(`INSERT INTO iam.user_account (id, organization_id, provider, provider_subject, username_normalized, display_name) VALUES ($1,$2,'LOCAL_PASSWORD','v2-actor-b-subject','v2-actor-b@example.test','V2 Actor B') ON CONFLICT DO NOTHING`, [actorBId, organizationId]);
    await database.query('INSERT INTO org.business_group (id, organization_id, code, name) VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING', [groupId, organizationId, 'V2-GROUP', 'V2 Group']);
    await database.query('INSERT INTO org.business_group (id, organization_id, code, name) VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING', [otherGroupId, organizationId, 'V2-OTHER-GROUP', 'V2 Other Group']);
    await database.query('INSERT INTO org.membership (id, organization_id, user_id, business_group_id, is_primary) VALUES ($1,$2,$3,$4,true) ON CONFLICT DO NOTHING', ['00000000-0000-4000-8000-000000000705', organizationId, actorId, groupId]);
    await database.query('INSERT INTO org.membership (id, organization_id, user_id, business_group_id, is_primary) VALUES ($1,$2,$3,$4,true) ON CONFLICT DO NOTHING', ['00000000-0000-4000-8000-000000000715', organizationId, actorBId, groupId]);
    await database.query('INSERT INTO iam.user_role_binding (id, organization_id, user_id, role_id) VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING', ['00000000-0000-4000-8000-000000000706', organizationId, actorId, '00000000-0000-4000-8000-000000001001']);
    await database.query('INSERT INTO iam.user_role_binding (id, organization_id, user_id, role_id) VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING', ['00000000-0000-4000-8000-000000000716', organizationId, actorBId, '00000000-0000-4000-8000-000000001001']);
    for (const [id, resourceType] of [['00000000-0000-4000-8000-000000000707', 'ORGANIZATION'], ['00000000-0000-4000-8000-000000000708', 'ORDER'], ['00000000-0000-4000-8000-000000000709', 'FILE'], ['00000000-0000-4000-8000-000000000720', 'INVENTORY'], ['00000000-0000-4000-8000-000000000759', 'CUSTOMER']] as const) {
      await database.query('INSERT INTO iam.user_data_scope (id, organization_id, user_id, resource_type, scope_type) VALUES ($1,$2,$3,$4,\'ALL_ORG\') ON CONFLICT DO NOTHING', [id, organizationId, actorId, resourceType]);
    }
    for (const [id, resourceType] of [['00000000-0000-4000-8000-000000000717', 'ORGANIZATION'], ['00000000-0000-4000-8000-000000000718', 'ORDER'], ['00000000-0000-4000-8000-000000000719', 'FILE'], ['00000000-0000-4000-8000-000000000722', 'INVENTORY']] as const) {
      await database.query('INSERT INTO iam.user_data_scope (id, organization_id, user_id, resource_type, scope_type) VALUES ($1,$2,$3,$4,\'ALL_ORG\') ON CONFLICT DO NOTHING', [id, organizationId, actorBId, resourceType]);
    }
    const scopeUsers = [
      [scopeGroupUserId, 'v2-scope-group-subject', 'v2-scope-group@example.test', 'group', groupId],
      [scopeOtherUserId, 'v2-scope-other-subject', 'v2-scope-other@example.test', 'other', otherGroupId],
      [scopeOwnUserId, 'v2-scope-own-subject', 'v2-scope-own@example.test', 'own', null],
      [scopeEmptyUserId, 'v2-scope-empty-subject', 'v2-scope-empty@example.test', 'empty', null],
      [scopeOrderOtherUserId, 'v2-scope-order-other-subject', 'v2-scope-order-other@example.test', 'order-other', otherGroupId],
    ] as const;
    for (const [userId, subject, username] of scopeUsers) {
      await database.query('INSERT INTO iam.user_account (id, organization_id, provider, provider_subject, username_normalized, display_name) VALUES ($1,$2,\'LOCAL_PASSWORD\',$3,$4,$5) ON CONFLICT DO NOTHING', [userId, organizationId, subject, username, username]);
      await database.query('INSERT INTO iam.user_role_binding (id, organization_id, user_id, role_id) VALUES ($1,$2,$3,\'00000000-0000-4000-8000-000000001001\') ON CONFLICT DO NOTHING', [randomScopeId(userId, 'role'), organizationId, userId]);
    }
    await database.query('INSERT INTO iam.user_account (id, organization_id, provider, provider_subject, username_normalized, display_name) VALUES ($1,$2,\'LOCAL_PASSWORD\',$3,$4,$5) ON CONFLICT DO NOTHING', [permissionlessUserId, organizationId, 'v2-permissionless-subject', 'v2-permissionless@example.test', 'Permissionless User']);
    const scopeDefinitions = [
      [scopeGroupUserId, 'group', 'GROUP_SET', groupId],
      [scopeOtherUserId, 'other', 'GROUP_SET', otherGroupId],
      [scopeOwnUserId, 'own', 'OWN', null],
      [scopeEmptyUserId, 'empty', 'GROUP_SET', null],
      [scopeOrderOtherUserId, 'order-other', 'GROUP_SET', otherGroupId],
    ] as const;
    for (const [userId, key, scopeType, group] of scopeDefinitions) {
      for (const resourceType of ['INVENTORY', 'ORDER'] as const) {
        const effectiveScopeType = key === 'order-other' && resourceType === 'INVENTORY' ? 'ALL_ORG' : scopeType;
        const scopeId = randomScopeId(userId, resourceType);
        await database.query('INSERT INTO iam.user_data_scope (id, organization_id, user_id, resource_type, scope_type) VALUES ($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING', [scopeId, organizationId, userId, resourceType, effectiveScopeType]);
        if (effectiveScopeType === 'GROUP_SET' && group !== null) await database.query('INSERT INTO iam.data_scope_group (scope_id, organization_id, group_id) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING', [scopeId, organizationId, group]);
      }
    }
    await database.query('INSERT INTO iam.user_data_scope (id, organization_id, user_id, resource_type, scope_type) VALUES ($1,$2,$3,\'FILE\',\'OWN\') ON CONFLICT DO NOTHING', [randomScopeId(scopeOwnUserId, 'FILE'), organizationId, scopeOwnUserId]);
    await database.query('INSERT INTO crm.customer (id, organization_id, name, owner_user_id, business_group_id) VALUES ($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING', [customerId, organizationId, 'V2 Customer', actorId, groupId]);
    await database.query(`INSERT INTO files.file_object (id, organization_id, created_by, business_group_id, object_key, original_name, declared_content_type, declared_size_bytes, status, metadata) VALUES ($1,$2,$3,$4,$5,'v2-image.png','image/png',12,'AVAILABLE','{}'::jsonb) ON CONFLICT DO NOTHING`, [imageFileId, organizationId, actorId, groupId, `v2-formal-image-object-key-${imageFileId}`]);
    await database.query(`INSERT INTO files.file_object (id, organization_id, created_by, business_group_id, object_key, original_name, declared_content_type, declared_size_bytes, status, metadata) VALUES ($1,$2,$3,$4,$5,'v2-replacement-image.png','image/png',12,'AVAILABLE','{}'::jsonb) ON CONFLICT DO NOTHING`, [replacementImageFileId, organizationId, actorId, groupId, `v2-formal-replacement-image-object-key-${replacementImageFileId}`]);
    await database.query(`INSERT INTO files.file_object (id, organization_id, created_by, business_group_id, object_key, original_name, declared_content_type, declared_size_bytes, status, metadata) VALUES ($1,$2,$3,$4,$5,'v2-not-ready-image.png','image/png',12,'SCANNING','{}'::jsonb) ON CONFLICT DO NOTHING`, [notReadyFileId, organizationId, actorId, groupId, `v2-formal-not-ready-image-object-key-${notReadyFileId}`]);
  }
});

function randomScopeId(userId: string, suffix: string): string {
  const code = suffix === 'role' ? '0' : suffix === 'INVENTORY' ? '1' : suffix === 'ORDER' ? '2' : '3';
  return `00000000-0000-4000-8000-${userId.replaceAll('-', '').slice(-8)}${code}000`;
}

function cookieFrom(value: string | string[] | undefined): string {
  const cookie = Array.isArray(value) ? value[0] : value;
  if (cookie === undefined) throw new Error('Expected a session cookie');
  return cookie.split(';', 1)[0] as string;
}

async function waitForPostgresLockWait(database: pg.Pool, minimum: number, queryFragment: string): Promise<void> {
  for (let attempt = 0; attempt < 500; attempt += 1) {
    const count = (await database.query<{ count: number }>(`SELECT count(*)::int AS count
      FROM pg_stat_activity
      WHERE pid <> pg_backend_pid()
        AND datname = current_database()
        AND state = 'active'
        AND wait_event_type = 'Lock'
        AND query ILIKE $1`, [`%${queryFragment}%`])).rows[0]?.count ?? 0;
    if (count >= minimum) return;
    await sleep(10);
  }
  const activity = await database.query<{ pid: number; state: string; wait_event_type: string | null; wait_event: string | null; query: string }>(`SELECT pid,state,wait_event_type,wait_event,left(query,240) AS query
    FROM pg_stat_activity
    WHERE pid <> pg_backend_pid() AND datname = current_database() AND state <> 'idle' ORDER BY pid`);
  throw new Error(`Timed out waiting for ${minimum} PostgreSQL lock wait(s) containing ${queryFragment}: ${JSON.stringify(activity.rows)}`);
}
