import { fileURLToPath } from 'node:url';
import { loadInventoryEmailAlertConfig } from '../../api/src/config/runtime-config.js';
import { createNodemailerInventoryEmailTransport, type InventoryEmailTransport, type InventoryEmailTransportError } from './inventory-email-alert-sink.js';

export async function runInventoryEmailAlertPreflight(
  env: Record<string, string | undefined> = process.env,
  createTransport: (config: ReturnType<typeof loadInventoryEmailAlertConfig>) => InventoryEmailTransport = createNodemailerInventoryEmailTransport,
  writeLine: (line: string) => void = (line) => process.stdout.write(`${line}\n`),
): Promise<void> {
  let transport: InventoryEmailTransport | undefined;
  try {
    const config = loadInventoryEmailAlertConfig(env);
    transport = createTransport(config);
    await transport.verify();
    writeLine(`EMAIL_ALERT_SMTP_VERIFY_OK route=${config.routeName}`);
  } catch (error) {
    throw new Error(emailPreflightCode(error));
  } finally {
    if (transport !== undefined) await transport.close().catch(() => undefined);
  }
}

function emailPreflightCode(error: unknown): string {
  if (typeof error === 'object' && error !== null && 'safeCode' in error) {
    const safeCode = (error as Pick<InventoryEmailTransportError, 'safeCode'>).safeCode;
    if (typeof safeCode === 'string' && safeCode.startsWith('EMAIL_SMTP_')) return safeCode;
  }
  return 'EMAIL_SMTP_AUTH_OR_CONFIG_FAILED';
}

if (process.argv[1] !== undefined && fileURLToPath(import.meta.url) === process.argv[1]) {
  try {
    await runInventoryEmailAlertPreflight();
  } catch (error) {
    process.stderr.write(error instanceof Error ? `${error.message}\n` : 'EMAIL_SMTP_UNKNOWN_FAILURE\n');
    process.exitCode = 1;
  }
}
