import { describe, expect, it, vi } from 'vitest';
import type { InventoryEmailAlertConfig, InventoryEmailMessage, InventoryEmailSendResult, InventoryEmailTransport } from '../../apps/worker/src/inventory-email-alert-sink.js';
import {
  buildSyntheticInventoryEmailRehearsalEvent,
  runInventoryEmailAlertRehearsal,
  runInventoryEmailAlertRehearsalCli,
  type InventoryEmailRehearsalDependencies,
} from '../../apps/worker/src/inventory-email-alert-rehearsal.js';

const executionId = 'rehearsal-20261104';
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

const baseEnv = {
  NODE_ENV: 'test',
  INVENTORY_EMAIL_REHEARSAL_CONFIRM: 'I_ACKNOWLEDGE_ONE_NON_PRODUCTION_EMAIL',
  INVENTORY_EMAIL_REHEARSAL_EXECUTION_ID: executionId,
};

class FakeTransport implements InventoryEmailTransport {
  readonly messages: InventoryEmailMessage[] = [];
  verifyCalls = 0;
  closeCalls = 0;
  sendCalls = 0;
  result: InventoryEmailSendResult = { accepted: [config.toAddress], rejected: [] };
  error: unknown;
  closeError: unknown;

  async send(message: InventoryEmailMessage): Promise<InventoryEmailSendResult> {
    this.sendCalls += 1;
    this.messages.push(message);
    if (this.error !== undefined) throw this.error;
    return this.result;
  }

  async verify(): Promise<void> {
    this.verifyCalls += 1;
  }

  async close(): Promise<void> {
    this.closeCalls += 1;
    if (this.closeError !== undefined) throw this.closeError;
  }
}

function dependencies(transport: FakeTransport, overrides: Partial<InventoryEmailRehearsalDependencies> = {}): InventoryEmailRehearsalDependencies {
  return {
    loadConfig: () => config,
    createTransport: () => transport,
    now: () => new Date('2026-11-04T00:00:00.000Z'),
    writeLine: () => undefined,
    ...overrides,
  };
}

