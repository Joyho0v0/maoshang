import 'reflect-metadata';
import { randomBytes } from 'node:crypto';
import { createApp } from '../../../dist/apps/api/src/main.js';
import { ControlledAuthenticationProvider } from '../../../dist/apps/api/src/modules/identity/application/controlled-authentication.provider.js';

const app = await createApp({
  config: {
    nodeEnv: 'test',
    databaseUrl: `postgresql://wiring:${randomBytes(16).toString('hex')}@127.0.0.1:1/wiring_check`,
    sessionSecret: randomBytes(48).toString('hex'),
  },
  authenticationProvider: new ControlledAuthenticationProvider([]),
  localBusinessContract: 'JOYHO40_LOCAL',
});
try {
  await app.init();
} finally {
  await app.close();
}
process.stdout.write('API_WIRING_PASS compiled Nest module initialized and closed\n');
