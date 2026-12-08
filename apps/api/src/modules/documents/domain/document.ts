export const MAX_DOCUMENT_RELATIONS = 100;
export const DOCUMENT_TITLE_MAX_LENGTH = 256;

export type UUID = string;
export type DocumentType = 'QT' | 'PI' | 'SC' | 'CI';
export type DocumentStatus = 'DRAFT' | 'REVIEW_PENDING' | 'APPROVED' | 'FINALIZED' | 'ISSUED' | 'VOIDED';
export type DocumentRelationType = 'REFERENCES' | 'SUPERSEDES' | 'DERIVED_FROM';
export type DocumentRenderStatus = 'NOT_REQUESTED' | 'QUEUED' | 'RENDERING' | 'SUCCEEDED' | 'FAILED';
export type DocumentReviewOutcome = 'APPROVED' | 'REJECTED';
export type DocumentReviewAction = 'SUBMITTED' | 'APPROVED' | 'REJECTED';

export type DocumentErrorCode =
  | 'INVALID_ID'
  | 'INVALID_DOCUMENT_TYPE'
  | 'DOCUMENT_TYPE_DISABLED'
  | 'REQUIRED_FIELD'
  | 'INVALID_TITLE'
  | 'INVALID_STATUS'
  | 'INVALID_RENDER_STATUS'
  | 'INVALID_VERSION'
  | 'VERSION_NOT_FOUND'
  | 'VERSION_DOCUMENT_MISMATCH'
  | 'VERSION_ORGANIZATION_MISMATCH'
  | 'VERSION_NOT_NEWER'
  | 'VERSION_DUPLICATE'
  | 'DOCUMENT_ORGANIZATION_MISMATCH'
  | 'DRAFT_REQUIRED'
  | 'VERSION_PROTECTED'
  | 'REVIEWED_VERSION_REQUIRES_NEW_VERSION'
  | 'RELATION_ID_DUPLICATE'
  | 'RELATION_TYPE_INVALID'
  | 'RELATION_SELF_REFERENCE'
  | 'RELATION_ORGANIZATION_MISMATCH'
  | 'RELATION_LIMIT_EXCEEDED'
  | 'RELATION_GRAPH_INCOMPLETE'
  | 'RELATION_CYCLE'
  | 'INVALID_SNAPSHOT';

export type DocumentErrorCategory = 'VALIDATION' | 'STATE_CONFLICT' | 'INTEGRITY' | 'RELATION';

export class DocumentInvariantError extends Error {
  constructor(
    readonly code: DocumentErrorCode,
    readonly category: DocumentErrorCategory = 'VALIDATION',
    message: string = code,
  ) {
    super(message);
    this.name = 'DocumentInvariantError';
  }
}

export { DocumentInvariantError as DocumentDomainError };

export interface DocumentRender {
  readonly status: DocumentRenderStatus;
  readonly attemptNo: number;
  readonly fileId: UUID | null;
  readonly failureCode: string | null;
}

export interface DocumentVersion {
  readonly id: UUID;
  readonly documentId: UUID;
  readonly organizationId: UUID;
  readonly versionNo: number;
  readonly status: DocumentStatus;
  readonly title: string;
  readonly snapshotHash: string | null;
  readonly render: DocumentRender;
  readonly reviewOutcome: DocumentReviewOutcome | null;
  readonly submittedAt: string | null;
  readonly submittedBy: UUID | null;
  readonly reviewedAt: string | null;
  readonly reviewedBy: UUID | null;
  readonly createdAt: string;
  readonly createdBy: UUID;
}

export interface DocumentReviewHistoryEntry {
  readonly action: DocumentReviewAction;
  readonly versionId: UUID;
  readonly versionNo: number;
  readonly actorId: UUID;
  readonly occurredAt: string;
}

export interface DocumentRelation {
  readonly id: UUID;
  readonly organizationId: UUID;
  readonly fromDocumentId: UUID;
  readonly toDocumentId: UUID;
  readonly relationType: DocumentRelationType;
}

export interface DocumentMetadata {
  readonly id: UUID;
  readonly organizationId: UUID;
  readonly orderId: UUID;
  readonly documentType: DocumentType;
  /** Internal snapshot alias retained for application ports that use `type`. */
  readonly type: DocumentType;
  readonly status: DocumentStatus;
  readonly title: string;
  readonly ownerUserId: UUID | null;
  readonly businessGroupId: UUID | null;
  readonly number: string | null;
  readonly currentVersionId: UUID;
  readonly currentVersion: DocumentVersion;
  readonly render: DocumentRender;
  readonly relations: readonly DocumentRelation[];
  readonly versions: readonly DocumentVersion[];
  readonly relationGraphComplete: true;
  readonly reviewHistory: readonly DocumentReviewHistoryEntry[];
  readonly lastSubmittedVersionNo: number | null;
  readonly lastSubmittedVersionId: UUID | null;
  readonly lastSubmittedBy: UUID | null;
  readonly lastSubmittedAt: string | null;
  readonly lastReviewedVersionNo: number | null;
  readonly lastReviewedVersionId: UUID | null;
  readonly lastReviewedBy: UUID | null;
  readonly lastReviewedAt: string | null;
  readonly version: number;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly createdBy: UUID;
  readonly updatedBy: UUID;
}

