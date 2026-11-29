import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { fixture } from '../src/domain/fixtures';
import { periodPreset } from '../src/domain/selectors';
import { askHybridAiAdvisor, loadAiConfig, saveAiConfig } from '../src/services/ai-advisor';

const webRoot = resolve(import.meta.dirname, '..');
const repoRoot = resolve(webRoot, '..');

function walkFiles(dir: string, out: string[] = []): string[] {
  for (const ent of readdirSync(dir, { withFileTypes: true })) {
    if (ent.name === 'node_modules' || ent.name === 'dist' || ent.name === 'dist-admin') continue;
    const p = join(dir, ent.name);
    if (ent.isDirectory()) walkFiles(p, out);
    else if (/\.(ts|tsx|js|jsx|headers|json)$/.test(ent.name)) out.push(p);
  }
  return out;
}

describe('P2-03: no frontend BYOK or direct AI provider calls', () => {
  it('removes Gemini/Ollama domains and geminiKey references from frontend sources and CSP headers', () => {
    const srcFiles = walkFiles(join(webRoot, 'src'));
    const extraFiles = [join(webRoot, 'public/_headers'), join(repoRoot, 'infra/cloudflare/pages.ts')];
    for (const file of [...srcFiles, ...extraFiles]) {
      const content = readFileSync(file, 'utf8');
      expect(content).not.toMatch(/generativelanguage\.googleapis\.com/i);
      expect(content).not.toMatch(/aistudio\.google\.com/i);
      expect(content).not.toMatch(/\bgeminiKey\b/);
      expect(content).not.toMatch(/11434/);
    }
  });

  it('sanitizes legacy localStorage BYOK config to server-proxy with no API key retained', () => {
    const storage = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => storage.get(k) ?? null,
      setItem: (k: string, v: string) => storage.set(k, v),
      removeItem: (k: string) => storage.delete(k),
    });

    try {
      storage.set(
        'finweave.aiConfig.v2',
        JSON.stringify({
          provider: 'gemini',
          geminiKey: 'AIzaTestSecretKey',
          ollamaUrl: 'http://127.0.0.1:11434',
          dailyTokenBudget: 40000,
        }),
      );
      const loaded = loadAiConfig();
      expect(loaded).toEqual({
        provider: 'server-proxy',
        dailyTokenBudget: 40000,
        strictPiiRedaction: true,
      });

      saveAiConfig({ provider: 'local-engine', dailyTokenBudget: 30000, strictPiiRedaction: true });
      const rawSaved = storage.get('finweave.aiConfig.v2') ?? '';
      expect(rawSaved).not.toContain('geminiKey');
      expect(rawSaved).not.toContain('AIzaTestSecretKey');
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('routes askHybridAiAdvisor only via backend server proxy or local engine, never direct Gemini URLs', async () => {
    const fetchedUrls: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        fetchedUrls.push(String(input));
        return new Response(JSON.stringify({ available: true, text: 'Phản hồi từ server proxy', engine: 'Server' }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      }),
    );

    try {
      const store = fixture('F-MOMO-DEMO');
      const period = periodPreset('month', store);
      const res = await askHybridAiAdvisor('Tháng này mình tiêu ổn không?', store, period, null, {
        provider: 'server-proxy',
        dailyTokenBudget: 50000,
        strictPiiRedaction: true,
      });
      expect(res.usedExternalLlm).toBe(true);
      expect(fetchedUrls.length).toBe(1);
      expect(fetchedUrls[0]).toMatch(/(\/v2\/ai\/chat|\/__local\/ai-chat)$/);
      expect(fetchedUrls[0]).not.toContain('generativelanguage');
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
