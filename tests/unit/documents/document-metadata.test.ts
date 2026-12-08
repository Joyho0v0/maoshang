import { describe, expect, it } from 'vitest';
import {
  addDocumentRelation,
  assertDocumentMetadata,
  assertDocumentRender,
  createDocumentMetadata,
  createDocumentVersion,
  updateDocumentDraft,
  validateDocumentRelationGraph,
} from '../../../apps/api/src/modules/documents/domain/document.js';
import { transitionDocument } from '../../../apps/api/src/modules/documents/domain/document-state-machine.js';
import type {
  DocumentMetadataSnapshot,
  DocumentReviewHistorySnapshot,
  DocumentVersionSnapshot,
} from '../../../apps/api/src/modules/documents/application/documents.ports.js';

const organizationId = '11111111-1111-4111-8111-111111111111';
const otherOrganizationId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const orderId = '22222222-2222-4222-8222-222222222222';
const documentId = '33333333-3333-4333-8333-333333333333';
const relatedDocumentId = '66666666-6666-4666-8666-666666666666';
const firstVersionId = '44444444-4444-4444-8444-444444444444';
const secondVersionId = '77777777-7777-4777-8777-777777777777';
const relationId = '88888888-8888-4888-8888-888888888888';
const ownerId = '55555555-5555-4555-8555-555555555555';
const reviewerId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const thirdDocumentId = '99999999-9999-4999-8999-999999999999';
const fourthDocumentId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

const historyFixture = [{
  action: 'REJECTED',
  versionId: firstVersionId,
  versionNo: 1,
  actorId: reviewerId,
  occurredAt: '2026-12-08T02:00:00.000Z',
}] satisfies readonly DocumentReviewHistorySnapshot[];

function createFixture() {
  return createDocumentMetadata({
    id: documentId,
    organizationId,
    orderId,
    documentType: 'QT',
    title: 'Quotation',
    ownerUserId: ownerId,
    businessGroupId: null,
    versionId: firstVersionId,
    createdAt: '2026-12-08T00:00:00.000Z',
    createdBy: ownerId,
  });
}

function toPortVersion(version: ReturnType<typeof createFixture>['currentVersion']): DocumentVersionSnapshot {
  return {
    organizationId: version.organizationId,
    documentId: version.documentId,
    id: version.id,
    versionNo: version.versionNo,
    status: version.status,
    title: version.title,
    schemaVersion: null,
    templateKey: null,
    templateVersion: null,
    content: null,
    contentHash: version.snapshotHash,
    reviewOutcome: version.reviewOutcome,
    submittedAt: version.submittedAt,
    submittedBy: version.submittedBy,
    reviewedAt: version.reviewedAt,
    reviewedBy: version.reviewedBy,
    render: { ...version.render },
    createdAt: version.createdAt,
    createdBy: version.createdBy,
  };
}

function toPortSnapshot(document: ReturnType<typeof createFixture>): DocumentMetadataSnapshot {
  return {
    organizationId: document.organizationId,
    id: document.id,
    orderId: document.orderId,
    type: document.documentType,
    status: document.status,
    title: document.title,
    ownerUserId: document.ownerUserId,
    businessGroupId: document.businessGroupId,
    version: String(document.version),
    currentVersionId: document.currentVersionId,
    number: document.number,
    createdAt: document.createdAt,
    updatedAt: document.updatedAt,
    createdBy: document.createdBy,
    updatedBy: document.updatedBy,
    currentVersion: toPortVersion(document.currentVersion),
    versions: document.versions.map(toPortVersion),
    versionHistoryComplete: true,
    render: { ...document.render },
    relations: document.relations.map((relation) => ({ ...relation })),
    relationGraphComplete: true,
    reviewHistory: document.reviewHistory.map((event) => ({ ...event })),
    lastSubmittedVersionNo: document.lastSubmittedVersionNo,
    lastSubmittedVersionId: document.lastSubmittedVersionId,
    lastSubmittedBy: document.lastSubmittedBy,
    lastSubmittedAt: document.lastSubmittedAt,
    lastReviewedVersionNo: document.lastReviewedVersionNo,
    lastReviewedVersionId: document.lastReviewedVersionId,
    lastReviewedBy: document.lastReviewedBy,
    lastReviewedAt: document.lastReviewedAt,
  };
}

