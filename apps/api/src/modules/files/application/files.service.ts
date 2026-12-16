import { randomBytes, randomUUID } from 'node:crypto';
import { Logger } from '@nestjs/common';
import type { Pool, PoolClient } from 'pg';
import { DomainProblemError } from '../../../common/http/domain-error.js';
import { isUuid } from '../../../common/is-uuid.js';
import { authorize, type AuthorizationPrincipal, type DataScopeGrant } from '../../identity/domain/authz.js';
import { CommandFailureError, type CommandResult } from '../../integration/idempotency/in-memory-idempotency-store.js';
import type { PostgresClaim } from '../../integration/idempotency/postgres-idempotency-repository.js';
import { buildProblem, type ProblemDocument } from '../../../common/http/problem.js';
import { formatEtag, parseEtag } from '../../../common/http/etag.js';
import {
  assertCompleteAction,
  assertSupportedContentType,
  FileAuthorizationDeniedError,
  FileDependencyUnavailableError,
  FileIntegrityError,
  FileNotFoundError,
  FilePolicyError,
  FileState,
  FileStateConflictError,
  isFileVisibleToPrincipal,
  isAllowedFileLink,
  matchesScope,
  buildServerObjectKey,
} from '../domain/files.js';
import type { DownloadTransfer, ObjectStorageAdapter, UploadTransfer } from '../infrastructure/file-adapters.js';
import type { components } from '../../../../../../packages/contracts/openapi/v2/review/2.2.4-review/types.js';
import type { PostgresFilesStore, FileRecord, FileWithLinks } from '../infrastructure/postgres-files.store.js';

const UPLOAD_INTENT_TTL_MS = 15 * 60 * 1000;
const DOWNLOAD_INTENT_TTL_MS = 5 * 60 * 1000;

export interface FileCreateRequest {
  fileName: string;
  contentType: string;
  sizeBytes: number;
  checksum?: string;
  metadata?: Record<string, unknown>;
}

export interface FileCommandRequest {
  action: string;
  reason?: string;
  metadata?: Record<string, unknown>;
}

export interface OrderFileAuthorizationResolver {
  resolve(organizationId: string, orderId: string, executor?: { query: PoolClient['query'] }): Promise<{ ownerUserId: string; businessGroupId: string | null } | undefined>;
}

export interface TaskCommentFileContext {
  readonly taskId: string;
  readonly ownerUserId: string | null;
  readonly businessGroupId: string;
}

export interface TaskCommentFileAuthorizationResolver {
  resolveMany(organizationId: string, commentIds: readonly string[], executor?: { query: PoolClient['query'] }): Promise<ReadonlyMap<string, TaskCommentFileContext>>;
}

type TaskCommentFileReference = components['schemas']['TaskCommentFileReferenceV2'];

export class FileIntentExpiredError extends Error {
  constructor() {
    super('The upload intent has expired.');
    this.name = 'FileIntentExpiredError';
  }
}

export class FilesService {
  private readonly logger = new Logger(FilesService.name);

  constructor(
    private readonly store: PostgresFilesStore,
    private readonly objectStorage: ObjectStorageAdapter,
    private readonly orderResolver?: OrderFileAuthorizationResolver,
    private readonly taskCommentResolver?: TaskCommentFileAuthorizationResolver,
  ) {}

