// @vitest-environment node
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
// workbox-build is what vite-plugin-pwa uses to build the precache list (installed with it)
import { getManifest } from 'workbox-build'
import { precacheGlobIgnores, precacheGlobPatterns } from '../../precache.config'

// A dist/ folder with the kinds of files the real build produces, plus the thesis
// site (from public/thesis/ when it is deployed) and the downloads in public/
const FILES = [
  'index.html',
  'assets/index-abc123.js',
  'assets/index-abc123.css',
  'manifest.webmanifest',
  'logo.png',
  'thesis/index.html',
  'thesis/thesis.pdf',
  'thesis/presentation/index.html',
  'thesis/presentation/deck.js',
  'thesis/presentation/deck.css',
  'FCUB CGPA.apk',
  'FCUB CGPA - Google Play package.zip',
  '.well-known/assetlinks.json',
  '.well-known/security.html',
]

let dist: string
beforeAll(() => {
  dist = mkdtempSync(path.join(tmpdir(), 'fcub-precache-'))
  for (const file of FILES) {
    mkdirSync(path.dirname(path.join(dist, file)), { recursive: true })
    writeFileSync(path.join(dist, file), `content of ${file}`)
  }
})
afterAll(() => rmSync(dist, { recursive: true, force: true }))

async function precachedUrls(options: { globPatterns?: string[]; globIgnores?: string[] }) {
  const { manifestEntries } = await getManifest({ globDirectory: dist, ...options })
  return (manifestEntries ?? []).map(e => e.url).sort()
}

describe('service worker precache list', () => {
  it('contains the app shell and nothing from /thesis, /.well-known or the downloads', async () => {
    const urls = await precachedUrls({ globPatterns: precacheGlobPatterns, globIgnores: precacheGlobIgnores })
    expect(urls).toEqual(['assets/index-abc123.css', 'assets/index-abc123.js', 'index.html'])
  })

  it('would pick up the thesis pages without the ignore list (the old behaviour)', async () => {
    const urls = await precachedUrls({ globPatterns: precacheGlobPatterns })
    expect(urls).toEqual(expect.arrayContaining([
      'thesis/index.html', 'thesis/presentation/index.html', 'thesis/presentation/deck.js',
    ]))
  })

  it('never includes dot folders such as /.well-known, even without the ignore list', async () => {
    const urls = await precachedUrls({ globPatterns: ['**/*'] })
    expect(urls.filter(url => url.startsWith('.well-known/'))).toEqual([])
    expect(urls).toContain('logo.png')
  })
})
