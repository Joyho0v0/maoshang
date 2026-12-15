import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { join, relative, resolve } from 'node:path';

const root = process.cwd();
const packageDirectory = 'docs/delivery/fe39-c/r2-joyho-114-g5';
const indexPath = `${packageDirectory}/delivery-index.json`;
const index = JSON.parse(await readFile(indexPath, 'utf8'));

async function listFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const results = [];
  for (const entry of entries) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) results.push(...await listFiles(path));
    else if (relative(root, path).split('\\').join('/') !== indexPath) results.push(relative(root, path).split('\\').join('/'));
  }
  return results.sort();
}

if (index.selfExclusion?.path !== indexPath || index.selfExclusion.excluded !== true) throw new Error('Delivery index self-exclusion metadata is invalid.');
const actualPaths = await listFiles(resolve(root, packageDirectory));
const indexedPaths = index.files.map((file) => file.path).sort();
if (JSON.stringify(actualPaths) !== JSON.stringify(indexedPaths)) throw new Error('Indexed file set does not match the evidence package file set.');

for (const file of index.files) {
  const bytes = await readFile(file.path);
  const sha256 = createHash('sha256').update(bytes).digest('hex');
  const gitBlob = execFileSync('git', ['hash-object', '--', file.path], { cwd: root, encoding: 'utf8' }).trim();
  if (bytes.length !== file.bytes || sha256 !== file.sha256 || gitBlob !== file.gitBlob) {
    throw new Error(`Evidence index mismatch for ${file.path}.`);
  }
}

console.log(`Delivery index passed: ${index.files.length} files checked; index self-excluded.`);
