import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';

const directory = dirname(fileURLToPath(import.meta.url));
const signedOpenApiPath = resolve(directory, '../2.2.4-review/openapi.yaml');
const baseDocumentPath = resolve(directory, '../2.2.0-review-validation-r1/runtime-document.json');
const outputPath = resolve(directory, 'runtime-document.json');
const signedOpenApiBytes = readFileSync(signedOpenApiPath);
const baseDocumentBytes = readFileSync(baseDocumentPath);
const digest = (bytes) => createHash('sha256').update(bytes).digest('hex');
if (digest(signedOpenApiBytes) !== '49c858592047d0978c772e7c7c4a773ea55e8ccff47c0b3e4accee8d8d2b45b6') {
  throw new Error('The 2.2.4 signed OpenAPI digest does not match its review manifest.');
}
if (digest(baseDocumentBytes) !== 'e1bb01cedad2ccd8b35a86a495956595a2e807146d6d023b54364ef8fa721ac1') {
  throw new Error('The 2.2.0 base runtime document digest does not match its signed input.');
}
const signedOpenApi = parse(signedOpenApiBytes.toString('utf8'));
const runtimeDocument = JSON.parse(baseDocumentBytes.toString('utf8'));
const emailSchema = signedOpenApi.components?.schemas?.IdentityUserV2?.properties?.email;

if (JSON.stringify(emailSchema) !== JSON.stringify({
  type: ['string', 'null'],
  format: 'email',
  maxLength: 320,
})) {
  throw new Error('The signed 2.2.4 IdentityUserV2.email schema is missing or unexpected.');
}

runtimeDocument.components.schemas.IdentityUserV2.properties.email = emailSchema;
const output = `${JSON.stringify(runtimeDocument, null, 2)}\n`;
writeFileSync(outputPath, output);
process.stdout.write(`${digest(Buffer.from(output))}  ${outputPath}\n`);
