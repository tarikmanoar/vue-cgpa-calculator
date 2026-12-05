import { expect, type Locator, type Page } from '@playwright/test'

export const DB_NAME = 'fcub-cgpa-calculator'

/** Picks a department in the first-run dialog and closes it. Starts from a fresh context. */
export async function completeOnboarding(page: Page, departmentName = 'Computer Science & Engineering') {
  await page.goto('/')
  const dialog = onboardingDialog(page)
  await expect(dialog).toBeVisible()
  await page.getByRole('button', { name: departmentName }).click()
  await page.getByRole('button', { name: 'Get Started' }).click()
  await expect(dialog).toBeHidden()
}

/** The first-run dialog's title (visible while the dialog is open). */
export function onboardingDialog(page: Page): Locator {
  return page.getByText('Welcome to FCUB CGPA Calculator')
}

/**
 * Writes data straight into the app's IndexedDB (same schema as src/stores/cgpa.ts),
 * then reloads so the app loads it. Call it on a page of the app's origin.
 */
export async function seedDatabase(
  page: Page,
  data: { department?: string; grades?: Record<string, string>; gpas?: Record<number, number> },
) {
  await page.evaluate(async ({ dbName, data }) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open(dbName, 2)
      req.onupgradeneeded = () => {
        const db = req.result
        if (!db.objectStoreNames.contains('courseGrades')) db.createObjectStore('courseGrades', { keyPath: 'id' })
        if (!db.objectStoreNames.contains('semesterGPAs')) db.createObjectStore('semesterGPAs', { keyPath: 'semester' })
        if (!db.objectStoreNames.contains('settings')) db.createObjectStore('settings', { keyPath: 'key' })
      }
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => reject(req.error)
    })
    const tx = db.transaction(['courseGrades', 'semesterGPAs', 'settings'], 'readwrite')
    if (data.department) {
      tx.objectStore('settings').put({ key: 'activeDepartment', value: data.department })
      tx.objectStore('settings').put({ key: 'isFirstRun', value: false })
    }
    for (const [id, grade] of Object.entries(data.grades ?? {})) tx.objectStore('courseGrades').put({ id, grade })
    for (const [sem, gpa] of Object.entries(data.gpas ?? {})) tx.objectStore('semesterGPAs').put({ semester: Number(sem), gpa })
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error)
    })
    db.close()
  }, { dbName: DB_NAME, data })
  await page.reload()
}

/** Resolves once a service worker is active and controls the page (precache is complete by then). */
export async function waitForServiceWorker(page: Page) {
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready
  })
  const controlled = () => navigator.serviceWorker.controller !== null
  try {
    await page.waitForFunction(controlled, undefined, { timeout: 5_000 })
  } catch {
    // A page that was (re)loaded while the worker was still installing can miss
    // clients.claim(); the next navigation is always controlled.
    await page.reload()
    await page.waitForFunction(controlled)
  }
}

/** Navigates via the app's own menu (the desktop nav is hidden on phones behind a toggle). */
export async function navigateTo(page: Page, linkName: string) {
  const toggle = page.getByRole('button', { name: 'Toggle navigation menu' })
  if (await toggle.isVisible()) await toggle.click()
  await page.getByRole('navigation').getByRole('link', { name: linkName, exact: true }).click()
}

// --- Overall CGPA page -----------------------------------------------------------

/** Big CGPA number on the Overall CGPA page. */
export function cgpaValue(page: Page): Locator {
  return page.locator('p.text-5xl')
}

/** Types a GPA into a semester box and commits it (the app saves on `change`). */
export async function enterSemesterGPA(page: Page, semester: number, gpa: string) {
  const input = page.locator(`#gpa-${semester}`)
  await input.fill(gpa)
  await input.blur()
}

/** The card for one semester on the Overall CGPA page. */
export function semesterCard(page: Page, semester: number): Locator {
  return page.locator('div.border.rounded-lg').filter({ has: page.locator(`#gpa-${semester}`) })
}

// --- Semester GPA page -----------------------------------------------------------

export async function chooseSemester(page: Page, semester: number) {
  await page.locator('#semester-select').selectOption(String(semester))
}

/** Big GPA number on the Semester GPA page. */
export function semesterGpaValue(page: Page): Locator {
  return page.locator('p.text-4xl')
}
