import { readFile } from 'node:fs/promises';

const reportPath = process.argv[2];
if (reportPath === undefined) throw new Error('Usage: node verify-production-modules.mjs <production-modules.json>');

const report = JSON.parse(await readFile(reportPath, 'utf8'));
const moduleIds = new Set(report.chunks.flatMap((chunk) => chunk.modules.map((module) => module.id.replaceAll('\\', '/'))));
const excluded = [
  '/core/stage9-review-adapter.ts',
  '/core/stage9-fixtures.ts',
  '/2.2.0-review-validation-r1/manifest.json',
  '/2.2.0-review-validation-r1/runtime-document.json',
  '/2.2.0-review-validation-r1/generate.mjs',
  '/2.2.0-review/joyho-40-operations.json',
];
const retained = [
  '/core/web-v1-client.ts',
  '/core/audit-api.ts',
  '/core/domain-api.ts',
  '/core/v2-runtime-adapter.ts',
];
const failures = [];
for (const fragment of excluded) {
  const matches = [...moduleIds].filter((id) => id.endsWith(fragment));
  if (matches.length > 0) failures.push(`excluded module found (${fragment}): ${matches.join(', ')}`);
}
for (const fragment of retained) {
  const matches = [...moduleIds].filter((id) => id.endsWith(fragment));
  if (matches.length === 0) failures.push(`required production module missing (${fragment})`);
}

if (failures.length > 0) {
  console.error(`Production module membership failed:\n${failures.join('\n')}`);
  process.exitCode = 1;
} else {
  console.log(`Production module membership passed: ${moduleIds.size} modules; excluded ${excluded.length} candidate/sidecar modules; retained ${retained.length} formal API modules.`);
  for (const fragment of retained) console.log(`retained=${fragment}`);
  for (const fragment of excluded) console.log(`excluded=${fragment}`);
}
