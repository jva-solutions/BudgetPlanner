import { InjectionToken } from '@angular/core';

export type StoreName = 'salaries' | 'budgets' | 'loans';
export const STORE_NAMES: StoreName[] = ['salaries', 'budgets', 'loans'];

/** Minimal key-value collections. Every record has a string `id`. */
export interface StorageBackend {
    getAll<T>(store: StoreName): Promise<T[]>;
    put<T extends { id: string }>(store: StoreName, value: T): Promise<void>;
    delete(store: StoreName, id: string): Promise<void>;
    clear(store: StoreName): Promise<void>;
}

/**
 * Used by tests, and when the browser has no IndexedDB at all. A browser that has IndexedDB but
 * blocks it (some private modes) still gets `IndexedDbBackend`; its failed loads show the
 * storage error in `AppDataService` rather than silently keeping data in memory.
 */
export class MemoryBackend implements StorageBackend {
    private data = new Map<StoreName, Map<string, unknown>>(STORE_NAMES.map(s => [s, new Map()]));

    async getAll<T>(store: StoreName): Promise<T[]> {
        return structuredClone([...this.data.get(store)!.values()]) as T[];
    }
    async put<T extends { id: string }>(store: StoreName, value: T): Promise<void> {
        this.data.get(store)!.set(value.id, structuredClone(value));
    }
    async delete(store: StoreName, id: string): Promise<void> {
        this.data.get(store)!.delete(id);
    }
    async clear(store: StoreName): Promise<void> {
        this.data.get(store)!.clear();
    }
}

const DB_NAME = 'budget-planner';
/** Bump when object stores change and add a step to `upgrade`. */
export const DB_VERSION = 1;

function request<T>(req: IDBRequest<T>): Promise<T> {
    return new Promise((resolve, reject) => {
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
    });
}

export class IndexedDbBackend implements StorageBackend {
    private db: Promise<IDBDatabase>;

    constructor(factory: IDBFactory = indexedDB) {
        this.db = new Promise((resolve, reject) => {
            const open = factory.open(DB_NAME, DB_VERSION);
            open.onupgradeneeded = event => IndexedDbBackend.upgrade(open.result, event.oldVersion);
            open.onsuccess = () => resolve(open.result);
            open.onerror = () => reject(open.error);
        });
    }

    private static upgrade(db: IDBDatabase, oldVersion: number) {
        if (oldVersion < 1) {
            for (const name of STORE_NAMES) {
                db.createObjectStore(name, { keyPath: 'id' });
            }
        }
    }

    private async tx(store: StoreName, mode: IDBTransactionMode): Promise<IDBObjectStore> {
        return (await this.db).transaction(store, mode).objectStore(store);
    }

    async getAll<T>(store: StoreName): Promise<T[]> {
        return request((await this.tx(store, 'readonly')).getAll()) as Promise<T[]>;
    }
    async put<T extends { id: string }>(store: StoreName, value: T): Promise<void> {
        await request((await this.tx(store, 'readwrite')).put(value));
    }
    async delete(store: StoreName, id: string): Promise<void> {
        await request((await this.tx(store, 'readwrite')).delete(id));
    }
    async clear(store: StoreName): Promise<void> {
        await request((await this.tx(store, 'readwrite')).clear());
    }
}

export const STORAGE_BACKEND = new InjectionToken<StorageBackend>('STORAGE_BACKEND', {
    providedIn: 'root',
    factory: () => typeof indexedDB !== 'undefined' ? new IndexedDbBackend() : new MemoryBackend(),
});
