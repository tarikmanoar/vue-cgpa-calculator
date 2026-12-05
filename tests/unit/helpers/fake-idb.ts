// Minimal in-memory stand-in for the parts of the `idb` API that the store uses.
// happy-dom has no IndexedDB, so unit tests mock the `idb` module with this:
//
//   const fake = vi.hoisted(() => ({ idb: null as FakeIDB | null }))
//   vi.mock('idb', () => ({ openDB: (...a) => fake.idb!.openDB(...a) }))
//
// Data lives in one shared object per FakeIDB, so a new Pinia store calling
// loadData() sees what an earlier store wrote, like a page reload would.

type Value = Record<string, unknown>

interface FakeObjectStore {
  keyPath: string
  records: Map<IDBValidKey, Value>
}

export interface FakeStoreHandle {
  get(key: IDBValidKey): Promise<Value | undefined>
  getAll(): Promise<Value[]>
  put(value: Value): Promise<IDBValidKey>
  delete(key: IDBValidKey): Promise<void>
  clear(): Promise<void>
}

export class FakeIDB {
  private stores = new Map<string, FakeObjectStore>()
  private version = 0
  /** Number of write operations (put/delete/clear) performed, for assertions. */
  writes = 0
  /** When set, every write rejects with this error (simulates a broken/blocked database). */
  failWrites: Error | null = null
  private pending = new Set<Promise<unknown>>()

  /** Resolves once every write requested so far has completed (or failed). */
  async settled() {
    while (this.pending.size > 0) await Promise.allSettled([...this.pending])
  }

  private db = {
    objectStoreNames: {
      contains: (name: string) => this.stores.has(name),
    },
    createObjectStore: (name: string, options: { keyPath: string }) => {
      this.stores.set(name, { keyPath: options.keyPath, records: new Map() })
    },
    get: (store: string, key: IDBValidKey) => this.handle(store).get(key),
    getAll: (store: string) => this.handle(store).getAll(),
    put: (store: string, value: Value) => this.handle(store).put(value),
    delete: (store: string, key: IDBValidKey) => this.handle(store).delete(key),
    clear: (store: string) => this.handle(store).clear(),
    transaction: (names: string | string[], _mode?: IDBTransactionMode) => {
      const allowed = new Set(Array.isArray(names) ? names : [names])
      return {
        objectStore: (name: string) => {
          if (!allowed.has(name)) throw new Error(`NotFoundError: ${name} is not in this transaction`)
          return this.handle(name)
        },
        // Settles after the writes requested so far (timers run in order)
        get done() {
          return new Promise<void>(resolve => setTimeout(resolve, 0))
        },
      }
    },
  }

  async openDB(_name: string, version: number, options?: { upgrade?: (db: unknown, oldVersion: number) => void }) {
    if (version > this.version) {
      options?.upgrade?.(this.db, this.version)
      this.version = version
    }
    return this.db
  }

  /** Synchronous peek at a store's contents (deep copies), for assertions. */
  dump(store: string): Value[] {
    return [...this.requireStore(store).records.values()].map(v => structuredClone(v))
  }

  /** Seeds a store directly, bypassing the app (e.g. stale data from an earlier session). */
  seed(store: string, values: Value[]) {
    const s = this.requireStore(store)
    for (const value of values) s.records.set(value[s.keyPath] as IDBValidKey, structuredClone(value))
  }

  private requireStore(name: string): FakeObjectStore {
    const store = this.stores.get(name)
    if (!store) throw new Error(`NotFoundError: object store ${name} does not exist`)
    return store
  }

  private handle(name: string): FakeStoreHandle {
    const write = <T>(fn: (store: FakeObjectStore) => T): Promise<T> => {
      this.writes++
      // Like IndexedDB, a write completes later (here: on a later macrotask, in request
      // order), so code that does not wait for its writes is caught by the tests.
      const request = new Promise<T>((resolve, reject) => {
        setTimeout(() => {
          if (this.failWrites) return reject(this.failWrites)
          try {
            resolve(fn(this.requireStore(name)))
          } catch (error) {
            reject(error)
          }
        }, 0)
      })
      this.pending.add(request)
      const forget = () => { this.pending.delete(request) }
      request.then(forget, forget)
      return request
    }
    return {
      get: async key => {
        const v = this.requireStore(name).records.get(key)
        return v === undefined ? undefined : structuredClone(v)
      },
      getAll: async () => [...this.requireStore(name).records.values()].map(v => structuredClone(v)),
      put: value => {
        // Cloned right away: throws on Vue proxies, just like IndexedDB's DataCloneError
        const copy = structuredClone(value)
        return write(store => {
          const key = copy[store.keyPath] as IDBValidKey
          store.records.set(key, copy)
          return key
        })
      },
      delete: key => write(store => { store.records.delete(key) }),
      clear: () => write(store => { store.records.clear() }),
    }
  }
}

/** The database that the mocked `idb.openDB` hands out; replaced before every test (see tests/unit/setup.ts). */
export const fakeIdb = { current: new FakeIDB() }
