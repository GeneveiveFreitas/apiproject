import { getDatabase } from '../lib/mongodb.js';
import { getAuthenticatedUser } from '../lib/auth.js';

let folderIndexPromise;

async function getFolderCollection(db) {
  const folders = db.collection('customFolders');

  if (!folderIndexPromise) {
    folderIndexPromise = folders.createIndex(
      { userId: 1, nameKey: 1 },
      {
        unique: true,
        partialFilterExpression: { userId: { $type: 'string' } }
      }
    ).catch(error => {
      folderIndexPromise = undefined;
      throw error;
    });
  }

  await folderIndexPromise;
  return folders;
}

function isValidThumbnail(thumbnail) {
  const prefix = 'data:image/jpeg;base64,';
  if (
    typeof thumbnail !== 'string' ||
    thumbnail.length > 140000 ||
    !thumbnail.startsWith(prefix)
  ) {
    return false;
  }

  const encodedImage = thumbnail.slice(prefix.length);
  if (encodedImage.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(encodedImage)) {
    return false;
  }

  const padding = encodedImage.endsWith('==') ? 2 : encodedImage.endsWith('=') ? 1 : 0;
  const imageSize = Math.floor(encodedImage.length * 3 / 4) - padding;
  return imageSize <= 100 * 1024;
}

export default async function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'POST') {
    res.setHeader('Allow', 'GET, POST');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const user = await getAuthenticatedUser(req);
    if (!user) {
      return res.status(401).json({ error: 'Sign in to access your folders.' });
    }

    const name = req.method === 'POST' && typeof req.body?.name === 'string'
      ? req.body.name.trim()
      : '';
    if (req.method === 'POST' && (!name || name.length > 100)) {
      return res.status(400).json({ error: 'Folder name must be between 1 and 100 characters.' });
    }

    const thumbnail = req.method === 'POST' ? req.body?.thumbnail : null;
    if (req.method === 'POST' && thumbnail != null && !isValidThumbnail(thumbnail)) {
      return res.status(400).json({ error: 'Thumbnail must be a JPEG image no larger than 100 KB.' });
    }

    const db = await getDatabase();
    const folders = await getFolderCollection(db);

    if (req.method === 'GET') {
      const savedFolders = await folders
        .find({ userId: user._id }, { projection: { name: 1, thumbnail: 1 } })
        .sort({ createdAt: 1 })
        .toArray();

      return res.status(200).json({
        folders: savedFolders.map(folder => ({
          id: folder._id.toString(),
          name: folder.name,
          thumbnail: folder.thumbnail || null
        }))
      });
    }

    const update = {
      $setOnInsert: {
        userId: user._id,
        name,
        nameKey: name.toLowerCase(),
        createdAt: new Date()
      }
    };
    if (thumbnail) {
      update.$set = { thumbnail };
    }

    const result = await folders.updateOne(
      { userId: user._id, nameKey: name.toLowerCase() },
      update,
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
