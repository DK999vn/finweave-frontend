#!/usr/bin/env node
/**
 * Bootstrap cryptographic secrets for FinWeave Docker Compose / Production deployment.
 * Writes git-ignored files under .local/ (chmod 600 on POSIX).
 *
 * Usage:
 *   node tools/init-prod-secret.mjs
 *   node tools/init-prod-secret.mjs --origin https://finweave.pages.dev --db "postgresql://..."
 */
import { randomBytes } from 'node:crypto';
import { mkdir, writeFile, chmod } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const readArg = (name, fallback) => {
  const idx = args.indexOf(name);
  return idx >= 0 && args[idx + 1] ? args[idx + 1] : fallback;
};

const dbPassword = readArg('--pg-password', randomBytes(18).toString('base64url'));
const databaseUrl = readArg(
  '--db',
  `postgresql://finweave_app:${dbPassword}@postgres:5432/finweave`,
);
const origin = readArg('--origin', 'http://localhost:8080');
const recoveryEpoch = Number(readArg('--epoch', '0'));
const localFlag = origin.startsWith('http://127.0.0.1') || origin.startsWith('http://localhost');

const secretObj = {
  profile: 'user',
  databaseUrl,
  origin,
  pepper: randomBytes(32).toString('base64url'),
  replayKey: randomBytes(32).toString('base64url'),
  recoveryEpoch,
  local: localFlag,
};

const outDir = resolve(root, '.local');
const secretPath = resolve(outDir, 'docker-user-secret.json');
const envPath = resolve(root, '.env.docker.example');

await mkdir(outDir, { recursive: true });
await writeFile(secretPath, JSON.stringify(secretObj, null, 2) + '\n', { mode: 0o600 });
await chmod(secretPath, 0o600).catch(() => {});

const envTemplate = [
  '# Copy this file to .env before running: docker compose up -d --build',
  `POSTGRES_DB=finweave`,
  `POSTGRES_USER=finweave_app`,
  `POSTGRES_PASSWORD=${dbPassword}`,
  `FW_PROFILE=user`,
  `FW_MODE=production`,
  `FW_HOST_SECRET_FILE=./.local/docker-user-secret.json`,
  `WEB_PORT=8080`,
  '',
  '# Optional Free Email OTP via Resend (https://resend.com - 3,000 emails/mo free)',
  '# RESEND_API_KEY=re_xxxxxxxxxxxxx',
  '# RESEND_FROM_EMAIL=FinWeave <onboarding@resend.dev>',
  '',
  '# Optional Free Gemini AI / Vision OCR fallback on server',
  '# GEMINI_API_KEY=AIza...',
  '',
  '# Optional Grafana Cloud Free (Alloy observability)',
  '# GRAFANA_CLOUD_PROM_URL=https://prometheus-prod-xx.grafana.net/api/prom/push',
  '# GRAFANA_CLOUD_LOKI_URL=https://logs-prod-xx.grafana.net/loki/api/v1/push',
  '# GRAFANA_CLOUD_USER=123456',
  '# GRAFANA_CLOUD_API_KEY=glc_xxxxxxxxx',
  '',
].join('\n');

await writeFile(envPath, envTemplate);

console.log('Generated FinWeave deployment secrets:');
console.log(' - Secret file:', secretPath);
console.log(' - Env template:', envPath);
console.log('Next step: copy .env.docker.example -> .env and run: docker compose up -d --build');
