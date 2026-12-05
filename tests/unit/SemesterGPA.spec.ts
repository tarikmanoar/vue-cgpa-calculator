import { flushPromises, type VueWrapper } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import SemesterGPA from '@/views/SemesterGPA.vue'
import { mountView } from './helpers/mount'
import { freshStore } from './helpers/store'

let wrapper: VueWrapper | undefined
afterEach(() => {
  wrapper?.unmount()
  wrapper = undefined
  vi.useRealTimers()
})

async function openSemester(w: VueWrapper, semester: number) {
  // Fake only setTimeout: a faked Date would make Vue ignore later DOM events
  vi.useFakeTimers({ toFake: ['setTimeout'] })
  await w.find('#semester-select').setValue(String(semester))
  await vi.advanceTimersByTimeAsync(400) // the view waits 300 ms before showing the courses
  vi.useRealTimers()
  await flushPromises()
}

function saveButton(w: VueWrapper) {
  return w.findAll('button').find(b => b.text().includes('Save to Overall CGPA'))
}

describe('SemesterGPA view', () => {
  it('shows N/A and no save button before any grade is chosen', async () => {
    freshStore()
    wrapper = await mountView(SemesterGPA)
    await openSemester(wrapper, 1)
    expect(wrapper.text()).toContain('N/A')
    expect(saveButton(wrapper)).toBeUndefined()
  })

  it('allows saving a semester whose GPA is 0.00 (all F)', async () => {
    const store = freshStore()
    wrapper = await mountView(SemesterGPA)
    await openSemester(wrapper, 1)
    for (const course of store.semesterCourses) {
      await wrapper.find(`#grade-${course.code}`).setValue('F')
    }
    await flushPromises()

    expect(wrapper.find('p.text-4xl').text()).toBe('0.00')
    const button = saveButton(wrapper)!
    expect(button.attributes('disabled')).toBeUndefined()
    await button.trigger('click')
    await flushPromises()
    expect(store.semesterGPAs).toEqual({ 1: 0 })
  })

  it('saves the credit-weighted GPA of the chosen grades', async () => {
    const store = freshStore()
    wrapper = await mountView(SemesterGPA)
    await openSemester(wrapper, 1)
    await wrapper.find('#grade-CSE-111').setValue('A+') // 4.00 x 3.0
    await wrapper.find('#grade-EEE-112').setValue('B')  // 3.00 x 1.5
    await flushPromises()

    expect(wrapper.find('p.text-4xl').text()).toBe('3.67') // 16.5 / 4.5
    await saveButton(wrapper)!.trigger('click')
    await flushPromises()
    expect(store.semesterGPAs[1]).toBeCloseTo(16.5 / 4.5, 10)
  })
})
