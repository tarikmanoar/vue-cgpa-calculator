// Files in dist/ that the service worker must never precache (used by vite.config.ts and
// tests/unit/precache.spec.ts):
// - thesis/**: separate static site (thesis page, PDFs, slide deck); src/sw.ts caches it
//   at runtime, network-first, in its own "thesis-deck" cache. Not deployed at the moment:
//   the files are kept in thesis/ at the repo root, outside public/
// - the Android app downloads (.apk/.aab) and zip archives in public/
// - .well-known/**: assetlinks.json for the Android app (Trusted Web Activity), which
//   Android fetches from the server. workbox-build's glob already skips dot folders;
//   listed so the intent is explicit
export const precacheGlobPatterns = ['**/*.{js,css,html}']
export const precacheGlobIgnores = ['thesis/**', '**/*.{apk,aab,zip}', '.well-known/**']
