import { describe, expect, it } from 'vitest'
import { freshStore } from './helpers/store'

// Hand-computed oracles use the CSE curriculum (src/data/departments/cse.ts):
//   semester 1 courses: CSE-111 3.0, EEE-111 3.0, EEE-112 1.5, PHY-111 3.0,
//                       MATH-111 3.0, GED-111 2.0, GED-112 2.0, BANG-111 2.0  (19.5 cr)
//   semesterCredits:    1: 20.5, 2: 23.5, 3: 21, 4: 19, 5: 22, 6: 20, 7: 19, 8: 17  (162)

describe('semester GPA', () => {
  it('weights each grade point by the course credits', async () => {
    const store = freshStore()
    store.setSemester(1)
    const grades: Record<string, string> = {
      'CSE-111': 'A+', // 4.00 x 3.0 = 12.000
      'EEE-111': 'A',  // 3.75 x 3.0 = 11.250
      'EEE-112': 'B+', // 3.25 x 1.5 =  4.875
      'PHY-111': 'A-', // 3.50 x 3.0 = 10.500
      'MATH-111': 'B', // 3.00 x 3.0 =  9.000
      'GED-111': 'C+', // 2.50 x 2.0 =  5.000
      'GED-112': 'D',  // 2.00 x 2.0 =  4.000
      'BANG-111': 'F', // 0.00 x 2.0 =  0.000
    }
    for (const [code, grade] of Object.entries(grades)) await store.setGrade(code, grade)

    // 56.625 / 19.5 = 2.903846...; an unweighted mean would be 24 / 8 = 3.00
    expect(store.calculateSemesterGPA).toBeCloseTo(56.625 / 19.5, 10)
    expect(store.calculateSemesterGPA.toFixed(2)).toBe('2.90')
  })

  it('only counts courses that have a grade', async () => {
    const store = freshStore()
    store.setSemester(1)
    await store.setGrade('CSE-111', 'A+') // 4.00 x 3.0
    await store.setGrade('EEE-112', 'F')  // 0.00 x 1.5
    expect(store.calculateSemesterGPA).toBeCloseTo(12 / 4.5, 10) // 2.67
  })

  it('is 0 when no semester is selected or nothing is graded', () => {
    const store = freshStore()
    expect(store.calculateSemesterGPA).toBe(0)
    store.setSemester(2)
    expect(store.calculateSemesterGPA).toBe(0)
  })

  it('uses the course list of the active department', async () => {
    const store = freshStore()
    await store.setDepartment('eee')
    store.setSemester(1)
    const codes = store.semesterCourses.map(c => c.code)
    expect(codes).toEqual(store.departments.eee.courseData[1].map(c => c.code))
    expect(codes).not.toContain('CSE-111')
  })
})

describe('overall CGPA', () => {
  it('weights each semester GPA by the semester credits', async () => {
    const store = freshStore()
    await store.setSemesterGPA(1, 4.0) // 4.00 x 20.5 = 82
    await store.setSemesterGPA(3, 3.0) // 3.00 x 21   = 63
    // (82 + 63) / (20.5 + 21) = 3.4940...; unweighted mean would be 3.50
    expect(store.calculateCGPA).toBeCloseTo(145 / 41.5, 10)
  })

  it('is 0 with no semester GPAs', () => {
    expect(freshStore().calculateCGPA).toBe(0)
  })

  it('uses the semester credits of the active department', async () => {
    const store = freshStore()
    await store.setDepartment('eee')
    const c1 = store.getSemesterCredits(1)
    const c2 = store.getSemesterCredits(2)
    await store.setSemesterGPA(1, 3.0)
    await store.setSemesterGPA(2, 4.0)
    expect(store.calculateCGPA).toBeCloseTo((3 * c1 + 4 * c2) / (c1 + c2), 10)
  })
})

describe('getClassification', () => {
  const cases: Array<[number, string, string]> = [
    [4.0, 'First Class', 'with Distinction'],
    [3.5, 'First Class', 'with Distinction'],
    [3.49, 'First Class', ''],
    [3.0, 'First Class', ''],
    [2.99, 'Second Class', ''],
    [2.5, 'Second Class', ''],
    [2.49, 'Third Class', ''],
    [2.0, 'Third Class', ''],
    [1.99, 'Pass', ''],
    [0.01, 'Pass', ''],
    [0, 'N/A', ''],
  ]
  it.each(cases)('CGPA %s is %s %s', (cgpa, cls, honor) => {
    const result = freshStore().getClassification(cgpa)
    expect(result.class).toBe(cls)
    expect(result.honor).toBe(honor)
  })
})

