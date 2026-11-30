#!/usr/bin/env bash
# P1-15: Trien khai GCP Budget Guard (idempotent) + dang ky Pub/Sub push subscription.
set -euo pipefail

PROJECT_ID="${PROJECT_ID:-finweave-run}"
REGION="${REGION:-asia-southeast1}"
BILLING_ACCOUNT_ID="${BILLING_ACCOUNT_ID:?Set BILLING_ACCOUNT_ID before running}"
BUDGET_TOPIC="${BUDGET_TOPIC:-fw-budget-alerts}"
SERVICE_NAME="${SERVICE_NAME:-fw-budget-guard}"
BUDGET_DISPLAY_NAME="${BUDGET_DISPLAY_NAME:-finweave-run-monthly-cap-5usd}"

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

gcloud run deploy "${SERVICE_NAME}" \
  --source="${SCRIPT_DIR}" \
  --project="${PROJECT_ID}" \
  --region="${REGION}" \
  --service-account="budget-guard@${PROJECT_ID}.iam.gserviceaccount.com" \
  --no-allow-unauthenticated \
  --ingress=internal \
  --memory=256Mi \
  --cpu=1 \
  --max-instances=1 \
  --labels="app=finweave,env=prod,component=budget-guard" \
  --set-env-vars="GCP_PROJECT_ID=${PROJECT_ID},GCP_REGION=${REGION}" \
  --quiet

SERVICE_URL="$(gcloud run services describe "${SERVICE_NAME}" --project="${PROJECT_ID}" --region="${REGION}" --format='value(status.url)')"

if gcloud pubsub subscriptions describe "${SERVICE_NAME}-sub" --project="${PROJECT_ID}" >/dev/null 2>&1; then
  gcloud pubsub subscriptions update "${SERVICE_NAME}-sub" \
    --project="${PROJECT_ID}" \
    --push-endpoint="${SERVICE_URL}/" \
    --push-auth-service-account="budget-guard@${PROJECT_ID}.iam.gserviceaccount.com" \
    --quiet
else
  gcloud pubsub subscriptions create "${SERVICE_NAME}-sub" \
    --project="${PROJECT_ID}" \
    --topic="${BUDGET_TOPIC}" \
    --push-endpoint="${SERVICE_URL}/" \
    --push-auth-service-account="budget-guard@${PROJECT_ID}.iam.gserviceaccount.com" \
    --quiet
fi

if gcloud billing budgets list --billing-account="${BILLING_ACCOUNT_ID}" --filter="displayName=${BUDGET_DISPLAY_NAME}" --format='value(name)' | grep -q .; then
  echo "[budget-guard] Budget ${BUDGET_DISPLAY_NAME} already exists; skipping create."
else
  gcloud billing budgets create \
    --billing-account="${BILLING_ACCOUNT_ID}" \
    --display-name="${BUDGET_DISPLAY_NAME}" \
    --budget-amount=5USD \
    --filter-projects="projects/${PROJECT_ID}" \
    --threshold-rule=percent=0.2,basis=current-spend \
    --threshold-rule=percent=0.6,basis=current-spend \
    --threshold-rule=percent=1.0,basis=current-spend \
    --notifications-rule-pubsub-topic="projects/${PROJECT_ID}/topics/${BUDGET_TOPIC}" \
    --quiet
fi
