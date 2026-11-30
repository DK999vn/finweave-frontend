// Kế hoạch theo module phải phủ đúng mọi FR của SRS: mỗi FR có mặt đúng một lần, thẻ nào cũng có trạng thái.
// Đổi SRS (thêm, bớt FR) mà chưa cập nhật docs/planning/modules/*.md thì test này đỏ.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { execFile } from 'node:child_process';
import { resolve } from 'node:path';
import { promisify } from 'node:util';
import { root } from '../src/pins.ts';

const run = promisify(execFile);

test('implementation plan: mọi FR trong SRS có mặt đúng một lần trong các file module', async () => {
  const { stdout } = await run(process.execPath, [resolve(root, 'tools/plan-status.mjs'), '--json']);
  const summary = JSON.parse(stdout);
  assert.ok(summary.srsFr >= 100, `SRS chỉ có ${summary.srsFr} FR, có thể đọc sai thư mục`);
  assert.deepEqual(summary.problems, { missing: [], duplicated: [], unknown: [], cardsWithoutStatus: [] });
  const planned = summary.modules.reduce((n: number, m: { fr: number }) => n + m.fr, 0);
  assert.equal(planned, summary.srsFr);
});
