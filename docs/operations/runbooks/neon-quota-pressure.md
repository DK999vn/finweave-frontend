# Runbook: Neon Free cham nguong 70% hoac 90% CU-gio / bang thong ra

- **Muc do:** P2 (70%) · P1 (90%) (`nfr-operations.md` §10.2)
- **Dau hieu:** Neon compute hours (100 CU-h/thang) hoac egress (5 GB/thang) vuot 70% / 90%.

## 1. Kiem tra nhanh
1. Mo Neon Console -> Monitoring, kiem Compute co tat sau 5 phut khong co request hay dang thuc lien tuc.
2. Kiem log xem `/internal/tick` hoac `/ready` co bi goi qua thuong xuyen khong (phai <= 1 lan/gio).

## 2. Hanh dong
- Neu **70%**: kiem tra lai tan suat health/cron; chuan bi chuyen Neon sang goi Launch neu tai that tiep tuc tang.
- Neu **90%**: chuyen project Neon sang goi Launch ngay (giu scale-to-zero) de tranh DB bi dung giua thang; giam nhip dump hoac dung `fw-backup` tam thoi theo `budget.mjs`.
