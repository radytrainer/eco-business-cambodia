/**
 * Validates migrated data after an import.
 *
 *   pnpm --filter @eco/api verify:migration [--source-system <name>] [--report <file.json>]
 *   node dist/cli/verify-migration.js ...
 *
 * Exits with code 1 when any error-level issue is found, so it can gate a release.
 */
import 'reflect-metadata';
import { writeFileSync } from 'fs';
import { PrismaClient } from '@prisma/client';
import { verifyMigration } from '../migration/verify-migration';

function arg(name: string) {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 ? process.argv[i + 1] : undefined;
}

async function main() {
  const prisma = new PrismaClient();
  try {
    const report = await verifyMigration(prisma, arg('source-system'));
    console.log(`\nMigration verification`);
    console.log(`  records checked     ${report.checked}`);
    console.log(`  errors              ${report.errors}`);
    console.log(`  warnings            ${report.warnings}`);
    for (const s of report.bySource) console.log(`  source ${s.sourceSystem}: ${s.records} records (${Object.entries(s.permission).map(([k, v]) => `${k} ${v}`).join(', ')})`);
    if (report.issues.length) {
      console.log('\nIssues:');
      for (const i of report.issues) console.log(`  [${i.severity}] ${i.sourceSystem}/${i.sourceId} ${i.code}: ${i.message}`);
    }
    const out = arg('report');
    if (out) writeFileSync(out, JSON.stringify(report, null, 2));
    process.exitCode = report.errors ? 1 : 0;
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((e: unknown) => {
  console.error(e);
  process.exit(1);
});
