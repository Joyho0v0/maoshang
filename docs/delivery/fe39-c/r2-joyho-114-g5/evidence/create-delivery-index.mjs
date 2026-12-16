import { createHash } from 'node:crypto';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { join, relative, resolve } from 'node:path';

const root = process.cwd();
const packageDirectory = 'docs/delivery/fe39-c/r2-joyho-114-g5';
const indexPath = `${packageDirectory}/delivery-index.json`;

async function listFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const results = [];
  for (const entry of entries) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) results.push(...await listFiles(path));
    else if (relative(root, path).split('\\').join('/') !== indexPath) results.push(path);
  }
  return results;
}

function gitBlob(path) {
  return execFileSync('git', ['hash-object', '--', path], { cwd: root, encoding: 'utf8' }).trim();
}

const files = [];
for (const path of (await listFiles(resolve(root, packageDirectory))).sort()) {
  const repoPath = relative(root, path).split('\\').join('/');
  const bytes = await readFile(path);
  files.push({
    path: repoPath,
    bytes: bytes.length,
    sha256: createHash('sha256').update(bytes).digest('hex'),
    gitBlob: gitBlob(repoPath),
  });
}

const index = {
  schemaVersion: 'joyho-114-fib-delivery-index/v1',
  issue: 'JOYHO-114',
  branch: 'agent/web/joyho-114',
  startingCommit: 'd29101a5ab03367ffeaf76d002ab086ef0bbdb80',
  implementationCommit: '4a8297c8c8c6a52302d122a7a87c65a7fe0746d9',
  implementationTree: '4b215a79b118704fcced332084616a69cd480449',
  generatedAtUtc: new Date().toISOString(),
  indexedFileCount: files.length,
  selfExclusion: {
    path: indexPath,
    excluded: true,
    reason: 'The index cannot contain its own byte SHA-256 or Git blob without a self-reference; verify the index through the committed Git tree.',
  },
  files,
};

await writeFile(indexPath, `${JSON.stringify(index, null, 2)}\n`, 'utf8');
console.log(JSON.stringify({ indexedFileCount: files.length, selfExcluded: indexPath, result: 'PASS' }));
