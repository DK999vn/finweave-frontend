// 63 câu production với model THẬT (lớp C). Chỉ chạy khi người chạy tự đặt khóa trong môi trường:
//   PowerShell:  $env:OPENROUTER_API_KEY="..."; $env:FW_REAL_GEMINI="1"; node --test tests/prod-bugs/m3-gemini-that.test.ts
//   (hoặc GEMINI_API_KEY để gọi thẳng Google). Thêm $env:OPENROUTER_MODEL="deepseek/deepseek-v4.1-flash" để thử model khác.
//   So sánh nhiều model: node tests/prod-bugs/bench-models.ts
// Test không đọc .env. Tốn khoảng 63–120 lượt gọi Gemini. Câu trả lời thay đổi giữa các lần chạy, nên đây là phép ĐO, không phải cổng CI.
import { test } from 'node:test';
import { runSuite } from './run-63.ts';

if (process.env.FW_REAL_GEMINI === '1' && (process.env.OPENROUTER_API_KEY || process.env.GEMINI_API_KEY)) {
  runSuite('real');
} else {
  test('[M3] 63 câu với Gemini thật', { skip: 'Chưa đặt FW_REAL_GEMINI=1 và OPENROUTER_API_KEY (hoặc GEMINI_API_KEY) trong môi trường' }, () => {});
}
