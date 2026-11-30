# Runbook R4: Backup that bai hoac can khoi phuc du lieu (P1-13)

- **Muc do:** P2 (loi 1 lan / qua 26h khong co heartbeat) · SEV1/SEV2 (can khoi phuc du lieu)
- **Thoi gian muc tieu:** RPO <= 24h (PITR 6h tren Neon), RTO <= 1 ngay (`NFR-21`)

## 1. Kiem tra nhanh
1. Xem log Cloud Run Job `fw-backup` trong Cloud Logging (`EGRESS_BUDGET_EXCEEDED`, `DB_SIZE_UPGRADE_REQUIRED`, hay loi ket noi R2/Neon).
2. Kiem tra dung luong & bang thong Neon trong Neon Console.

## 2. Cam mau va xu ly
- Neu loi tam thoi mang/Neon, chay lai job thu cong:
  ```bash
  gcloud run jobs execute fw-backup --region=asia-southeast1
  ```
- Neu `EGRESS_BUDGET_EXCEEDED` hoac `DB_SIZE_UPGRADE_REQUIRED`: chuyen lich hoac nang goi Neon Launch roi chay lai.
- Neu su co trong 6 gio gan nhat: dung PITR cua Neon tao branch moi tai thoi diem truoc su co (`nfr-operations.md` §9.3).
- Neu can dien tap hoac khoi phuc tu R2 (R4):
  ```bash
  gcloud run jobs execute fw-backup --region=asia-southeast1 --args=restore-drill
  ```