  async listDeliveryEvidence(
    client: PoolClient,
    principal: AuthorizationPrincipal,
    deliveries: readonly { readonly id: string; readonly ownerUserId: string | null; readonly ownerGroupId: string | null }[],
  ): Promise<ReadonlyMap<string, readonly Record<string, unknown>[]>> {
    const result = new Map<string, Record<string, unknown>[]>();
    for (const delivery of deliveries) result.set(delivery.id, []);
    const fileScope = principal.scopes.get('FILE');
    const deliveryScope = principal.scopes.get('DELIVERY');
    if (deliveries.length === 0 || !principal.permissions.has('file.read') || fileScope?.resourceType !== 'FILE'
      || deliveryScope?.resourceType !== 'DELIVERY' || (fileScope.scopeType === 'GROUP_SET' && fileScope.groupIds.length === 0)) return result;

    const rows = await this.store.findDeliveryEvidence(client, principal.organizationId, deliveries.map(({ id }) => id));
    for (const row of rows) {
      if (!matchesScope(fileScope, principal.userId, row.createdBy, row.fileBusinessGroupId)) continue;
      const legacyAuthorized = row.legacyDeliveryId !== null
        && this.canReadDeliveryEvidenceParent(principal, deliveryScope, row.legacyDeliveryOwnerId, row.legacyDeliveryGroupId);
      if (legacyAuthorized) {
        this.logger.error('Ambiguous legacy Delivery file link encountered in authorized evidence projection.');
        throw new DomainProblemError('INTERNAL_ERROR', 500);
      }
      if (row.legacyDeliveryId !== null || row.targetDeliveryId === null) continue;

      const delivery = deliveries.find((candidate) => candidate.id === row.targetDeliveryId);
      if (delivery === undefined
        || !this.canReadDeliveryEvidenceParent(principal, deliveryScope, delivery.ownerUserId, delivery.ownerGroupId)) continue;

      const purpose = row.targetType === 'MILESTONE' ? 'MILESTONE_EVIDENCE' : 'EXCEPTION_EVIDENCE';
      result.get(delivery.id)?.push({
        id: row.linkId,
        targetType: row.targetType,
        targetId: row.targetId,
        file: {
          fileId: row.fileId,
          resourceType: 'DELIVERY',
          purpose,
          status: row.status,
          statusHref: `/api/v2/files/${row.fileId}`,
          downloadIntentHref: `/api/v2/files/${row.fileId}/download-intents`,
          authorizationMode: 'LIVE_RESOURCE_RESOLVER',
        },
      });
    }
    for (const evidence of result.values()) {
      if (evidence.length > 100) throw new FileDependencyUnavailableError();
    }
    return result;
  }

  private canReadDeliveryEvidenceParent(
    principal: AuthorizationPrincipal,
    scope: DataScopeGrant,
    ownerUserId: string | null,
    ownerGroupId: string | null,
  ): boolean {
    return authorize(principal, 'delivery.read', {
      organizationId: principal.organizationId, resourceType: 'DELIVERY',
      ...(ownerUserId === null ? {} : { ownerUserId }),
      ...(ownerGroupId === null ? {} : { businessGroupId: ownerGroupId }),
    }) && matchesScope(scope, principal.userId, ownerUserId, ownerGroupId);
  }

  async linkTaskCommentAttachments(client: PoolClient, input: { principal: AuthorizationPrincipal; taskId: string; commentId: string; fileIds: readonly string[]; requestId: string }): Promise<void> {
    this.assertTaskCommentAccess(input.principal, 'task.comment');
    if (input.fileIds.length > 20 || new Set(input.fileIds).size !== input.fileIds.length || input.fileIds.some((fileId) => !isUuid(fileId))) {
      throw new FileCommandFailureError(buildProblem({ status: 400, code: 'VALIDATION_FAILED', title: 'Validation failed', requestId: input.requestId, retryable: false, violations: [{ field: 'fileIds', code: 'INVALID', message: 'File IDs must be unique UUIDs.' }] }));
    }
    if (input.fileIds.length === 0) return;
    const context = await this.resolveTaskComment(input.principal.organizationId, input.commentId, client);
    if (context === undefined || context.taskId !== input.taskId || !this.canAccessTaskComment(input.principal, context, 'task.comment')) throw new FileNotFoundError();

    const files: FileRecord[] = [];
    for (const fileId of [...input.fileIds].sort()) {
      const file = await this.store.findFileForUpdate(client, input.principal.organizationId, fileId);
      if (file === undefined || !canReadFileMetadata(input.principal, file)) throw new FileNotFoundError();
      if (file.status !== FileState.AVAILABLE) throw new FileCommandFailureError(fileNotReady(input.requestId, file));
      files.push(file);
    }
    for (const file of files) {
      await this.store.linkTaskCommentAttachment(client, {
        organizationId: input.principal.organizationId,
        fileId: file.id,
        commentId: input.commentId,
        linkedBy: input.principal.userId,
        requestId: input.requestId,
      });
    }
  }

  async unlinkTaskCommentAttachment(client: PoolClient, input: { principal: AuthorizationPrincipal; taskId: string; commentId: string; fileId: string; requestId: string; reason: string }): Promise<void> {
    this.assertTaskCommentAccess(input.principal, 'task.comment');
    if (!isUuid(input.fileId)) throw new FileNotFoundError();
    const context = await this.resolveTaskComment(input.principal.organizationId, input.commentId, client);
    if (context === undefined || context.taskId !== input.taskId || !this.canAccessTaskComment(input.principal, context, 'task.comment')) throw new FileNotFoundError();
    const file = await this.store.findFileForUpdate(client, input.principal.organizationId, input.fileId);
    if (file === undefined || !canReadFileMetadata(input.principal, file)) throw new FileNotFoundError();
    const removed = await this.store.unlinkTaskCommentAttachment(client, {
      organizationId: input.principal.organizationId,
      fileId: input.fileId,
      commentId: input.commentId,
      actorUserId: input.principal.userId,
      requestId: input.requestId,
      reason: input.reason,
    });
    if (!removed) throw new FileNotFoundError();
  }

