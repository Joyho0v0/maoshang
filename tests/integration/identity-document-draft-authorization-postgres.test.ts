import { createHash, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import pg from 'pg';
import type { PoolClient } from 'pg';
import { describe, expect, it } from 'vitest';
import { CsrfService } from '../../apps/api/src/modules/auth/csrf/csrf.service.js';
import { AuthorizationDeniedError } from '../../apps/api/src/modules/identity/domain/authz.js';
import {
  SessionExpiredError,
  SessionService,
  type AuthenticationProvider,
} from '../../apps/api/src/modules/identity/application/session.service.js';
import type { DocumentDraftAuthorizationBinding, DocumentDraftAuthorizationRequest } from '../../apps/api/src/modules/identity/application/types.js';
import { PostgresIdentityStore } from '../../apps/api/src/modules/identity/infrastructure/postgres-identity.store.js';

const approvedRun = process.env.JOYHO_166_PRIVATE_PG_ATTEMPT === '1';
const expectedDatabase = 'joyho166_identity_draft_authz';
const organizationId = '00000000-0000-4000-8000-000000000201';
const subjects = [
  { id: '00000000-0000-4000-8000-000000000211', role: 'SUPER_ADMIN', scope: true },
  { id: '00000000-0000-4000-8000-000000000212', role: 'SUPER_ADMIN', scope: true },
  { id: '00000000-0000-4000-8000-000000000213', role: 'GROUP_LEADER', scope: true },
  { id: '00000000-0000-4000-8000-000000000214', role: 'SUPER_ADMIN', scope: false },
  { id: '00000000-0000-4000-8000-000000000215', role: 'SUPER_ADMIN', scope: true },
  { id: '00000000-0000-4000-8000-000000000216', role: 'SUPER_ADMIN', scope: true },
  { id: '00000000-0000-4000-8000-000000000217', role: 'SUPER_ADMIN', scope: true },
  { id: '00000000-0000-4000-8000-000000000218', role: 'SUPER_ADMIN', scope: true },
  { id: '00000000-0000-4000-8000-000000000219', role: 'SUPER_ADMIN', scope: true },
  { id: '00000000-0000-4000-8000-000000000220', role: 'SUPER_ADMIN', scope: true },
] as const;

interface DraftSubject {
  id: string;
  requestId: string;
  request: DocumentDraftAuthorizationRequest;
  binding: DocumentDraftAuthorizationBinding;
  service: SessionService;
}

describe('Identity Documents draft authorization on PostgreSQL', () => {
  it.skipIf(!approvedRun)('serializes grant changes with the caller transaction and rejects stale or expired authorization', async () => {
    const databaseUrl = process.env.DATABASE_URL;
    const isolatedDatabase = process.env.INTEGRATION_ISOLATED_DATABASE;
    if (databaseUrl === undefined || isolatedDatabase !== expectedDatabase) {
      throw new Error('JOYHO-166 PostgreSQL verification requires its named task-private database.');
    }
    const target = new URL(databaseUrl);
    if (!['127.0.0.1', 'localhost', '[::1]'].includes(target.hostname) || decodeURIComponent(target.pathname.slice(1)) !== expectedDatabase) {
      throw new Error('JOYHO-166 PostgreSQL verification refuses any database outside its approved loopback target.');
    }

    const pool = new pg.Pool({ connectionString: databaseUrl, max: 2, application_name: 'joyho-166-identity-draft-authz' });
    let setup = await pool.connect();
    const downIdentity = await readFile(new URL('../../packages/database/migrations/002_identity_authorization.down.sql', import.meta.url), 'utf8');
    const downFoundation = await readFile(new URL('../../packages/database/migrations/001_foundation.down.sql', import.meta.url), 'utf8');
    const foundation = await readFile(new URL('../../packages/database/migrations/001_foundation.sql', import.meta.url), 'utf8');
    const identity = await readFile(new URL('../../packages/database/migrations/002_identity_authorization.sql', import.meta.url), 'utf8');
    let transactionOpen = false;
    let bootstrapped = false;
    let setupReleased = false;
    let protectedClient: PoolClient | undefined;
    let competingClient: PoolClient | undefined;
    let protectedTransactionOpen = false;
    let competingTransactionOpen = false;
    let pendingMutation: Promise<void> | undefined;
    let pendingSessionRead: Promise<unknown> | undefined;
    let pendingIdentityAuthorization: Promise<unknown> | undefined;
    let pendingResourceLock: Promise<unknown> | undefined;
    let readerPool: pg.Pool | undefined;
    let teardownError: unknown;

    try {
      const identityCheck = await setup.query<{ database_name: string; server_version: string }>(
        'SELECT current_database() AS database_name, current_setting(\'server_version\') AS server_version',
      );
      if (identityCheck.rows[0]?.database_name !== expectedDatabase || !identityCheck.rows[0].server_version.startsWith('16.15')) {
        throw new Error('JOYHO-166 requires the approved PostgreSQL 16.15 task-private instance.');
      }

      await setup.query('BEGIN');
      transactionOpen = true;
      await setup.query(foundation);
      await setup.query(identity);
      await setup.query("INSERT INTO org.organization (id, code, name) VALUES ($1, 'joyho166-test', 'JOYHO-166 test organization')", [organizationId]);
      await setup.query(
        `INSERT INTO iam.permission (id, code, description, is_system)
         VALUES ('00000000-0000-4000-8000-000000002023', 'document.update', 'Update document drafts', true)`,
      );
      await setup.query(
        `INSERT INTO iam.role_permission (role_id, permission_id)
         VALUES ('00000000-0000-4000-8000-000000001001', '00000000-0000-4000-8000-000000002023')`,
      );
      await setup.query(
        `CREATE TABLE public.joyho166_identity_draft_probe (
           id uuid PRIMARY KEY,
           organization_id uuid NOT NULL,
           actor_user_id uuid NOT NULL,
           writes integer NOT NULL DEFAULT 0
         )`,
      );
      for (const subject of subjects) {
        await setup.query(
          `INSERT INTO iam.user_account
             (id, organization_id, provider, provider_subject, username_normalized, display_name)
           VALUES ($1, $2, 'LOCAL_PASSWORD', $3, $4, $4)`,
          [subject.id, organizationId, subject.id, `user-${subject.id.slice(-3)}@example.test`],
        );
        await setup.query(
          `INSERT INTO iam.user_role_binding (id, organization_id, user_id, role_id)
           VALUES ($1, $2, $3, $4)`,
          [randomUUID(), organizationId, subject.id, subject.role === 'SUPER_ADMIN' ? '00000000-0000-4000-8000-000000001001' : '00000000-0000-4000-8000-000000001002'],
        );
        if (subject.scope) {
          await setup.query(
            `INSERT INTO iam.user_data_scope (id, organization_id, user_id, resource_type, scope_type)
             VALUES ($1, $2, $3, 'DOCUMENT', 'ALL_ORG')`,
            [randomUUID(), organizationId, subject.id],
          );
        }
        await setup.query(
          'INSERT INTO public.joyho166_identity_draft_probe (id, organization_id, actor_user_id) VALUES ($1, $2, $3)',
          [randomUUID(), organizationId, subject.id],
        );
      }
      await setup.query('COMMIT');
      transactionOpen = false;
      bootstrapped = true;

      const store = new PostgresIdentityStore(pool);
      const prepared = new Map<string, DraftSubject>();
      for (const subject of subjects) {
        const username = `user-${subject.id.slice(-3)}@example.test`;
        const token = `joyho166-session-${subject.id}`;
        const requestId = randomUUID();
        const provider: AuthenticationProvider = {
          authenticate: async () => ({ subject: subject.id, username }),
        };
        const sessions = new SessionService(store, provider, new CsrfService(), () => token);
        const created = await sessions.createSession({ provider: 'LOCAL_PASSWORD', username, password: 'synthetic-only' }, requestId);
        const document = await sessions.getCurrentSession(created.sessionToken, requestId);
        const request: DocumentDraftAuthorizationRequest = {
          method: 'PATCH',
          url: '/api/v2/documents/00000000-0000-4000-8000-000000000299',
          headers: { 'x-request-id': requestId },
          cookies: { session_id: created.sessionToken },
          session: document,
          user: {
            userId: document.user.id,
            organizationId: document.organizationId,
            status: document.user.data.status,
            permissions: new Set(document.capabilities),
            scopes: new Map(document.scopeSummary.grants.map((grant) => [grant.resourceType, grant])),
            authzVersion: document.authzVersion,
            sessionEpoch: document.sessionEpoch,
          },
        };
        prepared.set(subject.id, {
          id: subject.id,
          requestId,
          request,
          binding: sessions.bindDocumentDraftAuthorizationRequest(request, requestId),
          service: sessions,
        });
      }
      const sessionsFor = (id: string): SessionService => {
        return preparedFor(id).service;
      };
      const preparedFor = (id: string): DraftSubject => {
        const value = prepared.get(id);
        if (value === undefined) throw new Error('Synthetic Documents binding was not prepared.');
        return value;
      };

      setup.release();
      setupReleased = true;

      protectedClient = await pool.connect();
      competingClient = await pool.connect();

      const noBindingSubject = preparedFor(subjects[0].id);
      await protectedClient.query('BEGIN');
      protectedTransactionOpen = true;
      await expect(sessionsFor(noBindingSubject.id).protectDocumentDraftAuthorization(
        protectedClient,
        {} as DocumentDraftAuthorizationBinding,
        noBindingSubject.request,
        noBindingSubject.requestId,
      )).rejects.toBeInstanceOf(SessionExpiredError);
      await protectedClient.query('ROLLBACK');
      protectedTransactionOpen = false;

      const crossRequestSubject = preparedFor(subjects[0].id);
      const copiedRequest = { ...crossRequestSubject.request };
      await protectedClient.query('BEGIN');
      protectedTransactionOpen = true;
      await expect(sessionsFor(crossRequestSubject.id).protectDocumentDraftAuthorization(
        protectedClient,
        crossRequestSubject.binding,
        copiedRequest,
        crossRequestSubject.requestId,
      )).rejects.toBeInstanceOf(SessionExpiredError);
      await protectedClient.query('ROLLBACK');
      protectedTransactionOpen = false;

      // Exercise the real account-first role writer while findSession is
      // waiting on that account after taking its organization lock. The
      // inserted role grant's foreign key also needs the organization row.
      const roleWriteReader = preparedFor(subjects[8].id);
      const roleWriteToken = roleWriteReader.request.cookies?.session_id;
      if (typeof roleWriteToken !== 'string') throw new Error('The synthetic role-write session token is missing.');
      protectedClient.release();
      protectedClient = undefined;
      const readerApplicationName = 'joyho166-session-read-role-fk-regression';
      readerPool = new pg.Pool({ connectionString: databaseUrl, max: 1, application_name: readerApplicationName });
      await competingClient.query('BEGIN');
      competingTransactionOpen = true;
      await competingClient.query("SET LOCAL lock_timeout = '1500ms'");
      await competingClient.query(
        'SELECT id FROM iam.user_account WHERE organization_id = $1 AND id = $2 FOR UPDATE',
        [organizationId, roleWriteReader.id],
      );
      const roleWriterTransaction = await transactionIdentity(competingClient);
      const readerStore = new PostgresIdentityStore(readerPool);
      const sessionRead = readerStore.findSession(createHash('sha256').update(roleWriteToken, 'utf8').digest('hex'));
      pendingSessionRead = sessionRead;
      const sessionReadWait = await waitForApplicationBlocker(
        competingClient,
        readerApplicationName,
        roleWriterTransaction.pid,
      );
      expect(sessionReadWait?.blockingPids).toContain(roleWriterTransaction.pid);
      if (sessionReadWait === undefined) throw new Error('The session reader did not wait on the expected account-lock holder.');
      console.info(JSON.stringify({
        event: 'session-read.role-write-wait',
        attemptId: process.env.JOYHO_166_PG_ATTEMPT_ID,
        readerPid: sessionReadWait.pid,
        roleWriter: roleWriterTransaction,
        blockingPids: sessionReadWait.blockingPids,
        waitEventType: sessionReadWait.waitEventType,
      }));
      const updatedRoles = await store.replaceRoleBindings({
        organizationId,
        targetUserId: roleWriteReader.id,
        actorUserId: roleWriteReader.id,
        roles: ['GROUP_LEADER'],
        expectedVersion: 1,
        audit: {
          organizationId,
          actorUserId: roleWriteReader.id,
          action: 'identity.role.grant',
          resourceType: 'USER',
          resourceId: roleWriteReader.id,
          outcome: 'SUCCEEDED',
          requestId: randomUUID(),
        },
        client: competingClient,
      });
      expect(updatedRoles.roles).toContain('GROUP_LEADER');
      await competingClient.query('COMMIT');
      competingTransactionOpen = false;
      const refreshedSession = await sessionRead;
      pendingSessionRead = undefined;
      expect(refreshedSession?.user.roles).toContain('GROUP_LEADER');
      console.info(JSON.stringify({
        event: 'session-read.real-role-binding-write-committed',
        subject: roleWriteReader.id,
        readerPid: sessionReadWait.pid,
        roleWriter: roleWriterTransaction,
        role: 'GROUP_LEADER',
        writePath: 'PostgresIdentityStore.replaceRoleBindings',
      }));
      await readerPool.end();
      readerPool = undefined;
      protectedClient = await pool.connect();

      const noPermission = preparedFor(subjects[2].id);
      await protectedClient.query('BEGIN');
      protectedTransactionOpen = true;
      await expect(sessionsFor(noPermission.id).protectDocumentDraftAuthorization(
        protectedClient,
        noPermission.binding,
        noPermission.request,
        noPermission.requestId,
      )).rejects.toBeInstanceOf(AuthorizationDeniedError);
      await protectedClient.query('ROLLBACK');
      protectedTransactionOpen = false;

      const noScope = preparedFor(subjects[3].id);
      await protectedClient.query('BEGIN');
      protectedTransactionOpen = true;
      await expect(sessionsFor(noScope.id).protectDocumentDraftAuthorization(
        protectedClient,
        noScope.binding,
        noScope.request,
        noScope.requestId,
      )).rejects.toBeInstanceOf(AuthorizationDeniedError);
      await protectedClient.query('ROLLBACK');
      protectedTransactionOpen = false;

      const first = preparedFor(subjects[0].id);
      const beforeFirst = await probeSummary(protectedClient);
      await protectedClient.query('BEGIN');
      protectedTransactionOpen = true;
      const firstTransaction = await transactionIdentity(protectedClient);
      const firstService = sessionsFor(first.id);
      const authorized = await firstService.protectDocumentDraftAuthorization(protectedClient, first.binding, first.request, first.requestId);
      expect(authorized.documentScope).toEqual({ resourceType: 'DOCUMENT', scopeType: 'ALL_ORG', groupIds: [] });
      console.info(JSON.stringify({ event: 'protect-first.grants', attemptId: process.env.JOYHO_166_PG_ATTEMPT_ID, actor: first.id, transaction: firstTransaction, permission: 'document.update', scope: authorized.documentScope }));
      await authorized.recheckSessionExpiry();
      await protectedClient.query('SELECT actor_user_id FROM public.joyho166_identity_draft_probe WHERE actor_user_id = $1 FOR UPDATE', [first.id]);

      await competingClient.query('BEGIN');
      competingTransactionOpen = true;
      const competingTransaction = await transactionIdentity(competingClient);
      const competingPid = competingTransaction.pid;
      if (competingPid === undefined) throw new Error('Could not identify the competing PostgreSQL connection.');
      console.info(JSON.stringify({ event: 'protect-first.transactions-open', protected: firstTransaction, revoker: competingTransaction, subject: first.id }));
      pendingMutation = (async () => {
        await competingClient?.query(
          'SELECT id FROM iam.user_account WHERE organization_id = $1 AND id = $2 FOR UPDATE',
          [organizationId, first.id],
        );
        await competingClient?.query(
          'UPDATE iam.user_role_binding SET valid_to = clock_timestamp() WHERE organization_id = $1 AND user_id = $2 AND valid_to IS NULL',
          [organizationId, first.id],
        );
        await competingClient?.query('DELETE FROM iam.user_data_scope WHERE organization_id = $1 AND user_id = $2', [organizationId, first.id]);
        await competingClient?.query(
          `UPDATE iam.user_account
              SET version = version + 1, authz_version = authz_version + 1,
                  session_epoch = session_epoch + 1
            WHERE organization_id = $1 AND id = $2`,
          [organizationId, first.id],
        );
        await competingClient?.query('COMMIT');
        competingTransactionOpen = false;
      })();
      const lateRevocationWait = await waitForBlockingPid(protectedClient, competingPid, firstTransaction.pid);
      expect(lateRevocationWait?.blockingPids).toContain(firstTransaction.pid);
      console.info(JSON.stringify({
        event: 'protect-first.revocation-waiting',
        subject: first.id,
        waitedOn: 'iam.user_account FOR UPDATE',
        revokerPid: competingPid,
        blockingPids: lateRevocationWait?.blockingPids,
        waitEventType: lateRevocationWait?.waitEventType,
      }));
      await protectedClient.query('UPDATE public.joyho166_identity_draft_probe SET writes = writes + 1 WHERE actor_user_id = $1', [first.id]);
      await protectedClient.query('COMMIT');
      protectedTransactionOpen = false;
      console.info(JSON.stringify({ event: 'protect-first.protected-commit', subject: first.id, probe: await probeSummary(protectedClient) }));
      await pendingMutation;
      const afterFirst = await probeSummary(protectedClient);
      expect(afterFirst.rowCount).toBe(beforeFirst.rowCount);
      expect(afterFirst.writeCount).toBe(beforeFirst.writeCount + 1);
      expect(afterFirst.sha256).not.toBe(beforeFirst.sha256);
      console.info(JSON.stringify({ event: 'protect-first.revocation-commit', subject: first.id, probeBefore: beforeFirst, probeAfter: afterFirst }));

      const revokeFirst = preparedFor(subjects[1].id);
      const beforeRevokeFirst = await probeSummary(protectedClient);
      await competingClient.query('BEGIN');
      competingTransactionOpen = true;
      const revokeFirstTransaction = await transactionIdentity(competingClient);
      await competingClient.query('SELECT id FROM iam.user_account WHERE organization_id = $1 AND id = $2 FOR UPDATE', [organizationId, revokeFirst.id]);
      await competingClient.query(
        'UPDATE iam.user_role_binding SET valid_to = clock_timestamp() WHERE organization_id = $1 AND user_id = $2 AND valid_to IS NULL',
        [organizationId, revokeFirst.id],
      );
      await competingClient.query('DELETE FROM iam.user_data_scope WHERE organization_id = $1 AND user_id = $2', [organizationId, revokeFirst.id]);
      await competingClient.query(
        `UPDATE iam.user_account
            SET version = version + 1, authz_version = authz_version + 1,
                session_epoch = session_epoch + 1
          WHERE organization_id = $1 AND id = $2`,
        [organizationId, revokeFirst.id],
      );
      await competingClient.query('COMMIT');
      competingTransactionOpen = false;
      console.info(JSON.stringify({ event: 'revoke-first.revocation-commit', subject: revokeFirst.id, transaction: revokeFirstTransaction, probe: beforeRevokeFirst }));
      await protectedClient.query('BEGIN');
      protectedTransactionOpen = true;
      await expect(sessionsFor(revokeFirst.id).protectDocumentDraftAuthorization(
        protectedClient,
        revokeFirst.binding,
        revokeFirst.request,
        revokeFirst.requestId,
      )).rejects.toBeInstanceOf(SessionExpiredError);
      await protectedClient.query('ROLLBACK');
      protectedTransactionOpen = false;
      const afterRevokeFirst = await probeSummary(protectedClient);
      expect(afterRevokeFirst).toEqual(beforeRevokeFirst);
      console.info(JSON.stringify({ event: 'revoke-first.denied-before-write', subject: revokeFirst.id, probeBefore: beforeRevokeFirst, probeAfter: afterRevokeFirst }));

      const identityExpired = preparedFor(subjects[9].id);
      const identityExpiryUpdate = await competingClient.query<{ expires_at: Date }>(
        "UPDATE iam.session SET expires_at = clock_timestamp() + interval '1800 milliseconds' WHERE organization_id = $1 AND user_id = $2 RETURNING expires_at",
        [organizationId, identityExpired.id],
      );
      const identityExpiresAt = identityExpiryUpdate.rows[0]?.expires_at;
      if (identityExpiresAt === undefined) throw new Error('Could not prepare the Identity-lock expiry case.');
      const beforeIdentityExpiryWait = await probeSummary(protectedClient);
      await competingClient.query('BEGIN');
      competingTransactionOpen = true;
      await competingClient.query(
        'SELECT id FROM iam.session WHERE organization_id = $1 AND user_id = $2 FOR UPDATE',
        [organizationId, identityExpired.id],
      );
      const identityLockHolder = await transactionIdentity(competingClient);
      await protectedClient.query('BEGIN');
      protectedTransactionOpen = true;
      const identityProtectedTransaction = await transactionIdentity(protectedClient);
      const identityExpiryAttempt = sessionsFor(identityExpired.id).protectDocumentDraftAuthorization(
        protectedClient,
        identityExpired.binding,
        identityExpired.request,
        identityExpired.requestId,
      );
      pendingIdentityAuthorization = identityExpiryAttempt;
      const identityExpiryWait = await waitForBlockingPid(
        competingClient,
        identityProtectedTransaction.pid,
        identityLockHolder.pid,
      );
      expect(identityExpiryWait?.blockingPids).toContain(identityLockHolder.pid);
      if (identityExpiryWait === undefined) throw new Error('Authorization did not wait on the expected session-row lock.');
      console.info(JSON.stringify({
        event: 'expiry.identity-lock-waiting',
        subject: identityExpired.id,
        expiresAt: identityExpiresAt.toISOString(),
        protected: identityProtectedTransaction,
        blocker: identityLockHolder,
        blockingPids: identityExpiryWait.blockingPids,
      }));
      await competingClient.query('SELECT pg_sleep(2.1)');
      await competingClient.query('COMMIT');
      competingTransactionOpen = false;
      await expect(identityExpiryAttempt).rejects.toBeInstanceOf(SessionExpiredError);
      pendingIdentityAuthorization = undefined;
      await protectedClient.query('ROLLBACK');
      protectedTransactionOpen = false;
      const afterIdentityExpiryWait = await probeSummary(protectedClient);
      expect(afterIdentityExpiryWait).toEqual(beforeIdentityExpiryWait);
      console.info(JSON.stringify({
        event: 'expiry.identity-lock-denied-before-write',
        subject: identityExpired.id,
        expiresAt: identityExpiresAt.toISOString(),
        probeBefore: beforeIdentityExpiryWait,
        probeAfter: afterIdentityExpiryWait,
      }));

      const expired = preparedFor(subjects[4].id);
      const expiryUpdate = await competingClient.query<{ expires_at: Date }>(
        "UPDATE iam.session SET expires_at = clock_timestamp() + interval '2500 milliseconds' WHERE organization_id = $1 AND user_id = $2 RETURNING expires_at",
        [organizationId, expired.id],
      );
      const expiresAt = expiryUpdate.rows[0]?.expires_at;
      if (expiresAt === undefined) throw new Error('Could not prepare the synthetic session expiry.');
      await competingClient.query('BEGIN');
      competingTransactionOpen = true;
      await competingClient.query('SELECT actor_user_id FROM public.joyho166_identity_draft_probe WHERE actor_user_id = $1 FOR UPDATE', [expired.id]);
      const beforeExpiredWait = await probeSummary(competingClient);
      const resourceTransaction = await transactionIdentity(competingClient);
      await protectedClient.query('BEGIN');
      protectedTransactionOpen = true;
      const expiryService = sessionsFor(expired.id);
      const expiryAuthorization = await expiryService.protectDocumentDraftAuthorization(protectedClient, expired.binding, expired.request, expired.requestId);
      const protectedExpiryTransaction = await transactionIdentity(protectedClient);
      const protectedPid = protectedExpiryTransaction.pid;
      if (protectedPid === undefined) throw new Error('Could not identify the protected PostgreSQL connection.');
      console.info(JSON.stringify({ event: 'expiry.transactions-open', subject: expired.id, expiresAt: expiresAt.toISOString(), resourceHolder: resourceTransaction, protected: protectedExpiryTransaction }));
      const waitingResource = protectedClient.query(
        'SELECT actor_user_id FROM public.joyho166_identity_draft_probe WHERE actor_user_id = $1 FOR UPDATE',
        [expired.id],
      );
      pendingResourceLock = waitingResource;
      const resourceWait = await waitForBlockingPid(competingClient, protectedPid, resourceTransaction.pid);
      expect(resourceWait?.blockingPids).toContain(resourceTransaction.pid);
      console.info(JSON.stringify({
        event: 'expiry.resource-waiting',
        subject: expired.id,
        protectedPid,
        blockingPids: resourceWait?.blockingPids,
        waitEventType: resourceWait?.waitEventType,
      }));
      await competingClient.query('SELECT pg_sleep(2.7)');
      await competingClient.query('COMMIT');
      competingTransactionOpen = false;
      await waitingResource;
      pendingResourceLock = undefined;
      await expect(expiryAuthorization.recheckSessionExpiry()).rejects.toBeInstanceOf(SessionExpiredError);
      await protectedClient.query('ROLLBACK');
      protectedTransactionOpen = false;
      const afterExpiredWait = await probeSummary(protectedClient);
      expect(afterExpiredWait).toEqual(beforeExpiredWait);
      console.info(JSON.stringify({ event: 'expiry.recheck-denied-after-resource-lock', subject: expired.id, expiresAt: expiresAt.toISOString(), probeBefore: beforeExpiredWait, probeAfter: afterExpiredWait }));

      const revoked = preparedFor(subjects[5].id);
      await competingClient.query(
        'UPDATE iam.session SET revoked_at = clock_timestamp() WHERE organization_id = $1 AND user_id = $2',
        [organizationId, revoked.id],
      );
      await expectRejectedBeforeProbeWrite(protectedClient, sessionsFor(revoked.id), revoked, 'revoked-session');

      const disabledAccount = preparedFor(subjects[6].id);
      await competingClient.query("UPDATE iam.user_account SET status = 'DISABLED' WHERE organization_id = $1 AND id = $2", [organizationId, disabledAccount.id]);
      await expectRejectedBeforeProbeWrite(protectedClient, sessionsFor(disabledAccount.id), disabledAccount, 'disabled-account');

      const disabledOrganization = preparedFor(subjects[7].id);
      await competingClient.query("UPDATE org.organization SET status = 'DISABLED' WHERE id = $1", [organizationId]);
      await expectRejectedBeforeProbeWrite(protectedClient, sessionsFor(disabledOrganization.id), disabledOrganization, 'disabled-organization');
    } finally {
      try {
        // Release a lock holder before settling a query waiting on it. A
        // ROLLBACK queued on the waiting client cannot run until the blocker ends.
        if (pendingResourceLock !== undefined || pendingIdentityAuthorization !== undefined || pendingSessionRead !== undefined) {
          if (competingTransactionOpen) {
            await competingClient?.query('ROLLBACK').catch(() => undefined);
            competingTransactionOpen = false;
          }
          await pendingResourceLock?.catch(() => undefined);
          pendingResourceLock = undefined;
          await pendingIdentityAuthorization?.catch(() => undefined);
          pendingIdentityAuthorization = undefined;
          await pendingSessionRead?.catch(() => undefined);
          pendingSessionRead = undefined;
        }
        if (protectedTransactionOpen) await protectedClient?.query('ROLLBACK').catch(() => undefined);
        protectedTransactionOpen = false;
        if (pendingMutation !== undefined) await pendingMutation.catch(() => undefined);
        if (competingTransactionOpen) {
          await competingClient?.query('ROLLBACK').catch(() => undefined);
          competingTransactionOpen = false;
        }
        if (readerPool !== undefined) {
          await readerPool.end();
          readerPool = undefined;
        }
        protectedClient?.release();
        protectedClient = undefined;
        competingClient?.release();
        competingClient = undefined;
        if (setupReleased) {
          setup = await pool.connect();
          setupReleased = false;
        }
        if (transactionOpen) await setup.query('ROLLBACK').catch(() => undefined);
        if (bootstrapped) {
          try {
            await setup.query('BEGIN');
            await setup.query('DROP TABLE IF EXISTS public.joyho166_identity_draft_probe');
            await setup.query("SET LOCAL app.allow_identity_down = 'true'");
            await setup.query(downIdentity);
            await setup.query(downFoundation);
            await setup.query('COMMIT');
          } catch (error) {
            await setup.query('ROLLBACK').catch(() => undefined);
            teardownError = error;
          }
        }
      } catch (error) {
        teardownError = error;
      } finally {
        if (!setupReleased) setup.release();
        await pool.end();
      }
      expect(teardownError).toBeUndefined();
    }
  }, 20_000);
});

async function expectRejectedBeforeProbeWrite(client: PoolClient, service: SessionService, subject: DraftSubject, scenario: string): Promise<void> {
  const before = await probeSummary(client);
  await client.query('BEGIN');
  try {
    await expect(service.protectDocumentDraftAuthorization(client, subject.binding, subject.request, subject.requestId))
      .rejects.toBeInstanceOf(SessionExpiredError);
  } finally {
    await client.query('ROLLBACK');
  }
  const after = await probeSummary(client);
  expect(after).toEqual(before);
  console.info(JSON.stringify({ event: 'denied-before-write', scenario, subject: subject.id, probeBefore: before, probeAfter: after }));
}

async function transactionIdentity(client: PoolClient): Promise<{ pid: number; transactionId: string }> {
  const result = await client.query<{ pid: number; transaction_id: string }>(
    'SELECT pg_backend_pid() AS pid, txid_current()::text AS transaction_id',
  );
  const row = result.rows[0];
  if (row === undefined) throw new Error('Could not identify the PostgreSQL transaction.');
  return { pid: row.pid, transactionId: row.transaction_id };
}

async function probeSummary(client: PoolClient): Promise<{ rowCount: number; writeCount: number; sha256: string }> {
  const result = await client.query<{ id: string; actor_user_id: string; writes: number }>(
    'SELECT id, actor_user_id, writes FROM public.joyho166_identity_draft_probe ORDER BY id',
  );
  return {
    rowCount: result.rows.length,
    writeCount: result.rows.reduce((total, row) => total + row.writes, 0),
    sha256: createHash('sha256').update(JSON.stringify(result.rows)).digest('hex'),
  };
}

interface LockWaitObservation {
  pid: number;
  waitEventType: string | null;
  blockingPids: number[];
}

async function waitForBlockingPid(client: PoolClient, blockedPid: number, expectedBlockerPid: number): Promise<LockWaitObservation | undefined> {
  const deadline = Date.now() + 3_000;
  while (Date.now() < deadline) {
    const result = await client.query<{
      pid: number;
      wait_event_type: string | null;
      blocking_pids: number[];
    }>(
      'SELECT pid, wait_event_type, pg_blocking_pids(pid) AS blocking_pids FROM pg_stat_activity WHERE pid = $1',
      [blockedPid],
    );
    const row = result.rows[0];
    if (row?.wait_event_type === 'Lock' && row.blocking_pids.includes(expectedBlockerPid)) {
      return { pid: row.pid, waitEventType: row.wait_event_type, blockingPids: row.blocking_pids };
    }
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  return undefined;
}

async function waitForApplicationBlocker(
  client: PoolClient,
  applicationName: string,
  expectedBlockerPid: number,
): Promise<LockWaitObservation | undefined> {
  const deadline = Date.now() + 3_000;
  while (Date.now() < deadline) {
    const result = await client.query<{
      pid: number;
      wait_event_type: string | null;
      blocking_pids: number[];
    }>(
      `SELECT pid, wait_event_type, pg_blocking_pids(pid) AS blocking_pids
         FROM pg_stat_activity
        WHERE application_name = $1
        ORDER BY pid
        LIMIT 1`,
      [applicationName],
    );
    const row = result.rows[0];
    if (row?.wait_event_type === 'Lock' && row.blocking_pids.includes(expectedBlockerPid)) {
      return { pid: row.pid, waitEventType: row.wait_event_type, blockingPids: row.blocking_pids };
    }
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  return undefined;
}
