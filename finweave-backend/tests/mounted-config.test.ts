// P1-09 (G-D-08): secret gắn dạng symlink hoặc trong thư mục chỉ đọc vẫn khởi động được,
// bằng cách chép sang thư mục tạm 0400; phép kiểm của config.ts giữ nguyên.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { lstat, mkdtemp, readFile, rm, stat, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { root } from '../src/pins.ts';
import { MAX_SECRET_FILE_BYTES, prepareSecretFile, type SecretMountProbe } from '../src/runtime/mounted-config.ts';

const SECRET = JSON.stringify({ profile: 'user', databaseUrl: 'postgresql://u:p@db/fw', origin: 'https://x.test', recoveryEpoch: 0, local: false });

async function sandbox() {
  const dir = await mkdtemp(join(tmpdir(), 'fw-secret-test-'));
  const mounted = join(dir, 'config.json');
  await writeFile(mounted, SECRET);
  const temp = await mkdtemp(join(tmpdir(), 'fw-secret-tmp-'));
  return { dir, mounted, temp, cleanup: () => Promise.all([rm(dir, { recursive: true, force: true }), rm(temp, { recursive: true, force: true })]) };
}

const probe = (writable: boolean, temp: string): SecretMountProbe => ({ isWritableDir: async () => writable, tempRoot: () => temp });

test('file thường trong thư mục ghi được: dùng thẳng, không đổi FW_SECRET_FILE', async () => {
  const s = await sandbox();
  try {
    const env: NodeJS.ProcessEnv = { FW_SECRET_FILE: s.mounted };
    assert.deepEqual(await prepareSecretFile(env, probe(true, s.temp)), { action: 'use-mounted' });
    assert.equal(env.FW_SECRET_FILE, s.mounted);
  } finally { await s.cleanup(); }
});

test('thư mục chỉ đọc (Cloud Run): chép sang thư mục tạm riêng, quyền 0400, nội dung giữ nguyên', async () => {
  const s = await sandbox();
  try {
    const env: NodeJS.ProcessEnv = { FW_SECRET_FILE: s.mounted };
    const result = await prepareSecretFile(env, probe(false, s.temp));
    assert.equal(result.action, 'copied');
    assert.ok(result.action === 'copied' && result.reasons.includes('directory-read-only'));
    assert.notEqual(env.FW_SECRET_FILE, s.mounted);
    assert.equal(dirname(dirname(env.FW_SECRET_FILE!)), s.temp, 'bản chép phải nằm trong một thư mục con riêng của /tmp');
    assert.equal(await readFile(env.FW_SECRET_FILE!, 'utf8'), SECRET);
    const copied = await lstat(env.FW_SECRET_FILE!);
    assert.ok(copied.isFile() && !copied.isSymbolicLink(), 'config.ts từ chối symlink nên bản chép phải là file thật');
    if (process.platform !== 'win32') assert.equal(copied.mode & 0o777, 0o400);
  } finally { await s.cleanup(); }
});

test('secret là symlink (kiểu volume của Cloud Run/Kubernetes): chép ra file thật', async (t) => {
  const s = await sandbox();
  try {
    const link = join(s.dir, 'linked.json');
    try {
      await symlink(s.mounted, link);
    } catch {
      t.skip('máy này không cho tạo symlink (Windows chưa bật Developer Mode); CI Linux chạy được');
      return;
    }
    const env: NodeJS.ProcessEnv = { FW_SECRET_FILE: link };
    const result = await prepareSecretFile(env, probe(true, s.temp));
    assert.ok(result.action === 'copied' && result.reasons.includes('symlink'));
    assert.ok(!(await lstat(env.FW_SECRET_FILE!)).isSymbolicLink());
    assert.equal(await readFile(env.FW_SECRET_FILE!, 'utf8'), SECRET);
  } finally { await s.cleanup(); }
});

test('lỗi rõ ràng: thiếu file, file quá lớn; không có FW_SECRET_FILE thì để config.ts báo', async () => {
  const s = await sandbox();
  try {
    await assert.rejects(prepareSecretFile({ FW_SECRET_FILE: join(s.dir, 'missing.json') }, probe(false, s.temp)), /SECRET_FILE_MISSING/);
    const big = join(s.dir, 'big.json');
    await writeFile(big, 'x'.repeat(MAX_SECRET_FILE_BYTES + 1));
    await assert.rejects(prepareSecretFile({ FW_SECRET_FILE: big }, probe(false, s.temp)), /SECRET_FILE_INVALID/);
    assert.deepEqual(await prepareSecretFile({}, probe(false, s.temp)), { action: 'none' });
  } finally { await s.cleanup(); }
});

test('main.ts gọi prepareSecretFile trước loadConfig và chỉ tạo mail/ ở synthetic-local', async () => {
  const main = await readFile(resolve(root, 'finweave-backend/src/runtime/main.ts'), 'utf8');
  const prep = main.indexOf('await prepareSecretFile()');
  const load = main.indexOf('await loadConfig()');
  assert.ok(prep > 0 && load > prep, 'prepareSecretFile phải chạy trước loadConfig');
  assert.match(main, /if\(config\.mode==='synthetic-local'\)await mkdir\(mailDir/);
  // config.ts vẫn từ chối symlink (không nới phép kiểm).
  const config = await readFile(resolve(root, 'finweave-backend/src/runtime/config.ts'), 'utf8');
  assert.match(config, /isSymbolicLink\(\)/);
  assert.ok((await stat(resolve(root, 'finweave-backend/src/runtime/mounted-config.ts'))).isFile());
});
