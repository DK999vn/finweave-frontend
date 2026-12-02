import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { root } from '../pins.ts';

export type ModelTask =
  | 'chat'
  | 'planning'
  | 'lightweight'
  | 'ocr'
  | 'textToSql'
  | 'voice'
  | 'embedding';

export interface ModelTaskSpec {
  primary: string;
  fallbacks: string[];
  thinkingLevel?: 'minimal' | 'low' | 'medium' | 'high';
  dimensions?: number;
}

export interface ModelManifest {
  schemaVersion: string;
  updatedAt: string;
  sourceOfTruth: string;
  tasks: Record<ModelTask, ModelTaskSpec>;
}

const REQUIRED_TASKS: readonly ModelTask[] = [
  'chat',
  'planning',
  'lightweight',
  'ocr',
  'textToSql',
  'voice',
  'embedding',
];

const MODEL_ID_RE = /^[a-z0-9][a-z0-9.-]{0,79}$/;
const DISALLOWED_MODEL_RE = /(?:-preview|^gemini-(?:1\.0|1\.5|2\.5)-)/i;

let cachedManifest: ModelManifest | null = null;

/** Validates a stable model identifier and rejects preview or retired families. */
export function assertStableModelId(modelId: unknown, context: string): string {
  if (typeof modelId !== 'string' || !MODEL_ID_RE.test(modelId.trim())) {
    throw new Error(`MODEL_MANIFEST_INVALID_ID:${context}`);
  }
  const clean = modelId.trim();
  if (DISALLOWED_MODEL_RE.test(clean)) {
    throw new Error(`MODEL_MANIFEST_DISALLOWED_MODEL:${context}:${clean}`);
  }
  return clean;
}

/** Parses and validates the model manifest JSON object. */
export function parseModelManifest(raw: unknown): ModelManifest {
  if (!raw || typeof raw !== 'object') {
    throw new Error('MODEL_MANIFEST_INVALID_ROOT');
  }
  const doc = raw as Partial<ModelManifest>;
  if (!doc.tasks || typeof doc.tasks !== 'object') {
    throw new Error('MODEL_MANIFEST_MISSING_TASKS');
  }
  const validatedTasks = {} as Record<ModelTask, ModelTaskSpec>;
  for (const task of REQUIRED_TASKS) {
    const spec = (doc.tasks as Record<string, unknown>)[task] as Partial<ModelTaskSpec> | undefined;
    if (!spec || typeof spec !== 'object') {
      throw new Error(`MODEL_MANIFEST_MISSING_TASK:${task}`);
    }
    const primary = assertStableModelId(spec.primary, `${task}.primary`);
    if (!Array.isArray(spec.fallbacks)) {
      throw new Error(`MODEL_MANIFEST_INVALID_FALLBACKS:${task}`);
    }
    const fallbacks = spec.fallbacks.map((fb, idx) =>
      assertStableModelId(fb, `${task}.fallbacks[${idx}]`),
    );
    validatedTasks[task] = {
      primary,
      fallbacks,
      ...(spec.thinkingLevel ? { thinkingLevel: spec.thinkingLevel } : {}),
      ...(typeof spec.dimensions === 'number' ? { dimensions: spec.dimensions } : {}),
    };
  }
  return {
    schemaVersion: String(doc.schemaVersion ?? ''),
    updatedAt: String(doc.updatedAt ?? ''),
    sourceOfTruth: String(doc.sourceOfTruth ?? ''),
    tasks: validatedTasks,
  };
}