export interface CreateDocumentMetadataInput {
  readonly id: UUID;
  readonly organizationId: UUID;
  readonly orderId: UUID;
  readonly documentType?: DocumentType;
  readonly type?: DocumentType;
  readonly title: string;
  readonly ownerUserId?: UUID | null;
  readonly businessGroupId?: UUID | null;
  readonly versionId: UUID;
  readonly createdAt: string;
  readonly createdBy: UUID;
}

export interface UpdateDocumentDraftInput {
  readonly title?: string;
  readonly ownerUserId?: UUID | null;
}

export interface CreateDocumentVersionInput {
  readonly id: UUID;
  readonly documentId?: UUID;
  readonly organizationId?: UUID;
  readonly versionNo: number | string;
  readonly title?: string;
  readonly snapshotHash?: string | null;
  readonly createdAt: string;
  readonly createdBy: UUID;
}

export interface AddDocumentRelationInput {
  readonly id: UUID;
  readonly relatedDocumentId: UUID;
  readonly relatedDocumentOrganizationId?: UUID;
  readonly organizationId?: UUID;
  readonly relationType: DocumentRelationType;
  readonly existingRelations?: readonly DocumentRelation[];
  readonly relationGraphComplete?: boolean;
}

const DOCUMENT_TYPES = new Set<DocumentType>(['QT', 'PI', 'SC', 'CI']);
const DOCUMENT_STATUSES = new Set<DocumentStatus>(['DRAFT', 'REVIEW_PENDING', 'APPROVED', 'FINALIZED', 'ISSUED', 'VOIDED']);
const RELATION_TYPES = new Set<DocumentRelationType>(['REFERENCES', 'SUPERSEDES', 'DERIVED_FROM']);
const RENDER_STATUSES = new Set<DocumentRenderStatus>(['NOT_REQUESTED', 'QUEUED', 'RENDERING', 'SUCCEEDED', 'FAILED']);
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const HASH_PATTERN = /^[a-f0-9]{64}$/;

export function isDocumentType(value: unknown): value is DocumentType {
  return typeof value === 'string' && DOCUMENT_TYPES.has(value as DocumentType);
}

export function isDocumentStatus(value: unknown): value is DocumentStatus {
  return typeof value === 'string' && DOCUMENT_STATUSES.has(value as DocumentStatus);
}

export function isDocumentRelationType(value: unknown): value is DocumentRelationType {
  return typeof value === 'string' && RELATION_TYPES.has(value as DocumentRelationType);
}

export function isDocumentRenderStatus(value: unknown): value is DocumentRenderStatus {
  return typeof value === 'string' && RENDER_STATUSES.has(value as DocumentRenderStatus);
}

export function assertUuid(value: unknown, code: DocumentErrorCode = 'INVALID_ID'): asserts value is UUID {
  if (typeof value !== 'string' || UUID_PATTERN.test(value) === false) {
    throw new DocumentInvariantError(code, 'VALIDATION');
  }
}

export function normalizeDocumentVersionNumber(value: unknown): number {
  if (typeof value === 'string' && /^[1-9]\d*$/.test(value)) {
    const parsed = Number(value);
    if (Number.isSafeInteger(parsed)) return parsed;
  }
  if (typeof value === 'number' && Number.isSafeInteger(value) && value > 0) return value;
  throw new DocumentInvariantError('INVALID_VERSION', 'VALIDATION');
}

export function createDocumentMetadata(input: CreateDocumentMetadataInput): DocumentMetadata {
  const documentType = resolveDocumentType(input.documentType, input.type);
  assertUuid(input.id);
  assertUuid(input.organizationId);
  assertUuid(input.orderId);
  assertUuid(input.versionId);
  assertUuid(input.createdBy);
  const ownerUserId = readRequiredNullableUuid(input, 'ownerUserId');
  const businessGroupId = readRequiredNullableUuid(input, 'businessGroupId');
  const title = validateTitle(input.title);
  validateTimestamp(input.createdAt);

  const render = emptyRender();
  const version: DocumentVersion = {
    id: input.versionId,
    documentId: input.id,
    organizationId: input.organizationId,
    versionNo: 1,
    status: 'DRAFT',
    title,
    snapshotHash: null,
    render,
    reviewOutcome: null,
    submittedAt: null,
    submittedBy: null,
    reviewedAt: null,
    reviewedBy: null,
    createdAt: input.createdAt,
    createdBy: input.createdBy,
  };
  return {
    id: input.id,
    organizationId: input.organizationId,
    orderId: input.orderId,
    documentType,
    type: documentType,
    status: 'DRAFT',
    title,
    ownerUserId,
    businessGroupId,
    number: null,
    currentVersionId: version.id,
    currentVersion: version,
    render,
    relations: [],
    versions: [version],
    relationGraphComplete: true,
    reviewHistory: [],
    lastSubmittedVersionNo: null,
    lastSubmittedVersionId: null,
    lastSubmittedBy: null,
    lastSubmittedAt: null,
    lastReviewedVersionNo: null,
    lastReviewedVersionId: null,
    lastReviewedBy: null,
    lastReviewedAt: null,
    version: 1,
    createdAt: input.createdAt,
    updatedAt: input.createdAt,
    createdBy: input.createdBy,
    updatedBy: input.createdBy,
  };
}

