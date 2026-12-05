import { describe, expect, it } from 'vitest'
import { fakeIdb } from './helpers/fake-idb'
import { freshStore, reloadedStore } from './helpers/store'

describe('persistence across reloads', () => {
  it('keeps grades, semester GPAs and the department', async () => {
    const store = freshStore()
    await store.setDepartment('law')
    await store.setGrade('LAW-101', 'A')
    await store.setSemesterGPA(2, 3.25)

    const reloaded = await reloadedStore()
    expect(reloaded.activeDepartmentId).toBe('law')
    expect(reloaded.isFirstRun).toBe(false)
    expect(reloaded.courseGrades).toEqual({ 'LAW-101': 'A' })
    expect(reloaded.semesterGPAs).toEqual({ 2: 3.25 })
  })

  it('keeps the time of the last export, and has none before the first export', async () => {
    const store = freshStore()
    await store.loadData()
    expect(store.lastExport).toBeNull()

    await store.recordExport()
    expect(store.lastExport).toMatch(/^\d{4}-\d{2}-\d{2}T/)
    expect((await reloadedStore()).lastExport).toBe(store.lastExport)
  })

  it('treats a database without a saved department as a first run', async () => {
    const reloaded = await reloadedStore()
    expect(reloaded.isFirstRun).toBe(true)
  })
})

describe('removeSemesterGPA (Reset on the Overall CGPA page)', () => {
  it('removes the GPA from memory and from IndexedDB', async () => {
    const store = freshStore()
    await store.setSemesterGPA(1, 3.5)
    await store.setSemesterGPA(2, 3.0)

    await store.removeSemesterGPA(1)
    expect(store.semesterGPAs).toEqual({ 2: 3.0 })
    expect(store.calculateCGPA).toBe(3.0)
    expect(fakeIdb.current.dump('semesterGPAs')).toEqual([{ semester: 2, gpa: 3.0 }])

    const reloaded = await reloadedStore()
    expect(reloaded.semesterGPAs).toEqual({ 2: 3.0 })
  })

  it('also removes a 0.00 GPA', async () => {
    const store = freshStore()
    await store.setSemesterGPA(4, 0)
    await store.removeSemesterGPA(4)
    expect((await reloadedStore()).semesterGPAs).toEqual({})
  })
})
