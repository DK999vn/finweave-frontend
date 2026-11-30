// P1-08: Kiem tra manifest Cloud Run (fw-user.yaml, fw-ops.yaml) khop config.ts, probe /health,
// secret ghim version (khong dung latest), digest image, CPU/RAM/concurrency/timeout.
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { root } from '../src/pins.ts';
import { listenAddress, loadConfig } from '../src/runtime/config.ts';

type YamlValue = string | number | boolean | null | YamlValue[] | { [k: string]: YamlValue };

interface RawLine {
  indent: number;
  text: string;
}

function stripYamlComment(line: string): string {
  let inSingle = false;
  let inDouble = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]!;
    if (ch === "'" && !inDouble) inSingle = !inSingle;
    else if (ch === '"' && !inSingle) inDouble = !inDouble;
    else if (ch === '#' && !inSingle && !inDouble && (i === 0 || /\s/.test(line[i - 1]!))) {
      return line.slice(0, i);
    }
  }
  return line;
}

function parseScalar(raw: string): YamlValue {
  const s = raw.trim();
  if (s === 'true') return true;
  if (s === 'false') return false;
  if (s === 'null' || s === '~') return null;
  if (/^-?\d+$/.test(s)) return Number(s);
  if ((s.startsWith("'") && s.endsWith("'")) || (s.startsWith('"') && s.endsWith('"'))) {
    return s.slice(1, -1);
  }
  return s;
}

function splitKeyValue(text: string): [string, string] | null {
  let inSingle = false;
  let inDouble = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    if (ch === "'" && !inDouble) inSingle = !inSingle;
    else if (ch === '"' && !inSingle) inDouble = !inDouble;
    else if (ch === ':' && !inSingle && !inDouble && (i === text.length - 1 || /\s/.test(text[i + 1]!))) {
      return [text.slice(0, i).trim(), text.slice(i + 1).trim()];
    }
  }
  return null;
}

function parseYamlLines(lines: RawLine[], index: number, expectedIndent: number): [YamlValue, number] {
  if (index >= lines.length) return [null, index];
  const first = lines[index]!;
  if (first.text.startsWith('- ') || first.text === '-') {
    const arr: YamlValue[] = [];
    let i = index;
    while (i < lines.length && lines[i]!.indent === expectedIndent && (lines[i]!.text.startsWith('- ') || lines[i]!.text === '-')) {
      const rest = lines[i]!.text.slice(1).trim();
      if (!rest) {
        const nextIndent = lines[i + 1]?.indent ?? expectedIndent + 2;
        const [val, nextIdx] = parseYamlLines(lines, i + 1, nextIndent);
        arr.push(val);
        i = nextIdx;
      } else {
        const kv = splitKeyValue(rest);
        if (kv) {
          const itemIndent = expectedIndent + 2;
          const obj: Record<string, YamlValue> = {};
          const [k, v] = kv;
          if (v) {
            obj[k] = parseScalar(v);
            i++;
          } else {
            const nextIndent = lines[i + 1]?.indent ?? itemIndent + 2;
            const [nested, nextIdx] = parseYamlLines(lines, i + 1, nextIndent);
            obj[k] = nested;
            i = nextIdx;
          }
          if (i < lines.length && lines[i]!.indent === itemIndent && !lines[i]!.text.startsWith('-')) {
            const [extra, nextIdx] = parseYamlLines(lines, i, itemIndent);
            if (extra && typeof extra === 'object' && !Array.isArray(extra)) {
              Object.assign(obj, extra);
            }
            i = nextIdx;
          }
          arr.push(obj);
        } else {
          arr.push(parseScalar(rest));
          i++;
        }
      }
    }
    return [arr, i];
  }

  const obj: Record<string, YamlValue> = {};
  let i = index;
  while (i < lines.length && lines[i]!.indent === expectedIndent && !lines[i]!.text.startsWith('-')) {
    const kv = splitKeyValue(lines[i]!.text);
    assert.ok(kv, `Invalid YAML line at indent ${expectedIndent}: ${lines[i]!.text}`);
    const [k, v] = kv;
    if (v) {
      obj[k] = parseScalar(v);
      i++;
    } else {
      const next = lines[i + 1];
      if (!next || next.indent < expectedIndent || (next.indent === expectedIndent && !next.text.startsWith('-'))) {
        obj[k] = null;
        i++;
      } else {
        const [nested, nextIdx] = parseYamlLines(lines, i + 1, next.indent);
        obj[k] = nested;
        i = nextIdx;
      }
    }
  }
  return [obj, i];
}

