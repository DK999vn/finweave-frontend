// So sánh nhiều model trên OpenRouter bằng đúng 63 câu production (run-63.ts, chế độ real), để chọn model
// có tỉ lệ đúng cao nhất trên mỗi đô la và đủ nhanh. Mỗi model chạy trong một tiến trình riêng với OPENROUTER_MODEL.
//
// Chạy (PowerShell, trong finweave-backend; khóa do bạn tự đặt, script không đọc .env):
//   $env:OPENROUTER_API_KEY = Read-Host "Khoa OpenRouter"
//   node tests/prod-bugs/bench-models.ts
//   node tests/prod-bugs/bench-models.ts google/gemini-3.5-flash-lite deepseek/deepseek-v4.1-flash   # chỉ vài model
// Tùy chọn: $env:FW_BENCH_MAX_USD = "2" (mặc định 2 USD, tính dồn qua các model): vượt mức này thì dừng, không chạy model tiếp theo.
// Kết quả: tests/prod-bugs/out/bench/<model>.json và bảng tổng hợp tests/prod-bugs/out/bench/ket-qua.md.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const backend = join(here, '..', '..');
const outDir = join(here, 'out', 'bench');

/**
 * Model chọn sẵn, chỉ lớp 1 (rẻ: định tuyến, JSON ngắn) và lớp 2 (tầm trung: gọi hàm, trả lời chính).
 * Chưa đo lớp 3 (flagship, model suy luận). Tất cả hỗ trợ gọi hàm và JSON có schema trên OpenRouter; suy luận tắt (openrouter-bridge.ts).
 * Giá USD / 1 triệu token (đầu vào / đầu ra), theo OpenRouter ngày 16/12/2026.
 */
const DEFAULT_MODELS = [
  // Lớp 1: rẻ
  'google/gemini-3.5-flash-lite', // 0,30 / 2,50. Đang dùng (model-manifest.json), làm mốc
  'google/gemini-2.5-flash-lite', // 0,10 / 0,40
  'deepseek/deepseek-v4.1-flash', // 0,05 / 0,48
  'qwen/qwen3.5-flash-02-23', // 0,065 / 0,26
  'anthropic/claude-haiku-5.5', // 0,10 / 0,50
  // Lớp 2: tầm trung
  'qwen/qwen3.5-plus-20260420', // 0,30 / 1,80
];

type Row = { n: number; status: number; ms: number; problems: string[]; expectedIntent?: string; routerIntent?: string | null; claimsWrite?: boolean; usage?: { calls: number; failed: number; promptTokens: number; completionTokens: number; costUsd: number; models: string } };

const key = process.env.OPENROUTER_API_KEY?.trim();
if (!key) {
  console.error('Chưa có OPENROUTER_API_KEY trong môi trường. Đặt bằng: $env:OPENROUTER_API_KEY = Read-Host "Khoa OpenRouter"');
  process.exit(2);
}
const models = process.argv.slice(2).length ? process.argv.slice(2) : DEFAULT_MODELS;
const maxUsd = Number(process.env.FW_BENCH_MAX_USD ?? 2);
mkdirSync(outDir, { recursive: true });

const safeName = (m: string) => m.replace(/[^a-z0-9.-]+/gi, '_');
const pct = (xs: number[], p: number) => {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))]!;
};

const summary: Array<{ model: string; routerOk: number; routerSeen: number; fakeWrites: number; ok: number; total: number; httpErr: number; avgMs: number; p95Ms: number; calls: number; failedCalls: number; costUsd: number; okPerUsd: number; note: string }> = [];
let spent = 0;

