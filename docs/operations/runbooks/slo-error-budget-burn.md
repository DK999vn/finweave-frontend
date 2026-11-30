# Runbook: Dot nhanh Error Budget hoac vuot SLO do tre

- **Muc do:** P2 (`nfr-operations.md` §4.3)
- **Dau hieu:** Burn rate 1h >= 14x hoac 6h >= 6x, hoac API p95 doc > 500ms / ghi > 800ms.

## 1. Kiem tra nhanh
1. Xem bang SLO trong Grafana xem chặng nao cham (cold start Cloud Run, Neon thuc day, hay Gemini/OCR).
2. Neu da dot > 50% error budget trong 7 ngay: tam dung ra tinh nang moi (`DEPLOY_FREEZE=true`) va uu tien sua do on dinh.

## 2. Giam tai / cam mau
- Neu nguyen nhan la tinh nang AI/OCR moi: tat feature flag tu cong Admin (`fw_ops.feature_flags`).
- Neu vua deploy revision moi gay cham: quay revision truoc (Runbook R2).
  ```bash
  gcloud run revisions list --service=fw-user --region=asia-southeast1 --limit=5
  ```
