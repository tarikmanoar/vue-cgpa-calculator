import { expect, test } from '@playwright/test'
import { cgpaValue, completeOnboarding, enterSemesterGPA, semesterCard } from './helpers'

test.beforeEach(async ({ page }) => {
  await completeOnboarding(page)
  await page.goto('/overall-cgpa')
  await expect(page.getByRole('heading', { name: 'Overall CGPA Calculator' })).toBeVisible()
})

test('CGPA weights semester GPAs by semester credits, including a 0.00 semester', async ({ page }) => {
  // CSE: semester 1 = 20.5 cr, 2 = 23.5 cr, 3 = 21 cr
  await enterSemesterGPA(page, 1, '4')
  await enterSemesterGPA(page, 3, '3')
  // (4 x 20.5 + 3 x 21) / 41.5 = 3.494 -> 3.49 (an unweighted mean would be 3.50)
  await expect(cgpaValue(page)).toHaveText('3.49')

  await enterSemesterGPA(page, 2, '0')
  // (82 + 0 + 63) / 65 = 2.2308 -> 2.23
  await expect(cgpaValue(page)).toHaveText('2.23')
  await expect(page.getByText(/65\s*\/\s*162 Total Program Credits/)).toBeVisible()
  await expect(page.getByText('40% complete', { exact: false })).toBeVisible()

  // The 0.00 semester survives a reload and keeps its value, badge and reset button
  await page.reload()
  await expect(cgpaValue(page)).toHaveText('2.23')
  await expect(page.locator('#gpa-2')).toHaveValue('0')
  await expect(semesterCard(page, 2).getByRole('button', { name: /Reset GPA for semester/ })).toBeVisible()
})

test('Reset removes a semester GPA for good (also after reload)', async ({ page }) => {
  await enterSemesterGPA(page, 1, '3.5')
  await enterSemesterGPA(page, 2, '3')
  await expect(cgpaValue(page)).not.toHaveText('0.00')

  await semesterCard(page, 1).getByRole('button', { name: /Reset GPA for semester/ }).click()
  await expect(page.locator('#gpa-1')).toHaveValue('')
  await expect(cgpaValue(page)).toHaveText('3.00')

  await page.reload()
  await expect(page.locator('#gpa-2')).toHaveValue('3')
  await expect(page.locator('#gpa-1')).toHaveValue('')
  await expect(cgpaValue(page)).toHaveText('3.00')
})

test('Copy Summary puts a readable summary on the clipboard', async ({ page, context, baseURL }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: baseURL })
  await enterSemesterGPA(page, 1, '4')
  await enterSemesterGPA(page, 2, '3')

  await page.getByRole('button', { name: 'Copy Summary' }).click()
  await expect(page.getByText('Summary copied to clipboard!')).toBeVisible()
  const text = await page.evaluate(() => navigator.clipboard.readText())

  // (4 x 20.5 + 3 x 23.5) / 44 = 3.4659 -> 3.47; 44 / 162 = 27%
  expect(text).toContain('Computer Science & Engineering')
  expect(text).toContain('Overall CGPA: 3.47')
  expect(text).toContain('Completed Credits: 44 / 162 (27% complete)')
  expect(text).toContain('Semester 1: 4.00')
  expect(text).toContain('Semester 2: 3.00')
  expect(text).toContain('Semester 3: Not entered')
  expect(text).not.toContain('[object Object]')
  expect(text).not.toContain('NaN')
})

test('Print / Save as PDF opens the print dialog with a print-friendly page', async ({ page }) => {
  await enterSemesterGPA(page, 1, '3.75')
  await page.evaluate(() => {
    ;(window as unknown as { printCalls: number }).printCalls = 0
    window.print = () => { (window as unknown as { printCalls: number }).printCalls++ }
  })
  await page.getByRole('button', { name: 'Print / Save as PDF' }).click()
  expect(await page.evaluate(() => (window as unknown as { printCalls: number }).printCalls)).toBe(1)

  await page.emulateMedia({ media: 'print' })
  // Result and semester list are printed ...
  await expect(cgpaValue(page)).toBeVisible()
  await expect(cgpaValue(page)).toHaveText('3.75')
  await expect(page.getByRole('heading', { name: 'Semester 8' })).toBeVisible()
  // ... without navigation, footer and action buttons
  await expect(page.locator('header')).toBeHidden()
  await expect(page.locator('footer')).toBeHidden()
  await expect(page.getByRole('button', { name: 'Copy Summary' })).toBeHidden()
  await expect(page.getByRole('button', { name: 'Print / Save as PDF' })).toBeHidden()
  await expect(semesterCard(page, 1).getByRole('button', { name: /Reset GPA for semester/ })).toBeHidden()

  // Chromium can render the print layout to a real PDF
  const pdf = await page.pdf({ format: 'A4' })
  expect(pdf.subarray(0, 5).toString()).toBe('%PDF-')
})