  async listTaskCommentAttachments(principal: AuthorizationPrincipal, commentIds: readonly string[], executor: Pool | PoolClient, taskPermission: 'task.read' | 'task.comment' = 'task.read'): Promise<ReadonlyMap<string, readonly TaskCommentFileReference[]>> {
    const result = new Map<string, TaskCommentFileReference[]>([...new Set(commentIds)].map((commentId) => [commentId, []]));
    if (commentIds.length === 0 || principal.status !== 'ACTIVE' || !principal.permissions.has('file.read') || !principal.permissions.has(taskPermission)
      || principal.scopes.get('FILE')?.resourceType !== 'FILE' || principal.scopes.get('TASK')?.resourceType !== 'TASK' || this.taskCommentResolver === undefined) return result;
    const contexts = await this.taskCommentResolver.resolveMany(principal.organizationId, [...result.keys()], executor);
    const linkedFiles = await this.store.listTaskCommentAttachmentFiles(principal.organizationId, [...result.keys()], executor);
    for (const linked of linkedFiles) {
      const context = contexts.get(linked.commentId);
      if (context === undefined || !this.canAccessTaskComment(principal, context, taskPermission) || !canReadFileMetadata(principal, linked.file)) continue;
      result.get(linked.commentId)?.push({
        fileId: linked.file.id,
        resourceType: 'TASK',
        purpose: 'COMMENT_ATTACHMENT',
        status: linked.file.status,
        statusHref: `/api/v2/files/${linked.file.id}`,
        downloadIntentHref: `/api/v2/files/${linked.file.id}/download-intents`,
        authorizationMode: 'LIVE_RESOURCE_RESOLVER',
      });
    }
    return result;
  }

  async createUploadIntent(principal: AuthorizationPrincipal, input: FileCreateRequest, requestId: string, client: PoolClient): Promise<{ file: FileRecord; href: string; transfer: UploadTransfer }> {
    if (principal.status !== 'ACTIVE') throw new FileCommandFailureError(permissionDenied(requestId));
    let fileName: string;
    let contentType: string;
    let checksum: string | undefined;
    let metadata: Record<string, unknown>;
    try {
      assertSupportedContentType(input.contentType, input.sizeBytes);
      fileName = normalizeFileName(input.fileName);
      contentType = normalizeContentType(input.contentType);
      checksum = normalizeChecksum(input.checksum);
      metadata = sanitizeMetadata(input.metadata);
    } catch (error) {
      throw new FileCommandFailureError(uploadInputProblem(error, requestId));
    }
    if (!principal.permissions.has('file.create') || principal.scopes.get('FILE')?.resourceType !== 'FILE') throw new FileCommandFailureError(permissionDenied(requestId));

    const fileId = randomUUID();
    const scope = principal.scopes.get('FILE') as { resourceType: string; scopeType: 'OWN' | 'GROUP_SET' | 'ALL_ORG'; groupIds: readonly string[] };
    const businessGroupId = scope.scopeType === 'GROUP_SET'
      ? await this.store.resolvePrimaryBusinessGroup(client, principal.organizationId, principal.userId, scope.groupIds)
      : undefined;
    if (scope.scopeType === 'GROUP_SET' && businessGroupId === undefined) throw new FileCommandFailureError(permissionDenied(requestId));
    const objectKey = buildServerObjectKey(principal.organizationId, fileId, randomBytes(24).toString('hex'));
    const expiresAt = new Date(Date.now() + UPLOAD_INTENT_TTL_MS);

    // The configured adapter for this task is explicitly a local controlled
    // fake. A real provider signer must be introduced only through a separate
    // approved adapter and an async boundary, never while a DB lock is held.
    const transfer = await this.objectStorage.createUploadTransfer({ objectKey, contentType, sizeBytes: input.sizeBytes, expiresAt });
    const file = await this.store.createUploadIntent(client, {
      fileId,
      organizationId: principal.organizationId,
      createdBy: principal.userId,
      ...(businessGroupId === undefined ? {} : { businessGroupId }),
      objectKey,
      fileName,
      contentType,
      sizeBytes: input.sizeBytes,
      ...(checksum === undefined ? {} : { checksum }),
      metadata,
      expiresAt,
      requestId,
    });
    return { file, href: `/api/v1/files/${file.id}`, transfer };
  }

