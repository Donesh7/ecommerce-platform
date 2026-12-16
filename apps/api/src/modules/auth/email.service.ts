import nodemailer from 'nodemailer';
import { config } from '@ecommerce/config';

const transporter = config.email.enabled
  ? nodemailer.createTransport({
      host: config.email.host,
      port: config.email.port,
      secure: config.email.secure,
      ...(config.app.isProduction && !config.email.secure ? { requireTLS: true } : {}),
      ...(config.email.user && config.email.pass
        ? { auth: { user: config.email.user, pass: config.email.pass } }
        : {}),
    })
  : null;

export const emailService = {
  async sendEmailVerification(to: string, token: string): Promise<void> {
    if (!transporter) throw new Error('SMTP email delivery is not configured');

    const verifyUrl = new URL('/verify-email', config.app.url);
    verifyUrl.searchParams.set('token', token);

    await transporter.sendMail({
      from: config.email.from,
      to,
      subject: 'Verify your Doomsday email address',
      text: `Verify your email address to activate your Doomsday account. This link expires in 24 hours:\n\n${verifyUrl.toString()}\n\nIf you did not create this account, you can ignore this email.`,
      html: `<p>Verify your email address to activate your Doomsday account.</p><p><a href="${verifyUrl.toString()}">Verify email address</a></p><p>This link expires in 24 hours. If you did not create this account, you can ignore this email.</p>`,
    });
  },

  async sendPasswordReset(to: string, token: string): Promise<void> {
    if (!transporter) throw new Error('SMTP email delivery is not configured');

    const resetUrl = new URL('/reset-password', config.app.url);
    resetUrl.searchParams.set('token', token);

    await transporter.sendMail({
      from: config.email.from,
      to,
      subject: 'Reset your Doomsday password',
      text: `Use this link to reset your password. It expires in one hour:\n\n${resetUrl.toString()}\n\nIf you did not request this, you can ignore this email.`,
      html: `<p>We received a request to reset your Doomsday password.</p><p><a href="${resetUrl.toString()}">Reset your password</a></p><p>This link expires in one hour. If you did not request this, you can ignore this email.</p>`,
    });
  },
};
