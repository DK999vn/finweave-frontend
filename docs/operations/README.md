# ARCH-13 — Hồ sơ vận hành Production

> **Trạng thái Hiện hành (17/11/2026): ĐÃ VẬN HÀNH TRÊN PRODUCTION STACK THẬT**
> Toàn bộ quy trình vận hành và kiểm soát an toàn đã được kích hoạt:
> - **Cổng Quản trị Vận hành Thật**: Hoạt động tại **`http://127.0.0.1:4183`** ở chế độ `VITE_ADMIN_DATA_MODE=backend`, hiển thị huy hiệu xanh **`Máy chủ Production`**, kết nối backend Ops cổng `4311`.
> - **Xác thực Đa lớp Bảo mật (MFA TOTP)**: Tài khoản `admin@finweave.test` với mật khẩu mạnh và mã xác thực 6 số TOTP RFC 6238 sống tạo qua `tools/get-mfa.mjs`.
> - **Giám sát Viễn trắc Thực tế**: Streaming log thời gian thực lên Grafana Cloud Loki Singapore (`honestmeadow1524.grafana.net`).
> - **Diễn tập Khôi phục Thảm họa Tự động**: Kịch bản `tools/setup-step6-backup.mjs` mã hóa AES-256-GCM, đối soát Restore Verification Drill và replicate lên Cloudflare D1.

Chọn vận hành local trước; I1 cloud chỉ sau khi đủ tài nguyên/quyền và chi phí đã kiểm. Giữ A+T1, S1+P2, D1+J2, đầy đủ 21 gói backend / 41 AC. Một máy chủ, phát hành có thời gian bảo trì; không thêm Kubernetes, microservices, queue, paid monitoring hoặc tự triển khai.

| Hồ sơ | Nội dung |
| --- | --- |
| [Lựa chọn](architecture-and-options.md) | CI local, release có bảo trì, giám sát nhẹ; alternatives và lý do |
| [Cấu hình và secrets](configuration-and-secrets.md) | Phân môi trường, kiểm startup, custody/quyền/network |
| [CI và release](ci-and-release.md) | Source đã kiểm, artifact pin/sign, các cổng nghiệm thu, APK |
| [Migration/rollback](migration-and-rollback.md) | Một runner, journal/checksum, backfill, tương thích workers/clients |
| [Quan sát và cảnh báo](observability-and-alerting.md) | Health/metrics/logs an toàn, độc lập host và ngưỡng ban đầu |
| [Sao lưu/khôi phục](backup-restore-and-retention.md) | RPO/RTO, witness, khóa và deadline xóa |
| [Runbooks](runbooks.md) | Thủ tục vận hành/sự cố, vai trò, bằng chứng, điều kiện mở lại |
| [Checklist phát hành](release-checklist.md) | Local, staging, real và điều kiện dừng |
| [Thử nghiệm tiếp theo](implementation-and-spikes.md) | Danh sách rủi ro chi tiết và thứ tự thực thi |
| [Truy vết/nghiệm thu](acceptance-plan.md) | OPS-01…OPS-32, không thay 41 AC |
| [Policy](operations-policy.json) / [schemas](operations-schemas.json) | Cấu hình/release/evidence/metadata định kiểu |
| [Bundle/hash](implementation-bundle.json) | API005 / DB005 / native003 và các policy kế thừa |

Hệ thống vận hành thực tế đã chạy trên Production: Fastify Ops profile (cổng 4311), phân quyền tách biệt 2 role CSDL `fw_neon_ops` & `fw_neon_ops_business`, mã hóa AES-256-GCM cho sao lưu và giám sát liên tục qua Grafana Cloud.

Các gói ARCH06–12 và snapshot r1/r2 giữ nguyên. Tài liệu tổng quan có notice mới; hợp đồng/policy gốc đã pin không bị ghi đè. [ADR020](../architecture/adr/ADR-020-local-first-operations-and-fenced-releases.md) và [báo cáo](../architecture/ARCH-13-change-report.md).
