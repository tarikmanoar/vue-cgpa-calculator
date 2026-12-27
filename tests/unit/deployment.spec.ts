import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const root = path.join(__dirname, '../..')

describe('vercel.json SPA rewrite', () => {
  const config = JSON.parse(readFileSync(path.join(root, 'vercel.json'), 'utf8'))
  const rewrites: Array<{ source: string; destination: string }> = config.rewrites
  const spa = rewrites.find(r => r.destination === '/index.html')!

  // Vercel compiles `source` with path-to-regexp 6. A source of the form "/(<regex>)"
  // becomes ^\/(<regex>)[\/#\?]?$ with the "i" flag; reproduce that here.
  const match = (pathname: string) => {
    expect(spa.source.startsWith('/(') && spa.source.endsWith(')')).toBe(true)
    return new RegExp(`^\\/${spa.source.slice(1)}[\\/#\\?]?$`, 'i').test(pathname)
  }

  it('is the only rewrite', () => {
    expect(rewrites).toHaveLength(1)
  })

  it.each([
    '/', '/statistics', '/overall-cgpa', '/data-management', '/settings', '/developer',
    '/statistics/', '/no/such/route', '/thesis-notes',
  ])('sends app route %s to index.html', pathname => {
    expect(match(pathname)).toBe(true)
  })

  it.each([
    // Thesis site: public/thesis when deployed (kept outside public/ at the moment, so 404)
    '/thesis', '/thesis/', '/thesis/index.html', '/thesis/presentation/', '/thesis/presentation/slides.js',
    '/thesis/thesis.pdf',
    // Files: built assets, PWA files, downloads and Android asset links
    '/assets/index-abc123.js', '/assets/index-abc123.css', '/sw.js', '/manifest.webmanifest',
    '/icons/favicon.ico', '/FCUB%20CGPA.apk', '/.well-known/assetlinks.json', '/missing-file.png',
  ])('leaves %s alone', pathname => {
    expect(match(pathname)).toBe(false)
  })
})
