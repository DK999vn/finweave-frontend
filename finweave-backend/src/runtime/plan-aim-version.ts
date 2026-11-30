// M08-T05 (FR-PLAN-05 mục 3): bảng Plan & Aim gửi lên phải mới hơn bản đang lưu; thiết bị khác đã lưu trước thì 409.
// Khóa dòng (FOR UPDATE) để hai lần lưu đồng thời không cùng qua được bước kiểm.
import type { Config } from './config.ts';
import { open } from './crypto.ts';
import { fail } from './errors.ts';
import type { Tx } from './uow.ts';

export async function assertWorkbookNewer(tx: Tx, config: Config, scope: string, incomingVersion: number | undefined): Promise<void> {
  const current = await tx.one("SELECT body FROM fw_auth.replays WHERE scope=$1 AND operation='plan_aim_workbook' AND key='v1' FOR UPDATE", [scope]);
  if (typeof current?.body !== 'string') return;
  let stored: { version?: number } | null = null;
  try { stored = open<{ version?: number }>(config.replayKey, current.body, scope); } catch { return; }
  if (stored && (incomingVersion || 0) <= (stored.version || 0)) fail('VERSION_CONFLICT', 409);
}
