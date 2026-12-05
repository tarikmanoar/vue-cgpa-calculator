import { beforeEach, vi } from 'vitest'
import { FakeIDB, fakeIdb } from './helpers/fake-idb'

// happy-dom has no IndexedDB: route the store's `openDB` calls to an in-memory fake.
vi.mock('idb', async () => {
  const { fakeIdb } = await import('./helpers/fake-idb')
  return { openDB: (...args: Parameters<FakeIDB['openDB']>) => fakeIdb.current.openDB(...args) }
})

beforeEach(() => {
  fakeIdb.current = new FakeIDB()
  localStorage.clear()
  document.documentElement.classList.remove('dark')
})