export function assertDocumentMetadata(value: unknown): DocumentMetadata {
  if (isRecord(value) === false) throw new DocumentInvariantError('INVALID_SNAPSHOT', 'INTEGRITY');
  const documentType = resolveDocumentType(value.documentType, value.type);
  const documentId = assertAndReturnUuid(value.id);
  const documentOrganizationId = assertAndReturnUuid(value.organizationId);
  assertUuid(value.id);
  assertUuid(value.organizationId);
  assertUuid(value.orderId);
  assertUuid(value.currentVersionId);
  assertUuid(value.createdBy);
  assertUuid(value.updatedBy);
  const ownerUserId = readRequiredNullableUuid(value, 'ownerUserId');
  const businessGroupId = readRequiredNullableUuid(value, 'businessGroupId');
  if (value.relationGraphComplete !== true) {
    throw new DocumentInvariantError('RELATION_GRAPH_INCOMPLETE', 'RELATION');
  }
  const status = assertStatus(value.status);
  const title = validateTitle(value.title);
  const number = value.number === null ? null : validateDocumentNumber(value.number);
  const version = normalizePositiveAggregateVersion(value.version);
  validateTimestamp(value.createdAt);
  validateTimestamp(value.updatedAt);

  if (Array.isArray(value.versions) === false || value.versions.length === 0) {
    throw new DocumentInvariantError('REQUIRED_FIELD', 'VALIDATION');
  }
  const versions = value.versions.map((candidate) => assertDocumentVersion(candidate));
  const versionIds = new Set<string>();
  const versionNumbers = new Set<number>();
  for (const candidate of versions) {
    if (candidate.documentId !== value.id) throw new DocumentInvariantError('VERSION_DOCUMENT_MISMATCH', 'INTEGRITY');
    if (candidate.organizationId !== value.organizationId) throw new DocumentInvariantError('VERSION_ORGANIZATION_MISMATCH', 'INTEGRITY');
    if (versionIds.has(candidate.id)) throw new DocumentInvariantError('VERSION_DUPLICATE', 'INTEGRITY');
    if (versionNumbers.has(candidate.versionNo)) throw new DocumentInvariantError('VERSION_DUPLICATE', 'INTEGRITY');
    versionIds.add(candidate.id);
    versionNumbers.add(candidate.versionNo);
  }
  const sortedVersions = [...versions].sort((left, right) => left.versionNo - right.versionNo);
  const latestVersion = sortedVersions.at(-1);
  if (latestVersion === undefined) throw new DocumentInvariantError('REQUIRED_FIELD', 'VALIDATION');
  for (const [index, candidate] of sortedVersions.entries()) {
    if (candidate.versionNo !== index + 1) throw new DocumentInvariantError('VERSION_NOT_NEWER', 'INTEGRITY');
  }
  const currentVersion = versions.find((candidate) => candidate.id === value.currentVersionId);
  if (currentVersion === undefined) throw new DocumentInvariantError('VERSION_NOT_FOUND', 'INTEGRITY');
  if (currentVersion.versionNo !== latestVersion.versionNo) {
    throw new DocumentInvariantError('INVALID_SNAPSHOT', 'INTEGRITY');
  }
  if (currentVersion.status !== status) throw new DocumentInvariantError('INVALID_STATUS', 'INTEGRITY');
  if (currentVersion.title !== title) throw new DocumentInvariantError('INVALID_SNAPSHOT', 'INTEGRITY');
  if (isRecord(value.currentVersion) === false || value.currentVersion.id !== currentVersion.id) {
    throw new DocumentInvariantError('VERSION_NOT_FOUND', 'INTEGRITY');
  }
  const currentVersionCopy = assertDocumentVersion(value.currentVersion);
  if (JSON.stringify(currentVersionCopy) !== JSON.stringify(currentVersion)) {
    throw new DocumentInvariantError('INVALID_SNAPSHOT', 'INTEGRITY');
  }
  const render = assertDocumentRender(value.render);
  if (JSON.stringify(render) !== JSON.stringify(currentVersion.render)) {
    throw new DocumentInvariantError('INVALID_SNAPSHOT', 'INTEGRITY');
  }
  for (const candidate of versions) assertVersionReviewState(candidate);
  const reviewHistory = assertReviewHistory(value.reviewHistory, versions);
  assertReviewHistoryMatchesVersions(reviewHistory, versions);
  const submittedMarker = readReviewMarker(value, 'lastSubmitted', versions, reviewHistory, 'SUBMITTED');
  const reviewedMarker = readReviewMarker(value, 'lastReviewed', versions, reviewHistory, 'REVIEWED');

  const relationInput = value.relations;
  if (Array.isArray(relationInput) === false || relationInput.length > MAX_DOCUMENT_RELATIONS) {
    throw new DocumentInvariantError('RELATION_LIMIT_EXCEEDED', 'RELATION');
  }
  const relations = relationInput.map((relation) => assertDocumentRelation(relation, documentId, documentOrganizationId));
  validateDocumentRelationGraph(relations, { complete: true });

  return {
    id: value.id,
    organizationId: value.organizationId,
    orderId: value.orderId,
    documentType,
    type: documentType,
    status,
    title,
    ownerUserId: ownerUserId === null ? null : ownerUserId,
    businessGroupId: businessGroupId === null ? null : businessGroupId,
    number,
    currentVersionId: value.currentVersionId,
    currentVersion: currentVersionCopy,
    render,
    relations,
    versions,
    relationGraphComplete: true,
    reviewHistory,
    lastSubmittedVersionNo: submittedMarker.versionNo,
    lastSubmittedVersionId: submittedMarker.versionId,
    lastSubmittedBy: submittedMarker.actorId,
    lastSubmittedAt: submittedMarker.occurredAt,
    lastReviewedVersionNo: reviewedMarker.versionNo,
    lastReviewedVersionId: reviewedMarker.versionId,
    lastReviewedBy: reviewedMarker.actorId,
    lastReviewedAt: reviewedMarker.occurredAt,
    version,
    createdAt: value.createdAt,
    updatedAt: value.updatedAt,
    createdBy: value.createdBy,
    updatedBy: value.updatedBy,
  };
}