function parseYaml(content: string): Record<string, any> {
  const lines: RawLine[] = [];
  for (const rawLine of content.split(/\r?\n/)) {
    const cleaned = stripYamlComment(rawLine).replace(/\s+$/, '');
    if (!cleaned.trim()) continue;
    const indent = cleaned.length - cleaned.trimStart().length;
    lines.push({ indent, text: cleaned.trim() });
  }
  const [parsed] = parseYamlLines(lines, 0, lines[0]?.indent ?? 0);
  return parsed as Record<string, any>;
}

async function readAllowedEnvFromConfigTs(): Promise<string[]> {
  const src = await readFile(resolve(root, 'finweave-backend/src/runtime/config.ts'), 'utf8');
  const match = /const allowedEnv\s*=\s*\[([^\]]+)\]/m.exec(src);
  assert.ok(match, 'Could not find allowedEnv in config.ts');
  return Array.from(match[1]!.matchAll(/'([^']+)'/g), m => m[1]!);
}

test('P1-08: fw-user.yaml va fw-ops.yaml khop quy dinh Cloud Run va config.ts allowlist', async () => {
  const allowedEnv = await readAllowedEnvFromConfigTs();
  const specs = [
    {
      file: 'infra/gcp/fw-user.yaml',
      name: 'fw-user',
      profile: 'user',
      sa: 'fw-user-rt@finweave-run.iam.gserviceaccount.com',
      cpu: '1',
      memory: '1Gi',
      maxScale: '3',
      concurrency: 40,
      timeoutSeconds: 300,
      secretName: 'fw-user-config',
      corsOrigin: 'https://finweave.pages.dev',
      needsEncryptionKey: true,
    },
    {
      file: 'infra/gcp/fw-ops.yaml',
      name: 'fw-ops',
      profile: 'ops',
      sa: 'fw-ops-rt@finweave-run.iam.gserviceaccount.com',
      cpu: '1',
      memory: '512Mi',
      maxScale: '1',
      concurrency: 10,
      timeoutSeconds: 60,
      secretName: 'fw-ops-config',
      corsOrigin: 'https://finweave-admin.pages.dev',
      needsEncryptionKey: false,
    },
  ] as const;

  for (const spec of specs) {
    const raw = await readFile(resolve(root, spec.file), 'utf8');
    assert.doesNotMatch(raw, /:latest\b/, `${spec.file} must not use :latest`);
    const doc = parseYaml(raw);

    assert.equal(doc.apiVersion, 'serving.knative.dev/v1');
    assert.equal(doc.kind, 'Service');
    assert.equal(doc.metadata.name, spec.name);
    assert.equal(doc.metadata.labels.app, 'finweave');
    assert.equal(doc.metadata.labels.env, 'prod');
    assert.equal(doc.metadata.labels.component, spec.name);
    assert.equal(doc.metadata.annotations['run.googleapis.com/ingress'], 'all');
    assert.deepEqual(
      JSON.parse(String(doc.metadata.annotations['run.googleapis.com/custom-audiences'] ?? 'null')),
      [spec.name],
    );

    const tpl = doc.spec.template;
    assert.equal(tpl.metadata.annotations['autoscaling.knative.dev/minScale'], '0');
    assert.equal(tpl.metadata.annotations['autoscaling.knative.dev/maxScale'], spec.maxScale);
    assert.equal(tpl.metadata.annotations['run.googleapis.com/cpu-throttling'], 'true');
    assert.equal(tpl.metadata.annotations['run.googleapis.com/startup-cpu-boost'], 'true');

    assert.equal(tpl.spec.serviceAccountName, spec.sa);
    assert.equal(tpl.spec.containerConcurrency, spec.concurrency);
    assert.equal(tpl.spec.timeoutSeconds, spec.timeoutSeconds);

    const vol = tpl.spec.volumes[0];
    assert.equal(vol.name, 'fw-config');
    assert.equal(vol.secret.secretName, spec.secretName);
    assert.equal(vol.secret.items[0].path, 'config.json');
    assert.match(String(vol.secret.items[0].key), /^\d+$/, `${spec.file} secret volume must pin numeric version`);

    const container = tpl.spec.containers[0];
    assert.match(container.image, /^asia-southeast1-docker\.pkg\.dev\/finweave-run\/finweave\/backend@sha256:[0-9a-f]{64}$/);
    assert.equal(container.ports[0].containerPort, 8080);
    assert.equal(container.resources.limits.cpu, spec.cpu);
    assert.equal(container.resources.limits.memory, spec.memory);

    const mount = container.volumeMounts[0];
    assert.equal(mount.name, 'fw-config');
    assert.equal(mount.mountPath, '/secrets/fw');
    assert.equal(mount.readOnly, true);

    assert.equal(container.startupProbe.httpGet.path, '/health');
    assert.equal(container.startupProbe.httpGet.port, 8080);
    assert.equal(container.livenessProbe.httpGet.path, '/health');
    assert.equal(container.livenessProbe.httpGet.port, 8080);

    const envMap = new Map<string, any>();
    for (const entry of container.env) {
      envMap.set(entry.name, entry);
      if (entry.name.startsWith('FW_')) {
        assert.ok(allowedEnv.includes(entry.name), `Disallowed FW_* env var in ${spec.file}: ${entry.name}`);
      }
      if (entry.valueFrom?.secretKeyRef) {
        assert.match(
          String(entry.valueFrom.secretKeyRef.key),
          /^\d+$/,
          `Secret ${entry.valueFrom.secretKeyRef.name} must pin numeric version`,
        );
      }
    }

    assert.equal(envMap.get('FW_PROFILE')?.value, spec.profile);
    assert.equal(envMap.get('FW_MODE')?.value, 'production');
    assert.equal(envMap.get('FW_SECRET_FILE')?.value, '/secrets/fw/config.json');
    assert.equal(envMap.get('FW_CORS_ORIGIN')?.value, spec.corsOrigin);
    assert.equal(new URL(spec.corsOrigin).port, '');
    assert.equal(envMap.get('FW_EDGE_SHARED_SECRET')?.valueFrom?.secretKeyRef?.name, 'fw-edge-secret');
    assert.equal(envMap.get('CRON_SECRET')?.valueFrom?.secretKeyRef?.name, 'fw-cron-secret');
    assert.equal(
      Boolean(envMap.get('FW_DATA_ENCRYPTION_KEY')),
      spec.needsEncryptionKey,
      `FW_DATA_ENCRYPTION_KEY mismatch for ${spec.file}`,
    );
  }
});

