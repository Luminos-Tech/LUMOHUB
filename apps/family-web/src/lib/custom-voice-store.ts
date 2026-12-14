export interface CustomVoiceMemo {
  id: string;
  householdId: number;
  title: string;
  durationMs: number;
  createdAt: string;
  blob: Blob;
}

const DB_NAME = "lumo_custom_voices_v1";
const STORE_NAME = "memos";

function openCustomVoiceDb(): Promise<IDBDatabase | null> {
  if (typeof window === "undefined" || typeof indexedDB === "undefined") {
    return Promise.resolve(null);
  }
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: "id" });
        store.createIndex("householdId", "householdId", { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function listCustomVoiceMemos(householdId: number): Promise<CustomVoiceMemo[]> {
  try {
    const db = await openCustomVoiceDb();
    if (!db) return [];
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const store = tx.objectStore(STORE_NAME);
      const index = store.index("householdId");
      const req = index.getAll(householdId);
      req.onsuccess = () => {
        const items = (req.result as CustomVoiceMemo[]).slice().sort((a, b) =>
          b.createdAt.localeCompare(a.createdAt)
        );
        resolve(items);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function saveCustomVoiceMemo(memo: CustomVoiceMemo): Promise<void> {
  const db = await openCustomVoiceDb();
  if (!db) throw new Error("Trình duyệt không hỗ trợ lưu âm thanh cục bộ.");
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).put(memo);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function deleteCustomVoiceMemo(id: string): Promise<void> {
  const db = await openCustomVoiceDb();
  if (!db) return;
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}
