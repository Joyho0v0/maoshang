import {
  assertDocumentMetadata,
  assertDocumentRender,
  assertUuid,
  type DocumentMetadata,
  type DocumentReviewAction,
  type DocumentRenderStatus,
  type DocumentStatus,
  type DocumentVersion,
  DocumentInvariantError,
} from './document.js';

export type DocumentTransitionAction = 'SUBMIT' | 'APPROVE' | 'REJECT' | 'FINALIZE' | 'ISSUE' | 'VOID';

export interface DocumentTransitionCommand {
  readonly action: DocumentTransitionAction;
  readonly reason?: string;
  readonly note?: string;
  readonly actorId?: string;
  readonly occurredAt?: string;
}

export interface DocumentTransitionRequirements {
  readonly reason: boolean;
  readonly note: boolean;
}

export interface DocumentTransitionDescriptor {
  readonly action: DocumentTransitionAction;
  readonly targetStatus: DocumentStatus;
  readonly requirements: DocumentTransitionRequirements;
}

export interface DocumentStateProjection {
  readonly capabilities: readonly string[];
  readonly allowedTransitions: readonly DocumentTransitionDescriptor[];
}

export type DocumentTransitionOptions = Omit<DocumentTransitionCommand, 'action'>;

const REASON_REQUIRED = { reason: true, note: false } as const;
const NOTE_OPTIONAL = { reason: false, note: false } as const;

export function transitionDocument(document: DocumentMetadata, command: DocumentTransitionCommand): DocumentMetadata;
export function transitionDocument(document: DocumentMetadata, action: DocumentTransitionAction, options?: DocumentTransitionOptions): DocumentMetadata;
export function transitionDocument(
  document: DocumentMetadata,
  commandOrAction: DocumentTransitionCommand | DocumentTransitionAction,
  options: DocumentTransitionOptions = {},
): DocumentMetadata {
  const command: DocumentTransitionCommand = typeof commandOrAction === 'string'
    ? { action: commandOrAction, ...options }
    : commandOrAction;
  const current = assertDocumentMetadata(document);
  const actorId = command.actorId === undefined ? current.updatedBy : command.actorId;
  assertUuid(actorId);
  const occurredAt = command.occurredAt === undefined ? current.updatedAt : command.occurredAt;
  if (typeof occurredAt !== 'string' || occurredAt.trim().length === 0) {
    throw new DocumentInvariantError('REQUIRED_FIELD', 'VALIDATION');
  }
  if (command.note !== undefined && command.note.trim().length === 0) {
    throw new DocumentInvariantError('REQUIRED_FIELD', 'VALIDATION');
  }
  if ((command.action === 'REJECT' || command.action === 'VOID')
    && (command.reason === undefined || command.reason.trim().length === 0)) {
    throw new DocumentInvariantError('REQUIRED_FIELD', 'VALIDATION');
  }
  if (command.reason !== undefined && command.reason.length > 2048) {
    throw new DocumentInvariantError('REQUIRED_FIELD', 'VALIDATION');
  }

  switch (command.action) {
    case 'SUBMIT':
      requireStatus(current, 'DRAFT');
      if (current.currentVersion.reviewOutcome === 'REJECTED'
        || (current.lastReviewedVersionNo !== null && current.currentVersion.versionNo <= current.lastReviewedVersionNo)) {
        throw new DocumentInvariantError('REVIEWED_VERSION_REQUIRES_NEW_VERSION', 'STATE_CONFLICT');
      }
      return replaceCurrentVersion(
        current,
        { status: 'REVIEW_PENDING', submittedAt: occurredAt, submittedBy: actorId },
        actorId,
        occurredAt,
        'REVIEW_PENDING',
        { lastSubmittedVersionNo: current.currentVersion.versionNo, lastSubmittedVersionId: current.currentVersion.id, lastSubmittedBy: actorId, lastSubmittedAt: occurredAt },
        { action: 'SUBMITTED' },
      );
    case 'APPROVE':
      requireStatus(current, 'REVIEW_PENDING');
      return replaceCurrentVersion(
        current,
        { status: 'APPROVED', reviewOutcome: 'APPROVED', reviewedAt: occurredAt, reviewedBy: actorId },
        actorId,
        occurredAt,
        'APPROVED',
        { lastReviewedVersionNo: current.currentVersion.versionNo, lastReviewedVersionId: current.currentVersion.id, lastReviewedBy: actorId, lastReviewedAt: occurredAt },
        { action: 'APPROVED' },
      );
    case 'REJECT':
      requireStatus(current, 'REVIEW_PENDING');
      return replaceCurrentVersion(
        current,
        { status: 'DRAFT', reviewOutcome: 'REJECTED', reviewedAt: occurredAt, reviewedBy: actorId },
        actorId,
        occurredAt,
        'DRAFT',
        { lastReviewedVersionNo: current.currentVersion.versionNo, lastReviewedVersionId: current.currentVersion.id, lastReviewedBy: actorId, lastReviewedAt: occurredAt },
        { action: 'REJECTED' },
      );
    case 'FINALIZE':
      requireStatus(current, 'APPROVED');
      return replaceCurrentVersion(current, { status: 'FINALIZED' }, actorId, occurredAt, 'FINALIZED');
    case 'ISSUE':
      if (current.status !== 'FINALIZED' && current.status !== 'ISSUED') {
        throw new DocumentInvariantError('INVALID_STATUS', 'STATE_CONFLICT');
      }
      if (current.status === 'FINALIZED'
        && (current.render.status !== 'SUCCEEDED' || current.render.fileId === null)) {
        throw new DocumentInvariantError('INVALID_RENDER_STATUS', 'STATE_CONFLICT');
      }
      if (current.status === 'ISSUED') return current;
      return replaceCurrentVersion(current, { status: 'ISSUED' }, actorId, occurredAt, 'ISSUED');
    case 'VOID':
      if (current.status === 'VOIDED') throw new DocumentInvariantError('INVALID_STATUS', 'STATE_CONFLICT');
      return replaceCurrentVersion(current, { status: 'VOIDED' }, actorId, occurredAt, 'VOIDED');
    default:
      return assertNever(command.action);
  }
}

