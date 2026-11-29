import { createHmac } from 'node:crypto';

export type LogLevel = 'info' | 'warn' | 'error';
export type CloudSeverity = 'INFO' | 'WARNING' | 'ERROR';
export type OperationClass = 'read' | 'write' | 'system';

export interface StructuredLogEntry {
  time: string;
  level: LogLevel;
  severity: CloudSeverity;
  requestId: string;
  operationId: string;
  op_class: OperationClass;
  profile: 'user' | 'ops';
  status: number;
  durationMs: number;
  workspaceHash: string | null;
}

const SAFE_ID_PATTERN = /^[A-Za-z0-9._-]{1,64}$/;
const SENSITIVE_KEY_PATTERN =
  /^(?:password|passwordconfirmation|token|accesstoken|refreshtoken|resettoken|previewtoken|secret|authorization|cookie|set-cookie|otp|code|databaseurl|opsbusinessdatabaseurl|pepper|replaykey|factorkey|apikey|apppassword|email|rawbody)$/i;

export function sanitizeRequestId(raw: unknown): string {
  if (typeof raw === 'string' && SAFE_ID_PATTERN.test(raw)) {
    return raw;
  }
  return 'none';
}

export function sanitizeOperationId(raw: unknown): string {
  if (typeof raw === 'string' && /^[A-Za-z0-9._/-]{1,80}$/.test(raw)) {
    return raw;
  }
  return 'http';
}

export function hashWorkspaceId(pepper: Buffer, workspaceId: string | null | undefined): string | null {
  const clean = typeof workspaceId === 'string' ? workspaceId.trim() : '';
  if (!clean) return null;
  return createHmac('sha256', pepper).update(clean).digest('hex').slice(0, 16);
}

export function classifyOperationClass(
  operationId: string,
  hasMutation: boolean,
  routeUrl?: string,
): OperationClass {
  if (
    routeUrl &&
    ['/health', '/ready', '/metrics', '/version', '/internal/tick'].some(
      prefix => routeUrl === prefix || routeUrl.startsWith(prefix + '?'),
    )
  ) {
    return 'system';
  }
  if (operationId.startsWith('http:') || operationId === 'http') {
    return 'system';
  }
  return hasMutation ? 'write' : 'read';
}

export function levelForStatus(status: number): { level: LogLevel; severity: CloudSeverity } {
  if (status >= 500) return { level: 'error', severity: 'ERROR' };
  if (status >= 400) return { level: 'warn', severity: 'WARNING' };
  return { level: 'info', severity: 'INFO' };
}

export function buildHttpLogEntry(params: {
  requestId: unknown;
  operationId: unknown;
  opClass: OperationClass;
  profile: 'user' | 'ops';
  status: number;
  durationMs: number;
  workspaceHash: string | null;
  now?: Date;
}): StructuredLogEntry {
  const { level, severity } = levelForStatus(params.status);
  return {
    time: (params.now ?? new Date()).toISOString(),
    level,
    severity,
    requestId: sanitizeRequestId(params.requestId),
    operationId: sanitizeOperationId(params.operationId),
    op_class: params.opClass,
    profile: params.profile,
    status: params.status,
    durationMs: Number.isFinite(params.durationMs) && params.durationMs >= 0 ? Math.round(params.durationMs) : 0,
    workspaceHash: params.workspaceHash,
  };
}

export function redactForLog<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map(item => redactForLog(item)) as unknown as T;
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEY_PATTERN.test(key)) {
        out[key] = '[REDACTED]';
      } else {
        out[key] = redactForLog(val);
      }
    }
    return out as T;
  }
  return value;
}

export function writeStdoutJson(
  entry: Record<string, unknown>,
  write: (line: string) => void = line => {
    process.stdout.write(line);
  },
): void {
  write(JSON.stringify(redactForLog(entry)) + '\n');
}
