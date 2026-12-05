import type { VueWrapper } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import OverallCGPA from '@/views/OverallCGPA.vue'
import { mountView, settle } from './helpers/mount'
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
    await settle()

    expect(store.semesterGPAs).toEqual({ 2: 3.0 })
    expect((wrapper.find('#gpa-1').element as HTMLInputElement).value).toBe('')
    const reloaded = await reloadedStore()
    expect(reloaded.semesterGPAs).toEqual({ 2: 3.0 })
  })
})

describe('OverallCGPA grade badges', () => {
  it('label semester GPAs and the CGPA with the letter of the grading scale', async () => {
    const store = freshStore()
    await store.setSemesterGPA(1, 3.5)
    await store.setSemesterGPA(2, 3.29)
    wrapper = await mountView(OverallCGPA)

    const badges = wrapper.findAll('span').filter(s => /^(A\+|A|A-|B\+|B|B-|C\+|C|D|F)$/.test(s.text().trim()))
    // Semester 1: 3.50 is A-; semester 2: 3.29 is B+;
    // CGPA = (3.5 x 20.5 + 3.29 x 23.5) / 44 = 3.39, also B+
    expect(badges.map(b => b.text().trim())).toEqual(['A-', 'B+', 'B+'])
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
    await settle()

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
    await settle()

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

describe('OverallCGPA view: Copy Summary', () => {
  async function copySummary(w: VueWrapper) {
    const writeText = vi.fn<[string], Promise<void>>().mockResolvedValue(undefined)
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } })
    try {
      const button = w.findAll('button').find(b => b.text().includes('Copy Summary'))!
      await button.trigger('click')
      await settle()
    } finally {
      vi.unstubAllGlobals()
    }
    expect(writeText).toHaveBeenCalledTimes(1)
    return writeText.mock.calls[0][0]
  }

  it('copies real numbers and the active department name', async () => {
    const store = freshStore()
    await store.setSemesterGPA(1, 4)
    await store.setSemesterGPA(2, 3)
    await store.setSemesterGPA(3, 0)
    wrapper = await mountView(OverallCGPA)

    const text = await copySummary(wrapper)
    // (4 x 20.5 + 3 x 23.5 + 0 x 21) / 65 = 2.346 -> 2.35 (C, since C = 2.25 and C+ = 2.50); 65 / 162 = 40%
    expect(text).toBe([
      'FCUB Computer Science & Engineering Program CGPA Summary',
      '',
      'Overall CGPA: 2.35 (C)',
      'Completed Credits: 65 / 162 (40% complete)',
      '',
      'Semester GPAs:',
      'Semester 1: 4.00',
      'Semester 2: 3.00',
      'Semester 3: 0.00',
      'Semester 4: Not entered',
      'Semester 5: Not entered',
      'Semester 6: Not entered',
      'Semester 7: Not entered',
      'Semester 8: Not entered',
      '',
    ].join('\n'))
  })

  it('names the active department, not CSE', async () => {
    const store = freshStore()
    await store.setDepartment('public-health')
    await store.setSemesterGPA(1, 3.5)
    wrapper = await mountView(OverallCGPA)

    const text = await copySummary(wrapper)
    expect(text).toContain('FCUB Public Health Program CGPA Summary')
    expect(text).toContain(`Completed Credits: ${store.getSemesterCredits(1)} / 144 (`)
    expect(text).not.toMatch(/CSE|\[object Object\]|NaN/)
  })
})

describe('OverallCGPA view: Print / Save as PDF', () => {
  it('opens the browser print dialog instead of faking a download', async () => {
    const store = freshStore()
    await store.setSemesterGPA(1, 3.75)
    wrapper = await mountView(OverallCGPA)
    const print = vi.spyOn(window, 'print').mockImplementation(() => {})
    try {
      const button = wrapper.findAll('button').find(b => b.text().includes('Print / Save as PDF'))
      expect(button).toBeDefined()
      await button!.trigger('click')
      await settle()
      expect(print).toHaveBeenCalledTimes(1)
      expect(wrapper.text()).not.toContain('PDF download')
    } finally {
      print.mockRestore()
    }
  })

  it('marks the action buttons and Reset buttons as screen-only', async () => {
    const store = freshStore()
    await store.setSemesterGPA(1, 3.75)
    wrapper = await mountView(OverallCGPA)
    for (const label of ['Copy Summary', 'Print / Save as PDF']) {
      const button = wrapper.findAll('button').find(b => b.text().includes(label))!
      expect(button.element.closest('.print\\:hidden'), label).not.toBeNull()
    }
    expect(resetButtons(wrapper)[0].classes()).toContain('print:hidden')
    // The printout says which programme it is for
    expect(wrapper.find('.print\\:block').text()).toContain('Computer Science & Engineering')
  })
})

describe('OverallCGPA view after a reload', () => {
  it('fills the boxes when the saved GPAs finish loading after the view has mounted', async () => {
    // Saved in an earlier session
    const before = freshStore()
    await before.setSemesterGPA(1, 3.5)
    await before.setSemesterGPA(2, 0)

    // Reload straight onto /overall-cgpa: the view can mount before loadData() is done
    const store = freshStore()
    wrapper = await mountView(OverallCGPA)
    expect((wrapper.find('#gpa-1').element as HTMLInputElement).value).toBe('')
    await store.loadData()
    await settle()

    expect((wrapper.find('#gpa-1').element as HTMLInputElement).value).toBe('3.5')
    expect((wrapper.find('#gpa-2').element as HTMLInputElement).value).toBe('0')
    expect(resetButtons(wrapper)).toHaveLength(2)
  })
})
