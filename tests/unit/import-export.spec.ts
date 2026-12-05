import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { parseBackup } from '@/lib/backup'
import { FakeIDB, fakeIdb } from './helpers/fake-idb'
import { freshStore, reloadedStore } from './helpers/store'

const demoFile = (name: string) => readFileSync(path.join(__dirname, '../../demo-data', name), 'utf8')

describe('exportData', () => {
  it('includes the department, grades, semester GPAs and dark mode', async () => {
    const store = freshStore()
    await store.setDepartment('eee')
    await store.setGrade('EEE-101', 'B+')
    await store.setSemesterGPA(1, 3.25)
    const exported = JSON.parse(store.exportData())
    expect(exported).toMatchObject({
      version: '1.0',
      activeDepartmentId: 'eee',
      courseGrades: { 'EEE-101': 'B+' },
      semesterGPAs: { 1: 3.25 },
      darkMode: false,
    })
    expect(new Date(exported.exportDate).toString()).not.toBe('Invalid Date')
  })
})

describe('export -> import round trip', () => {
  it('restores the same data on another device', async () => {
    const source = freshStore()
    await source.setDepartment('agriculture')
    await source.setGrade('AGR-111', 'A-')
    await source.setGrade('AGR-112', 'F')
    await source.setSemesterGPA(1, 3.42)
    await source.setSemesterGPA(2, 0)
    source.toggleDarkMode()
    const backup = source.exportData()

    // Another device: empty database, default department
    fakeIdb.current = new FakeIDB()
    localStorage.clear()
    document.documentElement.classList.remove('dark')
    const target = freshStore()
    await target.loadData()

    const result = await target.importData(backup)
    expect(result.success).toBe(true)
    for (const store of [target, await reloadedStore()]) {
      expect(store.activeDepartmentId).toBe('agriculture')
      expect(store.courseGrades).toEqual({ 'AGR-111': 'A-', 'AGR-112': 'F' })
      expect(store.semesterGPAs).toEqual({ 1: 3.42, 2: 0 })
      expect(store.darkMode).toBe(true)
      expect(store.isFirstRun).toBe(false)
    }
    expect(target.calculateCGPA).toBeCloseTo(source.calculateCGPA, 10)
  })

  it('still accepts an export from before activeDepartmentId was added', async () => {
    const store = freshStore()
    await store.setDepartment('law')
    const oldExport = JSON.stringify({
      version: '1.0',
      exportDate: '2025-10-01T10:00:00.000Z',
      courseGrades: { 'LAW-101': 'A', 'LAW-102': '' }, // '' = grade selection cleared
      semesterGPAs: { 1: 3.5 },
      darkMode: false,
    })
    const result = await store.importData(oldExport)
    expect(result.success).toBe(true)
    expect(store.activeDepartmentId).toBe('law') // unchanged
    expect(store.courseGrades).toEqual({ 'LAW-101': 'A' })
    expect((await reloadedStore()).semesterGPAs).toEqual({ 1: 3.5 })
  })
})

describe('importing demo-data files ("version 2" shape)', () => {
  // Expected CGPA: credit-weighted with the CSE semesterCredits table
  it.each([
    ['cse-excellent.json', 74, 8, '3.91', 162],
    ['cse-good.json', 74, 8, '3.77', 162],
    ['cse-partial.json', 38, 4, '3.40', 84],
  ])('%s: %i grades, %i semester GPAs, CGPA %s', async (file, grades, semesters, cgpa, credits) => {
    const store = freshStore()
    await store.setDepartment('business') // the file must switch it to CSE
    const result = await store.importData(demoFile(file))
    expect(result).toEqual({
      success: true,
      message: `Data imported successfully: ${grades} course grades, ${semesters} semester GPAs`,
    })

    const raw = JSON.parse(demoFile(file))
    for (const s of [store, await reloadedStore()]) {
      expect(s.activeDepartmentId).toBe('cse')
      expect(s.courseGrades).toEqual(Object.fromEntries(raw.courseGrades))
      expect(Object.keys(s.semesterGPAs)).toHaveLength(semesters)
      expect(s.calculateCGPA.toFixed(2)).toBe(cgpa)
      expect(s.getSemesterTrend.reduce((sum, t) => sum + t.credits, 0)).toBe(credits)
    }
    expect(fakeIdb.current.dump('courseGrades')).toHaveLength(grades)
    expect(fakeIdb.current.dump('semesterGPAs')).toHaveLength(semesters)
  })

  it('replaces older data instead of merging with it (also after a reload)', async () => {
    const store = freshStore()
    await store.setGrade('OLD-999', 'C')
    await store.setSemesterGPA(5, 2.1)
    await store.setSemesterGPA(7, 1.9)

    await store.importData(demoFile('cse-partial.json'))
    const reloaded = await reloadedStore()
    for (const s of [store, reloaded]) {
      expect(s.courseGrades['OLD-999']).toBeUndefined()
      expect(Object.keys(s.semesterGPAs).map(Number)).toEqual([1, 2, 3, 4])
    }
  })

  it('has every write in IndexedDB by the time importData resolves', async () => {
    const store = freshStore()
    await store.importData(demoFile('cse-good.json'))
    // No waiting for stragglers: the database must already be complete
    expect(fakeIdb.current.dump('courseGrades')).toHaveLength(74)
    expect(fakeIdb.current.dump('semesterGPAs')).toHaveLength(8)
  })
})

