# M02 · Đăng ký và đăng nhập

> SRS: [fr/02-auth.md](../../requirements/fr/02-auth.md) (FR-AUTH-01…15; tiêu chí chấp nhận nằm ở bảng "Tiêu chí chấp nhận" cuối file, 30 dòng tấn công ở security-design.md §6)
> Đọc chung: `AGENTS.md`; [fr/02](../../requirements/fr/02-auth.md); [security/security-design.md](../../security/security-design.md) (§4 đăng nhập, §5 phiên, §6 bảng tấn công, §8 khóa); [adr/0009-authentication.md](../../adr/0009-authentication.md).
> Code đang có: `finweave-backend/src/runtime/identity.ts`, `crypto.ts`, WebAuthn (`/v2/webauthn/*`); `finweave-web/src/features/Auth.tsx`. Đã làm ở kế hoạch cũ: P0-04 (cookie `__Host-`), P0-05 (đăng xuất), P0-06 (giới hạn OTP), P4-03 (mật khẩu, nhánh chờ gộp ở M00).
> Lưu ý: passkey đang lưu file cạnh secret (mất khi Cloud Run khởi động lại) → chuyển vào Postgres ở M02-T04.

## Bảng FR

| FR | Ưu tiên | Hiện trạng (30/11) | Thẻ |
|---|---|---|---|
| FR-AUTH-01 | Must | 🟨 có đăng ký; luật mật khẩu ở nhánh P4-03 | M02-T01 |
| FR-AUTH-02 | Must | 🟨 OTP 10 phút, 5 lần thử, gửi lại sau 60 giây (P0-06) | M02-T01 |
| FR-AUTH-03 | Must | 🟨 có đăng nhập mật khẩu + OTP | M02-T02 |
| FR-AUTH-04 | Must | 🔍 | M02-T01 |
| FR-AUTH-05 | Must | 🟨 có đặt lại mật khẩu | M02-T03 |
| FR-AUTH-06 | Should | 🟨 có passkey (WebAuthn đăng ký, đăng nhập) | M02-T04 |
| FR-AUTH-07 | Should | ⬜ | M02-T04 |
| FR-AUTH-08 | Must | 🟨 cookie `__Host-`, `SameSite=Lax` (P0-04); chưa có preauth, gia hạn theo hoạt động (P4-04) | M02-T02 |
| FR-AUTH-09 | Must | 🟨 có xác thực lại bằng passkey (step-up) | M02-T04 |
| FR-AUTH-10 | Must | 🔍 | M02-T03 |
| FR-AUTH-11 | Must | 🟨 có đăng xuất, thu hồi phiên (P0-05); chưa kiểm quản lý phiên | M02-T02 |
| FR-AUTH-12 | Must | ⬜ chưa có thư cảnh báo bảo mật | M02-T03 |
| FR-AUTH-13 | Must | ⬜ chưa có mã khôi phục | M02-T04 |
| FR-AUTH-14 | Must | ⬜ chưa có Turnstile; giới hạn tần suất mới có cho OTP | M02-T05 |
| FR-AUTH-15 | Must | 🟨 có kiểm từ cấm theo glossary §8 (P2-11) | M02-T05 |

---

### M02-T01 · Đăng ký, OTP, không lộ tài khoản có tồn tại (FR-AUTH-01, 02, 04)
- Trạng thái: ⬜
- Phụ thuộc: M00-T01 (đã gộp P4-03)
- Đọc: fr/02 §FR-AUTH-01, 02, 04 và bảng tiêu chí; security-design.md §4
- Xong khi:
  - [ ] Tiêu chí chấp nhận FR-AUTH-01, 02, 04 có test (dò OTP, gửi song song, dùng chéo mục đích; phản hồi giống nhau khi email có hoặc chưa có)
  - [ ] Toàn bộ test xanh
- Kết quả:

### M02-T02 · Đăng nhập hai bước, phiên, đăng xuất và quản lý phiên (FR-AUTH-03, 08, 11)
- Trạng thái: ⬜
- Phụ thuộc: M02-T01
- Đọc: fr/02 §FR-AUTH-03, 08, 11; security-design.md §5; kế hoạch cũ P4-04 (preauth, `X-FW-Activity`, CSRF đồng bộ, Fetch Metadata)
- Xong khi:
  - [ ] Tiêu chí chấp nhận FR-AUTH-03, 08, 11 có test (bảng §2.2 của fr/02)
  - [ ] Toàn bộ test xanh
- Kết quả:

### M02-T03 · Quên mật khẩu, khóa 24 giờ, thư cảnh báo (FR-AUTH-05, 10, 12)
- Trạng thái: ⬜
- Phụ thuộc: M02-T02
- Đọc: fr/02 §FR-AUTH-05, 10, 12; kế hoạch cũ P4-05, P4-09 (mật khẩu ứng dụng Gmail vào secret file)
- Xong khi:
  - [ ] Tiêu chí chấp nhận FR-AUTH-05, 10, 12 có test (đồng hồ giả cho 24 giờ; thư cảnh báo gửi qua `MailSink` giả)
  - [ ] Toàn bộ test xanh
- Kết quả:

### M02-T04 · Passkey, chỉ dùng passkey, mã khôi phục, xác thực lại (FR-AUTH-06, 07, 09, 13)
- Trạng thái: ⬜
- Phụ thuộc: M02-T02
- Đọc: fr/02 §FR-AUTH-06, 07, 09, 13; kế hoạch cũ P4-01 (`@simplewebauthn/server` theo ADR), P4-02 (mã khôi phục 80 bit)
- Xong khi:
  - [ ] Tiêu chí chấp nhận FR-AUTH-09, 13 (Must) có test; FR-AUTH-06, 07 (Should) có test hoặc ghi rõ để sau
  - [ ] Passkey lưu trong Postgres (migration mới), không còn ghi file
  - [ ] Toàn bộ test xanh
- Kết quả:

### M02-T05 · Chống bot, giới hạn tần suất, từ ngữ (FR-AUTH-14, 15)
- Trạng thái: ⬜
- Phụ thuộc: M02-T01
- Đọc: fr/02 §FR-AUTH-14, 15; security-design.md (Turnstile, giới hạn tần suất trong Postgres — kế hoạch cũ P4-07); glossary §8
- Xong khi:
  - [ ] Tiêu chí chấp nhận FR-AUTH-14, 15 có test; đủ 30 dòng bảng tấn công security-design §6 có test (kế hoạch cũ P4-12)
  - [ ] Toàn bộ test xanh
- Kết quả:
