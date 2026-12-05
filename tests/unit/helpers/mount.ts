import { flushPromises, mount } from '@vue/test-utils'
import { getActivePinia } from 'pinia'
import type { Component } from 'vue'
import { fakeIdb } from './fake-idb'

/** Mounts a view against the active Pinia (create it with freshStore() first). */
export async function mountView(component: Component) {
  const pinia = getActivePinia()
  if (!pinia) throw new Error('call freshStore() before mountView()')
  const wrapper = mount(component, { global: { plugins: [pinia] }, attachTo: document.body })
  await flushPromises()
  return wrapper
}

/**
 * Waits until the UI has settled after an event: pending promises, plus the IndexedDB
 * writes that event handlers start without awaiting (as the app does).
 */
export async function settle() {
  await flushPromises()
  await fakeIdb.current.settled()
  await flushPromises()
}
