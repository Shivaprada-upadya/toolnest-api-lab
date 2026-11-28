import type { Collection, Environment, HistoryEntry, RequestConfig } from '../types/request';

// ============================================================
// IndexedDB local persistence for ToolNest API Lab (Phase 4)
// Zero external dependencies, SSR-safe.
// ============================================================

const DB_NAME = 'toolnest-api-lab';
const DB_VERSION = 2;

const STORE_WORKSPACE = 'workspace';
const STORE_COLLECTIONS = 'collections';
const STORE_HISTORY = 'history';
const STORE_ENVIRONMENTS = 'environments';
const WORKSPACE_KEY = 'default';
const MAX_HISTORY_ENTRIES = 100;

interface WorkspaceRecord {
  id: string;
  requests: RequestConfig[];
  activeRequestId: string;
  activeEnvironmentId?: string | null;
  updatedAt: number;
}

function isIndexedDBAvailable(): boolean {
  return typeof window !== 'undefined' && typeof window.indexedDB !== 'undefined';
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!isIndexedDBAvailable()) {
      reject(new Error('IndexedDB is not available'));
      return;
    }

    const request = window.indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_WORKSPACE)) {
        db.createObjectStore(STORE_WORKSPACE, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_COLLECTIONS)) {
        db.createObjectStore(STORE_COLLECTIONS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_HISTORY)) {
        const historyStore = db.createObjectStore(STORE_HISTORY, { keyPath: 'id' });
        historyStore.createIndex('timestamp', 'timestamp', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_ENVIRONMENTS)) {
        db.createObjectStore(STORE_ENVIRONMENTS, { keyPath: 'id' });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Failed to open IndexedDB'));
  });
}

function withStore<T>(
  storeName: string,
  mode: IDBTransactionMode,
  fn: (store: IDBObjectStore) => IDBRequest<T>
): Promise<T> {
  return openDatabase().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const tx = db.transaction(storeName, mode);
        const store = tx.objectStore(storeName);
        const req = fn(store);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error ?? new Error('IndexedDB request failed'));
        tx.oncomplete = () => db.close();
        tx.onerror = () => db.close();
      })
  );
}

// ─── Workspace (open tabs) ────────────────────────────────

export async function loadWorkspace(): Promise<{
  requests: RequestConfig[];
  activeRequestId: string;
  activeEnvironmentId: string | null;
} | null> {
  if (!isIndexedDBAvailable()) return null;
  try {
    const record = await withStore<WorkspaceRecord | undefined>(
      STORE_WORKSPACE,
      'readonly',
      (store) => store.get(WORKSPACE_KEY)
    );
    if (!record || !Array.isArray(record.requests) || record.requests.length === 0) {
      return null;
    }
    return {
      requests: record.requests,
      activeRequestId: record.activeRequestId,
      activeEnvironmentId: record.activeEnvironmentId ?? null,
    };
  } catch {
    return null;
  }
}

export async function saveWorkspace(
  requests: RequestConfig[],
  activeRequestId: string,
  activeEnvironmentId: string | null = null
): Promise<void> {
  if (!isIndexedDBAvailable()) return;
  try {
    const record: WorkspaceRecord = {
      id: WORKSPACE_KEY,
      requests,
      activeRequestId,
      activeEnvironmentId,
      updatedAt: Date.now(),
    };
    await withStore(STORE_WORKSPACE, 'readwrite', (store) => store.put(record));
  } catch {
    // Ignore storage quota/availability errors gracefully
  }
}

// ─── Collections ──────────────────────────────────────────

export async function getCollections(): Promise<Collection[]> {
  if (!isIndexedDBAvailable()) return [];
  try {
    const all = await withStore<Collection[]>(STORE_COLLECTIONS, 'readonly', (store) =>
      store.getAll()
    );
    return all.sort((a, b) => b.updatedAt - a.updatedAt);
  } catch {
    return [];
  }
}

export async function saveCollection(collection: Collection): Promise<void> {
  if (!isIndexedDBAvailable()) return;
  try {
    await withStore(STORE_COLLECTIONS, 'readwrite', (store) => store.put(collection));
  } catch {
    // Ignore storage errors gracefully
  }
}

export async function deleteCollection(id: string): Promise<void> {
  if (!isIndexedDBAvailable()) return;
  try {
    await withStore(STORE_COLLECTIONS, 'readwrite', (store) => store.delete(id));
  } catch {
    // Ignore storage errors gracefully
  }
}

// ─── History ──────────────────────────────────────────────

export async function getHistory(limit = MAX_HISTORY_ENTRIES): Promise<HistoryEntry[]> {
  if (!isIndexedDBAvailable()) return [];
  try {
    const all = await withStore<HistoryEntry[]>(STORE_HISTORY, 'readonly', (store) =>
      store.getAll()
    );
    return all.sort((a, b) => b.timestamp - a.timestamp).slice(0, limit);
  } catch {
    return [];
  }
}

export async function addHistoryEntry(entry: HistoryEntry): Promise<void> {
  if (!isIndexedDBAvailable()) return;
  try {
    await withStore(STORE_HISTORY, 'readwrite', (store) => store.put(entry));
    // Prune oldest entries if over cap
    const all = await getHistory(MAX_HISTORY_ENTRIES + 50);
    if (all.length > MAX_HISTORY_ENTRIES) {
      const toDelete = all.slice(MAX_HISTORY_ENTRIES);
      const db = await openDatabase();
      const tx = db.transaction(STORE_HISTORY, 'readwrite');
      const store = tx.objectStore(STORE_HISTORY);
      toDelete.forEach((item) => store.delete(item.id));
      tx.oncomplete = () => db.close();
      tx.onerror = () => db.close();
    }
  } catch {
    // Ignore storage errors gracefully
  }
}

export async function deleteHistoryEntry(id: string): Promise<void> {
  if (!isIndexedDBAvailable()) return;
  try {
    await withStore(STORE_HISTORY, 'readwrite', (store) => store.delete(id));
  } catch {
    // Ignore storage errors gracefully
  }
}

export async function clearHistory(): Promise<void> {
  if (!isIndexedDBAvailable()) return;
  try {
    await withStore(STORE_HISTORY, 'readwrite', (store) => store.clear());
  } catch {
    // Ignore storage errors gracefully
  }
}

// ─── Environments ─────────────────────────────────────────

export async function getEnvironments(): Promise<Environment[]> {
  if (!isIndexedDBAvailable()) return [];
  try {
    const all = await withStore<Environment[]>(STORE_ENVIRONMENTS, 'readonly', (store) =>
      store.getAll()
    );
    return all.sort((a, b) => a.name.localeCompare(b.name));
  } catch {
    return [];
  }
}

export async function saveEnvironment(env: Environment): Promise<void> {
  if (!isIndexedDBAvailable()) return;
  try {
    await withStore(STORE_ENVIRONMENTS, 'readwrite', (store) => store.put(env));
  } catch {
    // Ignore storage errors gracefully
  }
}

export async function deleteEnvironment(id: string): Promise<void> {
  if (!isIndexedDBAvailable()) return;
  try {
    await withStore(STORE_ENVIRONMENTS, 'readwrite', (store) => store.delete(id));
  } catch {
    // Ignore storage errors gracefully
  }
}
