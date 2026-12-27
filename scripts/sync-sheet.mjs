// Copies the published "Website" tab of the Google Sheet into data/items.csv.
// The "Publish to web" CSV link is in data/sheet-url.txt (or the SHEET_CSV_URL variable, which wins). Private columns are dropped even if they are there.
import { readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseCSV, toObjects, toCSV } from '../site/js/csv.js';
import { PUBLIC, PRIVATE, normaliseItem, assignIds } from '../site/js/fields.js';
import { ROOT, loadConfig } from './lib/data.mjs';

export function sheetToItems(text, config) {
  if (/^\s*</.test(text)) throw new Error('The link returned a web page, not CSV. Use File > Share > Publish to web and choose the Website tab and CSV.');
  const rows = parseCSV(text, ',');
  const head = (rows[0] || []).map(h => h.trim());
  if (!head.includes('official_name') || !head.includes('collections')) throw new Error('The header row is missing. Row 1 must hold the column names.');
  const custom = Object.keys(config.fields || {}).filter(k => !config.fields[k].private);
  const keep = new Set([...PUBLIC, ...custom]);
  const items = toObjects(rows)
    .map(r => Object.fromEntries(Object.entries(r).filter(([k]) => keep.has(k))))
    .map(r => normaliseItem(r, config.categories))
    .filter(r => Object.keys(r).some(k => k !== 'id'));
  return { items: assignIds(items), columns: [...keep], leaked: head.filter(h => PRIVATE.includes(h)) };
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const saved = path.join(ROOT, 'data/sheet-url.txt');
  const url = process.env.SHEET_CSV_URL || (existsSync(saved) ? (await readFile(saved, 'utf8')).trim() : '');
  if (!url) { console.log('data/sheet-url.txt is empty, so the Sheet is not connected yet. Keeping the data in the repo.'); process.exit(0); }
  const res = await fetch(url, { signal: AbortSignal.timeout(60000) });
  if (!res.ok) throw new Error(`The Sheet answered ${res.status}. Is the Website tab still published?`);
  const config = await loadConfig();
  const { items, columns, leaked } = sheetToItems(await res.text(), config);
  if (leaked.length) console.warn(`warning: private columns are in the published tab: ${leaked.join(', ')}. They were not copied, but anyone with the CSV link can read them.`);
  const file = path.join(ROOT, 'data/items.csv');
  const before = existsSync(file) ? toObjects(parseCSV(await readFile(file, 'utf8'))).length : 0;
  if (before > 20 && items.length < before / 2 && process.env.ALLOW_SHRINK !== 'true') {
    throw new Error(`The Sheet has ${items.length} items but the site had ${before}. Stopping in case rows were deleted by accident. Run again with "allow_shrink" to accept it.`);
  }
  await writeFile(file, toCSV(items, columns));
  console.log(`Synced ${items.length} items from the Sheet.`);
}
