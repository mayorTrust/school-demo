import nodemailer from 'nodemailer';
import { env } from '../config/env.js';

let transporter = null;

function getTransporter() {
  if (transporter) return transporter;
  if (env.SMTP.host && env.SMTP.user && env.SMTP.pass) {
    transporter = nodemailer.createTransport({
      host: env.SMTP.host,
      port: env.SMTP.port,
      secure: env.SMTP.port === 465,
      auth: {
        user: env.SMTP.user,
        pass: env.SMTP.pass,
      },
    });
  }
  return transporter;
}

export async function sendEmail({ to, subject, text, html }) {
  if (!to) return { sent: false, reason: 'missing_recipient' };
  const client = getTransporter();
  if (!client) {
    return { sent: false, reason: 'smtp_not_configured' };
  }
  try {
    const info = await client.sendMail({
      from: env.SMTP.from,
      to,
      subject,
      text,
      html,
    });
    return { sent: true, messageId: info.messageId };
  } catch (err) {
    console.warn('Email delivery failed:', err.message);
    return { sent: false, reason: err.message };
  }
}