describe('rejecting malformed files', () => {
  const valid = { version: 2, activeDepartmentId: 'cse', courseGrades: [['CSE-111', 'A']], semesterGPAs: { 1: 3.5 } }
  const variant = (patch: Record<string, unknown>) => JSON.stringify({ ...valid, ...patch })
  const without = (key: string) => JSON.stringify(Object.fromEntries(Object.entries(valid).filter(([k]) => k !== key)))

  const cases: Array<[string, string, RegExp]> = [
    ['not JSON at all', 'this is not json', /not a JSON file/],
    ['a JSON array', '[1, 2, 3]', /Expected object/],
    ['JSON null', 'null', /Expected object/],
    ['no version', without('version'), /version/],
    ['no courseGrades', without('courseGrades'), /courseGrades/],
    ['no semesterGPAs', without('semesterGPAs'), /semesterGPAs/],
    ['courseGrades as a string', variant({ courseGrades: 'A+' }), /courseGrades/],
    ['a malformed grade pair', variant({ courseGrades: [['CSE-111']] }), /courseGrades/],
    ['an unknown grade letter (v2 list)', variant({ courseGrades: [['CSE-111', 'Z']] }), /"Z" is not a grade/],
    ['an unknown grade letter (export object)', variant({ courseGrades: { 'CSE-111': 'E' } }), /"E" is not a grade/],
    ['a lower-case grade', variant({ courseGrades: [['CSE-111', 'a+']] }), /not a grade/],
    ['a GPA above 4.00', variant({ semesterGPAs: { 1: 4.01 } }), /between 0.00 and 4.00/],
    ['a negative GPA', variant({ semesterGPAs: { 1: -0.5 } }), /between 0.00 and 4.00/],
    ['a GPA given as text', variant({ semesterGPAs: { 1: '3.5' } }), /must be a number/],
    ['semester 0', variant({ semesterGPAs: { 0: 3 } }), /no semester 0/],
    ['semester 9 (departments have 8)', variant({ semesterGPAs: { 9: 3 } }), /no semester 9/],
    ['a non-numeric semester', variant({ semesterGPAs: { first: 3 } }), /whole number/],
    ['an unknown department', variant({ activeDepartmentId: 'medicine' }), /unknown department "medicine"/],
    ['an inherited property as department', variant({ activeDepartmentId: 'toString' }), /unknown department/],
  ]

  it.each(cases)('rejects %s and changes nothing', async (_name, content, message) => {
    const store = freshStore()
    await store.setDepartment('law')
    await store.setGrade('LAW-101', 'B')
    await store.setSemesterGPA(2, 3.1)
    const writesBefore = fakeIdb.current.writes

    const result = await store.importData(content)
    expect(result.success).toBe(false)
    expect(result.message).toMatch(/^Invalid file: /)
    expect(result.message).toMatch(message)

    expect(fakeIdb.current.writes).toBe(writesBefore)
    for (const s of [store, await reloadedStore()]) {
      expect(s.activeDepartmentId).toBe('law')
      expect(s.courseGrades).toEqual({ 'LAW-101': 'B' })
      expect(s.semesterGPAs).toEqual({ 2: 3.1 })
    }
  })

  it('normalises both shapes to the same data', () => {
    const v2 = parseBackup(JSON.stringify({
      version: 2, activeDepartmentId: 'eee', courseGrades: [['EEE-101', 'A'], ['EEE-102', '']], semesterGPAs: { 8: 0 },
    }), 'cse')
    const v1 = parseBackup(JSON.stringify({
      version: '1.0', activeDepartmentId: 'eee', courseGrades: { 'EEE-101': 'A' }, semesterGPAs: { 8: 0 },
    }), 'cse')
    const expected = { activeDepartmentId: 'eee', courseGrades: { 'EEE-101': 'A' }, semesterGPAs: { 8: 0 } }
    expect(v2).toEqual({ success: true, data: expected })
    expect(v1).toEqual({ success: true, data: expected })
  })

  it('keeps the current data when saving to IndexedDB fails', async () => {
    const store = freshStore()
    await store.setSemesterGPA(1, 2.5)
    fakeIdb.current.failWrites = new Error('QuotaExceededError')
    const result = await store.importData(demoFile('cse-good.json'))
    expect(result).toEqual({ success: false, message: 'Failed to save the imported data on this device.' })
    expect(store.semesterGPAs).toEqual({ 1: 2.5 })
  })
})
