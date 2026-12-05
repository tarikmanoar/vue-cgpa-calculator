import { expect, test } from '@playwright/test'
import { chooseSemester, completeOnboarding } from './helpers'

test('switching department changes courses, semester credits and total credits', async ({ page }) => {
  await completeOnboarding(page)
  await chooseSemester(page, 1)
  await expect(page.locator('#grade-CSE-111')).toBeVisible()

  await page.goto('/settings')
  await page.locator('#department').selectOption('eee')
  await page.getByRole('button', { name: 'Apply Department Change' }).click()
  await expect(page.getByText('Settings Updated')).toBeVisible()
  await expect(page.getByText('8 Semesters • 160 Total Credits')).toBeVisible()

  // Semester page now lists EEE courses
  await page.goto('/')
  await chooseSemester(page, 1)
  await expect(page.getByText('Semester 1 Courses')).toBeVisible()
  await expect(page.locator('#grade-CSE-111')).toHaveCount(0)
  await expect(page.locator('select[id^="grade-"]').first()).toBeVisible()

  // Overall page uses EEE semester credits and EEE total
  await page.goto('/overall-cgpa')
  await expect(page.getByText(/0\s*\/\s*160 Total Program Credits/)).toBeVisible()

  // Survives a reload
  await page.reload()
  await expect(page.getByText(/0\s*\/\s*160 Total Program Credits/)).toBeVisible()
})

test('dark mode persists across reloads', async ({ page }) => {
  await completeOnboarding(page)
  await page.goto('/settings')
  const html = page.locator('html')
  await expect(html).not.toHaveClass(/dark/)

  await page.getByRole('switch', { name: 'Dark Mode' }).click()
  await expect(html).toHaveClass(/dark/)

  await page.reload()
  await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible()
  await expect(html).toHaveClass(/dark/)
  await expect(page.getByRole('switch', { name: 'Dark Mode' })).toHaveAttribute('aria-checked', 'true')

  await page.getByRole('switch', { name: 'Dark Mode' }).click()
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible()
  await expect(html).not.toHaveClass(/dark/)
})
