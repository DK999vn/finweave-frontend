# Mục lục tài liệu FinWeave

> Dọn lại ngày 01/12/2026: đã xóa các tài liệu của giai đoạn Android, bàn giao và báo cáo cũ (khôi phục được từ lịch sử git). Chỉ còn bộ tài liệu hiện hành và các file mà code, test, CI hoặc Docker đọc.
>
> **Người mới:** đọc [DOC-GIOI-THIEU-DU-AN.md](DOC-GIOI-THIEU-DU-AN.md). **AI agent:** bắt đầu từ [../AGENTS.md](../AGENTS.md).

| Thư mục | Nội dung |
|---|---|
| `product/` | [product-overview](product/product-overview.md), [PRD v6.0](product/prd.md), [Use Cases v7.0](product/use-cases.md) |
| `requirements/` | [SRS v5.0](requirements/srs.md), [constraints](requirements/constraints.md), [lý do của các FR](requirements/fr-rationale.md), yêu cầu chức năng chi tiết trong `fr/` |
| `domain/` | [Từ điển thuật ngữ](domain/glossary.md), [hành vi hệ thống](domain/behavior.md), `golden-vectors.json` (test đọc) |
| `architecture/` | [Kiến trúc tổng thể](architecture/architecture-overview.md), [cấu trúc code](architecture/code-structure.md), [độ tin cậy và phát hành](architecture/reliability-release-compliance.md), [logic module](architecture/logic-module.md) |
| `adr/` | 22 quyết định kiến trúc |
| `data/` | [Thiết kế dữ liệu](data/data-design.md), [mô hình dữ liệu logic](data/logical-data-model.md); `physical/` và `target-t1-async/` do code đọc |
| `contracts/` | [Thiết kế API](contracts/api-design.md); `v2-t1-r5/openapi.json` là hợp đồng API, backend ghim hash nên không được sửa tay |
| `agent/` | [Thiết kế AI](agent/ai-design.md); các file `.json` và `prompt-template.md` do backend đọc khi chạy |
| `security/` | [Thiết kế bảo mật](security/security-design.md), [định danh và quyền](security/identity/identity-access-design.md) |
| `design/` | [UX/UI](design/ux-ui.md), [giao diện quản trị](design/admin-ui-specification.md), danh mục giao diện |
| `operations/` | [Phi chức năng và vận hành](operations/nfr-operations.md), [deploy và hạ tầng](operations/deploy-infrastructure.md), `runbooks/` |
| `testing/` | [Chiến lược kiểm thử](testing/test-strategy.md) |
| `planning/` | [Kế hoạch triển khai](planning/implementation-plan.md) và `modules/` (M00–M10), [góp ý khi thử](planning/feedback.md), [masterplan MoMo](planning/momo-contest-masterplan.md), [chuẩn bị sửa lỗi production](planning/sua-loi-production/README.md) (S0–S10) |
| `reviews/` | Đo lỗi production 15/12/2026: [kết quả đo](reviews/2026-12-15-do-loi-production.md), [nguyên nhân gốc](reviews/2026-12-15-root-cause.md) |
| `guides/` | [Chạy local](guides/local-quickstart.md), [thiết lập AI agent](guides/agent-setup.md) |
| `idea/` | [Baseline ý tưởng v4](idea/2026-11-21-baseline-v4-dai-phau-y-tuong.md) |
| `course/` | Báo cáo phân tích môn học (28/10) |

## Không được đổi tên hay di chuyển

Code, test hoặc Docker đang đọc các đường dẫn này:
- `contracts/v2-t1-r5/openapi.json`: backend ghim hash, sai là không khởi động.
- `agent/*.json`, `agent/prompt-template.md`
- `data/physical/**`, `data/target-t1-async/**`
- `domain/golden-vectors.json`, `async/job-registry.json`
- `operations/runbooks/**`
- `planning/modules/*.md`: có test đối chiếu với SRS.
- `contracts/v1/{logical.openapi.json,examples.json}`, `execution/traceability.md`: test Vitest của web (bản hợp đồng v1 cũ) còn đọc.
- `contracts/local-{assistant,business,finance,ops}/**`: các bộ test backend `test:assistant`, `test:business`, `test:finance`, `test:ops` (CI Verify) đọc.

`Dockerfile.backend` chỉ copy đúng 7 file trong `docs/`; thêm file runtime mới đọc thì phải mở thêm trong `.dockerignore`.
