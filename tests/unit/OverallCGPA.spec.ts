import { flushPromises, type VueWrapper } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import OverallCGPA from '@/views/OverallCGPA.vue'
import { mountView } from './helpers/mount'
import { freshStore, reloadedStore } from './helpers/store'

let wrapper: VueWrapper | undefined
afterEach(() => {
  wrapper?.unmount()
  wrapper = undefined
})

function resetButtons(w: VueWrapper) {
  return w.findAll('button').filter(b => b.text().includes('Reset'))
}

describe('OverallCGPA view', () => {
  it('Reset removes the semester GPA permanently (not only until the next reload)', async () => {
    const store = freshStore()
    await store.setSemesterGPA(1, 3.5)
    await store.setSemesterGPA(2, 3.0)
    wrapper = await mountView(OverallCGPA)

    const buttons = resetButtons(wrapper)
    expect(buttons).toHaveLength(2)
    await buttons[0].trigger('click')
    await flushPromises()

    expect(store.semesterGPAs).toEqual({ 2: 3.0 })
    expect((wrapper.find('#gpa-1').element as HTMLInputElement).value).toBe('')
    const reloaded = await reloadedStore()
    expect(reloaded.semesterGPAs).toEqual({ 2: 3.0 })
  })
})
