# Runbook: Vi pham bat bien so cai hoac sai lech so lieu AI

- **Muc do:** P1 — `SEV1` (khong co error budget, `NFR-27`)
- **Dau hieu:** Log/metric bao `entry_group` mat can bang, loi niem phong so cai, hoac AI tra so khac engine.

## 1. Cam mau ngay lap tuc
1. Bat che do dong bang deploy (`DEPLOY_FREEZE=true`) va tat tinh nang AI/ghi qua feature flag hoac tam cat ingress neu can:
   ```bash
   gcloud run services update fw-user --project=finweave-run --region=asia-southeast1 --ingress=internal
   ```
2. Kiem tra niem phong va so cai tren Neon bang endpoint read-only hoac branch tam (khong `UPDATE`/`DELETE` but toan da niem phong).
3. Lap postmortem khong do loi trong 5 ngay (`docs/operations/postmortems/`).
