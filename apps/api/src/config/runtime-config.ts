import { closeSync, constants, fstatSync, lstatSync, openSync, readFileSync } from 'node:fs';

export type RuntimeEnvironment = 'development' | 'test' | 'staging' | 'production';
export type InventoryEmailTlsMode = 'IMPLICIT_TLS' | 'STARTTLS_REQUIRED';
export type InventoryEmailAuthMethod = 'AUTO' | 'PLAIN' | 'LOGIN';

export interface InventoryEmailAlertConfig {
  routeName: string;
  fromName: string;
  messageIdDomain: string;
  smtpHost: string;
  smtpPort: number;
  tlsMode: InventoryEmailTlsMode;
  authMethod: InventoryEmailAuthMethod;
  tlsServername?: string;
  secretFile: string;
  smtpUsername: string;
  smtpSecret: string;
  fromAddress: string;
  toAddress: string;
}

export interface RuntimeConfig {
  nodeEnv: RuntimeEnvironment;
  databaseUrl: string;
  sessionSecret: string;
  v2CursorSecret?: string;
  inventoryLifecycleAlertSink?: 'CONTROLLED' | 'EMAIL';
  inventoryEmailAlert?: InventoryEmailAlertConfig;
}

export function loadRuntimeConfig(env: Record<string, string | undefined> = process.env): RuntimeConfig {
  const nodeEnv = env.NODE_ENV;
  if (!isRuntimeEnvironment(nodeEnv)) throw new Error('NODE_ENV must be one of development, test, staging, production.');
  const databaseUrl = env.DATABASE_URL;
  if (databaseUrl === undefined || databaseUrl.length === 0) throw new Error('DATABASE_URL is required.');
  const sessionSecret = env.SESSION_SECRET;
  if (sessionSecret === undefined || sessionSecret.length < 32) throw new Error('SESSION_SECRET must be at least 32 characters.');
  const v2CursorSecret = optionalPublic(env, 'V2_CURSOR_SECRET');
  if (v2CursorSecret !== undefined && v2CursorSecret.length < 32) throw new Error('V2_CURSOR_SECRET must be at least 32 characters.');
  const inventoryLifecycleAlertSink = env.INVENTORY_LIFECYCLE_ALERT_SINK;
  if (inventoryLifecycleAlertSink !== undefined && inventoryLifecycleAlertSink !== 'CONTROLLED' && inventoryLifecycleAlertSink !== 'EMAIL') throw new Error('INVENTORY_LIFECYCLE_ALERT_SINK must be CONTROLLED or EMAIL when configured.');
  if (inventoryLifecycleAlertSink === 'CONTROLLED' && (nodeEnv === 'staging' || nodeEnv === 'production')) throw new Error('CONTROLLED inventory lifecycle alert sink is disabled outside development and test.');
  const emailVariablesPresent = emailConfigVariables.some((name) => env[name] !== undefined);
  if (inventoryLifecycleAlertSink !== 'EMAIL' && emailVariablesPresent) throw new Error('Email alert configuration requires INVENTORY_LIFECYCLE_ALERT_SINK=EMAIL.');
  if (inventoryLifecycleAlertSink === 'EMAIL') {
    const inventoryEmailAlert = loadInventoryEmailAlertConfig(env);
    return { nodeEnv, databaseUrl, sessionSecret, ...(v2CursorSecret === undefined ? {} : { v2CursorSecret }), inventoryLifecycleAlertSink, inventoryEmailAlert };
  }
  return { nodeEnv, databaseUrl, sessionSecret, ...(v2CursorSecret === undefined ? {} : { v2CursorSecret }), ...(inventoryLifecycleAlertSink === undefined ? {} : { inventoryLifecycleAlertSink }) };
}

const emailConfigVariables = [
  'INVENTORY_LIFECYCLE_ALERT_EMAIL_ROUTE_NAME',
  'INVENTORY_LIFECYCLE_ALERT_EMAIL_FROM_NAME',
  'INVENTORY_LIFECYCLE_ALERT_EMAIL_MESSAGE_ID_DOMAIN',
  'INVENTORY_LIFECYCLE_ALERT_SMTP_HOST',
  'INVENTORY_LIFECYCLE_ALERT_SMTP_PORT',
  'INVENTORY_LIFECYCLE_ALERT_SMTP_TLS_MODE',
  'INVENTORY_LIFECYCLE_ALERT_SMTP_AUTH_METHOD',
  'INVENTORY_LIFECYCLE_ALERT_SMTP_TLS_SERVERNAME',
  'INVENTORY_LIFECYCLE_ALERT_EMAIL_SECRET_FILE',
] as const;

