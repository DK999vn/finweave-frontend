// P1-15: Kiem tra Budget Guard ($1/$3 canh bao P2, $5 doi ingress fw-user va fw-ops sang internal),
// khong tat billing, script deploy.sh hop le LF/bash va Runbook R5 day du.
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import { root } from '../src/pins.ts';

const execFileAsync = promisify(execFile);
const handlerMod = await import(pathToFileURL(resolve(root, 'infra/gcp/budget-guard/handler.mjs')).href);

function resolveBashExecutable(): string {
  if (process.platform === 'win32') {
    const gitBash = 'C:\\Program Files\\Git\\bin\\bash.exe';
    if (existsSync(gitBash)) return gitBash;
  }
  return 'bash';
}

function toPosixPath(p: string): string {
  if (process.platform !== 'win32') return p;
  return p.replace(/^([A-Za-z]):\\/, (_, drive: string) => `/${drive.toLowerCase()}/`).replace(/\\/g, '/');
}

function wrapPubSub(payload: Record<string, unknown>) {
  return {
    message: {
      data: Buffer.from(JSON.stringify(payload), 'utf8').toString('base64'),
    },
  };
}

test('P1-15: cac moc $0.50, $1.00, $3.00 va $5.00+ xu ly dung, khong tat billing', async () => {
  const patches: Array<{ path: string; body: unknown; auth: string }> = [];
  const otherCalls: string[] = [];

  const server = createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on('data', c => chunks.push(c));
    req.on('end', () => {
      const bodyStr = Buffer.concat(chunks).toString('utf8');
      if (req.method === 'PATCH' && req.url?.includes('/services/')) {
        patches.push({
          path: req.url,
          body: JSON.parse(bodyStr),
          auth: String(req.headers.authorization ?? ''),
        });
        res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ name: req.url }));
        return;
      }
      otherCalls.push(`${req.method} ${req.url}`);
      res.writeHead(404).end();
    });
  });

  await new Promise<void>(resolveReady => server.listen(0, '127.0.0.1', resolveReady));
  try {
    const port = (server.address() as AddressInfo).port;
    const deps = {
      config: {
        runApiBaseUrl: `http://127.0.0.1:${port}`,
      },
      getAccessToken: async () => 'fake-gcp-access-token',
      log: () => {},
    };

    const r0 = await handlerMod.handleBudgetNotification(
      wrapPubSub({ costAmount: 0.5, budgetAmount: 5, currencyCode: 'USD' }),
      deps,
    );
    assert.equal(r0.action, 'noop');
    assert.equal(patches.length, 0);

    const r1 = await handlerMod.handleBudgetNotification(
      wrapPubSub({ costAmount: 1.0, budgetAmount: 5, currencyCode: 'USD' }),
      deps,
    );
    assert.equal(r1.action, 'warn');
    assert.equal(r1.severity, 'P2');
    assert.equal(r1.matchedThresholdUsd, 1);
    assert.equal(patches.length, 0);

    const r3 = await handlerMod.handleBudgetNotification(
      wrapPubSub({ costAmount: 3.15, budgetAmount: 5, currencyCode: 'USD' }),
      deps,
    );
    assert.equal(r3.action, 'warn');
    assert.equal(r3.severity, 'P2');
    assert.equal(r3.matchedThresholdUsd, 3);
    assert.equal(patches.length, 0);

    const logs: string[] = [];
    const r5 = await handlerMod.handleBudgetNotification(
      wrapPubSub({ costAmount: 5.42, budgetAmount: 5, currencyCode: 'USD' }),
      {
        ...deps,
        log: (entry: unknown) => logs.push(JSON.stringify(entry)),
      },
    );
    assert.equal(r5.action, 'restrict_ingress');
    assert.equal(r5.severity, 'P1');
    assert.deepEqual(r5.restrictedServices, ['fw-user', 'fw-ops']);
    assert.equal(patches.length, 2);
    assert.equal(otherCalls.length, 0);

    for (const svc of ['fw-user', 'fw-ops']) {
      const patch = patches.find(p => p.path.includes(`/services/${svc}?updateMask=ingress`));
      assert.ok(patch, `Missing PATCH for ${svc}`);
      assert.equal(patch.auth, 'Bearer fake-gcp-access-token');
      assert.deepEqual(patch.body, { ingress: 'INGRESS_TRAFFIC_INTERNAL_ONLY' });
    }
    assert.match(logs.join('\n'), /budget-guard-triggered\.md/);

    await assert.rejects(() => handlerMod.handleBudgetNotification({ invalid: true }, deps), /INVALID_BUDGET_NOTIFICATION/);
  } finally {
    await new Promise<void>(resolveClosed => server.close(() => resolveClosed()));
  }
});

test('P1-15: budget-config.json, deploy.sh va runbook R5 dung quy chuan', async () => {
  const cfg = JSON.parse(await readFile(resolve(root, 'infra/gcp/budget-guard/budget-config.json'), 'utf8'));
  assert.equal(cfg.amount.specifiedAmount.units, '5');
  assert.equal(cfg.amount.specifiedAmount.currencyCode, 'USD');
  assert.deepEqual(
    cfg.thresholdRules.map((r: { thresholdPercent: number }) => r.thresholdPercent),
    [0.2, 0.6, 1.0],
  );
  assert.equal(cfg.notificationsRule.pubsubTopic, 'projects/finweave-run/topics/fw-budget-alerts');

  const deployShPath = resolve(root, 'infra/gcp/budget-guard/deploy.sh');
  const deploySh = await readFile(deployShPath, 'utf8');
  assert.equal(deploySh.includes('\r\n'), false, 'deploy.sh must use LF line endings');
  await execFileAsync(resolveBashExecutable(), ['-n', toPosixPath(deployShPath)]);

  const runbook = await readFile(resolve(root, 'docs/operations/runbooks/budget-guard-triggered.md'), 'utf8');
  assert.match(runbook, /gcloud run services update fw-user .*--ingress=all/);
  assert.match(runbook, /gcloud run services update fw-ops .*--ingress=all/);
});
