import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { expect, test } from '@playwright/test'
import { cgpaValue, completeOnboarding, seedDatabase } from './helpers'

const demo = (name: string) => path.join(process.cwd(), 'demo-data', name)

async function importFile(page: import('@playwright/test').Page, file: string) {
  await page.goto('/data-management')
  await page.locator('#file-upload').setInputFiles(file)
  await page.getByRole('button', { name: `Import ${path.basename(file)}` }).click()
}

test('importing a demo-data file restores grades and semester GPAs', async ({ page }) => {
  await completeOnboarding(page, 'Law')
  // Stale data that the import must replace
  await seedDatabase(page, { grades: { 'LAW-999': 'A' }, gpas: { 5: 1.5 } })

  await importFile(page, demo('cse-partial.json'))
  await expect(page.getByRole('alert')).toContainText(/imported/i)
  await expect(page.getByText('38 course grades saved')).toBeVisible()
  await expect(page.getByText('4 semester GPAs recorded')).toBeVisible()

  // The file's department (CSE) is applied; semesters 1-4, 84 of 162 credits
  await page.goto('/overall-cgpa')
  await expect(cgpaValue(page)).toHaveText('3.40')
  await expect(page.getByText(/84\s*\/\s*162 Total Program Credits/)).toBeVisible()

  // Survives a reload, and the stale semester-5 GPA is gone
  await page.reload()
  await expect(cgpaValue(page)).toHaveText('3.40')
  await expect(page.locator('#gpa-5')).toHaveValue('')
  await expect(page.locator('#gpa-1')).toHaveValue('3.31')

  await page.goto('/')
  await page.locator('#semester-select').selectOption('1')
  await expect(page.locator('#grade-CSE-111')).toHaveValue('A-')
})

test('a malformed file is rejected and leaves the data untouched', async ({ page }) => {
  await completeOnboarding(page)
  await seedDatabase(page, { gpas: { 1: 3.5 } })
  await page.goto('/data-management')
  await page.locator('#file-upload').setInputFiles({
    name: 'broken.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ version: 2, courseGrades: [['CSE-111', 'Z']], semesterGPAs: { 1: 9 } })),
  })
  await page.getByRole('button', { name: 'Import broken.json' }).click()
  await expect(page.getByRole('alert')).toContainText(/invalid|failed/i)

  await page.goto('/overall-cgpa')
  await expect(page.locator('#gpa-1')).toHaveValue('3.5')
})

test('export downloads a JSON backup that can be imported again', async ({ page }, testInfo) => {
  await completeOnboarding(page)
  await importFile(page, demo('cse-good.json'))
  await expect(page.getByRole('alert')).toContainText(/imported/i)
  // Nothing has been exported yet
  await expect(page.getByText('Last export: Never')).toBeVisible()

  const downloadPromise = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Export Data' }).click()
  const download = await downloadPromise
  expect(download.suggestedFilename()).toMatch(/^fcub-cgpa-backup-\d{4}-\d{2}-\d{2}\.json$/)
  // The export date is shown and kept after a reload
  const today = await page.evaluate(() => new Date().toLocaleDateString())
  await expect(page.getByText(`Last export: ${today}`)).toBeVisible()
  await page.reload()
  await expect(page.getByText(`Last export: ${today}`)).toBeVisible()
  const backup = testInfo.outputPath('backup.json')
  await download.saveAs(backup)
  const exported = JSON.parse(await readFile(backup, 'utf8'))

  const original = JSON.parse(await readFile(demo('cse-good.json'), 'utf8'))
  expect(exported.activeDepartmentId).toBe('cse')
  expect(exported.courseGrades).toEqual(Object.fromEntries(original.courseGrades))
  expect(exported.semesterGPAs).toEqual(original.semesterGPAs)

  // Wipe everything, then restore from the downloaded file
  await page.getByRole('button', { name: 'Clear All Data' }).click()
  await page.getByRole('button', { name: 'Yes, Delete Everything' }).click()
  await expect(page.getByRole('alert')).toContainText('All data cleared successfully')

  await page.reload()
  await importFile(page, backup)
  await expect(page.getByRole('alert')).toContainText(/imported/i)
  await page.goto('/overall-cgpa')
  // cse-good.json: all 8 semesters, credit-weighted CGPA 3.7674 -> 3.77
  await expect(cgpaValue(page)).toHaveText('3.77')
})
