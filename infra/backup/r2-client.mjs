// P1-13: Khach S3/R2 khong phu thuoc ngoai (AWS SigV4 bang node:crypto + fetch).
import { createHash, createHmac } from 'node:crypto';

function sha256Hex(data) {
  return createHash('sha256').update(data).digest('hex');
}

function hmac(key, data) {
  return createHmac('sha256', key).update(data).digest();
}

function encodeRfc3986(value) {
  return encodeURIComponent(value).replace(/[!'()*]/g, c => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
}

function formatAmzDates(date) {
  const iso = date.toISOString().replace(/[:-]|\.\d{3}/g, '');
  return {
    amzDate: iso,
    dateStamp: iso.slice(0, 8),
  };
}

/**
 * Sign an S3-compatible R2 HTTP request using AWS Signature Version 4.
 */
export function signR2Request(opts) {
  const {
    method,
    url,
    region = 'auto',
    service = 's3',
    accessKeyId,
    secretAccessKey,
    headers = {},
    payload = Buffer.alloc(0),
    now = new Date(),
  } = opts;

  const target = new URL(url);
  const { amzDate, dateStamp } = formatAmzDates(now);
  const payloadHash = sha256Hex(payload);

  const normalizedHeaders = {
    host: target.host,
    'x-amz-content-sha256': payloadHash,
    'x-amz-date': amzDate,
  };
  for (const [k, v] of Object.entries(headers)) {
    normalizedHeaders[k.toLowerCase()] = String(v).trim().replace(/\s+/g, ' ');
  }

  const sortedHeaderKeys = Object.keys(normalizedHeaders).sort();
  const canonicalHeaders = sortedHeaderKeys.map(k => `${k}:${normalizedHeaders[k]}\n`).join('');
  const signedHeaders = sortedHeaderKeys.join(';');

  const queryPairs = [];
  for (const [k, v] of target.searchParams.entries()) {
    queryPairs.push([encodeRfc3986(k), encodeRfc3986(v)]);
  }
  queryPairs.sort((a, b) => (a[0] === b[0] ? a[1].localeCompare(b[1]) : a[0].localeCompare(b[0])));
  const canonicalQuery = queryPairs.map(([k, v]) => `${k}=${v}`).join('&');

  const canonicalUri = target.pathname
    .split('/')
    .map(seg => encodeRfc3986(decodeURIComponent(seg)))
    .join('/') || '/';

  const canonicalRequest = [
    method.toUpperCase(),
    canonicalUri,
    canonicalQuery,
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join('\n');

  const credentialScope = `${dateStamp}/${region}/${service}/aws4_request`;
  const stringToSign = ['AWS4-HMAC-SHA256', amzDate, credentialScope, sha256Hex(canonicalRequest)].join('\n');

  const kDate = hmac(`AWS4${secretAccessKey}`, dateStamp);
  const kRegion = hmac(kDate, region);
  const kService = hmac(kRegion, service);
  const kSigning = hmac(kService, 'aws4_request');
  const signature = createHmac('sha256', kSigning).update(stringToSign).digest('hex');

  return {
    ...normalizedHeaders,
    authorization: `AWS4-HMAC-SHA256 Credential=${accessKeyId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`,
  };
}

function objectUrl(cfg, key) {
  const base = cfg.endpoint.replace(/\/+$/, '');
  const encodedKey = key
    .split('/')
    .map(s => encodeURIComponent(s))
    .join('/');
  return `${base}/${encodeURIComponent(cfg.bucket)}/${encodedKey}`;
}

export async function uploadEncryptedBackup(cfg, key, ciphertext, metadata = {}, fetchImpl = fetch) {
  const bytes = Buffer.isBuffer(ciphertext) ? ciphertext : Buffer.from(ciphertext);
  const url = objectUrl(cfg, key);
  const extraHeaders = {
    'content-type': 'application/octet-stream',
  };
  for (const [k, v] of Object.entries(metadata)) {
    extraHeaders[`x-amz-meta-${k.toLowerCase()}`] = String(v);
  }
  const headers = signR2Request({
    method: 'PUT',
    url,
    region: cfg.region || 'auto',
    accessKeyId: cfg.accessKeyId,
    secretAccessKey: cfg.secretAccessKey,
    headers: extraHeaders,
    payload: bytes,
  });

  const res = await fetchImpl(url, {
    method: 'PUT',
    headers,
    body: bytes,
  });
  if (!res.ok) {
    throw new Error(`R2_UPLOAD_FAILED:${res.status}`);
  }
  return { key, bytes: bytes.byteLength, sha256: sha256Hex(bytes) };
}

export async function listBackupKeys(cfg, prefix = 'backups/pg18/', fetchImpl = fetch) {
  const base = cfg.endpoint.replace(/\/+$/, '');
  const url = `${base}/${encodeURIComponent(cfg.bucket)}?list-type=2&prefix=${encodeURIComponent(prefix)}`;
  const headers = signR2Request({
    method: 'GET',
    url,
    region: cfg.region || 'auto',
    accessKeyId: cfg.accessKeyId,
    secretAccessKey: cfg.secretAccessKey,
  });
  const res = await fetchImpl(url, { method: 'GET', headers });
  if (!res.ok) {
    throw new Error(`R2_LIST_FAILED:${res.status}`);
  }
  const xml = await res.text();
  return Array.from(xml.matchAll(/<Key>([^<]+)<\/Key>/g), m => m[1]);
}

export function selectLatestBackupKey(keys) {
  const dumps = keys.filter(k => k.endsWith('.dump.age')).sort();
  if (!dumps.length) {
    throw new Error('NO_BACKUP_FOUND_IN_R2');
  }
  return dumps[dumps.length - 1];
}

export async function downloadEncryptedBackup(cfg, key, fetchImpl = fetch) {
  const url = objectUrl(cfg, key);
  const headers = signR2Request({
    method: 'GET',
    url,
    region: cfg.region || 'auto',
    accessKeyId: cfg.accessKeyId,
    secretAccessKey: cfg.secretAccessKey,
  });
  const res = await fetchImpl(url, { method: 'GET', headers });
  if (!res.ok) {
    throw new Error(`R2_DOWNLOAD_FAILED:${res.status}`);
  }
  return Buffer.from(await res.arrayBuffer());
}
