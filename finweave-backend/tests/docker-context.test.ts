// P0-01 (G-D-01): build context của image không được chứa secret, .local, node_modules cài trên Windows
// hay tài liệu không cần khi chạy; nhưng phải còn đủ mọi file backend đọc lúc chạy.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFile } from 'node:fs/promises';
import { resolve, relative } from 'node:path';
import { root } from '../src/pins.ts';
import { excluded, parseDockerignore, runtimeDocs, walk } from './dockerignore.ts';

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
  const needed = await runtimeDocs(root);
  assert.ok(needed.length >= 6, needed.join(', '));
  for (const file of needed) {
    assert.equal(excluded(backend, file), false, `Dockerfile.backend.dockerignore thiếu ${file}`);
    assert.equal(excluded(shared, file), false, `.dockerignore thiếu ${file}`);
  }
});
