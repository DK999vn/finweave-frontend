import { getModelManifest, listManifestModels, verifyManifestWithGeminiApi } from '../src/runtime/model-manifest.ts';

const manifest = getModelManifest();
const models = listManifestModels(manifest);
const requireLive = process.argv.includes('--require-live');
const apiKey = process.env.GEMINI_API_KEY?.trim();

if (!apiKey) {
  if (requireLive) {
    console.error('FAIL: GEMINI_API_KEY is required with --require-live');
    process.exit(1);
  }
  console.log(
    JSON.stringify({
      status: 'PASS_LOCAL_ONLY',
      schemaVersion: manifest.schemaVersion,
      models,
      reason: 'GEMINI_API_KEY not set; skipped live models.list check',
    }),
  );
  process.exit(0);
}

const check = await verifyManifestWithGeminiApi({ apiKey, manifest });
if (check.missing.length > 0 || check.deprecated.length > 0) {
  console.error(JSON.stringify({ status: 'FAIL', ...check }));
  process.exit(1);
}

console.log(JSON.stringify({ status: 'PASS_LIVE', ...check }));
