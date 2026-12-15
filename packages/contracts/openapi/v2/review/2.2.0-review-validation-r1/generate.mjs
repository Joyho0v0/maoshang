import { execFileSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { existsSync, lstatSync } from 'node:fs';
import { mkdir, open, readFile, readdir, realpath, rename, rm, writeFile } from 'node:fs/promises';
import { basename, dirname, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';

const INPUT_REVISION = '9c41b0f6d279a3c0a4c2b0f47e7f4ebc91f706fb';
const INPUT_TREE = '1ae17538541839ce78d4dcc6fda5ebf8efcd343c';
const GENERATOR_CODE_PATH = 'packages/contracts/openapi/v2/review/2.2.0-review-validation-r1/generate.mjs';
const README_CODE_PATH = 'packages/contracts/openapi/v2/review/2.2.0-review-validation-r1/README.md';
const TEST_CODE_PATH = 'tests/contract/fe39-c-runtime-document.test.ts';
const RUN_CODE_PATH = 'docs/delivery/fe39-c-validator-r1/run.py';
const CASESPEC_SOURCE_REVISION = '4766e0f9c483b29e2e2f08fc86b5b3c8335a31d7';
const RUNNER_SOURCE_REVISION = '35f36a1dc1b57757eb9fae8139dfef1fa6451f2e';
const OLD = 'packages/contracts/openapi/v2/review/2.2.0-review';
const SIDE_CAR = 'packages/contracts/openapi/v2/review/2.2.0-review-validation-r1';
const DELIVERY = 'docs/delivery/fe39-c-validator-r1';
const DELIVERY_R4 = `${DELIVERY}/r4-bounded`;
const E3 = `${DELIVERY_R4}/e3-candidate-20261211`;
const E4 = `${DELIVERY_R4}/e4-delta-4766e0f`;
const EXPECTED = {
  yaml: { bytes: 617127, sha256: '1a5db343470d59df008b079821c74278aa453f242d87bf619d0cecf2c07266b3' },
  client: { bytes: 848661, sha256: '99879b525e6db881c28a64fbb2c0cd4341cf5ada500485818a905bc95d7a97a2' },
  validator: { bytes: 12611, sha256: 'd44c5c8b145b9bfc3b351c4c7a2399b2f6cf1b05d2e0d1b1351626c6db565292' },
  expandedDocument: { bytes: 16431445, sha256: '6d0b8e66f4dceb026f9d28f418694362111dab68a1d3ab7611018f8f93b872e7' },
  rootLock: { bytes: 167509, sha256: 'c3272301cf1fbfc17af23b63a15d239e9256aead9a3f202cbf8af5e1b2e1a79c' },
  webLock: { bytes: 193874, sha256: '67f9b523dadfcfbe6c630dd68ce823b3d93fe9238bb103dac22f9396f0ecfca4' },
};
const FROZEN_IDENTITIES = {
  [`${OLD}/fixtures.2.1.1.json`]: { bytes: 48748, sha256: 'e4f734069e4a7bcc9734aa5ae540e806716ccf010f03f1cf64a43dc0b3aaebfa' },
  [`${OLD}/approved-diff.json`]: { bytes: 11015, sha256: '0012fa259cf69c3d9af8db773b9984157a8c6ec2be8960a1db44858186175d6b' },
  [`${OLD}/runtime-validator.mjs`]: EXPECTED.validator,
  [`${OLD}/types.ts`]: { bytes: 15282996, sha256: '60482a618b71ad486763fcab6b06e0e80d409bb1c641c0b0132395449e35ef1f' },
  [`${OLD}/fixtures.json`]: { bytes: 77416, sha256: '1896bbca0bfcf954590dd5a91c147d0668df67f31e36e0ba932790fa5f484665' },
  [`${OLD}/joyho-40-components.yaml`]: { bytes: 54852, sha256: '47a9d0ac3eca8e03b1b353127042623652f372e8d6a98d8d79b9fb2d2e91b0e0' },
  [`${OLD}/joyho-40-operations.json`]: { bytes: 30522, sha256: 'd365a3d867f344b6bcd13217e69efdf8f614328d6ebba9fe8536841eb9c322d9' },
  [`${OLD}/validate-joyho-40-review.mjs`]: { bytes: 24912, sha256: '30c68396b5a670a70953e86e24bf110319b7b866a6aab482446ef4a584910e62' },
  [`${OLD}/manifest.json`]: { bytes: 6566, sha256: '453a756fbf33089479e5b49ff07f9c192bcc4341630b04adae03e6651c941ab0' },
  [`${OLD}/openapi.2.1.1.yaml`]: { bytes: 160358, sha256: '98322741f4c304cd4430b011e676bc5bceedf3ce6d41c7b59e865ead559e88db' },
  [`${OLD}/runtime-validator.ts`]: { bytes: 14649, sha256: '5de58d122c4a8bfdc9bb76f11c2be3407bd6f4c8c32a638cc80976c98c429443' },
  [`${OLD}/client.ts`]: { bytes: 955304, sha256: 'dec3e50baf11e69f6d444f91d4ff22985dfc249fbebd26a2b1a3031395d4487e' },
  [`${OLD}/header-matrix.json`]: { bytes: 33838, sha256: '1c522c7fc91a0367a89c05da83363ea7b8452fe375283da9648ac7b1a84dc641' },
  [`${OLD}/consumer-inventory.json`]: { bytes: 37768, sha256: '0d97518df882f2d7023e4472701468c26897a77166bc9b3ad40815b1b6c2fb67' },
  [`${OLD}/README.md`]: { bytes: 9125, sha256: 'c96d87f308d231816aaba9cd7d3e6b88e08ef61d63a8cead8ea3bd26ee07aa74' },
  [`${OLD}/build-joyho-40-review.mjs`]: { bytes: 32212, sha256: 'd1c1d96487128be4169c431460e68fad321181f2ff3c6d7bc7677e513842886f' },
  [`${OLD}/document.json`]: EXPECTED.expandedDocument,
  [`${OLD}/openapi.yaml`]: EXPECTED.yaml,
  [`${OLD}/generate.mjs`]: { bytes: 70557, sha256: 'e73fdd2f3558ba57ee1438653f8ac0d7c007a58c4851968ee4436d9ba7aabe98' },
  [`${OLD}/client.mjs`]: EXPECTED.client,
  'package.json': { bytes: 2788, sha256: '377838bbceef23f322ef15d34b4630c209a8688a157b6913c76829701d5b6795' },
  'package-lock.json': EXPECTED.rootLock,
  'apps/web/package.json': { bytes: 1327, sha256: '5ac748c6b6ba165bd22d7239ee6adcf80205ffa110d944d73d95fea2eb9b14e6' },
  'apps/web/package-lock.json': EXPECTED.webLock,
  'docs/design/joyho-40-documents-delivery-tasks-backend-design.md': { bytes: 70250, sha256: 'ba3f544a81a22d0998752f1c629af528b46e61e77a28c886b1095abd4ede592f' },
  'docs/superpowers/plans/2026-11-21-documents-delivery-tasks.md': { bytes: 31938, sha256: '5c980769fc7041ac279f0fd86d3c1f2f57d3d0055210fabab4a3702fc4cdcbfa' },
};
const REPORTS = {
  'double-generation.json': 'doubleGeneration',
  'schema-equivalence.json': 'schemaEquivalence',
  'reference-graph.json': 'referenceGraph',
  'validator-samples.json': 'validatorSamples',
  'client-compatibility.json': 'clientCompatibility',
  'protected-inputs.json': 'protectedInputs',
};
const REPORT_KINDS = { doubleGeneration: 'double-generation', schemaEquivalence: 'schema-equivalence', referenceGraph: 'reference-graph', validatorSamples: 'validator-samples', clientCompatibility: 'client-compatibility', protectedInputs: 'protected-inputs' };
const LOCKED_TOOLS = { node: '22.22.3', npm: '11.6.2', yaml: '2.9.1', ajv: '8.20.0', ajvFormats: '3.0.1', vitest: '4.1.12' };
const revisionPattern = /^[0-9a-f]{40}$/;

function frozenClientCaseValueMatches(row, oracle) {
  if (!row || !oracle || row.operationId !== oracle.operationId || row.expected?.stage !== oracle.stage
    || row.expected?.fetchDelta !== oracle.fetchDelta || row.expected?.behavior !== oracle.behavior
    || row.reachedStage !== oracle.stage || row.fetchAfter - row.fetchBefore !== oracle.fetchDelta) return false;
  if (oracle.requestInput !== undefined && canonical(row.requestInput) !== canonical(oracle.requestInput)) return false;
  if (oracle.requestInput !== undefined && row.rawObservation?.wire !== null && oracle.operationIdentity) {
    if (!wireMatchesFrozenRequest(row.rawObservation.wire, oracle.requestInput, oracle.operationIdentity)) return false;
  }
  if (oracle.expectedError !== undefined && (row.expectedOriginalError !== oracle.expectedError || row.errorMessageRaw !== oracle.expectedError)) return false;
  if (oracle.requestChecks?.query !== undefined && canonical(row.requestInput?.query) !== canonical(oracle.requestChecks.query)) return false;
  if (oracle.requestChecks?.query !== undefined) {
    const expectedQuery = Object.entries(oracle.requestChecks.query).flatMap(([name, value]) => (Array.isArray(value) ? value : [value]).map((item) => [name, String(item)]));
    let actualQuery;
    try { actualQuery = [...new URL(row.rawObservation?.wire?.url, 'http://fe39.invalid').searchParams.entries()]; } catch { return false; }
    if (JSON.stringify(actualQuery) !== JSON.stringify(expectedQuery)) return false;
  }
  if (oracle.requestChecks?.absentHeader && Object.keys(row.requestInput?.headers ?? {}).some((name) => name.toLowerCase() === oracle.requestChecks.absentHeader.toLowerCase())) return false;
  if (oracle.requestChecks?.body !== undefined && canonical(row.requestInput?.body) !== canonical(oracle.requestChecks.body)) return false;
  if (oracle.responsePayload !== undefined && canonical(row.rawObservation?.response?.payload) !== canonical(oracle.responsePayload)) return false;
  return true;
}

function wireMatchesFrozenRequest(wire, input, operationIdentity) {
  if (!input || !operationIdentity || !wire || wire.credentials !== 'include' || wire.method !== operationIdentity.method || typeof wire.url !== 'string') return false;
  let expectedPath = `/api/v2${operationIdentity.path}`;
  for (const [name, value] of Object.entries(input.pathParams ?? {})) expectedPath = expectedPath.replaceAll(`{${name}}`, encodeURIComponent(String(value)));
  if (/\{[^}]+\}/.test(expectedPath)) return false;
  const query = new URLSearchParams();
  for (const [name, value] of Object.entries(input.query ?? {})) for (const item of Array.isArray(value) ? value : [value]) query.append(name, String(item));
  const queryString = query.toString();
  if (wire.url !== expectedPath + (queryString ? `?${queryString}` : '')) return false;
  const expectedHeaders = { accept: 'application/json' };
  for (const [name, value] of Object.entries(input.headers ?? {})) expectedHeaders[String(name).toLowerCase()] = String(value);
  if (input.body !== undefined) expectedHeaders['content-type'] = 'application/json';
  if (canonical(wire.headers) !== canonical(expectedHeaders)) return false;
  return input.body === undefined ? wire.body === null : wire.body === JSON.stringify(input.body);
}

function replayResponseMatches(control, replay, expectedProblem) {
  const controlObservation = control?.rawObservation;
  const replayObservation = replay?.rawObservation;
  const controlResponse = controlObservation?.response;
  const replayResponse = replayObservation?.response;
  if (!control || !replay || !controlResponse || !replayResponse
    || control.attemptId !== replay.attemptId
    || control.operationId !== replay.operationId
    || canonical(control.requestInput) !== canonical(replay.requestInput)
    || canonical(controlObservation.wire) !== canonical(replayObservation.wire)
    || controlResponse.status !== 503 || replayResponse.status !== 503
    || expectedProblem === undefined || canonical(controlResponse.payload) !== canonical(expectedProblem)
    || canonical(replayResponse.payload) !== canonical(expectedProblem)
    || controlResponse.body !== replayResponse.body) return false;
  let decodedControlBody;
  let decodedReplayBody;
  try {
    decodedControlBody = JSON.parse(controlResponse.body);
    decodedReplayBody = JSON.parse(replayResponse.body);
  } catch { return false; }
  if (canonical(decodedControlBody) !== canonical(expectedProblem) || canonical(decodedReplayBody) !== canonical(expectedProblem)) return false;
  const normalizedControlErrorHeaders = Object.fromEntries(new Headers(control.errorHeaders ?? {}).entries());
  if (Object.hasOwn(controlResponse.headers, 'idempotent-replay') || Object.hasOwn(normalizedControlErrorHeaders, 'idempotent-replay')) return false;
  if (canonical(normalizedControlErrorHeaders) !== canonical(controlResponse.headers) || replay.errorHeaders !== null) return false;
  const expectedHeaders = { ...controlResponse.headers, 'idempotent-replay': 'true' };
  return canonical(replayResponse.headers) === canonical(expectedHeaders);
}

const json = (value) => JSON.stringify(value, null, 2) + '\n';
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
const identity = (path, bytes) => ({ path, bytes: bytes.length, sha256: sha256(bytes) });

function fail(message, code = 1) {
  process.stderr.write(`fe39-generate: ${message}\n`);
  process.exitCode = code;
  throw new Error(`fe39-generate: ${message}`);
}

function argsFor(argv, allowed) {
  const result = {};
  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];
    if (!/^--[A-Za-z][A-Za-z0-9-]*$/.test(token)) fail(`invalid argument token ${token}`, 2);
    const name = token.slice(2);
    if (!allowed.has(name)) fail(`unknown argument --${name}`, 2);
    if (Object.hasOwn(result, name)) fail(`duplicate argument --${name}`, 2);
    const value = argv[index + 1];
    if (typeof value !== 'string' || value.length === 0 || value.startsWith('--')) fail(`missing value for --${name}`, 2);
    result[name] = value;
    index += 1;
  }
  return result;
}

function required(args, name) {
  const value = args[name];
  if (typeof value !== 'string' || value.length === 0) fail(`missing --${name}`, 2);
  return value;
}

function assertInputRevision(value) {
  if (value !== INPUT_REVISION) fail(`--input-revision must be ${INPUT_REVISION}`);
}

function within(parent, child) {
  const rel = relative(parent, child);
  return rel === '' || (rel !== '..' && !rel.startsWith(`..${sep}`) && !rel.startsWith(sep));
}

