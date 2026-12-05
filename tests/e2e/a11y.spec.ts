import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { completeOnboarding, onboardingDialog, seedDatabase } from './helpers'

// WCAG 2.0/2.1/2.2 level A and AA rules
const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22a', 'wcag22aa']
const BLOCKING = new Set(['serious', 'critical'])

const ROUTES: Array<{ path: string; heading: string; prepare?: (page: Page) => Promise<void> }> = [
  {
    path: '/',
    heading: 'Semester GPA Calculator',
    // Scan with a semester's course list and grade pickers on screen
    prepare: async page => {
      await page.locator('#semester-select').selectOption('1')
      await expect(page.locator('#grade-CSE-111')).toBeVisible()
    },
  },
  { path: '/overall-cgpa', heading: 'Overall CGPA Calculator' },
  { path: '/statistics', heading: 'GPA Statistics & Tools' },
  { path: '/data-management', heading: 'Data Management' },
  { path: '/settings', heading: 'Settings' },
  { path: '/developer', heading: 'Developer Profile' },
  { path: '/this-page-does-not-exist', heading: 'Page Not Found' },
]

async function scan(page: Page, name: string, projectName: string) {
  // Let enter transitions finish first (the course rows fade in one after another), or
  // axe measures the colour of a half-transparent row
  await page.waitForFunction(() => document.getAnimations().every(animation =>
    animation.playState !== 'running' || animation.effect?.getComputedTiming().iterations === Infinity))
  const results = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze()
  const summary = results.violations.map(v => ({
    id: v.id,
    impact: v.impact,
    nodes: v.nodes.length,
    help: v.help,
    targets: v.nodes.map(n => ({
      target: n.target.join(' '),
      html: n.html.slice(0, 160),
      // For color-contrast: fgColor, bgColor, contrastRatio, expectedContrastRatio, fontSize
      data: n.any[0]?.data ?? null,
    })),
  }))
  const dir = path.join(process.cwd(), 'test-results', 'a11y-report')
  await mkdir(dir, { recursive: true })
  await writeFile(
    path.join(dir, `${projectName}-${name.replace(/[^a-z0-9]+/gi, '_')}.json`),
    JSON.stringify({ page: name, project: projectName, violations: summary }, null, 2),
  )
  return summary
}

for (const route of ROUTES) {
  test(`a11y: ${route.path} has no serious or critical WCAG A/AA violations`, async ({ page }, testInfo) => {
    await completeOnboarding(page)
    // Some saved data so the statistics, trend and grade views are rendered too
    await seedDatabase(page, {
      grades: { 'CSE-111': 'A+', 'EEE-111': 'A', 'PHY-111': 'B+', 'MATH-111': 'C', 'GED-111': 'F' },
      gpas: { 1: 3.6, 2: 3.1, 3: 2.4, 4: 1.8 },
    })
    await page.goto(route.path)
    await expect(page.getByRole('heading', { name: route.heading })).toBeVisible()
    await route.prepare?.(page)

    const violations = await scan(page, route.path, testInfo.project.name)
    const blocking = violations.filter(v => BLOCKING.has(v.impact ?? ''))
    expect(blocking, JSON.stringify(blocking, null, 2)).toEqual([])
  })
}

test('a11y: first-run onboarding dialog has no serious or critical WCAG A/AA violations', async ({ page }, testInfo) => {
  await page.goto('/')
  await expect(onboardingDialog(page)).toBeVisible()
  const violations = await scan(page, 'onboarding-dialog', testInfo.project.name)
  const blocking = violations.filter(v => BLOCKING.has(v.impact ?? ''))
  expect(blocking, JSON.stringify(blocking, null, 2)).toEqual([])
})
