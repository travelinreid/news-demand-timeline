/**
 * 30-validate.gs
 * Catches the mistakes this sheet is prone to before they publish. Pure
 * (problemsFromGrids) so the local build can run it too.
 */

function validateTimeline() {
  var problems = collectValidationProblems();
  var ui = SpreadsheetApp.getUi();
  if (problems.length === 0) ui.alert('All good', 'No problems found. Safe to publish.', ui.ButtonSet.OK);
  else ui.alert('Found ' + problems.length + ' issue(s)', problems.join('\n'), ui.ButtonSet.OK);
}

function collectValidationProblems() {
  return problemsFromGrids(readGrids());
}

function problemsFromGrids(grids) {
  var p = [];
  if (!grids.entries) return ['Missing tab: "' + TAB.entries + '".'];
  if (!grids.lanes) return ['Missing tab: "' + TAB.lanes + '".'];

  var laneNames = {};
  try {
    parseLanes(grids.lanes).forEach(function (l) {
      laneNames[l.name.toLowerCase()] = true;
      if (!/^#[0-9a-f]{6}$/i.test(l.color)) p.push(TAB.lanes + ': "' + l.name + '" needs a color like #2B66B8.');
    });
  } catch (e) { p.push(e.message); }

  var hdr = mapHeader(grids.entries, ENTRY_COLUMNS, ENTRY_COLUMNS.id);
  if (!hdr) return p.concat(['"' + TAB.entries + '": header row with "ID" not found in the first 5 rows.']);
  REQUIRED_COLUMNS.forEach(function (k) {
    if (hdr.cols[k] < 0) p.push('"' + TAB.entries + '" is missing its "' + ENTRY_COLUMNS[k] + '" column.');
  });
  if (p.length) return p;
  var c = hdr.cols, seen = {}, published = 0;

  for (var r = hdr.row + 1; r < grids.entries.length; r++) {
    var row = grids.entries[r];
    if (rowIsBlank(row)) continue;
    var at = 'Row ' + (r + 1) + ': ';
    var raw = clean(cell(row, c.id)), id = slug(raw);
    if (!id) p.push(at + 'no ID.');
    else {
      if (raw !== id) p.push(at + 'ID "' + raw + '" should be lowercase letters, numbers and hyphens (e.g. "' + id + '").');
      if (seen[id]) p.push(at + 'ID "' + id + '" is also used on row ' + seen[id] + '.');
      seen[id] = r + 1;
    }
    var pub = clean(cell(row, c.publish));
    if (pub && !/^(yes|no|y|n|true|false)$/i.test(pub)) p.push(at + 'Publish should be Yes or No.');
    if (!yes(pub, false)) continue;
    published++;

    var year = toYear(cell(row, c.year));
    if (isNaN(year)) p.push(at + 'Year must be a number like 1987 (it drives sorting).');
    else if (year < 1500 || year > new Date().getFullYear() + 1) p.push(at + 'Year ' + year + ' looks wrong.');
    if (!clean(cell(row, c.title))) p.push(at + 'no Headline.');
    if (!clean(cell(row, c.how))) p.push(at + '"How it may have changed demand" is empty.');
    splitLanes(cell(row, c.lanes)).forEach(function (n) {
      if (!laneNames[n.toLowerCase()]) p.push(at + 'lane "' + n + '" isn’t on the Lanes tab.');
    });
    var conf = clean(cell(row, c.confidence));
    if (!CONFIDENCE[conf.toLowerCase()]) p.push(at + 'Confidence "' + conf + '" should be Well documented, Debated, Contested or Idea.');
    var url = clean(cell(row, c.sourceUrl));
    if (url && !/^https?:\/\/\S+$/i.test(url)) p.push(at + 'Source link should start with https://');
  }
  if (published === 0) p.push('No rows have Publish = Yes — publishing would empty the timeline.');

  // Everything published lands in a public GitHub repo: keep email addresses out.
  var bundle = null;
  try { bundle = bundleFromGrids(grids, new Date(0)); } catch (e) { /* reported above */ }
  if (bundle) {
    var EMAIL = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;
    bundle.entries.forEach(function (e) {
      Object.keys(e).forEach(function (k) {
        if (typeof e[k] === 'string' && EMAIL.test(e[k])) p.push('Entry "' + e.id + '": "' + k + '" contains an email address, which would be published to the public repo.');
      });
    });
    Object.keys(bundle.settings).forEach(function (k) {
      if (typeof bundle.settings[k] === 'string' && EMAIL.test(bundle.settings[k])) p.push('Settings: "' + k + '" contains an email address, which would be published to the public repo.');
    });
  }
  return p;
}
