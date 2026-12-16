import type { DemoState } from '../types/domain';

const DB_NAME = 'easyway_workspace_db_v2';
const STORE_NAME = 'state_store';
const STATE_KEY = 'easyway_active_state_v2';
const LEGACY_STATE_KEY = 'active_demo_state';
const CHANNEL_NAME = 'easyway_workspace_sync_v2';

export interface PersistenceAdapter {
  loadState(): Promise<DemoState | null>;
  saveState(state: DemoState): Promise<void>;
  clearState(): Promise<void>;
  subscribeExternalChanges(onChange: (state: DemoState) => void): () => void;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open IndexedDB'));
  });
}

let memoryFallback: DemoState | null = null;
const tabId = `tab_${Math.random().toString(36).slice(2, 10)}`;

export const indexedDbPersistence: PersistenceAdapter = {
  async loadState(): Promise<DemoState | null> {
    try {
      localStorage.removeItem(LEGACY_STATE_KEY);
    } catch {
      // ignore
    }
    if (typeof indexedDB === 'undefined') {
      return memoryFallback;
    }
    try {
      const db = await openDb();
      const result = await new Promise<DemoState | null>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const req = store.get(STATE_KEY);
        req.onsuccess = () => resolve((req.result as DemoState | undefined) ?? null);
        req.onerror = () => reject(req.error);
      });
      db.close();
      return result;
    } catch {
      try {
        const raw = localStorage.getItem(STATE_KEY);
        return raw ? (JSON.parse(raw) as DemoState) : null;
      } catch {
        return memoryFallback;
      }
    }
  },

  async saveState(state: DemoState): Promise<void> {
    memoryFallback = state;
    if (typeof indexedDB !== 'undefined') {
      try {
        const db = await openDb();
        await new Promise<void>((resolve, reject) => {
          const tx = db.transaction(STORE_NAME, 'readwrite');
          const store = tx.objectStore(STORE_NAME);
          const req = store.put(state, STATE_KEY);
          req.onsuccess = () => resolve();
          req.onerror = () => reject(req.error);
        });
        db.close();
      } catch {
        try {
          localStorage.setItem(STATE_KEY, JSON.stringify(state));
        } catch {
          // Ignore quota errors in restricted mode
        }
      }
    }

    if (typeof BroadcastChannel !== 'undefined') {
      try {
        const ch = new BroadcastChannel(CHANNEL_NAME);
        ch.postMessage({ sender: tabId, state });
        ch.close();
      } catch {
        // Ignore BroadcastChannel errors
      }
    }
  },

  async clearState(): Promise<void> {
    memoryFallback = null;
    if (typeof indexedDB !== 'undefined') {
      try {
        const db = await openDb();
        await new Promise<void>((resolve, reject) => {
          const tx = db.transaction(STORE_NAME, 'readwrite');
          const store = tx.objectStore(STORE_NAME);
          const req = store.delete(STATE_KEY);
          req.onsuccess = () => resolve();
          req.onerror = () => reject(req.error);
        });
        db.close();
      } catch {
        // ignore
      }
    }
    try {
      localStorage.removeItem(STATE_KEY);
    } catch {
      // ignore
    }
  },

  subscribeExternalChanges(onChange: (state: DemoState) => void): () => void {
    if (typeof BroadcastChannel === 'undefined') {
      return () => {};
    }
    const ch = new BroadcastChannel(CHANNEL_NAME);
    const handler = (event: MessageEvent<{ sender?: string; state?: DemoState }>) => {
      if (event.data && event.data.sender !== tabId && event.data.state) {
        onChange(event.data.state);
      }
    };
    ch.addEventListener('message', handler);
    return () => {
      ch.removeEventListener('message', handler);
      ch.close();
    };
  },
};
