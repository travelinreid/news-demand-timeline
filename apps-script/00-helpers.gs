/**
 * 00-helpers.gs
 * Small, pure helpers shared by the bundler (10-bundle.gs) and the validator
 * (30-validate.gs). Nothing here touches SpreadsheetApp, so the local build
 * (scripts/build-local.mjs) runs these exact functions against the .xlsx.
 */

var TAB = { entries: 'Entries', lanes: 'Lanes', eras: 'Eras', settings: 'Settings' };

/** Column headers the Entries tab must have. Columns are found by header text, so they can be reordered. */
var ENTRY_COLUMNS = {
  id: 'ID',
  publish: 'Publish',
  year: 'Year',
  date: 'Date shown',
  detail: 'Date detail',
  title: 'Headline',
  lanes: 'Lanes',
  scope: 'Scope',
  type: 'Type',
  confidence: 'Confidence',
  how: 'How it may have changed demand',
  caseFor: 'Who makes the case',
  counter: 'Counterargument',
  question: 'Open question',
  source: 'Source',
  sourceUrl: 'Source link',
  checking: 'Still checking?'
  // "Private notes (never published)" is deliberately absent: the bundler never reads it.
};
var REQUIRED_COLUMNS = ['id', 'publish', 'year', 'title', 'lanes', 'confidence', 'how'];

var CONFIDENCE = { 'well documented': 'well-documented', 'debated': 'debated', 'contested': 'contested', 'idea': 'idea' };
var LOCAL_SCOPES = { 'michigan': true, 'kalamazoo': true };

function clean(v) {
  if (v === null || v === undefined) return '';
  return String(v).replace(/ /g, ' ').split('\n').map(function (line) {
    return line.replace(/[ \t]+/g, ' ').trim();
  }).filter(function (line) { return line.length > 0; }).join('\n').trim();
}

/** Yes/No cells: true, "Yes", "y", "TRUE", 1 → true. Blank → fallback. */
function yes(v, fallback) {
  if (v === true) return true;
  if (v === false) return false;
  var t = clean(v).toLowerCase();
  if (!t) return !!fallback;
  return /^(y|yes|true|1|on|x)$/.test(t);
}

function slug(s) {
  return clean(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

/** Year cells may arrive as numbers or text ("1835"). Returns an integer or NaN. */
function toYear(v) {
  if (typeof v === 'number') return Math.round(v);
  var m = clean(v).match(/^-?\d{1,4}$/);
  return m ? parseInt(m[0], 10) : NaN;
}

/** "Bundle + Civic", "Bundle, Civic", "Bundle; Civic" → ["Bundle", "Civic"] */
function splitLanes(v) {
  return clean(v).split(/\s*[+,;]\s*/).map(clean).filter(Boolean);
}

/**
 * Locate the header row (within the first 5 rows) by a header cell's text and
 * map each wanted column name to its 0-based index. Missing columns map to -1.
 */
function mapHeader(grid, wanted, anchor) {
  var limit = Math.min(5, grid.length);
  for (var r = 0; r < limit; r++) {
    var row = grid[r].map(function (c) { return clean(c).toLowerCase(); });
    if (row.indexOf(anchor.toLowerCase()) < 0) continue;
    var cols = {};
    Object.keys(wanted).forEach(function (k) { cols[k] = row.indexOf(wanted[k].toLowerCase()); });
    return { row: r, cols: cols };
  }
  return null;
}

function cell(row, idx) {
  return idx >= 0 && idx < row.length ? row[idx] : '';
}

function rowIsBlank(row) {
  return !row.some(function (v) { return clean(v) !== ''; });
}
