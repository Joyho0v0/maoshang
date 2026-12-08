import type {
  DocumentRelation,
  DocumentRender,
  DocumentReviewAction,
  DocumentStatus,
  DocumentType,
  UUID,
} from '../domain/document.js';

export type Version = string;
export type SourceKind = 'ORDER' | 'CUSTOMER' | 'CATALOG' | 'RECEIVABLES' | 'DELIVERY' | 'DOCUMENT' | 'CONFIGURATION' | 'FILE';

export type ReadResult<T> =
  | { readonly kind: 'FOUND'; readonly value: T }
  | { readonly kind: 'NOT_VISIBLE' }
  | { readonly kind: 'UNAVAILABLE'; readonly dependency: SourceKind }
  | { readonly kind: 'INTEGRITY_ERROR'; readonly code?: string };

export interface AuthorizationPrincipal {
  readonly id: UUID;
  readonly organizationId: UUID;
  readonly permissions: ReadonlySet<string>;
  readonly authzVersion?: number;
}

export interface ReadContext {
  readonly principal: AuthorizationPrincipal;
  readonly requestId: UUID;
  readonly traceId: string;
}

/** The transaction owner creates and binds this view to one PoolClient. */
export interface ReadView {
  readonly transactionIdentity: string;
}

export interface SourceStamp {
  readonly kind: SourceKind;
  readonly id: UUID;
  readonly version: Version;
}

export type DocumentRenderSnapshot = DocumentRender;

export interface DocumentReviewHistorySnapshot {
  readonly action: DocumentReviewAction;
  readonly versionId: UUID;
  readonly versionNo: number;
  readonly actorId: UUID;
  readonly occurredAt: string;
}

export interface DocumentVersionSnapshot {
  readonly organizationId: UUID;
  readonly documentId: UUID;
  readonly id: UUID;
  readonly versionNo: number;
  readonly status: DocumentStatus;
  readonly title: string;
  readonly schemaVersion: string | null;
  readonly templateKey: string | null;
  readonly templateVersion: Version | null;
  readonly content: Readonly<Record<string, unknown>> | null;
  readonly contentHash: string | null;
  readonly reviewOutcome: 'APPROVED' | 'REJECTED' | null;
  readonly submittedAt: string | null;
  readonly submittedBy: UUID | null;
  readonly reviewedAt: string | null;
  readonly reviewedBy: UUID | null;
  readonly render: DocumentRenderSnapshot;
  readonly createdAt: string;
  readonly createdBy: UUID;
}

export interface DocumentVersionHistorySnapshot {
  /** The provider guarantees that this collection contains every version. */
  readonly complete: true;
  readonly versions: readonly DocumentVersionSnapshot[];
}

export interface DocumentMetadataSnapshot {
  readonly organizationId: UUID;
  readonly id: UUID;
  readonly orderId: UUID;
  readonly type: DocumentType;
  readonly status: DocumentStatus;
  readonly title: string;
  readonly ownerUserId: UUID | null;
  readonly businessGroupId: UUID | null;
  readonly version: Version;
  readonly currentVersionId: UUID;
  readonly number: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly createdBy: UUID;
  readonly updatedBy: UUID;
  readonly currentVersion: DocumentVersionSnapshot;
  /** A complete collection; a partial/outgoing-only read is not valid here. */
  readonly versions: readonly DocumentVersionSnapshot[];
  readonly versionHistoryComplete: true;
  readonly render: DocumentRenderSnapshot;
  readonly relations: readonly DocumentRelation[];
  readonly relationGraphComplete: true;
  readonly reviewHistory: readonly DocumentReviewHistorySnapshot[];
  readonly lastSubmittedVersionNo: number | null;
  readonly lastSubmittedVersionId: UUID | null;
  readonly lastSubmittedBy: UUID | null;
  readonly lastSubmittedAt: string | null;
  readonly lastReviewedVersionNo: number | null;
  readonly lastReviewedVersionId: UUID | null;
  readonly lastReviewedBy: UUID | null;
  readonly lastReviewedAt: string | null;
}

export interface DocumentRelationCheckSnapshot {
  readonly complete: boolean;
  readonly source: {
    readonly organizationId: UUID;
    readonly documentId: UUID;
    readonly version: Version;
    readonly visible: boolean;
  };
  readonly target: {
    readonly organizationId: UUID;
    readonly documentId: UUID;
    readonly version: Version;
    readonly visible: boolean;
  };
  readonly supersedesGraph: readonly DocumentRelation[];
}

export interface DocumentMetadataReader {
  load(context: ReadContext, input: { readonly documentId: UUID }, view: ReadView): Promise<ReadResult<DocumentMetadataSnapshot>>;
  loadVersion(
    context: ReadContext,
    input: { readonly documentId: UUID; readonly versionId: UUID },
    view: ReadView,
  ): Promise<ReadResult<DocumentVersionSnapshot>>;
  loadReviewHistory(
    context: ReadContext,
    input: { readonly documentId: UUID },
    view: ReadView,
  ): Promise<ReadResult<readonly DocumentReviewHistorySnapshot[]>>;
  loadVersions(
    context: ReadContext,
    input: { readonly documentId: UUID },
    view: ReadView,
  ): Promise<ReadResult<DocumentVersionHistorySnapshot>>;
}

