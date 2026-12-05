import type { VueWrapper } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import DepartmentOnboarding from '@/components/DepartmentOnboarding.vue'
import { mountView, settle } from './helpers/mount'
import { freshStore } from './helpers/store'

let wrapper: VueWrapper | undefined
afterEach(() => {
  wrapper?.unmount()
  wrapper = undefined
})

// MainLayout mounts the dialog first and calls store.loadData() afterwards;
// these tests follow the same order.
describe('DepartmentOnboarding', () => {
  it('appears on the first run (no saved department)', async () => {
    const store = freshStore()
    wrapper = await mountView(DepartmentOnboarding)
    await store.loadData()
    await settle()
    expect(wrapper.text()).toContain('Welcome to FCUB CGPA Calculator')
  })

  it('does not appear again once a department has been chosen', async () => {
    // First visit: choose a department
    await freshStore().setDepartment('eee')

    // Reload
    const store = freshStore()
    wrapper = await mountView(DepartmentOnboarding)
    await store.loadData()
    await settle()
    expect(store.activeDepartmentId).toBe('eee')
    expect(wrapper.text()).not.toContain('Welcome to FCUB CGPA Calculator')
  })

  it('closes after Get Started and saves the department', async () => {
    const store = freshStore()
    wrapper = await mountView(DepartmentOnboarding)
    await store.loadData()
    await settle()

    const law = wrapper.findAll('button').find(b => b.text().includes('Law'))!
    await law.trigger('click')
    await wrapper.findAll('button').find(b => b.text().includes('Get Started'))!.trigger('click')
    await settle()

    expect(wrapper.text()).not.toContain('Welcome to FCUB CGPA Calculator')
    expect(store.activeDepartmentId).toBe('law')
    expect(store.isFirstRun).toBe(false)
  })
})
