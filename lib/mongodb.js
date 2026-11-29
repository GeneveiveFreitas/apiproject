import { MongoClient } from 'mongodb';
import dotenv from 'dotenv';

if (process.env.NODE_ENV !== 'production') {
  dotenv.config();
}

let clientPromise = globalThis.__mongoClientPromise;

export async function getDatabase() {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error('MONGODB_URI is not configured.');
  }

  if (!clientPromise) {
    const client = new MongoClient(uri);
    clientPromise = client.connect().catch(error => {
      clientPromise = undefined;
      delete globalThis.__mongoClientPromise;
      throw error;
    });
    globalThis.__mongoClientPromise = clientPromise;
  }

  const client = await clientPromise;
  return client.db(process.env.MONGODB_DB || 'apiproject');
}
