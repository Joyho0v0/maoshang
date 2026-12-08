import { fileURLToPath } from 'node:url';
import { loadInventoryEmailAlertConfig, type InventoryEmailAlertConfig } from '../../api/src/config/runtime-config.js';
import {
  EmailInventoryLifecycleAlertSink,
  createNodemailerInventoryEmailTransport,
  normalizeInventoryEmailError,
  type InventoryEmailSafeErrorCode,
  type InventoryEmailTransport,
} from './inventory-email-alert-sink.js';
import type { OutboxEvent } from './worker.js';

const REHEARSAL_CONFIRMATION = 'I_ACKNOWLEDGE_ONE_NON_PRODUCTION_EMAIL';
const EXECUTION_ID_PATTERN = /^[a-z0-9][a-z0-9-]{7,63}$/u;
const REHEARSAL_ORGANIZATION_ID = '00000000-0000-4000-8000-000000000000';

export type InventoryEmailRehearsalOutcome =
  | 'BLOCKED_NO_SEND'
  | 'SEND_ACCEPTED_AWAITING_RECIPIENT_CONFIRMATION'
  | 'SEND_REJECTED_NO_RETRY'
  | 'UNKNOWN_NO_RETRY';

export type InventoryEmailRehearsalCleanup = 'NOT_CREATED' | 'SUCCEEDED' | 'FAILED';

export type InventoryEmailRehearsalSafeCode =
  | 'EMAIL_REHEARSAL_CONFIRMATION_REQUIRED'
  | 'EMAIL_REHEARSAL_NON_PRODUCTION_REQUIRED'
  | 'EMAIL_REHEARSAL_EXECUTION_ID_INVALID'
  | 'EMAIL_REHEARSAL_CONFIG_INVALID'
  | 'EMAIL_REHEARSAL_TRANSPORT_INIT_FAILED'
  | 'EMAIL_REHEARSAL_PRE_SEND_FAILED'
  | InventoryEmailSafeErrorCode;

export interface InventoryEmailRehearsalExecution {
  type: 'inventory_email_rehearsal_result';
  executionId: string;
  outcome: InventoryEmailRehearsalOutcome;
  sendCalls: 0 | 1;
  cleanup: InventoryEmailRehearsalCleanup;
  safeCode?: InventoryEmailRehearsalSafeCode;
  cleanupCode?: 'EMAIL_SMTP_CLOSE_FAILED';
}

export interface InventoryEmailRehearsalDependencies {
  loadConfig: (env: Record<string, string | undefined>) => InventoryEmailAlertConfig;
  createTransport: (config: InventoryEmailAlertConfig) => InventoryEmailTransport;
  now: () => Date;
  writeLine: (line: string) => void;
}

export function buildSyntheticInventoryEmailRehearsalEvent(executionId: string, occurredAt: Date): OutboxEvent {
  const organizationId = REHEARSAL_ORGANIZATION_ID;
  const alertEventId = `rehearsal-${executionId}`;
  return {
    id: `inventory-email-rehearsal-${executionId}`,
    topic: 'inventory.lifecycle.alert.opened',
    organizationId,
    payload: {
      alertEventId,
      alertType: 'NON_PRODUCTION_EMAIL_REHEARSAL',
      incidentId: 'synthetic-email-rehearsal',
      occurredAt: occurredAt.toISOString(),
      organizationId,
      requestId: executionId,
      runId: null,
      severity: 'WARNING',
      transition: 'OPENED',
      workerRunId: executionId,
    },
  };
}

