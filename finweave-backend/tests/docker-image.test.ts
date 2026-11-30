// P0-02 (G-D-03, G-D-04, G-D-12): image backend nhỏ, ghim base theo digest, chỉ chép file runtime cần,
// không có curl hay client Postgres, HEALTHCHECK đúng cổng của profile, có /version.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { access, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { root } from '../src/pins.ts';
import { listenAddress } from '../src/runtime/config.ts';
import { contractRevision, readBuildInfo } from '../src/runtime/version.ts';
import { excluded, parseDockerignore, runtimeDocs } from './dockerignore.ts';

type Stage = { name: string; from: string; lines: string[] };

function stages(dockerfile: string): { args: Map<string, string>; stages: Stage[] } {
  const logical = dockerfile.replace(/\\\r?\n/g, ' ').split(/\r?\n/).map(l => l.trim()).filter(l => l && !l.startsWith('#'));
  const args = new Map<string, string>(), out: Stage[] = [];
  for (const line of logical) {
    const from = /^FROM\s+(\S+)(?:\s+AS\s+(\S+))?/i.exec(line);
    if (from) { out.push({ name: from[2] ?? String(out.length), from: from[1]!, lines: [] }); continue; }
    if (!out.length) { const arg = /^ARG\s+(\w+)=(\S+)/.exec(line); if (arg) args.set(arg[1]!, arg[2]!); continue; }
    out.at(-1)!.lines.push(line);
  }
  return { args, stages: out };
}

const dockerfile = await readFile(resolve(root, 'Dockerfile.backend'), 'utf8');
const parsed = stages(dockerfile);
const runner = parsed.stages.at(-1)!;
const copies = runner.lines.filter(l => /^COPY\s/i.test(l) && !/--from=/i.test(l)).map(l => l.replace(/^COPY\s+(--\S+\s+)*/i, '').split(/\s+/));
const copied = copies.flatMap(parts => parts.slice(0, -1));

test('mọi base image ghim theo digest, không dùng latest', () => {
  for (const stage of parsed.stages) {
    const image = stage.from.replace(/^\$\{(\w+)\}$/, (_, name) => parsed.args.get(name) ?? '');
    assert.match(image, /^[\w./-]+:[\w.-]+@sha256:[0-9a-f]{64}$/, `stage ${stage.name}: ${stage.from}`);
    assert.doesNotMatch(image, /:latest@/);
  }
});

test('stage cuối là image chạy: user node, không curl, không client Postgres, không cài devDependency', () => {
  const text = runner.lines.join('\n');
  assert.doesNotMatch(text, /curl|wget|postgresql/i);
  assert.ok(runner.lines.some(l => /^USER\s+node$/.test(l)), 'thiếu USER node');
  assert.ok(runner.lines.findIndex(l => /^USER\s+node$/.test(l)) < runner.lines.findIndex(l => /^CMD\s/.test(l)));
  const install = parsed.stages.flatMap(s => s.lines).filter(l => /pnpm install/.test(l));
  assert.equal(install.length, 1);
  assert.match(install[0]!, /--prod\b/);
  assert.match(install[0]!, /--frozen-lockfile\b/);
});

test('Tesseract: cài đúng tên gói dữ liệu ngôn ngữ của Alpine cho mọi ngôn ngữ OCR dùng', async () => {
  const apk = runner.lines.filter(l => /^RUN apk add\b/.test(l)).join(' ');
  // Alpine đặt tên gói dữ liệu là tesseract-ocr-data-<mã>; "tesseract-ocr-vie" không tồn tại và làm build hỏng.
  assert.doesNotMatch(apk, /\btesseract-ocr-(?!data-)[a-z]{3}\b/, 'tên gói ngôn ngữ phải có dạng tesseract-ocr-data-<mã>');
  const ocr = await readFile(resolve(root, 'finweave-backend/src/runtime/screenshot-ocr.ts'), 'utf8');
  const langs = new Set([...ocr.matchAll(/'-l','([a-z+]+)'/g)].flatMap(m => m[1]!.split('+')));
  assert.ok(langs.size > 0, 'không đọc được ngôn ngữ OCR trong screenshot-ocr.ts');
  for (const lang of langs) assert.match(apk, new RegExp(`\\btesseract-ocr-data-${lang}\\b`), `thiếu gói tesseract-ocr-data-${lang}`);
});

