const Bull = require('bull');
const { notify } = require('../services/notification.service');
const logger = require('../utils/logger');

const redisConfig = {
  host: process.env.REDIS_HOST || '127.0.0.1',
  port: process.env.REDIS_PORT || 6379,
  password: process.env.REDIS_PASSWORD || undefined,
};

// ─── Queues ───────────────────────────────────────────────────────────────────

const emailQueue = new Bull('email', { redis: redisConfig });
const whatsappQueue = new Bull('whatsapp', { redis: redisConfig });

// ─── Email Worker ─────────────────────────────────────────────────────────────

emailQueue.process(async (job) => {
  const { to, subject, html } = job.data;
  const { sendEmail } = require('../services/notification.service');
  await sendEmail({ to, subject, html });
  logger.info(`Email job done: ${to}`);
});

// ─── WhatsApp Worker ──────────────────────────────────────────────────────────

whatsappQueue.process(async (job) => {
  const { phone, message } = job.data;
  const { sendWhatsApp } = require('../services/notification.service');
  await sendWhatsApp(phone, message);
  logger.info(`WhatsApp job done: ${phone}`);
});

// ─── Error handlers ───────────────────────────────────────────────────────────

emailQueue.on('failed', (job, err) => {
  logger.error(`Email job ${job.id} failed: ${err.message}`);
});

whatsappQueue.on('failed', (job, err) => {
  logger.error(`WhatsApp job ${job.id} failed: ${err.message}`);
});

// ─── Helpers to add jobs ──────────────────────────────────────────────────────

const addEmailJob = (data, opts = {}) =>
  emailQueue.add(data, { attempts: 3, backoff: 5000, ...opts });

const addWhatsAppJob = (data, opts = {}) =>
  whatsappQueue.add(data, { attempts: 3, backoff: 5000, ...opts });

module.exports = { emailQueue, whatsappQueue, addEmailJob, addWhatsAppJob };