export function updateDocumentRender(
  document: DocumentMetadata,
  input: { readonly status: DocumentRenderStatus; readonly attemptNo: number; readonly fileId?: string | null; readonly failureCode?: string | null },
): DocumentMetadata {
  const current = assertDocumentMetadata(document);
  const render = assertDocumentRender({
    status: input.status,
    attemptNo: input.attemptNo,
    fileId: input.fileId ?? null,
    failureCode: input.failureCode ?? null,
  });
  if (render.attemptNo < current.render.attemptNo) {
    throw new DocumentInvariantError('INVALID_RENDER_STATUS', 'STATE_CONFLICT');
  }
  const version: DocumentVersion = { ...current.currentVersion, render };
  return {
    ...current,
    currentVersion: version,
    render,
    versions: current.versions.map((candidate) => candidate.id === version.id ? version : { ...candidate, render: { ...candidate.render } }),
    version: current.version + 1,
  };
}

export function getDocumentStateProjection(document: DocumentMetadata): DocumentStateProjection {
  const current = assertDocumentMetadata(document);
  switch (current.status) {
    case 'DRAFT':
      if (current.currentVersion.reviewOutcome === 'REJECTED') {
        return {
          capabilities: ['document.createVersion', 'document.void'],
          allowedTransitions: [descriptor('VOID', 'VOIDED', REASON_REQUIRED)],
        };
      }
      return {
        capabilities: ['document.update', 'document.createVersion', 'document.submit', 'document.void'],
        allowedTransitions: [
          descriptor('SUBMIT', 'REVIEW_PENDING', NOTE_OPTIONAL),
          descriptor('VOID', 'VOIDED', REASON_REQUIRED),
        ],
      };
    case 'REVIEW_PENDING':
      return {
        capabilities: ['document.approve', 'document.reject', 'document.void'],
        allowedTransitions: [
          descriptor('APPROVE', 'APPROVED', NOTE_OPTIONAL),
          descriptor('REJECT', 'DRAFT', REASON_REQUIRED),
          descriptor('VOID', 'VOIDED', REASON_REQUIRED),
        ],
      };
    case 'APPROVED':
      return {
        capabilities: ['document.finalize', 'document.void'],
        allowedTransitions: [
          descriptor('FINALIZE', 'FINALIZED', NOTE_OPTIONAL),
          descriptor('VOID', 'VOIDED', REASON_REQUIRED),
        ],
      };
    case 'FINALIZED':
      return {
        capabilities: ['document.issue', 'document.void'],
        allowedTransitions: [
          descriptor('ISSUE', 'ISSUED', NOTE_OPTIONAL),
          descriptor('VOID', 'VOIDED', REASON_REQUIRED),
        ],
      };
    case 'ISSUED':
      return {
        capabilities: ['document.issue', 'document.void'],
        allowedTransitions: [
          descriptor('ISSUE', 'ISSUED', NOTE_OPTIONAL),
          descriptor('VOID', 'VOIDED', REASON_REQUIRED),
        ],
      };
    case 'VOIDED':
      return { capabilities: [], allowedTransitions: [] };
    default:
      return assertNever(current.status);
  }
}

