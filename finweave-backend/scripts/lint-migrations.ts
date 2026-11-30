// P9-05: CLI lint toan bo migration trong finweave-backend/database/runtime.
import { resolve } from 'node:path';
import { lintMigrationDirectory } from '../src/runtime/migration-lint.ts';

function argValue(flag: string): string | undefined {
  const idx = process.argv.indexOf(flag);
  return idx >= 0 ? process.argv[idx + 1] : undefined;
}

const defaultDir = resolve(import.meta.dirname, '..', 'database', 'runtime');
const targetDir = resolve(argValue('--dir') ?? defaultDir);
const minIdRaw = argValue('--since');
const minEnforcedId = minIdRaw ? Number(minIdRaw) : undefined;

const result = await lintMigrationDirectory(targetDir, { minEnforcedId });
console.log(JSON.stringify(result, null, 2));

if (!result.ok) {
  process.exit(1);
}
