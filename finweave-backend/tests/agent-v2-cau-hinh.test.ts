// Bật Agent v2 trên Render bằng FW_AI_AGENT=v2 không được làm backend từ chối khởi động.
// config.ts chặn mọi biến FW_* lạ (UNKNOWN_RUNTIME_ENVIRONMENT); các cờ của v2 phải có trong danh sách cho phép.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadConfig } from '../src/runtime/config.ts';

for (const [key, value] of [['FW_AI_AGENT', 'v2'], ['FW_AGENT_DEADLINE_MS', '28000'], ['FW_AGENT_REASONING', 'low'], ['FW_AGENT_MODEL', 'google/gemini-3.5-flash-lite']] as const) {
  test(`[v2] đặt ${key} không làm cấu hình bị từ chối vì biến lạ`, async () => {
    const saved = process.env[key];
    process.env[key] = value;
    try {
      await loadConfig().catch((e: Error) => assert.notEqual(e.message, 'UNKNOWN_RUNTIME_ENVIRONMENT', `${key} bị coi là biến lạ`));
    } finally {
      if (saved === undefined) delete process.env[key];
      else process.env[key] = saved;
    }
  });
}
