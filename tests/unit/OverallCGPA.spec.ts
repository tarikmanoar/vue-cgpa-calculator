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

describe('OverallCGPA view with a 0.00 semester', () => {
  it('shows the stored 0.00 with its grade badge and Reset button, and counts its credits', async () => {
    const store = freshStore()
    await store.setSemesterGPA(1, 0)
    await store.setSemesterGPA(2, 4)
    wrapper = await mountView(OverallCGPA)

    expect((wrapper.find('#gpa-1').element as HTMLInputElement).value).toBe('0')
    expect(resetButtons(wrapper)).toHaveLength(2)
    // 20.5 + 23.5 = 44 completed credits; CGPA = 4 x 23.5 / 44 = 2.14
    expect(wrapper.text()).toContain('44 / 162 Total Program Credits')
    expect(wrapper.text()).toContain('2.14')
  })

  it('saves a typed 0 as a GPA', async () => {
    const store = freshStore()
    wrapper = await mountView(OverallCGPA)
    const input = wrapper.find('#gpa-3')
    await input.setValue('0')
    await input.trigger('change')
    await flushPromises()

    expect(store.semesterGPAs).toEqual({ 3: 0 })
    expect(resetButtons(wrapper)).toHaveLength(1)
    expect((await reloadedStore()).semesterGPAs).toEqual({ 3: 0 })
  })

  it('treats an emptied box as clearing the GPA instead of throwing', async () => {
    const store = freshStore()
    await store.setSemesterGPA(2, 3.5)
    wrapper = await mountView(OverallCGPA)
    const input = wrapper.find('#gpa-2')
    await input.setValue('')
    await input.trigger('change')
    await flushPromises()

    expect(store.semesterGPAs).toEqual({})
    expect(resetButtons(wrapper)).toHaveLength(0)
    expect((await reloadedStore()).semesterGPAs).toEqual({})
  })
})

describe('OverallCGPA view uses the active department total credits', () => {
  it.each([
    ['eee', 160],
    ['business', 126],
    ['english', 120],
  ] as const)('%s: progress is measured against %i credits', async (dept, total) => {
    const store = freshStore()
    await store.setDepartment(dept)
    expect(store.totalCredits).toBe(total)
    await store.setSemesterGPA(1, 3)
    await store.setSemesterGPA(2, 3)
    const done = store.getSemesterCredits(1) + store.getSemesterCredits(2)
    wrapper = await mountView(OverallCGPA)

    const percent = Math.round(done / total * 100)
    expect(wrapper.text()).toContain(`${done} / ${total} Total Program Credits`)
    expect(wrapper.text()).toContain(`${percent}% complete`)
    expect(wrapper.text()).not.toContain('/ 162')
    expect(wrapper.find('[style*="width"]').attributes('style')).toContain(`width: ${percent}%`)
  })
})
