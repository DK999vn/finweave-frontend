#!/usr/bin/env bash
# P1-06: Script dung ha tang GCP mot lan cho FinWeave (chay lai nhieu lan khong loi).
# Tai lieu: docs/operations/deploy-infrastructure.md (§7.4, §8, §13, §14.2, §15.1).
#
# Luu y §8 luat 3: KHONG ghi gia tri secret vao script nay; chu so huu nap secret thu cong
# vao Secret Manager va giu tong so version dang bat <= 6 de nam trong han muc mien phi.

set -euo pipefail

PROJECT_ID="${PROJECT_ID:-finweave-run}"
REGION="${REGION:-asia-southeast1}"
AR_REPO="${AR_REPO:-finweave}"
GITHUB_REPO="${GITHUB_REPO:-DK999vn/finweave-frontend}"
GITHUB_BRANCH="${GITHUB_BRANCH:-main}"
GITHUB_ENV="${GITHUB_ENV:-production}"
WIF_POOL="${WIF_POOL:-github-actions}"
WIF_PROVIDER="${WIF_PROVIDER:-github-oidc}"
BUDGET_TOPIC="${BUDGET_TOPIC:-fw-budget-alerts}"
BUDGET_GUARD_ROLE_ID="${BUDGET_GUARD_ROLE_ID:-finweaveBudgetGuard}"
SCHEDULER_TZ="${SCHEDULER_TZ:-Asia/Ho_Chi_Minh}"

log() {
  printf '[bootstrap] %s\n' "$*"
}

TMP_DIR="$(mktemp -d)"
trap 'rm -rf "$TMP_DIR"' EXIT

# 1. Bat cac API can thiet (idempotent).
log "Enabling required GCP APIs on project ${PROJECT_ID}..."
gcloud services enable \
  run.googleapis.com \
  artifactregistry.googleapis.com \
  secretmanager.googleapis.com \
  iam.googleapis.com \
  iamcredentials.googleapis.com \
  sts.googleapis.com \
  cloudscheduler.googleapis.com \
  cloudfunctions.googleapis.com \
  cloudbuild.googleapis.com \
  pubsub.googleapis.com \
  billingbudgets.googleapis.com \
  monitoring.googleapis.com \
  logging.googleapis.com \
  --project="${PROJECT_ID}" \
  --quiet

PROJECT_NUMBER="$(gcloud projects describe "${PROJECT_ID}" --format='value(projectNumber)')"
if [[ -z "${PROJECT_NUMBER}" ]]; then
  echo "ERROR: Could not resolve projectNumber for ${PROJECT_ID}" >&2
  exit 1
fi

# 2. Artifact Registry (luu 3 ban image gan nhat).
log "Ensuring Artifact Registry repository ${AR_REPO} in ${REGION}..."
if gcloud artifacts repositories describe "${AR_REPO}" \
  --location="${REGION}" \
  --project="${PROJECT_ID}" >/dev/null 2>&1; then
  gcloud artifacts repositories update "${AR_REPO}" \
    --location="${REGION}" \
    --project="${PROJECT_ID}" \
    --update-labels="app=finweave,env=prod,component=registry" \
    --quiet
else
  gcloud artifacts repositories create "${AR_REPO}" \
    --repository-format=docker \
    --location="${REGION}" \
    --project="${PROJECT_ID}" \
    --description="FinWeave backend and backup container images" \
    --labels="app=finweave,env=prod,component=registry" \
    --quiet
fi

AR_POLICY_FILE="${TMP_DIR}/ar-cleanup-policy.json"
cat > "${AR_POLICY_FILE}" <<'EOF'
[
  {
    "name": "keep-latest-3-versions",
    "action": { "type": "Keep" },
    "mostRecentVersions": { "keepCount": 3 }
  },
  {
    "name": "delete-older-versions",
    "action": { "type": "Delete" },
    "condition": {
      "tagState": "ANY",
      "olderThan": "0s"
    }
  }
]
EOF

gcloud artifacts repositories set-cleanup-policies "${AR_REPO}" \
  --location="${REGION}" \
  --project="${PROJECT_ID}" \
  --policy="${AR_POLICY_FILE}" \
  --no-dry-run \
  --quiet

