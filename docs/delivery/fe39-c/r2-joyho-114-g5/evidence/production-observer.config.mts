import { writeFileSync } from 'node:fs';

import { mergeConfig, type Plugin } from 'vite';

import baseConfig from '../../../../../apps/web/vite.config';

const modulesOutput = process.env.F_R2_MODULES_OUT;
if (modulesOutput === undefined) throw new Error('F_R2_MODULES_OUT is required for the production observer.');

const observer: Plugin = {
  name: 'joyho-114-fib-production-module-observer',
  apply: 'build',
  generateBundle(_options, bundle) {
    const chunks = Object.values(bundle)
      .filter((entry): entry is Extract<(typeof bundle)[string], { type: 'chunk' }> => entry.type === 'chunk')
      .map((chunk) => ({
        fileName: chunk.fileName,
        isEntry: chunk.isEntry,
        imports: [...chunk.imports].sort(),
        dynamicImports: [...chunk.dynamicImports].sort(),
        exports: [...chunk.exports].sort(),
        modules: Object.entries(chunk.modules)
          .map(([id, module]) => ({ id, renderedLength: module.renderedLength, removedExports: [...module.removedExports].sort() }))
          .sort((left, right) => left.id.localeCompare(right.id)),
      }))
      .sort((left, right) => left.fileName.localeCompare(right.fileName));
    const assets = Object.values(bundle)
      .filter((entry): entry is Extract<(typeof bundle)[string], { type: 'asset' }> => entry.type === 'asset')
      .map((asset) => asset.fileName)
      .sort();
    writeFileSync(modulesOutput, `${JSON.stringify({ schemaVersion: 'joyho-114-fib-production-modules-v1', chunks, assets }, null, 2)}\n`, 'utf8');
  },
};

export default mergeConfig(baseConfig, { plugins: [observer] });
