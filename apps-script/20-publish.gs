/**
 * 20-publish.gs
 * The Timeline menu: Preview, Validate, Publish, Status.
 * Adapted from LJF's public-meeting-directory pipeline.
 *
 * PREVIEW opens a browser tab rendering the Sheet's current, unpublished rows
 * with the very renderer the Dispatches post runs: doGet() fetches
 * web/timeline.html from the GitHub repo and injects the fresh bundle inline.
 * Refreshing the tab re-reads the Sheet. Needs a one-time web-app deployment
 * (see apps-script/README.md).
 *
 * PUBLISH commits data/timeline.json and data/timeline.csv to the repo. The
 * Dispatches post fetches the JSON when a reader opens it, so the post itself
 * never needs editing after the first paste.
 *
 * Script Properties (Project Settings > Script Properties):
 *   GITHUB_TOKEN    — fine-grained PAT, Contents: read and write on the one repo
 *   GITHUB_REPO     — "owner/name"
 *   GITHUB_BRANCH   — optional, default "main"
 *   GITHUB_DATA_DIR — optional, default "data"
 *   WEB_APP_URL     — the preview web app's URL (Deploy > Manage deployments)
 *   SUGGEST_URL     — optional: the same mailto:/form link set on the Ghost
 *                     card's data-suggest, so the preview shows those links.
 *                     Script Properties are private; this never reaches GitHub.
 */

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('Timeline')
    .addItem('Preview timeline', 'previewTimeline')
    .addItem('Validate', 'validateTimeline')
    .addSeparator()
    .addItem('Publish to website', 'publishToWebsite')
    .addItem('Show publish status', 'showPublishStatus')
    .addToUi();
}

function getConfig() {
  var props = PropertiesService.getScriptProperties();
  var dir = (props.getProperty('GITHUB_DATA_DIR') || 'data').replace(/^\/+|\/+$/g, '');
  return {
    token: props.getProperty('GITHUB_TOKEN'),
    repo: props.getProperty('GITHUB_REPO'),
    branch: props.getProperty('GITHUB_BRANCH') || 'main',
    jsonPath: dir + '/timeline.json',
    csvPath: dir + '/timeline.csv'
  };
}

function rawUrl(cfg, path) {
  return 'https://raw.githubusercontent.com/' + cfg.repo + '/' + cfg.branch + '/' + path;
}

