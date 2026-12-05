import { describe, expect, it } from 'vitest'
import { departmentList, departments } from '@/data/departments'

// Structural integrity of the curriculum data. Note: in some semesters the course
// credits do not add up to the department's semesterCredits entry; the official
// numbers are unknown, so that is deliberately NOT asserted here.

describe('department data', () => {
  it('has the 8 departments, keyed by their id', () => {
    expect(departmentList).toHaveLength(8)
    expect(Object.keys(departments).sort()).toEqual(
      ['agriculture', 'business', 'cse', 'eee', 'english', 'law', 'public-health', 'sociology'],
    )
    for (const [id, dept] of Object.entries(departments)) expect(dept.id).toBe(id)
    expect(departmentList.map(d => d.id).sort()).toEqual(Object.keys(departments).sort())
  })

  describe.each(departmentList.map(d => [d.id, d] as const))('%s', (_id, dept) => {
    it('has 8 semesters of courses and credits', () => {
      expect(dept.totalSemesters).toBe(8)
      expect(Object.keys(dept.courseData).map(Number).sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6, 7, 8])
      expect(Object.keys(dept.semesterCredits).map(Number).sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6, 7, 8])
    })

    it('has a name, short name and at least one course per semester', () => {
      expect(dept.name.trim()).not.toBe('')
      expect(dept.shortName.trim()).not.toBe('')
      for (let sem = 1; sem <= 8; sem++) expect(dept.courseData[sem].length).toBeGreaterThan(0)
    })

    it('has positive credits for every course and semester', () => {
      for (const course of Object.values(dept.courseData).flat()) {
        expect(course.credits, course.code).toBeGreaterThan(0)
        expect(course.code.trim()).not.toBe('')
        expect(course.name.trim()).not.toBe('')
      }
      for (const credits of Object.values(dept.semesterCredits)) expect(credits).toBeGreaterThan(0)
    })

    it('has unique course codes', () => {
      const codes = Object.values(dept.courseData).flat().map(c => c.code)
      expect(new Set(codes).size).toBe(codes.length)
    })

    it('has totalCredits equal to the sum of semesterCredits', () => {
      const sum = Object.values(dept.semesterCredits).reduce((a, b) => a + b, 0)
      expect(sum).toBeCloseTo(dept.totalCredits, 10)
    })
  })
})
