// 18/12/2026: merge vào main phải tự deploy backend Render, và migration chạy xong TRƯỚC khi Render chạy code mới.
// Lỗi gốc: render.yaml ghim nhánh feat/M10-ux-ui nên merge PR #7 chỉ deploy web, backend vẫn chạy commit cũ;
// code mới cần bảng fw_auth.ai_usage (025) mà backend không tự tạo (role runtime không có quyền CREATE).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { root } from '../src/pins.ts';

const renderYaml = () => readFile(resolve(root, 'render.yaml'), 'utf8');
const workflow = () => readFile(resolve(root, '.github/workflows/deploy-render.yml'), 'utf8');

/** Khối YAML của một job: từ dòng "  <tên>:" tới job kế tiếp (thụt 2 dấu cách). */
function jobBlock(yaml: string, name: string): string {
  const lines = yaml.split(/\r?\n/);
  const start = lines.findIndex(l => l === `  ${name}:`);
  assert.ok(start >= 0, `thiếu job ${name}`);
  const end = lines.findIndex((l, i) => i > start && /^ {2}[a-z][\w-]*:\s*$/.test(l));
  return lines.slice(start, end < 0 ? undefined : end).join('\n');
}

test('[render] cả hai service theo dõi main, chỉ deploy qua workflow (không tự deploy khi push)', async () => {
  const yaml = await renderYaml();
  const branches = [...yaml.matchAll(/^\s+branch:\s*(\S+)/gm)].map(m => m[1]);
  assert.deepEqual(branches, ['main', 'main']);
  const autoDeploy = [...yaml.matchAll(/^\s+autoDeploy:\s*(\S+)/gm)].map(m => m[1]);
  assert.deepEqual(autoDeploy, ['false', 'false'], 'Render không được tự deploy trước khi migration chạy xong');
  assert.match(yaml, /key: OPENROUTER_API_KEY\s*\n\s*sync: false/);
});

test('[render] workflow chỉ chạy sau Verify xanh trên lần push vào main, có khóa DEPLOY_FREEZE', async () => {
  const wf = await workflow();
  assert.match(wf, /workflow_run:\s*\n\s*workflows: \[Verify FinWeave\]\s*\n\s*types: \[completed\]\s*\n\s*branches: \[main\]/);
  const gate = jobBlock(wf, 'gate');
  assert.match(gate, /workflow_run\.conclusion == 'success'/);
  assert.match(gate, /workflow_run\.event == 'push'/);
  assert.match(gate, /vars\.DEPLOY_FREEZE == 'true'/);
  assert.match(wf, /concurrency:\s*\n\s*group: production/);
  assert.match(wf, /cancel-in-progress: false/);
});

test('[render] migration chạy trước, deploy Render chỉ khi migration xanh, đúng commit đã kiểm', async () => {
  const wf = await workflow();
  const migrate = jobBlock(wf, 'migrate');
  assert.match(migrate, /needs: gate/);
  assert.match(migrate, /ref: \$\{\{ needs\.gate\.outputs\.sha \}\}/);
  assert.match(migrate, /NEON_DIRECT_DATABASE_URL: \$\{\{ secrets\.NEON_DIRECT_DATABASE_URL \}\}/);
  assert.match(migrate, /run: pnpm migrate:neon\s*$/m);

  const deploy = jobBlock(wf, 'deploy');
  assert.match(deploy, /needs: \[gate, migrate\]/);
  for (const name of ['RENDER_DEPLOY_HOOK_USER', 'RENDER_DEPLOY_HOOK_OPS']) {
    assert.match(deploy, new RegExp(`\\$\\{\\{ secrets\\.${name} \\}\\}`), `thiếu ${name}`);
  }
  // Deploy hook mặc định lấy commit mới nhất của nhánh; phải ghim đúng commit vừa migrate.
  assert.match(deploy, /&ref=\$\{SHA\}/);
  // Không in URL hook (có khóa bí mật) ra log.
  assert.doesNotMatch(deploy, /echo[^\n]*\$\{?HOOK_/);
});
