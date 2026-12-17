// Sign-in tokens and password hashing.
// A token is "<userId>.<issuedAtSeconds>.<signature>". It is sent as the `session` cookie by the browser
// or as "Authorization: Bearer <token>" by API clients. The server keeps no session list, so several
// browsers (or parallel test workers) can share one signed-in state without disturbing each other.
import crypto from 'node:crypto';

const SECRET = process.env.SESSION_SECRET || 'amit-demo-shop-practice-secret';
export const TOKEN_HOURS = 8;
export const SESSION_COOKIE = 'session';
export const CART_COOKIE = 'cart';

export function hashPassword(email, password) {
  return crypto.createHash('sha256').update(`amit-shop:${email.toLowerCase()}:${password}`).digest('hex');
}

function sign(payload) {
  return crypto.createHmac('sha256', SECRET).update(payload).digest('base64url');
}

export function issueToken(userId, now = Date.now()) {
  const payload = `${userId}.${Math.floor(now / 1000)}`;
  return `${payload}.${sign(payload)}`;
}

export function readToken(token, now = Date.now()) {
  if (typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [id, issued, signature] = parts;
  const expected = sign(`${id}.${issued}`);
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  if (now / 1000 - Number(issued) > TOKEN_HOURS * 3600) return null;
  const userId = Number(id);
  return Number.isInteger(userId) && userId > 0 ? userId : null;
}

export function parseCookies(header = '') {
  const out = {};
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i < 0) continue;
    out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

export function tokenFromRequest(req) {
  const auth = req.headers.authorization || '';
  if (auth.startsWith('Bearer ')) return auth.slice(7).trim();
  return parseCookies(req.headers.cookie)[SESSION_COOKIE] || null;
}
