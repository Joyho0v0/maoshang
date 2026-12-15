import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { operations as baseClientOperations } from '../../packages/contracts/openapi/v2/review/2.2.5-review/client.js';
import { operations as clientOperations, GeneratedV2Client } from '../../packages/contracts/openapi/v2/review/2.2.6-review/client.js';
import { createV2RuntimeValidator } from '../../packages/contracts/openapi/v2/review/2.2.6-review/runtime-validator.js';
import { ProblemError } from '../../apps/api/src/common/http/problem.js';
import { validateV2Request, type V2Operation } from '../../apps/api/src/modules/v2/v2-contract.js';

const root = resolve(new URL('../..', import.meta.url).pathname);
const reviewRoot = resolve(root, 'packages/contracts/openapi/v2/review');

type ReviewDocument = {
  info: { version: string };
  paths: Record<string, Record<string, unknown>>;
  components: { schemas: Record<string, unknown> };
};

async function readReviewJson(version: string, file: string): Promise<ReviewDocument> {
  return JSON.parse(await readFile(resolve(reviewRoot, version, file), 'utf8')) as ReviewDocument;
}

describe('2.2.6 Documents draft PATCH local review contract', () => {
  it('keeps only title and ownerUserId in the closed patch body', async () => {
    const document = await readReviewJson('2.2.6-review', 'document.json');
    const validator = createV2RuntimeValidator(document);
    const uuid = '00000000-0000-4000-8000-000000000001';

    expect(clientOperations.updateDocumentDraftV2.requestSchema).toBe('DocumentUpdateRequestV2');
    let fetchCount = 0;
    const client = new GeneratedV2Client({
      validator,
      fetch: async () => {
        fetchCount += 1;
        throw new Error('request passed local validation');
      },
    });
    for (const payload of [
      { title: 'Revised quotation' },
      { ownerUserId: uuid },
      { ownerUserId: null },
      { title: 'Revised quotation', ownerUserId: uuid },
      { title: 'x'.repeat(256) },
    ]) {
      expect(validator.validate('DocumentUpdateRequestV2', payload)).toBe(true);
      await expect(client.call('updateDocumentDraftV2', {
        pathParams: { documentId: uuid },
        headers: { 'X-CSRF-Token': 'synthetic-csrf-token', 'Idempotency-Key': uuid, 'If-Match': '"v1"' },
        body: payload,
      })).rejects.toThrow('request passed local validation');
    }
    for (const payload of [
      {},
      { title: 'Revised quotation', extra: true },
      { overrides: { currency: 'USD' } },
      { title: 'Revised quotation', overrides: { currency: 'USD' } },
      { title: 'x'.repeat(257) },
      { ownerUserId: 'not-a-uuid' },
      { ownerUserId: 7 },
    ]) {
      expect(validator.validate('DocumentUpdateRequestV2', payload)).toBe(false);
      await expect(client.call('updateDocumentDraftV2', {
        pathParams: { documentId: uuid },
        headers: { 'X-CSRF-Token': 'synthetic-csrf-token', 'Idempotency-Key': uuid, 'If-Match': '"v1"' },
        body: payload,
      })).rejects.toThrow('Invalid DocumentUpdateRequestV2 request body.');
    }
    expect(fetchCount).toBe(5);
  });

  it('maps local validator rejects to HTTP 400 VALIDATION_FAILED before the handler stub', async () => {
    const document = await readReviewJson('2.2.6-review', 'document.json');
    const validator = createV2RuntimeValidator(document);
    const operation = clientOperations.updateDocumentDraftV2 as unknown as V2Operation;
    const uuid = '00000000-0000-4000-8000-000000000001';
    let handlerCalls = 0;

    for (const body of [
      {},
      { extra: true },
      { overrides: { currency: 'USD' } },
      { title: 'Revised quotation', overrides: { currency: 'USD' } },
    ]) {
      const request = {
        method: 'PATCH',
        url: `/api/v2/documents/${uuid}`,
        routeOptions: { url: '/api/v2/documents/:documentId' },
        params: { documentId: uuid },
        query: {},
        headers: {
          'x-csrf-token': 'synthetic-csrf-token',
          'idempotency-key': uuid,
          'if-match': '"v1"',
          'x-request-id': uuid,
        },
        body,
      } as never;
      const invokeHandlerAfterValidation = () => {
        validateV2Request(request, operation, validator);
        handlerCalls += 1;
      };

      let thrown: unknown;
      try {
        invokeHandlerAfterValidation();
      } catch (error) {
        thrown = error;
      }
      expect(thrown).toBeInstanceOf(ProblemError);
      expect((thrown as ProblemError).problem).toMatchObject({ status: 400, code: 'VALIDATION_FAILED' });
    }
    expect(handlerCalls).toBe(0);
  });

  it('changes only the local PATCH body and preserves the signed command-status 409 contract', async () => {
    const base = await readReviewJson('2.2.5-review', 'document.json');
    const candidate = await readReviewJson('2.2.6-review', 'document.json');

    expect(candidate.info.version).toBe('2.2.6-review');
    expect(candidate.paths).toEqual(base.paths);
    expect(clientOperations.updateDocumentDraftV2).toEqual(baseClientOperations.updateDocumentDraftV2);
    const baseSchemas = Object.fromEntries(Object.entries(base.components.schemas).filter(([name]) => name !== 'DocumentUpdateRequestV2'));
    const candidateSchemas = Object.fromEntries(Object.entries(candidate.components.schemas).filter(([name]) => name !== 'DocumentUpdateRequestV2'));
    expect(candidateSchemas).toEqual(baseSchemas);
    expect(candidate.components.schemas.DocumentUpdateRequestV2).toEqual({
      type: 'object',
      minProperties: 1,
      properties: {
        title: { type: 'string', minLength: 1, maxLength: 256 },
        ownerUserId: { anyOf: [{ $ref: '#/components/schemas/Uuid' }, { type: 'null' }] },
      },
      additionalProperties: false,
    });
    expect(candidate.components.schemas.ProblemTerminal).toEqual(base.components.schemas.ProblemTerminal);
    expect(candidate.components.schemas.Problem409).toEqual(base.components.schemas.Problem409);
    expect(candidate.components.schemas.Problem409Joyho40V2).toEqual(base.components.schemas.Problem409Joyho40V2);
    expect(candidate.paths['/commands/status'].get).toEqual(base.paths['/commands/status'].get);
    expect(candidate.paths['/documents/{documentId}'].patch).toEqual(base.paths['/documents/{documentId}'].patch);

    const formal = parse(await readFile(resolve(root, 'packages/contracts/openapi/v2/openapi.yaml'), 'utf8')) as { paths: Record<string, Record<string, unknown>> };
    expect(formal.paths['/documents/{documentId}']?.patch).toBeUndefined();
  });
});