function fromPortVersion(version: DocumentVersionSnapshot) {
  return {
    organizationId: version.organizationId,
    documentId: version.documentId,
    id: version.id,
    versionNo: version.versionNo,
    status: version.status,
    title: version.title,
    snapshotHash: version.contentHash,
    render: { ...version.render },
    reviewOutcome: version.reviewOutcome,
    submittedAt: version.submittedAt,
    submittedBy: version.submittedBy,
    reviewedAt: version.reviewedAt,
    reviewedBy: version.reviewedBy,
    createdAt: version.createdAt,
    createdBy: version.createdBy,
  };
}

function fromPortSnapshot(snapshot: DocumentMetadataSnapshot) {
  return assertDocumentMetadata({
    id: snapshot.id,
    organizationId: snapshot.organizationId,
    orderId: snapshot.orderId,
    documentType: snapshot.type,
    type: snapshot.type,
    status: snapshot.status,
    title: snapshot.title,
    ownerUserId: snapshot.ownerUserId,
    businessGroupId: snapshot.businessGroupId,
    number: snapshot.number,
    currentVersionId: snapshot.currentVersionId,
    currentVersion: fromPortVersion(snapshot.currentVersion),
    render: { ...snapshot.render },
    relations: snapshot.relations.map((relation) => ({ ...relation })),
    versions: snapshot.versions.map(fromPortVersion),
    relationGraphComplete: snapshot.relationGraphComplete,
    reviewHistory: snapshot.reviewHistory.map((event) => ({ ...event })),
    lastSubmittedVersionNo: snapshot.lastSubmittedVersionNo,
    lastSubmittedVersionId: snapshot.lastSubmittedVersionId,
    lastSubmittedBy: snapshot.lastSubmittedBy,
    lastSubmittedAt: snapshot.lastSubmittedAt,
    lastReviewedVersionNo: snapshot.lastReviewedVersionNo,
    lastReviewedVersionId: snapshot.lastReviewedVersionId,
    lastReviewedBy: snapshot.lastReviewedBy,
    lastReviewedAt: snapshot.lastReviewedAt,
    version: Number(snapshot.version),
    createdAt: snapshot.createdAt,
    updatedAt: snapshot.updatedAt,
    createdBy: snapshot.createdBy,
    updatedBy: snapshot.updatedBy,
  });
}

