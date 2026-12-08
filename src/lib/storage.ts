import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { AppSettings, TranscriptSession } from '../types/transcript';
import { DEFAULT_SETTINGS } from './models';

interface OpenTranscribeDB extends DBSchema {
  sessions: {
    key: string;
    value: TranscriptSession;
    indexes: { 'by-updated': number };
  };
  settings: {
    key: string;
    value: AppSettings;
  };
}

const DB_NAME = 'opentranscribe-db';
const DB_VERSION = 1;
const SETTINGS_KEY = 'app-settings';

let dbPromise: Promise<IDBPDatabase<OpenTranscribeDB>> | null = null;

function getDb(): Promise<IDBPDatabase<OpenTranscribeDB>> {
  if (!dbPromise) {
    dbPromise = openDB<OpenTranscribeDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('sessions')) {
          const store = db.createObjectStore('sessions', { keyPath: 'id' });
          store.createIndex('by-updated', 'updatedAt');
        }
        if (!db.objectStoreNames.contains('settings')) {
          db.createObjectStore('settings');
        }
      },
    });
  }
  return dbPromise;
}

export async function listSessions(): Promise<TranscriptSession[]> {
  const db = await getDb();
  const all = await db.getAllFromIndex('sessions', 'by-updated');
  return all.reverse();
}

export async function saveSession(session: TranscriptSession): Promise<void> {
  const db = await getDb();
  await db.put('sessions', session);
}

export async function deleteSession(id: string): Promise<void> {
  const db = await getDb();
  await db.delete('sessions', id);
}

export async function loadSettings(): Promise<AppSettings> {
  try {
    const db = await getDb();
    const saved = await db.get('settings', SETTINGS_KEY);
    if (!saved) return DEFAULT_SETTINGS;
    return { ...DEFAULT_SETTINGS, ...saved };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export async function saveSettings(settings: AppSettings): Promise<void> {
  const db = await getDb();
  await db.put('settings', settings, SETTINGS_KEY);
}
