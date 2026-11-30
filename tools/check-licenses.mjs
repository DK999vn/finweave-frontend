import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const dirsArgIdx = args.indexOf('--dirs');
const repoRoot = path.resolve(import.meta.dirname, '..');
const defaultTargets = [
  path.join(repoRoot, 'finweave-backend', 'node_modules'),
  path.join(repoRoot, 'finweave-web', 'node_modules'),
];

const targetDirs =
  dirsArgIdx >= 0 && args[dirsArgIdx + 1]
    ? args[dirsArgIdx + 1]
        .split(',')
        .map(s => path.resolve(s.trim()))
        .filter(Boolean)
    : defaultTargets;

const PERMISSIVE_TOKENS = ['MIT', 'ISC', 'BSD', 'APACHE', '0BSD', 'UNLICENSE', 'CC0', 'ZLIB', 'WTFPL', 'BLUEOAK'];
const FORBIDDEN_TOKEN_REGEX = /(?:^|[^A-Z0-9])(GPL|AGPL|SSPL)(?:[^A-Z0-9]|$)/i;

export function isLicenseBlocked(rawLicense) {
  const lic =
    typeof rawLicense === 'string'
      ? rawLicense.trim()
      : rawLicense && typeof rawLicense === 'object' && 'type' in rawLicense
        ? String(rawLicense.type ?? '')
        : Array.isArray(rawLicense)
          ? rawLicense
              .map(x => (typeof x === 'string' ? x : String(x?.type ?? '')))
              .filter(Boolean)
              .join(' OR ')
          : '';

  if (!lic) return { blocked: false, license: 'UNSPECIFIED' };
  if (!FORBIDDEN_TOKEN_REGEX.test(lic)) return { blocked: false, license: lic };

  // Check dual/disjunctive licenses like "(MIT OR GPL-2.0)": allowed if any OR branch is permissive.
  const normalized = lic.replace(/[()]/g, ' ');
  if (/\bOR\b/i.test(normalized) && !/\bAND\b/i.test(normalized)) {
    const branches = normalized.split(/\bOR\b/i).map(b => b.trim());
    const hasPermissiveBranch = branches.some(
      b => !FORBIDDEN_TOKEN_REGEX.test(b) && PERMISSIVE_TOKENS.some(tok => b.toUpperCase().includes(tok)),
    );
    if (hasPermissiveBranch) {
      return { blocked: false, license: lic };
    }
  }

  return { blocked: true, license: lic };
}

function scanNodeModules(dir, results, seenDirs) {
  if (!fs.existsSync(dir)) return;
  let real;
  try {
    real = fs.realpathSync(dir);
  } catch {
    real = dir;
  }
  if (seenDirs.has(real)) return;
  seenDirs.add(real);

  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    if (!ent.isDirectory() && !ent.isSymbolicLink()) continue;
    if (ent.name === '.bin' || ent.name === '.cache') continue;
    const full = path.join(dir, ent.name);
    if (ent.name === '.pnpm') {
      for (const storeEntry of fs.readdirSync(full, { withFileTypes: true })) {
        if (!storeEntry.isDirectory()) continue;
        const innerNm = path.join(full, storeEntry.name, 'node_modules');
        if (fs.existsSync(innerNm)) scanNodeModules(innerNm, results, seenDirs);
      }
      continue;
    }
    if (ent.name.startsWith('@')) {
      scanNodeModules(full, results, seenDirs);
      continue;
    }
    const pkgPath = path.join(full, 'package.json');
    if (fs.existsSync(pkgPath)) {
      let realPkgDir;
      try {
        realPkgDir = fs.realpathSync(full);
      } catch {
        realPkgDir = full;
      }
      if (seenDirs.has('pkg:' + realPkgDir)) continue;
      seenDirs.add('pkg:' + realPkgDir);
      results.scannedPackages++;
      try {
        const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
        const licVal = pkg.license ?? pkg.licenses;
        const check = isLicenseBlocked(licVal);
        if (check.blocked) {
          results.blocked.push({
            name: String(pkg.name ?? ent.name),
            version: String(pkg.version ?? '0.0.0'),
            license: check.license,
            path: pkgPath,
          });
        }
      } catch {
        // ignore unreadable package.json
      }
      const nestedNm = path.join(full, 'node_modules');
      if (fs.existsSync(nestedNm)) {
        scanNodeModules(nestedNm, results, seenDirs);
      }
    }
  }
}

const isDirectRun = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename);
if (isDirectRun) {
  const results = { ok: true, scannedPackages: 0, blocked: [] };
  const seenDirs = new Set();
  for (const dir of targetDirs) {
    scanNodeModules(dir, results, seenDirs);
  }
  results.ok = results.blocked.length === 0;
  console.log(JSON.stringify(results, null, 2));
  if (!results.ok) {
    process.exit(1);
  }
}