# 3. 7 Service Accounts toi thieu quyen (§15.1).
ensure_service_account() {
  local name="$1"
  local display_name="$2"
  local description="$3"
  local email="${name}@${PROJECT_ID}.iam.gserviceaccount.com"

  if gcloud iam service-accounts describe "${email}" --project="${PROJECT_ID}" >/dev/null 2>&1; then
    log "Service account already exists: ${email}"
  else
    log "Creating service account: ${email}"
    gcloud iam service-accounts create "${name}" \
      --project="${PROJECT_ID}" \
      --display-name="${display_name}" \
      --description="${description}" \
      --quiet
  fi
}

ensure_service_account "fw-user-rt" "FinWeave User Runtime" "Runtime SA for Cloud Run service fw-user"
ensure_service_account "fw-ops-rt" "FinWeave Ops Runtime" "Runtime SA for Cloud Run service fw-ops"
ensure_service_account "fw-backup-rt" "FinWeave Backup Runtime" "Runtime SA for Cloud Run backup job fw-backup"
ensure_service_account "edge-invoker" "FinWeave Edge Invoker" "Cloudflare gateway invoker SA for Cloud Run services"
ensure_service_account "deployer" "FinWeave GitHub Deployer" "OIDC CI/CD deployer SA for Artifact Registry and Cloud Run"
ensure_service_account "grafana-reader" "FinWeave Grafana Reader" "Read-only Cloud Monitoring and Logging SA for Grafana"
ensure_service_account "budget-guard" "FinWeave Budget Guard" "Minimal SA to switch Cloud Run ingress to internal on spend cap"

# 4. Custom role + IAM bindings toi thieu (§7.4, §15.1).
log "Ensuring custom role ${BUDGET_GUARD_ROLE_ID} for budget-guard..."
if gcloud iam roles describe "${BUDGET_GUARD_ROLE_ID}" --project="${PROJECT_ID}" >/dev/null 2>&1; then
  gcloud iam roles update "${BUDGET_GUARD_ROLE_ID}" \
    --project="${PROJECT_ID}" \
    --title="FinWeave Budget Guard" \
    --description="Minimal role allowing budget-guard to inspect and restrict Cloud Run service ingress" \
    --permissions="run.services.get,run.services.update" \
    --stage="GA" \
    --quiet
else
  gcloud iam roles create "${BUDGET_GUARD_ROLE_ID}" \
    --project="${PROJECT_ID}" \
    --title="FinWeave Budget Guard" \
    --description="Minimal role allowing budget-guard to inspect and restrict Cloud Run service ingress" \
    --permissions="run.services.get,run.services.update" \
    --stage="GA" \
    --quiet
fi

log "Binding least-privilege IAM roles..."
gcloud projects add-iam-policy-binding "${PROJECT_ID}" \
  --member="serviceAccount:deployer@${PROJECT_ID}.iam.gserviceaccount.com" \
  --role="roles/run.developer" \
  --condition=None \
  --quiet

gcloud artifacts repositories add-iam-policy-binding "${AR_REPO}" \
  --location="${REGION}" \
  --project="${PROJECT_ID}" \
  --member="serviceAccount:deployer@${PROJECT_ID}.iam.gserviceaccount.com" \
  --role="roles/artifactregistry.writer" \
  --quiet

for rt_sa in fw-user-rt fw-ops-rt fw-backup-rt; do
  gcloud iam service-accounts add-iam-policy-binding "${rt_sa}@${PROJECT_ID}.iam.gserviceaccount.com" \
    --project="${PROJECT_ID}" \
    --member="serviceAccount:deployer@${PROJECT_ID}.iam.gserviceaccount.com" \
    --role="roles/iam.serviceAccountUser" \
    --quiet
done

gcloud projects add-iam-policy-binding "${PROJECT_ID}" \
  --member="serviceAccount:grafana-reader@${PROJECT_ID}.iam.gserviceaccount.com" \
  --role="roles/monitoring.viewer" \
  --condition=None \
  --quiet

gcloud projects add-iam-policy-binding "${PROJECT_ID}" \
  --member="serviceAccount:grafana-reader@${PROJECT_ID}.iam.gserviceaccount.com" \
  --role="roles/logging.viewer" \
  --condition=None \
  --quiet

