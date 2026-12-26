import type { SaveDataV1 } from '../../types/game';
import { SAVE_VERSION } from '../core/GameConfig';

const DB_NAME = 'tokyo_neon_rebirth_db';
const STORE_NAME = 'saves';
const DB_VERSION = 1;

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'slot' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function isValidSave(data: unknown): data is SaveDataV1 {
  if (!data || typeof data !== 'object') return false;
  const s = data as Partial<SaveDataV1>;
  return (
    s.version === SAVE_VERSION &&
    typeof s.slot === 'number' &&
    !!s.player &&
    typeof s.player.x === 'number' &&
    !!s.economy &&
    typeof s.economy.yen === 'number' &&
    !!s.world
  );
}

export async function saveGameToSlot(data: SaveDataV1): Promise<boolean> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(data);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
    return true;
  } catch {
    try {
      localStorage.setItem(`tokyo_save_${data.slot}`, JSON.stringify(data));
      return true;
    } catch {
      return false;
    }
  }
}

export async function loadGameFromSlot(slot: number): Promise<SaveDataV1 | null> {
  try {
    const db = await openDb();
    const res = await new Promise<unknown>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(slot);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    db.close();
    if (isValidSave(res)) return res;
  } catch {
    // Fallback below
  }
  try {
    const raw = localStorage.getItem(`tokyo_save_${slot}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return isValidSave(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export async function listSaveSlots(): Promise<Array<SaveDataV1 | null>> {
  const results: Array<SaveDataV1 | null> = [];
  for (let slot = 1; slot <= 3; slot++) {
    results.push(await loadGameFromSlot(slot));
  }
  return results;
}

export async function deleteSaveSlot(slot: number): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(slot);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Ignore
  }
  try {
    localStorage.removeItem(`tokyo_save_${slot}`);
  } catch {
    // Ignore
  }
}
