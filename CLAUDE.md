# CLAUDE.md

Guidance for Claude Code in this repository.

## What this is

A Sheet-driven interactive timeline of news-demand inflection points (Reid
Williams's Knight-Wallace research on a demand-side theory of local
journalism), embedded in a post on Dispatches, his Ghost blog. See README.md
for the pipeline.

**The live Google Sheet is the source of truth.** `News Demand Timeline.xlsx`
is a snapshot for development. Never "fix" entry content here; corrections
belong in the Sheet.

## Rules that matter

- `apps-script/00-helpers.gs`, `10-bundle.gs` and `30-validate.gs` must stay
  pure (no SpreadsheetApp outside `readGrids()`): `scripts/load-apps-script.mjs`
  runs them in Node against the `.xlsx`, so the local build and tests use the
  Sheet's real code. Only `20-publish.gs` talks to Google and GitHub.
- The JSON shape is documented at the top of `10-bundle.gs`. Change the
  bundler and `web/timeline.html` together, and keep `tests/` passing.
- The **Private notes** column must never reach `timeline.json` or
  `timeline.csv`. The bundler reads columns by header name and simply has no
  mapping for it; keep it that way. A test guards this.
  The repo is public: the committed `.xlsx` keeps that column empty (tested).
- `web/timeline.html` is pasted into a Ghost HTML card: no external scripts,
  fonts or stylesheets; all CSS scoped under `#ndt`; it must work both from
  `data-src` (the post) and from `window.NDT_DATA` (the Sheet's preview).
- Entry IDs are public link anchors (`#ndt-<id>`); never rename them in bulk.
- Never size or position the root from the viewport: Dispatches uses a theme
  with sidebars, so the text column is not centered in the window. The root
  carries `kg-width-wide` and the theme places it; layout mode follows the
  root's own width. Only phones (< 600px) break out to full width.
- Colors follow the page: the card is transparent and its panels, lines and
  hover states are translucent ink, so the page color shows through.
  `--ndt-bg` (the script's best guess at the page color) is only for spots
  that must be opaque: the pinned bar on phones, hollow dots, sticky era
  headers. Light text around the card means a dark page: `.is-dark` swaps in
  light ink and white tints, and lane colors are lifted 40% toward white.
  It re-checks when the theme's light/dark switch flips. Every color goes
  through an `--ndt-*` token defined for both modes; no literal colors in
  component rules.
- Phone first. Check changes at 390px, and at desktop width in both harnesses
  (`web/preview/index.html` and `web/preview/sidebar.html`); keep touch
  targets at least 44px.

## Commands

```bash
npm run build    # xlsx → data/timeline.json + data/timeline.csv, prints validation problems
npm test
npm run preview  # http://localhost:8318/web/preview/
```

## Writing

Entry text is public-facing research. Say who a cited scholar is and what
field they work in; keep claims as hedged as the Confidence column says.
