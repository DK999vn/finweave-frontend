import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const { totp } = await import(pathToFileURL(resolve(root, 'finweave-backend/src/runtime/crypto.ts')).href);
const creds = JSON.parse(readFileSync(resolve(root, '.local/admin-credentials.json'), 'utf8'));
const seed = Buffer.from(creds.seedBase64Url, 'base64url');
const code = totp(seed, Math.floor(Date.now() / 30000));

console.log('Logging in with TOTP code:', code);
const loginRes = await fetch('http://127.0.0.1:4183/v2/admin/adminSignIn', {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'X-FW-Contract-Revision': 'FW-API-T1-D1J2-005',
    'X-FW-Client': 'web',
    'Origin': 'http://127.0.0.1:4183'
  },
  body: JSON.stringify({
    contractVersion: '2.0.0',
    requestId: 'req_login',
    operationId: 'adminSignIn',
    workspaceId: null,
    input: { email: creds.email, password: creds.password, mfaCode: code },
    mutation: { idempotencyKey: 'idemp_' + Date.now(), expectedWorkspaceVersion: null, expectedObjectVersions: {}, previewToken: null }
  })
});

console.log('Login HTTP Status:', loginRes.status);
const setCookie = loginRes.headers.get('set-cookie');
console.log('Raw Set-Cookie:', setCookie);

const sessionMatch = setCookie.match(/fw_test_admin_session=([^;]+)/);
const csrfMatch = setCookie.match(/fw_test_admin_csrf=([^;]+)/);
if (!sessionMatch || !csrfMatch) {
  console.error('Failed to parse cookies!');
  process.exit(1);
}

const cookieHeader = `fw_test_admin_session=${sessionMatch[1]}; fw_test_admin_csrf=${csrfMatch[1]}`;
console.log('Testing opsStatus with Cookie:', cookieHeader.slice(0, 50) + '...');

const statusRes = await fetch('http://127.0.0.1:4183/v2/admin/opsStatus', {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'X-FW-Contract-Revision': 'FW-API-T1-D1J2-005',
    'X-FW-Client': 'web',
    'Origin': 'http://127.0.0.1:4183',
    'Cookie': cookieHeader
  },
  body: JSON.stringify({
    contractVersion: '2.0.0',
    requestId: 'req_ops_status',
    operationId: 'opsStatus',
    workspaceId: null,
    input: {},
    mutation: null
  })
});

console.log('OpsStatus HTTP Status:', statusRes.status);
const statusData = await statusRes.json();
console.log('Ops State Environment:', statusData.data?.environment);
console.log('Ops State Build:', statusData.data?.build);
console.log('Ops State Sources:', statusData.data?.sources?.length);
console.log('Ops State Jobs:', statusData.data?.jobs?.length);
console.log('Ops State Accounts:', statusData.data?.accounts?.length);
console.log('Ops State Audit items:', statusData.data?.audit?.length);