test('P1-08: loadConfig() va listenAddress() khoi dong thanh cong voi bo bien moi truong tu manifest', async () => {
  const scratch = await mkdtemp(resolve(tmpdir(), 'fw-cr-manifest-cfg-'));
  const prevEnv = { ...process.env };
  try {
    for (const profile of ['user', 'ops'] as const) {
      const yaml = parseYaml(await readFile(resolve(root, `infra/gcp/fw-${profile}.yaml`), 'utf8'));
      const container = yaml.spec.template.spec.containers[0];
      const secretPath = resolve(scratch, `${profile}-config.json`);

      const key1 = randomBytes(32).toString('base64url');
      const key2 = randomBytes(32).toString('base64url');
      const key3 = randomBytes(32).toString('base64url');
      const secretPayload: Record<string, unknown> = {
        profile,
        databaseUrl: 'postgresql://finweave_app:pw@ep-example.ap-southeast-1.aws.neon.tech/finweave?sslmode=require',
        origin: profile === 'user' ? 'https://finweave.pages.dev' : 'https://finweave-admin.pages.dev',
        pepper: key1,
        replayKey: key2,
        recoveryEpoch: 1,
        local: false,
      };
      if (profile === 'ops') {
        secretPayload.opsBusinessDatabaseUrl =
          'postgresql://finweave_ops:pw@ep-example-ops.ap-southeast-1.aws.neon.tech/finweave?sslmode=require';
        secretPayload.factorKey = key3;
      }
      await writeFile(secretPath, JSON.stringify(secretPayload), 'utf8');

      for (const k of Object.keys(process.env)) {
        if (k.startsWith('FW_')) delete process.env[k];
      }
      for (const entry of container.env) {
        if (entry.value !== undefined) {
          process.env[entry.name] = String(entry.value);
        } else if (entry.valueFrom?.secretKeyRef) {
          process.env[entry.name] = randomBytes(32).toString('hex');
        }
      }
      process.env.FW_SECRET_FILE = secretPath;
      process.env.PORT = '8080';

      const cfg = await loadConfig();
      assert.equal(cfg.profile, profile);
      assert.equal(cfg.mode, 'production');
      assert.deepEqual(listenAddress(cfg), { host: '0.0.0.0', port: 8080 });
    }
  } finally {
    for (const k of Object.keys(process.env)) {
      if (!(k in prevEnv)) delete process.env[k];
    }
    Object.assign(process.env, prevEnv);
    await rm(scratch, { recursive: true, force: true });
  }
});
