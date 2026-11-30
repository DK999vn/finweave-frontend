# Runbook: API 5xx outage tren Cloud Run (`fw-user` / `fw-ops`)

- **Muc do:** P1 (`SEV1`/`SEV2`)
- **Dau hieu:** Ty le loi `5xx` vuot 5% trong 5 phut.

## 1. Kiem tra nhanh
1. Xem Cloud Logging filter `resource.type="cloud_run_revision" severity>=ERROR`.
2. Kiem tra `https://finweave.pages.dev/health` va `https://finweave.pages.dev/v2/...` (hay xem bang Grafana deploy annotations xem co vua deploy revision moi khong).

## 2. Cam mau (toi da 5 lenh)
```bash
gcloud run revisions list --service=fw-user --region=asia-southeast1 --limit=5
gcloud run services update-traffic fw-user --region=asia-southeast1 --to-revisions=<PREVIOUS_REV>=100
gcloud run services update-traffic fw-ops --region=asia-southeast1 --to-revisions=<PREVIOUS_OPS_REV>=100
```
