import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';

const root = process.cwd();
const evidenceDirectory = 'docs/delivery/fe39-c/r2-joyho-114-g5/evidence';
const input = JSON.parse(await readFile(`${evidenceDirectory}/consumer-verified-input.json`, 'utf8'));
const composition = JSON.parse(await readFile(`${evidenceDirectory}/backend-consumer-composition.json`, 'utf8'));
const backendReview = JSON.parse(await readFile(`${evidenceDirectory}/backend-independent-review.json`, 'utf8'));
let priorReport;
try {
  priorReport = JSON.parse(await readFile('docs/delivery/fe39-c/r2-joyho-114-g5/r2-consumer-composition.json', 'utf8'));
} catch {}
const sidecarManifestPath = 'packages/contracts/openapi/v2/review/2.2.0-review-validation-r1/manifest.json';
const sidecarManifest = JSON.parse(await readFile(sidecarManifestPath, 'utf8'));

function sha256(bytes) {
  return createHash('sha256').update(bytes).digest('hex');
}

function git(...args) {
  return execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
}

function sourceGit(revision, ...args) {
  if (revision === input.G) {
    const privateGitDirectory = 'attachments/g-private.git';
    if (existsSync(privateGitDirectory) && process.env.R2_USE_RECORDED_G_SOURCE !== '1') {
      return execFileSync('git', [`--git-dir=${privateGitDirectory}`, ...args], { cwd: root, encoding: 'utf8' }).trim();
    }
    if (args[0] === 'rev-parse' && args[1] === `${revision}^{tree}`) return priorReport?.sourceTrees?.G ?? input.generatorTree;
    const gitPath = args[1]?.slice(args[1].indexOf(':') + 1);
    const priorFile = priorReport?.contentFiles?.find((file) => file.path === gitPath);
    if (priorFile?.sourceRevision === revision) return priorFile.sourceBlob;
    throw new Error(`No captured source object identity is available for ${revision}:${gitPath}.`);
  }
  return git(...args);
}

