'use strict';

const crypto = require('crypto');

const COOKIE_NAME = 'sreuou_admin_session';
const SESSION_SECONDS = 8 * 60 * 60;

function safeEqual(a, b) {
  const left = Buffer.from(String(a || ''), 'utf8');
  const right = Buffer.from(String(b || ''), 'utf8');
  if (left.length !== right.length) return false;
  return crypto.timingSafeEqual(left, right);
}

function signature(value) {
  return crypto.createHmac('sha256', process.env.ADMIN_SESSION_SECRET || '')
    .update(value)
    .digest('hex');
}

function cookieValue(req) {
  const raw = String(req.headers.cookie || '');
  const match = raw.match(new RegExp('(?:^|;\\s*)' + COOKIE_NAME + '=([^;]+)'));
  return match ? decodeURIComponent(match[1]) : '';
}

function issueSession() {
  if (!process.env.ADMIN_SESSION_SECRET) throw new Error('ADMIN_SESSION_SECRET is missing.');
  const expires = Math.floor(Date.now() / 1000) + SESSION_SECONDS;
  const payload = expires + '.' + crypto.randomBytes(18).toString('hex');
  return { token: payload + '.' + signature(payload), expires };
}

function verifySession(req) {
  if (!process.env.ADMIN_SESSION_SECRET) return false;
  const token = cookieValue(req);
  const parts = token.split('.');
  if (parts.length !== 3) return false;
  const expires = Number(parts[0]);
  if (!Number.isSafeInteger(expires) || expires <= Math.floor(Date.now() / 1000)) return false;
  const payload = parts[0] + '.' + parts[1];
  return safeEqual(parts[2], signature(payload));
}

function setSessionCookie(res, token) {
  res.setHeader('Set-Cookie',
    COOKIE_NAME + '=' + encodeURIComponent(token) +
    '; HttpOnly; Secure; SameSite=Strict; Path=/api/admin; Max-Age=' + SESSION_SECONDS
  );
}

function clearSessionCookie(res) {
  res.setHeader('Set-Cookie',
    COOKIE_NAME + '=; HttpOnly; Secure; SameSite=Strict; Path=/api/admin; Max-Age=0'
  );
}

function requireAdmin(req, res) {
  if (verifySession(req)) return true;
  res.status(401).json({ success: false, error: 'Authentication required.' });
  return false;
}

module.exports = {
  COOKIE_NAME,
  safeEqual,
  issueSession,
  verifySession,
  setSessionCookie,
  clearSessionCookie,
  requireAdmin
};
