#!/usr/bin/env node
/**
 * Step 5 Verification & Onboarding Script:
 * 1. Verifies local backend Prometheus /metrics exposition endpoint.
 * 2. Tests shipping a sample log stream to Grafana Cloud Loki if credentials are set in .env.
 */
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const envPath = resolve(root, '.env');

function loadEnvFile(path) {
  const vars = {};
  if (!existsSync(path)) return vars;
  const content = readFileSync(path, 'utf8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    let val = line.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    vars[key] = val;
  }
  return vars;
}

const fileEnv = loadEnvFile(envPath);
const getEnv = (name) => (process.env[name] || fileEnv[name] || '').trim();

const metricsUrl = process.env.METRICS_URL || 'http://127.0.0.1:4310/metrics';
console.log(`Checking Prometheus metrics endpoint: ${metricsUrl}`);

let metricLines = [];
try {
  const res = await fetch(metricsUrl, { signal: AbortSignal.timeout(5000) });
  if (!res.ok) {
    console.error(`ERROR: /metrics returned HTTP ${res.status}`);
    process.exit(1);
  }
  const text = await res.text();
  metricLines = text
    .split(/\r?\n/)
    .filter((l) => l && !l.startsWith('#'));
  console.log(`OK: /metrics responded HTTP ${res.status} (${metricLines.length} metric series):`);
  for (const line of metricLines) {
    console.log(`  ${line}`);
  }
} catch (err) {
  console.error(`ERROR: Failed to reach ${metricsUrl}: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
}

const parseGauge = (name, fallback) => {
  const line = metricLines.find((l) => l.startsWith(`${name} `));
  return line ? Number(line.slice(name.length + 1).trim()) : fallback;
};

const lokiUrl = getEnv('GRAFANA_CLOUD_LOKI_URL');
const promUrl = getEnv('GRAFANA_CLOUD_PROM_URL');
const lokiUser = getEnv('GRAFANA_CLOUD_USER');
const lokiKey = getEnv('GRAFANA_CLOUD_API_KEY');

if (!lokiUrl || !lokiUser || !lokiKey) {
  console.log('\nGrafana Cloud credentials not configured in .env yet.');
  console.log('To enable cloud log shipping, set GRAFANA_CLOUD_LOKI_URL, GRAFANA_CLOUD_USER, and GRAFANA_CLOUD_API_KEY in finweave/.env.');
  process.exit(0);
}

const auth = Buffer.from(`${lokiUser}:${lokiKey}`).toString('base64');
const ns = String(BigInt(Date.now()) * 1000000n);

console.log(`\nTesting Grafana Cloud logs push to: ${lokiUrl}`);
try {
  const isOtlp = lokiUrl.includes('/otlp/');
  const payload = isOtlp
    ? {
        resourceLogs: [
          {
            resource: {
              attributes: [
                { key: 'service.name', value: { stringValue: 'finweave' } },
                { key: 'app', value: { stringValue: 'finweave' } },
                { key: 'profile', value: { stringValue: 'user' } },
                { key: 'source', value: { stringValue: 'step5-verify' } },
              ],
            },
            scopeLogs: [
              {
                logRecords: [
                  {
                    timeUnixNano: ns,
                    severityText: 'INFO',
                    body: {
                      stringValue: JSON.stringify({
                        event: 'step5_grafana_connectivity_test',
                        ts: new Date().toISOString(),
                      }),
                    },
                  },
                ],
              },
            ],
          },
        ],
      }
    : {
        streams: [
          {
            stream: { app: 'finweave', profile: 'user', source: 'step5-verify' },
            values: [[ns, JSON.stringify({ event: 'step5_grafana_connectivity_test', ts: new Date().toISOString() })]],
          },
        ],
      };

  const res = await fetch(lokiUrl, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${auth}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(8000),
  });
  console.log(`Logs push response: HTTP ${res.status} ${res.statusText}`);
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    console.error(`Logs error body: ${body}`);
    process.exit(1);
  }
  console.log('OK: Grafana Cloud Logs connected!');
} catch (err) {
  console.error(`ERROR: Logs push failed: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
}

if (promUrl && promUrl.includes('/otlp/')) {
  console.log(`\nTesting Grafana Cloud OTLP metrics push to: ${promUrl}`);
  try {
    const finweaveUp = parseGauge('finweave_up', 1);
    const dbHealthy = parseGauge('finweave_db_healthy', 1);
    const rssBytes = parseGauge('finweave_process_resident_memory_bytes', process.memoryUsage().rss);
    const metricPayload = {
      resourceMetrics: [
        {
          resource: {
            attributes: [
              { key: 'service.name', value: { stringValue: 'finweave' } },
              { key: 'app', value: { stringValue: 'finweave' } },
              { key: 'profile', value: { stringValue: 'user' } },
            ],
          },
          scopeMetrics: [
            {
              metrics: [
                {
                  name: 'finweave_up',
                  gauge: { dataPoints: [{ asInt: String(Math.round(finweaveUp)), timeUnixNano: ns }] },
                },
                {
                  name: 'finweave_db_healthy',
                  gauge: { dataPoints: [{ asInt: String(Math.round(dbHealthy)), timeUnixNano: ns }] },
                },
                {
                  name: 'finweave_process_resident_memory_bytes',
                  gauge: { dataPoints: [{ asInt: String(Math.round(rssBytes)), timeUnixNano: ns }] },
                },
              ],
            },
          ],
        },
      ],
    };
    const mRes = await fetch(promUrl, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${auth}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(metricPayload),
      signal: AbortSignal.timeout(8000),
    });
    console.log(`Metrics push response: HTTP ${mRes.status} ${mRes.statusText}`);
    if (!mRes.ok) {
      const body = await mRes.text().catch(() => '');
      console.error(`Metrics error body: ${body}`);
      process.exit(1);
    }
    console.log('OK: Grafana Cloud Metrics connected!');
  } catch (err) {
    console.error(`ERROR: Metrics push failed: ${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
  }
}
