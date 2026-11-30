# Mục lục tài liệu FinWeave

> **Cập nhật 29/11/2026 (tối).** Bộ tài liệu hiện hành: [PRD v6.0](product/prd.md), [Use Cases v7.0](product/use-cases.md), [SRS v5.0](requirements/srs.md) (yêu cầu chức năng chi tiết trong [`requirements/fr/`](requirements/fr/)), [Từ điển thuật ngữ](domain/glossary.md), [ARCHITECTURE.md](../ARCHITECTURE.md), [ADR](adr/README.md), 15 tài liệu thiết kế ở bảng dưới, và [Kế hoạch triển khai code](planning/implementation-plan.md).
>
> Lưu ý: thư mục `docs/_archive/` được nhắc ở các mục bên dưới hiện **không còn trên đĩa** (mất trong đợt dọn ngày 27/11). Bản cũ vẫn khôi phục được từ lịch sử git.

## Đọc gì trước

> **AI agent và thành viên mới:** bắt đầu từ [`AGENTS.md`](../AGENTS.md), rồi [`ARCHITECTURE.md`](../ARCHITECTURE.md).

| Thứ tự | Tài liệu | Trạng thái |
|---|---|---|
| 1 | [PRD v6.0](product/prd.md), [Use Cases v7.0](product/use-cases.md), [SRS v5.0](requirements/srs.md), [Từ điển thuật ngữ](domain/glossary.md) | Hiện hành từ 29/11 |
| 2 | [AGENTS.md](../AGENTS.md), [ARCHITECTURE.md](../ARCHITECTURE.md), [ADR](adr/README.md) | Luật làm việc, kiến trúc, quyết định |
| 3 | [Kế hoạch triển khai code](planning/implementation-plan.md) | Thứ tự việc cho agent coding |
| 4 | Tài liệu thiết kế (bảng dưới) | Đã chốt v1.1 + ghi chú v1.2, ngày 29/11 |
| 5 | [Chạy local](guides/local-quickstart.md) | Hướng dẫn. Hướng dẫn deploy cũ đã lỗi thời |
| 6 | [Masterplan MoMo TechDay](planning/momo-contest-masterplan.md), [Masterplan AI](planning/ai-plan-masterplan.md) | Kế hoạch cũ, chưa phải đặc tả |

## Tài liệu thiết kế

Ngày 29/11/2026 đội brainstorm và chốt 15 tài liệu thiết kế trong hai thư mục tạm: **"thư mục A"** (11 file vi mô) và **"thư mục B"** (4 file vĩ mô). Hai thư mục đó đã được xóa sau khi chuyển file về đúng chỗ. Trong nội dung các file, cụm "thư mục A/B", "file A" và tên file cũ là ghi chép lịch sử; bảng dưới cho biết chúng nằm đâu.

| Tên cũ | Đường dẫn hiện tại | Nội dung |
|---|---|---|
| A/Constraints.md | [requirements/constraints.md](requirements/constraints.md) | Ràng buộc pháp lý, chi phí, nhà cung cấp, đội |
| A/Data.md | [data/data-design.md](data/data-design.md) | Thiết kế dữ liệu, sổ cái, mã hóa, thời hạn lưu |
| A/Lớp và đối tượng.md | [architecture/code-structure.md](architecture/code-structure.md) | Module, ranh giới, cấu trúc code |
| A/Hành vi.md | [domain/behavior.md](domain/behavior.md) | Máy trạng thái, thuật toán, job, lỗi, AI |
| A/API.md | [contracts/api-design.md](contracts/api-design.md) | Thiết kế API, lỗi, SSE, phiên bản |
| A/Security.md | [security/security-design.md](security/security-design.md) | Xác thực, phiên, 30 kiểu tấn công, khóa |
| A/AI.md | [agent/ai-design.md](agent/ai-design.md) | Model, agent, giọng nói, bằng chứng, quản trị AI |
| A/UXUI.md | [design/ux-ui.md](design/ux-ui.md) | Điều hướng, design system, PWA, landing |
| A/Test.md | [testing/test-strategy.md](testing/test-strategy.md) | Chiến lược kiểm thử |
| A/NF & Operation.md | [operations/nfr-operations.md](operations/nfr-operations.md) | SLO, quan sát, cảnh báo, backup, chi phí |
| A/Deploy & Infastucture.md | [operations/deploy-infrastructure.md](operations/deploy-infrastructure.md) | Cloud Run, CI/CD, môi trường, rollback |
| B/Idea.md | [product/product-overview.md](product/product-overview.md) | Mô tả sản phẩm, hai cốt lõi, phân hệ |
| B/Idea bổ sung cho SRS.md | [requirements/fr-rationale.md](requirements/fr-rationale.md) | Nguồn và lý do của các FR, góp ý 3 vai |
| B/Các hạng mục Architecture mà chưa brainstorm.md | [architecture/reliability-release-compliance.md](architecture/reliability-release-compliance.md) | Độ tin cậy, phát hành, tuân thủ |
| B/Architectute.md | [architecture/architecture-overview.md](architecture/architecture-overview.md) | Kiến trúc vĩ mô, 14 điểm thay bản cũ |

