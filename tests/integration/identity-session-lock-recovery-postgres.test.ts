import 'reflect-metadata';
import { readFile } from 'node:fs/promises';
import pg from 'pg';
import type { FastifyInstance } from 'fastify';
import { createApp } from '../../apps/api/src/main.js';
import { ControlledAuthenticationProvider, hashControlledPassword } from '../../apps/api/src/modules/identity/application/controlled-authentication.provider.js';
import { hashToken, SessionService } from '../../apps/api/src/modules/identity/application/session.service.js';
import { PostgresIdentityStore } from '../../apps/api/src/modules/identity/infrastructure/postgres-identity.store.js';

const databaseUrl = process.env.DATABASE_URL;
const isolated = process.env.INTEGRATION_ISOLATED_DATABASE;

describe.skipIf(databaseUrl === undefined || isolated === undefined)('Identity session lock recovery HTTP and PostgreSQL boundary', () => {
  it('returns retryable status lookup during a session lock conflict and resolves the same key after release', async () => {
    if (databaseUrl === undefined || isolated === undefined) return;
    const pool = new pg.Pool({ connectionString: databaseUrl, max: 6 });
    const setup = await pool.connect();
    const blocker = await pool.connect();
    const migrations = [
      '001_foundation.sql', '002_identity_authorization.sql', '003_files.sql',
      '004_crm_catalog_orders.sql', '005_catalog_orders_v2_expand.sql', '006_catalog_orders_v2_dual_version.sql',
      '007_inventory_receivables.sql', '008_inventory_receivables_integrity.sql', '009_inventory_receivables_hardening.sql',
      '010_inventory_receivables_facts.sql', '011_inventory_service_principal_actor.sql', '012_inventory_service_principal_actor_hardening.sql',
      '013_inventory_lifecycle_observability.sql', '014_inventory_lifecycle_observability_hardening.sql',
      '015_inventory_lifecycle_observability_delivery_fencing.sql', '016_inventory_lifecycle_observability_delivery_attempts.sql',
      '017_documents_operations_expand.sql', '018_documents_operations_integrity.sql', '019_tasks_comment_permission_and_length.sql',
    ];
    const organizationId = '00000000-0000-4000-8000-000000000761';
    const userId = '00000000-0000-4000-8000-000000000762';
    let setupTransactionOpen = false;
    let blockerTransactionOpen = false;
    let app: Awaited<ReturnType<typeof createApp>> | undefined;

    try {
      await setup.query('BEGIN');
      setupTransactionOpen = true;
      for (const migration of migrations) {
        await setup.query(await readFile(new URL(`../../packages/database/migrations/${migration}`, import.meta.url), 'utf8'));
      }
      await setup.query('INSERT INTO org.organization (id, code, name) VALUES ($1, $2, $3)', [organizationId, 'session-lock-http', 'Session lock HTTP']);
      await setup.query(
        `INSERT INTO iam.user_account (id, organization_id, provider, provider_subject, username_normalized, display_name)
         VALUES ($1, $2, 'LOCAL_PASSWORD', 'session-lock-http', 'session-lock-http@example.test', 'Session lock HTTP')`,
        [userId, organizationId],
      );
      await setup.query('COMMIT');
      setupTransactionOpen = false;

      app = await createApp({
        config: { nodeEnv: 'test', databaseUrl, sessionSecret: 's'.repeat(32), v2CursorSecret: 'v'.repeat(32) },
        authenticationProvider: new ControlledAuthenticationProvider([{
          username: 'session-lock-http@example.test',
          subject: 'session-lock-http',
          passwordHash: hashControlledPassword('synthetic-password'),
        }]),
        localBusinessContract: 'JOYHO40_LOCAL',
      });
      await app.init();
      const http = app.getHttpAdapter().getInstance() as FastifyInstance;
      const session = await app.get(SessionService).createSession({ provider: 'LOCAL_PASSWORD', username: 'session-lock-http@example.test', password: 'synthetic-password' });
      const headers = {
        cookie: `session_id=${session.sessionToken}`,
        'idempotency-key': 'delivery-exception-session-lock-recovery',
        'x-command-operation': 'reportDeliveryExceptionV2',
      };

      await blocker.query('BEGIN');
      blockerTransactionOpen = true;
      await blocker.query('SELECT id FROM org.organization WHERE id=$1 FOR UPDATE', [organizationId]);
      const lockAcquiredAt = Date.now();
      const startedAt = Date.now();
      let statusReturnedAt = 0;
      let lockReleasedAt = 0;
      const unavailablePromise = http.inject({ method: 'GET', url: '/api/v2/commands/status', headers }).then((response) => {
        statusReturnedAt = Date.now();
        return response;
      });
      const ordinarySessionReadStartedAt = Date.now();
      let ordinarySessionReadReturnedAt = 0;
      const ordinarySessionReadPromise = http.inject({
        method: 'GET',
        url: '/api/v1/auth/sessions/current',
        headers: { cookie: `session_id=${session.sessionToken}` },
      }).then((response) => {
        ordinarySessionReadReturnedAt = Date.now();
        return response;
      });
      const releaseLock = new Promise<void>((resolve) => {
        setTimeout(() => {
          void blocker.query('COMMIT').then(() => {
            blockerTransactionOpen = false;
            lockReleasedAt = Date.now();
            resolve();
          });
        }, 850);
      });
      const unavailable = await unavailablePromise;
      expect(statusReturnedAt - startedAt).toBeLessThan(3000);
      expect(unavailable.statusCode).toBe(503);
      expect(unavailable.json()).toMatchObject({ status: 503, code: 'DEPENDENCY_UNAVAILABLE', retryable: true });
      expect(unavailable.json()).not.toHaveProperty('meta');
      expect(unavailable.body).not.toContain('delivery-exception-session-lock-recovery');
      expect(unavailable.body).not.toContain('lock timeout');
      expect(unavailable.headers['content-location']).toBe('/api/v2/commands/status');
      expect(unavailable.headers['retry-after']).toBe('1');
      expect(unavailable.headers['cache-control']).toBe('no-store');

      await releaseLock;
      const ordinarySessionRead = await ordinarySessionReadPromise;
      expect(statusReturnedAt).toBeLessThan(lockReleasedAt);
      expect(lockReleasedAt - lockAcquiredAt).toBeGreaterThanOrEqual(500);
      expect(ordinarySessionReadStartedAt).toBeLessThan(lockReleasedAt);
      expect(ordinarySessionReadReturnedAt).toBeGreaterThanOrEqual(lockReleasedAt);
      expect(ordinarySessionRead.statusCode, ordinarySessionRead.body).toBe(200);

      const recovered = await http.inject({ method: 'GET', url: '/api/v2/commands/status', headers });
      expect(recovered.statusCode, recovered.body).toBe(404);
      expect(recovered.json()).toMatchObject({ status: 404, code: 'COMMAND_NOT_FOUND', retryable: false });

      const identityLocks = [
        ['SELECT id FROM iam.user_account WHERE id=$1 FOR UPDATE', userId],
        ['SELECT id FROM iam.session WHERE user_id=$1 FOR UPDATE', userId],
      ] as const;
      for (const [lockSql, lockId] of identityLocks) {
        await blocker.query('BEGIN');
        blockerTransactionOpen = true;
        await blocker.query(lockSql, [lockId]);
        const contended = await http.inject({ method: 'GET', url: '/api/v2/commands/status', headers });
        expect(contended.statusCode).toBe(503);
        expect(contended.headers['content-location']).toBe('/api/v2/commands/status');
        await blocker.query('COMMIT');
        blockerTransactionOpen = false;
        const released = await http.inject({ method: 'GET', url: '/api/v2/commands/status', headers });
        expect(released.statusCode).toBe(404);
        expect(released.json()).toMatchObject({ code: 'COMMAND_NOT_FOUND', status: 404 });
      }

      const recoverySession = await app.get(SessionService).createSession({ provider: 'LOCAL_PASSWORD', username: 'session-lock-http@example.test', password: 'synthetic-password' });
      const identityStore = new PostgresIdentityStore(pool);
      await blocker.query('BEGIN');
      blockerTransactionOpen = true;
      await blocker.query('SELECT id FROM iam.session WHERE token_hash=decode($1, \'hex\') FOR UPDATE', [hashToken(recoverySession.sessionToken)]);
      const releaseSessionLock = new Promise<void>((resolve) => {
        setTimeout(() => {
          void blocker.query('COMMIT').then(() => {
            blockerTransactionOpen = false;
            resolve();
          });
        }, 1500);
      });
      const revokeStartedAt = Date.now();
      await expect(identityStore.revokeSessionForInvalidSnapshot(hashToken(recoverySession.sessionToken))).rejects.toMatchObject({ code: '55P03' });
      expect(Date.now() - revokeStartedAt).toBeLessThan(1200);
      await releaseSessionLock;
      await identityStore.revokeSessionForInvalidSnapshot(hashToken(recoverySession.sessionToken));
      const revokedAfterRelease = await pool.query<{ revoked: boolean }>(
        'SELECT revoked_at IS NOT NULL AS revoked FROM iam.session WHERE token_hash=decode($1, \'hex\')',
        [hashToken(recoverySession.sessionToken)],
      );
      expect(revokedAfterRelease.rows[0]?.revoked).toBe(true);

      const logoutSession = await app.get(SessionService).createSession({ provider: 'LOCAL_PASSWORD', username: 'session-lock-http@example.test', password: 'synthetic-password' });
      const logoutHeaders = { cookie: `session_id=${logoutSession.sessionToken}`, 'x-csrf-token': logoutSession.document.csrfToken };
      const logout = await http.inject({ method: 'DELETE', url: '/api/v1/auth/sessions/current', headers: logoutHeaders });
      expect(logout.statusCode, logout.body).toBe(204);
      expect(logout.headers['set-cookie']).toMatch(/Expires=Thu, 01 Jan 1970 00:00:00 GMT/);
      const loggedOut = await http.inject({ method: 'GET', url: '/api/v2/commands/status', headers: { ...headers, cookie: logoutHeaders.cookie } });
      expect(loggedOut.statusCode).toBe(401);
      const logoutRevocation = await pool.query<{ revoked: boolean }>(
        'SELECT revoked_at IS NOT NULL AS revoked FROM iam.session WHERE token_hash=decode($1, \'hex\')',
        [hashToken(logoutSession.sessionToken)],
      );
      expect(logoutRevocation.rows[0]?.revoked).toBe(true);

      const contendedLogoutSession = await app.get(SessionService).createSession({ provider: 'LOCAL_PASSWORD', username: 'session-lock-http@example.test', password: 'synthetic-password' });
      await blocker.query('BEGIN');
      blockerTransactionOpen = true;
      await blocker.query('SELECT id FROM iam.session WHERE token_hash=decode($1, \'hex\') FOR SHARE', [hashToken(contendedLogoutSession.sessionToken)]);
      const releaseLogoutLock = new Promise<void>((resolve) => {
        setTimeout(() => {
          void blocker.query('COMMIT').then(() => {
            blockerTransactionOpen = false;
            resolve();
          });
        }, 850);
      });
      const logoutStartedAt = Date.now();
      const contendedLogout = await http.inject({
        method: 'DELETE',
        url: '/api/v1/auth/sessions/current',
        headers: { cookie: `session_id=${contendedLogoutSession.sessionToken}`, 'x-csrf-token': contendedLogoutSession.document.csrfToken },
      });
      await releaseLogoutLock;
      expect(Date.now() - logoutStartedAt).toBeGreaterThanOrEqual(700);
      expect(contendedLogout.statusCode, contendedLogout.body).toBe(204);
      expect(contendedLogout.headers['set-cookie']).toMatch(/Expires=Thu, 01 Jan 1970 00:00:00 GMT/);
      const contendedRevocation = await pool.query<{ revoked: boolean }>(
        'SELECT revoked_at IS NOT NULL AS revoked FROM iam.session WHERE token_hash=decode($1, \'hex\')',
        [hashToken(contendedLogoutSession.sessionToken)],
      );
      expect(contendedRevocation.rows[0]?.revoked).toBe(true);
      const deniedAfterLogout = await http.inject({
        method: 'GET',
        url: '/api/v2/commands/status',
        headers: { ...headers, cookie: `session_id=${contendedLogoutSession.sessionToken}` },
      });
      expect(deniedAfterLogout.statusCode).toBe(401);

      await blocker.query('BEGIN');
      blockerTransactionOpen = true;
      await blocker.query("UPDATE org.organization SET status='DISABLED' WHERE id=$1", [organizationId]);
      const stateChangeWait = await http.inject({ method: 'GET', url: '/api/v2/commands/status', headers });
      expect(stateChangeWait.statusCode).toBe(503);
      await blocker.query('COMMIT');
      blockerTransactionOpen = false;
      const invalidated = await http.inject({ method: 'GET', url: '/api/v2/commands/status', headers });
      expect(invalidated.statusCode).toBe(401);
      expect(invalidated.json()).toMatchObject({ status: 401, code: 'SESSION_EXPIRED', retryable: false });

      const expired = await http.inject({
        method: 'GET',
        url: '/api/v2/commands/status',
        headers: { ...headers, cookie: 'session_id=not-a-session' },
      });
      expect(expired.statusCode).toBe(401);
      expect(expired.json()).toMatchObject({ status: 401, code: 'SESSION_EXPIRED', retryable: false });

      const rows = await pool.query<{ revoked_at: Date | null }>(
        'SELECT revoked_at FROM iam.session WHERE token_hash=decode($1, \'hex\')',
        [hashToken(session.sessionToken)],
      );
      expect(rows.rows).toHaveLength(1);
      expect(rows.rows[0]?.revoked_at).not.toBeNull();
    } finally {
      if (app !== undefined) await app.close();
      if (blockerTransactionOpen) await blocker.query('ROLLBACK').catch(() => undefined);
      if (setupTransactionOpen) await setup.query('ROLLBACK').catch(() => undefined);
      setup.release();
      blocker.release();
      await pool.end();
    }
  });
});
