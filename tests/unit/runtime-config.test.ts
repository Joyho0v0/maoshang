import { loadRuntimeConfig } from '../../apps/api/src/config/runtime-config.js';

describe('runtime configuration', () => {
  it('fails closed when a production secret is missing or too short', () => {
    expect(() => loadRuntimeConfig({ NODE_ENV: 'production', DATABASE_URL: 'postgres://localhost/db', SESSION_SECRET: 'short' })).toThrow(/SESSION_SECRET/);
    expect(() => loadRuntimeConfig({ NODE_ENV: 'production', DATABASE_URL: 'postgres://localhost/db' })).toThrow(/SESSION_SECRET/);
  });

  it('accepts an explicit isolated non-production configuration without logging secrets', () => {
    const config = loadRuntimeConfig({ NODE_ENV: 'test', DATABASE_URL: 'postgres://localhost/db', SESSION_SECRET: 's'.repeat(32) });

    expect(config).toMatchObject({ nodeEnv: 'test', databaseUrl: 'postgres://localhost/db' });
    expect(config).not.toHaveProperty('password');
  });

  it('preserves an existing short optional cursor key for shared runtime consumers', () => {
    const config = loadRuntimeConfig({ NODE_ENV: 'production', DATABASE_URL: 'postgres://localhost/db', SESSION_SECRET: 's'.repeat(32), V2_CURSOR_SECRET: 'legacy-short-key' });
    expect(config.v2CursorSecret).toBe('legacy-short-key');
  });

  it('preserves a sufficiently long Identity pagination signing key', () => {
    const config = loadRuntimeConfig({ NODE_ENV: 'test', DATABASE_URL: 'postgres://localhost/db', SESSION_SECRET: 's'.repeat(32), V2_CURSOR_SECRET: 'c'.repeat(32) });
    expect(config.v2CursorSecret).toBe('c'.repeat(32));
  });

  it('rejects ambiguous email variables and controlled sinks outside local environments', () => {
    expect(() => loadRuntimeConfig({
      NODE_ENV: 'test', DATABASE_URL: 'postgres://localhost/db', SESSION_SECRET: 's'.repeat(32),
      INVENTORY_LIFECYCLE_ALERT_EMAIL_ROUTE_NAME: '我的测试邮箱',
    })).toThrow(/SINK=EMAIL/);
    expect(() => loadRuntimeConfig({
      NODE_ENV: 'staging', DATABASE_URL: 'postgres://localhost/db', SESSION_SECRET: 's'.repeat(32), INVENTORY_LIFECYCLE_ALERT_SINK: 'CONTROLLED',
    })).toThrow(/CONTROLLED/);
  });
});
