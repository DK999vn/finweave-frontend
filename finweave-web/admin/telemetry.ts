export interface TelemetryRequestMetric {
  profile: 'user' | 'ops' | string;
  statusClass: 'ok' | 'denied' | 'unavailable' | string;
  latencyBucket: 'lt100ms' | 'lt1s' | 'ge1s' | string;
  count: number;
}

export interface TelemetryJobMetric {
  type: string;
  state: string;
  count: number;
}

export interface TelemetryJobErrorMetric {
  type: string;
  errorCode: string;
  count: number;
}

export interface TelemetryQuotaMetric {
  provider: string;
  used: number;
  limit: number;
  cooldown: boolean;
}

export interface TelemetrySample {
  at: string;
  up: boolean;
  dbHealthy: boolean;
  uptimeSec: number;
  rssBytes: number;
  requests: TelemetryRequestMetric[];
  jobs?: TelemetryJobMetric[];
  jobErrors?: TelemetryJobErrorMetric[];
  providerQuotas?: TelemetryQuotaMetric[];
  rawText: string;
  synthetic: boolean;
}

export interface DerivedSignals {
  totalRequests: number;
  userRequests: number;
  opsRequests: number;
  errorRatePct: number;
  latencyCounts: { lt100ms: number; lt1s: number; ge1s: number };
  latencyPct: { lt100ms: number; lt1s: number; ge1s: number };
  statusCounts: { ok: number; denied: number; unavailable: number };
  requestsPerSec: number;
}

function parseLabels(str: string): Record<string, string> {
  const labels: Record<string, string> = {};
  for (const pair of str.split(',')) {
    const eq = pair.indexOf('=');
    if (eq > 0) {
      const k = pair.slice(0, eq).trim();
      const v = pair.slice(eq + 1).replace(/^"|"$/g, '').trim();
      labels[k] = v;
    }
  }
  return labels;
}

export function parsePrometheus(text: string, synthetic = false): TelemetrySample {
  const sample: TelemetrySample = {
    at: new Date().toISOString(),
    up: false,
    dbHealthy: false,
    uptimeSec: 0,
    rssBytes: 0,
    requests: [],
    rawText: text,
    synthetic,
  };

  const lines = text.split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;

    if (trimmed.startsWith('finweave_up ')) {
      const val = parseFloat(trimmed.slice('finweave_up '.length));
      sample.up = val === 1;
    } else if (trimmed.startsWith('finweave_db_healthy ')) {
      const val = parseFloat(trimmed.slice('finweave_db_healthy '.length));
      sample.dbHealthy = val === 1;
    } else if (trimmed.startsWith('finweave_process_uptime_seconds ')) {
      const val = parseFloat(trimmed.slice('finweave_process_uptime_seconds '.length)) || 0;
      sample.uptimeSec = Math.max(0, Math.floor(val));
    } else if (trimmed.startsWith('finweave_process_resident_memory_bytes ')) {
      const val = parseFloat(trimmed.slice('finweave_process_resident_memory_bytes '.length)) || 0;
      sample.rssBytes = Math.max(0, val);
    } else if (trimmed.startsWith('finweave_http_requests_total')) {
      const match = trimmed.match(/^finweave_http_requests_total\{([^}]+)\}\s+([0-9.]+)/);
      if (match) {
        const labels = parseLabels(match[1]);
        const count = parseFloat(match[2]) || 0;
        sample.requests.push({
          profile: labels.profile ?? 'unknown',
          statusClass: labels.status_class ?? 'unknown',
          latencyBucket: labels.latency_bucket ?? 'unknown',
          count,
        });
      }
    } else if (trimmed.startsWith('finweave_jobs')) {
      const match = trimmed.match(/^finweave_jobs\{([^}]+)\}\s+([0-9.]+)/);
      if (match) {
        sample.jobs = sample.jobs ?? [];
        const labels = parseLabels(match[1]);
        sample.jobs.push({
          type: labels.type ?? 'unknown',
          state: labels.state ?? 'unknown',
          count: parseFloat(match[2]) || 0,
        });
      }
    } else if (trimmed.startsWith('finweave_job_errors')) {
      const match = trimmed.match(/^finweave_job_errors\{([^}]+)\}\s+([0-9.]+)/);
      if (match) {
        sample.jobErrors = sample.jobErrors ?? [];
        const labels = parseLabels(match[1]);
        sample.jobErrors.push({
          type: labels.type ?? 'unknown',
          errorCode: labels.error_code ?? 'unknown',
          count: parseFloat(match[2]) || 0,
        });
      }
    } else if (trimmed.startsWith('finweave_provider_quota_used')) {
      const match = trimmed.match(/^finweave_provider_quota_used\{([^}]+)\}\s+([0-9.]+)/);
      if (match) {
        sample.providerQuotas = sample.providerQuotas ?? [];
        const labels = parseLabels(match[1]);
        const provider = labels.provider ?? 'general';
        let item = sample.providerQuotas.find(q => q.provider === provider);
        if (!item) {
          item = { provider, used: 0, limit: 0, cooldown: false };
          sample.providerQuotas.push(item);
        }
        item.used = parseFloat(match[2]) || 0;
      }
    } else if (trimmed.startsWith('finweave_provider_quota_limit')) {
      const match = trimmed.match(/^finweave_provider_quota_limit\{([^}]+)\}\s+([0-9.]+)/);
      if (match) {
        sample.providerQuotas = sample.providerQuotas ?? [];
        const labels = parseLabels(match[1]);
        const provider = labels.provider ?? 'general';
        let item = sample.providerQuotas.find(q => q.provider === provider);
        if (!item) {
          item = { provider, used: 0, limit: 0, cooldown: false };
          sample.providerQuotas.push(item);
        }
        item.limit = parseFloat(match[2]) || 0;
      }
    } else if (trimmed.startsWith('finweave_provider_quota_cooldown')) {
      const match = trimmed.match(/^finweave_provider_quota_cooldown\{([^}]+)\}\s+([0-9.]+)/);
      if (match) {
        sample.providerQuotas = sample.providerQuotas ?? [];
        const labels = parseLabels(match[1]);
        const provider = labels.provider ?? 'general';
        let item = sample.providerQuotas.find(q => q.provider === provider);
        if (!item) {
          item = { provider, used: 0, limit: 0, cooldown: false };
          sample.providerQuotas.push(item);
        }
        item.cooldown = (parseFloat(match[2]) || 0) === 1;
      }
    }
  }

  return sample;
}

