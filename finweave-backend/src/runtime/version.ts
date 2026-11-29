// Thông tin bản build cho GET /version (P0-02, G-D-12). version.json do Dockerfile ghi lúc build;
// không có file (chạy local) thì trả "unknown". Không chạm DB, không thêm biến FW_*.
import { readFile } from 'node:fs/promises';
import { pins } from '../pins.ts';

export interface BuildInfo { sha: string; builtAt: string | null; contract: string }

export const contractRevision = pins.api.path.split('/')[2]!;

export async function readBuildInfo(path: string | URL = new URL('../../version.json', import.meta.url)): Promise<BuildInfo> {
  try {
    const raw = JSON.parse(await readFile(path, 'utf8'));
    const sha = typeof raw?.sha === 'string' && /^[0-9a-f]{7,40}$/.test(raw.sha) ? raw.sha : 'unknown';
    const builtAt = typeof raw?.builtAt === 'string' && !Number.isNaN(Date.parse(raw.builtAt)) ? raw.builtAt : null;
    return { sha, builtAt, contract: contractRevision };
  } catch {
    return { sha: 'unknown', builtAt: null, contract: contractRevision };
  }
}
