// Files in dist/ that the service worker must never precache (used by vite.config.ts and
// tests/unit/precache.spec.ts):
// - thesis/**: separate static site (thesis page, PDFs, slide deck); src/sw.ts caches it
//   at runtime, network-first, in its own "thesis-deck" cache
// - the Android app downloads (.apk/.aab) and zip archives in public/
export const precacheGlobPatterns = ['**/*.{js,css,html}']
export const precacheGlobIgnores = ['thesis/**', '**/*.{apk,aab,zip}']
