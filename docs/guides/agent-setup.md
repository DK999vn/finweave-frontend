# Thiết lập AI agent cho FinWeave (Claude Code, Antigravity)

Cập nhật 29/11/2026. Áp dụng cho mọi thành viên dùng Claude Code hoặc Antigravity trên repo này.

## 1. Luật nằm ở đâu
- Luật dùng chung: [`AGENTS.md`](../../AGENTS.md) ở gốc repo, cộng [`finweave-backend/AGENTS.md`](../../finweave-backend/AGENTS.md) và [`finweave-web/AGENTS.md`](../../finweave-web/AGENTS.md).
- **Claude Code** đọc `AGENTS.md` khi repo không có `CLAUDE.md`. **Antigravity** đọc `AGENTS.md` ở thư mục workspace và các thư mục cha tới gốc repo.
- Không tạo `CLAUDE.md`, `GEMINI.md` hay `.agents/rules/` lặp lại nội dung `AGENTS.md`. Ghi chú cá nhân để trong `CLAUDE.local.md` (đã có trong `.gitignore`).
- Luật trong `AGENTS.md` chỉ là lời dặn, agent vẫn có thể làm sai. Rào chắn thật nằm ở mục 2 và 3; GitHub hiện chưa chặn được gì (mục 4).

## 2. Claude Code
- `.claude/settings.json` (đã commit) có sẵn:
  - **Chặn:** đọc và sửa `.env`, `.env.local`, `.env.*.local`, thư mục `.local/`, file `*secret*.json`, `*credential*.json`, `*.pem`, `*.key`; `git push --force`; mọi lệnh `wrangler`.
  - **Hỏi trước:** `git push`, `git reset --hard`, `git clean`, `rm -rf`, thêm/gỡ/nâng cấp package.
  - **Cho phép không hỏi:** `pnpm typecheck`, `pnpm test`, `pnpm build`, `pnpm build:admin`, `pnpm verify:pins`, `node tools/export-submission.mjs --check`.
- Kiểm tra luật đang áp dụng bằng lệnh `/permissions`.
- Giới hạn: luật `Read` chặn công cụ đọc file của Claude và các lệnh như `cat`, `head`, `tail`, nhưng không chặn một script Node hay Python tự mở file. Muốn chặn ở cấp hệ điều hành thì bật sandbox của Claude Code.
- Cấu hình cá nhân để trong `.claude/settings.local.json` (đã có trong `.gitignore`).

## 3. Antigravity
Quyền của Antigravity cấu hình trong ứng dụng, không nằm trong repo. Mỗi thành viên tự làm một lần:
1. **Permission preset:** *Settings → General → Global Permissions → Permission Preset*. Với repo này chọn **Request Review** (hỏi trước mọi lệnh terminal, chỉ truy cập file trong workspace). Muốn áp dụng riêng cho FinWeave thì đặt ở *Settings → Projects* (dự án mới mặc định *Inherit Global*). Không dùng *Turbo*.
2. **Strict Mode:** trong Settings, tìm "Strict" và bật, để agent tôn trọng `.gitignore`.
3. **Deny list:** tài liệu Antigravity chưa ghi rõ chỗ sửa danh sách Allow/Ask/Deny trong bản desktop; vị trí thay đổi theo phiên bản. Trong Settings, tìm "Deny". Nếu có ô danh sách chặn, thêm các dòng sau (đường dẫn tính từ thư mục workspace; `command(...)` khớp theo tiền tố):
   ```text
   read_file(.env)
   read_file(finweave-web/admin/.env.local)
   read_file(.local/)
   write_file(.git/)
   command(git push --force)
   command(git push -f)
   command(wrangler)
   command(npx wrangler)
   ```
   Nếu phiên bản của bạn chỉ có ô "Deny List Terminal Commands", nhập các lệnh `git push --force`, `git push -f`, `wrangler`, `npx wrangler`. Khi agent xin đọc `.env` hay `.local/`, luôn chọn từ chối ở thẻ xin quyền.
4. **Kiểm tra:** yêu cầu agent "đọc file .env". Kết quả đúng là bị chặn hoặc agent phải xin quyền.

## 4. GitHub
**Tình trạng ngày 29/11/2026:** repo `DK999vn/finweave-frontend` là repo private trên gói không thực thi luật bảo vệ nhánh.
- *Settings → Branches*: đã có luật cho `main` nhưng GitHub báo **Not enforced**. Push thẳng lên `main` vẫn được.
- *Settings → Environments*: đã có environment **Production** (tên không phân biệt hoa thường, khớp `environment: production` trong workflow), chỉ cho deploy từ nhánh được bảo vệ (`main`). Repo private không có mục *Required reviewers*, nên deploy **không chờ ai duyệt**.
- Deploy vẫn tự động: **mỗi lần có code mới vào `main` và biến `ENABLE_CLOUDFLARE_DEPLOY` là `true`, production đổi ngay.**

Vì vậy:
1. **Chỉ người được merge hoặc push vào `main`.** Agent chỉ làm trên nhánh riêng và mở PR; người kiểm tra rồi bấm merge trên GitHub.
2. **Đóng băng sau khi nộp bài:** *Settings → Secrets and variables → Actions → Variables*, đặt `ENABLE_CLOUDFLARE_DEPLOY` = `false` ngay sau khi nộp ngày 03/12/2026; bật lại sau ngày 11/12/2026.
3. Luật bảo vệ nhánh và người duyệt deploy sẽ có hiệu lực nếu sau này repo chuyển sang public (không làm trước ngày 11/12/2026 vì thể lệ cấm chia sẻ mã nguồn cho đội khác) hoặc lên gói có hỗ trợ.

## 5. Quy trình làm việc với agent
1. Mỗi việc là một task (GitHub Issue) ghi rõ: mã task, FR/UC liên quan, file cần đọc, định nghĩa "xong", ai làm (người, Claude Code hay Antigravity).
2. Mỗi task một nhánh (`feat/…`, `fix/…`, `docs/…`) và một PR. **Không cho Claude Code và Antigravity sửa cùng một nhánh cùng lúc.**
3. Agent chạy các kiểm tra ở `AGENTS.md` mục 4 và điền mẫu PR. Người duyệt rồi mới merge.
4. Merge vào `main` thì CI chạy lại và **tự deploy production** nếu qua cổng chất lượng.
5. Muốn đổi luật làm việc thì sửa `AGENTS.md` trong một PR riêng.

## 6. Để sau ngày 11/12/2026
- Đưa file secret thật ra ngoài thư mục repo (cho `FW_SECRET_FILE` trỏ tới thư mục ngoài workspace), để agent không thể thấy.
- Chạy bộ đánh giá AI (`docs/agent/evaluation-cases.json`) trong CI cho các PR đụng tới AI.
- Lập backlog trên GitHub Issues; viết lại bộ tài liệu theo 14 hạng mục; dọn tài liệu và script cũ.
