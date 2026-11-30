// P1-16: Kiem tra Grafana Cloud datasource, dashboard SLO, alert rules [P1]/[P2] + Neon 70%/90%,
// moi alert co runbook ton tai trong repo, khong dung runbook cua P1-14, va thu test-alert.mjs.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { root } from '../src/pins.ts';

const testAlertMod = await import(pathToFileURL(resolve(root, 'infra/grafana/test-alert.mjs')).href);

interface ParsedRule {
  uid: string;
  title: string;
  severity: string;
  summary: string;
  runbookUrl: string;
}

function unquote(v: string): string {
  const s = v.trim();
  if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) {
    return s.slice(1, -1);
  }
  return s;
}

function parseAlertRules(yamlText: string): ParsedRule[] {
  const rules: ParsedRule[] = [];
  const blocks = yamlText.split(/\n\s*- uid:\s*/).slice(1);
  for (const block of blocks) {
    const lines = block.split(/\r?\n/);
    const uid = unquote(lines[0] ?? '');
    const titleMatch = /^\s*title:\s*(.+)$/m.exec(block);
    const sevMatch = /^\s*severity:\s*(.+)$/m.exec(block);
    const summaryMatch = /^\s*summary:\s*(.+)$/m.exec(block);
    const runbookMatch = /^\s*runbook_url:\s*(.+)$/m.exec(block);
    rules.push({
      uid,
      title: unquote(titleMatch?.[1] ?? ''),
      severity: unquote(sevMatch?.[1] ?? ''),
      summary: unquote(summaryMatch?.[1] ?? ''),
      runbookUrl: unquote(runbookMatch?.[1] ?? ''),
    });
  }
  return rules;
}

test('P1-16: datasource-cloud-monitoring, contact-points va dashboard-slo.json hop le', async () => {
  const dsYaml = await readFile(resolve(root, 'infra/grafana/datasource-cloud-monitoring.yaml'), 'utf8');
  assert.match(dsYaml, /type:\s+stackdriver/);
  assert.match(dsYaml, /uid:\s+gcp-cloud-monitoring/);
  assert.match(dsYaml, /defaultProject:\s+finweave-run/);
  assert.match(dsYaml, /clientEmail:\s+grafana-reader@finweave-run\.iam\.gserviceaccount\.com/);
  assert.match(dsYaml, /\$\{GCP_GRAFANA_READER_PRIVATE_KEY\}/);
  assert.doesNotMatch(dsYaml, /BEGIN PRIVATE KEY/);

  const cpYaml = await readFile(resolve(root, 'infra/grafana/contact-points.yaml'), 'utf8');
  assert.match(cpYaml, /type:\s+email/);
  assert.match(cpYaml, /\$\{ALERT_EMAIL_TO\}/);
  assert.match(cpYaml, /group_interval:\s+15m/);
  assert.match(cpYaml, /\['severity',\s*'=',\s*'P1'\]/);
  assert.match(cpYaml, /\['severity',\s*'=',\s*'P2'\]/);

  const dash = JSON.parse(await readFile(resolve(root, 'infra/grafana/dashboard-slo.json'), 'utf8'));
  assert.equal(dash.uid, 'finweave-slo-overview');
  assert.equal(dash.timezone, 'Asia/Ho_Chi_Minh');
  assert.ok(Array.isArray(dash.panels) && dash.panels.length >= 9);
  assert.ok(dash.annotations.list.some((a: { tags?: string[] }) => a.tags?.includes('deploy')));

  const titles = dash.panels.map((p: { title: string }) => p.title).join('\n');
  assert.match(titles, /99\.5%/);
  assert.match(titles, /500ms/);
  assert.match(titles, /800ms/);
  assert.match(titles, /2s/);
  assert.match(titles, /10s/);
  assert.match(titles, /CU-hours.*70%.*90%/);
  assert.match(titles, /Egress.*70%.*90%/);
  assert.match(titles, /Heartbeat/i);
  assert.match(titles, /Invariants/i);
});