export function cloneDocumentMetadata(document: DocumentMetadata): DocumentMetadata {
  return assertDocumentMetadata(document);
}

export function updateDocumentDraft(document: DocumentMetadata, changes: UpdateDocumentDraftInput): DocumentMetadata {
  const current = assertDocumentMetadata(document);
  if (current.status !== 'DRAFT' || current.currentVersion.status !== 'DRAFT') {
    throw new DocumentInvariantError('DRAFT_REQUIRED', 'STATE_CONFLICT');
  }
  if (current.currentVersion.reviewOutcome === 'REJECTED'
    || current.currentVersion.submittedAt !== null
    || current.currentVersion.submittedBy !== null
    || current.currentVersion.reviewedAt !== null
    || current.currentVersion.reviewedBy !== null
    || (current.lastReviewedVersionNo !== null && current.currentVersion.versionNo <= current.lastReviewedVersionNo)) {
    throw new DocumentInvariantError('REVIEWED_VERSION_REQUIRES_NEW_VERSION', 'STATE_CONFLICT');
  }
  if (Object.keys(changes).length === 0) throw new DocumentInvariantError('REQUIRED_FIELD', 'VALIDATION');
  const title = changes.title === undefined ? current.title : validateTitle(changes.title);
  const ownerUserId = Object.prototype.hasOwnProperty.call(changes, 'ownerUserId')
    ? readNullableUuidInput(changes, 'ownerUserId')
    : current.ownerUserId;
  const version: DocumentVersion = { ...current.currentVersion, title };
  return {
    ...current,
    title,
    ownerUserId: ownerUserId ?? null,
    currentVersion: version,
    versions: current.versions.map((candidate) => candidate.id === version.id ? version : { ...candidate, render: { ...candidate.render } }),
    version: current.version + 1,
  };
}

export function createDocumentVersion(document: DocumentMetadata, input: CreateDocumentVersionInput): DocumentMetadata {
  const current = assertDocumentMetadata(document);
  if (current.status !== 'DRAFT') throw new DocumentInvariantError('VERSION_PROTECTED', 'STATE_CONFLICT');
  assertUuid(input.id);
  if (input.documentId !== undefined) {
    assertUuid(input.documentId);
    if (input.documentId !== current.id) throw new DocumentInvariantError('VERSION_DOCUMENT_MISMATCH', 'INTEGRITY');
  }
  if (input.organizationId !== undefined) {
    assertUuid(input.organizationId);
    if (input.organizationId !== current.organizationId) throw new DocumentInvariantError('VERSION_ORGANIZATION_MISMATCH', 'INTEGRITY');
  }
  assertUuid(input.createdBy);
  validateTimestamp(input.createdAt);
  const versionNo = normalizeDocumentVersionNumber(input.versionNo);
  if (current.versions.some((candidate) => candidate.id === input.id)) throw new DocumentInvariantError('VERSION_DUPLICATE', 'INTEGRITY');
  const maxVersionNo = Math.max(...current.versions.map((candidate) => candidate.versionNo));
  if (versionNo !== maxVersionNo + 1) throw new DocumentInvariantError('VERSION_NOT_NEWER', 'STATE_CONFLICT');
  if (current.lastReviewedVersionNo !== null && versionNo <= current.lastReviewedVersionNo) {
    throw new DocumentInvariantError('VERSION_NOT_NEWER', 'STATE_CONFLICT');
  }
  const title = input.title === undefined ? current.title : validateTitle(input.title);
  const render = emptyRender();
  const version: DocumentVersion = {
    id: input.id,
    documentId: current.id,
    organizationId: current.organizationId,
    versionNo,
    status: 'DRAFT',
    title,
    snapshotHash: input.snapshotHash === undefined || input.snapshotHash === null ? null : validateSnapshotHash(input.snapshotHash),
    render,
    reviewOutcome: null,
    submittedAt: null,
    submittedBy: null,
    reviewedAt: null,
    reviewedBy: null,
    createdAt: input.createdAt,
    createdBy: input.createdBy,
  };
  return {
    ...current,
    title,
    currentVersionId: version.id,
    currentVersion: version,
    render,
    versions: [...current.versions.map((candidate) => ({ ...candidate, render: { ...candidate.render } })), version],
    version: current.version + 1,
  };
}

