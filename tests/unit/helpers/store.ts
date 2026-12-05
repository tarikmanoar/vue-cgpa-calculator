import { createPinia, setActivePinia } from 'pinia'
import { useCGPAStore } from '@/stores/cgpa'

/** A store on a brand-new Pinia instance: what the app gets after a page reload. */
export function freshStore() {
  setActivePinia(createPinia())
  return useCGPAStore()
}

/** Simulates a reload: new store instance that loads from the (fake) IndexedDB. */
export async function reloadedStore() {
  const store = freshStore()
  await store.loadData()
  return store
}
