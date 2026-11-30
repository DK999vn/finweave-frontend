# Runbook R5: Mo lai backend sau khi bi ngat chi tieu 5 USD (P1-15)

- **Muc do:** P1 (`CON-B02` tran cung 5 USD/thang)
- **Dau hieu:** Email `[P1] GCP spend cap $5 hit`, Cloudflare Gateway tra `403/502`, ingress cua `fw-user` va `fw-ops` da doi sang `internal`.

## 1. Kiem tra nguyen nhan (truoc khi mo lai)
1. Mo Google Cloud Billing -> Reports cho project `finweave-run`, xem dich vu nao dot chi phi (bang thong ra hay so instance).
2. Kiem tra log tan cong / loi vong lap trong Cloud Logging; khac phuc hoac bat `DEPLOY_FREEZE=true` neu can.

## 2. Mo lai hai service Cloud Run (toi da 5 lenh)
```bash
gcloud run services update fw-user --project=finweave-run --region=asia-southeast1 --ingress=all
gcloud run services update fw-ops --project=finweave-run --region=asia-southeast1 --ingress=all
```

## 3. Xac minh sau khi mo lai
```bash
curl -fsS https://finweave.pages.dev/health
```
