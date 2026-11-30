// P1-15: GCP Budget Guard — canh bao o $1/$3 ([P2]) va doi ingress sang internal o $5 ([P1], Runbook R5).
// KHONG tat billing project (deploy-infrastructure.md §14.2).

export const DEFAULT_CONFIG = {
  projectId: process.env.GCP_PROJECT_ID || 'finweave-run',
  region: process.env.GCP_REGION || 'asia-southeast1',
  services: ['fw-user', 'fw-ops'],
  warnThresholdsUsd: [1, 3],
  cutoffThresholdUsd: 5,
  runbookPath: 'docs/operations/runbooks/budget-guard-triggered.md',
  runApiBaseUrl: 'https://run.googleapis.com',
};

function decodeBase64Json(b64) {
  const decoded = Buffer.from(b64, 'base64').toString('utf8');
  return JSON.parse(decoded);
}

/**
 * Parse Pub/Sub push envelope, CloudEvent wrapper, or direct budget payload.
 */
export function parseBudgetNotification(body) {
  if (!body || typeof body !== 'object') {
    throw new Error('INVALID_BUDGET_NOTIFICATION');
  }

  let payload = body;
  if (typeof body.message?.data === 'string') {
    payload = decodeBase64Json(body.message.data);
  } else if (typeof body.data?.message?.data === 'string') {
    payload = decodeBase64Json(body.data.message.data);
  }

  const costAmount = Number(payload.costAmount);
  const budgetAmount = payload.budgetAmount !== undefined ? Number(payload.budgetAmount) : DEFAULT_CONFIG.cutoffThresholdUsd;
  if (!Number.isFinite(costAmount) || costAmount < 0) {
    throw new Error('INVALID_BUDGET_NOTIFICATION');
  }

  return {
    budgetDisplayName: String(payload.budgetDisplayName || 'finweave-run-monthly-cap'),
    costAmount,
    budgetAmount: Number.isFinite(budgetAmount) ? budgetAmount : DEFAULT_CONFIG.cutoffThresholdUsd,
    currencyCode: String(payload.currencyCode || 'USD'),
    alertThresholdExceeded:
      payload.alertThresholdExceeded !== undefined ? Number(payload.alertThresholdExceeded) : null,
  };
}

/**
 * Evaluate threshold tier ($1, $3 -> warn [P2]; >= $5 -> restrict_ingress [P1]).
 */
export function evaluateBudgetEvent(event, config = DEFAULT_CONFIG) {
  const cutoff = Number(config.cutoffThresholdUsd ?? 5);
  const warns = [...(config.warnThresholdsUsd ?? [1, 3])].sort((a, b) => b - a);

  if (event.costAmount >= cutoff) {
    return {
      action: 'restrict_ingress',
      severity: 'P1',
      matchedThresholdUsd: cutoff,
      costAmount: event.costAmount,
    };
  }

  for (const threshold of warns) {
    if (event.costAmount >= threshold) {
      return {
        action: 'warn',
        severity: 'P2',
        matchedThresholdUsd: threshold,
        costAmount: event.costAmount,
      };
    }
  }

  return {
    action: 'noop',
    severity: 'INFO',
    matchedThresholdUsd: null,
    costAmount: event.costAmount,
  };
}

export async function defaultGetAccessToken(fetchImpl = fetch) {
  const res = await fetchImpl(
    'http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token',
    { headers: { 'Metadata-Flavor': 'Google' } },
  );
  if (!res.ok) {
    throw new Error(`METADATA_TOKEN_FAILED:${res.status}`);
  }
  const json = await res.json();
  if (!json?.access_token) {
    throw new Error('METADATA_TOKEN_EMPTY');
  }
  return json.access_token;
}

