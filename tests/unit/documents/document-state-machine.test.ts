import { describe, expect, it } from 'vitest';
import { createDocumentMetadata } from '../../../apps/api/src/modules/documents/domain/document.js';
import {
  getDocumentStateProjection,
  transitionDocument,
  updateDocumentRender,
} from '../../../apps/api/src/modules/documents/domain/document-state-machine.js';
import { updateDocumentDraft, createDocumentVersion } from '../../../apps/api/src/modules/documents/domain/document.js';

const organizationId = '11111111-1111-4111-8111-111111111111';
const orderId = '22222222-2222-4222-8222-222222222222';
const documentId = '33333333-3333-4333-8333-333333333333';
const firstVersionId = '44444444-4444-4444-8444-444444444444';
const actorId = '55555555-5555-4555-8555-555555555555';

function createFixture() {
  return createDocumentMetadata({
    id: documentId,
    organizationId,
    orderId,
    documentType: 'QT',
    title: 'Fixture quotation',
    ownerUserId: actorId,
    businessGroupId: null,
    versionId: firstVersionId,
    createdAt: '2026-12-08T00:00:00.000Z',
    createdBy: actorId,
  });
}

describe('document state machine', () => {
  it('accepts the signed lifecycle and keeps render failure independent from document status', () => {
    let document = createFixture();

    document = transitionDocument(document, { action: 'SUBMIT' });
    expect(document.status).toBe('REVIEW_PENDING');

    document = transitionDocument(document, { action: 'APPROVE' });
    expect(document.status).toBe('APPROVED');

    document = transitionDocument(document, { action: 'FINALIZE' });
    expect(document.status).toBe('FINALIZED');

    document = updateDocumentRender(document, { status: 'FAILED', attemptNo: 1, failureCode: 'RENDER_TIMEOUT' });
    expect(document.status).toBe('FINALIZED');
    expect(document.render).toMatchObject({ status: 'FAILED', attemptNo: 1, fileId: null, failureCode: 'RENDER_TIMEOUT' });
    expect(() => transitionDocument(document, { action: 'VOID', reason: 'Customer cancelled the quotation' })).not.toThrow();
  });

  it('requires a higher isolated version after rejection before resubmission', () => {
    let document = transitionDocument(createFixture(), { action: 'SUBMIT' });
    document = transitionDocument(document, { action: 'REJECT', reason: 'Missing tax information' });

    expect(document.status).toBe('DRAFT');
    expect(() => transitionDocument(document, { action: 'SUBMIT' })).toThrow(/REVIEWED_VERSION_REQUIRES_NEW_VERSION/);
  });

  it('keeps the rejected original read-only in the projection', () => {
    let document = transitionDocument(createFixture(), { action: 'SUBMIT' });
    document = transitionDocument(document, { action: 'REJECT', reason: 'Missing tax information' });

    const projection = getDocumentStateProjection(document);
    expect(projection.capabilities).toEqual(['document.createVersion', 'document.void']);
    expect(projection.allowedTransitions).toEqual([
      { action: 'VOID', targetStatus: 'VOIDED', requirements: { reason: true, note: false } },
    ]);
  });

  it.each(['QT', 'PI', 'SC', 'CI'] as const)('accepts the closed document type %s', (documentType) => {
    expect(createDocumentMetadata({
      id: documentId,
      organizationId,
      orderId,
      documentType,
      title: 'Typed fixture',
      ownerUserId: actorId,
      businessGroupId: null,
      versionId: firstVersionId,
      createdAt: '2026-12-08T00:00:00.000Z',
      createdBy: actorId,
    }).documentType).toBe(documentType);
  });

  it('classifies terminal transitions and render failures without mutating the input', () => {
    const document = createFixture();
    const failed = updateDocumentRender(document, { status: 'FAILED', attemptNo: 1, failureCode: 'TIMEOUT' });
    expect(failed.render.status).toBe('FAILED');
    expect(failed.render).not.toBe(document.render);
    expect(failed.currentVersion).not.toBe(document.currentVersion);
    expect(failed.versions[0]).not.toBe(document.versions[0]);
    expect(document.render.status).toBe('NOT_REQUESTED');
    expect(() => transitionDocument(failed, { action: 'APPROVE' })).toThrow(/INVALID_STATUS/);
    const voided = transitionDocument(failed, { action: 'VOID', reason: 'Cancelled' });
    expect(voided.status).toBe('VOIDED');
    expect(() => transitionDocument(voided, { action: 'VOID', reason: 'Repeated' })).toThrow(/INVALID_STATUS/);
  });

  it('rejects editing submitted, finalized, issued, and voided originals', () => {
    const submitted = transitionDocument(createFixture(), { action: 'SUBMIT' });
    expect(() => updateDocumentDraft(submitted, { title: 'Submitted rewrite' })).toThrow(/DRAFT_REQUIRED/);
    const rejected = transitionDocument(submitted, { action: 'REJECT', reason: 'Needs correction' });
    expect(() => updateDocumentDraft(rejected, { title: 'Rejected rewrite' })).toThrow(/REVIEWED_VERSION_REQUIRES_NEW_VERSION/);

    const approved = transitionDocument(transitionDocument(createFixture(), { action: 'SUBMIT' }), { action: 'APPROVE' });
    const finalized = transitionDocument(approved, { action: 'FINALIZE' });
    const rendered = updateDocumentRender(finalized, {
      status: 'SUCCEEDED',
      attemptNo: 1,
      fileId: '66666666-6666-4666-8666-666666666666',
    });
    const issued = transitionDocument(rendered, { action: 'ISSUE' });
    const voided = transitionDocument(issued, { action: 'VOID', reason: 'Customer cancelled' });

    expect(() => updateDocumentDraft(finalized, { title: 'Finalized rewrite' })).toThrow(/DRAFT_REQUIRED/);
    expect(() => updateDocumentDraft(issued, { title: 'Issued rewrite' })).toThrow(/DRAFT_REQUIRED/);
    expect(() => updateDocumentDraft(voided, { title: 'Voided rewrite' })).toThrow(/DRAFT_REQUIRED/);
    expect(issued.status).toBe('ISSUED');
    expect(voided.status).toBe('VOIDED');
  });

  it('accepts ISSUE only after successful rendering and returns an isolated nested result', () => {
    let document = transitionDocument(createFixture(), { action: 'SUBMIT' });
    document = transitionDocument(document, { action: 'APPROVE' });
    document = transitionDocument(document, { action: 'FINALIZE' });
    expect(() => transitionDocument(document, { action: 'ISSUE' })).toThrow(/INVALID_RENDER_STATUS/);
    const issued = transitionDocument(updateDocumentRender(document, {
      status: 'SUCCEEDED',
      attemptNo: 1,
      fileId: '66666666-6666-4666-8666-666666666666',
    }), { action: 'ISSUE' });
    expect(issued.status).toBe('ISSUED');
    expect(issued.render.status).toBe('SUCCEEDED');
    expect(issued.currentVersion.render).not.toBe(document.currentVersion.render);
  });

  it('preserves the original aggregate after a rejected render update', () => {
    const document = createFixture();
    const before = JSON.stringify(document);
    expect(() => updateDocumentRender(document, { status: 'FAILED', attemptNo: 0, failureCode: 'BAD_ATTEMPT' })).toThrow(/INVALID_RENDER_STATUS/);
    expect(JSON.stringify(document)).toBe(before);
  });

  it('keeps higher versions isolated after the review terminal states', () => {
    let document = transitionDocument(createFixture(), { action: 'SUBMIT' });
    document = transitionDocument(document, { action: 'REJECT', reason: 'Fix it' });
    const versioned = createDocumentVersion(document, {
      id: '77777777-7777-4777-8777-777777777777',
      versionNo: 2,
      createdAt: '2026-12-08T01:00:00.000Z',
      createdBy: actorId,
    });
    expect(versioned.versions[0]?.status).toBe('DRAFT');
    expect(versioned.versions[0]?.reviewOutcome).toBe('REJECTED');
    expect(versioned.currentVersion.status).toBe('DRAFT');
    expect(versioned.currentVersion.id).toBe('77777777-7777-4777-8777-777777777777');
  });

  it('projects only state-valid transitions and capabilities', () => {
    const projection = getDocumentStateProjection(createFixture());

    expect(projection.allowedTransitions).toEqual([
      { action: 'SUBMIT', targetStatus: 'REVIEW_PENDING', requirements: { reason: false, note: false } },
      { action: 'VOID', targetStatus: 'VOIDED', requirements: { reason: true, note: false } },
    ]);
    expect(projection.capabilities).toEqual([
      'document.update',
      'document.createVersion',
      'document.submit',
      'document.void',
    ]);
  });

  it('rejects the disabled PL document type before creating a draft', () => {
    expect(() => createDocumentMetadata({
      id: documentId,
      organizationId,
      orderId,
      documentType: 'PL' as never,
      title: 'Disabled packing list',
      ownerUserId: actorId,
      businessGroupId: null,
      versionId: firstVersionId,
      createdAt: '2026-12-08T00:00:00.000Z',
      createdBy: actorId,
    })).toThrow(/DOCUMENT_TYPE_DISABLED/);
  });
});
