import nodemailer from 'nodemailer';
import type { SMTPPoolOptions, Transporter } from 'nodemailer';
import type { InventoryEmailAlertConfig } from '../../api/src/config/runtime-config.js';
import type { OutboxEvent } from './worker.js';
import type { InventoryLifecycleAlertSink } from './inventory-lifecycle-alert-processor.js';

export type { InventoryEmailAlertConfig } from '../../api/src/config/runtime-config.js';

export interface InventoryEmailMessage {
  from: { name: string; address: string };
  to: string;
  subject: string;
  text: string;
  messageId: string;
  headers: { 'X-Autoflow-Alert-Event-Id': string };
}

export interface InventoryEmailSendResult {
  accepted: readonly string[];
  rejected: readonly string[];
}

export interface InventoryEmailTransport {
  send(message: InventoryEmailMessage): Promise<InventoryEmailSendResult>;
  verify(): Promise<void>;
  close(): Promise<void>;
}

export type InventoryEmailSafeErrorCode =
  | 'EMAIL_SMTP_AUTH_OR_CONFIG_FAILED'
  | 'EMAIL_SMTP_TLS_FAILED'
  | 'EMAIL_SMTP_PERMANENT_REJECTION'
  | 'EMAIL_SMTP_TRANSIENT_FAILURE'
  | 'EMAIL_SMTP_UNKNOWN_FAILURE';

export class InventoryEmailTransportError extends Error {
  constructor(readonly safeCode: InventoryEmailSafeErrorCode) {
    super(safeCode);
    this.name = safeCode;
  }
}

export class InventoryEmailPermanentError extends InventoryEmailTransportError {
  constructor() {
    super('EMAIL_SMTP_PERMANENT_REJECTION');
    this.name = 'EMAIL_SMTP_PERMANENT_REJECTION';
  }
}

export class EmailInventoryLifecycleAlertSink implements InventoryLifecycleAlertSink {
  constructor(private readonly config: InventoryEmailAlertConfig, private readonly transport: InventoryEmailTransport) {}

  async deliver(event: OutboxEvent): Promise<void> {
    const message = renderInventoryEmailAlert(event, this.config);
    let result: InventoryEmailSendResult;
    try {
      result = await this.transport.send(message);
    } catch (error) {
      throw normalizeInventoryEmailError(error);
    }
    const accepted = result.accepted.map((address) => address.trim());
    const rejected = result.rejected.map((address) => address.trim());
    if (!accepted.includes(this.config.toAddress) || rejected.length > 0) throw new InventoryEmailPermanentError();
  }

  async close(): Promise<void> {
    await this.transport.close();
  }
}

export function renderInventoryEmailAlert(event: OutboxEvent, config: InventoryEmailAlertConfig): InventoryEmailMessage {
  if (event.topic === 'InventoryLowStockCrossed' || event.topic === 'InventoryLowStockRecovered') return renderLowStock(event, config);
  if (event.topic === 'inventory.lifecycle.alert.opened' || event.topic === 'inventory.lifecycle.alert.reminder' || event.topic === 'inventory.lifecycle.alert.resolved') return renderLifecycle(event, config);
  throw new InventoryEmailTransportError('EMAIL_SMTP_UNKNOWN_FAILURE');
}

export function createNodemailerInventoryEmailTransport(config: InventoryEmailAlertConfig): InventoryEmailTransport {
  const transporter = nodemailer.createTransport(buildInventoryEmailSmtpOptions(config));
  return new NodemailerInventoryEmailTransport(transporter);
}

export function buildInventoryEmailSmtpOptions(config: InventoryEmailAlertConfig): SMTPPoolOptions {
  return {
    pool: true,
    host: config.smtpHost,
    port: config.smtpPort,
    secure: config.tlsMode === 'IMPLICIT_TLS',
    requireTLS: config.tlsMode === 'STARTTLS_REQUIRED',
    ignoreTLS: false,
    auth: { user: config.smtpUsername, pass: config.smtpSecret, ...(config.authMethod === 'AUTO' ? {} : { type: config.authMethod.toLowerCase() as 'plain' | 'login' }) },
    maxConnections: 1,
    maxMessages: 50,
    maxRequeues: 0,
    rateDelta: 60_000,
    rateLimit: 30,
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 30_000,
    dnsTimeout: 10_000,
    maxRecipients: 1,
    disableFileAccess: true,
    disableUrlAccess: true,
    tls: { rejectUnauthorized: true, ...(config.tlsServername === undefined ? {} : { servername: config.tlsServername }) },
  };
}

