import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import { sendWebhook } from '../src/runtime/mail-webhook.ts';

const mail = { email: 'owner@example.test', challengeId: 'challenge-1', code: '123456' };
const url = 'https://script.google.com/macros/s/AKfycb_test_deployment_id_000000/exec';
const secret = 'k'.repeat(64);
const origin = 'https://example.test';

// Chạy đúng file Apps Script trong một sandbox giả lập các dịch vụ Google.
async function relay(quota = 100) {
  const sent: any[] = [], cache = new Map<string, string>();
  const context = vm.createContext({
    PropertiesService: { getScriptProperties: () => ({ getProperty: () => secret }) },
    Utilities: {
      Charset: { UTF_8: 'utf8' },
      computeHmacSha256Signature: (value: string, key: string) => [...createHmac('sha256', key).update(value, 'utf8').digest()].map(b => (b << 24) >> 24),
    },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    CacheService: { getScriptCache: () => ({ get: (k: string) => cache.get(k) ?? null, put: (k: string, v: string) => cache.set(k, v) }) },
    MailApp: { getRemainingDailyQuota: () => quota, sendEmail: (m: unknown) => sent.push(m) },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: (text: string) => ({ setMimeType: () => text }) },
  });
  vm.runInContext(await readFile(new URL('../../infra/mail-relay/Code.gs', import.meta.url), 'utf8'), context);
  const post = (contents: string) => JSON.parse((context as any).doPost({ postData: { contents } }));
  const fetcher = (async (_url: unknown, init?: RequestInit) => new Response(JSON.stringify(post(init!.body as string)), { status: 200 })) as typeof fetch;
  return { sent, post, fetcher };
}

test('signed mail reaches the relay once, even when the backend retries it', async () => {
  const r = await relay();
  await sendWebhook(mail, origin, { url, secret, fetch: r.fetcher });
  await sendWebhook(mail, origin, { url, secret, fetch: r.fetcher });
  assert.equal(r.sent.length, 1);
  assert.equal(r.sent[0].to, mail.email);
  assert.match(r.sent[0].body, /123456/);
  assert.equal(r.sent[0].subject.includes('123456'), false);
});

test('the relay rejects a wrong secret, a tampered payload and a stale message', async () => {
  const r = await relay();
  await assert.rejects(sendWebhook(mail, origin, { url, secret: 'x'.repeat(64), fetch: r.fetcher }), (e: any) => e.reason === 'provider_auth');
  let captured = '';
  await sendWebhook(mail, origin, { url, secret, fetch: (async (_u: unknown, init?: RequestInit) => { captured = init!.body as string; return new Response('{"ok":true}'); }) as typeof fetch });
  const body = JSON.parse(captured);
  assert.deepEqual(r.post(JSON.stringify({ ...body, payload: body.payload.replace(mail.email, 'attacker@example.test') })), { ok: false, error: 'signature' });
  await assert.rejects(sendWebhook(mail, origin, { url, secret, now: () => Date.now() - 600_000, fetch: r.fetcher }), { code: 'SERVICE_UNAVAILABLE' });
  assert.equal(r.sent.length, 0);
});

test('configuration, quota and transport failures never count as delivered', async () => {
  for (const options of [{ url: 'https://attacker.example/exec', secret }, { url, secret: 'short' }, {}]) {
    await assert.rejects(sendWebhook(mail, origin, { ...options, fetch: (async () => assert.fail('must not send')) as typeof fetch }), (e: any) => e.reason === 'configuration');
  }
  await assert.rejects(sendWebhook(mail, origin, { url, secret, fetch: (await relay(0)).fetcher }), (e: any) => e.reason === 'rate_limit');
  for (const fetcher of [async () => new Response('<html>', { status: 200 }), async () => new Response('', { status: 500 }), async () => { throw Error('network'); }]) {
    await assert.rejects(sendWebhook(mail, origin, { url, secret, fetch: fetcher as typeof fetch }), { code: 'SERVICE_UNAVAILABLE' });
  }
});