export const projectDocumentState = getDocumentStateProjection;
export const allowedDocumentTransitions = (document: DocumentMetadata): readonly DocumentTransitionDescriptor[] => getDocumentStateProjection(document).allowedTransitions;
export const documentCapabilities = (document: DocumentMetadata): readonly string[] => getDocumentStateProjection(document).capabilities;
export const transitionDocumentStatus = transitionDocument;
export const getAllowedTransitions = allowedDocumentTransitions;
export const getDocumentCapabilities = documentCapabilities;

export function submitDocument(document: DocumentMetadata, options: DocumentTransitionOptions = {}): DocumentMetadata {
  return transitionDocument(document, 'SUBMIT', options);
}

export function approveDocument(document: DocumentMetadata, options: DocumentTransitionOptions = {}): DocumentMetadata {
  return transitionDocument(document, 'APPROVE', options);
}

export function rejectDocument(document: DocumentMetadata, options: DocumentTransitionOptions): DocumentMetadata {
  return transitionDocument(document, 'REJECT', options);
}

export function finalizeDocument(document: DocumentMetadata, options: DocumentTransitionOptions = {}): DocumentMetadata {
  return transitionDocument(document, 'FINALIZE', options);
}

export function issueDocument(document: DocumentMetadata, options: DocumentTransitionOptions = {}): DocumentMetadata {
  return transitionDocument(document, 'ISSUE', options);
}

export function voidDocument(document: DocumentMetadata, options: DocumentTransitionOptions): DocumentMetadata {
  return transitionDocument(document, 'VOID', options);
}

function replaceCurrentVersion(
  document: DocumentMetadata,
  patch: Partial<Pick<DocumentVersion, 'status' | 'reviewOutcome' | 'submittedAt' | 'submittedBy' | 'reviewedAt' | 'reviewedBy'>>,
  actorId: string,
  occurredAt: string,
  status: DocumentStatus,
  extra: Partial<Pick<DocumentMetadata, 'lastSubmittedVersionNo' | 'lastSubmittedVersionId' | 'lastSubmittedBy' | 'lastSubmittedAt' | 'lastReviewedVersionNo' | 'lastReviewedVersionId' | 'lastReviewedBy' | 'lastReviewedAt'>> = {},
  reviewEvent?: { readonly action: DocumentReviewAction },
): DocumentMetadata {
  const version: DocumentVersion = { ...document.currentVersion, ...patch };
  return {
    ...document,
    status,
    currentVersion: version,
    render: { ...version.render },
    versions: document.versions.map((candidate) => candidate.id === version.id ? version : { ...candidate, render: { ...candidate.render } }),
    reviewHistory: reviewEvent === undefined ? document.reviewHistory : [...document.reviewHistory, {
      action: reviewEvent.action,
      versionId: version.id,
      versionNo: version.versionNo,
      actorId,
      occurredAt,
    }],
    lastSubmittedVersionNo: extra.lastSubmittedVersionNo === undefined ? document.lastSubmittedVersionNo : extra.lastSubmittedVersionNo,
    lastSubmittedVersionId: extra.lastSubmittedVersionId === undefined ? document.lastSubmittedVersionId : extra.lastSubmittedVersionId,
    lastSubmittedBy: extra.lastSubmittedBy === undefined ? document.lastSubmittedBy : extra.lastSubmittedBy,
    lastSubmittedAt: extra.lastSubmittedAt === undefined ? document.lastSubmittedAt : extra.lastSubmittedAt,
    lastReviewedVersionNo: extra.lastReviewedVersionNo === undefined ? document.lastReviewedVersionNo : extra.lastReviewedVersionNo,
    lastReviewedVersionId: extra.lastReviewedVersionId === undefined ? document.lastReviewedVersionId : extra.lastReviewedVersionId,
    lastReviewedBy: extra.lastReviewedBy === undefined ? document.lastReviewedBy : extra.lastReviewedBy,
    lastReviewedAt: extra.lastReviewedAt === undefined ? document.lastReviewedAt : extra.lastReviewedAt,
    updatedAt: occurredAt,
    updatedBy: actorId,
    version: document.version + 1,
  };
}

function requireStatus(document: DocumentMetadata, status: DocumentStatus): void {
  if (document.status !== status || document.currentVersion.status !== status) {
    throw new DocumentInvariantError('INVALID_STATUS', 'STATE_CONFLICT');
  }
}

function descriptor(action: DocumentTransitionAction, targetStatus: DocumentStatus, requirements: DocumentTransitionRequirements): DocumentTransitionDescriptor {
  return { action, targetStatus, requirements };
}

function assertNever(value: never): never {
  throw new DocumentInvariantError('INVALID_STATUS', 'STATE_CONFLICT', `Unsupported document state: ${String(value)}`);
}
