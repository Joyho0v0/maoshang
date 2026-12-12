import 'reflect-metadata';
import { readFile } from 'node:fs/promises';
import { createApp } from '../../../dist/apps/api/src/main.js';
import { ControlledAuthenticationProvider, hashControlledPassword } from '../../../dist/apps/api/src/modules/identity/application/controlled-authentication.provider.js';

const credentialPath = process.env.TASK_CREDENTIALS_FILE;
const databaseUrl = process.env.DATABASE_URL;
const sessionSecret = process.env.SESSION_SECRET;
if (!credentialPath || !databaseUrl || !sessionSecret) throw new Error('Private API runtime inputs are incomplete.');
const credentials = JSON.parse(await readFile(credentialPath, 'utf8'));
if (credentials.schemaVersion !== 1 || !Array.isArray(credentials.identities)) throw new Error('Private credential bundle schema is invalid.');
const provider = new ControlledAuthenticationProvider(credentials.identities.map((identity: { username: string; subject: string; password: string }) => ({
  username: identity.username,
  subject: identity.subject,
  passwordHash: hashControlledPassword(identity.password),
})));

const app = await createApp({
  config: { nodeEnv: 'test', databaseUrl, sessionSecret },
  authenticationProvider: provider,
  localBusinessContract: 'JOYHO40_LOCAL',
});
await app.init();
const port = Number(process.env.PORT ?? 31703);
await app.listen(port, '127.0.0.1');
process.stdout.write(`tasks_api_listening=127.0.0.1:${port} local_contract=JOYHO40_LOCAL node_env=test\n`);

let closing: Promise<void> | undefined;
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => {
    closing ??= app.close().then(() => { process.exitCode = 0; });
    void closing.catch((error: unknown) => {
      process.stderr.write(`API close failed: ${error instanceof Error ? error.message : 'unknown error'}\n`);
      process.exitCode = 1;
    });
  });
}
