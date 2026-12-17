// Loads the Sheet's own Apps Script files (the pure parts) into a sandbox so
// local tools run exactly the code the Sheet runs. 20-publish.gs is left out:
// it only talks to SpreadsheetApp, GitHub and the UI.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import vm from 'node:vm';
import readXlsxFile from 'read-excel-file/node';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const FILES = ['00-helpers.gs', '10-bundle.gs', '30-validate.gs'];

export function loadAppsScript() {
  const ctx = vm.createContext({});
  for (const f of FILES) vm.runInContext(readFileSync(join(root, 'apps-script', f), 'utf8'), ctx, { filename: f });
  return ctx;
}

/** Reads the workbook into { entries, lanes, eras, settings } grids, like readGrids() does in the Sheet. */
export async function readWorkbookGrids(path = join(root, 'News Demand Timeline.xlsx')) {
  const gs = loadAppsScript();
  const tabs = JSON.parse(vm.runInContext('JSON.stringify(TAB)', gs));
  const grids = {};
  for (const [key, name] of Object.entries(tabs)) {
    try {
      const rows = await readXlsxFile(path, { sheet: name });
      grids[key] = rows.map((r) => r.map((v) => (v === null ? '' : v)));
    } catch {
      grids[key] = null;
    }
  }
  return grids;
}

export { root };
