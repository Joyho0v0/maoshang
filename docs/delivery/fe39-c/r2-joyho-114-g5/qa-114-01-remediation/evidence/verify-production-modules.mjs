import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';

const [reportPath, summaryPath] = process.argv.slice(2);
if (reportPath === undefined || summaryPath === undefined) {
  throw new Error('Usage: node verify-production-modules.mjs <production-modules.json> <summary.json>');
}

const reportBytes = await readFile(reportPath);
const report = JSON.parse(reportBytes.toString('utf8'));
if (!Array.isArray(report.chunks) || !Array.isArray(report.assets)) {
  throw new Error('Rollup observer report must contain chunks and assets arrays.');
}

const moduleIds = new Set(report.chunks.flatMap((chunk) => chunk.modules.map((module) => (
  String(module.id).replaceAll('\\', '/')
))));
const forbiddenFamilies = [
  { name: 'Stage 9 review adapter', match: (id) => id.endsWith('/core/stage9-review-adapter.ts') },
  { name: 'Stage 9 fixture adapter', match: (id) => id.endsWith('/core/stage9-fixtures.ts') },
  { name: 'signed derived review client', match: (id) => id.includes('/packages/contracts/openapi/v2/review/2.2.0-review-client-location-r1/') },
  { name: 'legacy review candidate', match: (id) => id.includes('/packages/contracts/openapi/v2/review/2.2.0-review/') },
  { name: 'signed validation sidecar', match: (id) => id.includes('/packages/contracts/openapi/v2/review/2.2.0-review-validation-r1/') },
];
const requiredModules = [
  '/core/web-v1-client.ts',
  '/core/audit-api.ts',
  '/core/domain-api.ts',
  '/core/v2-runtime-adapter.ts',
];

const forbiddenResults = forbiddenFamilies.map(({ name, match }) => ({
  name,
  count: [...moduleIds].filter(match).length,
}));
const requiredResults = requiredModules.map((suffix) => ({
  suffix,
  present: [...moduleIds].some((id) => id.endsWith(suffix)),
}));
const failures = [
  ...forbiddenResults.filter((result) => result.count !== 0).map((result) => `${result.name}: ${result.count} module(s)`),
  ...requiredResults.filter((result) => !result.present).map((result) => `required module missing: ${result.suffix}`),
];
const summary = {
  schemaVersion: 'joyho-114-qa-114-01-production-module-membership/v1',
  result: failures.length === 0 ? 'PASS' : 'FAIL',
  moduleCount: moduleIds.size,
  chunkCount: report.chunks.length,
  assetCount: report.assets.length,
  observerReportSha256: createHash('sha256').update(reportBytes).digest('hex'),
  forbiddenFamilies: forbiddenResults,
  requiredModules: requiredResults,
  failures,
};

await writeFile(summaryPath, `${JSON.stringify(summary, null, 2)}\n`, 'utf8');
if (failures.length > 0) {
  console.error(`Production module membership failed: ${failures.join('; ')}`);
  process.exitCode = 1;
} else {
  console.log(`Production module membership passed: ${moduleIds.size} modules across ${report.chunks.length} chunks.`);
  for (const { name, count } of forbiddenResults) console.log(`excluded=${name}; count=${count}`);
  for (const { suffix } of requiredResults) console.log(`retained=${suffix}`);
}
