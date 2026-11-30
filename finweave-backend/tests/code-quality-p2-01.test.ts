import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);
const require = createRequire(import.meta.url);
const repoRoot = resolve(import.meta.dirname, '..', '..');

test('P2-01: biome.json excludes pinned artifacts, generated files, and migrations', async () => {
  const biome = JSON.parse(await readFile(resolve(repoRoot, 'biome.json'), 'utf8'));
  assert.equal(biome.formatter.enabled, true);
  assert.equal(biome.linter.enabled, true);
  const includes: string[] = biome.files.includes;
  for (const requiredExclusion of [
    '!docs/contracts/**',
    '!docs/data/target-t1-async/**',
    '!docs/agent/*.json',
    '!**/*.generated.*',
    '!finweave-backend/database/**',
  ]) {
    assert.ok(includes.includes(requiredExclusion), `Missing Biome exclusion: ${requiredExclusion}`);
  }
});

test('P2-01: .dependency-cruiser.cjs defines R1-R8 at warn severity', () => {
  const config = require(resolve(repoRoot, '.dependency-cruiser.cjs'));
  assert.ok(Array.isArray(config.forbidden));
  const names = config.forbidden.map((r: any) => r.name);
  for (const prefix of ['R1-', 'R2-', 'R3-', 'R4-', 'R5-', 'R6-', 'R7-', 'R8-']) {
    const rule = config.forbidden.find((r: any) => r.name.startsWith(prefix));
    assert.ok(rule, `Missing dependency rule ${prefix} in ${names.join(', ')}`);
    assert.equal(rule.severity, 'warn', `Rule ${rule.name} should start at warn in P2-01`);
  }
});

test('P2-01: tsconfig base and backend enable erasableSyntaxOnly and switch/override guards', async () => {
  const base = JSON.parse(await readFile(resolve(repoRoot, 'packages/config/tsconfig.base.json'), 'utf8'));
  assert.equal(base.compilerOptions.strict, true);
  assert.equal(base.compilerOptions.erasableSyntaxOnly, true);
  assert.equal(base.compilerOptions.verbatimModuleSyntax, true);
  assert.equal(base.compilerOptions.noImplicitOverride, true);
  assert.equal(base.compilerOptions.noFallthroughCasesInSwitch, true);

  const backendTs = JSON.parse(await readFile(resolve(repoRoot, 'finweave-backend/tsconfig.json'), 'utf8'));
  assert.equal(backendTs.compilerOptions.erasableSyntaxOnly, true);
  assert.equal(backendTs.compilerOptions.noImplicitOverride, true);
  assert.equal(backendTs.compilerOptions.noFallthroughCasesInSwitch, true);
});

test('P2-01: check-file-sizes.mjs passes on current repo and fails on new >800-line file', async () => {
  const script = resolve(repoRoot, 'tools/check-file-sizes.mjs');
  const okRun = await execFileAsync(process.execPath, [script, '--root', repoRoot]);
  const okJson = JSON.parse(okRun.stdout);
  assert.equal(okJson.ok, true);
  assert.equal(okJson.errorCount, 0);
  assert.ok(okJson.scannedFiles > 50);

  const scratch = await mkdtemp(resolve(tmpdir(), 'fw-size-test-'));
  try {
    const srcDir = resolve(scratch, 'finweave-backend/src/modules');
    await mkdir(srcDir, { recursive: true });
    await writeFile(resolve(srcDir, 'oversized.ts'), Array(850).fill('export const x = 1;').join('\n'));
    const emptyEx = resolve(scratch, 'empty-ex.json');
    await writeFile(emptyEx, JSON.stringify({ warnThresholdLines: 500, errorThresholdLines: 800, exceptions: {} }));

    let failedCode: number | undefined;
    try {
      await execFileAsync(process.execPath, [script, '--root', scratch, '--exceptions', emptyEx]);
    } catch (err: any) {
      failedCode = err.code;
      const errJson = JSON.parse(err.stdout);
      assert.equal(errJson.ok, false);
      assert.equal(errJson.errorCount, 1);
      assert.equal(errJson.errors[0].reason, 'EXCEEDS_800_LINES_WITHOUT_EXCEPTION');
    }
    assert.equal(failedCode, 1);
  } finally {
    await rm(scratch, { recursive: true, force: true });
  }
});

test('P2-01: CI thật sự chạy Biome (chỉ báo) và dependency-cruiser (có TypeScript)', async () => {
  const workflow = await readFile(resolve(repoRoot, '.github/workflows/verify.yml'), 'utf8');
  const biome = JSON.parse(await readFile(resolve(repoRoot, 'biome.json'), 'utf8'));

  const biomeStep = /- name: [^\n]*Biome[^\n]*\r?\n\s+continue-on-error: true\r?\n\s+run: npx --yes @biomejs\/biome@(\d+\.\d+\.\d+) ci /.exec(workflow);
  assert.ok(biomeStep, 'verify.yml phải có bước Biome với continue-on-error: true (chưa chặn tới P2-08)');
  assert.equal(
    biome.$schema,
    `https://biomejs.dev/schemas/${biomeStep[1]}/schema.json`,
    'phiên bản Biome trong CI phải khớp $schema của biome.json',
  );

  assert.match(workflow, /depcruise --config \.dependency-cruiser\.cjs/);
  assert.match(workflow, /-p dependency-cruiser@\d+\.\d+\.\d+ -p typescript@\d+\.\d+\.\d+ depcruise/,
    'dependency-cruiser cần typescript cài cùng chỗ, nếu không nó bỏ qua mọi file .ts');
  assert.match(workflow, /summary\.totalCruised > 0/, 'thiếu chốt chặn khi dependency-cruiser cruise 0 module');
  assert.match(workflow, /summary\.error > 0\) process\.exit\(1\)/,
    'với output json depcruise luôn thoát 0, nên bước CI phải tự đỏ khi có luật mức error');
});
