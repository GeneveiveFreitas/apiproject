import { createHash, randomBytes } from 'node:crypto';
import { getDatabase } from './mongodb.js';

const SESSION_COOKIE = 'palette_session';
const SESSION_DURATION_MS = 30 * 24 * 60 * 60 * 1000;
const SESSION_DURATION_SECONDS = SESSION_DURATION_MS / 1000;
let authIndexesPromise;

function getSessionToken(req) {
  const cookies = req.headers.cookie || '';
  const sessionCookie = cookies
    .split(';')
    .map(cookie => cookie.trim())
    .find(cookie => cookie.startsWith(`${SESSION_COOKIE}=`));

  if (!sessionCookie) return null;
  const token = sessionCookie.slice(SESSION_COOKIE.length + 1);
  return /^[a-f\d]{64}$/i.test(token) ? token : null;
}

function hashToken(token) {
  return createHash('sha256').update(token).digest('hex');
}

async function ensureAuthIndexes(db) {
  if (!authIndexesPromise) {
    authIndexesPromise = Promise.all([
      db.collection('authSessions').createIndex(
        { tokenHash: 1 },
        { unique: true }
      ),
      db.collection('authSessions').createIndex(
        { expiresAt: 1 },
        { expireAfterSeconds: 0 }
      )
    ]).catch(error => {
      authIndexesPromise = undefined;
      throw error;
    });
  }

  await authIndexesPromise;
}

export async function createSession(userId) {
  const db = await getDatabase();
  await ensureAuthIndexes(db);

  const token = randomBytes(32).toString('hex');
  const expiresAt = new Date(Date.now() + SESSION_DURATION_MS);
  await db.collection('authSessions').insertOne({
    tokenHash: hashToken(token),
    userId,
    createdAt: new Date(),
    expiresAt
  });

  return token;
}

export async function getAuthenticatedUser(req) {
  const token = getSessionToken(req);
  if (!token) return null;

  const db = await getDatabase();
  await ensureAuthIndexes(db);
  const session = await db.collection('authSessions').findOne({
    tokenHash: hashToken(token),
    expiresAt: { $gt: new Date() }
  });

  if (!session) return null;
  return db.collection('users').findOne(
    { _id: session.userId },
    { projection: { email: 1, name: 1, picture: 1 } }
  );
}

export async function revokeSession(req) {
  const token = getSessionToken(req);
  if (!token) return;

  const db = await getDatabase();
  await db.collection('authSessions').deleteOne({ tokenHash: hashToken(token) });
}

export function setSessionCookie(res, token) {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE}=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${SESSION_DURATION_SECONDS}${secure}`
  );
}

export function clearSessionCookie(res) {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0${secure}`
  );
}

export function toPublicUser(user) {
  if (!user) return null;
  return {
    email: user.email,
    name: user.name,
    picture: user.picture || null
  };
}
