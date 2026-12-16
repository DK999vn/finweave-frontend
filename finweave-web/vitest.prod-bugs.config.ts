// Bộ test tái hiện lỗi production (docs/planning/sua-loi-production, S4–S8).
// Tách khỏi `pnpm test` vì phần lớn đang ĐỎ cho tới khi sửa code. Chạy: pnpm test:prod-bugs
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { wireValidatorsPlugin } from './scripts/wire-validators-plugin.ts';

export default defineConfig({
  plugins: [react(), wireValidatorsPlugin()],
  define: { __FW_INCLUDE_DESIGN__: 'false' },
  test: { include: ['tests/prod-bugs/**/*.prod-bug.test.ts'] },
});