  async getFile(principal: AuthorizationPrincipal, fileId: string): Promise<FileRecord> {
    this.assertActive(principal);
    const file = await this.store.findFileWithLinks(principal.organizationId, fileId);
    if (file === undefined || (!canReadFileMetadata(principal, file) && !(await this.hasAuthorizedLink(principal, file)))) throw new FileNotFoundError();
    return file;
  }

  /** Rechecks the current FILE grant before a stored failure receipt exposes file state. */
  async canReadFileStatus(principal: AuthorizationPrincipal, fileId: string, executor: Pool | PoolClient): Promise<boolean> {
    if (principal.status !== 'ACTIVE' || !isUuid(fileId)) return false;
    const file = await this.store.findFile(principal.organizationId, fileId, executor);
    return file !== undefined && canReadFileMetadata(principal, file);
  }

  async completeUpload(principal: AuthorizationPrincipal, fileId: string, input: FileCommandRequest, expectedEtag: string | undefined, requestId: string, client: PoolClient, claim: PostgresClaim): Promise<CommandResult<Record<string, unknown>>> {
    if (principal.status !== 'ACTIVE') throw new FileCommandFailureError(permissionDenied(requestId));
    if (!principal.permissions.has('file.create') || principal.scopes.get('FILE')?.resourceType !== 'FILE') throw new FileCommandFailureError(permissionDenied(requestId));
    try {
      assertCompleteAction(input.action);
    } catch (error) {
      if (error instanceof FileStateConflictError) throw new FileCommandFailureError(stateConflict(requestId, { id: fileId, status: error.currentState }));
      throw error;
    }
    const expectedVersion = parseEtag(expectedEtag);
    if (expectedVersion === undefined) throw new FileCommandFailureError(buildProblem({ status: 400, code: 'VALIDATION_FAILED', title: 'Validation failed', requestId, retryable: false, violations: [{ field: 'If-Match', code: 'INVALID', message: 'A valid file version ETag is required.' }] }));
    const snapshot = await this.store.findCompletionSnapshot(client, principal.organizationId, fileId);
    if (snapshot === undefined || !canMutateFile(principal, snapshot.file)) throw new FileCommandFailureError(resourceNotFound(requestId));
    if (snapshot.file.version !== expectedVersion) throw new FileCommandFailureError(versionConflict(requestId, snapshot.file));
    if (snapshot.file.status !== FileState.PENDING_UPLOAD) throw new FileCommandFailureError(stateConflict(requestId, snapshot.file));
    if (snapshot.intentStatus !== 'ACTIVE' || snapshot.expiresAt.getTime() <= Date.now()) throw new FileCommandFailureError(fileConflict(requestId, fileId, 'UPLOAD_INTENT_EXPIRED'));
    if (claim.ownerToken === undefined) throw new Error('File command idempotency owner token is missing.');

    const eventId = randomUUID();
    await client.query(
      `INSERT INTO integration.outbox_event
        (id, organization_id, aggregate_type, aggregate_id, event_type, payload)
       VALUES ($1, $2, 'FILE', $3, 'file.complete.requested', $4::jsonb)`,
      [eventId, principal.organizationId, fileId, JSON.stringify({
        eventId,
        fileId,
        organizationId: principal.organizationId,
        actorUserId: principal.userId,
        requestId,
        commandId: claim.commandId,
        operationId: 'completeUpload',
        ownerToken: claim.ownerToken.toString('base64'),
        startedAt: claim.startedAt,
        expiresAt: claim.expiresAt,
        retryAfterMs: claim.retryAfterMs,
      })],
    );
    const body = {
      commandId: claim.commandId,
      operationId: 'completeUpload',
      state: 'IN_PROGRESS',
      startedAt: claim.startedAt,
      completedAt: null,
      expiresAt: claim.expiresAt,
      retryAfterMs: Math.max(1, claim.retryAfterMs),
      httpStatus: null,
      resource: null,
      resultHref: null,
      problem: null,
    };
    return { status: 202, body };
  }