export async function runInventoryEmailAlertRehearsal(
  env: Record<string, string | undefined> = process.env,
  dependencies: InventoryEmailRehearsalDependencies = defaultDependencies(),
): Promise<InventoryEmailRehearsalExecution> {
  const executionId = env.INVENTORY_EMAIL_REHEARSAL_EXECUTION_ID ?? '';
  const outputExecutionId = safeExecutionId(executionId);
  const blocked = (safeCode: InventoryEmailRehearsalSafeCode): InventoryEmailRehearsalExecution => ({
    type: 'inventory_email_rehearsal_result',
    executionId: outputExecutionId,
    outcome: 'BLOCKED_NO_SEND',
    sendCalls: 0,
    cleanup: 'NOT_CREATED',
    safeCode,
  });

  if (env.NODE_ENV !== 'development' && env.NODE_ENV !== 'test' && env.NODE_ENV !== 'staging') return blocked('EMAIL_REHEARSAL_NON_PRODUCTION_REQUIRED');
  if (env.INVENTORY_EMAIL_REHEARSAL_CONFIRM !== REHEARSAL_CONFIRMATION) return blocked('EMAIL_REHEARSAL_CONFIRMATION_REQUIRED');
  if (!EXECUTION_ID_PATTERN.test(executionId)) return blocked('EMAIL_REHEARSAL_EXECUTION_ID_INVALID');

  let config: InventoryEmailAlertConfig;
  try {
    config = dependencies.loadConfig(env);
  } catch {
    return blocked('EMAIL_REHEARSAL_CONFIG_INVALID');
  }

  let transport: InventoryEmailTransport;
  try {
    transport = dependencies.createTransport(config);
  } catch {
    return blocked('EMAIL_REHEARSAL_TRANSPORT_INIT_FAILED');
  }

  const oneShotTransport = new OneShotInventoryEmailTransport(transport);
  const sink = new EmailInventoryLifecycleAlertSink(config, oneShotTransport);
  let outcome: InventoryEmailRehearsalOutcome = 'BLOCKED_NO_SEND';
  let safeCode: InventoryEmailRehearsalSafeCode | undefined;
  let cleanup: InventoryEmailRehearsalCleanup = 'SUCCEEDED';
  let cleanupCode: 'EMAIL_SMTP_CLOSE_FAILED' | undefined;

  try {
    await sink.deliver(buildSyntheticInventoryEmailRehearsalEvent(executionId, dependencies.now()));
    outcome = 'SEND_ACCEPTED_AWAITING_RECIPIENT_CONFIRMATION';
  } catch (error) {
    if (oneShotTransport.sendCalls === 0) {
      outcome = 'BLOCKED_NO_SEND';
      safeCode = 'EMAIL_REHEARSAL_PRE_SEND_FAILED';
    } else {
      const normalized = normalizeInventoryEmailError(error);
      safeCode = normalized.safeCode;
      outcome = isPermanentSendFailure(normalized.safeCode) ? 'SEND_REJECTED_NO_RETRY' : 'UNKNOWN_NO_RETRY';
    }
  } finally {
    try {
      await sink.close();
    } catch {
      cleanup = 'FAILED';
      cleanupCode = 'EMAIL_SMTP_CLOSE_FAILED';
    }
  }

  return {
    type: 'inventory_email_rehearsal_result',
    executionId,
    outcome,
    sendCalls: oneShotTransport.sendCalls,
    cleanup,
    ...(safeCode === undefined ? {} : { safeCode }),
    ...(cleanupCode === undefined ? {} : { cleanupCode }),
  };
}

export async function runInventoryEmailAlertRehearsalCli(
  env: Record<string, string | undefined> = process.env,
  dependencies: InventoryEmailRehearsalDependencies = defaultDependencies(),
): Promise<number> {
  let result: InventoryEmailRehearsalExecution;
  try {
    result = await runInventoryEmailAlertRehearsal(env, dependencies);
  } catch {
    result = {
      type: 'inventory_email_rehearsal_result',
      executionId: safeExecutionId(env.INVENTORY_EMAIL_REHEARSAL_EXECUTION_ID),
      outcome: 'BLOCKED_NO_SEND',
      sendCalls: 0,
      cleanup: 'NOT_CREATED',
      safeCode: 'EMAIL_REHEARSAL_PRE_SEND_FAILED',
    };
  }
  dependencies.writeLine(JSON.stringify(result));
  return exitCodeFor(result);
}

function safeExecutionId(value: string | undefined): string {
  const executionId = value ?? '';
  return EXECUTION_ID_PATTERN.test(executionId) ? executionId : '';
}

function defaultDependencies(): InventoryEmailRehearsalDependencies {
  return {
    loadConfig: loadInventoryEmailAlertConfig,
    createTransport: createNodemailerInventoryEmailTransport,
    now: () => new Date(),
    writeLine: (line) => process.stdout.write(`${line}\n`),
  };
}

function isPermanentSendFailure(safeCode: InventoryEmailSafeErrorCode): boolean {
  return safeCode === 'EMAIL_SMTP_AUTH_OR_CONFIG_FAILED' || safeCode === 'EMAIL_SMTP_TLS_FAILED' || safeCode === 'EMAIL_SMTP_PERMANENT_REJECTION';
}

function exitCodeFor(result: InventoryEmailRehearsalExecution): number {
  if (result.cleanup === 'FAILED') return 30;
  if (result.outcome === 'SEND_ACCEPTED_AWAITING_RECIPIENT_CONFIRMATION') return 0;
  if (result.outcome === 'BLOCKED_NO_SEND') return 10;
  if (result.outcome === 'SEND_REJECTED_NO_RETRY') return 20;
  return 21;
}

class OneShotInventoryEmailTransport implements InventoryEmailTransport {
  sendCalls: 0 | 1 = 0;

  constructor(private readonly delegate: InventoryEmailTransport) {}

  async send(message: Parameters<InventoryEmailTransport['send']>[0]): ReturnType<InventoryEmailTransport['send']> {
    if (this.sendCalls === 1) throw new Error('EMAIL_REHEARSAL_SEND_ALREADY_ATTEMPTED');
    this.sendCalls = 1;
    return this.delegate.send(message);
  }

  async verify(): Promise<void> {
    return this.delegate.verify();
  }

  async close(): Promise<void> {
    return this.delegate.close();
  }
}

if (process.argv[1] !== undefined && fileURLToPath(import.meta.url) === process.argv[1]) {
  const exitCode = await runInventoryEmailAlertRehearsalCli();
  process.exitCode = exitCode;
}
