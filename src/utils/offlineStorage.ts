export const STORAGE_KEYS = {
  HEADER: 'ultra_clinic_header_v2',
  PAGE_SETUP: 'ultra_page_setup_v2',
  LEGACY_PREFS: 'ultra_layout_prefs_v1',
  REPORTS: 'ultra_saved_reports_v2',
  PATIENTS: 'ultra_patient_records_v1',
  ACTIVE_PATIENT: 'ultra_active_patient_v1',
  INVOICE_COUNTER: 'ultra_invoice_counter_v1',
  DOCTORS: 'usg_saved_doctor_list_v1',
  ACTIVE_DRAFT: 'ultra_active_draft_v1',
} as const;

const IDB_NAME = 'ultrareport_offline_db';
const IDB_STORE = 'kv_backup';
const IDB_VERSION = 1;

function openBackupDB(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(IDB_NAME, IDB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function requestPersistentStorage(): Promise<void> {
  try {
    if (navigator.storage && navigator.storage.persist) {
      await navigator.storage.persist();
    }
  } catch {
    // ignore in unsupported browsers
  }
}

export async function mirrorToIndexedDB(key: string, value: string): Promise<void> {
  const db = await openBackupDB();
  if (!db) return;
  try {
    const tx = db.transaction(IDB_STORE, 'readwrite');
    tx.objectStore(IDB_STORE).put(value, key);
  } catch {
    // ignore
  }
}

export async function readFromIndexedDB(key: string): Promise<string | null> {
  const db = await openBackupDB();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(key);
      req.onsuccess = () => resolve(typeof req.result === 'string' ? req.result : null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export function saveWithBackup(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // ignore quota errors
  }
  void mirrorToIndexedDB(key, value);
}

/**
 * Restores any missing localStorage keys from IndexedDB on startup
 * (protects against partial storage eviction across updates/restarts).
 */
export async function restoreMissingFromIndexedDB(): Promise<boolean> {
  let restoredAny = false;
  const keys = Object.values(STORAGE_KEYS);
  for (const key of keys) {
    try {
      const existing = localStorage.getItem(key);
      if (existing === null) {
        const backedUp = await readFromIndexedDB(key);
        if (backedUp !== null) {
          localStorage.setItem(key, backedUp);
          restoredAny = true;
        }
      } else {
        // Keep IndexedDB synced with current localStorage
        void mirrorToIndexedDB(key, existing);
      }
    } catch {
      // ignore
    }
  }
  return restoredAny;
}

export interface FullBackupPayload {
  app: 'UltraReport Pro';
  version: number;
  exportedAt: string;
  data: Record<string, string>;
}

export function exportFullBackupJson(): string {
  const data: Record<string, string> = {};
  for (const key of Object.values(STORAGE_KEYS)) {
    try {
      const val = localStorage.getItem(key);
      if (val !== null) {
        data[key] = val;
      }
    } catch {
      // ignore
    }
  }
  const payload: FullBackupPayload = {
    app: 'UltraReport Pro',
    version: 1,
    exportedAt: new Date().toISOString(),
    data,
  };
  return JSON.stringify(payload, null, 2);
}

export function importFullBackupJson(rawText: string): { ok: boolean; count: number } {
  try {
    const parsed = JSON.parse(rawText) as FullBackupPayload;
    if (!parsed || typeof parsed !== 'object' || !parsed.data || typeof parsed.data !== 'object') {
      return { ok: false, count: 0 };
    }
    const allowed = new Set<string>(Object.values(STORAGE_KEYS));
    let count = 0;
    for (const [key, value] of Object.entries(parsed.data)) {
      if (allowed.has(key) && typeof value === 'string') {
        saveWithBackup(key, value);
        count += 1;
      }
    }
    return { ok: count > 0, count };
  } catch {
    return { ok: false, count: 0 };
  }
}
