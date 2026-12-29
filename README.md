# Riddlestorm

**Live:** https://riddlestorm.julietous.workers.dev/ · part of [my web apps](https://apps.julietous.workers.dev/)

![Riddlestorm banner](site/og-20261226b.jpg)

A storm of riddles and sayings from many cultures. Lightning lights up the words they keep returning to, so you can see which words carry the most symbolic weight, and what that weight could mean for ideas and business.

- **Storm** (canvas): riddles (blue, italic) and sayings (gold) orbit the eye of the storm, with the 32 heaviest words (20 on phones). Every few seconds lightning strikes a heavy word and threads light up to every riddle that uses it. Hover a riddle to read it, click to reveal the answer, click a word for its mind map.
- **Mind map** (drawer): what the word evokes, business opportunities, linked words and the cultures that use it.
- **Word atlas**: all 80 words, ranked by `weight = uses + 2 × cultures + ½ × links` (scaled to 100), searchable by word, feeling or market. Every word has a role (hub, bridge, regional…) and a *likely rank*: where it would land if the collection had been slightly different.
- **Lenses**: the same storm coloured by front (words that travel together), sized by bridge, wired by opposites, or coloured by region.
- **Tune**: filter by region, age, kind and form, and change the formula with sliders. Storm, atlas, drawer and observatory all follow, and the link brings the exact storm back.
- **Observatory**: *threads* between two words with a text as proof for each step, *fronts*, *tensions* between opposites, *echoes* (32 thoughts found in several cultures) and *origins* (compare two regions or cultures).
- **The trial**: 15 riddles in 5 rings with lanterns, charge, hints and a choice of wind between rings. A daily storm that is the same for everyone, a codex of what you solved, and practice for what you missed.
- **The forge**: pairs of words no text has joined yet, a worksheet for them, and a form to write your own riddle. It joins your storm and counts in your atlas.
- **Symbols**: every word has a thematic emoji (hourglass for time, quill for word, hamsa for hand), tinted gold in the storm and in full colour when lightning lights it up. Where a traditional sign exists (ankh, alchemical elements, planet signs) the word's page shows it too, drawn with Google's Noto symbol fonts.
- **Five languages**: Swahili, Chinese, Russian, Arabic and Spanish riddles and sayings, in the original script, with their meanings. Each card shows four and folds out the rest.
- Opens with a short (~1.3 s) intro: riddle words spiral in, lightning, title. Skip with the button, a click or Esc. Shorter and calmer with reduced motion.

## Why it is built this way

- **All data in one file:** riddles, sayings, meanings and symbols live in `site/data.js`, so content can grow without touching the code, and the data tests can check it as a whole.
- **Canvas for the storm:** dozens of moving words, threads and glows are drawn on one canvas, with text and emoji cached as small images, so a frame stays under a few milliseconds.
- **Static site:** there is no server logic to run, so it is free to host and has no build step.

## Performance (22 Dec 2026)

Opening the page downloads about 150 KB instead of 595 KB: the symbol fonts are requested with only the signs used in `data.js` (`text=` in `index.html`), and a data test checks that none is missing. The storm no longer redraws more than about 75 times a second on fast screens.

## How the numbers are made

`site/engine.js` computes everything in the browser from `data.js`:

- **Tie** between two words: shared texts compared with what chance would give, so heavy words are not tied to everything.
- **Bridge**: betweenness (Brandes) over the strongest routes. **Fronts**: Louvain grouping. **Threads**: Dijkstra, each next route avoiding the steps of the ones before.
- **Likely rank**: the texts are drawn again at random 200 times (bootstrap); the middle 80% of the ranks is shown.
- **Unwritten pairs**: words with many strong neighbours in common and no shared text (Adamic-Adar).
- **Riddle difficulty**: form, age and how close other riddles come in meaning. Deeper rings offer more and closer wrong answers; answers that could also be right are never offered together.

Own texts, trial scores and the codex are kept in the browser (localStorage) and never sent anywhere.

## Tests

**Screen formats (16 Dec 2026, 13 tests in `tests/formats/`):** The storm, the word atlas and a word's mind map opens on the most used phones (Galaxy S24, iPhone SE, iPhone 15, Pixel 7, iPhone 15 Pro Max), tablets (iPad Mini, iPad upright and sideways) and desktop screens (1366×768 laptop, Full HD at 125% scaling, MacBook Air, Full HD, QHD). Screen by screen from top to bottom, each test checks that nothing scrolls sideways, no heading, button, link or form field is cut off at the edge, and on touch screens every button and field meets the WCAG 2.2 target size (24 px, or far enough from its neighbours). They found one problem, fixed on 16 Dec: on phones and tablets the linked words in the mind map, which you tap to jump to that word, were 17 px tall and 19 px apart; the rows are now further apart, so each stays at least 24 px from the next.

GitHub Actions (`.github/workflows/tests.yml`) runs the whole suite on every push, against a local copy of the app.

