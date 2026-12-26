const nodemailer = require('nodemailer');
const { env } = require('../config/env');

let cachedTransporter = null;

function getTransporter() {
  if (cachedTransporter) return cachedTransporter;
  if (env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASS) {
    cachedTransporter = nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_PORT === 465,
      auth: {
        user: env.SMTP_USER,
        pass: env.SMTP_PASS,
      },
    });
    return cachedTransporter;
  }
  return null;
}

async function sendEmail({ to, subject, html, text, attachments = [] }) {
  const transporter = getTransporter();
  if (!transporter) {
    if (env.NODE_ENV !== 'test') {
      console.log(`[Email Service - Dev Log] To: ${to} | Subject: ${subject}\n${text || html}`);
    }
    return { sent: false, mode: 'dev_log' };
  }
  const info = await transporter.sendMail({
    from: env.EMAIL_FROM,
    to,
    subject,
    text,
    html,
    attachments,
  });
  return { sent: true, messageId: info.messageId };
}

module.exports = { sendEmail };

