import { describe, expect, it } from 'vitest'
import { GRADES, letterForGPA } from '@/data/grades'

describe('letterForGPA', () => {
  it('gives each grade point its own letter (the badge follows the grading scale)', () => {
    for (const g of GRADES) expect(letterForGPA(g.point)).toBe(g.letter)
  })

  it('uses the highest grade the GPA reaches, not the next one up', () => {
    expect(letterForGPA(3.8)).toBe('A')
    expect(letterForGPA(3.74)).toBe('A-')
    expect(letterForGPA(3.4)).toBe('B+')
    expect(letterForGPA(3.29)).toBe('B+')
    expect(letterForGPA(2.1)).toBe('D')
    expect(letterForGPA(1.99)).toBe('F')
  })

  it('agrees with the two-decimal value on screen', () => {
    expect(letterForGPA(3.4999999)).toBe('A-') // shown as 3.50
    expect(letterForGPA(3.494)).toBe('B+') // shown as 3.49
  })
})
