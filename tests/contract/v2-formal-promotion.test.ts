import { createHash } from 'node:crypto';
import { access, readFile } from 'node:fs/promises';
import { constants } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import SwaggerParser from '@apidevtools/swagger-parser';
import { parse } from 'yaml';

const root = resolve(new URL('../..', import.meta.url).pathname);
const formal = resolve(root, 'packages/contracts/openapi/v2');
const review = resolve(root, 'docs/review-only/be-imp-04-v2');

const oldV2OpenApiSha = '48028d048352d97266b8974c9f21279ea02b79ea1c9a1f3877d823ca23a445b6';
const candidateOpenApiSha = '47d8bda9c8e364a61672a01b3db36c6b7a38c110d0a543edb73f591d65256eb7';
const candidateDocumentSha = '3b85150606259b8601884912b22e44a25572c0e02f1f90aa25851cc071f53287';
const candidateTypesSha = '403de19cce6d993c0dfec87df52379208195c49028bcd062f44a2010190bce01';
const candidateClientSha = 'bab50cc790f3d3a08b9080a4bbbb10c22cafbe4a2b2dc4e4b54a69eda08ac93f';

function sha256(value: Buffer): string {
  return createHash('sha256').update(value).digest('hex');
}

async function mustRead(path: string): Promise<Buffer> {
  return readFile(path);
}

describe('formal Catalog + Orders v2 promotion', () => {
  it('keeps the old v2 baseline byte-identical while recording the additive review candidate', async () => {
    const v2 = await mustRead(resolve(formal, 'openapi.yaml'));
    expect(sha256(v2)).toBe(candidateOpenApiSha);
    expect(v2.equals(await mustRead(resolve(formal, 'openapi.baseline.yaml')))).toBe(false);
    expect(sha256(await mustRead(resolve(formal, 'openapi.baseline.yaml')))).toBe(oldV2OpenApiSha);
    const oldReview = await mustRead(resolve(review, 'openapi.yaml'));
    expect(v2.equals(oldReview)).toBe(false);
    expect(sha256(oldReview)).toBe(oldV2OpenApiSha);

    const manifest = JSON.parse(await (await mustRead(resolve(formal, 'manifest.json'))).toString('utf8')) as { status: string; contractStatus?: string; basePath: string; documentSha256?: string; newV2: { version?: string; openapiSha256: string; documentSha256?: string; generatedTypesSha256: string; generatedClientSha256: string } };
    expect(manifest).toMatchObject({ status: 'FROZEN', contractStatus: 'FROZEN', basePath: '/api/v2', documentSha256: candidateDocumentSha, newV2: { version: '2.1.0-review', openapiSha256: candidateOpenApiSha, documentSha256: candidateDocumentSha, generatedTypesSha256: candidateTypesSha, generatedClientSha256: candidateClientSha } });

    const v1OpenApi = sha256(await mustRead(resolve(root, 'packages/contracts/openapi/openapi.yaml')));
    const v1Types = sha256(await mustRead(resolve(root, 'packages/contracts/openapi/generated.ts')));
    const v1Client = sha256(await mustRead(resolve(root, 'packages/contracts/openapi/generated-client.ts')));
    expect(v1OpenApi).toBe('a3e5168ac3346ac72d3d06aa9d67b4c52f893398c64ed80da71973e923be843c');
    expect(v1Types).toBe('0cf5340ae26aecfd24d0f7a1ce433ccd2450c9c65f1183dd5b19ea9d910d4821');
    expect(v1Client).toBe('b4a017cef65a11018f70321f624e3456708d55fdea638b9683a57fb610b5712c');
  });

  it('is independently parseable, generated, and free of v1 imports', async () => {
    const source = parse((await mustRead(resolve(formal, 'openapi.yaml'))).toString('utf8')) as Record<string, unknown>;
    await expect(SwaggerParser.dereference(source as never)).resolves.toBeTruthy();
    const generated = await Promise.all(['types.ts', 'client.ts', 'runtime-validator.ts', 'client.mjs', 'runtime-validator.mjs'].map((name) => mustRead(resolve(formal, name))));
    expect(generated.every((value) => !value.toString('utf8').includes('packages/contracts/openapi/'))).toBe(true);
    expect(generated[0]!.toString('utf8')).toContain('export interface paths');
    expect(generated[1]!.toString('utf8')).toContain('GeneratedV2Client');
    expect(generated[2]!.toString('utf8')).toContain('createV2RuntimeValidator');
  });

  it('has no pre-promotion lifecycle residue in the promoted metadata', async () => {
    const source = parse((await mustRead(resolve(formal, 'openapi.yaml'))).toString('utf8')) as { info: { description: string; 'x-contract-status': string } };
    const manifest = JSON.parse(await (await mustRead(resolve(formal, 'manifest.json'))).toString('utf8')) as { status: string; contractStatus: string };
    const approvedDiff = JSON.parse(await (await mustRead(resolve(formal, 'approved-diff.json'))).toString('utf8')) as { to: { status: string } };
    const readme = (await mustRead(resolve(formal, 'README.md'))).toString('utf8');
    const lifecycleMetadata = [source.info.description, source.info['x-contract-status'], manifest.status, manifest.contractStatus, approvedDiff.to.status, readme].join('\n');
    expect(lifecycleMetadata).not.toMatch(/PENDING_REVIEW|not frozen|not promoted/i);
    expect(source.info['x-contract-status']).toBe('FROZEN');
    expect(manifest.status).toBe('FROZEN');
    expect(manifest.contractStatus).toBe('FROZEN');
    expect(approvedDiff.to.status).toBe('FROZEN');
  });

  it('ships additive 005/006 migrations and no legacy backfill engine', async () => {
    const migrationNames = ['005_catalog_orders_v2_expand.sql', '006_catalog_orders_v2_dual_version.sql'];
    for (const name of migrationNames) await access(resolve(root, 'packages/database/migrations', name), constants.R_OK);
    const migrationText = (await Promise.all(migrationNames.map((name) => mustRead(resolve(root, 'packages/database/migrations', name))))).map((value) => value.toString('utf8')).join('\n');
    expect(migrationText).not.toMatch(/backfill_(run|manifest|item)|policy_fact_evidence|v2_backfill/i);
    expect(migrationText).toContain('NOT VALID');
    expect(migrationText).toContain('organization_id');
  });
});
