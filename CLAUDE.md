# Riddlestorm

Static site (no build step, no framework, no server logic): a canvas "storm" of riddles and sayings from many cultures; lightning highlights the heaviest words. Live at https://riddlestorm.julietous.workers.dev/, listed on the portal (`../portal/site/apps.json`). README.md is the public, user-facing doc (also pushed to GitHub) and holds the version history.

## Purpose and customer needs

Draft of 30 Dec 2026, inferred from the docs; not yet confirmed by the owner or tested with users. A change should serve the goal or a need below. If it does not, say so before building it. If it touches "Not for", ask first.

- **Goal:** show which images and words cultures share, through riddles and sayings you can explore.
- **Customer:** people who love language, folklore and puzzles; second, writers and makers looking for ideas.
- **Needs:** wonder at first sight; an easy way in; sources; a reason to return.
- **Not for:** copying protected texts, or items without a source.

## Commands (run from `apps/riddlestorm`)

- `npm install` once (only Playwright + axe; the site itself has no dependencies)
- `npm run serve` – local server on http://127.0.0.1:8132 (`scripts/serve.mjs`, optional port arg)
- `npm test` – all Playwright projects; `npm run test:data` (dataset only, no browser), `npm run test:ui` (desktop Chrome + Pixel 7)
- Single test: `npx playwright test tests/ui/storm.spec.ts -g "drawer"`
- Banner: `node scripts/og.mjs site/og-YYYYMMDD.jpg` (needs the site running; renders 1200×630 from the live page)
- Deploy: `npx wrangler deploy` from this folder (publishes only `./site`, see `wrangler.jsonc`)

Test output (results, HTML report) goes to `%TEMP%/riddlestorm-playwright`, not the repo. Playwright starts its own server on 8132, so stop `npm run serve` first (`reuseExistingServer: false`).

## Architecture

- `site/data.js` – all content as `window.RS_DATA`: words/meanings (id, emoji symbol, optional traditional sign, associations, opportunities, links), riddles, sayings, language cards. Riddles/sayings are tagged with meaning ids. Add content here, not in code.
- `site/engine.js` – all analysis as pure functions on `window.RS_ENGINE` (ties, bridges, fronts, threads, bootstrap ranks, unwritten pairs, trial choices). No DOM; tested in Node.
- `site/observatory.js`, `trial.js`, `forge.js` – those sections. They use `window.RS` (set by `app.js`): `RS.model` is the current analysis, `RS.setState({lens, region, era, kind, device, weights})` changes it, `RS.onChange(fn)` redraws. Never cache `RS.model`. Script order in `index.html` matters.
- localStorage: `riddlestorm.own` (forge texts), `riddlestorm.codex` (trial). Visitor text always goes through `esc()`.
- `site/app.js` – the core and the storm: intro animation, storm canvas (text/emoji/glows cached as small offscreen images for speed), lightning strike timer, hover/pin riddle tooltip, mind-map drawer, word atlas with search, language cards with fold-out. Word weight = `uses + 2 × cultures + ½ × links`, scaled to 100; 32 heaviest words shown (20 on phones).
- `site/index.html`, `style.css`, `favicon.svg` (+ `apple-touch-icon.png`, same drawing at 180 px), `404.html`, `_headers`, `og-*.jpg` banner. `<main id="main">` holds the storm and all sections. Small text over the storm uses `--soft`, elsewhere `--muted`.
- Scripts are loaded as `data.js?v=N` / `app.js?v=N` – bump the query version in `index.html` when changing them (cache busting).

## Tests

- `tests/data/data.spec.ts` – dataset invariants: minimum sizes (80+ words, 120+ riddles, 220+ sayings), every meaning id exists, no duplicates, each word has its own symbol, 4 associations, 3 opportunities and ≥2 uses, RTL originals (Arabic/Persian/Hebrew) marked `dir`. Keep these passing when editing data.
- `tests/ui/page.spec.ts` – head tags, skip link, 404 page, headers file, "More apps", axe with best practices.
- `tests/data/engine.spec.ts` – the engine and the data layers; `tests/ui/depth.spec.ts` – lenses, tuning, observatory, trial, forge.
- Parts can run side by side: set `PORT` (e.g. 8142) for each extra run.
- `tests/ui/storm.spec.ts` – intro, storm, drawer, atlas, language cards, layout, axe scans, frame cost < 4 ms. Tests tagged `@mobile` also run on Pixel 7. Google Fonts are blocked so tests never need the network. Tests read the intro length from the page and wait for DOMContentLoaded; workers capped at 3 because the animated canvas is CPU-heavy.

## Conventions

- Keep it a plain static site: vanilla JS, no bundler, no new runtime dependencies.
- Accessibility matters (axe scans run): keyboard focus on drawer links, Escape closes, `lang`/`dir` on non-Latin text, honour `prefers-reduced-motion`.
- Mobile: ≥44px touch targets and 16px inputs at ≤720px, safe-area padding, no horizontal scroll.
- On a release: update README "Versions" and test count, re-render the banner if visuals changed (update `og:image`/`twitter:image` in `index.html`), update the portal entry.
- Riddle/saying texts are short retellings with a source named per item; never paste copyrighted texts verbatim.
- The symbol fonts are loaded with only the signs used in data.js (`text=` in `index.html`, twice). A new `sign` must be added there too; `npm run test:data` checks it.