async function assertPhysicalFile(path, root, label) {
  const absolute = resolve(path);
  const physicalRoot = await realpath(root);
  if (!within(physicalRoot, absolute)) fail(`${label} is outside the physical bundle root`);
  let current = absolute;
  while (current !== physicalRoot) {
    const stat = lstatSync(current);
    if (stat.isSymbolicLink()) fail(`${label} has a symlink path component`);
    current = dirname(current);
    if (!within(physicalRoot, current)) fail(`${label} traverses outside the physical bundle root`);
  }
  const stat = lstatSync(absolute);
  if (!stat.isFile() || stat.isSymbolicLink() || await realpath(absolute) !== absolute) fail(`${label} is not a physical regular file`);
}

async function canonicalCandidate(candidate) {
  let current = resolve(candidate);
  const suffix = [];
  while (true) {
    try {
      const existing = await realpath(current);
      return resolve(existing, ...suffix.reverse());
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
      const parent = dirname(current);
      if (parent === current) return current;
      suffix.push(basename(current));
      current = parent;
    }
  }
}

async function assertNoSymlinkPath(root, candidate, label) {
  const base = resolve(root);
  const target = resolve(candidate);
  if (!within(base, target)) fail(`${label} is not under the expected input root: ${target}`);
  const parts = relative(base, target).split(sep).filter(Boolean);
  let current = base;
  for (const part of parts) {
    current = resolve(current, part);
    try {
      if (lstatSync(current).isSymbolicLink()) fail(`${label} contains a symbolic-link path component: ${current}`);
    } catch (error) {
      if (error.code === 'ENOENT') break;
      throw error;
    }
  }
}

async function assertOutsideInput(inputRoot, candidate, label, { allowSidecar = false, allowE4Evidence = false, allowAttemptOutput = false } = {}) {
  const input = await realpath(inputRoot);
  const lexical = resolve(candidate);
  const target = await canonicalCandidate(candidate);
  const lexicalIsInside = within(input, lexical);
  if (lexicalIsInside) {
    // Check the requested spelling before resolving it. Otherwise a NEW path
    // whose own component or ancestor is a symlink can escape to an external
    // directory and skip the input-root admission checks below.
    await assertNoSymlinkPath(input, lexical, label);
    if (!within(input, target)) fail(`${label} resolves outside the expected input root: ${target}`);
  }
  if (within(input, target)) {
    const sidecar = resolve(input, SIDE_CAR);
    const e4Evidence = resolve(input, E4, 'evidence');
    const isSidecar = allowSidecar && lexical === sidecar;
    const isE4Evidence = allowE4Evidence && lexical === e4Evidence;
    let attemptPlan;
    if (allowAttemptOutput && within(resolve(input, E4, 'attempts'), lexical)) {
      const attemptPath = dirname(lexical);
      const planPath = resolve(attemptPath, 'plan.json');
      await assertNoSymlinkPath(input, planPath, `${label} runner plan`);
      try { attemptPlan = await readJson(planPath); }
      catch { fail(`${label} has no runner attempt plan: ${planPath}`); }
      const bundleRoot = resolve(input, E4);
      const outArgs = (attemptPlan.argv ?? []).flatMap((arg, index, argv) => arg === '--out-dir' ? [argv[index + 1]] : arg.startsWith('--out-dir=') ? [arg.slice('--out-dir='.length)] : []);
      if (attemptPlan.schemaVersion !== 'fe39-attempt-plan/v2' || attemptPlan.bundleRoot !== bundleRoot || attemptPlan.attemptPath !== attemptPath
        || attemptPlan.phase !== 'build' || attemptPlan.purpose !== 'double-generation' || attemptPlan.outputPath !== lexical
        || attemptPlan.outputArchivePath !== relative(bundleRoot, lexical).split(sep).join('/')
        || attemptPlan.cwd !== input || outArgs.length !== 1 || resolve(outArgs[0]) !== lexical
        || canonical(attemptPlan.argv) !== canonical(process.argv) || attemptPlan.argv?.[1] !== fileURLToPath(import.meta.url)
        || attemptPlan.input?.inputRevision !== INPUT_REVISION || !revisionPattern.test(attemptPlan.input?.productRevision ?? '')
        || basename(attemptPath) !== attemptPlan.attemptId || !within(resolve(bundleRoot, 'attempts'), attemptPath)) fail(`${label} differs from its authorized runner plan: ${lexical}`);
    }
    if (!isSidecar && !isE4Evidence && !attemptPlan) fail(`${label} must be outside input root or an explicit runner-authorized output root: ${target}`);
    if (!lexicalIsInside) await assertNoSymlinkPath(input, lexical, label);
    if (target !== lexical) fail(`${label} must not resolve through a symbolic link: ${target}`);
  }
  const oldEvidence = await canonicalCandidate(resolve(process.cwd(), DELIVERY, 'evidence'));
  const oldR2 = await canonicalCandidate(resolve(process.cwd(), DELIVERY, 'r2'));
  const frozenE3 = await canonicalCandidate(resolve(process.cwd(), E3));
  const overlapsE3 = within(frozenE3, target) || within(target, frozenE3);
  const isApprovedE4 = allowE4Evidence && target === resolve(input, E4, 'evidence');
  if (within(oldEvidence, target) || within(target, oldEvidence) || within(oldR2, target) || within(target, oldR2) || (overlapsE3 && !isApprovedE4)) fail(`${label} overlaps protected historical evidence: ${target}`);
  return target;
}

async function assertArtifactRoot(inputRoot, candidate) {
  const input = await realpath(inputRoot);
  const target = resolve(candidate);
  const expected = resolve(input, SIDE_CAR);
  if (target !== expected) fail(`artifact-root must be the input sidecar: ${expected}`);
  await assertNoSymlinkPath(input, target, 'artifact-root');
  if (!existsSync(target) || !lstatSync(target).isDirectory()) fail(`artifact-root is not a directory: ${target}`);
  return target;
}

async function assertWritableArtifact(path, approvedRoot) {
  const root = resolve(approvedRoot);
  const target = resolve(path);
  if (!within(root, target)) fail(`artifact target escaped NEW sidecar: ${target}`);
  await assertNoSymlinkPath(root, target, 'artifact');
  try {
    const info = lstatSync(target);
    if (!info.isFile()) fail(`PATH_ADMISSION: artifact target is not a regular file: ${target}`);
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
}

async function bytesAt(root, path) { return readFile(resolve(root, path)); }

async function regularFiles(root, relativeDirectory) {
  const result = [];
  const visit = async (directory, prefix) => {
    for (const entry of await readdir(directory, { withFileTypes: true })) {
      const path = `${prefix}/${entry.name}`;
      if (entry.isDirectory()) await visit(resolve(directory, entry.name), path);
      else if (entry.isFile()) result.push(path);
      else fail(`frozen input contains a non-file entry: ${path}`);
    }
  };
  await visit(resolve(root, relativeDirectory), relativeDirectory);
  return result.sort();
}

async function checkedInput(root, path, expected) {
  const stat = lstatSync(resolve(root, path));
  if (!stat.isFile() || stat.isSymbolicLink()) fail(`frozen input is not a regular file: ${path}`);
  if ((stat.mode & 0o777) !== 0o644) fail(`frozen input Git mode mismatch: ${path}`);
  const bytes = await bytesAt(root, path);
  const actual = identity(path, bytes);
  if (actual.bytes !== expected.bytes || actual.sha256 !== expected.sha256) fail(`frozen input mismatch at ${path}: expected ${expected.bytes}/${expected.sha256}, got ${actual.bytes}/${actual.sha256}`);
  return bytes;
}

async function nodePackageVersion(root, name) {
  const value = JSON.parse(await readFile(resolve(root, 'node_modules', name, 'package.json'), 'utf8')).version;
  if (typeof value !== 'string') fail(`package ${name} has no version`);
  return value;
}

async function npmVersion(root) {
  try { return execFileSync('npm', ['--version'], { cwd: root, encoding: 'utf8' }).trim(); }
  catch (error) { fail(`npm version could not be observed: ${error.message}`); }
}

async function dependencyIdentities(root) {
  const lock = JSON.parse(await readFile(resolve(root, 'package-lock.json'), 'utf8'));
  return Object.entries(lock.packages ?? {})
    .filter(([lockKey, item]) => lockKey.startsWith('node_modules/') && item?.version && item?.integrity)
    .map(([lockKey, item]) => ({ lockPath: 'package-lock.json', lockKey, name: item.name ?? lockKey.slice('node_modules/'.length), version: item.version, integrity: item.integrity }))
    .sort((left, right) => left.lockKey.localeCompare(right.lockKey));
}

async function preflightInput(inputRoot, codeGit) {
  const expectedPaths = Object.keys(FROZEN_IDENTITIES).sort();
  const oldActualPaths = await regularFiles(inputRoot, OLD);
  const oldExpectedPaths = expectedPaths.filter((path) => path.startsWith(`${OLD}/`));
  if (JSON.stringify(oldActualPaths) !== JSON.stringify(oldExpectedPaths)) fail(`frozen OLD file set mismatch: expected ${oldExpectedPaths.length}, got ${oldActualPaths.length}`);
  if (!codeGit) fail('FE39_GI_CODE_GIT is required for frozen input mode/blob verification');
  for (const path of expectedPaths) {
    await checkedInput(inputRoot, path, FROZEN_IDENTITIES[path]);
    const expectedGit = gitBlob(codeGit, INPUT_REVISION, path);
    const actualBlob = execFileSync('git', ['hash-object', resolve(inputRoot, path)], { encoding: 'utf8' }).trim();
    if (expectedGit.gitMode !== '100644' || expectedGit.gitBlob !== actualBlob) fail(`frozen input Git identity mismatch: ${path}`);
  }
  const rootPackage = JSON.parse(await readFile(resolve(inputRoot, 'package.json'), 'utf8'));
  const webPackage = JSON.parse(await readFile(resolve(inputRoot, 'apps/web/package.json'), 'utf8'));
  if (!rootPackage.name || !webPackage.name) fail('package identity preflight failed');
  const tools = { node: process.version.slice(1), npm: await npmVersion(inputRoot), yaml: await nodePackageVersion(inputRoot, 'yaml'), ajv: await nodePackageVersion(inputRoot, 'ajv'), ajvFormats: await nodePackageVersion(inputRoot, 'ajv-formats'), vitest: await nodePackageVersion(inputRoot, 'vitest') };
  if (JSON.stringify(tools) !== JSON.stringify(LOCKED_TOOLS)) fail(`locked tool mismatch: ${JSON.stringify(tools)}`);
  return { rootPackage, webPackage, tools };
}

async function atomicWrite(path, bytes, approvedRoot) {
  await assertWritableArtifact(path, approvedRoot);
  if (existsSync(path)) {
    const existing = await readFile(path);
    if (Buffer.compare(existing, bytes) !== 0) fail(`ATOMIC_OUTPUT refusing to overwrite different artifact ${path}`);
    return false;
  }
  await mkdir(dirname(path), { recursive: true });
  const temporary = `${path}.tmp-${process.pid}-${randomUUID()}`;
  let ownedTemporary = false;
  let phase = 'write';
  let handle;
  try {
    handle = await open(temporary, 'wx');
    ownedTemporary = true;
    await handle.writeFile(bytes);
    await handle.close();
    handle = undefined;
    phase = 'rename';
    await rename(temporary, path);
    return true;
  } catch (error) {
    if (handle) await handle.close().catch(() => {});
    if (ownedTemporary) await rm(temporary, { force: true });
    fail(`ATOMIC_OUTPUT ${phase} failed (${error.code ?? 'ERROR'}): ${error.message}`);
  }
}

async function readJson(path) { return JSON.parse(await readFile(path, 'utf8')); }
function canonical(value) {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value !== null && typeof value === 'object') return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${canonical(value[key])}`).join(',')}}`;
  return JSON.stringify(value);
}
function canonicalSha(value) { return `sha256:${sha256(Buffer.from(canonical(value), 'utf8'))}`; }
function pathForEvidence(name, evidenceRoot, codeGit) {
  const target = resolve(evidenceRoot, name);
  if (!within(resolve(process.cwd(), E4, 'evidence'), target)) fail(`evidence path is outside E4 evidence: ${name}`);
  return `evidence/${name.split(sep).join('/')}`;
}

function commandOutputDirectory(argv) {
  const values = [];
  for (let index = 0; index < argv.length; index += 1) {
    if (argv[index] === '--out-dir' && typeof argv[index + 1] === 'string' && !argv[index + 1].startsWith('--')) values.push(argv[++index]);
    else if (argv[index].startsWith('--out-dir=')) values.push(argv[index].slice('--out-dir='.length));
  }
  return values.length === 1 && values[0] ? values[0] : null;
}

function resolvePointer(document, pointer) {
  if (!pointer.startsWith('#/')) fail(`schema reference is not local: ${pointer}`);
  return pointer.slice(2).split('/').map((part) => part.replaceAll('~1', '/').replaceAll('~0', '~')).reduce((value, part) => {
    if (value === null || typeof value !== 'object' || !Object.hasOwn(value, part)) fail(`unresolved schema reference: ${pointer}`);
    return value[part];
  }, document);
}

function sortedJson(value) {
  if (Array.isArray(value)) return value.map(sortedJson);
  if (value !== null && typeof value === 'object') return Object.fromEntries(Object.keys(value).sort().map((key) => [key, sortedJson(value[key])]));
  return value;
}

function expandSchema(value, document, active = new Set(), memo = new Map()) {
  if (Array.isArray(value)) return value.map((item) => expandSchema(item, document, active, memo));
  if (value === null || typeof value !== 'object') return value;
  if (typeof value.$ref === 'string' && value.$ref.startsWith('#/components/schemas/')) {
    const ref = value.$ref;
    if (active.has(ref)) fail(`schema cycle: ${ref}`);
    if (memo.has(ref) && Object.keys(value).length === 1) return structuredClone(memo.get(ref));
    active.add(ref);
    const target = expandSchema(resolvePointer(document, ref), document, active, memo);
    active.delete(ref);
    memo.set(ref, target);
    const siblings = Object.fromEntries(Object.entries(value).filter(([key]) => key !== '$ref').map(([key, item]) => [key, expandSchema(item, document, active, memo)]));
    for (const [key, sibling] of Object.entries(siblings)) if (Object.hasOwn(target, key) && canonical(target[key]) !== canonical(sibling)) fail(`schema sibling conflict at ${ref}/${key}`);
    return Object.keys(siblings).length === 0 ? structuredClone(target) : { ...structuredClone(target), ...siblings };
  }
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, expandSchema(item, document, active, memo)]));
}

