# Runbook: `[P1] <target> không phản hồi /health`

Cảnh báo do Worker cron `finweave-edge-gateway` gửi (P1-14, `infra/cloudflare/cron.ts`): `/health` của Pages, backend `user` hoặc `ops` lỗi 2 lần liên tiếp (cách nhau 5 phút). `/health` không chạm DB, nên lỗi ở đây là process hoặc đường mạng hỏng, không phải DB ngủ.

## Dấu hiệu

- Email `[P1] pages|backend-user|backend-ops không phản hồi /health`, nội dung ghi HTTP status hoặc lỗi mạng.
- Người dùng thấy trang trắng, lỗi 502/503 hoặc không đăng nhập được.

## Kiểm gì trước

1. Mở `https://finweave.pages.dev/health`. Lỗi ở đây mà backend vẫn ổn thì là Pages hoặc gateway.
2. Cloud Run → service `fw-user` / `fw-ops` → tab Revisions: revision đang nhận traffic có `Ready` không; tab Logs: tìm `safeCode` (ví dụ `EDGE_SHARED_SECRET_REQUIRED`, `SECRET_FILE_INVALID`, `STARTUP_RECOVERY_FENCE`).
3. Nội dung email ghi `HTTP 401/403`: thường là ID token của `edge-invoker` hết quyền `run.invoker`, hoặc `EDGE_SHARED_SECRET` của Worker lệch với `FW_EDGE_SHARED_SECRET` của backend.
4. Ghi `EDGE_ID_TOKEN_UNAVAILABLE` hoặc lỗi mạng tới `oauth2.googleapis.com`: khóa `EDGE_INVOKER_KEY` của Worker bị thu hồi hoặc sai.

## Cầm máu

- Revision mới hỏng: chuyển 100% traffic về revision trước (Cloud Run → Revisions → Manage traffic).
- Lệch secret khi đang đổi: đặt lại `FW_EDGE_SHARED_SECRET_PREVIOUS` bằng giá trị cũ cho backend để nhận cả hai giá trị (P1-10), rồi đổi Worker.

## Sửa

- Sửa nguyên nhân theo `safeCode`, deploy revision mới qua pipeline, chờ email "đã phản hồi lại".

## Khi nào gọi người khác

- Không cầm máu được trong 30 phút, hoặc nghi lộ secret: báo owner, cân nhắc bật `DEPLOY_FREEZE` và đổi toàn bộ secret.
