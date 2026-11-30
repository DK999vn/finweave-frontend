/**
 * P1-14 (nfr-operations §6.3, deploy-infrastructure §8 và mục "Nhịp mỗi giờ"): Worker cron của finweave-edge-gateway.
 * - Mỗi giờ (`0 * * * *`): POST /internal/tick của backend user và ops (ID token + X-FW-Edge-Auth + CRON_SECRET),
 *   để DB ngủ được mà việc định kỳ vẫn chạy (P1-03).
 * - Mỗi 5 phút (`*\/5 * * * *`): GET /health của Pages và backend (không chạm DB). Lỗi 2 lần liên tiếp thì gửi
 *   email `[P1]` một lần, kèm link runbook; hồi phục thì gửi email báo đã ổn. Tick lỗi 2 giờ liền thì `[P2]`.
 * Trạng thái lỗi liên tiếp lưu trong D1 (bảng fw_uptime) vì mỗi lần cron chạy có thể là một isolate mới.
 */
import { applyEdgeAuth, type EdgeAuthEnv } from './edge-upstream';

export const TICK_CRON = '0 * * * *';
export const UPTIME_CRON = '*/5 * * * *';
export const FAILURES_BEFORE_ALERT = 2;
const CHECK_TIMEOUT_MS = 10_000;
const TICK_TIMEOUT_MS = 130_000;
const RUNBOOK_BASE = 'https://github.com/DK999vn/finweave-frontend/blob/main/docs/operations/runbooks/';

interface D1Statement {
  bind(...values: unknown[]): D1Statement;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  run(): Promise<unknown>;
}
export interface CronD1 {
  prepare(query: string): D1Statement;
}

export interface CronEnv extends EdgeAuthEnv {
  ALLOWED_ORIGIN?: string;
  UPSTREAM_BACKEND_URL?: string;
  UPSTREAM_OPS_BACKEND_URL?: string;
  CRON_SECRET?: string;
  /** Email cảnh báo qua Resend (backend cũng dùng Resend). Thiếu thì chỉ ghi log lỗi. */
  RESEND_API_KEY?: string;
  ALERT_EMAIL_TO?: string;
  ALERT_EMAIL_FROM?: string;
  FINWEAVE_D1?: CronD1;
}

export interface CheckState { failures: number; alerted: boolean }
export interface UptimeStore {
  get(target: string): Promise<CheckState>;
  set(target: string, state: CheckState): Promise<void>;
}

export function d1Store(db: CronD1): UptimeStore {
  let ready: Promise<unknown> | null = null;
  const init = () => (ready ??= db.prepare(
    'CREATE TABLE IF NOT EXISTS fw_uptime (target TEXT PRIMARY KEY, failures INTEGER NOT NULL, alerted INTEGER NOT NULL, updated_at TEXT NOT NULL)',
  ).run());
  return {
    async get(target) {
      await init();
      const row = await db.prepare('SELECT failures, alerted FROM fw_uptime WHERE target = ?').bind(target).first<{ failures: number; alerted: number }>();
      return { failures: Number(row?.failures ?? 0), alerted: Boolean(row?.alerted) };
    },
    async set(target, state) {
      await init();
      await db.prepare(
        'INSERT INTO fw_uptime (target, failures, alerted, updated_at) VALUES (?, ?, ?, ?) ' +
        'ON CONFLICT(target) DO UPDATE SET failures = excluded.failures, alerted = excluded.alerted, updated_at = excluded.updated_at',
      ).bind(target, state.failures, state.alerted ? 1 : 0, new Date().toISOString()).run();
    },
  };
}

export function memoryStore(): UptimeStore {
  const map = new Map<string, CheckState>();
  return {
    async get(target) { return map.get(target) ?? { failures: 0, alerted: false }; },
    async set(target, state) { map.set(target, state); },
  };
}

export interface Alert { severity: 'P1' | 'P2'; subject: string; text: string }

export async function sendAlert(env: CronEnv, alert: Alert, fetcher: typeof fetch = fetch): Promise<boolean> {
  const line = JSON.stringify({ alert: alert.severity, subject: alert.subject });
  if (!env.RESEND_API_KEY || !env.ALERT_EMAIL_TO) {
    console.error(line + ' (RESEND_API_KEY/ALERT_EMAIL_TO chưa đặt, không gửi được email)');
    return false;
  }
  const res = await fetcher('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: env.ALERT_EMAIL_FROM || 'FinWeave Alerts <onboarding@resend.dev>',
      to: [env.ALERT_EMAIL_TO],
      subject: `[${alert.severity}] ${alert.subject}`,
      text: alert.text,
    }),
  }).catch(() => null);
  if (!res?.ok) console.error(line + ' (gửi email thất bại)');
  return Boolean(res?.ok);
}

interface Target { name: string; url: string; edgeAuth: boolean }