export function addDocumentRelation(document: DocumentMetadata, input: AddDocumentRelationInput): DocumentMetadata {
  const current = assertDocumentMetadata(document);
  assertUuid(input.id);
  assertUuid(input.relatedDocumentId);
  const relatedOrganizationId = input.relatedDocumentOrganizationId ?? input.organizationId;
  assertUuid(relatedOrganizationId);
  if (relatedOrganizationId !== current.organizationId) {
    throw new DocumentInvariantError('RELATION_ORGANIZATION_MISMATCH', 'RELATION');
  }
  if (input.relatedDocumentId === current.id) throw new DocumentInvariantError('RELATION_SELF_REFERENCE', 'RELATION');
  if (isDocumentRelationType(input.relationType) === false) throw new DocumentInvariantError('RELATION_TYPE_INVALID', 'RELATION');
  if (current.relations.length >= MAX_DOCUMENT_RELATIONS) throw new DocumentInvariantError('RELATION_LIMIT_EXCEEDED', 'RELATION');
  if (current.relations.some((relation) => relation.id === input.id)) throw new DocumentInvariantError('RELATION_ID_DUPLICATE', 'RELATION');
  const relation: DocumentRelation = {
    id: input.id,
    organizationId: current.organizationId,
    fromDocumentId: current.id,
    toDocumentId: input.relatedDocumentId,
    relationType: input.relationType,
  };
  if (input.relationGraphComplete !== true || Array.isArray(input.existingRelations) === false) {
    throw new DocumentInvariantError('RELATION_GRAPH_INCOMPLETE', 'RELATION');
  }
  const graph = [...input.existingRelations, relation];
  validateDocumentRelationGraph(graph, { complete: true });
  return { ...current, relations: [...current.relations, relation], version: current.version + 1 };
}

export function assertDocumentRelation(value: unknown, sourceDocumentId?: UUID, organizationId?: UUID): DocumentRelation {
  if (isRecord(value) === false) throw new DocumentInvariantError('INVALID_SNAPSHOT', 'RELATION');
  assertUuid(value.id);
  assertUuid(value.organizationId);
  assertUuid(value.fromDocumentId);
  assertUuid(value.toDocumentId);
  if (organizationId !== undefined && value.organizationId !== organizationId) {
    throw new DocumentInvariantError('RELATION_ORGANIZATION_MISMATCH', 'RELATION');
  }
  if (sourceDocumentId !== undefined && value.fromDocumentId !== sourceDocumentId) {
    throw new DocumentInvariantError('INVALID_SNAPSHOT', 'RELATION');
  }
  if (value.fromDocumentId === value.toDocumentId) throw new DocumentInvariantError('RELATION_SELF_REFERENCE', 'RELATION');
  if (isDocumentRelationType(value.relationType) === false) throw new DocumentInvariantError('RELATION_TYPE_INVALID', 'RELATION');
  return {
    id: value.id,
    organizationId: value.organizationId,
    fromDocumentId: value.fromDocumentId,
    toDocumentId: value.toDocumentId,
    relationType: value.relationType,
  };
}

export function validateDocumentRelationGraph(
  relations: readonly DocumentRelation[],
  options: { readonly complete?: boolean } = {},
): readonly DocumentRelation[] {
  if (options.complete !== true) throw new DocumentInvariantError('RELATION_GRAPH_INCOMPLETE', 'RELATION');
  if (Array.isArray(relations) === false || relations.length > MAX_DOCUMENT_RELATIONS) {
    throw new DocumentInvariantError('RELATION_LIMIT_EXCEEDED', 'RELATION');
  }
  const ids = new Set<string>();
  const supersedes = new Map<string, string[]>();
  let graphOrganizationId: UUID | undefined;
  for (const relation of relations) {
    const validated = assertDocumentRelation(relation);
    if (graphOrganizationId === undefined) graphOrganizationId = validated.organizationId;
    if (validated.organizationId !== graphOrganizationId) {
      throw new DocumentInvariantError('RELATION_ORGANIZATION_MISMATCH', 'RELATION');
    }
    if (ids.has(validated.id)) throw new DocumentInvariantError('RELATION_ID_DUPLICATE', 'RELATION');
    ids.add(validated.id);
    if (validated.relationType === 'SUPERSEDES') {
      const targets = supersedes.get(validated.fromDocumentId) ?? [];
      targets.push(validated.toDocumentId);
      supersedes.set(validated.fromDocumentId, targets);
    }
  }
  const visiting = new Set<string>();
  const visited = new Set<string>();
  const visit = (documentId: string): void => {
    if (visiting.has(documentId)) throw new DocumentInvariantError('RELATION_CYCLE', 'RELATION');
    if (visited.has(documentId)) return;
    visiting.add(documentId);
    for (const target of supersedes.get(documentId) ?? []) visit(target);
    visiting.delete(documentId);
    visited.add(documentId);
  };
  for (const documentId of supersedes.keys()) visit(documentId);
  return relations.map((relation) => ({ ...relation }));
}