export function loadInventoryEmailAlertConfig(env: Record<string, string | undefined> = process.env): InventoryEmailAlertConfig {
  if (env.INVENTORY_LIFECYCLE_ALERT_SINK !== 'EMAIL') throw new Error('Email alert configuration requires INVENTORY_LIFECYCLE_ALERT_SINK=EMAIL.');
  const routeName = requiredPublic(env, 'INVENTORY_LIFECYCLE_ALERT_EMAIL_ROUTE_NAME');
  const fromName = requiredPublic(env, 'INVENTORY_LIFECYCLE_ALERT_EMAIL_FROM_NAME');
  const messageIdDomain = requiredPublic(env, 'INVENTORY_LIFECYCLE_ALERT_EMAIL_MESSAGE_ID_DOMAIN');
  const smtpHost = requiredPublic(env, 'INVENTORY_LIFECYCLE_ALERT_SMTP_HOST');
  const secretFile = requiredPublic(env, 'INVENTORY_LIFECYCLE_ALERT_EMAIL_SECRET_FILE');
  const portValue = requiredPublic(env, 'INVENTORY_LIFECYCLE_ALERT_SMTP_PORT');
  const smtpPort = Number(portValue);
  if (!/^\d+$/.test(portValue) || !Number.isInteger(smtpPort) || smtpPort < 1 || smtpPort > 65535) throw new Error('INVENTORY_LIFECYCLE_ALERT_SMTP_PORT must be a decimal port between 1 and 65535.');
  const tlsMode = requiredPublic(env, 'INVENTORY_LIFECYCLE_ALERT_SMTP_TLS_MODE');
  if (tlsMode !== 'IMPLICIT_TLS' && tlsMode !== 'STARTTLS_REQUIRED') throw new Error('INVENTORY_LIFECYCLE_ALERT_SMTP_TLS_MODE is invalid.');
  const authMethod = requiredPublic(env, 'INVENTORY_LIFECYCLE_ALERT_SMTP_AUTH_METHOD');
  if (authMethod !== 'AUTO' && authMethod !== 'PLAIN' && authMethod !== 'LOGIN') throw new Error('INVENTORY_LIFECYCLE_ALERT_SMTP_AUTH_METHOD is invalid.');
  if (tlsMode === 'IMPLICIT_TLS' && smtpPort === 587) throw new Error('IMPLICIT_TLS must not use the STARTTLS default port.');
  if (tlsMode === 'STARTTLS_REQUIRED' && smtpPort === 465) throw new Error('STARTTLS_REQUIRED must not use the implicit TLS default port.');
  const tlsServername = optionalPublic(env, 'INVENTORY_LIFECYCLE_ALERT_SMTP_TLS_SERVERNAME');
  if (isIpAddress(smtpHost) && tlsServername === undefined) throw new Error('SMTP TLS servername is required when SMTP host is an IP address.');
  if (!/^[A-Za-z0-9.-]{1,253}$/.test(messageIdDomain) || messageIdDomain.startsWith('.') || messageIdDomain.endsWith('.') || messageIdDomain.includes('..')) throw new Error('INVENTORY_LIFECYCLE_ALERT_EMAIL_MESSAGE_ID_DOMAIN is invalid.');
  if (smtpHost.includes('://') || smtpHost.includes('/') || smtpHost.includes('@')) throw new Error('INVENTORY_LIFECYCLE_ALERT_SMTP_HOST must be a host, not a URL or credential string.');
  const secret = readInventoryEmailSecret(secretFile);
  return { routeName, fromName, messageIdDomain, smtpHost, smtpPort, tlsMode, authMethod, ...(tlsServername === undefined ? {} : { tlsServername }), secretFile, ...secret };
}

function requiredPublic(env: Record<string, string | undefined>, name: string): string {
  const value = env[name]?.trim();
  if (value === undefined || value.length === 0) throw new Error(`${name} is required.`);
  if (/[\r\n\0]/u.test(value)) throw new Error(`${name} contains an unsafe control character.`);
  return value;
}

function optionalPublic(env: Record<string, string | undefined>, name: string): string | undefined {
  if (env[name] === undefined) return undefined;
  return requiredPublic(env, name);
}

