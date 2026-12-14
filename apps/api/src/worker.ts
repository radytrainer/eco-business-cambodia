/**
 * BullMQ worker: delivers notifications (email + Expo push) and periodic maintenance.
 * Run separately from the API: `node dist/worker.js`.
 */
import 'reflect-metadata';
import { Queue, Worker } from 'bullmq';
import { PrismaClient } from '@prisma/client';
import pino from 'pino';
import { env } from './config/env';
import { NOTIFICATION_QUEUE, NotificationQueueJob, isEmailJob, redisConnection } from './notifications/notifications.service';

const log = pino({ level: 'info' });
const prisma = new PrismaClient();
const e = env();

async function sendEmail(to: string, subject: string, text: string) {
  if (e.MAIL_DRIVER === 'console') {
    // Body is printed only outside production so developers can follow reset links locally.
    log.info({ to, subject, ...(e.NODE_ENV !== 'production' ? { text } : {}) }, 'email (console driver)');
    return;
  }
  // SES via AWS SDK v3 — credentials come from the task role in AWS.
  const { SESv2Client, SendEmailCommand } = await import('@aws-sdk/client-sesv2');
  const ses = new SESv2Client({ region: e.S3_REGION });
  await ses.send(new SendEmailCommand({ FromEmailAddress: e.MAIL_FROM, Destination: { ToAddresses: [to] }, Content: { Simple: { Subject: { Data: subject }, Body: { Text: { Data: text } } } } }));
}

async function sendPush(tokens: string[], title: string, body?: string, data?: Record<string, unknown>) {
  if (!tokens.length) return;
  const res = await fetch('https://exp.host/--/api/v2/push/send', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(tokens.map((to) => ({ to, title, body, data, sound: 'default' }))),
  });
  if (!res.ok) throw new Error(`Expo push failed: ${res.status}`);
  const json = (await res.json()) as { data?: { status: string; details?: { error?: string } }[] };
  // Remove tokens Expo reports as no longer registered
  const dead = (json.data ?? []).map((r, i) => (r.details?.error === 'DeviceNotRegistered' ? tokens[i] : null)).filter((t): t is string => !!t);
  if (dead.length) await prisma.pushToken.deleteMany({ where: { token: { in: dead } } });
}

const notifications = new Worker<NotificationQueueJob>(
  NOTIFICATION_QUEUE,
  async (job) => {
    if (isEmailJob(job.data)) return sendEmail(job.data.to, job.data.subject, job.data.text);
    const user = await prisma.user.findFirst({ where: { id: job.data.userId, deletedAt: null, status: 'ACTIVE' }, include: { pushTokens: true } });
    if (!user) return;
    if (job.data.channels.includes('email')) await sendEmail(user.email, job.data.title, job.data.body ?? job.data.title);
    if (job.data.channels.includes('push')) await sendPush(user.pushTokens.map((t) => t.token), job.data.title, job.data.body, job.data.data);
  },
  { connection: redisConnection(), concurrency: 5 },
);
notifications.on('failed', (job, err) => log.error({ jobId: job?.id, err: err.message }, 'notification job failed'));

// Maintenance: purge expired refresh tokens daily.
const maintenanceQueue = new Queue('maintenance', { connection: redisConnection() });
void maintenanceQueue.upsertJobScheduler('purge-tokens', { pattern: '0 3 * * *' }, { name: 'purge-tokens' });
const maintenance = new Worker(
  'maintenance',
  async () => {
    const cutoff = new Date(Date.now() - 7 * 86400_000);
    const r = await prisma.refreshToken.deleteMany({ where: { expiresAt: { lt: cutoff } } });
    const p = await prisma.passwordResetToken.deleteMany({ where: { expiresAt: { lt: cutoff } } });
    log.info({ refreshTokens: r.count, resetTokens: p.count }, 'purged expired tokens');
  },
  { connection: redisConnection() },
);

log.info('worker started');
const shutdown = async () => {
  await Promise.all([notifications.close(), maintenance.close(), maintenanceQueue.close()]);
  await prisma.$disconnect();
  process.exit(0);
};
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
