import { getAuthenticatedUser, toPublicUser } from '../../lib/auth.js';

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const user = await getAuthenticatedUser(req);
    return res.status(200).json({ user: toPublicUser(user) });
  } catch (error) {
    console.error('Session lookup failed:', error);
    return res.status(500).json({ error: 'Unable to check sign-in status.' });
  }
}
