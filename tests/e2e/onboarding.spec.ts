import { expect, test } from '@playwright/test'
import { onboardingDialog } from './helpers'

test('first-run onboarding appears once and not again after reload', async ({ page }) => {
  await page.goto('/')
  const dialog = onboardingDialog(page)
  await expect(dialog).toBeVisible()

  await page.getByRole('button', { name: 'Electrical & Electronics Engineering' }).click()
  await page.getByRole('button', { name: 'Get Started' }).click()
  await expect(dialog).toBeHidden()

  await page.reload()
  await expect(page.getByRole('heading', { name: 'Semester GPA Calculator' })).toBeVisible()
  // Give loadData() time to finish; the dialog must not come back
  await page.waitForTimeout(1000)
  await expect(dialog).toBeHidden()

  // The chosen department was kept
  await page.goto('/settings')
  await expect(page.getByText('Electrical & Electronics Engineering').first()).toBeVisible()
})
