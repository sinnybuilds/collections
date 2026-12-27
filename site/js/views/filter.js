import { FIELDS, list, isOwned, isOnTheWay } from '../fields.js';

export const fieldDef = (config, key) => config.fields?.[key] || FIELDS[key] || { label: key.replace(/_/g, ' '), kind: 'text' };

const fold = s => String(s ?? '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[’‘`]/g, "'").toLowerCase();
const LOOK = ['nickname', 'official_name', 'event', 'type', 'colour', 'version', 'theme', 'section', 'member', 'group', 'artist_credit', 'format', 'region', 'catalog_no', 'set_number', 'tags', 'seller', 'notes'];

const index = new WeakMap();
function haystack(it, config) {
  if (!index.has(it)) {
    const extra = Object.keys(config.fields || {});
    const cats = list(it.collections).map(c => config.categories.find(k => k.id === c)?.name);
    index.set(it, fold([...LOOK, ...extra].map(k => it[k]).concat(cats).filter(Boolean).join(' \u0001 ')));
  }
  return index.get(it);
}

/** Every word must be found somewhere. Matches in the names rank first. */
export function search(items, text, config) {
  const words = fold(text).split(/\s+/).filter(Boolean);
  if (!words.length) return items;
  return items.filter(it => { const s = haystack(it, config); return words.every(w => s.includes(w)); })
    .map((it, i) => { const n = fold(`${it.nickname || ''} ${it.official_name || ''}`); return { it, i, s: words.filter(w => n.includes(w)).length * 2 + isOwned(it) }; })
    .sort((a, b) => b.s - a.s || a.i - b.i).map(x => x.it);
}

export const STATES = [['', 'All'], ['owned', 'Have'], ['way', 'On the way'], ['wishlist', 'Wishlist'], ['no', "Don't have"]];
export const inState = (it, s) => !s || (s === 'owned' ? isOwned(it) : s === 'way' ? isOnTheWay(it) : s === 'wishlist' ? it.have === 'wishlist' && !isOnTheWay(it) : it.have === 'no' && !isOnTheWay(it));

export const SORTS = {
  '': ['Default order', null],
  name: ['Name', (a, b) => fold(a.nickname || a.official_name).localeCompare(fold(b.nickname || b.official_name))],
  new: ['Newest release', (a, b) => (b.release_date || '').localeCompare(a.release_date || '')],
  old: ['Oldest release', (a, b) => (a.release_date || '9').localeCompare(b.release_date || '9')],
  added: ['Recently added', (a, b) => (b.date_acquired || b.added_on || '').localeCompare(a.date_acquired || a.added_on || '')],
};
export function values(items, key) {
  const n = new Map();
  for (const it of items) if (it[key]) n.set(it[key], (n.get(it[key]) || 0) + 1);
  return [...n].sort((a, b) => a[0].localeCompare(b[0]));
}
