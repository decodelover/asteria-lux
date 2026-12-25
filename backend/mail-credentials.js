'use strict';
const crypto = require('node:crypto');

function encryptionKey() {
  const secret = process.env.MAIL_CREDENTIAL_ENCRYPTION_KEY || process.env.JWT_SECRET;
  if (!secret && process.env.NODE_ENV === 'production') throw new Error('Mail credential encryption is not configured.');
  return crypto.createHmac('sha256', secret || 'asteria-test-development-credential-key').update('asteria/resend/credential/v1').digest();
}
function encryptMailKey(value) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', encryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
  return [iv, cipher.getAuthTag(), encrypted].map(part => part.toString('base64url')).join('.');
}
function decryptMailKey(value) {
  if (!value) return '';
  try {
    const [iv, tag, encrypted] = value.split('.').map(part => Buffer.from(part, 'base64url'));
    const decipher = crypto.createDecipheriv('aes-256-gcm', encryptionKey(), iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString('utf8');
  } catch {
    return '';
  }
}
const validResendKey = (value) => /^re_[A-Za-z0-9_-]{8,250}$/.test(value || '');
const validSenderAddress = (value) => /^[^\s@<>\r\n]+@[^\s@<>\r\n]+\.[^\s@<>\r\n]+$/.test(value || '');
function getResendKey(settings) {
  const stored = settings?.email?.resendApiKeyEncrypted;
  return stored ? decryptMailKey(stored) : process.env.RESEND_API_KEY || '';
}
function resolveEmailMode(settings) {
  const email = settings?.email || {};
  if (email.emailProvider === 'disabled') return 'disabled';
  if (['resend', 'auto', undefined].includes(email.emailProvider) &&
      validResendKey(getResendKey(settings)) && validSenderAddress(email.resendFromEmail)) return 'resend';
  if (['smtp', 'auto', undefined].includes(email.emailProvider) &&
      email.smtpHost && email.smtpPort && email.smtpUser && email.smtpPass) return 'smtp';
  return process.env.NODE_ENV === 'production' ? 'disabled' : 'preview';
}
module.exports = { encryptMailKey, decryptMailKey, validResendKey, validSenderAddress, getResendKey, resolveEmailMode };
