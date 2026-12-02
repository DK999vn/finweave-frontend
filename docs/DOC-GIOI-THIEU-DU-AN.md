# Đọc gì để nắm dự án FinWeave

> Lập 01/12/2026, sau khi rà toàn bộ 512 tài liệu trong repo. Chọn theo hai tiêu chí: **còn khớp với code đang chạy** và **ngày cập nhật gần nhất (29/11–01/12/2026)**.
> Mục lục đầy đủ của thư mục `docs/` là [README.md](README.md).

## 1. Nếu chỉ đọc 4 file (khoảng 30 phút)

| # | Tài liệu | Trả lời câu hỏi |
|---|---|---|
| 1 | [product/product-overview.md](product/product-overview.md) | FinWeave là gì, hai tính năng cốt lõi, các phân hệ |
| 2 | [product/prd.md](product/prd.md) (PRD v6.0) | Làm cho ai, vì sao, phạm vi gì |
| 3 | [../ARCHITECTURE.md](../ARCHITECTURE.md) | Hệ thống ghép với nhau thế nào (1 trang tóm tắt) |
| 4 | [domain/glossary.md](domain/glossary.md) | Các từ như "Tiêu được", "Plan & Aim", "sổ cái" nghĩa là gì |

## 2. Nắm sản phẩm và yêu cầu (cho người làm sản phẩm, giám khảo, người kiểm thử)

| Tài liệu | Nội dung |
|---|---|
| [product/use-cases.md](product/use-cases.md) (v7.0) | Các tình huống sử dụng chi tiết |
| [requirements/srs.md](requirements/srs.md) (v5.0) | Đặc tả yêu cầu phần mềm; yêu cầu chức năng chi tiết theo màn hình nằm trong [requirements/fr/](requirements/fr/) (01 landing → 09 quyền riêng tư và quản trị) |
| [requirements/constraints.md](requirements/constraints.md) | Ràng buộc pháp lý, chi phí, nhà cung cấp |
| [requirements/fr-rationale.md](requirements/fr-rationale.md) | Lý do đằng sau từng yêu cầu |
| [planning/momo-contest-masterplan.md](planning/momo-contest-masterplan.md) | Định vị sản phẩm cho cuộc thi MoMo TechDay (kế hoạch, không phải đặc tả) |

## 3. Nắm kỹ thuật (cho lập trình viên)

Đọc theo thứ tự:

1. [../AGENTS.md](../AGENTS.md): luật làm việc trong repo (cho cả người và AI agent)
2. [architecture/architecture-overview.md](architecture/architecture-overview.md): kiến trúc tổng thể
3. [adr/README.md](adr/README.md): 22 quyết định kiến trúc, mỗi quyết định một file ngắn
4. [architecture/code-structure.md](architecture/code-structure.md): module và ranh giới trong code
5. [architecture/logic-module.md](architecture/logic-module.md) và [data/logical-data-model.md](data/logical-data-model.md): mô tả code đang chạy. Cả hai ghi rõ là bản chụp sau các sprint trước, nên có thể lệch so với code mới nhất.

Thiết kế chi tiết theo chủ đề (mỗi file là bản đã chốt v1.1 ngày 29/11/2026):

| Chủ đề | Tài liệu |
|---|---|
| Dữ liệu, sổ cái, mã hóa | [data/data-design.md](data/data-design.md) |
| API và hợp đồng | [contracts/api-design.md](contracts/api-design.md) |
| Bảo mật | [security/security-design.md](security/security-design.md) |
| AI: model, agent, kiểm soát | [agent/ai-design.md](agent/ai-design.md) |
| Hành vi: trạng thái, thuật toán, job | [domain/behavior.md](domain/behavior.md) |
| UX/UI và design system | [design/ux-ui.md](design/ux-ui.md) |
| Độ tin cậy, phát hành, tuân thủ | [architecture/reliability-release-compliance.md](architecture/reliability-release-compliance.md) |
| Chiến lược kiểm thử | [testing/test-strategy.md](testing/test-strategy.md) |
| SLO, giám sát, sao lưu | [operations/nfr-operations.md](operations/nfr-operations.md) |
| Deploy, CI/CD, hạ tầng | [operations/deploy-infrastructure.md](operations/deploy-infrastructure.md) |
| Sự cố thường gặp | [operations/runbooks/](operations/runbooks/) |

## 4. Tiến độ và việc đang làm

| Tài liệu | Nội dung |
|---|---|
| [planning/implementation-plan.md](planning/implementation-plan.md) | Kế hoạch triển khai theo module (M00–M10), nằm trong [planning/modules/](planning/modules/) |
| [planning/feedback.md](planning/feedback.md) | Góp ý của chủ dự án khi thử bản chạy, kèm trạng thái sửa |

## 5. Chạy thử

[guides/local-quickstart.md](guides/local-quickstart.md) hướng dẫn chạy trên máy cá nhân. Bản này ghi ngày 27/11 và nhắc các file `.cmd` đã chuyển vào `scripts/windows/`, trong khi các file `Start-*.cmd` vẫn nằm ở thư mục gốc. Hãy kiểm tra lại trước khi gửi.

## Không nên gửi

- [../README.md](../README.md): mô tả kiến trúc cũ. Còn ghi Gemini 1.5 Pro, Cloudflare D1, Grafana Cloud, Resend và "90 bảng", không còn khớp code hiện tại.
- `docs/course/`: báo cáo phân tích môn học (28/10), không phải tài liệu sản phẩm.
- `docs/planning/momo-contest-masterplan.md` là kế hoạch dự thi, không phải đặc tả; nếu lệch với SRS thì SRS đúng.
