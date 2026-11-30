// P1-11 (deploy-infrastructure §7.1, §9 luật 4-5): smoke sau khi deploy.
// - Trên URL tag của revision ứng viên (gọi thẳng Cloud Run): /health, /ready (có kiểm DB), /version đúng SHA.
//   Cloud Run IAM cần ID token (X-Serverless-Authorization), backend production cần X-FW-Edge-Auth (P1-10).
// - Qua gateway công khai (--public): /health đi qua Pages -> gateway -> backend, gateway tự gắn header.
// Dùng: node scripts/deploy-smoke.ts --base <url> [--expect-sha <sha>] [--public]
//   env: SMOKE_ID_TOKEN, SMOKE_EDGE_AUTH (không in ra log).
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export interface SmokeOptions {
  base: string;
  expectSha?: string;
  publicGateway?: boolean;
  idToken?: string;
  edgeAuth?: string;
  attempts?: number;
  delayMs?: number;
  fetcher?: typeof fetch;
}

export interface SmokeCheck { path: string; ok: boolean; status: number | null; detail: string }
export interface SmokeResult { ok: boolean; base: string; checks: SmokeCheck[] }

async function check(opts: SmokeOptions, path: string, verify: (status: number, body: any) => string | null): Promise<SmokeCheck> {
  const fetcher = opts.fetcher ?? fetch;
  const headers: Record<string, string> = { 'Cache-Control': 'no-store' };
  if (!opts.publicGateway) {
    if (opts.idToken) headers['X-Serverless-Authorization'] = `Bearer ${opts.idToken}`;
    if (opts.edgeAuth) headers['X-FW-Edge-Auth'] = opts.edgeAuth;
  }
  const attempts = Math.max(1, opts.attempts ?? 5);
  let last: SmokeCheck = { path, ok: false, status: null, detail: 'chưa chạy' };
  for (let i = 0; i < attempts; i++) {
    try {
      const res = await fetcher(new URL(path, opts.base), { headers, redirect: 'manual', signal: AbortSignal.timeout(15_000) });
      const body = await res.json().catch(() => null);
      const problem = verify(res.status, body);
      last = { path, ok: problem === null, status: res.status, detail: problem ?? 'ok' };
    } catch (e) {
      last = { path, ok: false, status: null, detail: e instanceof Error ? e.message : 'lỗi mạng' };
    }
    if (last.ok) return last;
    if (i < attempts - 1) await new Promise(r => setTimeout(r, opts.delayMs ?? 3000));
  }
  return last;
}

export async function runSmoke(opts: SmokeOptions): Promise<SmokeResult> {
  const checks: SmokeCheck[] = [];
  checks.push(await check(opts, '/health', (s, b) => (s === 200 && b?.healthy === true ? null : `HTTP ${s}, healthy=${b?.healthy}`)));
  if (!opts.publicGateway) {
    checks.push(await check(opts, '/ready', (s, b) => (s === 200 && b?.ready === true ? null : `HTTP ${s}, ready=${b?.ready}`)));
    checks.push(await check(opts, '/version', (s, b) => {
      if (s !== 200) return `HTTP ${s}`;
      if (opts.expectSha && b?.sha !== opts.expectSha) return `sha=${b?.sha}, cần ${opts.expectSha}`;
      return null;
    }));
  }
  return { ok: checks.every(c => c.ok), base: opts.base, checks };
}

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const base = arg('--base');
  if (!base) {
    console.error('Cần --base <url>');
    process.exit(2);
  }
  const result = await runSmoke({
    base,
    expectSha: arg('--expect-sha'),
    publicGateway: process.argv.includes('--public'),
    idToken: process.env.SMOKE_ID_TOKEN?.trim() || undefined,
    edgeAuth: process.env.SMOKE_EDGE_AUTH?.trim() || undefined,
    attempts: Number(arg('--attempts') ?? 5),
  });
  console.log(JSON.stringify(result));
  // exitCode thay vì process.exit(): trên Windows thoát cứng khi fetch còn đóng socket làm libuv assert (mã 127).
  process.exitCode = result.ok ? 0 : 1;
}
