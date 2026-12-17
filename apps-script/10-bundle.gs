/**
 * 10-bundle.gs
 * Turns the Sheet's tabs into data/timeline.json (and a public CSV).
 *
 * readGrids() is the only function here that touches SpreadsheetApp. Everything
 * else works on plain 2-D arrays, which is what lets scripts/build-local.mjs run
 * this same file against the .xlsx — so the local preview can never drift from
 * what the Sheet publishes. If you change the JSON shape, change
 * web/timeline.html with it.
 *
 * Shape:
 * { schema: 1, generated: ISO date,
 *   settings: { showCsv, compressBefore, gapYears, keyIntro },
 *   (The suggest/contact link is set on the Ghost card, not here, so no
 *   address ever enters the public repo.)
 *   lanes:   [{ id, name, color, def }],
 *   eras:    [{ start, label }],
 *   entries: [{ id, year, date, detail, title, lanes: [laneId], scope, local, type,
 *               confidence, how, case, counter, question, source, sourceUrl, checking }] }
 */

function readGrids() {
  var ss = SpreadsheetApp.getActive();
  var grids = {};
  Object.keys(TAB).forEach(function (k) {
    var sh = ss.getSheetByName(TAB[k]);
    grids[k] = sh ? sh.getDataRange().getValues() : null;
  });
  return grids;
}

function buildBundle() {
  return bundleFromGrids(readGrids(), new Date());
}

function bundleFromGrids(grids, now) {
  if (!grids.entries) throw new Error('Missing tab: "' + TAB.entries + '". Has it been renamed?');
  if (!grids.lanes) throw new Error('Missing tab: "' + TAB.lanes + '". Has it been renamed?');

  var lanes = parseLanes(grids.lanes);
  var laneByName = {};
  lanes.forEach(function (l) { laneByName[l.name.toLowerCase()] = l.id; });

  var hdr = mapHeader(grids.entries, ENTRY_COLUMNS, ENTRY_COLUMNS.id);
  if (!hdr) throw new Error('Could not find the header row (a cell reading "ID") in the first 5 rows of "' + TAB.entries + '".');
  REQUIRED_COLUMNS.forEach(function (k) {
    if (hdr.cols[k] < 0) throw new Error('"' + TAB.entries + '" is missing its "' + ENTRY_COLUMNS[k] + '" column.');
  });
  var c = hdr.cols;

  var entries = [];
  for (var r = hdr.row + 1; r < grids.entries.length; r++) {
    var row = grids.entries[r];
    if (rowIsBlank(row) || !yes(cell(row, c.publish), false)) continue;
    var id = slug(cell(row, c.id));
    var year = toYear(cell(row, c.year));
    var title = clean(cell(row, c.title));
    if (!id || isNaN(year) || !title) continue; // the validator reports these
    var scope = clean(cell(row, c.scope));
    entries.push({
      id: id,
      year: year,
      date: clean(cell(row, c.date)) || String(year),
      detail: clean(cell(row, c.detail)),
      title: title,
      lanes: splitLanes(cell(row, c.lanes)).map(function (n) { return laneByName[n.toLowerCase()]; }).filter(Boolean),
      scope: scope,
      local: !!LOCAL_SCOPES[scope.toLowerCase()],
      type: clean(cell(row, c.type)),
      confidence: CONFIDENCE[clean(cell(row, c.confidence)).toLowerCase()] || 'debated',
      how: clean(cell(row, c.how)),
      'case': clean(cell(row, c.caseFor)),
      counter: clean(cell(row, c.counter)),
      question: clean(cell(row, c.question)),
      source: clean(cell(row, c.source)),
      sourceUrl: clean(cell(row, c.sourceUrl)),
      checking: yes(cell(row, c.checking), false),
      _order: r
    });
  }
  entries.sort(function (a, b) { return a.year - b.year || a._order - b._order; });
  entries.forEach(function (e) { delete e._order; });

  return {
    schema: 1,
    generated: now.toISOString(),
    settings: parseSettings(grids.settings),
    lanes: lanes,
    eras: parseEras(grids.eras),
    entries: entries
  };
}

function parseLanes(grid) {
  var h = mapHeader(grid, { name: 'Lane', color: 'Color', def: 'What it means' }, 'Lane');
  if (!h) throw new Error('"' + TAB.lanes + '" needs a header row starting "Lane | Color | What it means".');
  var out = [];
  for (var r = h.row + 1; r < grid.length; r++) {
    var name = clean(cell(grid[r], h.cols.name));
    if (!name) continue;
    out.push({ id: slug(name), name: name, color: clean(cell(grid[r], h.cols.color)) || '#5B6168', def: clean(cell(grid[r], h.cols.def)) });
  }
  return out;
}

function parseEras(grid) {
  if (!grid) return [];
  var h = mapHeader(grid, { start: 'Starts in year', label: 'Label' }, 'Starts in year');
  if (!h) return [];
  var out = [];
  for (var r = h.row + 1; r < grid.length; r++) {
    var y = toYear(cell(grid[r], h.cols.start)), label = clean(cell(grid[r], h.cols.label));
    if (!isNaN(y) && label) out.push({ start: y, label: label });
  }
  return out.sort(function (a, b) { return a.start - b.start; });
}

var SETTING_KEYS = {
  'show csv download': 'showCsv',
  'compress years before': 'compressBefore',
  'gap marker years': 'gapYears',
  'key intro': 'keyIntro'
};

function parseSettings(grid) {
  var s = { showCsv: true, compressBefore: 1930, gapYears: 40, keyIntro: '' };
  if (!grid) return s;
  for (var r = 0; r < grid.length; r++) {
    var key = SETTING_KEYS[clean(grid[r][0]).toLowerCase()];
    if (!key) continue;
    var v = grid[r][1];
    if (key === 'showCsv') s.showCsv = yes(v, true);
    else if (key === 'compressBefore' || key === 'gapYears') { var n = toYear(v); if (!isNaN(n)) s[key] = n; }
    else s[key] = clean(v);
  }
  return s;
}

/** Public CSV: one row per published entry, no private notes. */
function csvFromBundle(bundle) {
  var laneName = {};
  bundle.lanes.forEach(function (l) { laneName[l.id] = l.name; });
  var conf = { 'well-documented': 'Well documented', debated: 'Debated', contested: 'Contested', idea: 'Idea' };
  var head = ['id', 'year', 'date', 'date_detail', 'headline', 'lanes', 'scope', 'type', 'confidence',
    'how_it_changed_demand', 'who_makes_the_case', 'counterargument', 'open_question', 'source', 'source_link', 'still_checking'];
  var lines = [head];
  bundle.entries.forEach(function (e) {
    lines.push([e.id, e.year, e.date, e.detail, e.title, e.lanes.map(function (k) { return laneName[k]; }).join(' + '),
      e.scope, e.type, conf[e.confidence], e.how, e['case'], e.counter, e.question, e.source, e.sourceUrl, e.checking ? 'yes' : 'no']);
  });
  return lines.map(function (row) {
    return row.map(function (v) {
      var t = String(v === null || v === undefined ? '' : v);
      return /[",\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t;
    }).join(',');
  }).join('\r\n') + '\r\n';
}
