import { describe, expect, it } from 'vitest';
import { createApp } from '../../apps/api/src/main.js';

describe('formal API startup', () => {
  it('initializes with the existing shared short cursor key', async () => {
    const app = await createApp({
      env: {
        NODE_ENV: 'test',
        DATABASE_URL: 'postgres://127.0.0.1:1/unused',
        SESSION_SECRET: 's'.repeat(32),
        V2_CURSOR_SECRET: 'legacy-short-key',
      },
    });

    try {
      await app.listen(0, '127.0.0.1');
      expect(app.getHttpServer().listening).toBe(true);
    } finally {
      await app.close();
    }
  });
});
