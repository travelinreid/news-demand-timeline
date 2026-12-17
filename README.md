# News demand timeline

An interactive timeline of policies, market shocks and civic changes that may
have shifted demand for news, published on
[Dispatches](https://dispatches.travelinreid.com). It is a living document:
entries are edited in a Google Sheet and published from a menu in that Sheet.

```
Google Sheet ──"Timeline > Publish"──▶ data/timeline.json ──▶ fetched and rendered by
 (Reid edits)    (bound Apps Script)    data/timeline.csv      web/timeline.html, pasted
                                        (this repo, public)    once into a Ghost HTML card
```

The Sheet is the source of truth. Nobody edits the post to update the
timeline; the post is a view of the Sheet. `News Demand Timeline.xlsx` is the
starting snapshot to upload to Drive, and after that a development copy only.
This repo is public, so the snapshot's *Private notes* column is kept empty
(a test enforces it); private notes live only in the Google Sheet.

The pattern follows LJF's `public-meeting-directory`: an Apps Script menu with
Preview → Validate → Publish, and Publish commits the data straight to GitHub
through the contents API. No GitHub Actions are involved.

## Folder guide

| Path | What it is |
|---|---|
| `apps-script/` | The four `.gs` files to paste into the Sheet's Apps Script editor, plus the setup guide |
| `web/timeline.html` | The self-contained embed for the Ghost HTML card |
| `web/preview/` | Local harness: the embed inside a stand-in Dispatches post |
| `data/` | Published `timeline.json` and `timeline.csv` (written by the Sheet; locally by `npm run build`) |
| `scripts/` | Local build: runs the Sheet's own `.gs` bundler and validator against the `.xlsx` |
| `tests/` | `npm test` — bundler and validator tests against the `.xlsx` |

## Local development

```bash
npm install
npm run build      # .xlsx → data/timeline.json + .csv, with validation
npm test
npm run preview    # then open http://localhost:8318/web/preview/ (centered column)
                   # or /web/preview/sidebar.html (sidebar layout, like Dispatches)
```

## Setup checklist (one time)

1. **This repo on GitHub, public.** The post and the Sheet's preview read
   `web/timeline.html` and `data/timeline.json` from `raw.githubusercontent.com`.
2. **The Sheet.** Upload the `.xlsx` to Drive as a Google Sheet, then follow
   `apps-script/README.md` (script files, Script Properties, the preview web app).
   The token is a fine-grained PAT with Contents read/write on this repo only.
3. **The post.** In Dispatches, add an HTML card and paste in all of
   `web/timeline.html`, with its `data-src` set to
   `https://raw.githubusercontent.com/OWNER/REPO/main/data/timeline.json`,
   and its `data-suggest` set to the contact link for “Suggest an entry” and
   “Tell me” (a `mailto:` address or a form URL). The contact link lives only
   in the post, never in this public repo or the published data; Validate
   flags any email address typed into a published cell.
   Set that card to show on the web only, and add a second, email-only card
   that links to the post: scripts don't run in newsletters, so the timeline
   card would arrive empty.

After that the loop is: edit the Sheet → **Timeline > Preview timeline** →
**Publish to website**. Readers see changes within about five minutes.

## The embed

`web/timeline.html` has no dependencies and scopes all its CSS under `#ndt`.
It inherits the theme's fonts (`--gh-font-heading` / `--gh-font-body` when the
Ghost theme sets them, otherwise whatever the post uses). Its root carries
Ghost's `kg-width-wide` class, so the theme decides how wide it runs, the same
as a wide image card; on phones it runs edge to edge. It picks its layout from
the width the theme actually gives it, not the window's:

- **Phone:** lane chips and an overview strip stay pinned while you scroll;
  entries expand in place; rails down the left show each entry's lanes; a
  marker on the strip tracks your position.
- **Desktop:** clickable overview strip, search box, a scrolling list beside a
  detail pane.

Entries link as `#ndt-<id>`. If the Dispatches theme has a sticky header, set
`--ndt-sticky-top` on `#ndt` to its height so the pinned bar sits below it.

A renderer change ships in two moves: push to GitHub (the Sheet's preview
picks it up at once) and re-paste into the Ghost card.
