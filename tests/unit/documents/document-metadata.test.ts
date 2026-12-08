import { describe, expect, it } from 'vitest';
import {
  addDocumentRelation,
  assertDocumentMetadata,
  createDocumentMetadata,
  createDocumentVersion,
  updateDocumentDraft,
  validateDocumentRelationGraph,
} from '../../../apps/api/src/modules/documents/domain/document.js';
import { transitionDocument } from '../../../apps/api/src/modules/documents/domain/document-state-machine.js';

const organizationId = '11111111-1111-4111-8111-111111111111';
const otherOrganizationId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const orderId = '22222222-2222-4222-8222-222222222222';
const documentId = '33333333-3333-4333-8333-333333333333';
const relatedDocumentId = '66666666-6666-4666-8666-666666666666';
const firstVersionId = '44444444-4444-4444-8444-444444444444';
const secondVersionId = '77777777-7777-4777-8777-777777777777';
const relationId = '88888888-8888-4888-8888-888888888888';
const ownerId = '55555555-5555-4555-8555-555555555555';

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
  });

  it('rejects incomplete, cross-organization, self, and cyclic relation graphs', () => {
    const document = createFixture();
    expect(() => addDocumentRelation(document, {
      id: relationId,
      relatedDocumentId: documentId,
      relatedDocumentOrganizationId: organizationId,
      relationType: 'REFERENCES',
    })).toThrow(/RELATION_SELF_REFERENCE/);
    expect(() => addDocumentRelation(document, {
      id: relationId,
      relatedDocumentId,
      relatedDocumentOrganizationId: otherOrganizationId,
      relationType: 'REFERENCES',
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
    ])).toThrow(/RELATION_CYCLE/);
    expect(() => validateDocumentRelationGraph([], { complete: false })).toThrow(/RELATION_GRAPH_INCOMPLETE/);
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