describe('document metadata domain', () => {
  it('creates complete metadata without inventing a number or render result', () => {
    const document = createFixture();

    expect(document).toMatchObject({
      id: documentId,
      organizationId,
      orderId,
      documentType: 'QT',
      status: 'DRAFT',
      number: null,
      ownerUserId: ownerId,
      businessGroupId: null,
      currentVersionId: firstVersionId,
      render: { status: 'NOT_REQUESTED', attemptNo: 0, fileId: null, failureCode: null },
      relations: [],
      versions: [expect.objectContaining({ id: firstVersionId, versionNo: 1, status: 'DRAFT' })],
    });
  });

  it('updates only a current draft and leaves the input snapshot isolated', () => {
    const original = createFixture();
    const updated = updateDocumentDraft(original, { title: 'Renamed quotation', ownerUserId: null });

    expect(updated.title).toBe('Renamed quotation');
    expect(updated.ownerUserId).toBeNull();
    expect(updated.currentVersion.title).toBe('Renamed quotation');
    expect(original.title).toBe('Quotation');
    expect(original.ownerUserId).toBe(ownerId);
    expect(original.currentVersion.title).toBe('Quotation');
  });

  it('creates a new version without mutating reviewed content', () => {
    let document = transitionDocument(createFixture(), { action: 'SUBMIT' });
    document = transitionDocument(document, { action: 'REJECT', reason: 'Correct the buyer address' });
    const updated = createDocumentVersion(document, {
      id: secondVersionId,
      versionNo: 2,
      title: 'Quotation corrected',
      createdAt: '2026-12-08T01:00:00.000Z',
      createdBy: ownerId,
    });

    expect(updated.currentVersionId).toBe(secondVersionId);
    expect(updated.currentVersion.versionNo).toBe(2);
    expect(updated.currentVersion.reviewOutcome).toBeNull();
    expect(updated.versions).toHaveLength(2);
    expect(updated.versions[0]).toMatchObject({ versionNo: 1, title: 'Quotation', reviewOutcome: 'REJECTED' });
    expect(document.currentVersion.title).toBe('Quotation');
    expect(assertDocumentMetadata(updated)).toEqual(updated);
  });

  it('keeps review identities and full history across reject and a higher version', () => {
    let document = transitionDocument(createFixture(), {
      action: 'SUBMIT',
      actorId: ownerId,
      occurredAt: '2026-12-08T01:00:00.000Z',
    });
    document = transitionDocument(document, {
      action: 'REJECT',
      actorId: reviewerId,
      occurredAt: '2026-12-08T02:00:00.000Z',
      reason: 'Correct the buyer address',
    });
    document = createDocumentVersion(document, {
      id: secondVersionId,
      versionNo: 2,
      title: 'Quotation corrected',
      createdAt: '2026-12-08T03:00:00.000Z',
      createdBy: ownerId,
    });
    document = transitionDocument(document, {
      action: 'SUBMIT',
      actorId: ownerId,
      occurredAt: '2026-12-08T04:00:00.000Z',
    });

    expect(document.reviewHistory).toEqual([
      { action: 'SUBMITTED', versionId: firstVersionId, versionNo: 1, actorId: ownerId, occurredAt: '2026-12-08T01:00:00.000Z' },
      { action: 'REJECTED', versionId: firstVersionId, versionNo: 1, actorId: reviewerId, occurredAt: '2026-12-08T02:00:00.000Z' },
      { action: 'SUBMITTED', versionId: secondVersionId, versionNo: 2, actorId: ownerId, occurredAt: '2026-12-08T04:00:00.000Z' },
    ]);
    expect(document.lastReviewedVersionId).toBe(firstVersionId);
    expect(document.lastReviewedBy).toBe(reviewerId);
    expect(document.lastSubmittedVersionId).toBe(secondVersionId);
    expect(document.currentVersion.submittedBy).toBe(ownerId);
    expect(assertDocumentMetadata(document)).toEqual(document);
    expect(historyFixture).toEqual([document.reviewHistory[1]]);
  });

  it('rejects a submitted version disguised as a fresh draft and protects its original', () => {
    const submitted = transitionDocument(createFixture(), {
      action: 'SUBMIT',
      actorId: ownerId,
      occurredAt: '2026-12-08T01:00:00.000Z',
    });
    const contradictoryDraft = {
      ...submitted,
      status: 'DRAFT' as const,
      currentVersion: { ...submitted.currentVersion, status: 'DRAFT' as const },
      versions: submitted.versions.map((version) => ({ ...version, render: { ...version.render } })),
    };
    contradictoryDraft.versions = contradictoryDraft.versions.map((version) => version.id === contradictoryDraft.currentVersion.id
      ? contradictoryDraft.currentVersion
      : version);

    expect(() => assertDocumentMetadata(contradictoryDraft)).toThrow(/INVALID_SNAPSHOT/);
    expect(() => updateDocumentDraft(contradictoryDraft, { title: 'Illegal rewrite' })).toThrow(/INVALID_SNAPSHOT|REVIEWED_VERSION_REQUIRES_NEW_VERSION/);
    expect(submitted.currentVersion.status).toBe('REVIEW_PENDING');
    expect(submitted.currentVersion.submittedBy).toBe(ownerId);
  });

  it('requires explicit nullable creation facts while retaining patch omission semantics', () => {
    const base = {
      id: documentId,
      organizationId,
      orderId,
      documentType: 'QT' as const,
      title: 'Nullable facts',
      versionId: firstVersionId,
      createdAt: '2026-12-08T00:00:00.000Z',
      createdBy: ownerId,
    };
    expect(createDocumentMetadata({ ...base, ownerUserId: null, businessGroupId: null })).toMatchObject({ ownerUserId: null, businessGroupId: null });
    expect(() => createDocumentMetadata({ ...base, businessGroupId: null })).toThrow(/REQUIRED_FIELD/);
    expect(() => createDocumentMetadata({ ...base, ownerUserId: null })).toThrow(/REQUIRED_FIELD/);
    expect(() => createDocumentMetadata({ ...base, ownerUserId: undefined as never, businessGroupId: null })).toThrow(/REQUIRED_FIELD/);
    expect(() => createDocumentMetadata({ ...base, ownerUserId: null, businessGroupId: undefined as never })).toThrow(/REQUIRED_FIELD/);

    const document = createFixture();
    expect(updateDocumentDraft(document, { title: 'Patch without ownership facts' }).ownerUserId).toBe(ownerId);
  });

  it('round-trips complete port history for a new draft, unreviewed v2, and rejected v2', () => {
    const newDraft = createFixture();
    const unreviewedV2 = createDocumentVersion(newDraft, {
      id: secondVersionId,
      versionNo: 2,
      title: 'Unreviewed second draft',
      createdAt: '2026-12-08T01:00:00.000Z',
      createdBy: ownerId,
    });
    let rejectedV2 = transitionDocument(createFixture(), { action: 'SUBMIT', actorId: ownerId, occurredAt: '2026-12-08T01:00:00.000Z' });
    rejectedV2 = transitionDocument(rejectedV2, { action: 'REJECT', actorId: reviewerId, occurredAt: '2026-12-08T02:00:00.000Z', reason: 'Needs correction' });
    rejectedV2 = createDocumentVersion(rejectedV2, {
      id: secondVersionId,
      versionNo: 2,
      title: 'Corrected second draft',
      createdAt: '2026-12-08T03:00:00.000Z',
      createdBy: ownerId,
    });

    for (const document of [newDraft, unreviewedV2, rejectedV2]) {
      const snapshot = toPortSnapshot(document);
      expect(snapshot.versionHistoryComplete).toBe(true);
      expect(snapshot.versions).toHaveLength(document.versions.length);
      expect(fromPortSnapshot(snapshot)).toEqual(document);
    }
    expect(toPortSnapshot(newDraft).reviewHistory).toEqual([]);
    expect(toPortSnapshot(unreviewedV2).reviewHistory).toEqual([]);
    expect(toPortSnapshot(rejectedV2).reviewHistory).toHaveLength(2);
    expect(toPortSnapshot(rejectedV2).versions[0]?.reviewedBy).toBe(reviewerId);
  });

  it('rejects incomplete, cross-organization, self, and cyclic relation graphs', () => {
    const document = createFixture();
    expect(() => addDocumentRelation(document, {
      id: relationId,
      relatedDocumentId: documentId,
      relatedDocumentOrganizationId: organizationId,
      relationType: 'REFERENCES',
      existingRelations: [],
      relationGraphComplete: true,
    })).toThrow(/RELATION_SELF_REFERENCE/);
    expect(() => addDocumentRelation(document, {
      id: relationId,
      relatedDocumentId,
      relatedDocumentOrganizationId: otherOrganizationId,
      relationType: 'REFERENCES',
      existingRelations: [],
      relationGraphComplete: true,
    })).toThrow(/RELATION_ORGANIZATION_MISMATCH/);
    expect(() => assertDocumentMetadata({ ...document, relations: [{
      id: relationId,
      organizationId,
      fromDocumentId: documentId,
      toDocumentId: relatedDocumentId,
      relationType: 'SUPERSEDES',
    }], currentVersion: { ...document.currentVersion }, versions: [...document.versions] })).not.toThrow();
    expect(() => validateDocumentRelationGraph([
      { id: relationId, organizationId, fromDocumentId: documentId, toDocumentId: relatedDocumentId, relationType: 'SUPERSEDES' },
      { id: '99999999-9999-4999-8999-999999999999', organizationId, fromDocumentId: relatedDocumentId, toDocumentId: documentId, relationType: 'SUPERSEDES' },
    ], { complete: true })).toThrow(/RELATION_CYCLE/);
    expect(() => validateDocumentRelationGraph([], { complete: false })).toThrow(/RELATION_GRAPH_INCOMPLETE/);
  });

  it('requires an explicitly complete graph and checks the whole graph when adding a relation', () => {
    const document = createFixture();
    const bToA = {
      id: relationId,
      organizationId,
      fromDocumentId: relatedDocumentId,
      toDocumentId: documentId,
      relationType: 'SUPERSEDES' as const,
    };

    expect(() => validateDocumentRelationGraph([], {})).toThrow(/RELATION_GRAPH_INCOMPLETE/);
    expect(() => addDocumentRelation(document, {
      id: relationId,
      relatedDocumentId,
      relatedDocumentOrganizationId: organizationId,
      relationType: 'SUPERSEDES',
    })).toThrow(/RELATION_GRAPH_INCOMPLETE/);
    expect(() => addDocumentRelation(document, {
      id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      relatedDocumentId,
      relatedDocumentOrganizationId: organizationId,
      relationType: 'SUPERSEDES',
      existingRelations: [bToA],
      relationGraphComplete: true,
    })).toThrow(/RELATION_CYCLE/);
  });

  it.each([undefined, null, false, 'UNKNOWN'])('rejects non-true relation completeness marker %s', (marker) => {
    const document = createFixture();
    expect(() => addDocumentRelation(document, {
      id: relationId,
      relatedDocumentId,
      relatedDocumentOrganizationId: organizationId,
      relationType: 'REFERENCES',
      existingRelations: [],
      relationGraphComplete: marker as never,
    })).toThrow(/RELATION_GRAPH_INCOMPLETE/);
  });

  it('accepts a complete DERIVED_FROM relation as a positive closed-set path', () => {
    const document = createFixture();
    const updated = addDocumentRelation(document, {
      id: relationId,
      relatedDocumentId,
      relatedDocumentOrganizationId: organizationId,
      relationType: 'DERIVED_FROM',
      existingRelations: [],
      relationGraphComplete: true,
    });
    expect(updated.relations).toEqual([{
      id: relationId,
      organizationId,
      fromDocumentId: documentId,
      toDocumentId: relatedDocumentId,
      relationType: 'DERIVED_FROM',
    }]);
  });

  it('rejects a long-path supersedes cycle and accepts a complete empty graph', () => {
    const document = createFixture();
    const path = [
      { id: relationId, organizationId, fromDocumentId: documentId, toDocumentId: relatedDocumentId, relationType: 'SUPERSEDES' as const },
      { id: '99999999-9999-4999-8999-999999999999', organizationId, fromDocumentId: relatedDocumentId, toDocumentId: thirdDocumentId, relationType: 'SUPERSEDES' as const },
      { id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', organizationId, fromDocumentId: thirdDocumentId, toDocumentId: fourthDocumentId, relationType: 'SUPERSEDES' as const },
    ];
    expect(() => validateDocumentRelationGraph([...path, {
      id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
      organizationId,
      fromDocumentId: fourthDocumentId,
      toDocumentId: documentId,
      relationType: 'SUPERSEDES' as const,
    }], { complete: true })).toThrow(/RELATION_CYCLE/);

    expect(addDocumentRelation(document, {
      id: relationId,
      relatedDocumentId,
      relatedDocumentOrganizationId: organizationId,
      relationType: 'REFERENCES',
      existingRelations: [],
      relationGraphComplete: true,
    }).relations).toHaveLength(1);
  });

  it('distinguishes null from missing or undefined nullable facts at rebuild boundaries', () => {
    const document = createFixture();
    expect(assertDocumentMetadata(document).ownerUserId).toBe(ownerId);
    expect(assertDocumentMetadata({ ...document, ownerUserId: null }).ownerUserId).toBeNull();
    expect(() => assertDocumentMetadata({ ...document, ownerUserId: undefined })).toThrow(/REQUIRED_FIELD/);
    expect(() => assertDocumentMetadata(Object.fromEntries(Object.entries(document).filter(([key]) => key !== 'businessGroupId')))).toThrow(/REQUIRED_FIELD/);
    expect(() => assertDocumentRender({ ...document.render, fileId: undefined })).toThrow(/INVALID_RENDER_STATUS/);
    expect(() => assertDocumentRender({ status: 'NOT_REQUESTED', attemptNo: 0, failureCode: null })).toThrow(/INVALID_RENDER_STATUS/);
    expect(() => createDocumentMetadata({
      id: documentId,
      organizationId,
      orderId,
      documentType: 'QT',
      title: 'Undefined owner',
      ownerUserId: undefined as never,
      businessGroupId: null,
      versionId: firstVersionId,
      createdAt: '2026-12-08T00:00:00.000Z',
      createdBy: ownerId,
    })).toThrow(/REQUIRED_FIELD/);
  });

  it('enforces the relation enum and the 100 relation ceiling with isolated failure categories', () => {
    const document = createFixture();
    const relations = Array.from({ length: 100 }, (_, index) => ({
      id: `00000000-0000-4000-8000-${String(index + 1).padStart(12, '0')}`,
      organizationId,
      fromDocumentId: documentId,
      toDocumentId: `00000000-0000-4000-8001-${String(index + 1).padStart(12, '0')}`,
      relationType: 'REFERENCES' as const,
    }));
    expect(() => assertDocumentMetadata({ ...document, relations })).not.toThrow();
    expect(() => assertDocumentMetadata({ ...document, relations: [...relations, {
      id: '00000000-0000-4000-8000-000000000101',
      organizationId,
      fromDocumentId: documentId,
      toDocumentId: '00000000-0000-4000-8001-000000000101',
      relationType: 'REFERENCES' as const,
    }] })).toThrow(/RELATION_LIMIT_EXCEEDED/);
    try {
      assertDocumentMetadata({ ...document, relations: [{ ...relations[0], relationType: 'UNKNOWN' }] });
      throw new Error('expected invalid relation type');
    } catch (error) {
      expect(error).toMatchObject({ code: 'RELATION_TYPE_INVALID', category: 'RELATION' });
    }
  });

  it('rejects contradictory version snapshots and preserves the reviewed version during rebuild', () => {
    const document = createFixture();
    const contradictoryVersion = { ...document.currentVersion, status: 'DRAFT' as const, reviewOutcome: 'APPROVED' as const };
    expect(() => assertDocumentMetadata({
      ...document,
      versions: [contradictoryVersion],
      currentVersion: contradictoryVersion,
    })).toThrow(/INVALID_SNAPSHOT/);
    expect(() => assertDocumentMetadata({
      ...document,
      title: 'Root title differs',
    })).toThrow(/INVALID_SNAPSHOT/);
    expect(() => assertDocumentMetadata({
      ...document,
      currentVersionId: firstVersionId,
      versions: [{ ...document.currentVersion, versionNo: 1 }, {
        ...document.currentVersion,
        id: secondVersionId,
        versionNo: 2,
        title: 'Newer draft',
      }],
      currentVersion: { ...document.currentVersion },
    })).toThrow(/INVALID_SNAPSHOT|VERSION_NOT_FOUND/);
  });

  it('rejects non-incrementing versions and protects ownership', () => {
    const document = createFixture();
    expect(() => createDocumentVersion(document, {
      id: secondVersionId,
      versionNo: 3,
      title: 'Skipped version',
      createdAt: '2026-12-08T01:00:00.000Z',
      createdBy: ownerId,
    })).toThrow(/VERSION_NOT_NEWER/);
    expect(() => createDocumentVersion(document, {
      id: secondVersionId,
      versionNo: 2,
      title: 'Wrong owner',
      createdAt: '2026-12-08T01:00:00.000Z',
      createdBy: ownerId,
      organizationId: otherOrganizationId,
    })).toThrow(/VERSION_ORGANIZATION_MISMATCH/);
    expect(() => createDocumentVersion(document, {
      id: firstVersionId,
      versionNo: 2,
      title: 'Duplicate version id',
      createdAt: '2026-12-08T01:00:00.000Z',
      createdBy: ownerId,
    })).toThrow(/VERSION_DUPLICATE/);
    expect(() => createDocumentVersion(document, {
      id: secondVersionId,
      versionNo: 0,
      title: 'Invalid version',
      createdAt: '2026-12-08T01:00:00.000Z',
      createdBy: ownerId,
    })).toThrow(/INVALID_VERSION/);
  });

  it('rejects a version that belongs to another document or is not newer', () => {
    const document = createFixture();
    expect(() => createDocumentVersion(document, {
      id: secondVersionId,
      versionNo: 1,
      title: 'Duplicate version',
      createdAt: '2026-12-08T01:00:00.000Z',
      createdBy: ownerId,
      documentId: relatedDocumentId,
    })).toThrow(/VERSION_DOCUMENT_MISMATCH/);
  });

  it('fails closed for an unknown status instead of filling a default', () => {
    expect(() => assertDocumentMetadata({ ...createFixture(), status: 'UNKNOWN' as never })).toThrow(/INVALID_STATUS/);
  });
});