function collectRefs(value, refs = new Set(), locations = [], pointer = '') {
  if (Array.isArray(value)) value.forEach((item, index) => collectRefs(item, refs, locations, `${pointer}/${index}`));
  else if (value !== null && typeof value === 'object') for (const [key, item] of Object.entries(value)) {
    const escapedKey = key.replace(/~/g, '~0').replace(/\//g, '~1');
    if (key === '$ref' && typeof item === 'string') { refs.add(item); locations.push({ sourcePointer: `${pointer}/$ref`, reference: item }); }
    collectRefs(item, refs, locations, `${pointer}/${escapedKey}`);
  }
  return { refs, locations };
}

function schemaRefGraph(document) {
  const schemaRefs = collectRefs(document.components?.schemas ?? {});
  const localSchemaRefs = new Set([...schemaRefs.refs].filter((ref) => ref.startsWith('#/components/schemas/')));
  const cycles = [];
  const unresolved = [];
  const visit = (ref, active, done) => {
    if (active.includes(ref)) { cycles.push([...active, ref].join(' -> ')); return; }
    if (done.has(ref)) return;
    let target;
    try { target = resolvePointer(document, ref); } catch { unresolved.push(ref); return; }
    done.add(ref);
    for (const child of collectRefs(target).refs) if (child.startsWith('#/components/schemas/')) visit(child, [...active, ref], done);
  };
  const done = new Set();
  for (const ref of localSchemaRefs) visit(ref, [], done);
  return { schemaRefs, localSchemaRefs, cycles, unresolved, allRefs: collectRefs(document) };
}

function schemaRows(yamlDocument, runtimeDocument, oldDocument) {
  const names = Object.keys(yamlDocument.components?.schemas ?? {}).sort();
  return Object.fromEntries(names.map((name) => {
    const yamlValue = sortedJson(expandSchema(yamlDocument.components.schemas[name], yamlDocument));
    const runtimeValue = sortedJson(expandSchema(runtimeDocument.components.schemas[name], runtimeDocument));
    const oldValue = sortedJson(expandSchema(oldDocument.components.schemas[name], oldDocument));
    const yamlSha256 = sha256(Buffer.from(JSON.stringify(yamlValue), 'utf8'));
    const runtimeSha256 = sha256(Buffer.from(JSON.stringify(runtimeValue), 'utf8'));
    const oldSha256 = sha256(Buffer.from(JSON.stringify(oldValue), 'utf8'));
    if (canonical(yamlValue) !== canonical(runtimeValue) || canonical(yamlValue) !== canonical(oldValue)) fail(`schema equivalence mismatch at ${name}`);
    return [name, { yamlSha256, runtimeSha256, oldSha256 }];
  }));
}

async function documentCommand(args) {
  const inputRoot = resolve(required(args, 'input-root'));
  assertInputRevision(required(args, 'input-revision'));
  let outputRoot;
  try {
    outputRoot = await assertOutsideInput(inputRoot, required(args, 'out-dir'), 'out-dir', { allowSidecar: true, allowAttemptOutput: true });
  } catch (error) {
    fail(`PATH_ADMISSION: ${error.message}`);
  }
  const yamlBytes = await checkedInput(inputRoot, `${OLD}/openapi.yaml`, EXPECTED.yaml);
  await preflightInput(inputRoot, process.env.FE39_GI_CODE_GIT);
  const old = await oldIdentities(inputRoot);
  if (old.bundleSha256 !== 'a90018a10a447253a5ecbea635df39c05bad9274a56d1659be893a566c4b3f67') fail(`legacy bundle mismatch before generation: ${old.bundleSha256}`);
  let parsed;
  try { parsed = parse(yamlBytes.toString('utf8')); }
  catch (error) { fail(`YAML parse failed: ${error.message}`); }
  let outputBytes;
  try {
    outputBytes = Buffer.from(JSON.stringify(parsed), 'utf8');
    if (JSON.stringify(JSON.parse(outputBytes.toString('utf8'))) !== outputBytes.toString('utf8')) fail('document is not JSON round-trip stable');
  } catch (error) { fail(`lossless JSON serialization failed: ${error.message}`); }
  await atomicWrite(resolve(outputRoot, 'runtime-document.json'), outputBytes, outputRoot);
  process.stdout.write(JSON.stringify({ inputRevision: INPUT_REVISION, inputBytes: yamlBytes.length, inputSha256: sha256(yamlBytes), outputBytes: outputBytes.length, outputSha256: sha256(outputBytes), serialization: 'utf8-json-stringify-preserve-insertion-order-no-bom-no-final-lf' }) + '\n');
}

async function oldIdentities(inputRoot) {
  const manifestPath = `${OLD}/manifest.json`;
  const legacyManifestBytes = await bytesAt(inputRoot, manifestPath);
  const legacyManifest = JSON.parse(legacyManifestBytes);
  const bundlePaths = [...Object.keys(legacyManifest.candidateDigests ?? {}).map((path) => `${OLD}/${path}`), ...Object.keys(legacyManifest.designDigests ?? {})];
  const bundleFiles = [];
  for (const path of bundlePaths) bundleFiles.push(identity(path, await bytesAt(inputRoot, path)));
  const bundleMaterial = bundleFiles.map((file) => `${file.sha256}  ${file.path}`).join('\n') + '\n';
  return { legacyManifest, legacyManifestFile: identity(manifestPath, legacyManifestBytes), bundleFiles, bundleSha256: sha256(Buffer.from(bundleMaterial, 'utf8')) };
}

function gitBlob(codeGit, revision, path) {
  try {
    const line = execFileSync('git', ['-C', codeGit, 'ls-tree', '-r', '--full-tree', revision, '--', path], { encoding: 'utf8' }).trim();
    const [mode, objectType, blob, ...parts] = line.split(/\s+/);
    if (objectType !== 'blob' || parts.join(' ') !== path) fail(`code identity is not a blob: ${path}`);
    return { gitBlob: blob, gitMode: mode };
  } catch (error) { fail(`cannot resolve code identity ${revision}:${path}: ${error.message}`); }
}

function gitBlobBytes(codeGit, revision, path) {
  try { return execFileSync('git', ['-C', codeGit, 'show', `${revision}:${path}`]); }
  catch (error) { fail(`cannot read claimed Git blob ${revision}:${path}: ${error.message}`); }
}

function gitTreeEntries(codeGit, revision) {
  const raw = execFileSync('git', ['-C', codeGit, 'ls-tree', '-rz', '--full-tree', revision]);
  return raw.toString('utf8').split('\0').filter(Boolean).map((entry) => {
    const match = /^(100644|100755) blob ([0-9a-f]{40})\t(.+)$/.exec(entry);
    if (!match) fail(`unexpected protected tree entry at ${revision}: ${entry}`);
    return { mode: match[1], gitBlob: match[2], path: match[3] };
  });
}

function gitTreeBlobContents(codeGit, entries) {
  const input = `${entries.map((entry) => entry.gitBlob).join('\n')}\n`;
  const output = execFileSync('git', ['-C', codeGit, 'cat-file', '--batch'], { input, maxBuffer: 128 * 1024 * 1024 });
  const result = new Map();
  let offset = 0;
  for (const entry of entries) {
    const headerEnd = output.indexOf(0x0a, offset);
    if (headerEnd < 0) fail(`A tree blob batch header is truncated: ${entry.path}`);
    const header = output.subarray(offset, headerEnd).toString('utf8').split(' ');
    const size = Number(header[2]);
    if (header[0] !== entry.gitBlob || header[1] !== 'blob' || !Number.isInteger(size) || size < 0) fail(`A tree blob batch identity is invalid: ${entry.path}`);
    const start = headerEnd + 1;
    const end = start + size;
    if (end >= output.length || output[end] !== 0x0a) fail(`A tree blob batch body is truncated: ${entry.path}`);
    result.set(entry.path, output.subarray(start, end));
    offset = end + 1;
  }
  if (offset !== output.length) fail('A tree blob batch contains unexpected trailing bytes');
  return result;
}

async function validateInputIndex(inputRoot, evidenceRoot, generatorRevision, codeGit) {
  const bytes = await readFile(resolve(evidenceRoot, 'input-index.json'));
  const index = JSON.parse(bytes);
  if (index.schemaVersion !== 'fe39-validator-r1-input-index/v2' || index.sourceRevision !== INPUT_REVISION || index.generatorRevision !== generatorRevision) fail('input-index subject/schema mismatch');
  const sourcePaths = Object.keys(FROZEN_IDENTITIES).sort();
  if (!Array.isArray(index.sources) || index.sources.length !== sourcePaths.length || new Set(index.sources.map((item) => item.path)).size !== sourcePaths.length) fail('input-index source coverage is incomplete');
  for (const pathValue of sourcePaths) {
    const item = index.sources.find((candidate) => candidate.path === pathValue);
    const actual = identity(pathValue, await bytesAt(inputRoot, pathValue));
    const frozen = FROZEN_IDENTITIES[pathValue];
    if (!item || item.revision !== INPUT_REVISION || item.bytes !== actual.bytes || item.sha256 !== actual.sha256 || actual.bytes !== frozen.bytes || actual.sha256 !== frozen.sha256) fail(`input-index source identity mismatch: ${pathValue}`);
  }
  const codePaths = [GENERATOR_CODE_PATH, README_CODE_PATH, TEST_CODE_PATH, RUN_CODE_PATH];
  if (!Array.isArray(index.code) || index.code.length !== codePaths.length || new Set(index.code.map((item) => item.path)).size !== codePaths.length) fail('input-index code coverage is incomplete');
  for (const pathValue of codePaths) {
    const item = index.code.find((candidate) => candidate.path === pathValue);
    const sourceRevision = pathValue === RUN_CODE_PATH ? RUNNER_SOURCE_REVISION
      : pathValue === README_CODE_PATH ? CASESPEC_SOURCE_REVISION : generatorRevision;
    if (!item || item.revision !== sourceRevision) fail(`input-index code source revision mismatch: ${pathValue}`);
    const actualGit = gitBlob(codeGit, sourceRevision, pathValue);
    const actualBytes = gitBlobBytes(codeGit, sourceRevision, pathValue);
    const workingBytes = await readFile(resolve(inputRoot, pathValue));
    if (item.bytes !== actualBytes.length || item.sha256 !== sha256(actualBytes)
      || item.gitBlob !== actualGit.gitBlob || item.gitMode !== actualGit.gitMode
      || Buffer.compare(workingBytes, actualBytes) !== 0) fail(`input-index code identity mismatch: ${pathValue}`);
  }
  return { path: pathForEvidence('input-index.json', evidenceRoot, codeGit), bytes };
}

async function validateCommandLedger(evidenceRoot, codeGit, bundleRoot, inputRoot) {
  const resolvedBundleRoot = resolve(bundleRoot);
  if (await realpath(resolvedBundleRoot) !== resolvedBundleRoot) fail('bundle root is not a physical path');
  if (resolvedBundleRoot !== resolve(inputRoot, E4) || resolve(evidenceRoot, '..') !== resolvedBundleRoot) fail('bundle-root/evidence-root mapping is not the declared single bundle');
  const ledgerPath = resolve(evidenceRoot, 'gate-ledger.json');
  const ledger = await readJson(ledgerPath);
  if (ledger.schemaVersion !== 'fe39-validator-r4-build-ledger/v3' || ledger.stage !== 'BUILD_ONLY_SEALED' || ledger.sealedBefore !== 'manifest' || !Array.isArray(ledger.commands) || ledger.commands.length === 0) fail('gate-ledger must be a sealed v3 build-only ledger');
  const { gunzipSync } = await import('node:zlib');
  const formalI2 = ledger.commands.filter((record) => record.purpose === 'i2-client-compatibility' && record.countScope === 'TEST_REPORTER');
  const generation = ledger.commands.filter((record) => record.purpose === 'double-generation');
  if (formalI2.length !== 1 || generation.length !== 2 || new Set(generation.map((record) => record.attemptId)).size !== 2) fail('gate-ledger requires one current I2 reporter and two distinct double-generation attempts');
  const generationByAttempt = new Map(generation.map((record) => [record.attemptId, record]));
  const formalBuildIds = new Set([...formalI2, ...generation].map((record) => record.id));
  let formalI2RawOutput = null;
  for (const record of ledger.commands) {
    let absoluteReporter = null;
    if (!formalBuildIds.has(record.id) && record.countScope !== 'NOT_APPLICABLE') fail(`unexpected build command scope: ${record.id}`);
    if (record.phase !== 'build' || !String(record.id).startsWith('build-') || record.captureComplete !== true || record.exitCode !== 0 || record.termination !== null || !Array.isArray(record.argv) || typeof record.cwd !== 'string') fail(`command did not pass build admission: ${record.id}`);
    if (!record.recordPath || !String(record.recordPath).startsWith('attempts/') || String(record.recordPath).includes('..')) fail(`command record is outside E4 attempts: ${record.id}`);
    if (!record.rawLog || !String(record.rawLog.path).startsWith('attempts/')) fail(`command log is outside E4 attempts: ${record.id}`);
    if (record.maxObservedRssBytes === 0 || (record.rssObservation === 'OBSERVED' && (!Number.isInteger(record.maxObservedRssBytes) || record.maxObservedRssBytes <= 0)) || (String(record.rssObservation).startsWith('UNKNOWN') && record.maxObservedRssBytes !== null)) fail(`invalid RSS observation: ${record.id}`);
    const logPath = resolve(bundleRoot, record.rawLog.path);
    await assertPhysicalFile(logPath, resolvedBundleRoot, `command log ${record.id}`);
    const rawGzip = await readFile(logPath);
    if (rawGzip.length !== record.rawLog.bytes || sha256(rawGzip) !== record.rawLog.sha256) fail(`command log identity mismatch: ${record.id}`);
    const raw = gunzipSync(rawGzip);
    if (raw.length !== record.rawUncompressedBytes || sha256(raw) !== record.rawUncompressedSha256) fail(`command raw output identity mismatch: ${record.id}`);
    if (record.purpose === 'i2-client-compatibility' && record.countScope === 'TEST_REPORTER') {
      const stdoutIdentity = record.stdout;
      const stdoutGzipIdentity = record.stdoutGzip;
      if (!stdoutIdentity || !stdoutGzipIdentity || !String(stdoutGzipIdentity.path).startsWith('attempts/')) fail(`sealed I2 stdout identity is missing: ${record.id}`);
      const stdoutGzipPath = resolve(bundleRoot, stdoutGzipIdentity.path);
      await assertPhysicalFile(stdoutGzipPath, resolvedBundleRoot, `I2 stdout log ${record.id}`);
      const stdoutGzipBytes = await readFile(stdoutGzipPath);
      if (stdoutGzipBytes.length !== stdoutGzipIdentity.bytes || sha256(stdoutGzipBytes) !== stdoutGzipIdentity.sha256) fail(`I2 stdout gzip identity mismatch: ${record.id}`);
      const stdoutBytes = gunzipSync(stdoutGzipBytes);
      if (stdoutBytes.length !== stdoutIdentity.bytes || sha256(stdoutBytes) !== stdoutIdentity.sha256) fail(`I2 stdout identity mismatch: ${record.id}`);
      formalI2RawOutput = stdoutBytes.toString('utf8');
    }
    const recordPath = resolve(bundleRoot, record.recordPath);
    await assertPhysicalFile(recordPath, resolvedBundleRoot, `command record ${record.id}`);
    const { recordPath: _recordPath, ...sealedRecord } = record;
    const rawRecord = JSON.parse(await readFile(recordPath, 'utf8'));
    if (JSON.stringify(rawRecord) !== JSON.stringify(sealedRecord)) fail(`ledger record is not sealed from v2 command record: ${record.id}`);
    const attemptRoot = dirname(recordPath);
    if (!within(resolve(resolvedBundleRoot, 'attempts'), attemptRoot) || basename(attemptRoot) !== record.attemptId) fail(`command attempt path is not unique under bundle attempts: ${record.id}`);
    await assertPhysicalFile(resolve(attemptRoot, 'plan.json'), resolvedBundleRoot, `attempt plan ${record.id}`);
    await assertPhysicalFile(resolve(attemptRoot, 'started.json'), resolvedBundleRoot, `attempt start record ${record.id}`);
    const plan = await readJson(resolve(attemptRoot, 'plan.json'));
    const started = await readJson(resolve(attemptRoot, 'started.json'));
    const inputIdentity = record.input;
    const inputManifestIdentity = inputIdentity?.inputManifest;
    const inputManifestPath = resolve(resolvedBundleRoot, inputManifestIdentity?.path ?? '');
    if (!within(resolve(resolvedBundleRoot, 'evidence'), inputManifestPath) || inputManifestIdentity?.path !== 'evidence/materialization-receipt.json') fail(`materialization receipt path is not the declared evidence input: ${record.id}`);
    await assertPhysicalFile(inputManifestPath, resolvedBundleRoot, `materialization receipt ${record.id}`);
    const inputManifestBytes = await readFile(inputManifestPath);
    if (inputManifestBytes.length !== inputManifestIdentity.bytes || sha256(inputManifestBytes) !== inputManifestIdentity.sha256
      || inputIdentity.inputManifestSha256 !== inputManifestIdentity.sha256) fail(`materialization receipt identity mismatch: ${record.id}`);
    const receipt = JSON.parse(inputManifestBytes.toString('utf8'));
    if (typeof inputIdentity.inputRoot !== 'string' || resolve(inputIdentity.inputRoot) !== inputIdentity.inputRoot
      || await realpath(inputIdentity.inputRoot) !== inputIdentity.inputRoot) fail(`materialized input root is not a physical absolute path: ${record.id}`);
    const caseSpecs = inputIdentity.caseSpecs;
    const expectedCaseSpecs = [
      { name: 'acceptance-matrix.json', bytes: 194409, sha256: '8b401412bdbdb4eb0bcabc92624377dbe2cc8c92fda5b89390e412f335d78dc7' },
      { name: 'baseline-inputs.json', bytes: 74731, sha256: 'b1a850983ab983e8f946d047ba0f722e084fd6dc2792dcc9216cfef86fd622ca' },
    ];
    if (!Array.isArray(caseSpecs) || caseSpecs.length !== expectedCaseSpecs.length || receipt.scope !== 'input-and-dependency-ready'
      || receipt.inputRevision !== INPUT_REVISION || receipt.productRevision !== inputIdentity.productRevision
      || receipt.candidate !== inputIdentity.productRevision || receipt.compositeTree !== inputIdentity.compositeTree
      || receipt.predictedTree !== inputIdentity.compositeTree || receipt.inputRoot !== inputIdentity.inputRoot
      || !revisionPattern.test(inputIdentity.compositeTree ?? '') || !revisionPattern.test(inputIdentity.productRevision ?? '')) fail(`materialization receipt subject mismatch: ${record.id}`);
    for (const expected of expectedCaseSpecs) {
      const identity = caseSpecs.find((item) => basename(item.path ?? '') === expected.name);
      const source = resolve(inputRoot, E3, 'caseSpec', expected.name);
      const materialized = resolve(resolvedBundleRoot, identity?.path ?? '');
      if (!identity || !/^evidence\/caseSpec\/[A-Za-z0-9._-]+$/.test(identity.path)
        || identity.path !== `evidence/caseSpec/${expected.name}`
        || !within(resolve(resolvedBundleRoot, 'evidence'), materialized)) fail(`materialized caseSpec path mismatch: ${record.id}/${expected.name}`);
      await assertPhysicalFile(source, inputRoot, `frozen caseSpec source ${expected.name}`);
      await assertPhysicalFile(materialized, resolvedBundleRoot, `materialized caseSpec ${record.id}/${expected.name}`);
      const sourceBytes = await readFile(source);
      const materializedBytes = await readFile(materialized);
      const frozenSourceIdentity = gitBlob(codeGit, CASESPEC_SOURCE_REVISION, `${E3}/caseSpec/${expected.name}`);
      if (sourceBytes.length !== expected.bytes || sha256(sourceBytes) !== expected.sha256
        || frozenSourceIdentity.gitMode !== '100644' || frozenSourceIdentity.gitBlob !== execFileSync('git', ['hash-object', source], { encoding: 'utf8' }).trim()
        || identity.bytes !== expected.bytes || identity.sha256 !== expected.sha256
        || materializedBytes.length !== expected.bytes || sha256(materializedBytes) !== expected.sha256
        || Buffer.compare(sourceBytes, materializedBytes) !== 0) fail(`materialized caseSpec differs from frozen E3 source: ${record.id}/${expected.name}`);
    }
    const primaryCaseSpec = caseSpecs.find((item) => item.path === 'evidence/caseSpec/acceptance-matrix.json');
    const plannedCaseSpec = resolve(plan.input?.caseSpec ?? '');
    const plannedCaseSpecPath = resolve(resolvedBundleRoot, primaryCaseSpec?.path ?? '');
    const caseSpecBytes = await readFile(plannedCaseSpecPath);
    if (record.bundleRoot !== bundleRoot || plan.bundleRoot !== bundleRoot
      || record.attemptPath !== attemptRoot || plan.attemptPath !== attemptRoot
      || plan.attemptId !== record.attemptId || plan.label !== record.id || plan.phase !== record.phase || plan.purpose !== record.purpose
      || JSON.stringify(plan.argv) !== JSON.stringify(record.argv) || plan.cwd !== record.cwd
      || JSON.stringify(plan.input) !== JSON.stringify(record.input)
      || plan.input?.inputRevision !== INPUT_REVISION || plan.input?.compositeTree !== inputIdentity.compositeTree
      || JSON.stringify(plan.input?.caseSpecs) !== JSON.stringify(caseSpecs)
      || plan.input?.inputManifestSha256 !== inputManifestIdentity.sha256
      || plan.input?.inputManifest?.path !== inputManifestIdentity.path
      || plan.input?.inputManifest?.bytes !== inputManifestIdentity.bytes
      || plan.input?.inputManifest?.sha256 !== inputManifestIdentity.sha256
      || plannedCaseSpec !== plannedCaseSpecPath
      || caseSpecBytes.length !== plan.input.caseSpecBytes || sha256(caseSpecBytes) !== plan.input.caseSpecSha256
      || started.attemptId !== plan.attemptId || JSON.stringify(started.argv) !== JSON.stringify(plan.argv)
      || started.cwd !== plan.cwd || Date.parse(started.startedAt) > Date.parse(record.endedAt))
      fail(`attempt plan/record binding mismatch: ${record.id}`);
    if (record.countScope === 'TEST_REPORTER') {
      const archivedReporter = resolve(resolvedBundleRoot, record.reporter?.path ?? '');
      absoluteReporter = resolve(record.reporterPath ?? '');
      if (plan.reporterRequired !== true || !record.reporterPath || plan.reporterPath !== record.reporterPath
        || plan.reporterArchivePath !== record.reporterArchivePath || record.reporterArchivePath !== record.reporter?.path
        || !within(attemptRoot, archivedReporter) || !within(attemptRoot, absoluteReporter)
        || !within(resolvedBundleRoot, archivedReporter) || !within(resolvedBundleRoot, absoluteReporter)
        || await realpath(archivedReporter) !== await realpath(absoluteReporter)
        || record.reporterProducer !== 'vitest-json') fail(`reporter plan binding mismatch: ${record.id}`);
      await assertPhysicalFile(absoluteReporter, resolvedBundleRoot, `reporter ${record.id}`);
      const reporter = await readJson(absoluteReporter);
      const assertions = reporter.testResults?.flatMap((suite) => suite.assertionResults ?? []) ?? [];
      if (reporter.numPassedTests !== record.passed || reporter.numFailedTests !== record.failed
        || reporter.numPendingTests !== record.skipped || reporter.numTodoTests !== record.todo
        || reporter.numTotalTestSuites !== record.suites || assertions.length !== record.total
        || assertions.filter((row) => row.status === 'passed').length !== record.passed
        || assertions.filter((row) => row.status === 'failed').length !== record.failed)
        fail(`reporter counts do not match sealed record: ${record.id}`);
      if (!Number.isFinite(record.reporterStartedAt) || record.reporterStartedAt < record.startedAtEpochMs || record.reporterStartedAt > record.endedAtEpochMs) fail(`reporter timestamp is outside command window: ${record.id}`);
    }
    if (record.purpose === 'i2-client-compatibility') {
      if (record.countScope !== 'TEST_REPORTER') fail(`I2 command has no test reporter: ${record.id}`);
      if (record.reporterProducer !== 'vitest-json' || !record.reporter || !String(record.reporter.path).startsWith('attempts/')) fail(`build reporter is not sealed: ${record.id}`);
      if (!absoluteReporter) fail(`I2 reporter absolute path is missing: ${record.id}`);
      const reporterBytes = await readFile(absoluteReporter);
      if (reporterBytes.length !== record.reporter.bytes || sha256(reporterBytes) !== record.reporter.sha256) fail(`build reporter identity mismatch: ${record.id}`);
    }
  }
  const doubleGeneration = await readJson(resolve(evidenceRoot, 'double-generation.json'));
  if (!Array.isArray(doubleGeneration.runs) || doubleGeneration.runs.length !== 2) fail('double-generation report must contain two source attempts');
  if (new Set(doubleGeneration.runs.map((run) => run.output)).size !== 2) fail('double-generation archives must be distinct');
  for (const [runIndex, run] of doubleGeneration.runs.entries()) {
    const record = generationByAttempt.get(run.attemptId);
    const output = resolve(resolvedBundleRoot, run.output ?? '');
    const commandOutput = record ? resolve(record.cwd, commandOutputDirectory(record.argv) ?? '') : '';
    const declaredDestination = typeof run.destination === 'string' ? resolve(run.destination) : '';
    const expectedDestination = resolve(commandOutput, 'runtime-document.json');
    const expectedArchive = resolve(evidenceRoot, `outputs/double-generation/${runIndex === 0 ? 'a' : 'b'}/runtime-document.json`);
    if (!record || !within(evidenceRoot, output) || output !== expectedArchive
      || record.argv.length === 0 || JSON.stringify(record.argv) !== JSON.stringify(run.argv)
      || run.cwd !== record.cwd
      || !commandOutputDirectory(record.argv) || declaredDestination !== expectedDestination
      || record.outputPath !== commandOutput || record.outputArchivePath !== relative(resolvedBundleRoot, commandOutput).split(sep).join('/')
      || record.outputArtifact?.absolutePath !== declaredDestination || record.outputArtifact?.path !== `${record.outputArchivePath}/runtime-document.json`
      || run.exitCode !== record.exitCode || run.bytes !== doubleGeneration.outputBytes
      || run.sha256 !== doubleGeneration.outputSha256 || !run.output.endsWith('/runtime-document.json'))
      fail(`double-generation report is not bound to its sealed attempt/output: ${run.attemptId}`);
    await assertPhysicalFile(output, resolvedBundleRoot, `double-generation archive ${run.attemptId}`);
    await assertPhysicalFile(declaredDestination, resolvedBundleRoot, `double-generation destination ${run.attemptId}`);
    const outputBytes = await readFile(output);
    if (outputBytes.length !== run.bytes || sha256(outputBytes) !== run.sha256) fail(`double-generation output identity mismatch: ${run.attemptId}`);
    const destinationBytes = await readFile(declaredDestination);
    if (destinationBytes.length !== run.bytes || sha256(destinationBytes) !== run.sha256
      || record.outputArtifact.bytes !== run.bytes || record.outputArtifact.sha256 !== run.sha256) fail(`double-generation command destination mismatch: ${run.attemptId}`);
  }
  if (formalI2RawOutput === null) fail('sealed I2 raw output is missing');
  return { path: 'evidence/gate-ledger.json', bytes: await readFile(ledgerPath), commands: ledger.commands, formalI2: formalI2[0], formalI2RawOutput };
}

function operationIdsWithConst(schema, ids = new Set(), visited = new Set()) {
  if (schema === null || typeof schema !== 'object' || visited.has(schema)) return ids;
  visited.add(schema);
  if (schema.properties?.operationId?.const) ids.add(schema.properties.operationId.const);
  for (const item of [...(schema.allOf ?? []), ...(schema.oneOf ?? []), ...(schema.anyOf ?? [])]) operationIdsWithConst(item, ids, visited);
  return ids;
}

function assertReportBoundToI2(name, report, i2Record, generatorRevision) {
  if (!report || report.attemptId !== i2Record.attemptId || report.generatorSourceRevision !== i2Record.input?.productRevision
    || i2Record.input?.productRevision !== generatorRevision || report.caseSpec?.bytes !== i2Record.input?.caseSpecBytes
    || report.caseSpec?.sha256 !== i2Record.input?.caseSpecSha256 || report.compositeTree !== i2Record.input?.compositeTree
    || report.inputManifest?.path !== i2Record.input?.inputManifest?.path
    || report.inputManifest?.bytes !== i2Record.input?.inputManifest?.bytes
    || report.inputManifest?.sha256 !== i2Record.input?.inputManifest?.sha256
    || report.inputManifestSha256 !== i2Record.input?.inputManifestSha256
    || JSON.stringify(report.caseSpecs) !== JSON.stringify(i2Record.input?.caseSpecs)) fail(`report is not bound to the sealed I2 attempt/product/tree/manifest/caseSpecs: ${name}`);
  const rows = name === 'validatorSamples'
    ? [...(report.valid ?? []), ...(report.invalid ?? [])]
    : name === 'clientCompatibility'
      ? [...(report.statusCases ?? []), ...(report.requestCases ?? []), ...(report.responseNegativeCases ?? []), ...(report.semanticCases ?? []), ...(report.crossOperationResults ?? [])]
      : [];
  if (rows.some((row) => row.attemptId !== i2Record.attemptId || JSON.stringify(row.argv) !== JSON.stringify(i2Record.argv) || row.cwd !== i2Record.cwd)) fail(`report rows are not bound to the sealed I2 command: ${name}`);
  if (name === 'validatorSamples' || name === 'clientCompatibility') {
    const observations = rows.map((row) => row.rawObservation);
    if (observations.some((row) => row?.reporterPath !== i2Record.reporter?.path
      || row?.stdoutGzip !== i2Record.stdoutGzip?.path || row?.stderrGzip !== i2Record.stderrGzip?.path
      || row?.attemptId !== i2Record.attemptId || row?.operationId === undefined)) fail(`report observations do not resolve to the sealed I2 reporter/logs: ${name}`);
  }
}

async function assertReportShape(report, name, generatorRevision, generatorIdentity, runtimeIdentity, tools, expectedSchemaNames, expectedSchemaRows, expectedSchemaRefs, expectedReferenceLocations, expectedReferenceTargets, expectedProtectedPaths, expectedAEntries, expectedABlobContents, expectedOperationIdentities, expectedMutationOperations, expectedCrossPairs, expectedClientCaseKeys, expectedClientCaseStages, expectedClientCaseFetchDeltas, expectedClientCaseOracles) {
  const key = REPORTS[name];
  if (!report || report.schemaVersion !== 'fe39-validation-evidence/v1' || report.kind !== REPORT_KINDS[key] || report.status !== 'PASS') fail(`invalid PASS report: ${name}`);
  if (report.inputSourceRevision !== INPUT_REVISION || report.generatorSourceRevision !== generatorRevision) fail(`report subject mismatch: ${name}`);
  if (JSON.stringify(report.generator) !== JSON.stringify(generatorIdentity) || JSON.stringify(report.runtimeDocument) !== JSON.stringify(runtimeIdentity)) fail(`report identity mismatch: ${name}`);
  if (JSON.stringify(report.caseSpec) !== JSON.stringify({ path: `${E3}/caseSpec/acceptance-matrix.json`, bytes: 194409, sha256: '8b401412bdbdb4eb0bcabc92624377dbe2cc8c92fda5b89390e412f335d78dc7' })
    || JSON.stringify(report.baselineInputs) !== JSON.stringify({ path: `${E3}/caseSpec/baseline-inputs.json`, bytes: 74731, sha256: 'b1a850983ab983e8f946d047ba0f722e084fd6dc2792dcc9216cfef86fd622ca' })) fail(`caseSpec/baseline input binding mismatch: ${name}`);
  for (const field of Object.keys(LOCKED_TOOLS)) if (report.tools?.[field] !== tools[field]) fail(`report tool identity mismatch: ${name}/${field}`);
  if (key === 'doubleGeneration' && (report.outputBytes !== 429829 || report.outputSha256 !== 'e1bb01cedad2ccd8b35a86a495956595a2e807146d6d023b54364ef8fa721ac1' || report.equal !== true || !Array.isArray(report.runs) || report.runs.length !== 2 || new Set(report.runs.map((run) => run.attemptId)).size !== 2 || report.runs.some((run) => !/^\d{8}T\d{12}Z-[0-9a-f]{32}$/.test(run.attemptId ?? '') || typeof run.output !== 'string' || !run.output.startsWith('evidence/outputs/double-generation/') || typeof run.destination !== 'string' || !resolve(run.destination).startsWith(sep) || !Array.isArray(run.argv) || run.argv.length === 0 || typeof run.cwd !== 'string' || run.exitCode !== 0 || run.bytes !== report.outputBytes || run.sha256 !== report.outputSha256))) fail(`double-generation result is incomplete: ${name}`);
  if (key === 'schemaEquivalence' && (report.schemaCount !== 293 || report.matchedSchemaCount !== 293 || !Array.isArray(report.rows) || report.rows.length !== 293 || JSON.stringify(report.rows.map((row) => row?.name).sort()) !== JSON.stringify(expectedSchemaNames) || new Set(report.rows.map((row) => row?.name)).size !== 293 || report.rows.some((row) => !/^[0-9a-f]{64}$/.test(row?.yamlSha256 ?? '') || row.yamlSha256 !== row.runtimeSha256 || row.runtimeSha256 !== row.oldSha256 || JSON.stringify({ yamlSha256: row.yamlSha256, runtimeSha256: row.runtimeSha256, oldSha256: row.oldSha256 }) !== JSON.stringify(expectedSchemaRows[row.name])) || !Array.isArray(report.mismatch) || report.mismatch.length !== 0)) fail(`schema-equivalence result is incomplete: ${name}`);
  if (key === 'referenceGraph' && (report.uniqueSchemaLocalReferences !== 209 || JSON.stringify(report.schemaReferenceLocations) !== JSON.stringify(expectedSchemaRefs) || JSON.stringify(report.referenceLocations) !== JSON.stringify(expectedReferenceLocations) || JSON.stringify(report.targets) !== JSON.stringify(expectedReferenceTargets) || !Number.isInteger(report.allFileReferenceCount) || report.allFileReferenceCount !== expectedReferenceLocations.length || report.cycles?.length !== 0 || report.unresolved?.length !== 0 || report.external?.length !== 0)) fail(`reference-graph result is incomplete: ${name}`);
  if (key === 'validatorSamples') {
    const expectedStates = ['FAILED', 'IN_PROGRESS', 'RECOVERY_REQUIRED', 'SUCCEEDED'];
    const validKeys = (report.valid ?? []).map((row) => `${row.operationId}/${row.state}`).sort();
    const expectedKeys = expectedMutationOperations.flatMap((operationId) => expectedStates.map((state) => `${operationId}/${state}`)).sort();
    const invalidNames = ['additional-property', 'invalid-command-id', 'invalid-date', 'invalid-terminal-status', 'missing-command-id', 'negative-retry-after', 'resultHref-null', 'success-problem', 'unknown-operation', 'unknown-state', 'wrong-resource-type'].sort();
    if (report.accepted !== 144 || report.rejected !== 11 || report.exceptions !== 0 || !Array.isArray(report.valid) || report.valid.length !== 144 || JSON.stringify(validKeys) !== JSON.stringify(expectedKeys)
      || !Array.isArray(report.invalid) || report.invalid.length !== 11 || JSON.stringify(report.invalid.map((row) => row.name).sort()) !== JSON.stringify(invalidNames)
      || report.valid.some((row) => row.expected !== true || row.actual !== true || !Array.isArray(row.errors) || row.errors.length !== 0)
      || report.invalid.some((row) => row.expected !== false || row.actual !== false || !Array.isArray(row.errors) || row.errors.length === 0)) fail(`validator-samples result is incomplete: ${name}`);
  }
  if (key === 'clientCompatibility') {
    const expectedOperations = expectedMutationOperations;
    const statusRows = Array.isArray(report.statusCases) ? report.statusCases : [];
    const statusKeys = statusRows.map((row) => `${row.operationId}/${row.state}`);
    const expectedStatusKeys = expectedOperations.flatMap((operationId) => ['IN_PROGRESS', 'RECOVERY_REQUIRED', 'SUCCEEDED', 'FAILED'].map((state) => `${operationId}/${state}`)).sort();
    const validStatusRows = statusRows.every((row) => {
      const wire = row.rawObservation?.wire;
      return row.expected === true && row.actual === true && row.responseStatus === 200 && row.fetchCount === 1 && row.fetchAfter - row.fetchBefore === 1 && row.rejectionStage === null
        && row.invokedOperationId === 'getCommandStatusV2' && row.rawObservation?.operationId === 'getCommandStatusV2' && row.rawObservation?.targetOperationId === row.operationId
        && row.rawObservation?.response?.status === 200 && row.rawObservation?.response?.payload?.operationId === row.operationId && row.rawObservation?.response?.payload?.state === row.state
        && canonical(wire) === canonical(row.wire) && wire?.url === '/api/v2/commands/status' && wire.method === 'GET' && wire.credentials === 'include' && wire.body === null
        && wire.headers?.['x-command-operation'] === row.operationId && wire.headers?.['idempotency-key'] === `status-${row.operationId}`;
    });
    const responseRows = Array.isArray(report.responseMatrix) ? report.responseMatrix : [];
    const crossPairs = (report.crossOperationResults ?? []).map((row) => ({ invoked: row.operationId, payload: row.payloadOperationId }));
    const completeResponses = [200, 400, 429, 500, 502, 503].every((status) => responseRows.some((row) => row.status === status && row.declared === true && row.body === true && row.jsonValid === true && row.schemaValid === true && Array.isArray(row.headers) && typeof row.locatorValid === 'boolean' && row.outcome === (status >= 400 ? 'REJECTED_DECLARED_STATUS' : 'RESOLVED')));
    const clientCases = [...(report.requestCases ?? []), ...(report.responseNegativeCases ?? []), ...(report.semanticCases ?? [])];
    const clientCaseFetchSum = clientCases.reduce((sum, row) => sum + ((row.fetchAfter ?? 0) - (row.fetchBefore ?? 0)), 0);
    const crossResultsValid = (report.crossOperationResults ?? []).every((row, index) => {
      const wire = row.rawObservation?.wire;
      return row.expected === true && row.actual === true && row.rejected === true && row.rejectionStage === 'RESPONSE_SEMANTICS'
        && row.errorName === 'Error' && row.errorMessageRaw === 'CommandStatus operationId must match X-Command-Operation'
        && row.operationId === expectedCrossPairs[index]?.invoked && row.payloadOperationId === expectedCrossPairs[index]?.payload
        && row.invokedOperationId === 'getCommandStatusV2' && row.fetchCount === 1 && row.fetchAfter - row.fetchBefore === 1
        && row.rawObservation?.operationId === 'getCommandStatusV2' && row.rawObservation?.targetOperationId === row.operationId
        && row.rawObservation?.response?.status === 200 && row.rawObservation?.response?.payload?.operationId === row.payloadOperationId
        && canonical(wire) === canonical(row.wire) && wire?.url === '/api/v2/commands/status' && wire.method === 'GET' && wire.credentials === 'include' && wire.body === null
        && wire.headers?.['x-command-operation'] === row.operationId && wire.headers?.['idempotency-key'] === `cross-operation-${index}`;
    });
    const exactCases = new Set(clientCases.map((row) => row.expandedKey));
    const observationAttemptIds = new Set(clientCases.map((row) => row.attemptId));
    const semanticAmendments = {
      'SEM-ORDER-CAPS': { stage: 'RESPONSE_SCHEMA', fetchDelta: 1, errorName: 'Error', errorMessageRaw: 'Invalid response schema OrderV2', keyword: 'x-order-state', instancePath: '', message: 'order capabilities do not match independent permission projection', control: 'SEM-ORDER-CONFIRMED-OK', mutation: '仅向合法CONFIRMED对照的capabilities追加order.update，status/stage/transitions不变' },
      'SEM-ORDER-TRANSITIONS': { stage: 'RESPONSE_SCHEMA', fetchDelta: 1, errorName: 'Error', errorMessageRaw: 'Invalid response schema OrderV2', keyword: 'x-order-state', instancePath: '', message: 'allowedTransitions do not match independent transition capability', control: 'SEM-ORDER-OK', mutation: '仅allowedTransitions置空，capabilities保原值' },
    };
    const reservationInvocationExpected = {
      stage: 'RESPONSE_SEMANTICS', fetchDelta: 1, errorName: 'Error',
      errorMessageRaw: 'reservation command operation type must match invoked operation',
      behavior: 'reservation command operation type must match invoked operation；fetch1，不能在request先失败',
      mutation: '保持release request合法，响应换为已独立合法ISSUE result；反向亦然',
      cases: {
        'SEM-RESERVATION-INVOKED:release-with-ISSUE': { operationId: 'releaseInventoryReservationV2', bodyAction: 'RELEASE', controlType: 'RELEASE', responseType: 'ISSUE' },
        'SEM-RESERVATION-INVOKED:issue-with-RELEASE': { operationId: 'issueInventoryReservationV2', bodyAction: 'ISSUE', controlType: 'ISSUE', responseType: 'RELEASE' },
      },
    };
    const wireMatchesRequest = (row, wire) => {
      return row.operationIdentity?.operationId === row.operationId && wireMatchesFrozenRequest(wire, row.requestInput, row.operationIdentity);
    };
    const clientCaseEvidenceFailures = [];
    const completeCaseEvidence = clientCases.every((row) => {
      const amendment = row.caseId && semanticAmendments[row.caseId];
      const reservationInvocation = row.caseId === 'SEM-RESERVATION-INVOKED';
      const expectedStage = reservationInvocation ? reservationInvocationExpected.stage : row.caseId === 'RESP-RECOVERABLE-REPLAY-REJECT' ? 'RESPONSE_HEADERS' : amendment?.stage ?? expectedClientCaseStages[row.caseId];
      const expectedDelta = reservationInvocation ? reservationInvocationExpected.fetchDelta : amendment?.fetchDelta ?? expectedClientCaseFetchDeltas[row.expandedKey];
      const wire = row.rawObservation?.wire;
      const response = row.rawObservation?.response;
      const expectedHttpStatus = /^RESP-(\d{3})-/.exec(row.caseId ?? '')?.[1];
      const frozenOracle = expectedClientCaseOracles[row.expandedKey];
      const frozenBehavior = frozenOracle?.behavior;
      const expectedBehavior = reservationInvocation ? reservationInvocationExpected.behavior : amendment ? `${amendment.errorName}: ${amendment.errorMessageRaw}` : row.caseId === 'RESP-RECOVERABLE-REPLAY-REJECT' ? '精确原错误 Forbidden response header Idempotent-Replay；其他前置门禁已通过' : frozenOracle?.behavior;
      const frozenError = frozenOracle?.expectedError ?? (['SEM-RESERVATION-PATH', 'SEM-RESERVATION-REQUEST-LINES'].includes(row.caseId) ? frozenBehavior : null);
      const expectedError = reservationInvocation ? reservationInvocationExpected.errorMessageRaw : amendment?.errorMessageRaw ?? (row.caseId === 'RESP-RECOVERABLE-REPLAY-REJECT' ? 'Forbidden response header Idempotent-Replay' : frozenError);
      const expectedErrorName = reservationInvocation ? reservationInvocationExpected.errorName : amendment?.errorName ?? (frozenBehavior?.includes('JSON.parse SyntaxError') ? 'SyntaxError' : expectedError ? 'Error' : undefined);
      const exactError = amendment
        ? row.errorMessageRaw === expectedError
        : expectedErrorName === 'SyntaxError'
        ? row.expectedOriginalError === null && row.errorName === 'SyntaxError'
        : expectedError === undefined || expectedError === null ? row.expectedOriginalError === null && row.errorMessageRaw === null : row.expectedOriginalError === expectedError && row.errorMessageRaw === expectedError;
      const exactErrorName = expectedErrorName === undefined ? true : row.errorName === expectedErrorName;
      const errorDeclared = frozenError !== undefined && frozenError !== null || frozenBehavior?.includes('JSON.parse SyntaxError') || amendment || reservationInvocation || row.oracleAmendment;
      const responseBound = expectedDelta === 0
        ? Object.hasOwn(row.rawObservation ?? {}, 'response') && response === null
        : response !== null && typeof response === 'object' && response.status === row.responseStatus && response.headers !== null && typeof response.headers === 'object';
      const errorHeaderRecord = Object.fromEntries(new Headers(row.errorHeaders ?? {}).entries());
      const httpErrorBound = expectedStage !== 'HTTP_ERROR' || (row.errorMessageRaw === 'API request failed.'
        && (expectedHttpStatus === undefined || row.responseStatus === Number(expectedHttpStatus))
        && canonical(row.errorProblem) === canonical(response?.payload)
        && canonical(errorHeaderRecord) === canonical(response?.headers));
      const frozenOperationId = frozenOracle?.operationId;
      const expectedOperation = expectedOperationIdentities[frozenOperationId];
      const frozenRequest = !frozenOracle?.requestInput || canonical(row.requestInput) === canonical(frozenOracle.requestInput);
      const requestChecks = frozenOracle?.requestChecks;
      const requestChecksValid = !requestChecks
        || (requestChecks.query === undefined || canonical(row.requestInput?.query) === canonical(requestChecks.query))
          && (requestChecks.absentHeader === undefined || !Object.keys(row.requestInput?.headers ?? {}).some((header) => header.toLowerCase() === requestChecks.absentHeader.toLowerCase()))
          && (requestChecks.body === undefined || canonical(row.requestInput?.body) === canonical(requestChecks.body));
      const operationBound = typeof frozenOperationId === 'string' && row.operationId === frozenOperationId;
      const frozenErrorBound = expectedError === undefined || expectedError === null
        ? !errorDeclared || row.expectedOriginalError === null
        : row.expectedOriginalError === expectedError && row.errorMessageRaw === expectedError;
      const frozenResponseBound = frozenOracle?.responsePayload !== undefined
        ? canonical(response?.payload) === canonical(frozenOracle.responsePayload)
        : true;
      const common = typeof row.caseId === 'string' && typeof row.expandedKey === 'string' && row.expected !== undefined && row.expected.stage === expectedStage && row.expected.fetchDelta === expectedDelta && row.expected.behavior === expectedBehavior && row.frozenExpected?.stage === expectedClientCaseStages[row.caseId] && row.frozenExpected?.fetchDelta === expectedClientCaseFetchDeltas[row.expandedKey] && typeof row.actual === 'boolean' && row.actual === true && typeof row.reachedStage === 'string' && row.reachedStage === expectedStage && typeof row.fetchBefore === 'number' && typeof row.fetchAfter === 'number' && row.fetchAfter - row.fetchBefore === expectedDelta && Array.isArray(row.argv) && typeof row.cwd === 'string' && typeof row.attemptId === 'string' && row.attemptId === row.rawObservation?.attemptId && row.operationId === row.rawObservation?.operationId && operationBound && frozenRequest && requestChecksValid && ((amendment || reservationInvocation || row.caseId === 'RESP-RECOVERABLE-REPLAY-REJECT') || frozenClientCaseValueMatches(row, frozenOracle)) && canonical(row.operationIdentity) === canonical({ operationId: frozenOperationId, ...expectedOperation }) && canonical(row.wire) === canonical(wire) && exactError && frozenErrorBound && exactErrorName && (!errorDeclared || (typeof row.errorMessageRaw === 'string' && expectedError !== undefined && expectedError !== null) || expectedErrorName === 'SyntaxError') && responseBound && httpErrorBound && frozenResponseBound && (expectedDelta === 0 ? Object.hasOwn(row.rawObservation ?? {}, 'wire') && wire === null : wire !== null && typeof wire === 'object' && wireMatchesRequest(row, wire));
      if (!amendment) {
        if (!common) clientCaseEvidenceFailures.push(row.expandedKey);
        return common;
      }
      const control = clientCases.find((candidate) => candidate.caseId === amendment.control);
      const amendedValid = common && row.expected.stage === amendment.stage && row.expected.fetchDelta === amendment.fetchDelta && row.expected.behavior === `${amendment.errorName}: ${amendment.errorMessageRaw}` && row.errorName === amendment.errorName && row.errorMessageRaw === amendment.errorMessageRaw && row.uniqueMutation === amendment.mutation && row.validatorEvidence?.structuralValid === true && row.validatorEvidence?.invokedDuringClientCall === true && row.validatorEvidence?.method === 'validate' && row.validatorEvidence?.schema === 'OrderV2' && row.validatorEvidence?.validatorValid === false && row.validatorEvidence?.keyword === amendment.keyword && row.validatorEvidence?.instancePath === amendment.instancePath && row.validatorEvidence?.message === amendment.message && row.oracleAmendment?.amendmentRevision === '66d998d8b16d965e7529b8357e67f0a3a6b23ba9' && row.oracleAmendment?.matrixRevision === '297a9270de43d68a55f64c04266c299b7cd68e01' && row.oracleAmendment?.matrixSha256 === '8b401412bdbdb4eb0bcabc92624377dbe2cc8c92fda5b89390e412f335d78dc7' && row.oracleAmendment?.candidateRevision === generatorRevision && row.oracleAmendment?.attemptId === row.attemptId && row.controlCaseId === amendment.control && control?.actual === true && control.reachedStage === 'CLIENT_RETURN' && control.fetchAfter - control.fetchBefore === 1 && control.operationId === row.operationId;
      if (!amendedValid) clientCaseEvidenceFailures.push(row.expandedKey);
      return amendedValid;
    });
    const completeReservationInvocationEvidence = clientCases.filter((row) => row.caseId === 'SEM-RESERVATION-INVOKED').every((row) => {
      const expected = reservationInvocationExpected.cases[row.expandedKey];
      const binding = row.semanticBinding;
      const control = clientCases.find((candidate) => candidate.expandedKey === `SEM-RESERVATION-OK:${expected?.operationId}`);
      const controlBinding = control?.semanticBinding;
      return expected !== undefined && row.expected?.stage === reservationInvocationExpected.stage && row.expected?.fetchDelta === reservationInvocationExpected.fetchDelta && row.expected?.behavior === reservationInvocationExpected.behavior && row.uniqueMutation === reservationInvocationExpected.mutation && row.controlCaseId === 'SEM-RESERVATION-OK' && row.errorName === reservationInvocationExpected.errorName && row.errorMessageRaw === reservationInvocationExpected.errorMessageRaw && row.responseStatus === 200 && binding?.invokedOperationId === expected.operationId && row.operationId === expected.operationId && binding.bodyAction === expected.bodyAction && binding.responseOperationType === expected.responseType && /^[0-9a-f]{64}$/.test(binding.responsePayloadSha256 ?? '') && control?.actual === true && control.reachedStage === 'CLIENT_RETURN' && control.errorMessageRaw === null && control.responseStatus === 200 && control.fetchAfter - control.fetchBefore === 1 && control.attemptId === row.attemptId && controlBinding?.invokedOperationId === expected.operationId && control.operationId === expected.operationId && controlBinding.bodyAction === expected.bodyAction && controlBinding.responseOperationType === expected.controlType && controlBinding.pathReservationId === binding.pathReservationId && controlBinding.responsePayloadSha256 !== binding.responsePayloadSha256;
    });
    const replayRows = clientCases.filter((row) => row.caseId === 'RESP-RECOVERABLE-REPLAY-REJECT');
    const replayControl = clientCases.find((row) => row.caseId === 'RESP-503-OK');
    const completeReplayEvidence = replayRows.length === 1 && (() => {
      const row = replayRows[0];
      const wire = row.rawObservation?.wire;
      const controlObservation = row.oracleAmendment?.pairedControlObservation;
      return row.operationId === 'createTaskCommentV2' && row.controlCaseId === 'RESP-503-OK' && row.uniqueMutation === '仅增加Idempotent-Replay:true'
        && row.responseStatus === 503 && row.rawObservation?.responseStatus === 503
        && row.expected?.stage === 'RESPONSE_HEADERS' && row.expected?.fetchDelta === 1
        && row.errorName === 'Error' && row.errorMessageRaw === 'Forbidden response header Idempotent-Replay'
        && row.oracleAmendment?.amendmentRevision === 'd277e84d9aa0a1e3790c2144b1b1182d9dcf7a59'
        && row.oracleAmendment?.matrixRevision === '297a9270de43d68a55f64c04266c299b7cd68e01'
        && row.oracleAmendment?.matrixSha256 === '8b401412bdbdb4eb0bcabc92624377dbe2cc8c92fda5b89390e412f335d78dc7'
        && row.oracleAmendment?.candidateRevision === generatorRevision && row.oracleAmendment?.attemptId === row.attemptId
        && wire?.url === '/api/v2/tasks/44444444-4444-4444-8444-444444444444/comments' && wire?.method === 'POST'
        && row.attemptId === row.rawObservation?.attemptId && row.attemptId === controlObservation?.attemptId
        && replayControl?.actual === true && replayControl.attemptId === row.attemptId && replayControl.operationId === 'createTaskCommentV2' && replayControl.reachedStage === 'HTTP_ERROR'
        && replayControl.responseStatus === 503 && replayControl.fetchAfter - replayControl.fetchBefore === 1
        && controlObservation?.caseId === 'RESP-503-OK' && controlObservation.operationId === replayControl.operationId
        && controlObservation.reachedStage === replayControl.reachedStage && controlObservation.responseStatus === replayControl.responseStatus
        && controlObservation.fetchDelta === replayControl.fetchAfter - replayControl.fetchBefore
        && replayResponseMatches(replayControl, row, expectedClientCaseOracles['RESP-503-OK']?.responsePayload);
    })();
    const requestSemanticKeys = report.requestCases?.map((row) => row.caseId) ?? [];
    const semanticKeys = report.semanticCases?.map((row) => row.caseId) ?? [];
    const accounting = report.fetchAccounting;
    const accountingValid = accounting && accounting.totalStart === 0 && accounting.totalEnd === report.fetchCount && accounting.totalDelta === accounting.totalEnd - accounting.totalStart
      && accounting.status?.start === accounting.totalStart && accounting.status?.end - accounting.status?.start === 144 && accounting.status?.observedDelta === accounting.status?.rowDelta && accounting.status?.rowDelta === statusRows.reduce((sum, row) => sum + row.fetchAfter - row.fetchBefore, 0)
      && accounting.cross?.start === accounting.status.end && accounting.cross?.end - accounting.cross?.start === 36 && accounting.cross?.observedDelta === accounting.cross?.rowDelta && accounting.cross?.rowDelta === report.crossOperationResults.reduce((sum, row) => sum + row.fetchAfter - row.fetchBefore, 0)
      && accounting.otherProbes?.start === accounting.cross.end && accounting.otherProbes?.end === report.clientCaseFetchStart
      && Array.isArray(accounting.otherProbes?.observations)
      && accounting.otherProbes.observations.length === accounting.otherProbes.end - accounting.otherProbes.start
      && accounting.otherProbes.observations.every((row, index) => row.ordinal === accounting.otherProbes.start + index + 1 && row.delta === 1)
      && accounting.otherProbes?.observedDelta === accounting.otherProbes.observations.reduce((sum, row) => sum + row.delta, 0)
      && accounting.otherProbes?.rowDelta === accounting.otherProbes.observedDelta
      && accounting.clientCases?.start === report.clientCaseFetchStart && accounting.clientCases?.end === report.clientCaseFetchEnd && accounting.clientCases?.observedDelta === clientCaseFetchSum && accounting.clientCases?.rowDelta === clientCaseFetchSum
      && accounting.totalDelta === accounting.status.observedDelta + accounting.cross.observedDelta + accounting.otherProbes.observedDelta + accounting.clientCases.observedDelta;
    if (report.operationCount !== 93 || report.addedOperationCount !== 54 || report.addedReadCount !== 18 || report.addedMutationCount !== 36 || statusRows.length !== 144 || new Set(statusKeys).size !== 144 || JSON.stringify([...statusKeys].sort()) !== JSON.stringify(expectedStatusKeys) || !validStatusRows || !completeResponses || !Array.isArray(report.crossOperationResults) || report.crossOperationResults.length !== 36 || JSON.stringify(crossPairs) !== JSON.stringify(expectedCrossPairs) || !crossResultsValid || report.crossOperationRejected !== true || JSON.stringify(Object.keys(report.requestGate ?? {}).sort()) !== JSON.stringify(['arrayQuery', 'body', 'credentials', 'headers', 'ifMatch', 'noBody', 'path', 'query']) || Object.values(report.requestGate ?? {}).some((value) => value !== true) || !Array.isArray(report.requestCases) || !Array.isArray(report.responseNegativeCases) || !Array.isArray(report.semanticCases) || !completeCaseEvidence || !completeReservationInvocationEvidence || !completeReplayEvidence || exactCases.size !== clientCases.length || JSON.stringify([...exactCases].sort()) !== JSON.stringify(expectedClientCaseKeys) || observationAttemptIds.size !== 1 || !observationAttemptIds.has(report.attemptId) || !requestSemanticKeys.includes('REQ-ARRAY-OK') || !requestSemanticKeys.includes('REQ-PATCH-OK') || !requestSemanticKeys.includes('REQ-NOBODY-OK') || !semanticKeys.some((key) => key.startsWith('SEM-ORDER-')) || !semanticKeys.some((key) => key.startsWith('SEM-INVENTORY-')) || !semanticKeys.some((key) => key.startsWith('SEM-RESERVATION-')) || report.clientCaseFetchCount !== clientCaseFetchSum || report.clientCaseFetchEnd - report.clientCaseFetchStart !== clientCaseFetchSum || report.fetchCount !== report.clientCaseFetchEnd || !accountingValid) fail(`client-compatibility result is incomplete: ${name}; rows=${clientCaseEvidenceFailures.join(',')}`);
  }
  if (key === 'protectedInputs') {
    const protectedFiles = Array.isArray(report.protectedFiles) ? report.protectedFiles : [];
    const snapshot = Array.isArray(report.frozenInputSnapshot) ? report.frozenInputSnapshot : [];
    const expectedSnapshotPaths = Object.keys(FROZEN_IDENTITIES).sort();
    const protectedValid = protectedFiles.length === expectedProtectedPaths.length && protectedFiles.every((row) => expectedProtectedPaths.includes(row?.path) && row.bytes === FROZEN_IDENTITIES[row.path]?.bytes && row.sha256 === FROZEN_IDENTITIES[row.path]?.sha256);
    const snapshotValid = snapshot.length === expectedSnapshotPaths.length && JSON.stringify(snapshot.map((row) => row?.path).sort()) === JSON.stringify(expectedSnapshotPaths) && snapshot.every((row) => row.before?.path === row.path && row.after?.path === row.path && row.before?.bytes === FROZEN_IDENTITIES[row.path]?.bytes && row.after?.bytes === row.before?.bytes && row.before?.sha256 === FROZEN_IDENTITIES[row.path]?.sha256 && row.after?.sha256 === row.before?.sha256);
    const before = report.a499PhysicalBefore;
    const after = report.a499PhysicalAfter;
    const validA499 = Array.isArray(before) && Array.isArray(after) && before.length === expectedAEntries.length && after.length === expectedAEntries.length
      && JSON.stringify(before.map((row) => row.path).sort()) === JSON.stringify(expectedAEntries.map((row) => row.path).sort())
      && JSON.stringify(after.map((row) => row.path).sort()) === JSON.stringify(expectedAEntries.map((row) => row.path).sort())
      && before.every((row) => { const expected = expectedAEntries.find((item) => item.path === row.path); const frozenBytes = expectedABlobContents.get(row.path); return expected && frozenBytes && row.kind === 'file' && row.mode === expected.mode && row.physicalMode === expected.mode.slice(2) && row.gitBlob === expected.gitBlob && row.bytes === frozenBytes.length && row.sha256 === sha256(frozenBytes); })
      && after.every((row, index) => { const prior = before.find((item) => item.path === row.path); const expected = expectedAEntries.find((item) => item.path === row.path); return canonical(row) === canonical(prior) && row.kind === 'file' && row.physicalMode === expected.mode.slice(2); });
    if (report.protectedCount !== expectedProtectedPaths.length || !protectedValid || !snapshotValid || !validA499 || report.changed?.length !== 0 || report.unauthorizedChanges !== 0) fail(`protected-inputs result is incomplete: ${name}`);
  }
}

async function manifestCommand(args) {
  const inputRoot = resolve(required(args, 'input-root'));
  const inputRevision = required(args, 'input-revision');
  const generatorRevision = required(args, 'generator-revision');
  const artifactRoot = resolve(required(args, 'artifact-root'));
  const evidenceRoot = resolve(required(args, 'evidence-root'));
  assertInputRevision(inputRevision);
  if (!revisionPattern.test(generatorRevision)) fail('--generator-revision must be a full Git revision');
  const codeGit = process.env.FE39_GI_CODE_GIT;
  if (!codeGit) fail('FE39_GI_CODE_GIT is required for code identity verification');
  await assertArtifactRoot(inputRoot, artifactRoot);
  if (evidenceRoot !== resolve(inputRoot, E4, 'evidence')) fail(`evidence-root must be the unique E4 evidence directory: ${resolve(inputRoot, E4, 'evidence')}`);
  await assertOutsideInput(inputRoot, evidenceRoot, 'evidence-root', { allowE4Evidence: true });
  const input = await preflightInput(inputRoot, codeGit);
  const yamlBytes = await checkedInput(inputRoot, `${OLD}/openapi.yaml`, EXPECTED.yaml);
  const clientBytes = await checkedInput(inputRoot, `${OLD}/client.mjs`, EXPECTED.client);
  const validatorBytes = await checkedInput(inputRoot, `${OLD}/runtime-validator.mjs`, EXPECTED.validator);
  const oldDocumentBytes = await checkedInput(inputRoot, `${OLD}/document.json`, EXPECTED.expandedDocument);
  const rootPackageBytes = await readFile(resolve(inputRoot, 'package.json'));
  const webPackageBytes = await readFile(resolve(inputRoot, 'apps/web/package.json'));
  const runtimeDocument = await readFile(resolve(artifactRoot, 'runtime-document.json'));
  const runtimeDocumentCheck = identity(`${SIDE_CAR}/runtime-document.json`, runtimeDocument);
  if (runtimeDocumentCheck.bytes !== 429829 || runtimeDocumentCheck.sha256 !== 'e1bb01cedad2ccd8b35a86a495956595a2e807146d6d023b54364ef8fa721ac1') fail('runtime-document is not the frozen generated document');
  const generatorBytes = await readFile(resolve(artifactRoot, 'generate.mjs'));
  const claimedGenerator = gitBlob(codeGit, generatorRevision, GENERATOR_CODE_PATH);
  const actualGeneratorBlob = execFileSync('git', ['hash-object', resolve(artifactRoot, 'generate.mjs')], { encoding: 'utf8' }).trim();
  if (claimedGenerator.gitBlob !== actualGeneratorBlob) fail('artifact generator does not match the claimed Git subject');
  const runtimeDocumentIdentity = identity(`${SIDE_CAR}/runtime-document.json`, runtimeDocument);
  const generatorIdentity = identity(`${SIDE_CAR}/generate.mjs`, generatorBytes);
  const yamlDocument = parse(yamlBytes.toString('utf8'));
  const runtimeDocumentValue = JSON.parse(runtimeDocument.toString('utf8'));
  const oldDocumentValue = JSON.parse(oldDocumentBytes.toString('utf8'));
  const expectedSchemaNames = Object.keys(yamlDocument.components?.schemas ?? {}).sort();
  const expectedSchemaRows = schemaRows(yamlDocument, runtimeDocumentValue, oldDocumentValue);
  const runtimeGraph = schemaRefGraph(runtimeDocumentValue);
  const expectedSchemaRefs = [...runtimeGraph.localSchemaRefs].sort();
  const expectedReferenceLocations = runtimeGraph.allRefs.locations.map(({ sourcePointer, reference }) => {
    const target = resolvePointer(runtimeDocumentValue, reference);
    return { sourcePointer, reference, targetPointer: reference, targetSha256: sha256(Buffer.from(canonical(target), 'utf8')) };
  });
  const expectedReferenceTargets = [...new Set(runtimeGraph.allRefs.refs)].sort().map((reference) => ({ path: reference, sha256: sha256(Buffer.from(canonical(resolvePointer(runtimeDocumentValue, reference)), 'utf8')) }));
  const expectedProtectedPaths = Object.keys(FROZEN_IDENTITIES).filter((path) => path.startsWith(`${OLD}/`)).sort();
  const expectedAEntries = gitTreeEntries(codeGit, INPUT_REVISION);
  if (expectedAEntries.length !== 499) fail(`frozen A tracked path count mismatch: ${expectedAEntries.length}`);
  const expectedABlobContents = gitTreeBlobContents(codeGit, expectedAEntries);
  const expectedOperationIdentities = Object.fromEntries(Object.entries(runtimeDocumentValue.paths ?? {}).flatMap(([path, pathItem]) => Object.entries(pathItem ?? {}).flatMap(([method, operation]) => operation?.operationId ? [[operation.operationId, { method: method.toUpperCase(), path }]] : [])));
  const expectedMutationOperations = [...operationIdsWithConst(runtimeDocumentValue.components?.schemas?.CommandStatusSucceededJoyho40V2)].sort();
  const acceptanceMatrixPath = `${E3}/caseSpec/acceptance-matrix.json`;
  const acceptanceMatrixBytes = await readFile(resolve(inputRoot, acceptanceMatrixPath));
  const acceptanceMatrixGit = gitBlob(codeGit, CASESPEC_SOURCE_REVISION, acceptanceMatrixPath);
  if (acceptanceMatrixBytes.length !== 194409 || sha256(acceptanceMatrixBytes) !== '8b401412bdbdb4eb0bcabc92624377dbe2cc8c92fda5b89390e412f335d78dc7'
    || acceptanceMatrixGit.gitMode !== '100644' || execFileSync('git', ['hash-object', resolve(inputRoot, acceptanceMatrixPath)], { encoding: 'utf8' }).trim() !== acceptanceMatrixGit.gitBlob)
    fail('acceptance-matrix frozen source identity mismatch');
  const acceptanceMatrix = JSON.parse(acceptanceMatrixBytes.toString('utf8'));
  const baselineInputsPath = 'docs/architecture/fe39-c-validation-r1-convergence/baseline-inputs.json';
  const frozenBaselineInputs = gitBlobBytes(codeGit, '297a9270de43d68a55f64c04266c299b7cd68e01', baselineInputsPath);
  const frozenBaselineGit = gitBlob(codeGit, '297a9270de43d68a55f64c04266c299b7cd68e01', baselineInputsPath);
  const copiedBaselinePath = `${E3}/caseSpec/baseline-inputs.json`;
  const copiedBaselineInputs = await readFile(resolve(inputRoot, copiedBaselinePath));
  const copiedBaselineGit = gitBlob(codeGit, CASESPEC_SOURCE_REVISION, copiedBaselinePath);
  if (frozenBaselineInputs.length !== 74731 || sha256(frozenBaselineInputs) !== 'b1a850983ab983e8f946d047ba0f722e084fd6dc2792dcc9216cfef86fd622ca'
    || frozenBaselineGit.gitMode !== '100644' || copiedBaselineGit.gitMode !== '100644'
    || execFileSync('git', ['hash-object', resolve(inputRoot, copiedBaselinePath)], { encoding: 'utf8' }).trim() !== copiedBaselineGit.gitBlob)
    fail('baseline-inputs frozen source identity mismatch');
  if (Buffer.compare(frozenBaselineInputs, copiedBaselineInputs) !== 0) fail('E3 baseline-inputs differ from frozen 297 source');
  const expectedCrossPairs = JSON.parse(frozenBaselineInputs.toString('utf8')).crossPairs36;
  if (!Array.isArray(expectedCrossPairs) || expectedCrossPairs.length !== 36 || new Set(expectedCrossPairs.map((pair) => `${pair.invoked}/${pair.payload}`)).size !== 36) fail('frozen crossPairs36 is incomplete or duplicated');
  const clientCaseTemplates = acceptanceMatrix.cases.filter((item) => item.issue === 'GI-R04' && /^(REQ|RESP|SEM)-/.test(item.id));
  const expectedClientCaseStages = Object.fromEntries(clientCaseTemplates.map((item) => [item.id, item.expected.stage]));
  const plannedFixtures = JSON.parse(frozenBaselineInputs.toString('utf8')).plannedFixtures;
  const plannedProblem503 = { ...plannedFixtures.problem503, meta: { kind: 'IDEMPOTENCY', operationId: 'createTaskCommentV2', commandStatusHref: '/api/v2/commands/status' } };
  const expectedFrozenRequest = (item, operationId) => {
    const located = Object.values(runtimeDocumentValue.paths ?? {}).flatMap((pathItem) => Object.values(pathItem ?? []).filter((candidate) => candidate?.operationId === operationId).map((candidate) => ({ pathItem, operation: candidate })))[0];
    if (!located) return undefined;
    const { pathItem, operation } = located;
    const input = { pathParams: {}, query: {}, headers: {} };
    for (const parameterRef of [...(pathItem.parameters ?? []), ...(operation.parameters ?? [])]) {
      const parameter = parameterRef.$ref ? resolvePointer(runtimeDocumentValue, parameterRef.$ref) : parameterRef;
      const schemaRef = parameter.schema?.$ref?.split('/').at(-1);
      const schema = schemaRef ? runtimeDocumentValue.components?.schemas?.[schemaRef] : parameter.schema;
      const itemSchema = schema?.items ?? {};
      let value = '44444444-4444-4444-8444-444444444444';
      if (parameter.name === 'X-CSRF-Token') value = 'csrf-token-value-with-at-least-16';
      else if (parameter.name === 'Idempotency-Key') value = 'idempotency-key';
      else if (parameter.name === 'If-Match') value = '"v1"';
      else if (parameter.name === 'X-Command-Operation') value = operationId;
      else if (parameter.name === 'X-Request-ID') value = '77777777-7777-4777-8777-777777777777';
      else if (parameter.name === 'page[after]' || parameter.name === 'page[before]') value = 'v2.cursor.payload';
      else if (schema?.type === 'array') value = [itemSchema.enum?.[0] ?? (itemSchema.format === 'uuid' ? '44444444-4444-4444-8444-444444444444' : 'SAMPLE')];
      else if (schema?.enum?.length) value = schema.enum[0];
      else if (schema?.format === 'uuid') value = '44444444-4444-4444-8444-444444444444';
      else if (schema?.type === 'integer' || schema?.type === 'number') value = 20;
      else if (schema?.type === 'boolean') value = true;
      if (parameter.in === 'path') input.pathParams[parameter.name] = value;
      if (parameter.in === 'query') input.query[parameter.name] = value;
      if (parameter.in === 'header') input.headers[parameter.name] = value;
    }
    if (['createTaskCommentV2', 'updateTaskV2'].includes(operationId)) input.body = {};
    const pairId = item.legalBaseline?.pairedControl === 'self' ? item.id : item.legalBaseline?.pairedControl;
    if (pairId?.startsWith('REQ-POST-')) { input.body = structuredClone(plannedFixtures.postBody); }
    if (pairId?.startsWith('REQ-PATCH-')) { input.body = structuredClone(plannedFixtures.patchBody); }
    if (pairId?.startsWith('REQ-ARRAY-')) input.query = structuredClone(plannedFixtures.arrayQuery);
    if (item.id === 'RESP-503-OK' || item.id === 'RESP-RECOVERABLE-REPLAY-REJECT') input.body = structuredClone(plannedFixtures.postBody);
    if (operationId === 'getCommandStatusV2') { delete input.body; input.headers['X-Command-Operation'] = 'createTaskCommentV2'; }
    switch (item.id) {
      case 'REQ-NOBODY-REJECT': input.body = {}; break;
      case 'REQ-MISSING-KEY-REJECT': delete input.headers['Idempotency-Key']; break;
      case 'REQ-BODY-REJECT': input.body = { ...input.body, body: '' }; break;
      case 'REQ-PATH-REJECT': input.pathParams.taskId = 'not-a-uuid'; break;
      case 'REQ-QUERY-REJECT': input.query['filter[status]'] = ['NOT_A_STATE']; break;
      case 'REQ-HEADER-REJECT': input.headers['If-Match'] = 'v1'; break;
      case 'REQ-ARRAY-SCALAR-REJECT': input.query['filter[status]'] = 'TODO'; break;
      case 'REQ-SCALAR-ARRAY-REJECT': input.query['page[size]'] = [20, 21]; break;
      case 'REQ-UNKNOWN-QUERY-REJECT': input.query.unknown = 'x'; break;
      case 'REQ-UNKNOWN-HEADER-REJECT': input.headers['X-Unknown'] = 'x'; break;
    }
    return input;
  };
  const frozenOperationForCase = (item, expandedKey) => {
    const caseId = item.id;
    const sourceCaseId = item.legalBaseline?.pairedControl === 'self' ? caseId : item.legalBaseline?.pairedControl ?? caseId;
    if (sourceCaseId.startsWith('REQ-POST-')) return 'createTaskCommentV2';
    if (sourceCaseId.startsWith('REQ-PATCH-')) return 'updateTaskV2';
    if (sourceCaseId.startsWith('REQ-ARRAY-')) return 'listTasksV2';
    if (sourceCaseId.startsWith('REQ-')) return 'getCommandStatusV2';
    if (caseId === 'RESP-200-OK' || ['RESP-UNDECLARED-REJECT', 'RESP-JSON-REJECT', 'RESP-SCHEMA-REJECT'].includes(caseId)) return 'getCsrfTokenV2';
    if (caseId === 'RESP-201-OK' || caseId === 'RESP-201-BODY-ID-REJECT' || caseId.startsWith('RESP-LOCATOR-')) return 'createProductV2';
    if (caseId === 'RESP-202-OK' || caseId.startsWith('RESP-202-')) return 'createTaskCommentV2';
    if (/^RESP-(401|409|422|502|503)-/.test(caseId) || caseId === 'RESP-RECOVERABLE-REPLAY-REJECT' || caseId.startsWith('RESP-PROBLEM-')) return 'createTaskCommentV2';
    if (caseId.startsWith('RESP-')) return 'getCommandStatusV2';
    if (caseId.startsWith('SEM-ORDER-')) return 'getOrderV2';
    if (caseId.startsWith('SEM-INVENTORY-')) return 'listInventoryBalancesV2';
    if (caseId === 'SEM-RESERVATION-OK') return expandedKey.endsWith('releaseInventoryReservationV2') ? 'releaseInventoryReservationV2' : 'issueInventoryReservationV2';
    if (caseId === 'SEM-RESERVATION-INVOKED') return expandedKey.includes('release-with-') ? 'releaseInventoryReservationV2' : 'issueInventoryReservationV2';
    if (caseId.startsWith('SEM-RESERVATION-')) return 'releaseInventoryReservationV2';
    return null;
  };
  const frozenErrorFromBehavior = (behavior) => typeof behavior === 'string'
    ? behavior.includes('JSON.parse SyntaxError') ? undefined : behavior.match(/精确原错误 (.+?)(?:；|$)/)?.[1]
      ?? (behavior.startsWith('精确API request failed.') ? 'API request failed.' : null)
      ?? behavior.match(/^(?:Error: )?(Invalid response schema [^，；]+)/)?.[1]
      ?? (behavior.includes('API request failed.') ? 'API request failed.' : undefined)
    : undefined;
  const expectedClientCaseOracles = Object.fromEntries(clientCaseTemplates.flatMap((item) => {
    const expansion = item.expand?.match(/^\{(.+)\}$/)?.[1];
    const instances = expansion ? expansion.split(',') : [''];
    return instances.map((instance) => {
      const expandedKey = instance ? `${item.id}:${instance}` : item.id;
      const oracle = { operationId: frozenOperationForCase(item, expandedKey), stage: item.expected.stage, fetchDelta: item.expected.fetchDelta, behavior: item.expected.behavior, expectedError: frozenErrorFromBehavior(item.expected.behavior) };
      oracle.operationIdentity = { operationId: oracle.operationId, ...expectedOperationIdentities[oracle.operationId] };
      if (item.id.startsWith('REQ-')) oracle.requestInput = expectedFrozenRequest(item, oracle.operationId);
      if (item.id === 'RESP-503-OK' || item.id === 'RESP-RECOVERABLE-REPLAY-REJECT') oracle.requestInput = expectedFrozenRequest(item, oracle.operationId);
      if (item.id === 'REQ-ARRAY-OK') oracle.requestChecks = { query: plannedFixtures.arrayQuery };
      if (item.id === 'REQ-MISSING-KEY-REJECT') oracle.requestChecks = { absentHeader: 'Idempotency-Key' };
      if (item.id === 'REQ-NOBODY-REJECT') oracle.requestChecks = { body: {} };
      if (item.id === 'RESP-409-OK') oracle.responsePayload = plannedFixtures.problem409;
      if (item.id === 'RESP-503-OK') oracle.responsePayload = plannedProblem503;
      return [expandedKey, oracle];
    });
  }));
  const expectedClientCaseKeys = clientCaseTemplates.flatMap((item) => {
    const expansion = item.expand?.match(/^\{(.+)\}$/)?.[1];
    const instances = expansion ? expansion.split(',') : [''];
    return instances.map((instance) => instance ? `${item.id}:${instance}` : item.id);
  }).sort();
  const expectedClientCaseFetchDeltas = Object.fromEntries(clientCaseTemplates.flatMap((item) => {
    const expansion = item.expand?.match(/^\{(.+)\}$/)?.[1];
    const instances = expansion ? expansion.split(',') : [''];
    return instances.map((instance) => [instance ? `${item.id}:${instance}` : item.id, item.expected.fetchDelta]);
  }));
  const inputIndex = await validateInputIndex(inputRoot, evidenceRoot, generatorRevision, codeGit);
  const gateLedger = await validateCommandLedger(evidenceRoot, codeGit, resolve(inputRoot, E4), inputRoot);
  const i2Record = gateLedger.formalI2;
  const reportMarkers = gateLedger.formalI2RawOutput.split(/\r?\n/).filter((line) => line.startsWith('FE39_I2_REPORTS '));
  if (reportMarkers.length !== 1) fail(`sealed I2 raw stream must contain one report identity marker, found ${reportMarkers.length}`);
  let sealedReportIdentities;
  try { sealedReportIdentities = JSON.parse(reportMarkers[0].slice('FE39_I2_REPORTS '.length)); }
  catch { fail('sealed I2 report identity marker is invalid JSON'); }
  if (sealedReportIdentities.attemptId !== i2Record.attemptId || Object.keys(sealedReportIdentities.files ?? {}).sort().join('\0') !== Object.keys(REPORTS).sort().join('\0')) fail('sealed I2 report identity marker is not bound to all six reports and its attempt');
  const reports = {};
  const reportValues = {};
  for (const [name, key] of Object.entries(REPORTS)) {
    const bytes = await readFile(resolve(evidenceRoot, name));
    const report = JSON.parse(bytes);
    const sealedIdentity = sealedReportIdentities.files[name];
    if (sealedIdentity?.bytes !== bytes.length || sealedIdentity?.sha256 !== sha256(bytes)) fail(`report bytes differ from same-attempt sealed I2 raw observation: ${name}`);
    await assertReportShape(report, name, generatorRevision, generatorIdentity, runtimeDocumentIdentity, input.tools, expectedSchemaNames, expectedSchemaRows, expectedSchemaRefs, expectedReferenceLocations, expectedReferenceTargets, expectedProtectedPaths, expectedAEntries, expectedABlobContents, expectedOperationIdentities, expectedMutationOperations, expectedCrossPairs, expectedClientCaseKeys, expectedClientCaseStages, expectedClientCaseFetchDeltas, expectedClientCaseOracles);
    reportValues[key] = report;
    reports[key] = identity(pathForEvidence(name, evidenceRoot, codeGit), bytes);
  }
  const i2CaseSpec = gitBlobBytes(codeGit, CASESPEC_SOURCE_REVISION, `${E3}/caseSpec/acceptance-matrix.json`);
  if (i2Record.input?.productRevision !== generatorRevision || i2Record.input?.caseSpecBytes !== i2CaseSpec.length || i2Record.input?.caseSpecSha256 !== sha256(i2CaseSpec)) fail('sealed I2 product/caseSpec identity differs from the actual candidate');
  for (const record of gateLedger.commands.filter((row) => row.purpose === 'double-generation')) {
    if (record.input?.inputRevision !== i2Record.input.inputRevision || record.input?.productRevision !== i2Record.input.productRevision
      || record.input?.compositeTree !== i2Record.input.compositeTree || record.input?.inputManifestSha256 !== i2Record.input.inputManifestSha256
      || record.input?.caseSpecBytes !== i2Record.input.caseSpecBytes || record.input?.caseSpecSha256 !== i2Record.input.caseSpecSha256
      || JSON.stringify(record.input?.inputManifest) !== JSON.stringify(i2Record.input.inputManifest)
      || JSON.stringify(record.input?.caseSpecs) !== JSON.stringify(i2Record.input.caseSpecs)) fail(`document attempt does not share I2 product/tree/manifest/caseSpec identity: ${record.id}`);
  }
  for (const [name, report] of Object.entries(reportValues)) {
    assertReportBoundToI2(name, report, i2Record, generatorRevision);
  }
  const old = await oldIdentities(inputRoot);
  if (old.bundleSha256 !== 'a90018a10a447253a5ecbea635df39c05bad9274a56d1659be893a566c4b3f67') fail(`legacy bundle mismatch: ${old.bundleSha256}`);
  const file = (path, bytes) => identity(path, bytes);
  const tools = { ...input.tools, rootPackage: file('package.json', rootPackageBytes), rootLock: file('package-lock.json', await readFile(resolve(inputRoot, 'package-lock.json'))), webPackage: file('apps/web/package.json', webPackageBytes), webLock: file('apps/web/package-lock.json', await readFile(resolve(inputRoot, 'apps/web/package-lock.json'))), resolvedDependencies: await dependencyIdentities(inputRoot) };
  const buildPayload = { schemaVersion: 'fe39-validation-build-payload/v1', candidateVersion: '2.2.0-review', sidecarVersion: '2.2.0-review-validation-r1', inputSourceRevision: INPUT_REVISION, generatorSourceRevision: generatorRevision, generator: generatorIdentity, yaml: file(`${OLD}/openapi.yaml`, yamlBytes), client: file(`${OLD}/client.mjs`, clientBytes), validator: file(`${OLD}/runtime-validator.mjs`, validatorBytes), legacyBundleSha256: old.bundleSha256, tools, serialization: 'utf8-json-stringify-preserve-insertion-order-no-bom-no-final-lf', runtimeDocument: runtimeDocumentIdentity };
  const manifest = {
    schemaVersion: 'fe39-validation-sidecar-manifest/v1', artifactKind: 'REFERENCE_PRESERVING_VALIDATION_SIDECAR', candidateVersion: '2.2.0-review', sidecarVersion: '2.2.0-review-validation-r1', contractStatus: 'REVIEW_CANDIDATE',
    input: { sourceRevision: INPUT_REVISION, sourceTree: INPUT_TREE, yaml: file(`${OLD}/openapi.yaml`, yamlBytes), client: file(`${OLD}/client.mjs`, clientBytes), validator: file(`${OLD}/runtime-validator.mjs`, validatorBytes), expandedDocument: file(`${OLD}/document.json`, oldDocumentBytes) },
    legacy: { manifest: old.legacyManifestFile, bundleSha256: old.bundleSha256, bundleFiles: old.bundleFiles, bundleAlgorithm: 'legacy-manifest-key-order-sha256-double-space-path-join-lf-with-final-lf' },
    generator: { sourceRevision: generatorRevision, file: generatorIdentity }, tools, serialization: buildPayload.serialization, output: { runtimeDocument: runtimeDocumentIdentity },
    equivalence: { method: 'complete-schema-local-ref-expansion-with-siblings-and-canonical-json/v1', schemaCount: 293, matchedSchemaCount: 293, uniqueSchemaLocalReferences: 209, cycles: 0, unresolved: 0, external: 0 },
    evidence: { doubleGeneration: reports.doubleGeneration, schemaEquivalence: reports.schemaEquivalence, referenceGraph: reports.referenceGraph, validatorSamples: reports.validatorSamples, clientCompatibility: reports.clientCompatibility, protectedInputs: reports.protectedInputs, inputIndex: identity(inputIndex.path, inputIndex.bytes), gateLedger: identity(gateLedger.path, gateLedger.bytes) },
    build: { payload: buildPayload, id: canonicalSha(buildPayload) },
    compatibility: { apiBasePath: '/api/v2', operationCount: 93, addedOperationCount: 54, addedReadCount: 18, addedMutationCount: 36, client: 'UNCHANGED', validator: 'UNCHANGED', ajvOptions: 'FROZEN', formalV1: 'UNCHANGED', promotion: false },
    review: { state: 'PENDING_INDEPENDENT_REVIEW', authorMaySelfApprove: false, acceptance: 'EXTERNAL_EXACT_SUBJECT_REVIEW_REQUIRED' },
    verificationBoundary: { developerSelfTest: 'PASS', backendIndependentReview: 'NOT_VERIFIED', frontendConsumption: 'NOT_VERIFIED', independentQA: 'NOT_VERIFIED', realApiPgBrowserE2E: 'NOT_VERIFIED', migrationDeployment: 'NOT_EXECUTED', businessAcceptance: 'NOT_VERIFIED' },
  };
  await atomicWrite(resolve(artifactRoot, 'manifest.json'), Buffer.from(json(manifest), 'utf8'), artifactRoot);
  process.stdout.write(JSON.stringify({ inputRevision: INPUT_REVISION, generatorRevision, runtimeDocument: runtimeDocumentIdentity, buildId: manifest.build.id, manifestBytes: Buffer.byteLength(json(manifest)) }) + '\n');
}

async function main() {
  const [command, ...rawArgs] = process.argv.slice(2);
  if (command !== 'document' && command !== 'manifest') fail(`unknown command ${command ?? '<missing>'}`, 2);
  const allowed = command === 'document' ? new Set(['input-root', 'input-revision', 'out-dir']) : new Set(['input-root', 'input-revision', 'generator-revision', 'artifact-root', 'evidence-root']);
  const args = argsFor(rawArgs, allowed);
  if (command === 'document') await documentCommand(args);
  else await manifestCommand(args);
}

export { validateCommandLedger, assertReportShape, frozenClientCaseValueMatches, replayResponseMatches };

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    if (process.exitCode === undefined) process.exitCode = 1;
    if (!(error instanceof Error && error.message.startsWith('fe39-generate:'))) process.stderr.write(`fe39-generate: ${error.stack ?? error}\n`);
  });
}
