import {
  rehearseOnNeonBranch,
  runLockedRuntimeMigration,
  verifySchemaPostMigration,
} from '../src/runtime/neon-migrate.ts';

const mode = process.argv[2];

async function main() {
  if (mode === 'apply') {
    const directUrl = process.env.NEON_DIRECT_DATABASE_URL;
    if (!directUrl) {
      throw Error('NEON_DIRECT_DATABASE_URL env variable is required');
    }
    const migration = await runLockedRuntimeMigration(directUrl, {
      lockTimeout: process.env.FW_MIGRATION_LOCK_TIMEOUT ?? '5s',
      statementTimeout: process.env.FW_MIGRATION_STATEMENT_TIMEOUT ?? '120s',
    });
    const verification = await verifySchemaPostMigration(directUrl);
    console.log(JSON.stringify({ ok: true, mode: 'apply', migration, verification }));
    return;
  }

  if (mode === 'rehearsal') {
    const apiKey = process.env.NEON_API_KEY;
    const projectId = process.env.NEON_PROJECT_ID;
    if (!apiKey || !projectId) {
      throw Error('NEON_API_KEY and NEON_PROJECT_ID env variables are required');
    }
    const result = await rehearseOnNeonBranch({
      apiKey,
      projectId,
      parentBranchId: process.env.NEON_PARENT_BRANCH_ID,
      databaseName: process.env.NEON_DATABASE_NAME,
      roleName: process.env.NEON_ROLE_NAME,
    });
    console.log(JSON.stringify({ ok: true, mode: 'rehearsal', result }));
    return;
  }

  throw Error('Usage: node scripts/migrate-neon.ts <apply|rehearsal>');
}

main().catch(err => {
  const safeCode = err instanceof Error ? err.message.split(':')[0] : 'MIGRATION_FAILED';
  console.error(JSON.stringify({ ok: false, mode: mode ?? 'unknown', error: safeCode }));
  process.exit(1);
});