test('P1-16: moi luat canh bao co [P1]/[P2], du Neon 70%/90%, link runbook ton tai va khong dung file P1-14', async () => {
  const rulesText = await readFile(resolve(root, 'infra/grafana/alert-rules.yaml'), 'utf8');
  assert.ok(!rulesText.includes('uptime-health-down.md') && !rulesText.includes('internal-tick-failing.md'), 'cảnh báo P1-16 không dùng runbook của P1-14');

  const rulesYaml = await readFile(resolve(root, 'infra/grafana/alert-rules.yaml'), 'utf8');
  const rules = parseAlertRules(rulesYaml);
  assert.ok(rules.length >= 9, `Expected >= 9 alert rules, got ${rules.length}`);

  for (const rule of rules) {
    assert.ok(['P1', 'P2'].includes(rule.severity), `Invalid severity for ${rule.uid}: ${rule.severity}`);
    assert.ok(
      rule.title.startsWith(`[${rule.severity}]`),
      `Rule ${rule.uid} title must start with [${rule.severity}]`,
    );
    assert.ok(
      rule.summary.startsWith(`[${rule.severity}]`),
      `Rule ${rule.uid} summary must start with [${rule.severity}]`,
    );
    assert.match(rule.runbookUrl, /^docs\/operations\/runbooks\/[\w-]+\.md$/);
    const absRunbook = resolve(root, rule.runbookUrl);
    assert.equal(existsSync(absRunbook), true, `Missing runbook for ${rule.uid}: ${rule.runbookUrl}`);
  }

  const byUid = new Map(rules.map(r => [r.uid, r]));
  assert.equal(byUid.get('fw-api-5xx-outage')?.severity, 'P1');
  assert.equal(byUid.get('fw-ledger-invariant-violation')?.severity, 'P1');
  assert.equal(byUid.get('fw-neon-cu-90')?.severity, 'P1');
  assert.equal(byUid.get('fw-neon-cu-70')?.severity, 'P2');
  assert.equal(byUid.get('fw-neon-egress-90')?.severity, 'P1');
  assert.equal(byUid.get('fw-neon-egress-70')?.severity, 'P2');
  assert.equal(byUid.get('fw-backup-heartbeat-missing')?.severity, 'P2');
  assert.equal(byUid.get('fw-slo-burn-rate')?.severity, 'P2');
});

test('P1-16: test-alert.mjs ho tro dry-run va gui alert thu toi Grafana Alertmanager API', async () => {
  const dry = await testAlertMod.dispatchTestAlert({ dryRun: true });
  assert.equal(dry.ok, true);
  assert.equal(dry.mode, 'dry-run');
  assert.equal(dry.payload[0].labels.severity, 'P2');

  const received: Array<{ path: string; auth: string; body: unknown }> = [];
  const server = createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on('data', c => chunks.push(c));
    req.on('end', () => {
      received.push({
        path: req.url ?? '',
        auth: String(req.headers.authorization ?? ''),
        body: JSON.parse(Buffer.concat(chunks).toString('utf8')),
      });
      res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ status: 'success' }));
    });
  });

  await new Promise<void>(resolveReady => server.listen(0, '127.0.0.1', resolveReady));
  try {
    const port = (server.address() as AddressInfo).port;
    const sent = await testAlertMod.dispatchTestAlert({
      alertmanagerUrl: `http://127.0.0.1:${port}`,
      apiToken: 'fake-grafana-token',
      severity: 'P2',
    });
    assert.equal(sent.ok, true);
    assert.equal(sent.mode, 'sent');
    assert.equal(received.length, 1);
    assert.equal(received[0]?.path, '/api/v2/alerts');
    assert.equal(received[0]?.auth, 'Bearer fake-grafana-token');
  } finally {
    await new Promise<void>(resolveClosed => server.close(() => resolveClosed()));
  }
});
