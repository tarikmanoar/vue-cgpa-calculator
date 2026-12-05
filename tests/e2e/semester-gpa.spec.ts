import { expect, test } from '@playwright/test'
import { cgpaValue, chooseSemester, completeOnboarding, navigateTo, semesterGpaValue } from './helpers'

// CSE semester 1, grade points weighted by course credits (computed by hand):
//   CSE-111 A+ 4.00 x 3.0 = 12.000    MATH-111 B  3.00 x 3.0 = 9.000
//   EEE-111 A  3.75 x 3.0 = 11.250    GED-111  C+ 2.50 x 2.0 = 5.000
//   EEE-112 B+ 3.25 x 1.5 =  4.875    GED-112  D  2.00 x 2.0 = 4.000
//   PHY-111 A- 3.50 x 3.0 = 10.500    BANG-111 F  0.00 x 2.0 = 0.000
//   56.625 / 19.5 = 2.9038 -> "2.90"
const GRADES: Record<string, string> = {
  'CSE-111': 'A+', 'EEE-111': 'A', 'EEE-112': 'B+', 'PHY-111': 'A-',
  'MATH-111': 'B', 'GED-111': 'C+', 'GED-112': 'D', 'BANG-111': 'F',
}

test.beforeEach(async ({ page }) => {
  await completeOnboarding(page)
})

test('semester GPA equals the hand-computed credit-weighted value', async ({ page }) => {
  await chooseSemester(page, 1)
  for (const [code, grade] of Object.entries(GRADES)) {
    await page.locator(`#grade-${code}`).selectOption(grade)
  }
  await expect(semesterGpaValue(page)).toHaveText('2.90')
})

test('saving a semester GPA adds it to the overall CGPA', async ({ page }) => {
  await chooseSemester(page, 1)
  for (const [code, grade] of Object.entries(GRADES)) {
    await page.locator(`#grade-${code}`).selectOption(grade)
  }
  await page.getByRole('button', { name: 'Save to Overall CGPA' }).click()
  await expect(page.getByText('Semester GPA saved successfully!')).toBeVisible()

  await navigateTo(page, 'Overall CGPA')
  await expect(cgpaValue(page)).toHaveText('2.90')
  await expect(page.locator('#gpa-1')).toHaveValue(/^2\.90/)
  // CSE semester 1 is 20.5 of 162 credits
  await expect(page.getByText(/20\.5\s*\/\s*162 Total Program Credits/)).toBeVisible()
})

test('an all-F semester (GPA 0.00) can be saved and counts toward the CGPA', async ({ page }) => {
  await chooseSemester(page, 1)
  for (const code of Object.keys(GRADES)) {
    await page.locator(`#grade-${code}`).selectOption('F')
  }
  await expect(semesterGpaValue(page)).toHaveText('0.00')
  const save = page.getByRole('button', { name: 'Save to Overall CGPA' })
  await expect(save).toBeEnabled()
  await save.click()
  await expect(page.getByText('Semester GPA saved successfully!')).toBeVisible()

  await navigateTo(page, 'Overall CGPA')
  await expect(page.locator('#gpa-1')).toHaveValue('0')
  await expect(cgpaValue(page)).toHaveText('0.00')
  await expect(page.getByText(/20\.5\s*\/\s*162 Total Program Credits/)).toBeVisible()
})
