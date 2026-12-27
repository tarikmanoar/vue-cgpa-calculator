# Thesis site (not deployed)

The online thesis, its PDFs and the slide deck for `/thesis/` and `/thesis/presentation/`.
They are generated outside this repo (thesis-src, `build/publish.mjs`) and kept here,
outside `public/`, so the build leaves them out and fcub.vercel.app/thesis answers 404.

- View locally: `npm run dev`, then open `/thesis/` or `/thesis/presentation/` on the dev server.
- Publish again: `git mv thesis public/thesis`, commit and push to `main`. `vercel.json`,
  `src/sw.ts`, `precache.config.ts` and `src/style.css` already handle `/thesis`.
