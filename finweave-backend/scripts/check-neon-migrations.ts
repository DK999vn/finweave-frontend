// Chỉ đọc: so checksum migration đã ghi trong Neon với file trong code. Không in chuỗi kết nối hay bí mật nào.
// Chạy: node scripts/check-neon-migrations.ts   (cần NEON_DIRECT_DATABASE_URL trong biến môi trường)
import { readFile } from 'node:fs/promises';
import { Pool } from 'pg';
import { sha } from '../src/runtime/crypto.ts';
import { RUNTIME_MIGRATION_FILES } from '../src/runtime/migrate.ts';

const url = process.env.NEON_DIRECT_DATABASE_URL;
if (!url) throw Error('NEON_DIRECT_DATABASE_URL env variable is required');
const pool = new Pool({ connectionString: url, max: 1 });
try {
  const applied = new Map<string, string>(
    (await pool.query('SELECT id, checksum FROM fw_runtime_meta.migrations ORDER BY id')).rows.map((r: any) => [r.id, r.checksum]),
  );
  for (const name of RUNTIME_MIGRATION_FILES) {
    const id = name.slice(0, 3);
    const text = await readFile(new URL('../database/runtime/' + name, import.meta.url), 'utf8');
    const local = sha(text);
    const lf = sha(text.replace(/\r\n/g, '\n'));
    const crlf = sha(text.replace(/\r?\n/g, '\r\n'));
    const remote = applied.get(id);
    const status = remote === undefined ? 'CHUA CHAY' : remote === local ? 'khop' : remote === lf ? 'khop neu xuong dong LF' : remote === crlf ? 'khop neu xuong dong CRLF' : '*** LECH NOI DUNG ***';
    console.log(`${name.padEnd(36)} ${status}`);
  }
  const known = new Set(RUNTIME_MIGRATION_FILES.map((n) => n.slice(0, 3)));
  for (const id of applied.keys()) if (!known.has(id)) console.log(`${id}  co trong database nhung khong co trong code`);
} finally {
  await pool.end();
}
