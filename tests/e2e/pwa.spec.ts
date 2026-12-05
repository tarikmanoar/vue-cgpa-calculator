import { mkdir, rm, rmdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { expect, test } from '@playwright/test'
import { cgpaValue, completeOnboarding, navigateTo, seedDatabase, waitForServiceWorker } from './helpers'

test('deep link to /statistics loads and survives a reload', async ({ page }) => {
  await completeOnboarding(page)
  const response = await page.goto('/statistics')
  expect(response?.status()).toBe(200)
  await expect(page.getByRole('heading', { name: 'GPA Statistics & Tools' })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('heading', { name: 'GPA Statistics & Tools' })).toBeVisible()
})

test('the app reloads offline on the home page and on deep links once the service worker is active', async ({ page, context }) => {
  await completeOnboarding(page)
  await seedDatabase(page, { gpas: { 1: 3.5, 2: 3.0 } })
  await waitForServiceWorker(page)

  await context.setOffline(true)

  const home = await page.reload()
  expect(home?.fromServiceWorker()).toBe(true)
  await expect(page.getByRole('heading', { name: 'Semester GPA Calculator' })).toBeVisible()

  // Deep links are answered with the precached app shell by the navigation route
  const stats = await page.goto('/statistics')
  expect(stats?.fromServiceWorker()).toBe(true)
  await expect(page.getByRole('heading', { name: 'GPA Statistics & Tools' })).toBeVisible()

  const overall = await page.goto('/overall-cgpa')
  expect(overall?.fromServiceWorker()).toBe(true)
  // (3.5 x 20.5 + 3.0 x 23.5) / 44 = 3.233 -> 3.23, read from IndexedDB while offline
  await expect(cgpaValue(page)).toHaveText('3.23')

  await page.reload()
  await expect(cgpaValue(page)).toHaveText('3.23')
})

test('the offline notice does not cover the navigation', async ({ page, context }) => {
  await completeOnboarding(page)
  // Pages are loaded on demand: they are available offline once the service worker has cached them
  await waitForServiceWorker(page)
  await context.setOffline(true)
  await expect(page.getByText(/offline/)).toBeVisible()

  // A click fails if another element (such as a fixed notice) is on top of the target
  await navigateTo(page, 'Statistics')
  await expect(page.getByRole('heading', { name: 'GPA Statistics & Tools' })).toBeVisible()

  // The notice is announced, and says what actually happens: data is saved on the device
  const notice = page.getByRole('status').filter({ hasText: "You're offline" })
  await expect(notice).toContainText('your data stays saved on this device')
  await context.setOffline(false)
})

test('/.well-known/assetlinks.json is served as JSON, also once the service worker is active', async ({ page }) => {
  await page.goto('/')
  await waitForServiceWorker(page)

  // A navigation, so it goes through the service worker's navigation route
  const response = await page.goto('/.well-known/assetlinks.json')
  expect(response?.status()).toBe(200)
  expect(response?.headers()['content-type']).toContain('application/json')
  const links = await response!.json()
  expect(links[0].relation).toEqual(['delegate_permission/common.handle_all_urls'])
  expect(links[0].target.package_name).toBe('app.vercel.fcub.twa')
  expect(links[0].target.sha256_cert_fingerprints).toHaveLength(1)

  // Not in the precache
  const precached = await page.evaluate(async () => {
    const names = (await caches.keys()).filter(name => name.includes('-precache-'))
    const urls: string[] = []
    for (const name of names) {
      for (const request of await (await caches.open(name)).keys()) urls.push(new URL(request.url).pathname)
    }
    return urls
  })
  expect(precached).toContain('/index.html')
  expect(precached.filter(url => url.startsWith('/.well-known/'))).toEqual([])
})

test('thesis pages are cached network-first in their own cache and open offline', async ({ page, context }, testInfo) => {
  // A throw-away page under /thesis/ (the real thesis files are not part of this repo's tests)
  const slug = `__e2e-${testInfo.project.name}`
  const dir = path.join(process.cwd(), 'dist', 'thesis', slug)
  const url = `/thesis/${slug}/`
  await mkdir(dir, { recursive: true })
  await writeFile(path.join(dir, 'index.html'),
    '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Thesis fixture</title></head>' +
    '<body><h1>Thesis fixture</h1></body></html>')
  try {
    await page.goto('/')
    await waitForServiceWorker(page)

    await page.goto(url)
    await expect(page.getByRole('heading', { name: 'Thesis fixture' })).toBeVisible()
    const cached = await page.evaluate(async (u) => {
      const cache = await caches.open('thesis-deck')
      return (await cache.match(u)) !== undefined
    }, url)
    expect(cached).toBe(true)

    await context.setOffline(true)
    const offline = await page.reload()
    expect(offline?.fromServiceWorker()).toBe(true)
    // The thesis page itself, not the app shell
    await expect(page.getByRole('heading', { name: 'Thesis fixture' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Semester GPA Calculator' })).toHaveCount(0)
  } finally {
    await rm(dir, { recursive: true, force: true })
    // Remove dist/thesis too if the fixture was the only thing in it (fails harmlessly otherwise)
    await rmdir(path.dirname(dir)).catch(() => {})
  }
})