export async function restrictCloudRunIngress(opts) {
  const {
    projectId,
    region,
    services,
    getAccessToken = defaultGetAccessToken,
    fetchImpl = fetch,
    runApiBaseUrl = DEFAULT_CONFIG.runApiBaseUrl,
  } = opts;

  const token = await getAccessToken(fetchImpl);
  const base = runApiBaseUrl.replace(/\/+$/, '');
  const updatedServices = [];

  for (const service of services) {
    const url = `${base}/v2/projects/${encodeURIComponent(projectId)}/locations/${encodeURIComponent(region)}/services/${encodeURIComponent(service)}?updateMask=ingress`;
    const res = await fetchImpl(url, {
      method: 'PATCH',
      headers: {
        authorization: `Bearer ${token}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({ ingress: 'INGRESS_TRAFFIC_INTERNAL_ONLY' }),
    });
    if (!res.ok) {
      throw new Error(`CLOUD_RUN_INGRESS_PATCH_FAILED:${service}:${res.status}`);
    }
    updatedServices.push(service);
  }

  return updatedServices;
}

async function sendAlertEmail({ subject, text, resendApiKey, alertEmailTo, alertEmailFrom, fetchImpl }) {
  if (!resendApiKey || !alertEmailTo) return false;
  const res = await fetchImpl('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      authorization: `Bearer ${resendApiKey}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      from: alertEmailFrom || 'FinWeave Ops <alerts@finweave.local>',
      to: [alertEmailTo],
      subject,
      text,
    }),
  });
  return res.ok;
}

export async function handleBudgetNotification(body, deps = {}) {
  const config = { ...DEFAULT_CONFIG, ...(deps.config || {}) };
  const fetchImpl = deps.fetchImpl || fetch;
  const log = deps.log || (entry => console.log(JSON.stringify(entry)));
  const getAccessToken = deps.getAccessToken || (f => defaultGetAccessToken(f));

  const event = parseBudgetNotification(body);
  const decision = evaluateBudgetEvent(event, config);

  if (decision.action === 'noop') {
    const out = { event: 'budget_guard_noop', ...decision, costAmount: event.costAmount };
    log(out);
    return { ...out, restrictedServices: [], emailSent: false };
  }

  if (decision.action === 'warn') {
    const subject = `[P2] GCP budget threshold $${decision.matchedThresholdUsd} reached ($${event.costAmount.toFixed(2)}/${event.budgetAmount.toFixed(2)})`;
    const emailSent = await sendAlertEmail({
      subject,
      text: `${subject}\nProject: ${config.projectId}\nRunbook: ${config.runbookPath}\n`,
      resendApiKey: deps.resendApiKey ?? process.env.RESEND_API_KEY,
      alertEmailTo: deps.alertEmailTo ?? process.env.ALERT_EMAIL_TO,
      alertEmailFrom: deps.alertEmailFrom ?? process.env.ALERT_EMAIL_FROM,
      fetchImpl,
    });
    const out = {
      event: 'budget_guard_warning',
      ...decision,
      projectId: config.projectId,
      runbook: config.runbookPath,
      restrictedServices: [],
      emailSent,
    };
    log(out);
    return out;
  }

  const restrictedServices = await restrictCloudRunIngress({
    projectId: config.projectId,
    region: config.region,
    services: config.services,
    getAccessToken,
    fetchImpl,
    runApiBaseUrl: config.runApiBaseUrl,
  });

  const subject = `[P1] GCP spend cap $${decision.matchedThresholdUsd} hit ($${event.costAmount.toFixed(2)}) - Cloud Run ingress set to internal`;
  const text = [
    subject,
    `Project: ${config.projectId} (${config.region})`,
    `Restricted services: ${restrictedServices.join(', ')}`,
    `Runbook R5: ${config.runbookPath}`,
    `Reopen when safe: gcloud run services update fw-user --region=${config.region} --ingress=all && gcloud run services update fw-ops --region=${config.region} --ingress=all`,
  ].join('\n');

  const emailSent = await sendAlertEmail({
    subject,
    text,
    resendApiKey: deps.resendApiKey ?? process.env.RESEND_API_KEY,
    alertEmailTo: deps.alertEmailTo ?? process.env.ALERT_EMAIL_TO,
    alertEmailFrom: deps.alertEmailFrom ?? process.env.ALERT_EMAIL_FROM,
    fetchImpl,
  });

  const out = {
    event: 'budget_guard_ingress_restricted',
    ...decision,
    projectId: config.projectId,
    region: config.region,
    restrictedServices,
    runbook: config.runbookPath,
    emailSent,
  };
  log(out);
  return out;
}
