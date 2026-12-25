// Chạy mã của web với máy chủ thật và Postgres thật (finweave-backend/tests/web-server.ts), để bắt lỗi mà test giả lập không thấy.
// Máy không có Postgres (CI không đặt FINWEAVE_PG_ADMIN_URL) thì `canRun` là false và các ca này được bỏ qua.
import { fork, type ChildProcess } from 'node:child_process';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { vi } from 'vitest';
import type { Store } from '../src/domain/model';

const backend = resolve('../finweave-backend');
export const canRun = existsSync(resolve(backend, 'node_modules/pg')) && (Boolean(process.env.FINWEAVE_PG_ADMIN_URL) || (process.platform === 'win32' && existsSync(resolve(backend, 'node_modules/@embedded-postgres/windows-x64'))));

export async function startRealServer() {
  const server: ChildProcess = fork(resolve(backend, 'tests/web-server.ts'), { cwd: backend, silent: true, execArgv: [] });
  let log = '';
  server.stderr?.on('data', (chunk) => { log += chunk; });
  const ready = await new Promise<{ base: string; origin: string; cookie: string }>((ok, bad) => {
    server.on('exit', (code) => bad(Error('Máy chủ thử dừng sớm (' + code + '): ' + log.slice(-2000))));
    server.on('message', (m: any) => { if (m.ready) ok(m.ready); });
  });
  // Bộ nhớ trình duyệt giả, để thấy web có cất dữ liệu ở đó không.
  const browserStorage = new Map<string, string>();
  vi.resetModules();
  vi.stubEnv('VITE_DATA_MODE', 'backend');
  vi.stubEnv('VITE_API_URL', ready.base);
  vi.stubGlobal('window', { dispatchEvent: () => true, addEventListener: () => {} });
  vi.stubGlobal('document', { cookie: ready.cookie });
  vi.stubGlobal('localStorage', { getItem: (k: string) => browserStorage.get(k) ?? null, setItem: (k: string, v: string) => void browserStorage.set(k, v), removeItem: (k: string) => void browserStorage.delete(k) });
  const send = globalThis.fetch;
  // Trình duyệt tự gắn cookie và Origin; Node thì không.
  vi.stubGlobal('fetch', (url: string, init: RequestInit) => send(url, { ...init, headers: { ...(init.headers as Record<string, string>), cookie: ready.cookie, origin: ready.origin } }));
  const transport = await import('../src/services/real-transport');
  const web = await import('../src/services/presentation');
  const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' });
  const tracking = today.slice(0, 7) + '-01';

  async function openWorkspace(key: string) {
    const created = await transport.realCall('createWorkspace', { trackingStart: tracking, currency: 'VND', timezone: 'Asia/Ho_Chi_Minh' }, { workspaceId: null, mutation: transport.requestOptions(key, null) });
    transport.selectWorkspace(created.data.id);
    return created.data.id as string;
  }
  /** Như người dùng bấm: xem tác động rồi xác nhận, sau đó đọc lại sổ. */
  async function act(kind: string, data: Record<string, string>): Promise<Store> {
    const store = await web.readPresentation();
    const command = { kind, data, version: store.version, key: crypto.randomUUID() };
    await web.previewAction(command, store);
    await web.executeAction(command, store);
    web.settleAction(command.key);
    return web.readPresentation();
  }
  const balance = async (id: string) => (await transport.realCall('getAccount', { id })).data.balance.value.value as string;
  async function stop() {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.resetModules();
    if (server.exitCode !== null) return;
    const stopped = new Promise((done) => server.once('exit', done));
    server.send({ kind: 'stop' });
    await stopped;
  }
  return { transport, web, today, tracking, browserStorage, openWorkspace, act, balance, stop };
}
