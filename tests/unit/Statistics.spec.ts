import { flushPromises, type VueWrapper } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import Statistics from '@/views/Statistics.vue'
import { mountView } from './helpers/mount'
import { freshStore } from './helpers/store'

let wrapper: VueWrapper | undefined
afterEach(() => {
  wrapper?.unmount()
  wrapper = undefined
})

async function calculate(w: VueWrapper, target: string) {
  await w.find('#target-cgpa').setValue(target)
  const button = w.findAll('button').find(b => b.text().includes('Calculate Required GPA'))!
  await button.trigger('click')
  await flushPromises()
}

describe('Statistics view: required GPA calculator', () => {
  it('shows the CSE result with 162 total credits', async () => {
    const store = freshStore()
    for (const sem of [1, 2, 3, 4]) await store.setSemesterGPA(sem, 3)
    wrapper = await mountView(Statistics)
    await calculate(wrapper, '3.25')
    expect(wrapper.text()).toContain('Required GPA: 3.52')
    expect(wrapper.text()).toContain('Completed Credits: 84 / 162')
    expect(wrapper.text()).toContain('Remaining Credits: 78')
  })

  it('uses the active department total credits (Law, 136)', async () => {
    const store = freshStore()
    await store.setDepartment('law')
    await store.setSemesterGPA(1, 3)
    const done = store.getSemesterCredits(1)
    wrapper = await mountView(Statistics)
    await calculate(wrapper, '3')
    expect(wrapper.text()).toContain(`Completed Credits: ${done} / 136`)
    expect(wrapper.text()).toContain(`Remaining Credits: ${136 - done}`)
    expect(wrapper.text()).not.toContain('/ 162')
  })
})
