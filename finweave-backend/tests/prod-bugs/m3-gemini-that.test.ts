// 63 câu production với Gemini THẬT (lớp C). Chỉ chạy khi người chạy tự đặt khóa trong môi trường:
//   PowerShell:  $env:GEMINI_API_KEY="<khóa của bạn>"; $env:FW_REAL_GEMINI="1"; node --test tests/prod-bugs/m3-gemini-that.test.ts
// Test không đọc .env. Tốn khoảng 63–120 lượt gọi Gemini. Câu trả lời thay đổi giữa các lần chạy, nên đây là phép ĐO, không phải cổng CI.
import { test } from 'node:test';
import { runSuite } from './run-63.ts';

if (process.env.FW_REAL_GEMINI === '1' && process.env.GEMINI_API_KEY) {
  runSuite('real');
} else {
  test('[M3] 63 câu với Gemini thật', { skip: 'Chưa đặt FW_REAL_GEMINI=1 và GEMINI_API_KEY trong môi trường' }, () => {});
}
