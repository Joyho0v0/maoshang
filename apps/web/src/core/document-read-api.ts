import type { components } from '../../../../packages/contracts/openapi/v2/review/2.2.0-review/types';

import { pageStateForError, toDomainApiError, type DomainPageState } from './domain-api';
import { stableStringify } from './security';
import { stage9QueryKey } from './stage9-cache';
import { createStage9Request, type ReadInput } from './stage9-contract';
import { SessionEpochChangedError, type SessionRuntime } from './session-runtime';
import type { SessionIdentity, SessionSnapshot } from './types';

export type DocumentV2 = components['schemas']['DocumentV2'];
export type DocumentPageV2 = components['schemas']['DocumentPageV2'];
export type DocumentVersionPageV2 = components['schemas']['DocumentVersionPageV2'];
export type DocumentActivityPageV2 = components['schemas']['ActivityPageV2'];
export type DocumentListQuery = NonNullable<ReadInput<'listDocumentsV2'>['query']>;
export type DocumentVersionQuery = NonNullable<ReadInput<'listDocumentVersionsV2'>['query']>;
export type DocumentActivityQuery = NonNullable<ReadInput<'listDocumentActivityV2'>['query']>;

export interface DocumentReadApi {
  listDocuments(query?: DocumentListQuery): Promise<DocumentPageV2>;
  getDocument(documentId: string): Promise<DocumentV2>;
  listDocumentVersions(documentId: string, query?: DocumentVersionQuery): Promise<DocumentVersionPageV2>;
  listDocumentActivity(documentId: string, query?: DocumentActivityQuery): Promise<DocumentActivityPageV2>;
}

export interface DocumentReadSessionContext {
  readonly sessionEpoch: number;
  readonly scopeFingerprint: string;
  readonly authzVersion: number;
}

export const DOCUMENT_READ_API_KEY = Symbol('document-read-api');

export function documentReadSessionContext(snapshot: SessionSnapshot): DocumentReadSessionContext | undefined {
  if (snapshot.status !== 'authenticated' || snapshot.identity === undefined) return undefined;
  if (!snapshot.identity.capabilities.includes('document.read')) return undefined;
  return {
    sessionEpoch: snapshot.epoch,
    scopeFingerprint: documentReadScopeFingerprint(snapshot.identity),
    authzVersion: snapshot.identity.authzVersion,
  };
}

export function documentActivityReadSessionContext(snapshot: SessionSnapshot): DocumentReadSessionContext | undefined {
  const context = documentReadSessionContext(snapshot);
  return context !== undefined && snapshot.identity?.capabilities.includes('document.readActivity') === true
    ? context
    : undefined;
}

export function documentReadScopeFingerprint(identity: Pick<SessionIdentity, 'organizationId' | 'scopeSummary'>): string {
  return stableStringify({ organizationId: identity.organizationId, scopeSummary: identity.scopeSummary });
}

export function documentListQueryKey(
  query: DocumentListQuery,
  context: DocumentReadSessionContext,
): readonly unknown[] {
  return [
    ...stage9QueryKey('documents:list', {
      operation: 'listDocumentsV2',
      ...(query['page[after]'] === undefined ? {} : { cursor: query['page[after]'] }),
      ...(query['page[size]'] === undefined ? {} : { pageSize: query['page[size]'] }),
      filters: Object.fromEntries(Object.entries(query).filter(([key]) => key.startsWith('filter['))),
      ...(query.sort === undefined ? {} : { sort: query.sort }),
      scopeFingerprint: context.scopeFingerprint,
      authzVersion: context.authzVersion,
    }),
    context.sessionEpoch,
  ];
}

export function documentReadQueryKey(documentId: string, context: DocumentReadSessionContext): readonly unknown[] {
  return [
    ...stage9QueryKey('documents:detail', {
      operation: 'getDocumentV2',
      resourceId: documentId,
      scopeFingerprint: context.scopeFingerprint,
      authzVersion: context.authzVersion,
    }),
    context.sessionEpoch,
  ];
}

