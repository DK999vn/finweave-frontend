# Runbook: Qua 26 gio khong co heartbeat tu fw-backup

- **Muc do:** P2 (`nfr-operations.md` §7, ADR-0017)
- **Dau hieu:** Khong thay job `fw-backup` hoan thanh thanh cong trong 26 gio qua.

## 1. Kiem tra va chay lai
1. Xem log Cloud Scheduler (`fw-backup-nightly`) va Cloud Run Job `fw-backup` xem co bi chan boi `EGRESS_BUDGET_EXCEEDED` hay `CADENCE_SKIP_ODD_DAY` (binh thuong khi DB 50–100 MB).
2. Neu la loi that, chay lai thu cong:
   ```bash
   gcloud run jobs execute fw-backup --project=finweave-run --region=asia-southeast1
   ```
3. Doi chieu them Runbook R4 (`docs/operations/runbooks/backup-failed.md`).
