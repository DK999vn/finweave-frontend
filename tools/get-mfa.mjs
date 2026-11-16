#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const backendDir = resolve(root, 'finweave-backend');
const { totp } = await import(pathToFileURL(resolve(backendDir, 'src/runtime/crypto.ts')).href);

const credsPath = resolve(root, '.local', 'admin-credentials.json');
const creds = JSON.parse(readFileSync(credsPath, 'utf8'));
const seed = Buffer.from(creds.seedBase64Url, 'base64url');

const now = Date.now();
const step = Math.floor(now / 30000);
const remaining = 30 - (Math.floor(now / 1000) % 30);
const code = totp(seed, step);

console.log('\n======================================================');
console.log('       FINWEAVE REAL ADMIN TOTP MFA AUTHENTICATOR     ');
console.log('======================================================');
console.log(` Admin Email:   ${creds.email}`);
console.log(` Password:      ${creds.password}`);
console.log(` Current MFA:   \x1b[32m\x1b[1m${code}\x1b[0m (valid for ${remaining}s)`);
console.log('======================================================\n');