Playwright tests in TypeScript: `npm install`, then `npm test` (serves `site/` with the tiny Node server in `scripts/serve.mjs`). Google Fonts are blocked in the tests, so they never depend on the network and prove the page works with fallback fonts.

- `tests/data/`: the dataset in `site/data.js`: size (80+ words, 120+ riddles, 220+ sayings), every meaning is a known word, no duplicates, every word has its own symbol, 4 associations and 3 opportunities and is used at least twice, and Arabic, Persian and Hebrew originals are right-to-left.
- `tests/ui/`: the intro (short, Skip, reduced motion, starts at the top), the storm (drawn, heaviest words shown, lightning caption, clicking a word on the canvas, hovering and pinning a riddle, a pinned riddle closing on resize, the shade behind the intro text, frame cost under 4 ms), the mind-map drawer (symbol, sign, branches, linked words by mouse and keyboard, opaque background, Escape and focus), the word atlas (ranking, search, one-line stats), the five language cards (script, `lang` and `dir`, fold-out), the header bar below the storm, no horizontal scrolling, and axe scans. Runs on desktop Chrome and a Pixel 7.

`tests/data/engine.spec.ts` checks the engine, partly against a six-word storm worked out by hand; `tests/ui/depth.spec.ts` plays the trial from start to end and covers the lenses, tuning, observatory and forge.

100 tests; `tests/ui/page.spec.ts` checks the head tags, the skip link, the 404 page and the link to the other apps. In v3 they found three issues, all fixed: the intro animation could stop on its first frame (the frame time could be slightly before the start time, which gave a negative radius), the mind map was marked as an image although its linked words are buttons (axe `nested-interactive`), and a manual strike did not restart the timer for the next automatic one.

## Depth and turning (v7, 26 Dec 2026)

`site/sky.js` draws the lit clouds, branched lightning with sparks and the rain. Dragging sideways turns the whole storm through 360 degrees, with nearer texts larger; a struck or hovered symbol turns round once as a solid coin.

## What changed (29 Dec 2026)

The text on the first screen is larger and lighter, on a darker shade, so the drifting riddles no longer show through it. A skip link, a page of its own for unknown addresses, a home-screen icon and a link to the other apps at the end of the page.

## Structure

- `site/index.html`, `style.css`, `app.js`: the page, storm canvas, drawer and sections
- `site/404.html`, `_headers`: page for unknown addresses, response headers
- `site/engine.js`: the analysis, without any drawing
- `site/observatory.js`, `trial.js`, `forge.js`: the sections with those names
- `site/data.js`: riddles, sayings, meanings, symbols, languages, forms, ages, regions, opposites and echoes
- `scripts/og.mjs`: renders the 1200×630 share banner from the running site
- `scripts/serve.mjs`: a minimal static server for the tests
- `tests/`: the Playwright suite

All data is in `site/data.js`; add riddles or sayings there and tag them with meaning ids. Static site, no build step.

Run locally: `npm run serve` (port 8132), or `python -m http.server 8131 --directory site` (launch config "riddlestorm").
Deploy: `npx wrangler deploy` from `apps/riddlestorm`.

## Credits

Riddle and saying texts are short retellings of traditional sources (named per item in the app). Fonts: IBM Plex Sans, Spectral and Noto Sans Symbols via Google Fonts.

## Versions

- **v7** (26 Dec 2026): the storm turns all the way round when you drag it, with lit clouds, branched lightning and rain; symbols turn as solid coins.
- **v6** (23 Dec 2026): the storm gets depth. 345 texts from 63 cultures (was 132 from 25), 80 words (was 50), each text tagged with form, age and region; five lenses, filters and an adjustable formula with shareable links; the observatory, the trial and the forge; likely ranks. 92 tests (was 57). Texts checked against sources the same day, with eleven texts corrected.
- **v5** (30 Nov 2026): mobile polish. `viewport-fit=cover`, no double-tap zoom on buttons and chips, and at 720px and below 16px inputs, 44px nav links, skip button, chips and drawer close button, with safe-area padding on the header.
- **v4** (23 Nov 2026): a polish release. The intro text sits on a soft shade so drifting riddles no longer run through it; the header gets a solid bar below the storm; the atlas puts each word's stats on one line of their own; language cards show four texts with a "Show more" button (the page on a phone is about 30% shorter); the word drawer is opaque; linked words in the mind map show keyboard focus; a pinned riddle closes when the window is resized instead of floating at a stale spot. 43 Playwright tests (was 35); the tests now wait for DOMContentLoaded and read the intro length from the page, so they hold up on a busy machine.
- **v3** (17 Nov 2026): 35 Playwright tests; fixes for the intro animation, the mind map's accessibility and the strike timer.
- **v2** (17 Nov 2026): 50 words (was 25), 79 sayings (was 15) and 53 riddles from 25 cultures; an emoji symbol for every word; searchable word atlas; a 1.5 s intro (was 4 s); faster drawing (text, emoji and glows are cached as small images, so a frame costs under 1 ms of script time).
- **v1** (17 Nov 2026): first release.