export function isValidSnapshotHash(value: unknown): value is string {
  return typeof value === 'string' && HASH_PATTERN.test(value);
}

export const rebuildDocumentMetadata = assertDocumentMetadata;
export const validateDocumentMetadata = assertDocumentMetadata;
export const createDocument = createDocumentMetadata;
export const updateDraftDocument = updateDocumentDraft;
export const createVersion = createDocumentVersion;
export const addRelation = addDocumentRelation;
export const validateRelations = validateDocumentRelationGraph;

export function emptyRender(): DocumentRender {
  return { status: 'NOT_REQUESTED', attemptNo: 0, fileId: null, failureCode: null };
}

export function assertDocumentRender(value: unknown): DocumentRender {
  if (isRecord(value) === false || isDocumentRenderStatus(value.status) === false) {
    throw new DocumentInvariantError('INVALID_RENDER_STATUS', 'VALIDATION');
  }
  if (!Object.prototype.hasOwnProperty.call(value, 'fileId')
    || !Object.prototype.hasOwnProperty.call(value, 'failureCode')
    || value.fileId === undefined
    || value.failureCode === undefined) {
    throw new DocumentInvariantError('INVALID_RENDER_STATUS', 'VALIDATION');
  }
  if (typeof value.attemptNo !== 'number' || Number.isSafeInteger(value.attemptNo) === false || value.attemptNo < 0) {
    throw new DocumentInvariantError('INVALID_RENDER_STATUS', 'VALIDATION');
  }
  const fileId = value.fileId === null ? null : assertAndReturnUuid(value.fileId);
  const failureCode = value.failureCode;
  if (failureCode !== null && (typeof failureCode !== 'string' || failureCode.trim().length === 0)) {
    throw new DocumentInvariantError('INVALID_RENDER_STATUS', 'VALIDATION');
  }
  if ((value.status === 'NOT_REQUESTED' || value.status === 'QUEUED' || value.status === 'RENDERING')
    && (fileId !== null || failureCode !== null)) {
    throw new DocumentInvariantError('INVALID_RENDER_STATUS', 'INTEGRITY');
  }
  if (value.status === 'SUCCEEDED' && (value.attemptNo < 1 || fileId === null || failureCode !== null)) {
    throw new DocumentInvariantError('INVALID_RENDER_STATUS', 'INTEGRITY');
  }
  if (value.status === 'FAILED' && (value.attemptNo < 1 || fileId !== null || failureCode === null)) {
    throw new DocumentInvariantError('INVALID_RENDER_STATUS', 'INTEGRITY');
  }
  return {
    status: value.status,
    attemptNo: value.attemptNo,
    fileId: fileId === null ? null : fileId,
    failureCode: failureCode === null ? null : failureCode,
  };
}

export function assertDocumentVersion(value: unknown): DocumentVersion {
  if (isRecord(value) === false) throw new DocumentInvariantError('INVALID_SNAPSHOT', 'INTEGRITY');
  assertUuid(value.id);
  assertUuid(value.documentId);
  assertUuid(value.organizationId);
  const versionNo = normalizeDocumentVersionNumber(value.versionNo);
  const status = assertStatus(value.status);
  const title = validateTitle(value.title);
  const snapshotHash = value.snapshotHash === null ? null : validateSnapshotHash(value.snapshotHash);
  const render = assertDocumentRender(value.render);
  const reviewOutcome = value.reviewOutcome === null ? null : assertReviewOutcome(value.reviewOutcome);
  const submittedAt = readRequiredNullableTimestamp(value, 'submittedAt');
  const submittedBy = readRequiredNullableUuid(value, 'submittedBy');
  const reviewedAt = readRequiredNullableTimestamp(value, 'reviewedAt');
  const reviewedBy = readRequiredNullableUuid(value, 'reviewedBy');
  if (typeof value.createdAt !== 'string' || value.createdAt.trim().length === 0) throw new DocumentInvariantError('REQUIRED_FIELD', 'VALIDATION');
  assertUuid(value.createdBy);
  return {
    id: value.id,
    documentId: value.documentId,
    organizationId: value.organizationId,
    versionNo,
    status,
    title,
    snapshotHash,
    render,
    reviewOutcome,
    submittedAt,
    submittedBy,
    reviewedAt,
    reviewedBy,
    createdAt: value.createdAt,
    createdBy: value.createdBy,
  };
}

function resolveDocumentType(documentType: unknown, type: unknown): DocumentType {
  const resolved = documentType ?? type;
  if (documentType !== undefined && type !== undefined && documentType !== type) {
    throw new DocumentInvariantError('INVALID_DOCUMENT_TYPE', 'INTEGRITY');
  }
  if (resolved === 'PL') throw new DocumentInvariantError('DOCUMENT_TYPE_DISABLED', 'VALIDATION');
  if (isDocumentType(resolved) === false) throw new DocumentInvariantError('INVALID_DOCUMENT_TYPE', 'VALIDATION');
  return resolved;
}

function assertStatus(value: unknown): DocumentStatus {
  if (isDocumentStatus(value) === false) throw new DocumentInvariantError('INVALID_STATUS', 'VALIDATION');
  return value;
}

