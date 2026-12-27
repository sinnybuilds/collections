import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { parseCSV, toObjects } from '../../site/js/csv.js';
import { normaliseItem, assignIds, withoutPrivate, slug } from '../../site/js/fields.js';

export const ROOT = path.resolve(import.meta.dirname, '../..');
export const readCSV = async file => toObjects(parseCSV(await readFile(file, 'utf8')));
export const loadConfig = async () => JSON.parse(await readFile(path.join(ROOT, 'site/config.json'), 'utf8'));

const EXPORTED = '2026-12-21';

export function fromLegoExport(r) {
  const inHand = !/missing-figure/.test(r.tags);
  return {
    id: r.id, collections: 'lego', have: r.status === 'wishlist' || !inHand ? 'wishlist' : 'owned',
    build_status: r.status === 'built' ? 'built' : r.status === 'sealed' ? 'not built' : '',
    nickname: r.nickname, official_name: r.name, theme: r.theme, set_number: r.set_number, piece_count: r.piece_count,
    date_acquired: r.date_acquired, added_on: EXPORTED, tags: r.tags, listing_url: r.listing_url, image_url: r.image_url,
    notes: r.notes, group_photo: r.group_photo, instruction_pdf: r.instruction_pdf, instruction_pages: r.instruction_pages, photo: r.photo,
  };
}

export function fromKpopExport(r) {
  const { event_or_release, owned, category, ...same } = r;
  return { ...same, collections: 'kpop', event: event_or_release, section: category, have: owned === 'yes' ? 'owned' : 'no', added_on: EXPORTED };
}

/**
 * data/items.csv is the log once the Google Sheet is connected.
 * Until then the site reads the two original exports.
 */
export async function loadItems(config, dir = path.join(ROOT, 'data')) {
  const master = path.join(dir, 'items.csv');
  let rows = [];
  if (existsSync(master)) rows = await readCSV(master);
  else {
    for (const [file, convert] of [['lego.csv', fromLegoExport], ['kpop.csv', fromKpopExport]]) {
      if (existsSync(path.join(dir, file))) rows.push(...(await readCSV(path.join(dir, file))).map(convert));
    }
  }
  const customPrivate = Object.entries(config.fields || {}).filter(([, f]) => f.private).map(([k]) => k);
  return assignIds(rows.map(r => withoutPrivate(normaliseItem(r, config.categories), customPrivate)));
}

export { slug };