export function deriveSignals(prev: TelemetrySample | null, current: TelemetrySample): DerivedSignals {
  let totalRequests = 0;
  let userRequests = 0;
  let opsRequests = 0;
  let errorCount = 0;
  const latencyCounts = { lt100ms: 0, lt1s: 0, ge1s: 0 };
  const statusCounts = { ok: 0, denied: 0, unavailable: 0 };

  for (const r of current.requests) {
    totalRequests += r.count;
    if (r.profile === 'user') userRequests += r.count;
    if (r.profile === 'ops') opsRequests += r.count;

    if (r.statusClass === 'ok') statusCounts.ok += r.count;
    else if (r.statusClass === 'denied') {
      statusCounts.denied += r.count;
      errorCount += r.count;
    } else if (r.statusClass === 'unavailable') {
      statusCounts.unavailable += r.count;
      errorCount += r.count;
    }

    if (r.latencyBucket === 'lt100ms') latencyCounts.lt100ms += r.count;
    else if (r.latencyBucket === 'lt1s') latencyCounts.lt1s += r.count;
    else if (r.latencyBucket === 'ge1s') latencyCounts.ge1s += r.count;
  }

  const denom = totalRequests > 0 ? totalRequests : 1;
  const errorRatePct = Math.round((errorCount / denom) * 1000) / 10;
  const latencyPct = {
    lt100ms: Math.round((latencyCounts.lt100ms / denom) * 100),
    lt1s: Math.round((latencyCounts.lt1s / denom) * 100),
    ge1s: Math.round((latencyCounts.ge1s / denom) * 100),
  };

  let requestsPerSec = 0;
  if (prev && current) {
    const prevTotal = prev.requests.reduce((acc, r) => acc + r.count, 0);
    const dt = (Date.parse(current.at) - Date.parse(prev.at)) / 1000;
    if (dt > 0) {
      requestsPerSec = Math.max(0, Math.round(((totalRequests - prevTotal) / dt) * 10) / 10);
    }
  }

  return {
    totalRequests,
    userRequests,
    opsRequests,
    errorRatePct,
    latencyCounts,
    latencyPct,
    statusCounts,
    requestsPerSec,
  };
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
  if (bytes < 1024 * 1024 * 1024) return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
  return (bytes / (1024 * 1024 * 1024)).toFixed(2) + ' GB';
}

export function formatUptime(seconds: number): string {
  if (seconds < 60) return seconds + 's';
  const minutes = Math.floor(seconds / 60);
  const remSec = seconds % 60;
  if (minutes < 60) return `${minutes}m ${remSec}s`;
  const hours = Math.floor(minutes / 60);
  const remMin = minutes % 60;
  if (hours < 24) return `${hours}h ${remMin}m ${remSec}s`;
  const days = Math.floor(hours / 24);
  const remHours = hours % 24;
  return `${days}d ${remHours}h ${remMin}m ${remSec}s`;
}
