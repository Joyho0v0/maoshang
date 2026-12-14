import { fileURLToPath, URL } from 'node:url';

import vue from '@vitejs/plugin-vue';
import { defineConfig } from 'vitest/config';

export function contractRuntimeManualChunk(id: string): 'contract-runtime-vendor' | undefined {
  const normalizedId = id.replaceAll('\\', '/');
  const contractRuntimePackages = ['/node_modules/ajv/', '/node_modules/ajv-formats/', '/node_modules/yaml/'];

  return contractRuntimePackages.some((packageSegment) => normalizedId.includes(packageSegment))
    ? 'contract-runtime-vendor'
    : undefined;
}

export default defineConfig({
  plugins: [vue()],
  build: {
    rollupOptions: {
      output: {
        manualChunks: contractRuntimeManualChunk,
      },
    },
  },
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  server: {
    fs: {
      allow: [fileURLToPath(new URL('../..', import.meta.url))],
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.{test,spec}.{ts,tsx}'],
    restoreMocks: true,
    clearMocks: true,
  },
});