class NodemailerInventoryEmailTransport implements InventoryEmailTransport {
  constructor(private readonly transporter: Transporter) {}

  async send(message: InventoryEmailMessage): Promise<InventoryEmailSendResult> {
    const info = await this.transporter.sendMail({
      from: message.from,
      to: message.to,
      subject: message.subject,
      text: message.text,
      messageId: message.messageId,
      headers: message.headers,
    });
    return {
      accepted: (info.accepted ?? []).map((address) => String(address)),
      rejected: (info.rejected ?? []).map((address) => String(address)),
    };
  }

  async verify(): Promise<void> {
    await this.transporter.verify();
  }

  async close(): Promise<void> {
    this.transporter.close();
  }
}

function renderLowStock(event: OutboxEvent, config: InventoryEmailAlertConfig): InventoryEmailMessage {
  const payload = closedPayload(event.payload, ['actor', 'available', 'balanceId', 'locationId', 'skuId', 'state', 'threshold']);
  const balanceId = safeValue(payload.balanceId, 'balanceId');
  const skuId = safeValue(payload.skuId, 'skuId');
  const locationId = safeValue(payload.locationId, 'locationId');
  const available = safeValue(payload.available, 'available');
  const threshold = safeValue(payload.threshold, 'threshold');
  const state = safeValue(payload.state, 'state');
  const crossed = event.topic === 'InventoryLowStockCrossed';
  const eventId = safeValue(event.id, 'eventId');
  return makeMessage(config, crossed ? `[Autoflow][WARNING][${config.routeName}] Inventory low stock crossed` : `[Autoflow][RECOVERED][${config.routeName}] Inventory low stock recovered`, `<inventory-outbox-${eventId}@${config.messageIdDomain}>`, eventId, [
    `routeName: ${config.routeName}`,
    `eventKind: ${event.topic}`,
    `transition: ${crossed ? 'OPENED' : 'RESOLVED'}`,
    `severity: ${crossed ? 'WARNING' : 'RECOVERED'}`,
    `eventIdentity: ${eventId}`,
    `organizationId: ${safeValue(event.organizationId ?? payload.organizationId, 'organizationId')}`,
    `balanceId: ${balanceId}`,
    `skuId: ${skuId}`,
    `locationId: ${locationId}`,
    `available: ${available}`,
    `threshold: ${threshold}`,
    `state: ${state}`,
  ]);
}

function renderLifecycle(event: OutboxEvent, config: InventoryEmailAlertConfig): InventoryEmailMessage {
  const payload = closedPayload(event.payload, ['alertEventId', 'alertType', 'incidentId', 'occurredAt', 'organizationId', 'requestId', 'runId', 'severity', 'transition', 'workerRunId']);
  const transition = safeEnum(payload.transition, ['OPENED', 'REMINDER', 'RESOLVED'] as const);
  const severity = safeEnum(payload.severity, ['WARNING', 'ERROR', 'CRITICAL'] as const);
  const alertType = safeValue(payload.alertType, 'alertType');
  const alertEventId = safeValue(payload.alertEventId, 'alertEventId');
  const incidentId = safeValue(payload.incidentId, 'incidentId');
  const runId = payload.runId === null ? 'null' : safeValue(payload.runId, 'runId');
  const organizationId = safeValue(payload.organizationId ?? event.organizationId, 'organizationId');
  const workerRunId = safeValue(payload.workerRunId, 'workerRunId');
  const requestId = safeValue(payload.requestId, 'requestId');
  const occurredAt = safeValue(payload.occurredAt, 'occurredAt');
  const action = transition === 'OPENED' ? 'opened' : transition === 'REMINDER' ? 'still active' : 'resolved';
  const subjectSeverity = transition === 'RESOLVED' ? 'RECOVERED' : severity;
  return makeMessage(config, `[Autoflow][${subjectSeverity}][${config.routeName}] Inventory lifecycle ${alertType} ${action}`, `<inventory-lifecycle-${alertEventId}@${config.messageIdDomain}>`, alertEventId, [
    `routeName: ${config.routeName}`,
    `eventKind: ${event.topic}`,
    `transition: ${transition}`,
    `severity: ${severity}`,
    `eventIdentity: ${alertEventId}`,
    `organizationId: ${organizationId}`,
    `alertEventId: ${alertEventId}`,
    `incidentId: ${incidentId}`,
    `runId: ${runId}`,
    `alertType: ${alertType}`,
    `workerRunId: ${workerRunId}`,
    `requestId: ${requestId}`,
    `occurredAt: ${occurredAt}`,
  ]);
}