describe('calculateRequiredGPA (CSE, 162 credits)', () => {
  // Semesters 1-4 = 20.5 + 23.5 + 21 + 19 = 84 credits, remaining 78
  async function storeWithFirstFour(gpa: number) {
    const store = freshStore()
    for (const sem of [1, 2, 3, 4]) await store.setSemesterGPA(sem, gpa)
    return store
  }

  it('returns the average needed when the target is achievable', async () => {
    const store = await storeWithFirstFour(3.0) // 252 points earned
    const result = store.calculateRequiredGPA(3.25)
    // (3.25 x 162 - 252) / 78 = 274.5 / 78 = 3.519...
    expect(result).toMatchObject({ requiredGPA: '3.52', achievable: true, completedCredits: 84, remainingCredits: 78 })
  })

  it('reports a target above 4.00 as not achievable', async () => {
    const store = await storeWithFirstFour(3.0)
    const result = store.calculateRequiredGPA(3.5)
    // (3.5 x 162 - 252) / 78 = 315 / 78 = 4.038...
    expect(result).toMatchObject({ requiredGPA: '4.04', achievable: false })
  })

  it('reports a target that is already secured', async () => {
    const store = await storeWithFirstFour(4.0) // 336 points earned
    const result = store.calculateRequiredGPA(2.0) // 324 points needed in total
    expect(result).toMatchObject({ requiredGPA: 0, achievable: true })
    expect(result.message).toMatch(/already achieved/)
  })

  it('reports when every semester is complete', async () => {
    const store = freshStore()
    for (const sem of store.semesters) await store.setSemesterGPA(sem, 3.0)
    const result = store.calculateRequiredGPA(3.5)
    expect(result).toMatchObject({ achievable: false, message: 'All semesters completed' })
  })
})

describe('statistics', () => {
  it('counts the grade distribution over all saved course grades', async () => {
    const store = freshStore()
    await store.setGrade('CSE-111', 'A+')
    await store.setGrade('CSE-121', 'A+')
    await store.setGrade('PHY-111', 'B')
    await store.setGrade('BANG-111', 'F')
    await store.setGrade('GED-111', '') // cleared selection is not counted
    expect(store.getGradeDistribution).toEqual({
      'A+': 2, A: 0, 'A-': 0, 'B+': 0, B: 1, 'B-': 0, 'C+': 0, C: 0, D: 0, F: 1,
    })
  })

  it('computes highest, lowest, average and trend of semester GPAs', async () => {
    const store = freshStore()
    await store.setSemesterGPA(1, 3.0)
    await store.setSemesterGPA(2, 3.5)
    await store.setSemesterGPA(3, 3.2)
    expect(store.getGPAStats).toEqual({
      highest: '3.50', lowest: '3.00', average: '3.23', trend: 'Declining', completedSemesters: 3,
    })
    await store.setSemesterGPA(4, 3.6)
    expect(store.getGPAStats.trend).toBe('Improving')
    await store.setSemesterGPA(4, 3.25)
    expect(store.getGPAStats.trend).toBe('Stable') // |3.25 - 3.2| <= 0.1
  })

  it('lists the semester trend in semester order with credits', async () => {
    const store = freshStore()
    await store.setSemesterGPA(3, 3.1)
    await store.setSemesterGPA(1, 2.9)
    expect(store.getSemesterTrend).toEqual([
      { semester: 1, gpa: 2.9, credits: 20.5 },
      { semester: 3, gpa: 3.1, credits: 21 },
    ])
  })
})

describe('a semester GPA of 0.00 counts as completed (not as missing)', () => {
  it('is included in the CGPA with its credits', async () => {
    const store = freshStore()
    await store.setSemesterGPA(1, 4.0) // 82
    await store.setSemesterGPA(2, 0)   //  0 x 23.5
    await store.setSemesterGPA(3, 3.0) // 63
    // (82 + 0 + 63) / (20.5 + 23.5 + 21) = 145 / 65 = 2.2308; ignoring the 0.00 gives 3.494
    expect(store.calculateCGPA).toBeCloseTo(145 / 65, 10)
    expect(store.hasSemesterGPA(2)).toBe(true)
    expect(store.hasSemesterGPA(4)).toBe(false)
  })

  it('counts its credits as completed in calculateRequiredGPA', async () => {
    const store = freshStore()
    await store.setSemesterGPA(1, 0)
    const result = store.calculateRequiredGPA(2.0)
    // (2.0 x 162 - 0) / (162 - 20.5) = 2.2898 -> 2.29; ignoring the 0.00 gives 2.00
    expect(result).toMatchObject({ requiredGPA: '2.29', completedCredits: 20.5, remainingCredits: 141.5 })
  })

  it('shows up in the semester trend and GPA statistics', async () => {
    const store = freshStore()
    await store.setSemesterGPA(1, 3.2)
    await store.setSemesterGPA(2, 0)
    expect(store.getSemesterTrend.map(t => t.semester)).toEqual([1, 2])
    expect(store.getGPAStats).toMatchObject({
      lowest: '0.00', highest: '3.20', average: '1.60', trend: 'Declining', completedSemesters: 2,
    })
  })

  it('makes "all semesters complete" reachable when one of them is 0.00', async () => {
    const store = freshStore()
    for (const sem of store.semesters) await store.setSemesterGPA(sem, sem === 8 ? 0 : 3.5)
    expect(store.calculateRequiredGPA(3.0).message).toBe('All semesters completed')
  })
})