function readInventoryEmailSecret(secretFile: string): Pick<InventoryEmailAlertConfig, 'smtpUsername' | 'smtpSecret' | 'fromAddress' | 'toAddress'> {
  if (!secretFile.startsWith('/') || secretFile.length > 4096) throw new Error('INVENTORY_LIFECYCLE_ALERT_EMAIL_SECRET_FILE must be an absolute path.');
  let descriptor: number | undefined;
  try {
    const link = lstatSync(secretFile);
    const noFollow = constants.O_NOFOLLOW ?? 0;
    descriptor = openSync(secretFile, constants.O_RDONLY | noFollow);
    const stat = fstatSync(descriptor);
    if (!stat.isFile() || stat.dev !== link.dev || stat.ino !== link.ino) throw new Error('Secret file must be a stable regular file.');
    const mode = stat.mode & 0o777;
    if (mode !== 0o400 && mode !== 0o600) throw new Error('Secret file permissions must be 0400 or 0600.');
    const uid = typeof process.getuid === 'function' ? process.getuid() : stat.uid;
    if (stat.uid !== 0 && stat.uid !== uid) throw new Error('Secret file owner is not trusted.');
    if (stat.size > 16 * 1024) throw new Error('Secret file is too large.');
    const text = readFileSync(descriptor, 'utf8');
    if (hasDuplicateJsonKeys(text)) throw new Error('Secret file contains unsafe or duplicate fields.');
    const parsed: unknown = JSON.parse(text);
    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('Secret file must contain a JSON object.');
    const record = parsed as Record<string, unknown>;
    const expected = ['fromAddress', 'schemaVersion', 'smtpSecret', 'smtpUsername', 'toAddress'];
    if (Object.keys(record).sort().join(',') !== expected.join(',')) throw new Error('Secret file schema is invalid.');
    if (record.schemaVersion !== 1) throw new Error('Secret file schemaVersion is invalid.');
    const values = {
      smtpUsername: smtpUsernameValue(record.smtpUsername),
      smtpSecret: secretValue(record.smtpSecret, 'smtpSecret'),
      fromAddress: mailboxValue(record.fromAddress, 'fromAddress'),
      toAddress: mailboxValue(record.toAddress, 'toAddress'),
    };
    return values;
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('Secret file')) throw error;
    throw new Error('Inventory email secret file is unreadable or invalid.');
  } finally {
    if (descriptor !== undefined) closeSync(descriptor);
  }
}

function secretValue(value: unknown, name: string): string {
  if (typeof value !== 'string') throw new Error(`Secret file ${name} is invalid.`);
  if (value.length === 0 || /[\r\n\0]/u.test(value)) throw new Error(`Secret file ${name} is invalid.`);
  return value;
}

function smtpUsernameValue(value: unknown): string {
  const username = secretValue(value, 'smtpUsername');
  if (username !== username.trim()) throw new Error('Secret file smtpUsername is invalid.');
  return username;
}

function mailboxValue(value: unknown, name: string): string {
  const mailbox = secretValue(value, name);
  if (mailbox.includes(',') || mailbox.includes(';') || mailbox.includes('<') || mailbox.includes('>') || !/^[^@\s]+@[^@\s]+$/u.test(mailbox)) throw new Error(`Secret file ${name} is invalid.`);
  return mailbox;
}

function isIpAddress(value: string): boolean {
  return /^\d{1,3}(?:\.\d{1,3}){3}$/u.test(value) || value.includes(':');
}

function hasDuplicateJsonKeys(text: string): boolean {
  const stack: Array<Set<string> | null> = [];
  let inString = false;
  let escaped = false;
  for (let index = 0; index < text.length; index += 1) {
    const character = text[index]!;
    if (inString) {
      if (escaped) { escaped = false; continue; }
      if (character === '\\') { escaped = true; continue; }
      if (character === '"') { inString = false; continue; }
      continue;
    }
    if (character === '"') {
      inString = true;
      let cursor = index + 1;
      let localEscaped = false;
      while (cursor < text.length) {
        const next = text[cursor]!;
        if (localEscaped) { localEscaped = false; cursor += 1; continue; }
        if (next === '\\') { localEscaped = true; cursor += 1; continue; }
        if (next === '"') break;
        cursor += 1;
      }
      let after = cursor + 1;
      while (/\s/u.test(text[after] ?? '')) after += 1;
      if (text[after] === ':' && stack.at(-1) !== null && stack.at(-1) !== undefined) {
        const keys = stack.at(-1)!;
        let key: unknown;
        try {
          key = JSON.parse(text.slice(index, cursor + 1));
        } catch {
          return true;
        }
        if (typeof key !== 'string') return true;
        if (keys.has(key)) return true;
        keys.add(key);
      }
      index = cursor;
      inString = false;
      continue;
    }
    if (character === '{') stack.push(new Set());
    else if (character === '}') stack.pop();
    else if (character === '[') stack.push(null);
    else if (character === ']') stack.pop();
  }
  return false;
}

function isRuntimeEnvironment(value: string | undefined): value is RuntimeEnvironment {
  return value === 'development' || value === 'test' || value === 'staging' || value === 'production';
}
