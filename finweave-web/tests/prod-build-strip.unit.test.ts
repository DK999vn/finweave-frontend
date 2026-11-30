import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const webRoot = resolve(__dirname, '..');
const viteBin = resolve(webRoot, 'node_modules/vite/bin/vite.js');

function runViteBuild(outDir: string, envOverrides: Record<string, string | undefined>) {
  const env: Record<string, string | undefined> = { ...process.env };
  for (const [k, v] of Object.entries(envOverrides)) {
    if (v === undefined) delete env[k];
    else env[k] = v;
  }
  execFileSync(process.execPath, [viteBin, 'build', '--outDir', outDir], {
    cwd: webRoot,
    env: env as NodeJS.ProcessEnv,
    stdio: 'pipe',
  });
}

describe('P0-12 production build strips mockServiceWorker.js and /design', () => {
  it('excludes mockServiceWorker.js and DesignPage chunks in backend/default production builds', { timeout: 60000 }, () => {
    for (const mode of ['backend', undefined] as const) {
      const outDir = mkdtempSync(join(tmpdir(), 'fw-prod-build-'));
      try {
        runViteBuild(outDir, { VITE_DATA_MODE: mode, VITE_ENABLE_DESIGN: undefined });
        expect(existsSync(join(outDir, 'mockServiceWorker.js'))).toBe(false);

        const assetsDir = join(outDir, 'assets');
        const assetFiles = readdirSync(assetsDir);
        expect(assetFiles.some((f) => /DesignPage/i.test(f))).toBe(false);

        const jsFiles = assetFiles.filter((f) => f.endsWith('.js'));
        for (const jsFile of jsFiles) {
          const text = readFileSync(join(assetsDir, jsFile), 'utf8');
          expect(text).not.toContain('module-catalogue');
          expect(text).not.toContain('screen-catalogue');
        }
      } finally {
        rmSync(outDir, { recursive: true, force: true });
      }
    }
  });

  it('retains mockServiceWorker.js and DesignPage in synthetic_mock builds for Playwright E2E', { timeout: 60000 }, () => {
    const outDir = mkdtempSync(join(tmpdir(), 'fw-mock-build-'));
    try {
      runViteBuild(outDir, { VITE_DATA_MODE: 'synthetic_mock', VITE_ENABLE_DESIGN: undefined });
      expect(existsSync(join(outDir, 'mockServiceWorker.js'))).toBe(true);
      const assetFiles = readdirSync(join(outDir, 'assets'));
      expect(assetFiles.some((f) => /DesignPage/i.test(f))).toBe(true);
    } finally {
      rmSync(outDir, { recursive: true, force: true });
    }
  });
});