gcloud projects add-iam-policy-binding "${PROJECT_ID}" \
  --member="serviceAccount:budget-guard@${PROJECT_ID}.iam.gserviceaccount.com" \
  --role="projects/${PROJECT_ID}/roles/${BUDGET_GUARD_ROLE_ID}" \
  --condition=None \
  --quiet

for svc in fw-user fw-ops; do
  if gcloud run services describe "${svc}" --region="${REGION}" --project="${PROJECT_ID}" >/dev/null 2>&1; then
    gcloud run services add-iam-policy-binding "${svc}" \
      --region="${REGION}" \
      --project="${PROJECT_ID}" \
      --member="serviceAccount:edge-invoker@${PROJECT_ID}.iam.gserviceaccount.com" \
      --role="roles/run.invoker" \
      --quiet
  else
    log "NOTE: Cloud Run service ${svc} not yet deployed; bind edge-invoker roles/run.invoker after first deploy."
  fi
done

if gcloud run jobs describe "fw-backup" --region="${REGION}" --project="${PROJECT_ID}" >/dev/null 2>&1; then
  gcloud run jobs add-iam-policy-binding "fw-backup" \
    --region="${REGION}" \
    --project="${PROJECT_ID}" \
    --member="serviceAccount:fw-backup-rt@${PROJECT_ID}.iam.gserviceaccount.com" \
    --role="roles/run.invoker" \
    --quiet
else
  log "NOTE: Cloud Run job fw-backup not yet deployed; bind fw-backup-rt roles/run.invoker after first deploy."
fi

# 5. Vo Secret Manager (KHONG chua gia tri bi mat; chi tao secret va gan quyen dung SA).
ensure_secret() {
  local secret_name="$1"
  local component="$2"
  shift 2

  if gcloud secrets describe "${secret_name}" --project="${PROJECT_ID}" >/dev/null 2>&1; then
    log "Secret shell already exists: ${secret_name}"
  else
    log "Creating secret shell: ${secret_name}"
    gcloud secrets create "${secret_name}" \
      --project="${PROJECT_ID}" \
      --replication-policy="automatic" \
      --labels="app=finweave,env=prod,component=${component}" \
      --quiet
  fi

  for sa in "$@"; do
    gcloud secrets add-iam-policy-binding "${secret_name}" \
      --project="${PROJECT_ID}" \
      --member="serviceAccount:${sa}@${PROJECT_ID}.iam.gserviceaccount.com" \
      --role="roles/secretmanager.secretAccessor" \
      --quiet
  done
}

ensure_secret "fw-user-config" "fw-user" "fw-user-rt"
ensure_secret "fw-user-providers" "fw-user" "fw-user-rt"
ensure_secret "fw-data-encryption-key" "fw-user" "fw-user-rt"
ensure_secret "fw-ops-config" "fw-ops" "fw-ops-rt"
ensure_secret "fw-edge-secret" "edge" "fw-user-rt" "fw-ops-rt"
ensure_secret "fw-cron-secret" "cron" "fw-user-rt" "fw-ops-rt"
ensure_secret "fw-backup-config" "fw-backup" "fw-backup-rt"

# 6. Workload Identity Federation cho GitHub Actions (chi nhan repo + nhanh main + environment production).
log "Ensuring Workload Identity Pool ${WIF_POOL} and OIDC provider ${WIF_PROVIDER}..."
if gcloud iam workload-identity-pools describe "${WIF_POOL}" \
  --location="global" \
  --project="${PROJECT_ID}" >/dev/null 2>&1; then
  log "Workload Identity Pool already exists: ${WIF_POOL}"
else
  gcloud iam workload-identity-pools create "${WIF_POOL}" \
    --location="global" \
    --project="${PROJECT_ID}" \
    --display-name="GitHub Actions" \
    --description="OIDC pool for FinWeave GitHub Actions" \
    --quiet
fi

WIF_CONDITION="assertion.repository=='${GITHUB_REPO}' && assertion.ref=='refs/heads/${GITHUB_BRANCH}' && assertion.environment=='${GITHUB_ENV}'"
WIF_MAPPING="google.subject=assertion.sub,attribute.repository=assertion.repository,attribute.ref=assertion.ref,attribute.environment=assertion.environment"