export function uptimeTargets(env: CronEnv): Target[] {
  const out: Target[] = [];
  if (env.ALLOWED_ORIGIN) out.push({ name: 'pages', url: new URL('/health', env.ALLOWED_ORIGIN).toString(), edgeAuth: false });
  if (env.UPSTREAM_BACKEND_URL) out.push({ name: 'backend-user', url: new URL('/health', env.UPSTREAM_BACKEND_URL).toString(), edgeAuth: true });
  if (env.UPSTREAM_OPS_BACKEND_URL) out.push({ name: 'backend-ops', url: new URL('/health', env.UPSTREAM_OPS_BACKEND_URL).toString(), edgeAuth: true });
  return out;
}

/** Ghi nhận một lần kiểm; trả về cảnh báo cần gửi (nếu có). */
export async function recordResult(
  store: UptimeStore, key: string, ok: boolean, describe: { severity: 'P1' | 'P2'; down: string; up: string; runbook: string; detail: string },
): Promise<Alert | null> {
  const prev = await store.get(key);
  if (ok) {
    await store.set(key, { failures: 0, alerted: false });
    return prev.alerted ? { severity: describe.severity, subject: describe.up, text: `${describe.up}\n${describe.detail}` } : null;
  }
  const failures = prev.failures + 1;
  const shouldAlert = failures >= FAILURES_BEFORE_ALERT && !prev.alerted;
  await store.set(key, { failures, alerted: prev.alerted || shouldAlert });
  return shouldAlert
    ? { severity: describe.severity, subject: describe.down, text: `${describe.down}\nLỗi ${failures} lần liên tiếp. ${describe.detail}\nRunbook: ${RUNBOOK_BASE}${describe.runbook}` }
    : null;
}

async function edgeRequest(env: CronEnv, url: string, init: RequestInit, edgeAuth: boolean, fetcher: typeof fetch, timeoutMs: number) {
  const headers = new Headers(init.headers);
  if (edgeAuth) await applyEdgeAuth(headers, env, url, null, { fetcher });
  return fetcher(url, { ...init, headers, signal: AbortSignal.timeout(timeoutMs) });
}

export async function runUptimeChecks(env: CronEnv, store: UptimeStore, fetcher: typeof fetch = fetch): Promise<Alert[]> {
  const alerts: Alert[] = [];
  for (const t of uptimeTargets(env)) {
    let ok = false;
    let detail = '';
    try {
      const res = await edgeRequest(env, t.url, { method: 'GET' }, t.edgeAuth, fetcher, CHECK_TIMEOUT_MS);
      ok = res.ok;
      detail = `GET ${t.url} -> HTTP ${res.status}`;
      await res.body?.cancel();
    } catch (e) {
      detail = `GET ${t.url} -> ${e instanceof Error ? e.message : 'lỗi mạng'}`;
    }
    const alert = await recordResult(store, `uptime:${t.name}`, ok, {
      severity: 'P1', down: `${t.name} không phản hồi /health`, up: `${t.name} đã phản hồi lại`, runbook: 'uptime-health-down.md', detail,
    });
    if (alert) alerts.push(alert);
  }
  return alerts;
}

export async function runTicks(env: CronEnv, store: UptimeStore, fetcher: typeof fetch = fetch): Promise<Alert[]> {
  const alerts: Alert[] = [];
  if (!env.CRON_SECRET) {
    console.error(JSON.stringify({ alert: 'P2', subject: 'CRON_SECRET chưa đặt, không gọi /internal/tick' }));
    return alerts;
  }
  const backends = [['user', env.UPSTREAM_BACKEND_URL], ['ops', env.UPSTREAM_OPS_BACKEND_URL]] as const;
  for (const [name, base] of backends) {
    if (!base) continue;
    const url = new URL('/internal/tick', base).toString();
    let ok = false;
    let detail = '';
    try {
      const res = await edgeRequest(env, url, { method: 'POST', headers: { 'x-fw-cron-secret': env.CRON_SECRET } }, true, fetcher, TICK_TIMEOUT_MS);
      ok = res.ok;
      detail = `POST ${url} -> HTTP ${res.status}`;
      await res.body?.cancel();
    } catch (e) {
      detail = `POST ${url} -> ${e instanceof Error ? e.message : 'lỗi mạng'}`;
    }
    const alert = await recordResult(store, `tick:${name}`, ok, {
      severity: 'P2', down: `/internal/tick của backend ${name} lỗi`, up: `/internal/tick của backend ${name} chạy lại bình thường`, runbook: 'internal-tick-failing.md', detail,
    });
    if (alert) alerts.push(alert);
  }
  return alerts;
}

export async function handleScheduled(cron: string, env: CronEnv, fetcher: typeof fetch = fetch, store?: UptimeStore): Promise<Alert[]> {
  const s = store ?? (env.FINWEAVE_D1 ? d1Store(env.FINWEAVE_D1) : memoryStore());
  const alerts = cron === TICK_CRON ? await runTicks(env, s, fetcher) : await runUptimeChecks(env, s, fetcher);
  for (const alert of alerts) await sendAlert(env, alert, fetcher);
  return alerts;
}
