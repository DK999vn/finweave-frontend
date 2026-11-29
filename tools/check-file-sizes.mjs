import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const rootArgIndex = args.indexOf('--root');
const repoRoot =
  rootArgIndex >= 0 && args[rootArgIndex + 1]
    ? path.resolve(args[rootArgIndex + 1])
    : path.resolve(import.meta.dirname, '..');

const exceptionsPathArgIndex = args.indexOf('--exceptions');
const exceptionsPath =
  exceptionsPathArgIndex >= 0 && args[exceptionsPathArgIndex + 1]
    ? path.resolve(args[exceptionsPathArgIndex + 1])
    : path.resolve(import.meta.dirname, 'file-size-exceptions.json');

const policy = fs.existsSync(exceptionsPath)
  ? JSON.parse(fs.readFileSync(exceptionsPath, 'utf8'))
  : { warnThresholdLines: 500, errorThresholdLines: 800, exceptions: {} };

const WARN_LINES = Number(policy.warnThresholdLines ?? 500);
const ERROR_LINES = Number(policy.errorThresholdLines ?? 800);
const EXCEPTIONS = policy.exceptions ?? {};
const SCAN_ROOTS = ['finweave-backend/src', 'finweave-web/src', 'finweave-web/admin', 'packages'];
const IGNORE_DIRS = new Set(['node_modules', 'dist', 'dist-mock', 'dist-admin', 'dist-admin-mock', '.local']);

function walk(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (IGNORE_DIRS.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(full, out);
    } else if (/\.(ts|tsx|mts|mjs)$/.test(entry.name) && !entry.name.includes('.generated.')) {
      const content = fs.readFileSync(full, 'utf8');
      const lines = content.split(/\r?\n/).length;
      const rel = path.relative(repoRoot, full).replace(/\\/g, '/');
      out.push({ file: rel, lines });
    }
  }
  return out;
}

const files = SCAN_ROOTS.flatMap(r => walk(path.join(repoRoot, r))).sort((a, b) => b.lines - a.lines);
const todayIso = new Date().toISOString().slice(0, 10);
const warnings = [];
const errors = [];

for (const item of files) {
  const ex = EXCEPTIONS[item.file];
  if (item.lines > ERROR_LINES) {
    if (!ex) {
      errors.push({ ...item, reason: `EXCEEDS_${ERROR_LINES}_LINES_WITHOUT_EXCEPTION` });
    } else if (ex.expiresAt && ex.expiresAt < todayIso) {
      errors.push({ ...item, maxLines: ex.maxLines, expiresAt: ex.expiresAt, reason: 'EXCEPTION_EXPIRED' });
    } else if (item.lines > Number(ex.maxLines ?? ERROR_LINES)) {
      errors.push({ ...item, maxLines: ex.maxLines, reason: 'EXCEEDS_EXCEPTION_CAP' });
    } else {
      warnings.push({ ...item, maxLines: ex.maxLines, expiresAt: ex.expiresAt, note: 'grandfathered-exception' });
    }
  } else if (item.lines > WARN_LINES) {
    warnings.push({ ...item, note: `over-${WARN_LINES}-lines` });
  }
}

const report = {
  ok: errors.length === 0,
  scannedFiles: files.length,
  warnThresholdLines: WARN_LINES,
  errorThresholdLines: ERROR_LINES,
  warningCount: warnings.length,
  errorCount: errors.length,
  warnings,
  errors,
};

console.log(JSON.stringify(report, null, 2));
if (errors.length > 0) {
  process.exit(1);
}
