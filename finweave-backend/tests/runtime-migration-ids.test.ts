import test from 'node:test';
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';

// migrate.ts lưu id của migration bằng 3 ký tự đầu tên file (name.slice(0,3)).
// Hai file cùng số (ví dụ 019_a.sql và 019_b.sql) sẽ làm backend dừng với
// RUNTIME_MIGRATION_CHECKSUM_MISMATCH khi gộp nhánh, nên chặn ngay ở test.
const backendRoot = resolve(import.meta.dirname, '..');
const runtimeDir = resolve(backendRoot, 'database/runtime');

async function listedMigrations(): Promise<string[]> {
  const source = await readFile(resolve(backendRoot, 'src/runtime/migrate.ts'), 'utf8');
  return [...source.matchAll(/'(\d{3}_[a-z0-9_]+\.sql)'/g)].map(m => m[1]!);
}

test('runtime migrations: mỗi số thứ tự chỉ dùng một lần và tăng dần', async () => {
  const listed = await listedMigrations();
  assert.ok(listed.length > 0, 'Không đọc được danh sách migration trong migrate.ts');
  const ids = listed.map(name => name.slice(0, 3));
  const duplicates = ids.filter((id, i) => ids.indexOf(id) !== i);
  assert.deepEqual(duplicates, [], `Trùng số migration: ${duplicates.join(', ')}`);
  assert.deepEqual(ids, [...ids].sort(), 'Danh sách migration trong migrate.ts phải theo thứ tự tăng dần');
});

test('runtime migrations: migrate.ts và thư mục database/runtime khớp nhau', async () => {
  const listed = await listedMigrations();
  const onDisk = (await readdir(runtimeDir)).filter(name => name.endsWith('.sql')).sort();
  assert.deepEqual([...listed].sort(), onDisk);
});
