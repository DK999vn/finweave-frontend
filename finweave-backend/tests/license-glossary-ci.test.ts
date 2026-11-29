import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { promisify } from 'node:util';
import { isLicenseBlocked } from '../../tools/check-licenses.mjs';

const execFileAsync = promisify(execFile);
const repoRoot = resolve(import.meta.dirname, '..', '..');

test('P2-11: license evaluator blocks GPL/AGPL/SSPL and permits permissive or OR-dual permissive', () => {
  assert.equal(isLicenseBlocked('MIT').blocked, false);
  assert.equal(isLicenseBlocked('Apache-2.0').blocked, false);
  assert.equal(isLicenseBlocked('LGPL-3.0-or-later').blocked, false);
  assert.equal(isLicenseBlocked('(MIT OR GPL-2.0)').blocked, false);

  assert.equal(isLicenseBlocked('GPL-3.0-only').blocked, true);
  assert.equal(isLicenseBlocked('AGPL-3.0').blocked, true);
  assert.equal(isLicenseBlocked('SSPL-1.0').blocked, true);
  assert.equal(isLicenseBlocked('GPL-2.0 AND MIT').blocked, true);
});

test('P2-11: check-licenses.mjs passes on repo and fails on GPL-3.0 package fixture', async () => {
  const script = resolve(repoRoot, 'tools/check-licenses.mjs');
  const okRun = await execFileAsync(process.execPath, [script]);
  const okJson = JSON.parse(okRun.stdout);
  assert.equal(okJson.ok, true);
  assert.ok(okJson.scannedPackages > 50);

  const scratch = await mkdtemp(resolve(tmpdir(), 'fw-lic-test-'));
  try {
    const gplPkg = resolve(scratch, 'bad-gpl-dep');
    await mkdir(gplPkg, { recursive: true });
    await writeFile(resolve(gplPkg, 'package.json'), JSON.stringify({ name: 'bad-gpl-dep', version: '1.0.0', license: 'GPL-3.0-only' }));

    let exitCode: number | undefined;
    try {
      await execFileAsync(process.execPath, [script, '--dirs', scratch]);
    } catch (err: any) {
      exitCode = err.code;
      const errJson = JSON.parse(err.stdout);
      assert.equal(errJson.ok, false);
      assert.equal(errJson.blocked[0].name, 'bad-gpl-dep');
      assert.equal(errJson.blocked[0].license, 'GPL-3.0-only');
    }
    assert.equal(exitCode, 1);
  } finally {
    await rm(scratch, { recursive: true, force: true });
  }
});

test('P2-11: check-glossary-ui.mjs passes on finweave-web and fails on forbidden UI string', async () => {
  const script = resolve(repoRoot, 'tools/check-glossary-ui.mjs');
  const okRun = await execFileAsync(process.execPath, [script]);
  const okJson = JSON.parse(okRun.stdout);
  assert.equal(okJson.ok, true);
  assert.equal(okJson.violationCount, 0);

  const scratch = await mkdtemp(resolve(tmpdir(), 'fw-glossary-test-'));
  try {
    await writeFile(resolve(scratch, 'SampleComponent.tsx'), 'export function Demo() { return <button>Dùng thử Sandbox</button>; }\n');

    let exitCode: number | undefined;
    try {
      await execFileAsync(process.execPath, [script, '--dir', scratch]);
    } catch (err: any) {
      exitCode = err.code;
      const errJson = JSON.parse(err.stdout);
      assert.equal(errJson.ok, false);
      assert.equal(errJson.violations[0].term, 'Sandbox');
    }
    assert.equal(exitCode, 1);
  } finally {
    await rm(scratch, { recursive: true, force: true });
  }
});
