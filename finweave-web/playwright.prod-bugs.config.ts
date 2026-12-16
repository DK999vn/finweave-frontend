// Test giao diện tái hiện lỗi production (S4–S8), chạy trên bản giả lập dist-mock.
// Build trước:  VITE_DATA_MODE=synthetic_mock node node_modules/vite/bin/vite.js build --outDir dist-mock
// Chạy:         pnpm test:prod-bugs:ui
// Bản giả lập không có backend thật: lỗi nằm ở backend (S1–S3, N2, N13…) do bộ test backend đo, không đo ở đây.
import { defineConfig } from '@playwright/test';

const port = Number(process.env.FW_PROD_BUGS_PORT || 4186);
export default defineConfig({
  testDir: './tests/prod-bugs',
  testMatch: '**/*.prod-bug.spec.ts',
  workers: 1,
  timeout: 60000,
  expect: { timeout: 10000 },
  reporter: [['list'], ['json', { outputFile: process.env.FW_PROD_BUGS_UI_OUT || 'test-results/prod-bugs-ui.json' }]],
  use: {
    baseURL: `http://127.0.0.1:${port}`,
    ...(process.env.FW_PW_BUNDLED_CHROMIUM === '1' ? {} : { channel: 'msedge' }),
    viewport: { width: 1440, height: 900 },
    trace: 'retain-on-failure',
  },
  outputDir: 'test-results/prod-bugs-ui',
  webServer: {
    command: `"${process.execPath}" node_modules/vite/bin/vite.js preview --host 127.0.0.1 --port ${port} --strictPort --outDir dist-mock`,
    url: `http://127.0.0.1:${port}`,
    reuseExistingServer: false,
    env: { VITE_DATA_MODE: 'synthetic_mock' },
  },
});
