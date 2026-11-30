// P1-11 (deploy-infrastructure §7.1, §7.2, §9): chuyển traffic Cloud Run và tự quay lại.
// - `serving <service>`: in tên revision đang nhận 100% traffic (lưu lại trước khi chuyển).
// - `promote --services fw-user,fw-ops --tag c-<sha7> --public-url <url>`: chuyển 100% traffic sang revision
//   có tag; smoke qua gateway công khai; hỏng thì chuyển mọi service về revision cũ và thoát 1 ([P1]).
// Lệnh gcloud thật chạy qua execFile; test thay bằng hàm giả.
import { execFile } from 'node:child_process';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { runSmoke, type SmokeResult } from './deploy-smoke.ts';

export type Gcloud = (args: string[]) => Promise<string>;

export interface PromoteOptions {
  services: string[];
  tag: string;
  region: string;
  publicUrl: string;
  gcloud: Gcloud;
  smoke: (publicUrl: string) => Promise<SmokeResult>;
  log?: (line: string) => void;
}

export interface PromoteResult {
  ok: boolean;
  previous: Record<string, string>;
  rolledBack: boolean;
  smoke: SmokeResult | null;
  error?: string;
}

/** Revision đang nhận 100% traffic (không tính tag). */
export async function servingRevision(gcloud: Gcloud, service: string, region: string): Promise<string> {
  const raw = await gcloud(['run', 'services', 'describe', service, `--region=${region}`, '--format=json']);
  const traffic: { revisionName?: string; percent?: number; latestRevision?: boolean }[] = JSON.parse(raw)?.status?.traffic ?? [];
  const full = traffic.find(t => t.percent === 100 && t.revisionName);
  if (!full?.revisionName) throw Error(`NO_SINGLE_SERVING_REVISION:${service}`);
  return full.revisionName;
}

export async function promote(opts: PromoteOptions): Promise<PromoteResult> {
  const log = opts.log ?? (() => {});
  const previous: Record<string, string> = {};
  for (const service of opts.services) previous[service] = await servingRevision(opts.gcloud, service, opts.region);
  log(JSON.stringify({ step: 'previous', previous }));

  const rollback = async (reason: string): Promise<PromoteResult> => {
    for (const [service, revision] of Object.entries(previous)) {
      await opts.gcloud(['run', 'services', 'update-traffic', service, `--region=${opts.region}`, `--to-revisions=${revision}=100`, '--quiet']);
    }
    log(JSON.stringify({ step: 'rolled-back', reason, previous }));
    return { ok: false, previous, rolledBack: true, smoke: null, error: reason };
  };

  try {
    for (const service of opts.services) {
      await opts.gcloud(['run', 'services', 'update-traffic', service, `--region=${opts.region}`, `--to-tags=${opts.tag}=100`, '--quiet']);
    }
  } catch (e) {
    return rollback(`UPDATE_TRAFFIC_FAILED:${e instanceof Error ? e.message.slice(0, 200) : 'unknown'}`);
  }
  log(JSON.stringify({ step: 'promoted', tag: opts.tag, services: opts.services }));

  const smoke = await opts.smoke(opts.publicUrl);
  if (!smoke.ok) {
    const result = await rollback('PUBLIC_SMOKE_FAILED');
    return { ...result, smoke };
  }
  return { ok: true, previous, rolledBack: false, smoke };
}

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const run = promisify(execFile);
  const gcloud: Gcloud = async args => (await run('gcloud', args, { maxBuffer: 8 * 1024 * 1024 })).stdout;
  const region = arg('--region') ?? 'asia-southeast1';
  const command = process.argv[2];
  if (command === 'serving') {
    console.log(await servingRevision(gcloud, process.argv[3]!, region));
  } else if (command === 'promote') {
    const result = await promote({
      services: (arg('--services') ?? 'fw-user,fw-ops').split(',').map(s => s.trim()).filter(Boolean),
      tag: arg('--tag') ?? '',
      region,
      publicUrl: arg('--public-url') ?? 'https://finweave.pages.dev',
      gcloud,
      smoke: url => runSmoke({ base: url, publicGateway: true, attempts: 6, delayMs: 5000 }),
      log: line => console.log(line),
    });
    console.log(JSON.stringify(result));
    if (!result.ok) console.log(`::error::[P1] Deploy ${arg('--tag')} hỏng sau khi chuyển traffic; đã quay về ${JSON.stringify(result.previous)}`);
    process.exitCode = result.ok ? 0 : 1;
  } else {
    console.error('Dùng: deploy-traffic.ts serving <service> | promote --services a,b --tag c-xxxx --public-url <url>');
    process.exit(2);
  }
}
