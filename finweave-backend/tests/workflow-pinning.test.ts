import test from 'node:test';
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const workflowsDir = resolve(import.meta.dirname, '..', '..', '.github', 'workflows');

test('P1-02: all GitHub Actions are pinned to 40-char commit SHAs with least-privilege permissions', async () => {
  const files = (await readdir(workflowsDir)).filter(f => /\.ya?ml$/i.test(f));
  assert.ok(files.length >= 2, 'Expected at least 2 workflow files');

  for (const file of files) {
    const content = await readFile(resolve(workflowsDir, file), 'utf8');
    const lines = content.split(/\r?\n/);

    // 1. No pull_request_target
    assert.doesNotMatch(content, /^\s*pull_request_target\s*:/m, `${file}: pull_request_target is forbidden`);

    // 2. Top-level permissions: {}
    assert.match(content, /^permissions:\s*\{\s*\}\s*$/m, `${file}: top-level permissions: {} is required`);

    // 3. Every external `uses:` must be pinned to a 40-char hex SHA
    const usesLines = lines.filter(l => /^\s*-?\s*uses:\s*/.test(l));
    assert.ok(usesLines.length > 0, `${file}: expected at least one uses: line`);
    for (const line of usesLines) {
      const ref = line.replace(/^\s*-?\s*uses:\s*/, '').trim();
      if (ref.startsWith('./') || ref.startsWith('docker://')) continue;
      assert.doesNotMatch(
        ref,
        /@(v\d+|main|master|latest)(\s|#|$)/i,
        `${file}: unpinned mutable action ref: ${line.trim()}`,
      );
      assert.match(
        ref,
        /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+(?:\/[A-Za-z0-9_.-]+)*@[0-9a-f]{40}(?:\s+#.*)?$/,
        `${file}: action must be pinned to 40-char SHA: ${line.trim()}`,
      );
    }

    // 4. Every job declares explicit `permissions:`
    const jobsIndex = lines.findIndex(l => /^jobs:\s*$/.test(l));
    assert.ok(jobsIndex >= 0, `${file}: missing jobs: block`);
    const jobIndices: { name: string; line: number }[] = [];
    for (let i = jobsIndex + 1; i < lines.length; i++) {
      const m = lines[i]!.match(/^  ([A-Za-z0-9_-]+):\s*$/);
      if (m) jobIndices.push({ name: m[1]!, line: i });
    }
    assert.ok(jobIndices.length > 0, `${file}: expected at least one job`);

    for (let idx = 0; idx < jobIndices.length; idx++) {
      const start = jobIndices[idx]!.line + 1;
      const end = idx + 1 < jobIndices.length ? jobIndices[idx + 1]!.line : lines.length;
      const jobBlock = lines.slice(start, end).join('\n');
      assert.match(
        jobBlock,
        /^    permissions:(?:\s*\{\s*\}|\s*\n      [a-z_-]+:\s*(?:read|write|none))/m,
        `${file}: job "${jobIndices[idx]!.name}" must declare explicit permissions`,
      );
    }
  }
});
