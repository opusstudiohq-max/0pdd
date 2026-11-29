// IndexedDB storage for sessions (keeps images without a backend DB).
import type { Session } from "./types";

const DB = "seedream-studio";
const STORE = "sessions";

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: "id" });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function loadSessions(): Promise<Session[]> {
  try {
    const db = await open();
    return await new Promise((resolve, reject) => {
      const r = db.transaction(STORE).objectStore(STORE).getAll();
      r.onsuccess = () => resolve((r.result as Session[]).sort((a, b) => b.updatedAt - a.updatedAt));
      r.onerror = () => reject(r.error);
    });
  } catch {
    return [];
  }
}

export async function saveSession(s: Session): Promise<void> {
  try {
    const db = await open();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, "readwrite");
      // never persist in-flight placeholders
      const clean = { ...s, messages: s.messages.filter((m) => !m.pending) };
      tx.objectStore(STORE).put(clean);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {}
}

export async function deleteSession(id: string): Promise<void> {
  try {
    const db = await open();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, "readwrite");
      tx.objectStore(STORE).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {}
}