function makeMessage(config: InventoryEmailAlertConfig, subject: string, messageId: string, eventId: string, lines: readonly string[]): InventoryEmailMessage {
  if (/[\r\n\0]/u.test(subject) || /[\r\n\0]/u.test(messageId)) throw new InventoryEmailTransportError('EMAIL_SMTP_UNKNOWN_FAILURE');
  return { from: { name: config.fromName, address: config.fromAddress }, to: config.toAddress, subject, text: `${lines.join('\n')}\n`, messageId, headers: { 'X-Autoflow-Alert-Event-Id': eventId } };
}

function closedPayload(payload: Record<string, unknown>, allowed: readonly string[]): Record<string, unknown> {
  const allowedSet = new Set(allowed);
  for (const key of Object.keys(payload)) if (!allowedSet.has(key)) throw new InventoryEmailTransportError('EMAIL_SMTP_UNKNOWN_FAILURE');
  return payload;
}

function safeValue(value: unknown, field: string): string {
  void field;
  if (typeof value !== 'string' || value.length === 0 || /[\r\n\0@]/u.test(value)) throw new InventoryEmailTransportError('EMAIL_SMTP_UNKNOWN_FAILURE');
  return value;
}

function safeEnum<T extends string>(value: unknown, values: readonly T[]): T {
  if (typeof value !== 'string' || !values.includes(value as T)) throw new InventoryEmailTransportError('EMAIL_SMTP_UNKNOWN_FAILURE');
  return value as T;
}

function normalizeInventoryEmailError(error: unknown): InventoryEmailTransportError {
  if (error instanceof InventoryEmailTransportError) return error;
  const candidate = isErrorLike(error) ? error : {};
  const code = candidate.code;
  const responseCode = candidate.responseCode;
  if (code === 'EAUTH' || code === 'ENOAUTH' || responseCode === 530 || responseCode === 535) return new InventoryEmailTransportError('EMAIL_SMTP_AUTH_OR_CONFIG_FAILED');
  if (code === 'ETLS' || code === 'CERT_HAS_EXPIRED' || code === 'UNABLE_TO_VERIFY_LEAF_SIGNATURE' || code === 'ESOCKET' && candidate.requireTls === true) return new InventoryEmailTransportError('EMAIL_SMTP_TLS_FAILED');
  if (candidate.permanent === true || (typeof responseCode === 'number' && responseCode >= 500)) return new InventoryEmailTransportError('EMAIL_SMTP_PERMANENT_REJECTION');
  if (candidate.permanent === false || code === 'ETIMEDOUT' || code === 'ECONNRESET' || code === 'ECONNREFUSED' || code === 'ENOTFOUND' || (typeof responseCode === 'number' && responseCode >= 400)) return new InventoryEmailTransportError('EMAIL_SMTP_TRANSIENT_FAILURE');
  return new InventoryEmailTransportError('EMAIL_SMTP_UNKNOWN_FAILURE');
}

function isErrorLike(value: unknown): value is { code?: string; responseCode?: number; permanent?: boolean; requireTls?: boolean } {
  return typeof value === 'object' && value !== null;
}
