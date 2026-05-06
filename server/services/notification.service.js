const nodemailer = require('nodemailer');
const logger = require('../utils/logger');

// ─── Email ────────────────────────────────────────────────────────────────────

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: process.env.SMTP_PORT,
  secure: process.env.SMTP_PORT == 465,
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
});

const sendEmail = async ({ to, subject, html, text }) => {
  try {
    await transporter.sendMail({
      from: process.env.EMAIL_FROM,
      to,
      subject,
      html,
      text,
    });
    logger.info(`Email sent to ${to}: ${subject}`);
  } catch (err) {
    logger.error(`Email failed to ${to}: ${err.message}`);
    // Don't throw — notifications are non-critical
  }
};

// ─── WhatsApp (Twilio) ────────────────────────────────────────────────────────

let twilioClient = null;
const getTwilio = () => {
  if (!twilioClient && process.env.TWILIO_ACCOUNT_SID) {
    const twilio = require('twilio');
    twilioClient = twilio(process.env.TWILIO_ACCOUNT_SID, process.env.TWILIO_AUTH_TOKEN);
  }
  return twilioClient;
};

const sendWhatsApp = async (phone, message) => {
  const client = getTwilio();
  if (!client || !phone) return;

  const to = phone.startsWith('whatsapp:') ? phone : `whatsapp:+91${phone}`;
  try {
    await client.messages.create({
      from: process.env.TWILIO_WHATSAPP_FROM,
      to,
      body: message,
    });
    logger.info(`WhatsApp sent to ${to}`);
  } catch (err) {
    logger.error(`WhatsApp failed to ${to}: ${err.message}`);
  }
};

// ─── Notification Templates ───────────────────────────────────────────────────

const notify = {
  statusUpdated: async (user, request, newStatus) => {
    const statusLabels = {
      submitted: 'Submitted',
      under_review: 'Under Review',
      docs_rejected: 'Documents Rejected',
      processing: 'Processing',
      filed: 'Filed',
      completed: 'Completed ✅',
    };

    const label = statusLabels[newStatus] || newStatus;
    const msg = `Your ${request.type} filing (FY ${request.financialYear}) status is now: *${label}*. Login to view details.`;

    if (user.notifyEmail) {
      await sendEmail({
        to: user.email,
        subject: `Filing Status Updated: ${label}`,
        html: `<p>${msg.replace(/\*/g, '<b>').replace(/\*/g, '</b>')}</p>`,
      });
    }

    if (user.notifyWhatsapp && user.phone) {
      await sendWhatsApp(user.phone, msg);
    }
  },

  docRejected: async (user, request, document) => {
    const msg = `⚠️ Your document "${document.name}" for ${request.type} filing was rejected. Reason: ${document.rejectionReason || 'Not specified'}. Please re-upload.`;

    if (user.notifyEmail) {
      await sendEmail({
        to: user.email,
        subject: `Action Required: Document Rejected`,
        html: `<p>${msg}</p>`,
      });
    }

    if (user.notifyWhatsapp && user.phone) {
      await sendWhatsApp(user.phone, msg);
    }
  },

  newMessage: async (user, senderName) => {
    if (user.notifyEmail) {
      await sendEmail({
        to: user.email,
        subject: `New message from ${senderName}`,
        html: `<p>You have a new message from <b>${senderName}</b>. Login to view and reply.</p>`,
      });
    }
  },
};

module.exports = { sendEmail, sendWhatsApp, notify };
