import { getDatabase } from '../lib/mongodb.js';

export default async function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'POST') {
    res.setHeader('Allow', 'GET, POST');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const name = req.method === 'POST' && typeof req.body?.name === 'string'
      ? req.body.name.trim()
      : '';
    if (req.method === 'POST' && (!name || name.length > 100)) {
      return res.status(400).json({ error: 'Folder name must be between 1 and 100 characters.' });
    }

    const db = await getDatabase();
    const folders = db.collection('customFolders');

    if (req.method === 'GET') {
      const savedFolders = await folders
        .find({}, { projection: { _id: 0, name: 1 } })
        .sort({ createdAt: 1 })
        .toArray();

      return res.status(200).json({ folders: savedFolders });
    }

    const result = await folders.updateOne(
      { nameKey: name.toLowerCase() },
      { $setOnInsert: { name, nameKey: name.toLowerCase(), createdAt: new Date() } },
      { upsert: true }
    );

    return res.status(result.upsertedCount ? 201 : 200).json({ folder: { name } });
  } catch (error) {
    console.error('Folder API request failed:', error);
    const message = error instanceof Error && error.message === 'MONGODB_URI is not configured.'
      ? 'MongoDB is not configured. Set MONGODB_URI in your environment.'
      : 'Unable to access folders right now.';
    return res.status(500).json({ error: message });
  }
}
