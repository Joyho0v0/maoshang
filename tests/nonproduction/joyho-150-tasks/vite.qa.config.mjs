import projectConfig from '../../../apps/web/vite.config.ts';

export default {
  ...projectConfig,
  server: {
    ...projectConfig.server,
    host: '127.0.0.1',
    port: 31704,
    strictPort: true,
    proxy: {
      ...projectConfig.server?.proxy,
      '/api': { target: 'http://127.0.0.1:31703', changeOrigin: true },
    },
  },
};
