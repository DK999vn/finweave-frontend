# API T1 — revision005 / Agent execution modes

> **Trạng thái Hiện hành (17/11/2026): ĐÃ TRIỂN KHAI & ĐANG VẬN HÀNH TRÊN PRODUCTION**
> Hợp đồng `FW-API-T1-D1J2-005` đã được nạp và ghim chặt (pinned SHA-256) vào mã nguồn Fastify Backend (`finweave-backend/src/runtime/contracts.ts`) và Frontend Web Client (`finweave-web/src/services/real-transport.ts`):
> - **153 operations / 634 schemas**, `contractVersion: 2.0.0`.
> - Mọi phản hồi HTTP đều gắn header bảo chứng: `X-FW-Contract-Revision: FW-API-T1-D1J2-005`.
> - Tích hợp đầy đủ các modes: `deterministic` (toán học không ảo giác), `hosted_model` (Google Gemini API qua server proxy), và `scripted_mock` (cho unit tests).
> - Kiểm tra toàn vẹn tự động qua `node scripts/verify-pins.ts` đạt kết quả PASS 100%.

`result.mode` trong getConversation/listMessages/sendAssistantMessage/getAssistantMessage/cancelAssistantMessage được mở từ const scripted_mock thành enum scripted_mock/deterministic/local_model/hosted_model. Scripted fixture cũ vẫn hợp lệ; mode mới chỉ khi thực sự chạy đúng adapter. processingKind rule/single_tool/agent/scripted vẫn riêng: cách xử lý khác nơi thực thi. Mode không cấp quyền egress hoặc xác nhận real ready.

Agent toolCalls output được bound integer0..8 ở mọi projection AgentRun; model rounds ở private checkpoint, không thêm wire field. Counter âm/vượt8 là lỗi implementation, không clamp để PASS. Run state vẫn queued/reading/awaiting_user/simulating/draft_ready/completed/partial/failed/cancelled; không thêm planning/paused enum.

Inputs, routes, auth/permissions, money fields, database DB005 giữ nguyên. [Agent architecture](../../agent/README.md) định nghĩa guards/budgets/grounded rendering. Backend Fastify, Model Gemini LLM, Frontend Web Client và Cổng Ops Admin đều đã vận hành và kiểm thử đạt trên Production.
