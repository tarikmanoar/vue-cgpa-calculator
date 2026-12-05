// Letter grades and grade points used by all departments
export const GRADES = [
  { letter: 'A+', point: 4.00 },
  { letter: 'A', point: 3.75 },
  { letter: 'A-', point: 3.50 },
  { letter: 'B+', point: 3.25 },
  { letter: 'B', point: 3.00 },
  { letter: 'B-', point: 2.75 },
  { letter: 'C+', point: 2.50 },
  { letter: 'C', point: 2.25 },
  { letter: 'D', point: 2.00 },
  { letter: 'F', point: 0.00 },
]

export const GRADE_LETTERS = GRADES.map(g => g.letter)

/**
 * Letter shown next to a GPA or CGPA: the highest grade whose grade point the GPA reaches,
 * after rounding to the two decimals the app displays (so 3.4999… shown as 3.50 is A-).
 */
export function letterForGPA(gpa: number): string {
  const shown = Math.round(gpa * 100) / 100
  return (GRADES.find(g => shown >= g.point) ?? GRADES[GRADES.length - 1]).letter
}