  async replayUploadIntent(principal: AuthorizationPrincipal, fileId: string, requestId: string, stored: CommandResult<unknown>): Promise<CommandResult<unknown>> {
    if (principal.status !== 'ACTIVE' || !principal.permissions.has('file.create') || principal.scopes.get('FILE')?.resourceType !== 'FILE') {
      throw new FileCommandFailureError(permissionDenied(requestId));
    }
    const resource = stored.resource;
    if (resource?.type !== 'FILE' || resource.id !== fileId) throw new FileCommandFailureError(fileConflict(requestId, fileId, 'UPLOAD_INTENT_UNAVAILABLE'));
    const snapshot = await this.store.findUploadIntentForReplay(principal.organizationId, fileId);
    if (snapshot === undefined) throw new FileCommandFailureError(fileConflict(requestId, fileId, 'UPLOAD_INTENT_UNAVAILABLE'));
    if (!canMutateFile(principal, snapshot.file)) throw new FileCommandFailureError(permissionDenied(requestId));
    if (snapshot.file.status !== FileState.PENDING_UPLOAD) throw new FileCommandFailureError(stateConflict(requestId, snapshot.file));
    const now = Date.now();
    if (snapshot.intentStatus !== 'ACTIVE' || snapshot.expiresAt.getTime() <= now) throw new FileCommandFailureError(fileConflict(requestId, fileId, 'UPLOAD_INTENT_EXPIRED'));
    const expiresAt = new Date(Math.min(snapshot.expiresAt.getTime(), now + UPLOAD_INTENT_TTL_MS));
    const transfer = await this.objectStorage.createUploadTransfer({ objectKey: snapshot.objectKey, contentType: snapshot.file.contentType, sizeBytes: snapshot.file.sizeBytes, expiresAt });
    const href = `/api/v1/files/${fileId}`;
    return {
      status: 201,
      body: { file: toApiFile(snapshot.file, href), href, transfer },
      resource: { type: 'FILE', id: fileId, version: snapshot.file.version, href },
      resultHref: href,
      responseHeaders: { location: href, 'content-location': href, etag: formatEtag(snapshot.file.version), 'cache-control': 'no-store' },
    };
  }

  async createDownloadIntent(principal: AuthorizationPrincipal, fileId: string, requestId: string): Promise<{ file: FileRecord; href: string; transfer: DownloadTransfer }> {
    this.assertActive(principal);
    const fileWithLinks = await this.store.findFileWithLinks(principal.organizationId, fileId);
    if (fileWithLinks === undefined || (!canReadFileMetadata(principal, fileWithLinks) && !(await this.hasAuthorizedLink(principal, fileWithLinks)))) throw new FileNotFoundError();
    if (fileWithLinks.status !== FileState.AVAILABLE) throw new FileCommandFailureError(fileNotReady(requestId, fileWithLinks));
    const transfer = await this.objectStorage.createDownloadTransfer({ objectKey: fileWithLinks.objectKey, expiresAt: new Date(Date.now() + DOWNLOAD_INTENT_TTL_MS) });
    const latest = await this.store.findFileWithLinks(principal.organizationId, fileId);
    if (latest === undefined || latest.status !== FileState.AVAILABLE || (!canReadFileMetadata(principal, latest) && !(await this.hasAuthorizedLink(principal, latest)))) throw new FileNotFoundError();
    await this.store.recordDownloadIssued(principal.organizationId, principal.userId, fileId, requestId);
    return { file: latest, href: `/api/v1/files/${fileId}`, transfer };
  }

  async linkOrderImage(client: PoolClient, input: { principal: AuthorizationPrincipal; fileId: string; orderId: string; ownerUserId: string; businessGroupId: string | null; requiredPermission: 'order.create' | 'order.update' }): Promise<void> {
    this.assertActive(input.principal);
    if (!input.principal.permissions.has('file.read') || !input.principal.permissions.has(input.requiredPermission)) throw new FileAuthorizationDeniedError();
    const currentOrder = this.orderResolver === undefined ? undefined : await this.orderResolver.resolve(input.principal.organizationId, input.orderId, client);
    const ownerUserId = currentOrder?.ownerUserId ?? input.ownerUserId;
    const businessGroupId = currentOrder?.businessGroupId ?? input.businessGroupId;
    const file = await this.store.findFileForUpdate(client, input.principal.organizationId, input.fileId);
    const fileScope = input.principal.scopes.get('FILE');
    const orderScope = input.principal.scopes.get('ORDER');
    if (file === undefined || file.status !== FileState.AVAILABLE || fileScope === undefined || orderScope === undefined
      || !matchesScope(fileScope, input.principal.userId, file.createdBy, file.businessGroupId)
      || !matchesScope(orderScope, input.principal.userId, ownerUserId, businessGroupId)) throw new FileAuthorizationDeniedError();
    await this.store.linkFile(client, {
      organizationId: input.principal.organizationId,
      fileId: input.fileId,
      resourceType: 'ORDER',
      resourceId: input.orderId,
      purpose: 'IMAGE',
      linkedBy: input.principal.userId,
      resourceOwnerId: ownerUserId,
      ...(businessGroupId === null ? {} : { resourceBusinessGroupId: businessGroupId }),
    });
  }

