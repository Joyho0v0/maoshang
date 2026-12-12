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
const frozenOpenApiSha = '98322741f4c304cd4430b011e676bc5bceedf3ce6d41c7b59e865ead559e88db';
const frozenDocumentSha = '32dbe1c8f636c7b3b3c344b8dabe4a37f096d66b9693c15d8dec372d4e800923';
const frozenTypesSha = '33e66badf8886f98fbb1a482c09f538fc20bd302ce1ef408d0a49aaaa811437a';
const originalFrozenClientSha = '81f6c07a75f16bbf88ce9ef3d45806ded82ad5ce6f9a2796f39420455f6757e0';
const originalFrozenClientMjsSha = '63670ec2653bc2e1e37d9eed81e83c1e82744f1f8ac661aaede4793826d6cb06';
const correctedClientSha = '43d37a20ff39997d25e077f634ce43d333d64c95f3ac3859f3528bd76f5fdec0';
const correctedClientMjsSha = '60e04295009496610a931aab8fa37a1c4ce17af3cf9d0605d6b5abaebbaa8e28';

function sha256(value: Buffer): string {
  return createHash('sha256').update(value).digest('hex');
}

async function mustRead(path: string): Promise<Buffer> {
  return readFile(path);
}

describe('formal Catalog + Orders v2 erratum promotion', () => {
  it('keeps the old v2 baseline byte-identical while recording the frozen additive erratum', async () => {
    const v2 = await mustRead(resolve(formal, 'openapi.yaml'));
    expect(sha256(v2)).toBe(frozenOpenApiSha);
    expect(v2.equals(await mustRead(resolve(formal, 'openapi.baseline.yaml')))).toBe(false);
    expect(sha256(await mustRead(resolve(formal, 'openapi.baseline.yaml')))).toBe(oldV2OpenApiSha);
    const oldReview = await mustRead(resolve(review, 'openapi.yaml'));
    expect(v2.equals(oldReview)).toBe(false);
    expect(sha256(oldReview)).toBe(oldV2OpenApiSha);

    const manifest = JSON.parse(await (await mustRead(resolve(formal, 'manifest.json'))).toString('utf8')) as { status: string; contractStatus?: string; basePath: string; documentSha256?: string; generatedClientSha256: string; generatedClientMjsSha256: string; originalFrozenClientDigests: { sourceCommit: string; generatedClientSha256: string; generatedClientMjsSha256: string }; newV2: { version?: string; openapiSha256: string; documentSha256?: string; generatedTypesSha256: string; generatedClientSha256: string; generatedClientMjsSha256: string } };
    expect(manifest).toMatchObject({ status: 'FROZEN', contractStatus: 'FROZEN', basePath: '/api/v2', documentSha256: frozenDocumentSha, generatedClientSha256: correctedClientSha, generatedClientMjsSha256: correctedClientMjsSha, originalFrozenClientDigests: { sourceCommit: '1fd1349743f7e277e4b9654b80aa05884aa48d42', generatedClientSha256: originalFrozenClientSha, generatedClientMjsSha256: originalFrozenClientMjsSha }, newV2: { version: '2.1.1-review', status: 'FROZEN', openapiSha256: frozenOpenApiSha, documentSha256: frozenDocumentSha, generatedTypesSha256: frozenTypesSha, generatedClientSha256: correctedClientSha, generatedClientMjsSha256: correctedClientMjsSha } });
    expect(sha256(await mustRead(resolve(formal, 'client.ts')))).toBe(manifest.generatedClientSha256);
    expect(sha256(await mustRead(resolve(formal, 'client.mjs')))).toBe(manifest.generatedClientMjsSha256);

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

  it('keeps the erratum formally frozen while runtime activation remains gated', async () => {
    const source = parse((await mustRead(resolve(formal, 'openapi.yaml'))).toString('utf8')) as { info: { description: string; 'x-contract-status': string } };
    const manifest = JSON.parse(await (await mustRead(resolve(formal, 'manifest.json'))).toString('utf8')) as { status: string; contractStatus: string };
    const approvedDiff = JSON.parse(await (await mustRead(resolve(formal, 'approved-diff.json'))).toString('utf8')) as { to: { status: string } };
    const readme = (await mustRead(resolve(formal, 'README.md'))).toString('utf8');
    expect(source.info['x-contract-status']).toBe('FROZEN');
    expect(manifest.status).toBe('FROZEN');
    expect(manifest.contractStatus).toBe('FROZEN');
    expect(approvedDiff.to.status).toBe('FROZEN');
    expect(source.info.description).toMatch(/formally promoted/i);
    expect(readme).toMatch(/Status: `FROZEN`/);
    expect(readme).not.toMatch(/not frozen|not promoted/i);
    expect(readme).toMatch(/runtime route activation[\s\S]*Gate 4/i);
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
