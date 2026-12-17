// Dev tool: News Demand Timeline.xlsx → data/timeline.json + data/timeline.csv,
// using the Sheet's own bundler and validator (apps-script/*.gs).
// The live Google Sheet is the source of truth; this is for local preview and tests.
import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { loadAppsScript, readWorkbookGrids, root } from './load-apps-script.mjs';

const xlsx = process.argv[2] ? join(process.cwd(), process.argv[2]) : undefined;
const gs = loadAppsScript();
const grids = await readWorkbookGrids(xlsx);

const problems = gs.problemsFromGrids(grids);
const bundle = gs.bundleFromGrids(grids, new Date());

mkdirSync(join(root, 'data'), { recursive: true });
writeFileSync(join(root, 'data/timeline.json'), JSON.stringify(bundle, null, 2) + '\n');
writeFileSync(join(root, 'data/timeline.csv'), gs.csvFromBundle(bundle));

console.log(`Wrote data/timeline.json and data/timeline.csv — ${bundle.entries.length} entries, ${bundle.lanes.length} lanes.`);
if (problems.length) {
  console.log(`\nValidate found ${problems.length} issue(s):`);
  for (const p of problems) console.log('  • ' + p);
  process.exitCode = 1;
} else {
  console.log('Validate: no problems.');
}
