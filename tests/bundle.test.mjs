import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { loadAppsScript, readWorkbookGrids } from '../scripts/load-apps-script.mjs';

const gs = loadAppsScript();
const grids = await readWorkbookGrids();
const clone = (g) => JSON.parse(JSON.stringify(g));
const NOW = new Date('2026-11-06T12:00:00Z');

test('the workbook validates cleanly', () => {
  assert.deepEqual([...gs.problemsFromGrids(grids)], []);
});

test('bundle has the expected shape and order', () => {
  const b = gs.bundleFromGrids(grids, NOW);
  assert.equal(b.schema, 1);
  assert.equal(b.generated, NOW.toISOString());
  assert.equal(b.entries.length, 51);
  assert.deepEqual([...b.lanes.map((l) => l.id)], ['bundle', 'choice', 'civic', 'public-support']);
  const years = b.entries.map((e) => e.year);
  assert.deepEqual([...years], [...years].sort((a, c) => a - c));
  const laneIds = new Set(b.lanes.map((l) => l.id));
  for (const e of b.entries) {
    assert.match(e.id, /^[a-z0-9-]+$/);
    assert.ok(e.title && e.how, e.id);
    for (const k of e.lanes) assert.ok(laneIds.has(k), `${e.id}: ${k}`);
    assert.ok(['well-documented', 'debated', 'contested', 'idea'].includes(e.confidence));
  }
  assert.equal(new Set(b.entries.map((e) => e.id)).size, b.entries.length);
});

test('private notes never reach the JSON or CSV', () => {
  const b = gs.bundleFromGrids(grids, NOW);
  const out = JSON.stringify(b) + gs.csvFromBundle(b);
  assert.ok(!/Verify |Copy in Readwise|NowKalamazoo opening/.test(out));
  assert.ok(!('notes' in b.entries[0]));
});

test('local flag follows scope', () => {
  const b = gs.bundleFromGrids(grids, NOW);
  const pmn = b.entries.find((e) => e.id === 'pmn82');
  assert.equal(pmn.local, true);
  assert.equal(pmn.checking, true);
  assert.equal(b.entries.find((e) => e.id === 'cnn').local, false);
});

test('Publish = No rows are left out', () => {
  const g = clone(grids);
  g.entries[1][1] = 'No';
  assert.equal(gs.bundleFromGrids(g, NOW).entries.length, 50);
});

test('validator catches the likely mistakes', () => {
  const g = clone(grids);
  g.entries[2][0] = g.entries[3][0];          // duplicate ID
  g.entries[4][2] = 'nineteen sixty';         // bad year
  g.entries[5][6] = 'Bundle + Civics';        // unknown lane
  g.entries[6][9] = 'Probably';               // bad confidence
  g.entries[7][15] = 'www.example.com';       // link without https
  const p = [...gs.problemsFromGrids(g)].join('\n');
  assert.match(p, /also used on row/);
  assert.match(p, /Year must be a number/);
  assert.match(p, /lane "Civics"/);
  assert.match(p, /Confidence "Probably"/);
  assert.match(p, /Source link should start/);
});

test('a renamed header column is reported, not silently dropped', () => {
  const g = clone(grids);
  g.entries[0][5] = 'Event';
  assert.match([...gs.problemsFromGrids(g)].join('\n'), /missing its "Headline" column/);
  assert.throws(() => gs.bundleFromGrids(g, NOW), /Headline/);
});

test('CSV quotes commas and quotes', () => {
  const csv = gs.csvFromBundle(gs.bundleFromGrids(grids, NOW));
  const lines = csv.trim().split('\r\n');
  assert.equal(lines[0].split(',').length, 16);
  assert.match(csv, /"[^"]*,[^"]*"/);
});

test('the committed .xlsx snapshot carries no private notes (the repo is public)', async () => {
  const { default: readXlsxFile } = await import('read-excel-file/node');
  const rows = await readXlsxFile(fileURLToPath(new URL('../News Demand Timeline.xlsx', import.meta.url)), { sheet: 'Entries' });
  const col = rows[0].findIndex((h) => /^private notes/i.test(String(h || '')));
  assert.ok(col >= 0, 'Private notes column exists');
  assert.deepEqual(rows.slice(1).map((r) => r[col]).filter((v) => v !== null && v !== ''), []);
});

test('no email addresses reach the published JSON or CSV', () => {
  const b = gs.bundleFromGrids(grids, NOW);
  const out = JSON.stringify(b) + gs.csvFromBundle(b);
  assert.doesNotMatch(out, /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
  assert.ok(!('suggestUrl' in b.settings));
});

test('validator flags an email address typed into a published cell', () => {
  const g = clone(grids);
  g.entries[3][13] = 'Write to someone@example.org';
  assert.match([...gs.problemsFromGrids(g)].join('\n'), /contains an email address/);
});
