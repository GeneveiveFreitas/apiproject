import { ObjectId } from 'mongodb';
import { getAuthenticatedUser } from '../lib/auth.js';
import { getDatabase } from '../lib/mongodb.js';

let paletteIndexPromise;

async function getPaletteCollection(db) {
  const collection = db.collection('savedPalettes');

  if (!paletteIndexPromise) {
    paletteIndexPromise = collection
      .createIndex({ userId: 1, folderId: 1, createdAt: -1 })
      .catch(error => {
        paletteIndexPromise = undefined;
        throw error;
      });
  }

  await paletteIndexPromise;
  return collection;
}

function isFolderId(value) {
  return typeof value === 'string' && /^[a-f\d]{24}$/i.test(value);
}

function validateColors(colors) {
  if (!Array.isArray(colors) || colors.length === 0 || colors.length > 5) {
    return null;
  }

  const normalizedColors = colors.map(color => {
    if (
      !color ||
      typeof color.name !== 'string' ||
      color.name.trim().length === 0 ||
      color.name.length > 100 ||
      typeof color.hex !== 'string' ||
      !/^#(?:[a-f\d]{3}|[a-f\d]{6})$/i.test(color.hex)
    ) {
      return null;
    }

    return {
      name: color.name.trim(),
      hex: color.hex.toUpperCase()
    };
  });

  return normalizedColors.every(Boolean) ? normalizedColors : null;
}

export default async function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'POST') {
    res.setHeader('Allow', 'GET, POST');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const rawFolderId = req.method === 'GET' ? req.query?.folderId : req.body?.folderId;
  const savingToSidebar = rawFolderId === undefined || rawFolderId === null;
  if (!savingToSidebar && !isFolderId(rawFolderId)) {
    return res.status(400).json({ error: 'A valid folder ID is required, or omit it to use the sidebar.' });
  }

  const colors = req.method === 'POST' ? validateColors(req.body?.colors) : null;
  if (req.method === 'POST' && !colors) {
    return res.status(400).json({ error: 'A palette must contain 1 to 5 valid colors.' });
  }

  try {
    const user = await getAuthenticatedUser(req);
    if (!user) {
      return res.status(401).json({ error: 'Sign in to access your palettes.' });
    }

    const db = await getDatabase();
    const folderId = savingToSidebar ? null : new ObjectId(rawFolderId);

    if (folderId) {
      const folder = await db.collection('customFolders').findOne(
        { _id: folderId, userId: user._id },
        { projection: { _id: 1 } }
      );

      if (!folder) {
        return res.status(404).json({ error: 'The selected folder was not found.' });
      }
    }

    const palettes = await getPaletteCollection(db);
    const paletteFilter = { userId: user._id, folderId };

    if (req.method === 'GET') {
      const savedPalettes = await palettes
        .find(
          paletteFilter,
          { projection: { colors: 1, createdAt: 1 } }
        )
        .sort({ createdAt: -1 })
        .toArray();

      return res.status(200).json({
        palettes: savedPalettes.map(palette => ({
          id: palette._id.toString(),
          colors: palette.colors,
          createdAt: palette.createdAt.toISOString()
        }))
      });
    }

    const createdAt = new Date();
    const result = await palettes.insertOne({
      userId: user._id,
      folderId,
      colors,
      createdAt
    });
    return res.status(201).json({
      palette: {
        id: result.insertedId.toString(),
        createdAt: createdAt.toISOString()
      }
    });
  } catch (error) {
    console.error('Palette API request failed:', error);
    const message = error instanceof Error && error.message === 'MONGODB_URI is not configured.'
      ? 'MongoDB is not configured. Set MONGODB_URI in your environment.'
      : 'Unable to access saved palettes right now.';
    return res.status(500).json({ error: message });
  }
}