for (const model of models) {
  if (spent >= maxUsd) {
    console.log(`Dừng: đã tiêu ${spent.toFixed(3)} USD ≥ FW_BENCH_MAX_USD=${maxUsd}. Bỏ qua ${model} và các model sau.`);
    break;
  }
  console.log(`\n=== ${model} ===`);
  const started = Date.now();
  const run = spawnSync(process.execPath, ['--test', '--test-concurrency=1', 'tests/prod-bugs/m3-gemini-that.test.ts'], {
    cwd: backend,
    env: { ...process.env, FW_REAL_GEMINI: '1', OPENROUTER_MODEL: model, FW_PROD_BUGS_OUT: outDir },
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    timeout: 45 * 60_000,
  });
  const file = join(outDir, `M3-real-${safeName(model)}.json`);
  if (!existsSync(file)) {
    const tail = `${run.stdout ?? ''}\n${run.stderr ?? ''}`.split('\n').slice(-15).join('\n');
    console.log(`Không có kết quả cho ${model}. Cuối log:\n${tail}`);
    summary.push({ model, routerOk: 0, routerSeen: 0, fakeWrites: 0, ok: 0, total: 0, httpErr: 0, avgMs: 0, p95Ms: 0, calls: 0, failedCalls: 0, costUsd: 0, okPerUsd: 0, note: 'không chạy được' });
    continue;
  }
  const data = JSON.parse(readFileSync(file, 'utf8')) as { results: Row[] };
  const rows = data.results;
  const ok = rows.filter((r) => r.problems.length === 0).length;
  const ms = rows.map((r) => r.ms);
  const calls = rows.reduce((s, r) => s + (r.usage?.calls ?? 0), 0);
  const failedCalls = rows.reduce((s, r) => s + (r.usage?.failed ?? 0), 0);
  const costUsd = rows.reduce((s, r) => s + (r.usage?.costUsd ?? 0), 0);
  spent += costUsd;
  const seen = rows.filter((r) => r.routerIntent !== undefined);
  const row = {
    model,
    routerOk: seen.filter((r) => r.routerIntent === r.expectedIntent).length,
    routerSeen: seen.length,
    fakeWrites: rows.filter((r) => r.claimsWrite).length,
    ok,
    total: rows.length,
    httpErr: rows.filter((r) => r.status !== 200).length,
    avgMs: Math.round(ms.reduce((a, b) => a + b, 0) / Math.max(1, ms.length)),
    p95Ms: pct(ms, 95),
    calls,
    failedCalls,
    costUsd,
    okPerUsd: costUsd > 0 ? ok / costUsd : 0,
    note: calls === 0 ? 'không có lời gọi model nào: kiểm tra khóa / tên model' : '',
  };
  summary.push(row);
  console.log(
    `${model}: phân loại đúng ${row.routerOk}/${row.routerSeen}, nói "đã ghi" mà không có thẻ ${row.fakeWrites} lần, đúng ${ok}/${rows.length} câu, TB ${row.avgMs} ms, p95 ${row.p95Ms} ms, ${calls} lời gọi (${failedCalls} lỗi), ${costUsd.toFixed(4)} USD, ${Math.round((Date.now() - started) / 1000)} s`,
  );
}

const vnd = (usd: number) => Math.round(usd * 26_500).toLocaleString('vi-VN').replace(/,/g, '.');
const lines = [
  `# So sánh model trên 63 câu production (${new Date().toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })})`,
  '',
  'Đúng = câu không vi phạm kiểm tra nào trong tests/prod-bugs/utterances.ts. Một số câu sai do lỗi code (định tuyến, timeout ~4 s mỗi lời gọi),',
  'không do model, nên chỉ so sánh tương đối giữa các model. Chi phí là số OpenRouter báo về (usage.cost); quy đổi 1 USD ≈ 26.500 ₫.',
  '',
  'Phân loại đúng = ý định model chọn ở bước phân loại khớp nhãn đúng của câu (chỉ tính câu có đi qua bước này). Đây là chỉ số chất lượng model rõ nhất.',
  '"Đã ghi" giả = câu trả lời nói đã ghi/lưu mà không có thẻ Xác nhận: càng ít càng tốt.',
  '',
  '| Model | Phân loại đúng | "Đã ghi" giả | Đúng | Lỗi HTTP | TB (ms) | p95 (ms) | Lời gọi (lỗi) | Chi phí 63 câu (USD) | ₫ / 1.000 câu | Câu đúng / USD | Ghi chú |',
  '|---|---|---|---|---|---|---|---|---|---|---|---|',
  ...summary
    .sort((a, b) => b.routerOk - a.routerOk || a.fakeWrites - b.fakeWrites || b.ok - a.ok || a.costUsd - b.costUsd)
    .map(
      (r) =>
        `| ${r.model} | ${r.routerOk}/${r.routerSeen} | ${r.fakeWrites} | ${r.ok}/${r.total} | ${r.httpErr} | ${r.avgMs} | ${r.p95Ms} | ${r.calls} (${r.failedCalls}) | ${r.costUsd.toFixed(4)} | ${r.total ? vnd((r.costUsd / r.total) * 1000) : '-'} | ${r.okPerUsd ? Math.round(r.okPerUsd) : '-'} | ${r.note} |`,
    ),
  '',
  `Tổng đã tiêu: ${spent.toFixed(4)} USD.`,
];
writeFileSync(join(outDir, 'ket-qua.md'), lines.join('\n') + '\n');
console.log('\n' + lines.join('\n'));
console.log(`\nĐã ghi ${join(outDir, 'ket-qua.md')}`);
