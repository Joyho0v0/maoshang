import { chmodSync, rmSync, writeFileSync } from 'node:fs';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  EmailInventoryLifecycleAlertSink,
  InventoryEmailTransportError,
  buildInventoryEmailSmtpOptions,
  renderInventoryEmailAlert,
  type InventoryEmailAlertConfig,
  type InventoryEmailMessage,
  type InventoryEmailSendResult,
  type InventoryEmailTransport,
} from '../../apps/worker/src/inventory-email-alert-sink.js';
import { loadInventoryEmailAlertConfig } from '../../apps/api/src/config/runtime-config.js';
import { runInventoryEmailAlertPreflight } from '../../apps/worker/src/inventory-email-alert-preflight.js';
import type { OutboxEvent } from '../../apps/worker/src/worker.js';

const config: InventoryEmailAlertConfig = {
  routeName: '我的测试邮箱',
  fromName: 'Autoflow Inventory Alerts',
  messageIdDomain: 'alerts.example.test',
  smtpHost: 'smtp.example.test',
  smtpPort: 587,
  tlsMode: 'STARTTLS_REQUIRED',
  authMethod: 'AUTO',
  secretFile: '/tmp/fake-inventory-email.json',
  smtpUsername: 'fake-user@example.test',
  smtpSecret: 'fake-secret-only-for-test',
  fromAddress: 'alerts@example.test',
  toAddress: 'test-recipient@example.test',
};

class FakeTransport implements InventoryEmailTransport {
  readonly messages: InventoryEmailMessage[] = [];
  result: InventoryEmailSendResult = { accepted: [config.toAddress], rejected: [] };
  error: unknown;
  closed = false;

  async send(message: InventoryEmailMessage): Promise<InventoryEmailSendResult> {
    this.messages.push(message);
    if (this.error !== undefined) throw this.error;
    return this.result;
  }

  async verify(): Promise<void> {}

  async close(): Promise<void> {
    this.closed = true;
  }
}

function event(topic: string, payload: Record<string, unknown>, id = '00000000-0000-4000-8000-000000000101'): OutboxEvent {
  return { id, topic, payload, organizationId: '00000000-0000-4000-8000-000000000102' };
}