  async linkAvailableFile(client: PoolClient, input: { principal: AuthorizationPrincipal; fileId: string; resourceType: string; resourceId: string; purpose: string; resourceOwnerId?: string; resourceBusinessGroupId?: string }): Promise<void> {
    this.assertActive(input.principal);
    const normalizedResourceType = input.resourceType.trim().toUpperCase();
    if (!input.principal.permissions.has('file.create')
      || input.principal.scopes.get('FILE')?.resourceType !== 'FILE'
      || !input.principal.permissions.has(`${normalizedResourceType.toLowerCase()}.read`)
      || !isAllowedFileLink(normalizedResourceType, input.purpose)) throw new FileAuthorizationDeniedError();
    const file = await this.store.findFile(input.principal.organizationId, input.fileId);
    const fileScope = input.principal.scopes.get('FILE');
    const resourceType = normalizedResourceType;
    const resourceScope = input.principal.scopes.get(resourceType);
    if (file === undefined || fileScope === undefined || resourceScope === undefined
      || !canMutateFile(input.principal, file)
      || !matchesScope(resourceScope, input.principal.userId, input.resourceOwnerId, input.resourceBusinessGroupId)) throw new FileAuthorizationDeniedError();
    await this.store.linkFile(client, {
      organizationId: input.principal.organizationId,
      fileId: input.fileId,
      resourceType,
      resourceId: input.resourceId,
      purpose: input.purpose,
      linkedBy: input.principal.userId,
      ...(input.resourceOwnerId === undefined ? {} : { resourceOwnerId: input.resourceOwnerId }),
      ...(input.resourceBusinessGroupId === undefined ? {} : { resourceBusinessGroupId: input.resourceBusinessGroupId }),
    });
  }

  /**
   * Resolve a file for a module-owned mutation while keeping FILE visibility
   * and organization checks in the Files owning service. Callers may inspect
   * the returned state, but must not read files.file_object themselves.
   */
  async findAvailableFileForUse(input: { client: PoolClient; principal: AuthorizationPrincipal; fileId: string }): Promise<FileRecord | undefined> {
    if (input.principal.status !== 'ACTIVE' || !input.principal.permissions.has('file.read')) return undefined;
    const file = await this.store.findFileForUpdate(input.client, input.principal.organizationId, input.fileId);
    if (file === undefined || !authorize(input.principal, 'file.read', {
      organizationId: file.organizationId,
      resourceType: 'FILE',
      ownerUserId: file.createdBy,
      ...(file.businessGroupId === undefined ? {} : { businessGroupId: file.businessGroupId }),
    })) return undefined;
    return file;
  }

  private assertActive(principal: AuthorizationPrincipal): void {
    if (principal.status !== 'ACTIVE') throw new FileAuthorizationDeniedError();
  }

  private assertTaskCommentAccess(principal: AuthorizationPrincipal, taskPermission: 'task.read' | 'task.comment'): void {
    if (principal.status !== 'ACTIVE' || !principal.permissions.has('file.read') || !principal.permissions.has(taskPermission)
      || principal.scopes.get('FILE')?.resourceType !== 'FILE' || principal.scopes.get('TASK')?.resourceType !== 'TASK') throw new FileAuthorizationDeniedError();
  }

  private async resolveTaskComment(organizationId: string, commentId: string, executor?: PoolClient): Promise<TaskCommentFileContext | undefined> {
    if (this.taskCommentResolver === undefined) return undefined;
    return (await this.taskCommentResolver.resolveMany(organizationId, [commentId], executor)).get(commentId);
  }

