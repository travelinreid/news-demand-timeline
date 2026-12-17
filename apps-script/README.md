# Apps Script — setup

The publishing side of the timeline: a script bound to the Google Sheet that
validates the rows, previews them exactly as the Dispatches post will show
them, and publishes `data/timeline.json` (plus a public `data/timeline.csv`)
to this repo, where the post reads them.

Adapted from LJF's `public-meeting-directory` pipeline. Same menu, same
proof-then-publish loop, same GitHub contents-API commit — no GitHub Actions
involved.

## One-time setup

1. Upload `News Demand Timeline.xlsx` to Google Drive and open it as a Google
   Sheet (**File > Save as Google Sheets** if it opens in Office mode). From
   now on the Sheet is the source of truth; the `.xlsx` in the repo is only a
   development snapshot.
2. **Extensions > Apps Script**. Delete the default `Code.gs`.
3. Create four script files (**File > New > Script**) named exactly
   `00-helpers`, `10-bundle`, `20-publish`, `30-validate`, and paste in the
   matching `.gs` file from this folder.
4. Save, then reload the Sheet. A **Timeline** menu appears next to Help.
   The first click asks for authorization (read this spreadsheet, talk to
   GitHub) — expected.
5. **Script Properties** (Apps Script > Project Settings > Script Properties):
   - `GITHUB_REPO` — `owner/name` of this repo (it must be **public**: the post
     and the preview read from `raw.githubusercontent.com`).
   - `GITHUB_TOKEN` — a fine-grained personal access token whose only
     permission is **Contents: Read and write** on this one repo.
   - Optional: `GITHUB_BRANCH` (default `main`), `GITHUB_DATA_DIR` (default `data`).
   - Optional: `SUGGEST_URL` — the same contact link as the Ghost card's
     `data-suggest`, so the preview shows the suggest links. Script Properties
     are private; it never reaches GitHub.
6. **Deploy the preview page**: **Deploy > New deployment**, gear > **Web app**,
   *Execute as: Me*, *Who has access: Anyone with a Google account*. Copy the
   web app URL into a Script Property named `WEB_APP_URL`. If preview code in
   `20-publish.gs` changes later, use **Deploy > Manage deployments > ✏️ >
   Version: New version** — never a new deployment (that mints a new URL).

## Everyday use

- Edit rows on the **Entries** tab. Blue-headed columns are public; the brown
  *Private notes* column never leaves the Sheet.
- **Timeline > Preview timeline** — a browser tab rendering the current,
  unpublished rows with the live renderer, with any validation problems in a
  banner. Refresh it after edits.
- **Timeline > Validate** — duplicate or malformed IDs, non-numeric years,
  unknown lane names, bad confidence values, links without `https://`.
- **Timeline > Publish to website** — validates, confirms, commits. Readers
  see the change within about five minutes (GitHub's cache).
- **Timeline > Show publish status** — when it last ran and where it went.

## What the script depends on

- Tab names `Entries`, `Lanes`, `Eras`, `Settings` (renaming one stops the
  publish with a clear message).
- On **Entries**, columns are found by header text, so they can be reordered
  or new private columns added. Renaming a required header (ID, Publish, Year,
  Headline, Lanes, Confidence, How it may have changed demand) is reported.
- IDs are permanent: they are the `#ndt-<id>` link anchors readers share.