describe('inventory email alert rehearsal', () => {
  it.each([
    [{ ...baseEnv, NODE_ENV: undefined }, 'EMAIL_REHEARSAL_NON_PRODUCTION_REQUIRED'],
    [{ ...baseEnv, NODE_ENV: 'production' }, 'EMAIL_REHEARSAL_NON_PRODUCTION_REQUIRED'],
    [{ ...baseEnv, INVENTORY_EMAIL_REHEARSAL_CONFIRM: 'yes' }, 'EMAIL_REHEARSAL_CONFIRMATION_REQUIRED'],
    [{ ...baseEnv, INVENTORY_EMAIL_REHEARSAL_EXECUTION_ID: 'Bad ID' }, 'EMAIL_REHEARSAL_EXECUTION_ID_INVALID'],
  ] as const)('fails closed before config/Secret loading for %j', async (env, safeCode) => {
    const transport = new FakeTransport();
    const loadConfig = vi.fn(() => config);
    const result = await runInventoryEmailAlertRehearsal(env, dependencies(transport, { loadConfig }));
    expect(result).toMatchObject({ outcome: 'BLOCKED_NO_SEND', sendCalls: 0, safeCode, cleanup: 'NOT_CREATED' });
    expect(loadConfig).not.toHaveBeenCalled();
    expect(transport.sendCalls).toBe(0);
  });

  it.each([
    'synthetic-secret-canary@example.test',
    'token=fake-rehearsal-secret',
    'invalid\nsecret',
  ])('does not echo an invalid execution ID in CLI output: %j', async (invalidExecutionId) => {
    const transport = new FakeTransport();
    const lines: string[] = [];
    const loadConfig = vi.fn(() => config);
    const createTransport = vi.fn(() => transport);
    const exitCode = await runInventoryEmailAlertRehearsalCli(
      { ...baseEnv, INVENTORY_EMAIL_REHEARSAL_EXECUTION_ID: invalidExecutionId },
      dependencies(transport, { loadConfig, createTransport, writeLine: (line) => lines.push(line) }),
    );
    expect(exitCode).toBe(10);
    expect(lines).toHaveLength(1);
    expect(JSON.parse(lines[0]!)).toMatchObject({ executionId: '', outcome: 'BLOCKED_NO_SEND', sendCalls: 0, cleanup: 'NOT_CREATED', safeCode: 'EMAIL_REHEARSAL_EXECUTION_ID_INVALID' });
    expect(lines[0]).not.toContain(invalidExecutionId);
    expect(loadConfig).not.toHaveBeenCalled();
    expect(createTransport).not.toHaveBeenCalled();
    expect(transport.sendCalls).toBe(0);
  });

  it('maps config and transport initialization failures without creating a sink', async () => {
    const configFailure = await runInventoryEmailAlertRehearsal(baseEnv, dependencies(new FakeTransport(), {
      loadConfig: () => { throw new Error('secret=fake-secret provider response=535'); },
    }));
    expect(configFailure).toMatchObject({ outcome: 'BLOCKED_NO_SEND', sendCalls: 0, safeCode: 'EMAIL_REHEARSAL_CONFIG_INVALID', cleanup: 'NOT_CREATED' });

    const transportFailure = await runInventoryEmailAlertRehearsal(baseEnv, dependencies(new FakeTransport(), {
      createTransport: () => { throw new Error('smtp password=fake-secret'); },
    }));
    expect(transportFailure).toMatchObject({ outcome: 'BLOCKED_NO_SEND', sendCalls: 0, safeCode: 'EMAIL_REHEARSAL_TRANSPORT_INIT_FAILED', cleanup: 'NOT_CREATED' });
  });

  it('builds a synthetic lifecycle event with no business or contact facts', () => {
    const event = buildSyntheticInventoryEmailRehearsalEvent(executionId, new Date('2026-11-04T00:00:00.000Z'));
    expect(event).toMatchObject({
      id: `inventory-email-rehearsal-${executionId}`,
      topic: 'inventory.lifecycle.alert.opened',
      organizationId: '00000000-0000-4000-8000-000000000000',
      payload: {
        alertType: 'NON_PRODUCTION_EMAIL_REHEARSAL',
        severity: 'WARNING',
        transition: 'OPENED',
        organizationId: '00000000-0000-4000-8000-000000000000',
        runId: null,
        workerRunId: executionId,
        requestId: executionId,
        alertEventId: `rehearsal-${executionId}`,
        incidentId: 'synthetic-email-rehearsal',
        occurredAt: '2026-11-04T00:00:00.000Z',
      },
    });
  });

  it('sends exactly once without verify and reports accepted awaiting recipient confirmation', async () => {
    const transport = new FakeTransport();
    const lines: string[] = [];
    const exitCode = await runInventoryEmailAlertRehearsalCli(baseEnv, dependencies(transport, { writeLine: (line) => lines.push(line) }));
    expect(exitCode).toBe(0);
    expect(transport.sendCalls).toBe(1);
    expect(transport.verifyCalls).toBe(0);
    expect(transport.closeCalls).toBe(1);
    expect(lines).toHaveLength(1);
    const output = JSON.parse(lines[0]!);
    expect(output).toMatchObject({ type: 'inventory_email_rehearsal_result', executionId, outcome: 'SEND_ACCEPTED_AWAITING_RECIPIENT_CONFIRMATION', sendCalls: 1, cleanup: 'SUCCEEDED' });
    expect(lines[0]).not.toContain(config.smtpSecret);
    expect(lines[0]).not.toContain(config.smtpUsername);
    expect(lines[0]).not.toContain(config.fromAddress);
    expect(lines[0]).not.toContain(config.toAddress);
    expect(lines[0]).not.toContain('<inventory-lifecycle-');
    expect(transport.messages[0]).toMatchObject({
      subject: expect.stringContaining('NON_PRODUCTION_EMAIL_REHEARSAL'),
      text: expect.stringContaining(`workerRunId: ${executionId}`),
    });
    expect(transport.messages[0]!.text).toContain('organizationId: 00000000-0000-4000-8000-000000000000');
  });

  it.each([
    [{ code: 'EAUTH', permanent: true }, 'SEND_REJECTED_NO_RETRY', 'EMAIL_SMTP_AUTH_OR_CONFIG_FAILED', 20],
    [{ code: 'ETLS' }, 'SEND_REJECTED_NO_RETRY', 'EMAIL_SMTP_TLS_FAILED', 20],
    [{ responseCode: 550, permanent: true }, 'SEND_REJECTED_NO_RETRY', 'EMAIL_SMTP_PERMANENT_REJECTION', 20],
    [{ code: 'ETIMEDOUT', permanent: false }, 'UNKNOWN_NO_RETRY', 'EMAIL_SMTP_TRANSIENT_FAILURE', 21],
    [{ code: 'ECONNRESET', permanent: false }, 'UNKNOWN_NO_RETRY', 'EMAIL_SMTP_TRANSIENT_FAILURE', 21],
    [{ responseCode: 451, permanent: false }, 'UNKNOWN_NO_RETRY', 'EMAIL_SMTP_TRANSIENT_FAILURE', 21],
    [new Error('provider response=451 secret=fake-secret'), 'UNKNOWN_NO_RETRY', 'EMAIL_SMTP_UNKNOWN_FAILURE', 21],
  ] as const)('does not retry a %j transport failure', async (failure, outcome, safeCode, exitCode) => {
    const transport = new FakeTransport();
    transport.error = failure;
    const lines: string[] = [];
    const actualExitCode = await runInventoryEmailAlertRehearsalCli(baseEnv, dependencies(transport, { writeLine: (line) => lines.push(line) }));
    expect(actualExitCode).toBe(exitCode);
    expect(JSON.parse(lines[0]!)).toMatchObject({ outcome, sendCalls: 1, safeCode, cleanup: 'SUCCEEDED' });
    expect(transport.sendCalls).toBe(1);
  });

  it('blocks before send when rendering rejects the synthetic event', async () => {
    const transport = new FakeTransport();
    const result = await runInventoryEmailAlertRehearsal(baseEnv, dependencies(transport, {
      loadConfig: () => ({ ...config, routeName: 'unsafe\nroute' }),
    }));
    expect(result).toMatchObject({ outcome: 'BLOCKED_NO_SEND', sendCalls: 0, safeCode: 'EMAIL_REHEARSAL_PRE_SEND_FAILED', cleanup: 'SUCCEEDED' });
    expect(transport.sendCalls).toBe(0);
  });

  it('preserves the primary send result when close fails and returns cleanup exit 30', async () => {
    const transport = new FakeTransport();
    transport.closeError = new Error('provider response=250 secret=fake-secret');
    const lines: string[] = [];
    const exitCode = await runInventoryEmailAlertRehearsalCli(baseEnv, dependencies(transport, { writeLine: (line) => lines.push(line) }));
    expect(exitCode).toBe(30);
    expect(transport.sendCalls).toBe(1);
    expect(transport.closeCalls).toBe(1);
    expect(lines).toHaveLength(1);
    expect(JSON.parse(lines[0]!)).toMatchObject({ outcome: 'SEND_ACCEPTED_AWAITING_RECIPIENT_CONFIRMATION', sendCalls: 1, cleanup: 'FAILED', cleanupCode: 'EMAIL_SMTP_CLOSE_FAILED' });
    expect(lines[0]).not.toContain('provider response');
    expect(lines[0]).not.toContain('fake-secret');
  });
});