function assertReviewOutcome(value: unknown): DocumentReviewOutcome {
  if (value !== 'APPROVED' && value !== 'REJECTED') throw new DocumentInvariantError('INVALID_SNAPSHOT', 'VALIDATION');
  return value;
}

function assertVersionReviewState(version: DocumentVersion): void {
  const submittedPairComplete = (version.submittedAt === null) === (version.submittedBy === null);
  const reviewedPairComplete = (version.reviewedAt === null) === (version.reviewedBy === null);
  if (!submittedPairComplete || !reviewedPairComplete) {
    throw new DocumentInvariantError('INVALID_SNAPSHOT', 'INTEGRITY');
  }
  if (version.reviewOutcome === null && version.reviewedAt !== null) {
    throw new DocumentInvariantError('INVALID_SNAPSHOT', 'INTEGRITY');
  }
  if (version.reviewOutcome !== null && (version.submittedAt === null || version.reviewedAt === null)) {
    throw new DocumentInvariantError('INVALID_SNAPSHOT', 'INTEGRITY');
  }
  if (version.status === 'DRAFT' && version.reviewOutcome === 'APPROVED') {
    throw new DocumentInvariantError('INVALID_SNAPSHOT', 'INTEGRITY');
  }
  if (version.status === 'DRAFT'
    && version.reviewOutcome === null
    && (version.submittedAt !== null
      || version.submittedBy !== null
      || version.reviewedAt !== null
      || version.reviewedBy !== null)) {
    throw new DocumentInvariantError('INVALID_SNAPSHOT', 'INTEGRITY');
  }
  if (version.status === 'REVIEW_PENDING' && (version.reviewOutcome !== null || version.submittedAt === null || version.reviewedAt !== null)) {
    throw new DocumentInvariantError('INVALID_SNAPSHOT', 'INTEGRITY');
  }
  if ((version.status === 'APPROVED' || version.status === 'FINALIZED' || version.status === 'ISSUED')
    && (version.reviewOutcome !== 'APPROVED' || version.submittedAt === null || version.reviewedAt === null)) {
    throw new DocumentInvariantError('INVALID_SNAPSHOT', 'INTEGRITY');
  }
}

function assertReviewHistory(value: unknown, versions: readonly DocumentVersion[]): readonly DocumentReviewHistoryEntry[] {
  if (Array.isArray(value) === false) throw new DocumentInvariantError('REQUIRED_FIELD', 'VALIDATION');
  const versionById = new Map(versions.map((version) => [version.id, version]));
  return value.map((candidate) => {
    if (isRecord(candidate) === false) throw new DocumentInvariantError('INVALID_SNAPSHOT', 'INTEGRITY');
    if (candidate.action !== 'SUBMITTED' && candidate.action !== 'APPROVED' && candidate.action !== 'REJECTED') {
      throw new DocumentInvariantError('INVALID_SNAPSHOT', 'INTEGRITY');
    }
    const versionId = assertAndReturnUuid(candidate.versionId);
    const version = versionById.get(versionId);
    const versionNo = normalizeDocumentVersionNumber(candidate.versionNo);
    if (version === undefined || version.versionNo !== versionNo) {
      throw new DocumentInvariantError('INVALID_SNAPSHOT', 'INTEGRITY');
    }
    const actorId = assertAndReturnUuid(candidate.actorId);
    validateTimestamp(candidate.occurredAt);
    return {
      action: candidate.action,
      versionId,
      versionNo,
      actorId,
      occurredAt: candidate.occurredAt,
    };
  });
}

function assertReviewHistoryMatchesVersions(
  history: readonly DocumentReviewHistoryEntry[],
  versions: readonly DocumentVersion[],
): void {
  const eventsByVersion = new Map<string, DocumentReviewHistoryEntry[]>();
  for (const event of history) {
    const events = eventsByVersion.get(event.versionId) ?? [];
    if (events.some((candidate) => candidate.action === event.action
      || (event.action !== 'SUBMITTED' && candidate.action !== 'SUBMITTED'))) {
      throw new DocumentInvariantError('INVALID_SNAPSHOT', 'INTEGRITY');
    }
    events.push(event);
    eventsByVersion.set(event.versionId, events);
  }
  for (const version of versions) {
    const events = eventsByVersion.get(version.id) ?? [];
    const submitted = events.find((event) => event.action === 'SUBMITTED');
    const reviewed = events.find((event) => event.action === 'APPROVED' || event.action === 'REJECTED');
    if (version.submittedBy === null) {
      if (submitted !== undefined) throw new DocumentInvariantError('INVALID_SNAPSHOT', 'INTEGRITY');
    } else if (submitted === undefined
      || submitted.actorId !== version.submittedBy
      || submitted.occurredAt !== version.submittedAt) {
      throw new DocumentInvariantError('INVALID_SNAPSHOT', 'INTEGRITY');
    }
    if (version.reviewedBy === null) {
      if (reviewed !== undefined) throw new DocumentInvariantError('INVALID_SNAPSHOT', 'INTEGRITY');
    } else if (reviewed === undefined
      || reviewed.action !== version.reviewOutcome
      || reviewed.actorId !== version.reviewedBy
      || reviewed.occurredAt !== version.reviewedAt) {
      throw new DocumentInvariantError('INVALID_SNAPSHOT', 'INTEGRITY');
    }
    if (reviewed !== undefined && (submitted === undefined || history.indexOf(submitted) > history.indexOf(reviewed))) {
      throw new DocumentInvariantError('INVALID_SNAPSHOT', 'INTEGRITY');
    }
  }
}

