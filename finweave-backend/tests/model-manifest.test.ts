import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import test from 'node:test';
import {
  assertStableModelId,
  getModelChain,
  getModelManifest,
  getPrimaryModel,
  listManifestModels,
  parseModelManifest,
  verifyManifestWithGeminiApi,
} from '../src/runtime/model-manifest.ts';
import { root } from '../src/pins.ts';

async function collectTsFiles(dir: string): Promise<string[]> {
  const out: string[] = [];
  const entries = await readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.name === 'node_modules' || entry.name === 'dist' || entry.name === 'dist-admin') continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...(await collectTsFiles(full)));
    } else if (/\.(ts|tsx)$/.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

test('P0-09 manifest pins stable Gemini models and bans preview/retired families', () => {
  const manifest = getModelManifest();
  assert.equal(getPrimaryModel('chat'), 'gemini-3.5-flash-lite');
  assert.equal(getPrimaryModel('planning'), 'gemini-3.5-flash-lite');
  assert.equal(getPrimaryModel('lightweight'), 'gemini-3.5-flash-lite');
  assert.equal(getPrimaryModel('ocr'), 'gemini-3.5-flash-lite');
  assert.equal(getPrimaryModel('textToSql'), 'gemini-3.5-flash-lite');
  assert.equal(getPrimaryModel('voice'), 'gemini-3.5-flash-lite');
  assert.equal(getPrimaryModel('embedding'), 'gemini-embedding-2');
  assert.deepEqual(getModelChain('chat'), ['gemini-3.5-flash-lite', 'gemini-3.8-flash', 'gemini-3.6-flash']);

  const all = listManifestModels(manifest);
  assert(all.length >= 5);
  for (const m of all) {
    assert.equal(m.includes('preview'), false, `Manifest model ${m} must not be preview`);
    assert.equal(/^gemini-(?:1\.|2\.5-)/.test(m), false, `Manifest model ${m} must not be retired 1.x/2.5`);
  }

  assert.throws(() => assertStableModelId('gemini-3.1-flash-lite-preview', 'test'), /DISALLOWED_MODEL/);
  assert.throws(() => assertStableModelId('gemini-2.5-flash', 'test'), /DISALLOWED_MODEL/);
  assert.throws(() => parseModelManifest({ tasks: {} }), /MISSING_TASK/);
});

test('P0-09 static scan: zero deprecated/preview models or scattered GEMINI_*_MODEL env overrides in src', async () => {
  const backendFiles = await collectTsFiles(resolve(root, 'finweave-backend/src'));
  const webFiles = await collectTsFiles(resolve(root, 'finweave-web/src'));
  const bannedPatterns = [
    /gemini-3\.1-flash-lite-preview/,
    /gemini-3-flash-preview/,
    /gemini-2\.5-/,
    /gemini-1\.5-/,
    /GEMINI_CHAT_MODEL/,
    /GEMINI_OCR_MODEL/,
    /GEMINI_VOICE_MODEL/,
    /GEMINI_EMBEDDING_MODEL/,
  ];

  for (const file of [...backendFiles, ...webFiles]) {
    if (file.endsWith('model-manifest.ts')) continue;
    const text = await readFile(file, 'utf8');
    for (const pat of bannedPatterns) {
      assert.equal(pat.test(text), false, `Banned pattern ${pat} found in ${file}`);
    }
  }
});

test('P0-09 verifyManifestWithGeminiApi validates paginated models.list and rejects missing/deprecated models', async () => {
  const manifest = getModelManifest();
  const required = listManifestModels(manifest);

  const half = Math.ceil(required.length / 2);
  const page1Models = required.slice(0, half).map((m) => ({ name: `models/${m}` }));
  const page2Models = required.slice(half).map((m) => ({ name: `models/${m}` }));

  let calls = 0;
  const okResult = await verifyManifestWithGeminiApi({
    apiKey: 'test-key',
    manifest,
    fetcher: async (url) => {
      calls += 1;
      const u = String(url);
      if (!u.includes('pageToken=')) {
        return new Response(JSON.stringify({ models: page1Models, nextPageToken: 'page-2' }), { status: 200 });
      }
      return new Response(JSON.stringify({ models: page2Models }), { status: 200 });
    },
  });
  assert.equal(calls, 2);
  assert.deepEqual(okResult.missing, []);
  assert.deepEqual(okResult.deprecated, []);

  const missingResult = await verifyManifestWithGeminiApi({
    apiKey: 'test-key',
    manifest,
    fetcher: async () =>
      new Response(JSON.stringify({ models: [{ name: 'models/gemini-3.8-flash' }] }), { status: 200 }),
  });
  assert(missingResult.missing.includes('gemini-3.5-flash-lite'));

  const deprecatedResult = await verifyManifestWithGeminiApi({
    apiKey: 'test-key',
    manifest,
    fetcher: async () =>
      new Response(
        JSON.stringify({
          models: required.map((m) =>
            m === 'gemini-3.6-flash'
              ? { name: `models/${m}`, deprecationStatus: { state: 'DEPRECATED' } }
              : { name: `models/${m}` },
          ),
        }),
        { status: 200 },
      ),
  });
  assert.deepEqual(deprecatedResult.deprecated, ['gemini-3.6-flash']);
});