describe('inventory email alert sink', () => {
  it('renders low-stock crossed with an allowlisted text body and stable message id', () => {
    const message = renderInventoryEmailAlert(event('InventoryLowStockCrossed', {
      balanceId: '00000000-0000-4000-8000-000000000103',
      skuId: '00000000-0000-4000-8000-000000000104',
      locationId: '00000000-0000-4000-8000-000000000105',
      available: '1.000000',
      threshold: '2.000000',
      state: 'BELOW_THRESHOLD',
    }), config);

    expect(message).toMatchObject({
      to: config.toAddress,
      from: { name: config.fromName, address: config.fromAddress },
      subject: '[Autoflow][WARNING][我的测试邮箱] Inventory low stock crossed',
      messageId: '<inventory-outbox-00000000-0000-4000-8000-000000000101@alerts.example.test>',
      headers: { 'X-Autoflow-Alert-Event-Id': '00000000-0000-4000-8000-000000000101' },
    });
    expect(message.text).toContain('eventKind: InventoryLowStockCrossed');
    expect(message.text).toContain('balanceId: 00000000-0000-4000-8000-000000000103');
    expect(message.text).not.toContain(config.toAddress);
    expect(message.text).not.toContain('smtp');
    expect(message).not.toHaveProperty('html');
    expect(message).not.toHaveProperty('attachments');
  });

  it.each([
    ['opened', 'OPENED', '[Autoflow][ERROR][我的测试邮箱] Inventory lifecycle RECONCILIATION_MISMATCH opened'],
    ['reminder', 'REMINDER', '[Autoflow][ERROR][我的测试邮箱] Inventory lifecycle RECONCILIATION_MISMATCH still active'],
    ['resolved', 'RESOLVED', '[Autoflow][RECOVERED][我的测试邮箱] Inventory lifecycle RECONCILIATION_MISMATCH resolved'],
  ])('renders lifecycle %s with a stable event identity', (_name, transition, subject) => {
    const alertEventId = '00000000-0000-4000-8000-000000000106';
    const message = renderInventoryEmailAlert(event(`inventory.lifecycle.alert.${String(transition).toLowerCase()}`, {
      alertEventId,
      incidentId: '00000000-0000-4000-8000-000000000107',
      runId: null,
      organizationId: '00000000-0000-4000-8000-000000000102',
      alertType: 'RECONCILIATION_MISMATCH',
      severity: 'ERROR',
      transition,
      workerRunId: '00000000-0000-4000-8000-000000000108',
      requestId: '00000000-0000-4000-8000-000000000109',
      occurredAt: '2026-11-04T00:00:00.000Z',
    }), config);

    expect(message.subject).toBe(subject);
    expect(message.messageId).toBe(`<inventory-lifecycle-${alertEventId}@${config.messageIdDomain}>`);
    expect(message.text).toContain('runId: null');
    expect(message.text).toContain(`alertEventId: ${alertEventId}`);
  });

  it('rejects unknown fields and unsafe text instead of sanitizing them', () => {
    expect(() => renderInventoryEmailAlert(event('InventoryLowStockRecovered', {
      balanceId: 'balance-1', skuId: 'sku-1', locationId: 'location-1', available: '2', threshold: '1', state: 'ABOVE\nTHRESHOLD',
    }), config)).toThrow('EMAIL_SMTP_UNKNOWN_FAILURE');
    expect(() => renderInventoryEmailAlert(event('InventoryLowStockRecovered', {
      balanceId: 'balance-1', skuId: 'sku-1', locationId: 'location-1', available: '2', threshold: '1', state: 'ABOVE_THRESHOLD', extra: 'nope',
    }), config)).toThrow('EMAIL_SMTP_UNKNOWN_FAILURE');
  });

  it('maps provider failure to safe codes and requires the configured recipient to be accepted', async () => {
    const transport = new FakeTransport();
    const sink = new EmailInventoryLifecycleAlertSink(config, transport);
    transport.result = { accepted: [], rejected: [config.toAddress] };
    await expect(sink.deliver(event('InventoryLowStockRecovered', {
      balanceId: 'balance-1', skuId: 'sku-1', locationId: 'location-1', available: '2', threshold: '1', state: 'ABOVE_THRESHOLD',
    }))).rejects.toMatchObject({ safeCode: 'EMAIL_SMTP_PERMANENT_REJECTION' });

    transport.error = Object.assign(new Error('SMTP password=secret@example.test response=535'), { code: 'EAUTH', responseCode: 535, permanent: true });
    await expect(sink.deliver(event('InventoryLowStockRecovered', {
      balanceId: 'balance-1', skuId: 'sku-1', locationId: 'location-1', available: '2', threshold: '1', state: 'ABOVE_THRESHOLD',
    }))).rejects.toMatchObject({ safeCode: 'EMAIL_SMTP_AUTH_OR_CONFIG_FAILED' });
    await expect(sink.deliver(event('InventoryLowStockRecovered', {
      balanceId: 'balance-1', skuId: 'sku-1', locationId: 'location-1', available: '2', threshold: '1', state: 'ABOVE_THRESHOLD',
    }))).rejects.toMatchObject({ name: 'EMAIL_SMTP_AUTH_OR_CONFIG_FAILED', message: 'EMAIL_SMTP_AUTH_OR_CONFIG_FAILED' });
    await expect(sink.close()).resolves.toBeUndefined();
    expect(transport.closed).toBe(true);
  });

  it('keeps lifecycle delivery failure text out of the persisted error contract', async () => {
    const transport = new FakeTransport();
    transport.error = Object.assign(new Error('recipient=test-recipient@example.test response=451 provider trace'), { code: 'ETIMEDOUT', permanent: false });
    const sink = new EmailInventoryLifecycleAlertSink(config, transport);
    await expect(sink.deliver(event('inventory.lifecycle.alert.opened', {
      alertEventId: '00000000-0000-4000-8000-000000000110', incidentId: '00000000-0000-4000-8000-000000000111', runId: null,
      organizationId: '00000000-0000-4000-8000-000000000102', alertType: 'RECONCILIATION_MISMATCH', severity: 'ERROR', transition: 'OPENED',
      workerRunId: '00000000-0000-4000-8000-000000000112', requestId: '00000000-0000-4000-8000-000000000113', occurredAt: '2026-11-04T00:00:00.000Z',
    }))).rejects.toBeInstanceOf(InventoryEmailTransportError);
  });

  it('accepts only closed JSON secret files with safe ownership and permissions', () => {
    const directory = mkdtempSync(join(tmpdir(), 'inventory-email-test-'));
    const secretFile = join(directory, 'secret.json');
    writeFileSync(secretFile, JSON.stringify({ schemaVersion: 1, smtpUsername: 'fake-user@example.test', smtpSecret: 'fake-secret', fromAddress: 'alerts@example.test', toAddress: 'test-recipient@example.test' }));
    chmodSync(secretFile, 0o600);
    try {
      const loaded = loadInventoryEmailAlertConfig({
        NODE_ENV: 'test', DATABASE_URL: 'postgres://localhost/db', SESSION_SECRET: 's'.repeat(32),
        INVENTORY_LIFECYCLE_ALERT_SINK: 'EMAIL', INVENTORY_LIFECYCLE_ALERT_EMAIL_ROUTE_NAME: '我的测试邮箱', INVENTORY_LIFECYCLE_ALERT_EMAIL_FROM_NAME: 'Autoflow Inventory Alerts',
        INVENTORY_LIFECYCLE_ALERT_EMAIL_MESSAGE_ID_DOMAIN: 'alerts.example.test', INVENTORY_LIFECYCLE_ALERT_SMTP_HOST: 'smtp.example.test', INVENTORY_LIFECYCLE_ALERT_SMTP_PORT: '587',
        INVENTORY_LIFECYCLE_ALERT_SMTP_TLS_MODE: 'STARTTLS_REQUIRED', INVENTORY_LIFECYCLE_ALERT_SMTP_AUTH_METHOD: 'AUTO', INVENTORY_LIFECYCLE_ALERT_EMAIL_SECRET_FILE: secretFile,
      });
      expect(loaded.toAddress).toBe('test-recipient@example.test');
      expect(loaded.smtpSecret).toBe('fake-secret');
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  it('builds strict pooled SMTP options for both TLS modes', () => {
    expect(buildInventoryEmailSmtpOptions(config)).toMatchObject({
      pool: true, maxConnections: 1, maxMessages: 50, maxRequeues: 0, rateDelta: 60_000, rateLimit: 30,
      connectionTimeout: 10_000, greetingTimeout: 10_000, socketTimeout: 30_000, dnsTimeout: 10_000, maxRecipients: 1,
      disableFileAccess: true, disableUrlAccess: true, secure: false, requireTLS: true, ignoreTLS: false,
      tls: { rejectUnauthorized: true },
    });
    expect(buildInventoryEmailSmtpOptions({ ...config, smtpPort: 465, tlsMode: 'IMPLICIT_TLS' })).toMatchObject({ secure: true, requireTLS: false, ignoreTLS: false });
  });

  it.each([
    ['AUTO', undefined],
    ['PLAIN', 'PLAIN'],
    ['LOGIN', 'LOGIN'],
  ] as const)('maps %s to Nodemailer SASL method semantics', (authMethod, expectedMethod) => {
    const options = buildInventoryEmailSmtpOptions({ ...config, authMethod });
    expect(options.auth).toMatchObject({ user: config.smtpUsername, pass: config.smtpSecret });
    if (expectedMethod === undefined) expect(options.auth).not.toHaveProperty('method');
    else expect(options.auth).toMatchObject({ method: expectedMethod });
    expect(options.auth).not.toHaveProperty('type');
  });

  it('accepts pretty JSON and trailing LF while rejecting decoded duplicate keys', () => {
    const directory = mkdtempSync(join(tmpdir(), 'inventory-email-secret-format-'));
    const secretFile = join(directory, 'secret.json');
    const env = {
      NODE_ENV: 'test', DATABASE_URL: 'postgres://localhost/db', SESSION_SECRET: 's'.repeat(32),
      INVENTORY_LIFECYCLE_ALERT_SINK: 'EMAIL' as const, INVENTORY_LIFECYCLE_ALERT_EMAIL_ROUTE_NAME: config.routeName,
      INVENTORY_LIFECYCLE_ALERT_EMAIL_FROM_NAME: config.fromName, INVENTORY_LIFECYCLE_ALERT_EMAIL_MESSAGE_ID_DOMAIN: config.messageIdDomain,
      INVENTORY_LIFECYCLE_ALERT_SMTP_HOST: config.smtpHost, INVENTORY_LIFECYCLE_ALERT_SMTP_PORT: String(config.smtpPort),
      INVENTORY_LIFECYCLE_ALERT_SMTP_TLS_MODE: config.tlsMode, INVENTORY_LIFECYCLE_ALERT_SMTP_AUTH_METHOD: config.authMethod,
      INVENTORY_LIFECYCLE_ALERT_EMAIL_SECRET_FILE: secretFile,
    };
    try {
      writeFileSync(secretFile, `{
  "schemaVersion": 1,
  "smtpUsername": "${config.smtpUsername}",
  "smtpSecret": "${config.smtpSecret}",
  "fromAddress": "${config.fromAddress}",
  "toAddress": "${config.toAddress}"
}
`);
      chmodSync(secretFile, 0o600);
      expect(loadInventoryEmailAlertConfig(env).toAddress).toBe(config.toAddress);

      writeFileSync(secretFile, `{"schemaVersion":1,"\\u0073chemaVersion":1,"smtpUsername":"${config.smtpUsername}","smtpSecret":"${config.smtpSecret}","fromAddress":"${config.fromAddress}","toAddress":"${config.toAddress}"}`);
      expect(() => loadInventoryEmailAlertConfig(env)).toThrow(/Secret file/);
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  it.each([
    ['smtpSecret', 'fake-secret\n'],
    ['smtpUsername', '\rfake-user@example.test'],
    ['fromAddress', 'alerts@example.test\n'],
  ] as const)('rejects %s when its decoded value contains a control character', (field, value) => {
    const directory = mkdtempSync(join(tmpdir(), 'inventory-email-secret-control-'));
    const secretFile = join(directory, 'secret.json');
    const env = {
      NODE_ENV: 'test', DATABASE_URL: 'postgres://localhost/db', SESSION_SECRET: 's'.repeat(32),
      INVENTORY_LIFECYCLE_ALERT_SINK: 'EMAIL' as const, INVENTORY_LIFECYCLE_ALERT_EMAIL_ROUTE_NAME: config.routeName,
      INVENTORY_LIFECYCLE_ALERT_EMAIL_FROM_NAME: config.fromName, INVENTORY_LIFECYCLE_ALERT_EMAIL_MESSAGE_ID_DOMAIN: config.messageIdDomain,
      INVENTORY_LIFECYCLE_ALERT_SMTP_HOST: config.smtpHost, INVENTORY_LIFECYCLE_ALERT_SMTP_PORT: String(config.smtpPort),
      INVENTORY_LIFECYCLE_ALERT_SMTP_TLS_MODE: config.tlsMode, INVENTORY_LIFECYCLE_ALERT_SMTP_AUTH_METHOD: config.authMethod,
      INVENTORY_LIFECYCLE_ALERT_EMAIL_SECRET_FILE: secretFile,
    };
    try {
      const secret = {
        schemaVersion: 1,
        smtpUsername: config.smtpUsername,
        smtpSecret: config.smtpSecret,
        fromAddress: config.fromAddress,
        toAddress: config.toAddress,
        [field]: value,
      };
      writeFileSync(secretFile, JSON.stringify(secret));
      chmodSync(secretFile, 0o600);
      expect(() => loadInventoryEmailAlertConfig(env)).toThrow(/Secret file/);
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  it.each([
    [{ code: 'EAUTH', responseCode: 535, permanent: true }, 'EMAIL_SMTP_AUTH_OR_CONFIG_FAILED'],
    [{ code: 'ETLS' }, 'EMAIL_SMTP_TLS_FAILED'],
    [{ code: 'ETIMEDOUT', permanent: false }, 'EMAIL_SMTP_TRANSIENT_FAILURE'],
    [{ responseCode: 451, permanent: false }, 'EMAIL_SMTP_TRANSIENT_FAILURE'],
    [{ responseCode: 550, permanent: true }, 'EMAIL_SMTP_PERMANENT_REJECTION'],
    [new Error('provider response must not leak'), 'EMAIL_SMTP_UNKNOWN_FAILURE'],
  ] as const)('classifies verify failure %j as %s', async (failure, expectedCode) => {
    const directory = mkdtempSync(join(tmpdir(), 'inventory-email-preflight-failure-'));
    const secretFile = join(directory, 'secret.json');
    writeFileSync(secretFile, JSON.stringify({ schemaVersion: 1, smtpUsername: config.smtpUsername, smtpSecret: config.smtpSecret, fromAddress: config.fromAddress, toAddress: config.toAddress }));
    chmodSync(secretFile, 0o600);
    const output: string[] = [];
    try {
      await expect(runInventoryEmailAlertPreflight({
        NODE_ENV: 'test', DATABASE_URL: 'postgres://localhost/db', SESSION_SECRET: 's'.repeat(32), INVENTORY_LIFECYCLE_ALERT_SINK: 'EMAIL',
        INVENTORY_LIFECYCLE_ALERT_EMAIL_ROUTE_NAME: config.routeName, INVENTORY_LIFECYCLE_ALERT_EMAIL_FROM_NAME: config.fromName, INVENTORY_LIFECYCLE_ALERT_EMAIL_MESSAGE_ID_DOMAIN: config.messageIdDomain,
        INVENTORY_LIFECYCLE_ALERT_SMTP_HOST: config.smtpHost, INVENTORY_LIFECYCLE_ALERT_SMTP_PORT: String(config.smtpPort), INVENTORY_LIFECYCLE_ALERT_SMTP_TLS_MODE: config.tlsMode,
        INVENTORY_LIFECYCLE_ALERT_SMTP_AUTH_METHOD: config.authMethod, INVENTORY_LIFECYCLE_ALERT_EMAIL_SECRET_FILE: secretFile,
      }, () => ({
        send: async () => ({ accepted: [config.toAddress], rejected: [] }),
        verify: async () => { throw failure; },
        close: async () => undefined,
      }), (line) => output.push(line))).rejects.toThrow(expectedCode);
      expect(output).toEqual([]);
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  it('preflights configuration with verify only and reports no secret values', async () => {
    let verified = 0;
    let sent = 0;
    const output: string[] = [];
    const transport: InventoryEmailTransport = {
      send: async () => { sent += 1; return { accepted: [config.toAddress], rejected: [] }; },
      verify: async () => { verified += 1; },
      close: async () => undefined,
    };
    const directory = mkdtempSync(join(tmpdir(), 'inventory-email-preflight-'));
    const secretFile = join(directory, 'secret.json');
    writeFileSync(secretFile, JSON.stringify({ schemaVersion: 1, smtpUsername: config.smtpUsername, smtpSecret: config.smtpSecret, fromAddress: config.fromAddress, toAddress: config.toAddress }));
    chmodSync(secretFile, 0o600);
    try {
      await runInventoryEmailAlertPreflight({
        NODE_ENV: 'test', DATABASE_URL: 'postgres://localhost/db', SESSION_SECRET: 's'.repeat(32), INVENTORY_LIFECYCLE_ALERT_SINK: 'EMAIL',
        INVENTORY_LIFECYCLE_ALERT_EMAIL_ROUTE_NAME: config.routeName, INVENTORY_LIFECYCLE_ALERT_EMAIL_FROM_NAME: config.fromName, INVENTORY_LIFECYCLE_ALERT_EMAIL_MESSAGE_ID_DOMAIN: config.messageIdDomain,
        INVENTORY_LIFECYCLE_ALERT_SMTP_HOST: config.smtpHost, INVENTORY_LIFECYCLE_ALERT_SMTP_PORT: String(config.smtpPort), INVENTORY_LIFECYCLE_ALERT_SMTP_TLS_MODE: config.tlsMode,
        INVENTORY_LIFECYCLE_ALERT_SMTP_AUTH_METHOD: config.authMethod, INVENTORY_LIFECYCLE_ALERT_EMAIL_SECRET_FILE: secretFile,
      }, () => transport, (line) => output.push(line));
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
    expect(verified).toBe(1);
    expect(sent).toBe(0);
    expect(output).toEqual([`EMAIL_ALERT_SMTP_VERIFY_OK route=${config.routeName}`]);
    expect(output.join('\n')).not.toContain(config.smtpSecret);
  });
});
