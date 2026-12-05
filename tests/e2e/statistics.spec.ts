import { expect, test } from '@playwright/test'
import { completeOnboarding, seedDatabase } from './helpers'

async function requiredGpa(page: import('@playwright/test').Page, target: string) {
  await page.goto('/statistics')
  await page.locator('#target-cgpa').fill(target)
  await page.getByRole('button', { name: 'Calculate Required GPA' }).click()
}

test('required-GPA tool (CSE): achievable target', async ({ page }) => {
  await completeOnboarding(page)
  // Semesters 1-4 at 3.00 = 84 of 162 credits, 252 grade points
  await seedDatabase(page, { gpas: { 1: 3, 2: 3, 3: 3, 4: 3 } })
  await requiredGpa(page, '3.25')
  // (3.25 x 162 - 252) / 78 = 3.519 -> 3.52
  await expect(page.getByText('You need an average of 3.52 GPA in remaining semesters')).toBeVisible()
  await expect(page.getByText('Completed Credits: 84 / 162')).toBeVisible()
  await expect(page.getByText('Remaining Credits: 78')).toBeVisible()
})

test('required-GPA tool (CSE): target above 4.00 is not achievable', async ({ page }) => {
  await completeOnboarding(page)
  await seedDatabase(page, { gpas: { 1: 3, 2: 3, 3: 3, 4: 3 } })
  await requiredGpa(page, '3.5')
  // (3.5 x 162 - 252) / 78 = 4.04
  await expect(page.getByText('Target CGPA not achievable with remaining credits')).toBeVisible()
  await expect(page.getByText(/You would need a GPA of\s*4\.04/)).toBeVisible()
})

test('required-GPA tool uses the active department total credits', async ({ page }) => {
  await completeOnboarding(page, 'Business Administration')
  await seedDatabase(page, { gpas: { 1: 3 } })
  await requiredGpa(page, '3')
  const total = 126 // business: sum of semesterCredits
  await expect(page.getByText(new RegExp(`Completed Credits: \\d+(\\.\\d+)? / ${total}$`))).toBeVisible()
  await expect(page.getByText('/ 162')).toHaveCount(0)
})

test('statistics count a 0.00 semester', async ({ page }) => {
  await completeOnboarding(page)
  await seedDatabase(page, { gpas: { 1: 3.2, 2: 0 } })
  await page.goto('/statistics')
  await expect(page.getByText('Lowest GPA').locator('xpath=following-sibling::p')).toHaveText('0.00')
  await expect(page.getByText('Declining')).toBeVisible()
  await expect(page.getByText('Sem 2', { exact: true })).toBeVisible()
})
