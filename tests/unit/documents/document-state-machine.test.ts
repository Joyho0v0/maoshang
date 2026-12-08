import { describe, expect, it } from 'vitest';
import { createDocumentMetadata } from '../../../apps/api/src/modules/documents/domain/document.js';
import {
  getDocumentStateProjection,
  transitionDocument,
  updateDocumentRender,
} from '../../../apps/api/src/modules/documents/domain/document-state-machine.js';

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