/** Loads and caches `docs/agent/model-manifest.json` (or `FW_MODEL_MANIFEST` override). */
export function getModelManifest(manifestPath?: string): ModelManifest {
  const defaultPath = resolve(root, 'docs/agent/model-manifest.json');
  const envOverride = process.env.FW_MODEL_MANIFEST?.trim();
  const resolvedPath = manifestPath ?? (envOverride ? resolve(root, envOverride) : defaultPath);
  if (cachedManifest && resolvedPath === defaultPath && !envOverride) {
    return cachedManifest;
  }
  const raw = JSON.parse(readFileSync(resolvedPath, 'utf8'));
  const parsed = parseModelManifest(raw);
  if (resolvedPath === defaultPath && !envOverride) {
    cachedManifest = parsed;
  }
  return parsed;
}

/** Clears the in-process manifest cache (for tests). */
export function clearModelManifestCache(): void {
  cachedManifest = null;
}

/** Returns the pinned primary Gemini model for the given task. */
export function getPrimaryModel(task: ModelTask): string {
  return getModelManifest().tasks[task].primary;
}

/** Returns `[primary, ...fallbacks]` without duplicates for the given task. */
export function getModelChain(task: ModelTask): string[] {
  const spec = getModelManifest().tasks[task];
  return [...new Set([spec.primary, ...spec.fallbacks])];
}

/** Returns every distinct model ID referenced anywhere in the manifest. */
export function listManifestModels(manifest = getModelManifest()): string[] {
  const all = new Set<string>();
  for (const task of REQUIRED_TASKS) {
    all.add(manifest.tasks[task].primary);
    for (const fb of manifest.tasks[task].fallbacks) all.add(fb);
  }
  return [...all];
}

export interface GeminiModelsListCheckResult {
  checkedModels: string[];
  availableCount: number;
  missing: string[];
  deprecated: string[];
}

/** Calls Gemini `models.list` (handling pagination) and verifies every manifest model exists and is active. */
export async function verifyManifestWithGeminiApi(opts: {
  apiKey?: string;
  fetcher?: typeof fetch;
  manifest?: ModelManifest;
} = {}): Promise<GeminiModelsListCheckResult> {
  const apiKey = opts.apiKey ?? process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY_REQUIRED');
  }
  const fetcher = opts.fetcher ?? fetch;
  const manifest = opts.manifest ?? getModelManifest();
  const required = listManifestModels(manifest);

  const byId = new Map<string, any>();
  let pageToken: string | undefined;
  let pages = 0;

  do {
    const qs = new URLSearchParams({ pageSize: '200' });
    if (pageToken) qs.set('pageToken', pageToken);
    const res = await fetcher(
      `https://generativelanguage.googleapis.com/v1beta/models?${qs.toString()}`,
      {
        method: 'GET',
        headers: { 'x-goog-api-key': apiKey },
        signal: AbortSignal.timeout(10_000),
      },
    );
    if (!res.ok) {
      throw new Error(`GEMINI_MODELS_LIST_HTTP_${res.status}`);
    }
    const body = (await res.json()) as { models?: any[]; nextPageToken?: string };
    for (const entry of body.models ?? []) {
      const fullName = String(entry?.name ?? '').trim();
      const shortName = fullName.startsWith('models/') ? fullName.slice('models/'.length) : fullName;
      if (shortName) byId.set(shortName, entry);
      if (typeof entry?.baseModelId === 'string' && entry.baseModelId.trim()) {
        byId.set(entry.baseModelId.trim(), entry);
      }
    }
    pageToken = typeof body.nextPageToken === 'string' && body.nextPageToken ? body.nextPageToken : undefined;
    pages += 1;
  } while (pageToken && pages < 20);

  const missing: string[] = [];
  const deprecated: string[] = [];
  for (const modelId of required) {
    const entry = byId.get(modelId);
    if (!entry) {
      missing.push(modelId);
      continue;
    }
    const isDeprecated =
      entry.deprecated === true ||
      Boolean(entry.deprecationStatus) ||
      String(entry.state ?? '').toUpperCase() === 'DEPRECATED';
    if (isDeprecated) {
      deprecated.push(modelId);
    }
  }

  return {
    checkedModels: required,
    availableCount: byId.size,
    missing,
    deprecated,
  };
}
