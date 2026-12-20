import { OAuth2Client } from 'google-auth-library';
import { createSession, setSessionCookie, toPublicUser } from '../../lib/auth.js';
import { getDatabase } from '../../lib/mongodb.js';

const googleClient = new OAuth2Client();

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const clientId = process.env.GOOGLE_CLIENT_ID;
  if (!clientId) {
    return res.status(503).json({ error: 'Google sign-in is not configured.' });
  }

  const credential = req.body?.credential;
  if (typeof credential !== 'string' || credential.length > 10000) {
    return res.status(400).json({ error: 'A valid Google credential is required.' });
  }

  let payload;
  try {
    const ticket = await googleClient.verifyIdToken({
      idToken: credential,
      audience: clientId
    });
    payload = ticket.getPayload();
    if (
      !payload ||
      typeof payload.sub !== 'string' ||
      typeof payload.email !== 'string' ||
      payload.email_verified !== true
    ) {
      return res.status(401).json({ error: 'Google could not verify this account.' });
    }
  } catch (error) {
    console.error('Google credential verification failed:', error);
    return res.status(401).json({ error: 'Google sign-in could not be verified.' });
  }

  try {
    const db = await getDatabase();
    const now = new Date();
    await db.collection('users').updateOne(
      { _id: payload.sub },
      {
        $set: {
          email: payload.email,
          name: typeof payload.name === 'string' ? payload.name : payload.email,
          picture: typeof payload.picture === 'string' ? payload.picture : null,
          updatedAt: now
        },
        $setOnInsert: { createdAt: now }
      },
      { upsert: true }
    );

    const user = await db.collection('users').findOne({ _id: payload.sub });
    const sessionToken = await createSession(payload.sub);
    setSessionCookie(res, sessionToken);
    return res.status(200).json({ user: toPublicUser(user) });
  } catch (error) {
    console.error('Unable to create Google sign-in session:', error);
    return res.status(500).json({ error: 'Unable to complete sign-in right now.' });
  }
}