function htmlEscape(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/** Web-app entry point for the preview tab. Runs on every load, so refresh = re-read the Sheet. */
function doGet() {
  var html;
  try {
    html = buildPreviewHtml();
  } catch (err) {
    html = '<!DOCTYPE html><html><head><meta charset="utf-8"></head>' +
      '<body style="font-family:Georgia,serif;max-width:40rem;margin:3rem auto;padding:0 1rem">' +
      '<h2>The preview couldn’t build</h2><p>' + htmlEscape(String(err.message || err)) + '</p>' +
      '<p>Fix the issue in the Sheet or the Script Properties, then refresh this tab.</p></body></html>';
  }
  return HtmlService.createHtmlOutput(html)
    .setTitle('Preview — News demand timeline')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

function buildPreviewHtml() {
  var cfg = getConfig();
  if (!cfg.repo) throw new Error('Set the GITHUB_REPO Script Property first — the preview borrows the website’s renderer from that repo.');

  var bundle = buildBundle();
  var problems = collectValidationProblems();
  var rendererUrl = rawUrl(cfg, 'web/timeline.html');
  var res = UrlFetchApp.fetch(rendererUrl, { muteHttpExceptions: true });
  if (res.getResponseCode() !== 200) {
    throw new Error('Could not fetch the renderer (HTTP ' + res.getResponseCode() + ' for ' + rendererUrl + '). Is GITHUB_REPO right, and is the repo public?');
  }
  var suggest = htmlEscape(PropertiesService.getScriptProperties().getProperty('SUGGEST_URL') || '').replace(/"/g, '&quot;');
  var renderer = res.getContentText()
    .replace(/data-src="[^"]*"/, 'data-src="' + rawUrl(cfg, cfg.jsonPath) + '"')
    .replace(/data-suggest="[^"]*"/, 'data-suggest="' + suggest + '"');

  var note = '<div style="margin:0 0 14px;padding:8px 14px;border:2px dashed #c4c4c4;border-radius:8px;background:#f7f7f7;' +
    'color:#555;font:13px/1.4 Helvetica,Arial,sans-serif"><strong>Preview</strong> — ' + bundle.entries.length +
    ' published rows, rendered as the Dispatches post will show them. Edit the Sheet, then refresh this tab.</div>';
  var banner = problems.length ? '<details style="margin:0 0 14px;padding:10px 14px;border:2px solid #b3261e;border-radius:8px;' +
    'background:#fdefee;font:13px/1.4 Helvetica,Arial,sans-serif"><summary style="cursor:pointer;font-weight:bold">Validate found ' +
    problems.length + ' issue(s) — you can still publish, but look these over</summary><ul style="margin:8px 0 0">' +
    problems.map(function (p) { return '<li>' + htmlEscape(p) + '</li>'; }).join('') + '</ul></details>' : '';

  // Escape "<" so nothing in the data can close the script tag early.
  var dataJs = JSON.stringify(bundle).replace(/</g, '\\u003c');
  return '<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">' +
    '<base target="_blank"><style>body{margin:0;background:#fff;font-family:system-ui,-apple-system,"Segoe UI",sans-serif;color:#17191C}' +
    '.post{max-width:720px;margin:0 auto;padding:16px}</style></head><body><div class="post">' + note + banner +
    '<script>window.NDT_DATA = ' + dataJs + ';</script>' + renderer + '</div></body></html>';
}

function getPreviewUrl() {
  var url = PropertiesService.getScriptProperties().getProperty('WEB_APP_URL');
  if (url) return url;
  try { return ScriptApp.getService().getUrl(); } catch (e) { return null; }
}

/** Opens the preview in a new tab via a one-click launcher (a real click avoids popup blockers). */
function previewTimeline() {
  var ui = SpreadsheetApp.getUi();
  var url = getPreviewUrl();
  if (!url) {
    ui.alert('Preview isn’t set up yet',
      'Deploy > New deployment > Web app (Execute as: Me; Who has access: Anyone with a Google account), ' +
      'then copy the web app URL into a Script Property named WEB_APP_URL. Details: apps-script/README.md.',
      ui.ButtonSet.OK);
    return;
  }
  var html = '<div style="font:13px/1.45 Helvetica,Arial,sans-serif;color:#333;padding:4px 6px">' +
    '<p style="margin:0 0 14px">The preview opens in a new tab and shows the Sheet’s current rows exactly as the post will.</p>' +
    '<p style="text-align:center;margin:0 0 12px"><a href="' + htmlEscape(url) + '" target="_blank" rel="noopener" ' +
    'onclick="setTimeout(function(){google.script.host.close()},400)" style="display:inline-block;background:#17191C;color:#fff;' +
    'font-weight:bold;text-decoration:none;padding:10px 22px;border-radius:6px">Open preview</a></p>' +
    '<p style="margin:0;color:#777">Keep that tab open — after more edits, just refresh it.</p></div>';
  ui.showModalDialog(HtmlService.createHtmlOutput(html).setWidth(420).setHeight(160), 'Preview timeline');
}

function publishToWebsite() {
  var ui = SpreadsheetApp.getUi();
  var cfg = getConfig();
  if (!cfg.token || !cfg.repo) {
    ui.alert('Publishing isn’t set up yet', 'Set the GITHUB_TOKEN and GITHUB_REPO Script Properties (see apps-script/README.md). Nothing was changed.', ui.ButtonSet.OK);
    return;
  }
  var problems = collectValidationProblems();
  if (problems.length) {
    var go = ui.alert('Found ' + problems.length + ' issue(s)', problems.slice(0, 8).join('\n') +
      (problems.length > 8 ? '\n…and more (Timeline > Validate for the full list).' : '') + '\n\nPublish anyway?', ui.ButtonSet.YES_NO);
    if (go !== ui.Button.YES) return;
  }
  var bundle = buildBundle();
  if (!bundle.entries.length) {
    ui.alert('Nothing to publish', 'No rows have Publish = Yes, so the timeline would be empty. Nothing was changed.', ui.ButtonSet.OK);
    return;
  }
  if (ui.alert('Publish to website', 'Publish ' + bundle.entries.length + ' entries to the Dispatches timeline?', ui.ButtonSet.YES_NO) !== ui.Button.YES) return;

  try {
    var msg = 'Publish timeline (' + bundle.entries.length + ' entries) from Google Sheet';
    pushFile(cfg, cfg.jsonPath, JSON.stringify(bundle, null, 2), msg);
    pushFile(cfg, cfg.csvPath, csvFromBundle(bundle), msg);
    var props = PropertiesService.getScriptProperties();
    props.setProperty('LAST_PUBLISH', new Date().toString());
    props.setProperty('LAST_COUNT', String(bundle.entries.length));
    ui.alert('Published', bundle.entries.length + ' entries are on their way.' +
      '\n\nReaders see the update within about five minutes (GitHub caches the file). Data file:\n' + rawUrl(cfg, cfg.jsonPath), ui.ButtonSet.OK);
  } catch (err) {
    ui.alert('Could not publish — fix this first', String(err.message || err), ui.ButtonSet.OK);
  }
}

function showPublishStatus() {
  var props = PropertiesService.getScriptProperties();
  var cfg = getConfig();
  var last = props.getProperty('LAST_PUBLISH');
  var msg = last ? 'Last published: ' + last + ' (' + (props.getProperty('LAST_COUNT') || '?') + ' entries)' : 'Never published yet.';
  msg += '\n\nSetup: ' + (cfg.token && cfg.repo ? 'ready — ' + cfg.repo + ' @ ' + cfg.branch : 'NOT configured (see apps-script/README.md)');
  msg += '\nData: ' + (cfg.repo ? rawUrl(cfg, cfg.jsonPath) : '—');
  msg += '\nPreview: ' + (getPreviewUrl() || 'not deployed yet');
  SpreadsheetApp.getUi().alert('Publish status', msg, SpreadsheetApp.getUi().ButtonSet.OK);
}

/**
 * Create or update one file through GitHub's contents API. Returns false when
 * the content was already identical (no commit made).
 */
function pushFile(cfg, path, text, message) {
  var api = 'https://api.github.com/repos/' + cfg.repo + '/contents/' + path;
  var headers = { Authorization: 'Bearer ' + cfg.token, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' };
  var content = Utilities.base64Encode(text, Utilities.Charset.UTF_8);

  var sha = null;
  var res = UrlFetchApp.fetch(api + '?ref=' + encodeURIComponent(cfg.branch), { headers: headers, muteHttpExceptions: true });
  if (res.getResponseCode() === 200) {
    var cur = JSON.parse(res.getContentText());
    sha = cur.sha;
    if (cur.content && cur.content.replace(/\s/g, '') === content) return false;
  } else if (res.getResponseCode() !== 404) {
    throw new Error('GitHub check failed for ' + path + ' (HTTP ' + res.getResponseCode() + '). Is GITHUB_REPO right, and does the token have Contents access? ' + res.getContentText().slice(0, 200));
  }
  var body = { message: message, content: content, branch: cfg.branch };
  if (sha) body.sha = sha;
  res = UrlFetchApp.fetch(api, { method: 'put', contentType: 'application/json', headers: headers, payload: JSON.stringify(body), muteHttpExceptions: true });
  var code = res.getResponseCode();
  if (code !== 200 && code !== 201) throw new Error('GitHub publish failed for ' + path + ' (HTTP ' + code + '): ' + res.getContentText().slice(0, 200));
  return true;
}