export interface DocumentRelationReader {
  loadTargetsAndGraph(
    context: ReadContext,
    input: { readonly documentId: UUID; readonly targetDocumentId: UUID; readonly relationType: 'REFERENCES' | 'SUPERSEDES' | 'DERIVED_FROM' },
    view: ReadView,
  ): Promise<ReadResult<DocumentRelationCheckSnapshot>>;
}

export interface DocumentSourceSnapshot {
  readonly schemaVersion: 'documents-source-v1';
  readonly organizationId: UUID;
  readonly orderId: UUID;
  readonly documentType: DocumentType;
  readonly sources: readonly SourceStamp[];
  readonly order: SourceSection<Readonly<Record<string, unknown>>>;
  readonly buyer: SourceSection<Readonly<Record<string, unknown>>>;
  readonly seller: SourceSection<Readonly<Record<string, unknown>>>;
  readonly template: SourceSection<Readonly<Record<string, unknown>>>;
  readonly receivables: SourceSection<Readonly<Record<string, unknown>>>;
  readonly fulfillment: SourceSection<Readonly<Record<string, unknown>>>;
  readonly relatedDocuments: SourceSection<Readonly<Record<string, unknown>>>;
}

export type SourceSection<T> =
  | { readonly kind: 'PRESENT'; readonly value: T }
  | { readonly kind: 'NOT_APPLICABLE' };

export interface DocumentSourceSnapshotReader {
  read(
    context: ReadContext,
    input: { readonly orderId: UUID; readonly documentType: DocumentType },
    view: ReadView,
  ): Promise<ReadResult<DocumentSourceSnapshot>>;
  checkVersions(
    context: ReadContext,
    sources: readonly SourceStamp[],
    view: ReadView,
  ): Promise<ReadResult<{ readonly unchanged: boolean }>>;
}

export interface DocumentOrderFacts {
  readonly organizationId: UUID;
  readonly orderId: UUID;
  readonly complete: true;
  readonly protectedVersions: readonly {
    readonly documentId: UUID;
    readonly versionId: UUID;
    readonly documentType: DocumentType;
    readonly status: 'FINALIZED' | 'ISSUED' | 'VOIDED';
    readonly version: Version;
    readonly contentHash: string;
    readonly protectionOrigin: 'FINALIZED' | 'ISSUED';
    readonly transitionId: UUID;
  }[];
}

export interface DocumentFactsReader {
  readForOrder(context: ReadContext, input: { readonly orderId: UUID }, view: ReadView): Promise<ReadResult<DocumentOrderFacts>>;
}

export type DocumentFilePurpose = 'RENDERED_OUTPUT';
export type DocumentFileAction = 'READ' | 'DOWNLOAD' | 'LINK' | 'UNLINK';

export interface DocumentFileAuthorizationFacts {
  readonly organizationId: UUID;
  readonly documentId: UUID;
  readonly documentVersionId: UUID;
  readonly documentVersion: Version;
  readonly ownerUserId: UUID | null;
  readonly businessGroupId: UUID | null;
  readonly documentStatus: DocumentStatus;
  readonly renderStatus: 'NOT_REQUESTED' | 'QUEUED' | 'RENDERING' | 'SUCCEEDED' | 'FAILED';
  readonly fileId: UUID;
  readonly purpose: DocumentFilePurpose;
  readonly linkIsCurrentAndValid: true;
}

export interface DocumentFileAuthorizationResolver {
  resolve(
    context: ReadContext,
    input: { readonly documentId: UUID; readonly fileId: UUID; readonly purpose: DocumentFilePurpose; readonly action: DocumentFileAction },
    view: ReadView,
  ): Promise<ReadResult<DocumentFileAuthorizationFacts>>;
}

export interface FilesLinkContext {
  readonly actorId: UUID;
  readonly organizationId: UUID;
  readonly requestId: UUID;
  readonly traceId: string;
}

export interface FilesDocumentLinkInput {
  readonly context: FilesLinkContext;
  readonly fileId: UUID;
  readonly documentId: UUID;
  readonly documentVersionId: UUID;
  readonly renderAttemptNo: number;
  readonly resourceType: 'DOCUMENT';
  readonly purpose: 'RENDERED_OUTPUT';
}

export interface FilesDocumentUnlinkInput extends FilesDocumentLinkInput {
  readonly reason: string;
}

export interface FilesApplicationPort {
  linkFile(input: FilesDocumentLinkInput, view: ReadView): Promise<ReadResult<{ readonly linked: true }>>;
  unlinkFile(input: FilesDocumentUnlinkInput, view: ReadView): Promise<ReadResult<{ readonly unlinked: true }>>;
  authorizeDownload(context: ReadContext, input: { readonly fileId: UUID }, view: ReadView): Promise<ReadResult<{ readonly intentId: UUID }>>;
}

export const found = <T>(value: T): ReadResult<T> => ({ kind: 'FOUND', value });
export const notVisible = (): ReadResult<never> => ({ kind: 'NOT_VISIBLE' });
export const unavailable = (dependency: SourceKind): ReadResult<never> => ({ kind: 'UNAVAILABLE', dependency });
export const integrityError = (code?: string): ReadResult<never> => ({ kind: 'INTEGRITY_ERROR', ...(code === undefined ? {} : { code }) });