Mỗi file có mục "Ghi chú v1.2" ở cuối: những dòng đó thay cho nội dung tương ứng phía trên.

## Cấu trúc

| Thư mục | Nội dung | Ghi chú |
|---|---|---|
| `idea/` | Ý tưởng gốc 06/10 (Đời 1, trích từ git cũ) và Baseline v4 (Đời 3) | File `2026-10-06-*` chỉ để tham chiếu lịch sử |
| `planning/` | Masterplan MoMo, masterplan AI, danh mục 46 nền tảng tham chiếu | Kế hoạch |
| `reviews/` | Rà soát bảo mật / hiệu năng (19–21/11), đánh giá 10 hạng mục (26/11) | |
| `guides/` | Hướng dẫn chạy, deploy và thiết lập AI agent | |
| `course/` | Phân tích môn học (28/10) | Tài liệu môn Information Systems Modeling and Design |
| `diagrams/` | Sơ đồ kiến trúc (PNG/SVG) và ảnh chụp site | Chuyển từ `artifacts/` |
| `architecture/`, `data/`, `contracts/`, `security/`, `design/`, `domain/`, `async/`, `agent/`, `frontend/`, `operations/`, `testing/`, `execution/` | Thiết kế chi tiết viết ở Đời 2 | **Vẫn mô tả phần lõi đang có trong code** (sổ cái, định danh, hợp đồng API, job, agent). Các đoạn nói về Android là lịch sử. ADR-005 và ADR-017 (Android) coi như đã bị thay thế bởi Baseline v4 |
| `product/` | `prd.md` (v5), `use-cases.md` (v6.0) và 3 file mà script đang đọc: `ai-agent-specification.md`, `backend-backlog.md`, `backend-requirement-coverage.csv` | Phần còn lại nằm ở `_archive/product/` |
| `requirements/` | `srs.md` (v4) | Glossary và context model cũ nằm ở `_archive/requirements/` |
| `sources/` | Chỉ giữ `contract-storage-map.json` (script đọc) và `market-normalization.md` | |
| `_archive/` | Tài liệu Đời 1–2 đã lệch so với Đời 3 | Xem bên dưới |

## Không được đổi tên hay di chuyển (code, test hoặc CI đang đọc)

- `contracts/v2-t1-r5/openapi.json` — backend **ghim hash** file này, sai là không khởi động.
- `contracts/{v1,v2,local-*}/**`
- `agent/**` — `agent-provider.ts` đọc khi chạy.
- `data/{physical,target-t1*}/**`
- `domain/golden-vectors.json` — `exact.test.ts` đọc.
- `async/job-registry.json`
- `design/interface-catalogue.md` — sinh bởi `audit-step*.ts`.
- `frontend/be19-*`
- `execution/**` — `evidence/` do script ghi vào, đã nằm trong `.gitignore`.
- `operations/**`
- `product/` (3 file kể trên), `sources/contract-storage-map.json`

`Dockerfile.backend` copy toàn bộ `docs/` vào image.

## Cần viết lại cho Đời 3

Bản cũ của các tài liệu sau nằm trong `_archive/`. Nên viết lại dựa trên Baseline v4, các masterplan và báo cáo đánh giá từ code:
- ~~SRS, use case~~: đã viết lại ngày 27/11 và cập nhật 28/11 thành [SRS v4.2](requirements/srs.md) và [Use Cases v6.2](product/use-cases.md). Glossary vẫn cần viết lại.
- ~~PRD~~: đã viết lại thành [PRD v5.2](product/prd.md). Scope, vision, business rules, risk register vẫn ở `_archive/product/`.
- Deployment topology: `_archive/architecture/deployment-topology.md`.

## `_archive/` chứa gì

| Mục | Lý do |
|---|---|
| `governance/`, `handover/` | Baseline, register, SHA256SUMS và bàn giao của quy trình Đời 2 |
| `requirements/`, `product/*` (trừ 3 file) | Phạm vi Đời 1–2: Android, nguồn giá `gold-api` / SSI; chưa có ví AI, mua sắm, RAG |
| `sources/*` (trừ 2 file) | Nguồn dữ liệu Đời 2: collector Android, email ngân hàng |
| `architecture/ARCH-*` | Báo cáo thay đổi và phương án của các bước ARCH-01→13 |
| `architecture/{android-collector,feasibility-sources,deployment-topology}.md`, `design/android-ui-specification.md`, `execution/android-*.md` | Android và topology cũ |
| `FinWeave-Production-Architecture-Report.md` | Báo cáo "production $0" ngày 17/11; đã được thay bằng `guides/huong-dan-deploy-0-dong.md` |

Danh sách đầy đủ đường dẫn cũ → mới: `../_archive/moves-2026-11-27-docs.json` và `moves-2026-11-27-docs-2.json`. Muốn khôi phục thì chuyển file về đúng đường dẫn cũ.
