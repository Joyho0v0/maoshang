// @vitest-environment node

import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { contractRuntimeManualChunk } from '../vite.config';

const testStorage = { clear: () => undefined };
Object.assign(globalThis, {
  document: { body: { innerHTML: '' } },
  window: { localStorage: testStorage, sessionStorage: testStorage },
});

const packageJson = JSON.parse(readFileSync(resolve(process.cwd(), 'package.json'), 'utf8')) as {
  engines?: { node?: string };
  packageManager?: string;
  devEngines?: {
    runtime?: { name?: string; version?: string; onFail?: string };
    packageManager?: { name?: string; version?: string; onFail?: string };
  };
  devDependencies?: { '@types/node'?: string };
};
const nodeVersionPath = resolve(process.cwd(), '.nvmrc');
const nodeVersionFile = existsSync(nodeVersionPath)
  ? readFileSync(nodeVersionPath, 'utf8').trim()
  : undefined;

describe('web toolchain baseline', () => {
  it('declares the approved Node 22 and npm 11 toolchain', () => {
    expect(packageJson.engines?.node).toBe('>=22.22.3');
    expect(packageJson.packageManager).toBe('npm@11.6.2');
    expect(packageJson.devEngines).toEqual({
      runtime: { name: 'node', version: '22.22.3', onFail: 'error' },
      packageManager: { name: 'npm', version: '11.6.2', onFail: 'error' },
    });
  });

  it('pins the local runtime and Node API types to Node 22', () => {
    expect(nodeVersionFile).toBe('22.22.3');
    expect(packageJson.devDependencies?.['@types/node']).toBe('22.10.2');
  });

  it('isolates only contract runtime dependencies into the contract vendor chunk', () => {
    const expectedChunk = 'contract-runtime-vendor';

    expect(contractRuntimeManualChunk('/repo/node_modules/ajv/dist/2020.js')).toBe(expectedChunk);
    expect(contractRuntimeManualChunk('/repo/node_modules/ajv-formats/dist/formats.js')).toBe(expectedChunk);
    expect(contractRuntimeManualChunk('/repo/node_modules/yaml/browser/index.js')).toBe(expectedChunk);
    expect(contractRuntimeManualChunk('C:\\repo\\node_modules\\ajv-formats\\dist\\index.js')).toBe(
      expectedChunk,
    );

    expect(contractRuntimeManualChunk('/repo/node_modules/vue/dist/vue.runtime.esm-bundler.js')).toBeUndefined();
    expect(contractRuntimeManualChunk('/repo/node_modules/pinia/dist/pinia.mjs')).toBeUndefined();
    expect(contractRuntimeManualChunk('/repo/apps/web/src/core/contract-adapter.ts')).toBeUndefined();
    expect(contractRuntimeManualChunk('/repo/node_modules/ajv-extra/dist/index.js')).toBeUndefined();
    expect(contractRuntimeManualChunk('/repo/node_modules/yamlish/dist/index.js')).toBeUndefined();
  });
});
