// P0-01 (G-D-01): build context của image không được chứa secret, .local, node_modules cài trên Windows
// hay tài liệu không cần khi chạy; nhưng phải còn đủ mọi file backend đọc lúc chạy.
// Bộ so khớp dưới đây làm theo đúng luật của moby/patternmatcher (dockerignore):
// mẫu sau thắng mẫu trước, một mẫu khớp thư mục cha thì khớp cả file bên trong.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFile, readdir } from 'node:fs/promises';
import { resolve, join, relative } from 'node:path';
import { root } from '../src/pins.ts';

type Rule = { exclusion: boolean; re: RegExp };

export function parseDockerignore(text: string): Rule[] {
  const rules: Rule[] = [];
  for (const raw of text.split(/\r?\n/)) {
    let line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const exclusion = line.startsWith('!');
    if (exclusion) line = line.slice(1).trim();
    line = line.replace(/\/+$/, '').replace(/^\/+/, '').replace(/\/\.\//g, '/');
    let re = '^';
    for (let i = 0; i < line.length; i++) {
      const ch = line[i]!;
      if (ch === '*') {
        if (line[i + 1] === '*') {
          i++;
          if (line[i + 1] === '/') i++;
          re += i + 1 >= line.length ? '.*' : '(.*/)?';
        } else re += '[^/]*';
      } else if (ch === '?') re += '[^/]';
      else re += ch.replace(/[.+^${}()|[\]\\]/g, '\\$&');
    }
    rules.push({ exclusion, re: new RegExp(re + '$') });
  }
  return rules;
}

export function excluded(rules: Rule[], file: string): boolean {
  const parts = file.split('/');
  let matched = false;
  for (const rule of rules) {
    if (rule.exclusion !== matched) continue;
    let match = rule.re.test(file);
    for (let i = 1; !match && i < parts.length; i++) match = rule.re.test(parts.slice(0, i).join('/'));
    if (match) matched = !rule.exclusion;
  }
  return matched;
}

async function walk(dir: string): Promise<string[]> {
  const out: string[] = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (['node_modules', '.local'].includes(entry.name)) continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...await walk(full));
    else out.push(full);
  }
  return out;
}

const backend = parseDockerignore(await readFile(resolve(root, 'Dockerfile.backend.dockerignore'), 'utf8'));
const shared = parseDockerignore(await readFile(resolve(root, '.dockerignore'), 'utf8'));

const neverInImage = [
  '.env', '.env.production', '.env.docker.example', 'finweave-backend/.env', 'finweave-web/admin/.env.local',
  '.local/vault-store.json', 'finweave-backend/.local/runtime-state.json', 'finweave-web/.local/x',
  'finweave-backend/node_modules/fastify/package.json', 'finweave-web/node_modules/react/index.js',
  '.git/config', 'finweave-backend/.git/HEAD', '_archive/README.md', 'skills/playwright/SKILL.md', 'sites/finweave-demo/index.html',
  'tools/local-app.mjs', 'docs/execution/evidence/be19/report.json', 'docs/requirements/srs.md', 'docs/agent/agent-policy.json',
  'certs/server.pem', 'finweave-backend/keys/tls.key', 'finweave-backend/docker-user-secret.json', 'admin-credentials.json',
  '.wrangler/cache/wrangler-account.json',
];

test('không context nào chứa secret, .local, node_modules, .git hay thư mục ngoài sản phẩm', () => {
  for (const file of neverInImage) {
    assert.equal(excluded(backend, file), true, `Dockerfile.backend.dockerignore để lọt ${file}`);
    assert.equal(excluded(shared, file), true, `.dockerignore để lọt ${file}`);
  }
});

test('context backend không có mã frontend; context chung có đủ frontend để build', () => {
  for (const file of ['finweave-web/src/main.tsx', 'finweave-web/package.json', 'finweave-web/android/app/build.gradle']) assert.equal(excluded(backend, file), true, file);
  for (const file of ['finweave-web/src/main.tsx', 'finweave-web/package.json', 'finweave-web/pnpm-lock.yaml', 'finweave-web/.env.production', 'finweave-web/admin/.env.production']) assert.equal(excluded(shared, file), false, file);
  for (const file of ['finweave-web/android/app/build.gradle', 'finweave-web/dist/index.html', 'finweave-web/dist-admin/index.html']) assert.equal(excluded(shared, file), true, file);
});

test('mọi file của finweave-backend (trừ .local, node_modules) đều vào context', async () => {
  const files = (await walk(resolve(root, 'finweave-backend'))).map(f => relative(root, f).replaceAll('\\', '/'));
  assert.ok(files.length > 50);
  for (const file of files) {
    if (/(^|\/)\.env(\.|$)/.test(file) || /\.(pem|key|log|tsbuildinfo)$/.test(file)) continue;
    assert.equal(excluded(backend, file), false, `Dockerfile.backend.dockerignore loại mất ${file}`);
    assert.equal(excluded(shared, file), false, `.dockerignore loại mất ${file}`);
  }
});

test('mọi file trong docs/ mà runtime đọc đều vào context', async () => {
  const sources = [resolve(root, 'finweave-backend/src/pins.ts'), ...(await walk(resolve(root, 'finweave-backend/src/runtime')))];
  // Đường ghép động (`'docs/agent/' + path` trong agent-provider.ts) chỉ dùng tên đã đọc trực tiếp ở chỗ khác.
  const needed = new Set<string>();
  for (const source of sources) {
    const text = await readFile(source, 'utf8');
    for (const m of text.matchAll(/docs\/[\w./-]+\.(?:json|md)/g)) needed.add(m[0]);
  }
  assert.ok(needed.size >= 6, [...needed].join(', '));
  for (const file of needed) {
    assert.equal(excluded(backend, file), false, `Dockerfile.backend.dockerignore thiếu ${file}`);
    assert.equal(excluded(shared, file), false, `.dockerignore thiếu ${file}`);
  }
});