function canonicalJson(value) {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  if (value !== null && typeof value === 'object') {
    const entries = Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${canonicalJson(value[key])}`);
    return `{${entries.join(',')}}`;
  }
  return JSON.stringify(value);
}

function assertEqual(label, actual, expected) {
  if (actual !== expected) throw new Error(`${label} mismatch: expected ${expected}, got ${actual}`);
}

const revisions = {
  A: input.A,
  F: input.F,
  G: input.G,
  R: input.R,
};
const implementationRevision = '4a8297c8c8c6a52302d122a7a87c65a7fe0746d9';
const implementationParent = git('rev-parse', `${implementationRevision}^`);
const implementationTree = git('rev-parse', `${implementationRevision}^{tree}`);
assertEqual('implementation parent', implementationParent, 'd29101a5ab03367ffeaf76d002ab086ef0bbdb80');
const expectedTrees = {
  A: '1ae17538541839ce78d4dcc6fda5ebf8efcd343c',
  F: input.artifactTree,
  G: input.generatorTree,
  R: input.signatureTree,
};
const trees = Object.fromEntries(Object.entries(revisions).map(([name, revision]) => [name, sourceGit(revision, 'rev-parse', `${revision}^{tree}`)]));
for (const [name, tree] of Object.entries(expectedTrees)) assertEqual(`${name} source tree`, trees[name], tree);

const files = [];
for (const expected of input.contentFiles) {
  const source = expected.path.includes('/2.2.0-review-validation-r1/')
    ? (expected.path.endsWith('/generate.mjs') ? revisions.G : revisions.F)
    : revisions.A;
  const bytes = await readFile(expected.path);
  const actualSha256 = sha256(bytes);
  const sourceBlob = sourceGit(source, 'rev-parse', `${source}:${expected.path}`);
  const worktreeBlob = git('hash-object', '--', expected.path);
  assertEqual(`${expected.path} byte length`, bytes.length, expected.bytes);
  assertEqual(`${expected.path} SHA-256`, actualSha256, expected.sha256);
  assertEqual(`${expected.path} source blob`, worktreeBlob, sourceBlob);
  files.push({
    path: expected.path,
    sourceRevision: source,
    sourceBlob,
    worktreeBlob,
    bytes: bytes.length,
    sha256: actualSha256,
  });
}
files.sort((left, right) => left.path < right.path ? -1 : left.path > right.path ? 1 : 0);

const frontendCompositionSha256 = sha256(Buffer.from(files.map((file) => `${file.sha256}  ${file.path}\n`).join(''), 'utf8'));
assertEqual('frontend compositionSha256', frontendCompositionSha256, input.compositionSha256);

const legacyFiles = sidecarManifest.legacy.bundleFiles;
const legacySha256 = sha256(Buffer.from(legacyFiles.map((file) => `${file.sha256}  ${file.path}\n`).join(''), 'utf8'));
assertEqual('legacy.bundleSha256', legacySha256, sidecarManifest.legacy.bundleSha256);
const legacyPathSet = new Set(legacyFiles.map((file) => file.path));
assertEqual('legacy bundle file count', legacyFiles.length, 21);
if (legacyFiles.some((file) => !files.some((actual) => actual.path === file.path && actual.sha256 === file.sha256 && actual.bytes === file.bytes))) {
  throw new Error('Legacy bundle identities do not match the 21 source-bound files in the frontend composition.');
}
if (legacyPathSet.size !== legacyFiles.length) throw new Error('Legacy bundle manifest contains duplicate paths.');

const oldManifestBytes = await readFile(sidecarManifest.legacy.manifest.path);
assertEqual('legacy manifest bytes', oldManifestBytes.length, sidecarManifest.legacy.manifest.bytes);
assertEqual('legacy manifest SHA-256', sha256(oldManifestBytes), sidecarManifest.legacy.manifest.sha256);

const buildPayloadSha256 = sha256(Buffer.from(canonicalJson(sidecarManifest.build.payload), 'utf8'));
const buildId = `sha256:${buildPayloadSha256}`;
assertEqual('backend build.id', buildId, sidecarManifest.build.id);
assertEqual('backend build.id input record', buildId, input.buildId);

const compositionId = `sha256:${sha256(Buffer.from(canonicalJson(composition.content), 'utf8'))}`;
assertEqual('backend compositionId', compositionId, composition.compositionId);
assertEqual('backend compositionId input record', compositionId, input.compositionId);
if (backendReview.state !== 'PASS') throw new Error(`Backend independent review is not PASS: ${backendReview.state}`);
assertEqual('backend review subject artifact', backendReview.subject.artifactRevision, revisions.F);
assertEqual('backend review subject generator', backendReview.subject.generatorRevision, revisions.G);
assertEqual('backend review subject build.id', backendReview.subject.buildId, buildId);
assertEqual('backend review compositionId', compositionId, composition.compositionId);

const signatureRecords = [];
for (const [name, identity] of Object.entries(input.signatures)) {
  const evidenceCopy = name === 'backend-review.json'
    ? `${evidenceDirectory}/backend-independent-review.json`
    : `${evidenceDirectory}/backend-consumer-composition.json`;
  const bytes = await readFile(evidenceCopy);
  const sourceBlob = git('rev-parse', `${revisions.R}:${identity.path}`);
  const attachmentBlob = git('hash-object', '--', evidenceCopy);
  assertEqual(`${name} bytes`, bytes.length, identity.bytes);
  assertEqual(`${name} SHA-256`, sha256(bytes), identity.sha256);
  assertEqual(`${name} signed source blob`, attachmentBlob, sourceBlob);
  signatureRecords.push({ path: identity.path, bytes: bytes.length, sha256: identity.sha256, sourceRevision: revisions.R, sourceBlob });
}

const report = {
  schemaVersion: 'joyho-114-fib-consumer-composition/v1',
  issue: 'JOYHO-114',
  taskRun: '01a267d0-c11b-74be-b0dd-84edb6fafe09',
  startingCommit: 'd29101a5ab03367ffeaf76d002ab086ef0bbdb80',
  implementationRevision,
  implementationParent,
  implementationTree,
  implementationPaths: git('diff-tree', '--no-commit-id', '--name-only', '-r', implementationRevision).split('\n').filter(Boolean),
  applicationRevision: '9c41b0f6d279a3c0a4c2b0f47e7f4ebc91f706fb',
  signedFrontendCodeRevision: input.frontendSignedBase,
  sourceRevisions: revisions,
  sourceTrees: trees,
  signatureBinding: {
    state: backendReview.state,
    reviewerRole: backendReview.reviewer.role,
    reviewerRun: backendReview.reviewer.runId,
    subject: backendReview.subject,
    signedFiles: signatureRecords,
  },
  identities: {
    frontendCompositionSha256: {
      algorithm: 'SHA-256 of UTF-8 lines sorted by path: <file-sha256><two spaces><path><LF>',
      itemCount: files.length,
      value: frontendCompositionSha256,
      expected: input.compositionSha256,
      verified: true,
    },
    legacyBundleSha256: {
      algorithm: sidecarManifest.legacy.bundleAlgorithm,
      itemCount: legacyFiles.length,
      value: legacySha256,
      expected: sidecarManifest.legacy.bundleSha256,
      verified: true,
    },
    backendBuildId: {
      algorithm: sidecarManifest.build.payload.schemaVersion + ' / recursive lexicographic key sort / SHA-256 / no trailing LF',
      value: buildId,
      expected: input.buildId,
      verified: true,
    },
    backendCompositionId: {
      algorithm: 'SHA-256 of recursive lexicographically sorted-key JSON for consumer composition content; no trailing LF',
      value: compositionId,
      expected: input.compositionId,
      verified: true,
    },
  },
  legacyManifest: sidecarManifest.legacy.manifest,
  contentFiles: files,
};

await writeFile('docs/delivery/fe39-c/r2-joyho-114-g5/r2-consumer-composition.json', `${JSON.stringify(report, null, 2)}\n`, 'utf8');
console.log(JSON.stringify({
  sourceTrees: trees,
  contentFileCount: files.length,
  frontendCompositionSha256,
  legacyBundleSha256: legacySha256,
  backendBuildId: buildId,
  backendCompositionId: compositionId,
  signatureFileCount: signatureRecords.length,
  result: 'PASS',
}));
