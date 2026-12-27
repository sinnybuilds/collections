// The thinking behind the sorter: what a thing probably is, and which event it probably came from.

import { list } from './fields.js';

export const PLUSH_SECTION = 'PenPen plushies';
const words = it => [it.nickname, it.official_name, it.name, it.version, it.colour, it.tags].filter(Boolean).join(' ').toLowerCase();
export const isPenpen = it => /pen ?pen|peng ?peng|펭|ペンペン/.test(words(it));
export const isPlush = it => it.kind === 'plush' || /plush|soft toy|bag charm|\bdoll\b|mascot|scarf penpen|인형|ぬいぐるみ/.test(words(it));
export const noEvent = it => !it.event || /to identify|unknown|not sure/i.test(it.event);

/** Section names for a collection, most used first. Kpop also gets a shelf for plushies. */
export function sectionsOf(items, key, extra = []) {
  const n = new Map();
  for (const it of items) if (it[key]) n.set(it[key], (n.get(it[key]) || 0) + 1);
  const names = [...n].sort((a, b) => b[1] - a[1]).map(([k]) => k);
  if (key === 'section' && items.some(it => isPlush(it) && isPenpen(it))) names.unshift(PLUSH_SECTION);
  return [...new Set([...names, ...extra])];
}

/** Every section, likeliest first, so the first swipe is usually a yes. */
export function guesses(it, sections, key) {
  const text = words(it), type = `${it.type || ''} ${it.format || ''}`.toLowerCase();
  const score = s => {
    const name = s.toLowerCase(); let n = 0;
    if (s === PLUSH_SECTION && isPlush(it) && isPenpen(it)) n += 9;
    if (it[key] === s) n += 5;
    if (/pengpeng|penpen/.test(name) && isPenpen(it)) n += 3;
    if (/light ?stick/.test(name) && /light ?stick/.test(`${text} ${type}`)) n += 4;
    if (/album/.test(name) && /album|\bcd\b|vinyl/.test(type)) n += 2;
    if (/dvd|blu/.test(name) && /dvd|blu/.test(type)) n += 2;
    if (/photobook|greeting/.test(name) && /photobook|greeting/.test(`${text} ${type}`)) n += 3;
    if (/merch/.test(name) && /merch|goods/.test(type)) n += 2;
    if (it.region && name.includes(it.region.toLowerCase().replace('japan', 'japanese').replace('korea', 'korean'))) n += 1;
    return n;
  };
  return sections.map((s, i) => [s, score(s) - i / 1000]).sort((a, b) => b[1] - a[1]).map(([s]) => s);
}

/** Whether to ask which event it came from once the category is picked. Albums and discs say so themselves. */
export const asksEvent = it => noEvent(it) && (isPlush(it) || /merch|goods/.test(`${it.type || ''} ${it.format || ''}`.toLowerCase()));

const LOOKS = ['strawberry', 'panda', 'sunflower', 'star', 'snow', 'silver', 'heart', 'devil', 'angel', 'bath', 'sunny', 'yellow', 'scarf', 'crown', 'pouch', 'clip', 'voice', 'baby', 'red', 'blue', 'black', 'pink', 'big', 'small', 'mini', 'keyring', 'cushion', 'face', 'flat', 'sitting', 'taiyaki', 'fish'];
/** A row marked as logged twice. It stays in the Sheet but not on the site. */
export const twice = it => /duplicate-of:/.test(it.tags || '');
/**
 * Listings that could be this item: from the rest of the collection and from the shop guide.
 * In the guide, `fits` names the items a listing looks like, and `same_as` points to something already in the collection.
 */
export function matches(it, items, guide) {
  const looks = g => list(g.fits).includes(it.id), twins = new Set(guide.filter(g => g.same_as && looks(g)).map(g => g.same_as));
  const mine = words(it), plush = isPlush(it), penpen = isPenpen(it);
  const pool = [
    ...items.filter(o => o.id !== it.id && !noEvent(o) && (o.type === 'merch' || isPlush(o)) && (isPenpen(o) === penpen || twins.has(o.id)) && o.images?.length)
      .map(o => ({ id: o.id, hint: twins.has(o.id), name: o.official_name || o.nickname || '', event: o.event, images: o.images, listing_url: o.listing_url || '', image_url: o.image_url || '', kind: isPlush(o) ? 'plush' : 'goods', year: (o.release_date || '').slice(0, 4), taken: o.have === 'owned' })),
    ...(penpen ? guide.filter(g => g.name).map(g => ({ ...g, hint: looks(g), taken: false })) : []),
  ];
  const seen = new Set();
  return pool.map(c => {
    const theirs = words(c); let n = (c.kind === 'plush') === plush ? 4 : 0;
    for (const w of LOOKS) if (mine.includes(w) && theirs.includes(w)) n += 3;
    if (!noEvent(it) && c.event === it.event) n += 6;
    if (c.hint) n += 30;
    if (c.taken) n -= 3; // You already logged that one, so this is probably another.
    if (!c.images?.length) n -= 2;
    return [c, n];
  }).sort((a, b) => b[1] - a[1] || String(b[0].year).localeCompare(String(a[0].year))).map(([c]) => c)
    .filter(c => { const k = `${c.event}|${c.name}`; if (seen.has(k)) return false; seen.add(k); return true; });
}

/** Events to pick from, newest first. */
export function eventsFor(items, guide) {
  const when = new Map();
  const add = (name, date) => { if (name && !/to identify/i.test(name) && (when.get(name) || '') <= (date || '')) when.set(name, date || ''); };
  items.filter(it => it.type === 'merch' || isPlush(it)).forEach(it => add(it.event, it.release_date));
  guide.filter(g => g.name).forEach(g => add(g.event, g.year));
  return [...when].sort((a, b) => b[1].localeCompare(a[1])).map(([k]) => k);
}

/** 『 』 or quotes hold the real title of most events. */
export function shortEvent(name) {
  const inner = /[『'"“]([^『』]+?)[』'"”](?!s\b)/.exec(name || '')?.[1] || name || '';
  return inner.replace(/^(LEE JUNHO|Lee Junho|2PM)\s+/, '');
}