test('stage chạy chỉ chép file runtime cần, mọi nguồn đều có thật và không bị dockerignore loại', async () => {
  const ignore = parseDockerignore(await readFile(resolve(root, 'Dockerfile.backend.dockerignore'), 'utf8'));
  for (const source of copied) {
    assert.ok(!['finweave-backend', 'finweave-backend/', 'docs', 'docs/', '.'].includes(source), `chép cả thư mục ${source}`);
    assert.doesNotMatch(source, /(^|\/)(tests|scripts|evaluation|database\/migrations|database\/db005|\.local|node_modules)(\/|$)/, source);
    await access(resolve(root, source));
    assert.equal(excluded(ignore, source.replace(/\/$/, '')), false, `${source} bị Dockerfile.backend.dockerignore loại, build sẽ hỏng`);
  }
  for (const needed of ['finweave-backend/package.json', 'finweave-backend/src', 'finweave-backend/knowledge-base', 'finweave-backend/database/runtime']) {
    assert.ok(copied.includes(needed), `thiếu ${needed}`);
  }
  for (const doc of await runtimeDocs(root)) assert.ok(copied.includes(doc), `runtime đọc ${doc} nhưng image không có`);
  assert.ok(runner.lines.some(l => /^COPY --from=meta \S*version\.json \.\/version\.json$/.test(l)), 'thiếu version.json');
});

test('HEALTHCHECK dùng node theo cổng của profile', async () => {
  const health = runner.lines.find(l => /^HEALTHCHECK\s/.test(l));
  assert.ok(health);
  assert.match(health!, /CMD \["node", "src\/runtime\/healthcheck\.ts"\]/);
  await access(resolve(root, 'finweave-backend/src/runtime/healthcheck.ts'));
});

test('listenAddress: cổng theo origin, rồi PORT, rồi mặc định của profile', () => {
  const prod = (profile: 'user' | 'ops', origin = 'https://finweave.pages.dev') => ({ mode: 'production' as const, profile, origin });
  assert.deepEqual(listenAddress(prod('user'), {}), { host: '0.0.0.0', port: 4310 });
  assert.deepEqual(listenAddress(prod('ops'), {}), { host: '0.0.0.0', port: 4311 });
  assert.deepEqual(listenAddress(prod('ops'), { PORT: '8080' }), { host: '0.0.0.0', port: 8080 });
  assert.deepEqual(listenAddress(prod('user', 'http://api.example.test:9000'), { PORT: '8080' }), { host: '0.0.0.0', port: 9000 });
  assert.deepEqual(listenAddress({ mode: 'synthetic-local', profile: 'user', origin: 'http://127.0.0.1:4310' }, {}), { host: '127.0.0.1', port: 4310 });
  assert.deepEqual(listenAddress(prod('user'), { FW_BIND_HOST: '::' }), { host: '::', port: 4310 });
});

test('readBuildInfo: trả SHA từ version.json; thiếu hoặc sai thì "unknown"', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'fw-version-'));
  const file = join(dir, 'version.json');
  await writeFile(file, JSON.stringify({ sha: 'a1b2c3d4e5f60718293a4b5c6d7e8f9012345678', builtAt: '2026-11-29T13:00:00.000Z' }));
  assert.deepEqual(await readBuildInfo(file), { sha: 'a1b2c3d4e5f60718293a4b5c6d7e8f9012345678', builtAt: '2026-11-29T13:00:00.000Z', contract: 'v2-t1-r5' });
  await writeFile(file, JSON.stringify({ sha: 'unknown; rm -rf /', builtAt: 'hôm qua' }));
  assert.deepEqual(await readBuildInfo(file), { sha: 'unknown', builtAt: null, contract: 'v2-t1-r5' });
  assert.deepEqual(await readBuildInfo(join(dir, 'missing.json')), { sha: 'unknown', builtAt: null, contract: 'v2-t1-r5' });
  assert.equal(contractRevision, 'v2-t1-r5');
});
