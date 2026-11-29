import test from 'node:test';
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { Pool } from 'pg';
import { buildApp } from '../src/runtime/app.ts';
import type { Config } from '../src/runtime/config.ts';
import {
  buildHttpLogEntry,
  classifyOperationClass,
  hashWorkspaceId,
  redactForLog,
  sanitizeRequestId,
  writeStdoutJson,
  type StructuredLogEntry,
} from '../src/runtime/logger.ts';

const runtimeDir = resolve(import.meta.dirname, '..', 'src', 'runtime');

test('P1-04 static: no Grafana Cloud HTTP/OTLP log shipping calls remain in runtime', async () => {
  const files = (await readdir(runtimeDir)).filter(f => f.endsWith('.ts'));
  assert.ok(files.length > 0);
  for (const file of files) {
    const src = await readFile(resolve(runtimeDir, file), 'utf8');
    assert.doesNotMatch(src, /GRAFANA_CLOUD_LOKI_URL/, `${file}: still references GRAFANA_CLOUD_LOKI_URL`);
    assert.doesNotMatch(src, /GRAFANA_CLOUD_PROM_URL/, `${file}: still references GRAFANA_CLOUD_PROM_URL`);
    assert.doesNotMatch(src, /shipToGrafanaLoki/, `${file}: still references shipToGrafanaLoki`);
    assert.doesNotMatch(src, /\/otlp\//, `${file}: still pushes to OTLP endpoint`);
  }
});

test('P1-04 unit: logger builds Cloud Logging JSON with HMAC workspaceHash, redaction, and zero fetch calls', async () => {
  const pepper = Buffer.alloc(32, 7);
  const hash1 = hashWorkspaceId(pepper, 'ws-secret-123');
  const hash2 = hashWorkspaceId(pepper, 'ws-secret-123');
  const hashOther = hashWorkspaceId(pepper, 'ws-secret-456');
  assert.equal(hash1, hash2);
  assert.notEqual(hash1, hashOther);
  assert.match(hash1!, /^[0-9a-f]{16}$/);
  assert.doesNotMatch(hash1!, /ws-secret/);
  assert.equal(hashWorkspaceId(pepper, null), null);

  assert.equal(sanitizeRequestId('req_123-abc.1'), 'req_123-abc.1');
  assert.equal(sanitizeRequestId('bad\nlog injection'), 'none');
  assert.equal(sanitizeRequestId(undefined), 'none');

  assert.equal(classifyOperationClass('/health', false, '/health'), 'system');
  assert.equal(classifyOperationClass('getOverview', false, '/v2/operations/getOverview'), 'read');
  assert.equal(classifyOperationClass('createTransaction', true, '/v2/operations/createTransaction'), 'write');

  const redacted = redactForLog({
    requestId: 'req-1',
    password: 'secret-password',
    token: 'tok',
    nested: { apiKey: 'AIza123', email: 'u@test.local', safeField: 'ok' },
  });
  assert.equal(redacted.password, '[REDACTED]');
  assert.equal(redacted.token, '[REDACTED]');
  assert.equal(redacted.nested.apiKey, '[REDACTED]');
  assert.equal(redacted.nested.email, '[REDACTED]');
  assert.equal(redacted.nested.safeField, 'ok');

  const originalFetch = globalThis.fetch;
  let fetchCalled = 0;
  globalThis.fetch = (async () => {
    fetchCalled++;
    throw new Error('FETCH_MUST_NOT_BE_CALLED_BY_LOGGING');
  }) as typeof fetch;

  try {
    const lines: string[] = [];
    const entry = buildHttpLogEntry({
      requestId: 'req-42',
      operationId: 'createTransaction',
      opClass: 'write',
      profile: 'user',
      status: 200,
      durationMs: 27.6,
      workspaceHash: hash1,
      now: new Date('2026-11-29T12:00:00.000Z'),
    });
    writeStdoutJson(entry as unknown as Record<string, unknown>, line => lines.push(line));
    assert.equal(fetchCalled, 0);
    assert.equal(lines.length, 1);
    assert.ok(lines[0]!.endsWith('\n'));

    const parsed = JSON.parse(lines[0]!);
    assert.deepEqual(parsed, {
      time: '2026-11-29T12:00:00.000Z',
      level: 'info',
      severity: 'INFO',
      requestId: 'req-42',
      operationId: 'createTransaction',
      op_class: 'write',
      profile: 'user',
      status: 200,
      durationMs: 28,
      workspaceHash: hash1,
    });

    // Also verify buildApp emits structured log + SafeEvent telemetry on /health with 0 fetch calls
    const logs: StructuredLogEntry[] = [];
    const telemetryEvents: unknown[] = [];
    const fakePool = { query: async () => ({ rows: [{ locked: false, maintenance: false }] }), connect: async () => { throw new Error('unused'); } } as unknown as Pool;
    const config: Config = {
      profile: 'user',
      mode: 'synthetic-local',
      databaseUrl: 'postgresql://127.0.0.1:5432/postgres',
      origin: 'http://127.0.0.1:4310',
      pepper,
      replayKey: Buffer.alloc(32, 9),
      recoveryEpoch: 0,
      local: true,
    };
    const app = await buildApp(
      config,
      fakePool,
      { async send() {} },
      ev => telemetryEvents.push(ev),
      { onLog: log => logs.push(log) },
    );
    try {
      const res = await app.inject('/health');
      assert.equal(res.statusCode, 200);
      assert.equal(fetchCalled, 0);
      assert.equal(telemetryEvents.length, 1);
      assert.equal(logs.length, 1);
      assert.equal(logs[0]!.profile, 'user');
      assert.equal(logs[0]!.status, 200);
      assert.equal(logs[0]!.op_class, 'system');
    } finally {
      await app.close();
    }
  } finally {
    globalThis.fetch = originalFetch;
  }
});
