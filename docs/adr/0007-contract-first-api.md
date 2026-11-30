# ADR-0007. Hợp đồng API viết trước, kiểu operation-RPC; tool của AI là operation

- **Trạng thái:** Đã chấp nhận
- **Ngày:** 29/11/2026
- **Nguồn chi tiết:** api-design.md D-API-01…08

## Bối cảnh

Có 41 route nằm ngoài hợp đồng, trong đó `/v2/ai/tool-execute` cho client gọi thẳng tool ghi dữ liệu không schema, không idempotency.

## Quyết định

OpenAPI 3.1 ghim phiên bản là nguồn gốc: `POST /v2/operations/{operationId}` với envelope chung (`requestId`, `workspaceId`, `input`, `mutation`). Validator biên dịch sẵn bằng ajv. Spectral và oasdiff trong CI. Chỉ thêm, không phá; buộc phá thì giữ revision trước 14 ngày. Mỗi tool của AI là một operation, có `x-fw-risk`, `x-fw-undoable`, `x-fw-step-up`. Client sinh kiểu bằng `openapi-typescript`.

## Phương án đã cân nhắc

Sinh hợp đồng từ code (`@hono/zod-openapi`) (loại: hợp đồng chạy theo code, AI dễ làm lệch) · REST thuần theo tài nguyên (loại: không khớp 1–1 với use case và tool).

## Hệ quả

Đổi API phải sửa hợp đồng trước; CI chặn thay đổi phá vỡ.
