/**
 * Creates (or promotes) a real SUPER_ADMIN account. The password is typed at a hidden prompt: it is never
 * passed on the command line, stored in a file or printed. Same password rules and argon2id hashing as the API.
 *
 * Run it against the LOCAL database before `infrastructure/scripts/export-local-data.sh`: the account then
 * travels to AWS with the rest of the data (the demo accounts are suspended there).
 *
 * Usage (from apps/api):  pnpm create-admin <email> "<Full name>"
 */
import { PrismaClient } from '@prisma/client';
import * as argon2 from 'argon2';
import * as readline from 'node:readline';
import { Writable } from 'node:stream';
import { passwordSchema } from '@eco/validation';

const prisma = new PrismaClient();

/** One reader for every prompt; typed characters are not echoed. */
let muted = false;
const rl = readline.createInterface({
  input: process.stdin,
  output: new Writable({ write: (chunk, enc, cb) => { if (!muted) process.stdout.write(chunk, enc); cb(); } }),
  terminal: true,
});
const lines: string[] = [];
const waiting: ((l: string | undefined) => void)[] = [];
rl.on('line', (l) => (waiting.length ? waiting.shift()!(l) : lines.push(l)));
rl.on('close', () => waiting.splice(0).forEach((w) => w(undefined)));

async function askHidden(question: string): Promise<string> {
  muted = false;
  process.stdout.write(question);
  muted = true;
  const answer = lines.length ? lines.shift() : await new Promise<string | undefined>((r) => waiting.push(r));
  muted = false;
  process.stdout.write('\n');
  if (answer === undefined) throw new Error('No input.');
  return answer;
}

async function main() {
  const [email, ...nameParts] = process.argv.slice(2);
  const name = nameParts.join(' ').trim();
  if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || !name) throw new Error('Usage: pnpm create-admin <email> "<Full name>"');
  if (email.toLowerCase().endsWith('@demo.eco-business.local')) throw new Error('Use a real email address, not a demo one.');

  const password = await askHidden(`Password for ${email}: `);
  const parsed = passwordSchema.safeParse(password);
  if (!parsed.success) throw new Error(parsed.error.issues.map((i) => i.message).join('; '));
  if ((await askHidden('Repeat the password: ')) !== password) throw new Error('The passwords do not match.');

  const passwordHash = await argon2.hash(password, { type: argon2.argon2id });
  const roles = await prisma.role.findMany({ where: { key: { in: ['USER', 'SUPER_ADMIN'] } } });
  if (roles.length !== 2) throw new Error('Roles missing: run the seed first.');

  await prisma.$transaction(async (tx) => {
    const user = await tx.user.upsert({
      where: { email: email.toLowerCase() },
      create: { email: email.toLowerCase(), name, passwordHash, emailVerifiedAt: new Date(), status: 'ACTIVE' },
      update: { name, passwordHash, status: 'ACTIVE', deletedAt: null },
    });
    await tx.userRole.createMany({ data: roles.map((r) => ({ userId: user.id, roleId: r.id })), skipDuplicates: true });
    await tx.refreshToken.deleteMany({ where: { userId: user.id } }); // a new password signs out old sessions
    await tx.auditLog.create({ data: { action: 'user.create_admin', entityType: 'user', entityId: user.id, after: { email: user.email, roles: ['SUPER_ADMIN'] }, userAgent: 'cli/create-admin' } });
  });
  console.log(`Super admin ready: ${email.toLowerCase()}`);
}

main().catch((e) => { console.error((e as Error).message); process.exitCode = 1; }).finally(() => { rl.close(); return prisma.$disconnect(); });