export function documentVersionsQueryKey(
  documentId: string,
  query: DocumentVersionQuery,
  context: DocumentReadSessionContext,
): readonly unknown[] {
  return [
    ...stage9QueryKey('documents:versions', {
      operation: 'listDocumentVersionsV2',
      resourceId: documentId,
      ...(query['page[after]'] === undefined ? {} : { cursor: query['page[after]'] }),
      ...(query['page[size]'] === undefined ? {} : { pageSize: query['page[size]'] }),
      ...(query.sort === undefined ? {} : { sort: query.sort }),
      scopeFingerprint: context.scopeFingerprint,
      authzVersion: context.authzVersion,
    }),
    context.sessionEpoch,
  ];
}

export function documentActivityQueryKey(
  documentId: string,
  query: DocumentActivityQuery,
  context: DocumentReadSessionContext,
): readonly unknown[] {
  return [
    ...stage9QueryKey('documents:activity', {
      operation: 'listDocumentActivityV2',
      resourceId: documentId,
      ...(query['page[after]'] === undefined ? {} : { cursor: query['page[after]'] }),
      ...(query['page[size]'] === undefined ? {} : { pageSize: query['page[size]'] }),
      ...(query.sort === undefined ? {} : { sort: query.sort }),
      scopeFingerprint: context.scopeFingerprint,
      authzVersion: context.authzVersion,
    }),
    context.sessionEpoch,
  ];
}

function assertCurrentDocumentAccess(
  runtime: Pick<SessionRuntime, 'snapshot'>,
  expected: DocumentReadSessionContext,
  capability: 'document.read' | 'document.readActivity' = 'document.read',
): void {
  const current = documentReadSessionContext(runtime.snapshot);
  if (current === undefined
    || current.sessionEpoch !== expected.sessionEpoch
    || current.scopeFingerprint !== expected.scopeFingerprint
    || current.authzVersion !== expected.authzVersion
    || (capability === 'document.readActivity'
      && runtime.snapshot.identity?.capabilities.includes('document.readActivity') !== true)) {
    throw new SessionEpochChangedError();
  }
}

export function createDocumentReadApi(
  runtime: Pick<SessionRuntime, 'request' | 'snapshot'>,
): DocumentReadApi {
  return {
    async listDocuments(query = {}): Promise<DocumentPageV2> {
      const context = documentReadSessionContext(runtime.snapshot);
      if (context === undefined) throw new SessionEpochChangedError();
      const assertCurrentAccess = () => assertCurrentDocumentAccess(runtime, context);
      assertCurrentAccess();
      const response = await runtime.request<DocumentPageV2>(
        createStage9Request('listDocumentsV2', { query }),
        assertCurrentAccess,
      );
      assertCurrentAccess();
      return response.data;
    },
    async getDocument(documentId): Promise<DocumentV2> {
      const context = documentReadSessionContext(runtime.snapshot);
      if (context === undefined) throw new SessionEpochChangedError();
      const assertCurrentAccess = () => assertCurrentDocumentAccess(runtime, context);
      assertCurrentAccess();
      const response = await runtime.request<DocumentV2>(createStage9Request('getDocumentV2', {
        pathParams: { documentId },
      }), assertCurrentAccess);
      assertCurrentAccess();
      return response.data;
    },
    async listDocumentVersions(documentId, query = {}): Promise<DocumentVersionPageV2> {
      const context = documentReadSessionContext(runtime.snapshot);
      if (context === undefined) throw new SessionEpochChangedError();
      const assertCurrentAccess = () => assertCurrentDocumentAccess(runtime, context);
      assertCurrentAccess();
      const response = await runtime.request<DocumentVersionPageV2>(createStage9Request('listDocumentVersionsV2', {
        pathParams: { documentId },
        query,
      }), assertCurrentAccess);
      assertCurrentAccess();
      return response.data;
    },
    async listDocumentActivity(documentId, query = {}): Promise<DocumentActivityPageV2> {
      const context = documentActivityReadSessionContext(runtime.snapshot);
      if (context === undefined) throw new SessionEpochChangedError();
      const assertCurrentAccess = () => assertCurrentDocumentAccess(runtime, context, 'document.readActivity');
      assertCurrentAccess();
      const response = await runtime.request<DocumentActivityPageV2>(createStage9Request('listDocumentActivityV2', {
        pathParams: { documentId },
        query,
      }), assertCurrentAccess);
      assertCurrentAccess();
      return response.data;
    },
  };
}

export function documentPageStateForError(error: unknown): DomainPageState {
  if (toDomainApiError(error).problem.status === 404) return 'empty';
  return pageStateForError(error);
}