function readReviewMarker(
  value: Record<string, unknown>,
  prefix: 'lastSubmitted' | 'lastReviewed',
  versions: readonly DocumentVersion[],
  history: readonly DocumentReviewHistoryEntry[],
  kind: 'SUBMITTED' | 'REVIEWED',
): { readonly versionNo: number | null; readonly versionId: UUID | null; readonly actorId: UUID | null; readonly occurredAt: string | null } {
  const versionNo = readRequiredNullableVersion(value, `${prefix}VersionNo`);
  const versionId = readRequiredNullableUuid(value, `${prefix}VersionId`);
  const actorId = readRequiredNullableUuid(value, `${prefix}By`);
  const occurredAt = readRequiredNullableTimestamp(value, `${prefix}At`);
  const values = [versionNo, versionId, actorId, occurredAt];
  if (values.some((candidate) => candidate === null) && values.some((candidate) => candidate !== null)) {
    throw new DocumentInvariantError('INVALID_SNAPSHOT', 'INTEGRITY');
  }
  const events = history.filter((event) => kind === 'SUBMITTED' ? event.action === 'SUBMITTED' : event.action !== 'SUBMITTED');
  const latest = events.at(-1);
  if (latest === undefined) {
    if (values.some((candidate) => candidate !== null)) throw new DocumentInvariantError('INVALID_SNAPSHOT', 'INTEGRITY');
    return { versionNo: null, versionId: null, actorId: null, occurredAt: null };
  }
  if (versionNo !== latest.versionNo || versionId !== latest.versionId || actorId !== latest.actorId || occurredAt !== latest.occurredAt) {
    throw new DocumentInvariantError('INVALID_SNAPSHOT', 'INTEGRITY');
  }
  if (versions.every((version) => version.id !== versionId || version.versionNo !== versionNo)) {
    throw new DocumentInvariantError('INVALID_SNAPSHOT', 'INTEGRITY');
  }
  return { versionNo, versionId, actorId, occurredAt };
}

function validateTitle(value: unknown): string {
  if (typeof value !== 'string' || value.trim().length === 0 || value.length > DOCUMENT_TITLE_MAX_LENGTH) {
    throw new DocumentInvariantError('INVALID_TITLE', 'VALIDATION');
  }
  return value;
}

function validateDocumentNumber(value: unknown): string {
  if (typeof value !== 'string' || value.trim().length === 0 || value.length > 64) {
    throw new DocumentInvariantError('REQUIRED_FIELD', 'VALIDATION');
  }
  return value;
}

function validateSnapshotHash(value: unknown): string {
  if (isValidSnapshotHash(value) === false) throw new DocumentInvariantError('INVALID_SNAPSHOT', 'VALIDATION');
  return value;
}

function validateTimestamp(value: unknown): asserts value is string {
  if (typeof value !== 'string' || value.trim().length === 0) throw new DocumentInvariantError('REQUIRED_FIELD', 'VALIDATION');
}

function readNullableUuidInput(record: object, key: string): UUID | null {
  const descriptor = Object.getOwnPropertyDescriptor(record, key);
  if (descriptor === undefined) return null;
  if (descriptor.value === null) return null;
  if (descriptor.value === undefined) throw new DocumentInvariantError('REQUIRED_FIELD', 'VALIDATION');
  assertUuid(descriptor.value);
  return descriptor.value;
}

function readRequiredNullableUuid(record: object, key: string): UUID | null {
  const descriptor = Object.getOwnPropertyDescriptor(record, key);
  if (descriptor === undefined || descriptor.value === undefined) {
    throw new DocumentInvariantError('REQUIRED_FIELD', 'VALIDATION');
  }
  if (descriptor.value === null) return null;
  assertUuid(descriptor.value);
  return descriptor.value;
}

function readRequiredNullableVersion(record: object, key: string): number | null {
  const descriptor = Object.getOwnPropertyDescriptor(record, key);
  if (descriptor === undefined || descriptor.value === undefined) {
    throw new DocumentInvariantError('REQUIRED_FIELD', 'VALIDATION');
  }
  return descriptor.value === null ? null : normalizeDocumentVersionNumber(descriptor.value);
}

function readRequiredNullableTimestamp(record: object, key: string): string | null {
  const descriptor = Object.getOwnPropertyDescriptor(record, key);
  if (descriptor === undefined || descriptor.value === undefined) {
    throw new DocumentInvariantError('REQUIRED_FIELD', 'VALIDATION');
  }
  if (descriptor.value === null) return null;
  validateTimestamp(descriptor.value);
  return descriptor.value;
}

function assertAndReturnUuid(value: unknown): UUID {
  assertUuid(value);
  return value;
}

function normalizePositiveAggregateVersion(value: unknown): number {
  return normalizeDocumentVersionNumber(value);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && Array.isArray(value) === false;
}