  private canAccessTaskComment(principal: AuthorizationPrincipal, context: TaskCommentFileContext, permission: 'task.read' | 'task.comment'): boolean {
    const scope = principal.scopes.get('TASK');
    return principal.status === 'ACTIVE' && principal.permissions.has(permission) && scope?.resourceType === 'TASK'
      && matchesScope(scope, principal.userId, context.ownerUserId, context.businessGroupId);
  }

  private async hasAuthorizedLink(principal: AuthorizationPrincipal, file: FileWithLinks): Promise<boolean> {
    const fileScope = principal.scopes.get('FILE');
    if (fileScope === undefined) return false;
    for (const link of file.links) {
      const resourceType = link.resourceType.toUpperCase();
      const resourceScope = principal.scopes.get(resourceType);
      let ownerId = link.resourceOwnerId;
      let groupId = link.resourceBusinessGroupId;
      if (resourceType === 'ORDER' && this.orderResolver !== undefined) {
        const current = await this.orderResolver.resolve(principal.organizationId, link.resourceId);
        if (current === undefined) continue;
        ownerId = current.ownerUserId;
        groupId = current.businessGroupId ?? undefined;
      }
      if (resourceType === 'TASK') {
        if (link.purpose.toUpperCase() !== 'COMMENT_ATTACHMENT') continue;
        const current = await this.resolveTaskComment(principal.organizationId, link.resourceId);
        if (current === undefined) continue;
        ownerId = current.ownerUserId ?? undefined;
        groupId = current.businessGroupId;
      }
      if (isFileVisibleToPrincipal({
        organizationId: file.organizationId,
        principalOrganizationId: principal.organizationId,
        createdBy: file.createdBy,
        ...(file.businessGroupId === undefined ? {} : { businessGroupId: file.businessGroupId }),
        linkedResourceType: resourceType,
        linkedResourcePurpose: link.purpose,
        ...(ownerId === undefined ? {} : { linkedResourceOwnerId: ownerId }),
        ...(groupId === undefined ? {} : { linkedResourceGroupId: groupId }),
        userId: principal.userId,
        permissions: principal.permissions,
        fileScope,
        ...(resourceScope === undefined ? {} : { resourceScope }),
      })) return true;
    }
    return false;
  }
}

export class FileCommandFailureError extends CommandFailureError {
  constructor(problem: ProblemDocument) {
    super(problem);
    this.name = 'FileCommandFailureError';
  }
}

function normalizeFileName(value: string): string {
  const name = value.trim();
  if (name.length < 1 || name.length > 256 || hasControlCharacter(name)) throw new Error('File name is invalid.');
  return name;
}

function normalizeContentType(value: string): string {
  const contentType = value.trim().toLowerCase();
  if (contentType.length < 1 || contentType.length > 256 || /[\s;]/.test(contentType)) throw new Error('File media type is invalid.');
  return contentType;
}

function normalizeChecksum(value: string | undefined): string | undefined {
  if (value === undefined) return undefined;
  const checksum = value.trim();
  if (checksum.length < 1 || checksum.length > 256 || hasControlCharacter(checksum)) throw new Error('File checksum is invalid.');
  return checksum;
}

function hasControlCharacter(value: string): boolean {
  return Array.from(value).some((character) => {
    const code = character.charCodeAt(0);
    return code < 32 || code === 127;
  });
}

function sanitizeMetadata(value: Record<string, unknown> | undefined): Record<string, unknown> {
  if (value === undefined) return {};
  const json = JSON.stringify(value);
  if (json === undefined || json.length > 32_768) throw new Error('File metadata is invalid.');
  return JSON.parse(json) as Record<string, unknown>;
}

function canMutateFile(principal: AuthorizationPrincipal, file: FileRecord): boolean {
  const scope = principal.scopes.get('FILE');
  if (scope === undefined || scope.resourceType !== 'FILE' || file.organizationId !== principal.organizationId) return false;
  if (scope.scopeType === 'ALL_ORG') return true;
  if (scope.scopeType === 'OWN') return file.createdBy === principal.userId;
  return file.businessGroupId !== undefined && scope.groupIds.includes(file.businessGroupId);
}

function canReadFileMetadata(principal: AuthorizationPrincipal, file: FileRecord): boolean {
  if (!principal.permissions.has('file.read')) return false;
  const scope = principal.scopes.get('FILE');
  if (scope === undefined || scope.resourceType !== 'FILE' || file.organizationId !== principal.organizationId) return false;
  if (scope.scopeType === 'ALL_ORG') return true;
  if (scope.scopeType === 'OWN') return file.createdBy === principal.userId;
  return file.businessGroupId !== undefined && scope.groupIds.includes(file.businessGroupId);
}