if gcloud iam workload-identity-pools providers describe "${WIF_PROVIDER}" \
  --workload-identity-pool="${WIF_POOL}" \
  --location="global" \
  --project="${PROJECT_ID}" >/dev/null 2>&1; then
  gcloud iam workload-identity-pools providers update-oidc "${WIF_PROVIDER}" \
    --workload-identity-pool="${WIF_POOL}" \
    --location="global" \
    --project="${PROJECT_ID}" \
    --issuer-uri="https://token.actions.githubusercontent.com" \
    --attribute-mapping="${WIF_MAPPING}" \
    --attribute-condition="${WIF_CONDITION}" \
    --quiet
else
  gcloud iam workload-identity-pools providers create-oidc "${WIF_PROVIDER}" \
    --workload-identity-pool="${WIF_POOL}" \
    --location="global" \
    --project="${PROJECT_ID}" \
    --display-name="GitHub OIDC" \
    --issuer-uri="https://token.actions.githubusercontent.com" \
    --attribute-mapping="${WIF_MAPPING}" \
    --attribute-condition="${WIF_CONDITION}" \
    --quiet
fi

gcloud iam service-accounts add-iam-policy-binding "deployer@${PROJECT_ID}.iam.gserviceaccount.com" \
  --project="${PROJECT_ID}" \
  --role="roles/iam.workloadIdentityUser" \
  --member="principalSet://iam.googleapis.com/projects/${PROJECT_NUMBER}/locations/global/workloadIdentityPools/${WIF_POOL}/attribute.repository/${GITHUB_REPO}" \
  --quiet

# 7. Pub/Sub topic cho budget guard & Cloud Scheduler cho fw-backup / restore-drill.
log "Ensuring Pub/Sub topic ${BUDGET_TOPIC}..."
if gcloud pubsub topics describe "${BUDGET_TOPIC}" --project="${PROJECT_ID}" >/dev/null 2>&1; then
  log "Pub/Sub topic already exists: ${BUDGET_TOPIC}"
else
  gcloud pubsub topics create "${BUDGET_TOPIC}" \
    --project="${PROJECT_ID}" \
    --labels="app=finweave,env=prod,component=budget-guard" \
    --quiet
fi

ensure_scheduler_http_job() {
  local job_name="$1"
  local schedule="$2"
  local uri="$3"
  local body="$4"
  local sa_email="$5"

  if gcloud scheduler jobs describe "${job_name}" --location="${REGION}" --project="${PROJECT_ID}" >/dev/null 2>&1; then
    gcloud scheduler jobs update http "${job_name}" \
      --location="${REGION}" \
      --project="${PROJECT_ID}" \
      --schedule="${schedule}" \
      --time-zone="${SCHEDULER_TZ}" \
      --uri="${uri}" \
      --http-method="POST" \
      --headers="Content-Type=application/json" \
      --message-body="${body}" \
      --oauth-service-account-email="${sa_email}" \
      --quiet
  else
    gcloud scheduler jobs create http "${job_name}" \
      --location="${REGION}" \
      --project="${PROJECT_ID}" \
      --schedule="${schedule}" \
      --time-zone="${SCHEDULER_TZ}" \
      --uri="${uri}" \
      --http-method="POST" \
      --headers="Content-Type=application/json" \
      --message-body="${body}" \
      --oauth-service-account-email="${sa_email}" \
      --quiet
  fi
}

BACKUP_RUN_URI="https://${REGION}-run.googleapis.com/apis/run.googleapis.com/v1/namespaces/${PROJECT_ID}/jobs/fw-backup:run"
ensure_scheduler_http_job \
  "fw-backup-nightly" \
  "0 2 * * *" \
  "${BACKUP_RUN_URI}" \
  '{}' \
  "fw-backup-rt@${PROJECT_ID}.iam.gserviceaccount.com"

ensure_scheduler_http_job \
  "fw-backup-restore-drill" \
  "0 3 1 * *" \
  "${BACKUP_RUN_URI}" \
  '{"overrides":{"containerOverrides":[{"args":["restore-drill"]}]}}' \
  "fw-backup-rt@${PROJECT_ID}.iam.gserviceaccount.com"

log "Bootstrap completed cleanly for project ${PROJECT_ID} (${REGION})."
