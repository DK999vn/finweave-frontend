// P1-16: Script thu ban mot canh bao toi Grafana Alertmanager / Webhook API hoac in payload dry-run.
import { fileURLToPath } from 'node:url';

export function buildTestAlertPayload(opts = {}) {
  const now = opts.now || new Date();
  const severity = opts.severity || 'P2';
  const alertname = opts.alertname || 'fw-test-alert';
  return [
    {
      labels: {
        alertname,
        severity,
        service: 'finweave-backend',
        env: 'prod',
      },
      annotations: {
        summary: `[${severity}] Test alert verification from FinWeave CLI`,
        runbook_url: 'docs/operations/runbooks/slo-error-budget-burn.md',
      },
      startsAt: now.toISOString(),
    },
  ];
}

export async function dispatchTestAlert(opts = {}) {
  const {
    alertmanagerUrl = process.env.GRAFANA_ALERTMANAGER_URL || '',
    apiToken = process.env.GRAFANA_API_TOKEN || '',
    dryRun = false,
    fetchImpl = fetch,
  } = opts;

  const payload = buildTestAlertPayload(opts);
  if (dryRun || !alertmanagerUrl) {
    return { ok: true, mode: 'dry-run', payload };
  }

  const endpoint = `${alertmanagerUrl.replace(/\/+$/, '')}/api/v2/alerts`;
  const headers = { 'content-type': 'application/json' };
  if (apiToken) {
    headers.authorization = `Bearer ${apiToken}`;
  }

  const res = await fetchImpl(endpoint, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    throw new Error(`GRAFANA_TEST_ALERT_FAILED:${res.status}`);
  }
  return { ok: true, mode: 'sent', status: res.status, endpoint };
}

const isEntrypoint = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isEntrypoint) {
  const dryRun = process.argv.includes('--dry-run');
  const result = await dispatchTestAlert({ dryRun });
  console.log(JSON.stringify(result, null, 2));
}
