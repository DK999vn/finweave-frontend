import { constants } from 'node:fs';
import { access, lstat, mkdtemp, readFile, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';

// P1-09 (G-D-08, deploy-infrastructure §8 luật 5): Cloud Run gắn secret thành file chỉ đọc và có
// thể là symlink, trong khi config.ts từ chối symlink và runtime còn ghi file cạnh secret (mail/,
// passkey, tag rules, workbook). Nếu file gắn vào không dùng thẳng được thì chép sang /tmp (bộ nhớ
// trên Cloud Run) với quyền 0400 rồi trỏ FW_SECRET_FILE sang bản chép. Không nới phép kiểm của config.ts.

export const MAX_SECRET_FILE_BYTES = 16384;

export type SecretMountReason = 'symlink' | 'directory-read-only';

export type SecretMountResult =
  | { action: 'none' }
  | { action: 'use-mounted' }
  | { action: 'copied'; reasons: SecretMountReason[]; path: string };

export interface SecretMountProbe {
  isWritableDir(dir: string): Promise<boolean>;
  tempRoot(): string;
}

const realProbe: SecretMountProbe = {
  async isWritableDir(dir) {
    try {
      await access(dir, constants.W_OK);
      return true;
    } catch {
      return false;
    }
  },
  tempRoot: () => tmpdir(),
};

export async function prepareSecretFile(
  env: NodeJS.ProcessEnv = process.env,
  probe: SecretMountProbe = realProbe,
): Promise<SecretMountResult> {
  const path = env.FW_SECRET_FILE;
  if (!path) return { action: 'none' }; // config.ts báo FW_SECRET_FILE_REQUIRED.

  let link;
  try {
    link = await lstat(path);
  } catch {
    throw Error('SECRET_FILE_MISSING');
  }
  const reasons: SecretMountReason[] = [];
  if (link.isSymbolicLink()) reasons.push('symlink');
  if (!(await probe.isWritableDir(dirname(path)))) reasons.push('directory-read-only');
  if (!reasons.length) return { action: 'use-mounted' };

  // Đọc theo symlink tới file thật; user node không đọc được thì dừng với mã rõ ràng.
  const target = await stat(path).catch(() => null);
  if (!target?.isFile()) throw Error('SECRET_FILE_INVALID');
  if (target.size > MAX_SECRET_FILE_BYTES) throw Error('SECRET_FILE_INVALID');
  let bytes: Buffer;
  try {
    bytes = await readFile(path);
  } catch {
    throw Error('SECRET_FILE_UNREADABLE');
  }

  const dir = await mkdtemp(join(probe.tempRoot(), 'fw-secret-'));
  const copy = join(dir, basename(path));
  await writeFile(copy, bytes, { mode: 0o400, flag: 'wx' });
  env.FW_SECRET_FILE = copy;
  return { action: 'copied', reasons, path: copy };
}
