import { openDB, type IDBPDatabase } from 'idb';

const DB_NAME = 'reava-suite-db';
const DB_VERSION = 1;

export type StoreName = 'office' | 'notes' | 'videos' | 'pitches' | 'kv';

let dbPromise: Promise<IDBPDatabase> | null = null;

function getDb(): Promise<IDBPDatabase> {
  if (!dbPromise) {
    dbPromise = openDB(DB_NAME, DB_VERSION, {
      upgrade(db) {
        const stores: StoreName[] = ['office', 'notes', 'videos', 'pitches', 'kv'];
        for (const s of stores) {
          if (!db.objectStoreNames.contains(s)) {
            db.createObjectStore(s);
          }
        }
      },
    });
  }
  return dbPromise;
}

export async function dbGet<T>(store: StoreName, key: string): Promise<T | undefined> {
  try {
    const db = await getDb();
    return (await db.get(store, key)) as T | undefined;
  } catch {
    try {
      const raw = localStorage.getItem(`reava:${store}:${key}`);
      return raw ? (JSON.parse(raw) as T) : undefined;
    } catch {
      return undefined;
    }
  }
}

export async function dbSet<T>(store: StoreName, key: string, value: T): Promise<void> {
  try {
    const db = await getDb();
    await db.put(store, value, key);
  } catch {
    try {
      if (!(value instanceof Blob)) {
        localStorage.setItem(`reava:${store}:${key}`, JSON.stringify(value));
      }
    } catch {
      // Ignore quota errors on fallback
    }
  }
}

export async function dbDelete(store: StoreName, key: string): Promise<void> {
  try {
    const db = await getDb();
    await db.delete(store, key);
  } catch {
    try {
      localStorage.removeItem(`reava:${store}:${key}`);
    } catch {
      // ignore
    }
  }
}

export async function dbGetAll<T>(store: StoreName): Promise<T[]> {
  try {
    const db = await getDb();
    return (await db.getAll(store)) as T[];
  } catch {
    return [];
  }
}

export async function dbCount(store: StoreName): Promise<number> {
  try {
    const db = await getDb();
    return await db.count(store);
  } catch {
    return 0;
  }
}