function resourceNotFound(requestId: string): ProblemDocument {
  return buildProblem({ status: 404, code: 'RESOURCE_NOT_FOUND', title: 'Resource not found', requestId, retryable: false });
}

function versionConflict(requestId: string, file: FileRecord): ProblemDocument {
  return buildProblem({ status: 409, code: 'VERSION_CONFLICT', title: 'Resource version conflict', requestId, retryable: false, meta: { currentVersion: file.version, currentEtag: formatEtag(file.version), resourceHref: `/api/v1/files/${file.id}` } });
}

function stateConflict(requestId: string, file: Pick<FileRecord, 'id' | 'status'>): ProblemDocument {
  return buildProblem({ status: 409, code: 'STATE_CONFLICT', title: 'File state conflict', requestId, retryable: false, meta: { resourceType: 'FILE', resourceId: file.id, currentState: file.status } });
}

function fileConflict(requestId: string, fileId: string, state: string): ProblemDocument {
  return buildProblem({ status: 409, code: 'STATE_CONFLICT', title: 'File state conflict', requestId, retryable: false, meta: { resourceType: 'FILE', resourceId: fileId, currentState: state } });
}

function fileNotReady(requestId: string, file: FileRecord): ProblemDocument {
  return buildProblem({ status: 409, code: 'FILE_NOT_READY', title: 'File is not ready', requestId, retryable: true, meta: { fileId: file.id, state: file.status, statusHref: `/api/v1/files/${file.id}` } });
}

function permissionDenied(requestId: string): ProblemDocument {
  return buildProblem({ status: 403, code: 'PERMISSION_DENIED', title: 'Permission denied', requestId, retryable: false });
}

function uploadInputProblem(error: unknown, requestId: string): ProblemDocument {
  if (error instanceof FilePolicyError) {
    return error.reason === 'size'
      ? buildProblem({ status: 413, code: 'FILE_TOO_LARGE', title: 'File is too large', requestId, retryable: false })
      : buildProblem({ status: 415, code: 'UNSUPPORTED_MEDIA_TYPE', title: 'Unsupported file media type', requestId, retryable: false });
  }
  return buildProblem({
    status: 400,
    code: 'VALIDATION_FAILED',
    title: 'Validation failed',
    requestId,
    retryable: false,
    violations: [{ field: 'file', code: 'INVALID', message: 'File metadata is invalid.' }],
  });
}

export function problemForFileError(error: unknown, requestId: string, fileId?: string): ProblemDocument | undefined {
  if (error instanceof FileCommandFailureError) return error.problem;
  if (error instanceof FileNotFoundError || error instanceof FileAuthorizationDeniedError) return buildProblem({ status: 404, code: 'RESOURCE_NOT_FOUND', title: 'Resource not found', requestId, retryable: false });
  if (error instanceof FileStateConflictError) return buildProblem({ status: 409, code: 'STATE_CONFLICT', title: 'File state conflict', requestId, retryable: false, meta: { resourceType: 'FILE', resourceId: fileId ?? '00000000-0000-4000-8000-000000000000', currentState: error.currentState } });
  if (error instanceof FileIntentExpiredError) return fileConflict(requestId, fileId ?? '00000000-0000-4000-8000-000000000000', 'UPLOAD_INTENT_EXPIRED');
  if (error instanceof FileDependencyUnavailableError) return buildProblem({ status: 503, code: 'DEPENDENCY_UNAVAILABLE', title: 'File dependency unavailable', requestId, retryable: true });
  if (error instanceof FileIntegrityError) return buildProblem({ status: 409, code: 'BUSINESS_RULE_VIOLATION', title: 'Uploaded file integrity check failed', requestId, retryable: false });
  if (error instanceof FilePolicyError) return uploadInputProblem(error, requestId);
  return undefined;
}

export function toApiFile(file: FileRecord, href: string): Record<string, unknown> {
  return {
    id: file.id,
    organizationId: file.organizationId,
    version: file.version,
    createdAt: file.createdAt,
    updatedAt: file.updatedAt,
    fileName: file.fileName,
    contentType: file.contentType,
    sizeBytes: file.sizeBytes,
    ...(file.checksum === undefined ? {} : { checksum: file.checksum }),
    status: file.status,
    metadata: file.metadata,
    href,
  };
}
