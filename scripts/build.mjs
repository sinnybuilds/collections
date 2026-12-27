// Builds the website into _site/: copies the app, writes data/items.json and makes light image sizes.
// --offline skips anything that needs the network.
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import sharp from 'sharp';
import { ROOT, loadConfig, loadItems, readCSV } from './lib/data.mjs';
import { twice } from '../site/js/sorting.js';
import { fetchListing } from './lib/listing.mjs';

const offline = process.argv.includes('--offline');
const OUT = path.join(ROOT, '_site');
const CACHE = path.join(ROOT, '.cache');
const hash = s => createHash('sha1').update(s).digest('hex').slice(0, 16);
const warnings = [];

async function pool(jobs, size, run) {
  const queue = [...jobs];
  await Promise.all(Array.from({ length: size }, async () => { while (queue.length) await run(queue.shift()); }));
}

async function fillFromListings(items) {
  const file = path.join(CACHE, 'listings.json');
  const cache = existsSync(file) ? JSON.parse(await readFile(file, 'utf8')) : {};
  const wanted = items.filter(it => /^https?:\/\//.test(it.listing_url || '') && (!it.image_url || !it.official_name));
  await pool(wanted, 4, async it => {
    try {
      if (!cache[it.listing_url]) {
        if (offline) return;
        cache[it.listing_url] = await fetchListing(it.listing_url);
      }
      const found = cache[it.listing_url];
      for (const k of ['official_name', 'image_url', 'seller']) if (!it[k] && found[k]) it[k] = found[k];
    } catch (e) { warnings.push(`listing for ${it.id}: ${e.message}`); }
  });
  await writeFile(file, JSON.stringify(cache));
}

/** Local path or URL to the bytes of an image, or null when it cannot be had. */
async function imageBytes(src) {
  if (!/^https?:\/\//.test(src)) {
    const file = path.resolve(ROOT, src);
    if (!file.startsWith(path.join(ROOT, 'images') + path.sep) || !existsSync(file)) return null;
    return readFile(file);
  }
  const cached = path.join(CACHE, 'remote', hash(src));
  if (existsSync(cached)) return readFile(cached);
  if (offline) return null;
  const res = await fetch(src, { headers: { 'user-agent': 'Mozilla/5.0 (compatible; collection-tracker)' }, signal: AbortSignal.timeout(20000) });
  if (res.status === 404 || res.status === 410) gone.add(src);
  if (!res.ok) throw new Error(`${res.status}`);
  const bytes = Buffer.from(await res.arrayBuffer());
  await writeFile(cached, bytes);
  return bytes;
}

const made = new Map(), gone = new Set();
function makeImage(src) {
  if (!made.has(src)) made.set(src, (async () => {
    try {
      const bytes = await imageBytes(src);
      if (!bytes) return null;
      const name = hash(bytes);
      const thumb = `img/${name}-s.webp`, full = `img/${name}.webp`;
      const base = sharp(bytes).rotate();
      const t = await base.clone().resize(520, 520, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 78 }).toFile(path.join(OUT, thumb));
      await base.clone().resize(1400, 1400, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 82 }).toFile(path.join(OUT, full));
      return { thumb, full, w: t.width, h: t.height };
    } catch (e) { warnings.push(`image ${src}: ${e.message}`); return null; }
  })());
  return made.get(src);
}

async function attachImages(it) {
  const own = [it.photo, it.photo_2].filter(Boolean);
  if (!own.length) {
    const guess = `images/${(it.collections || '').split(';')[0]}/${it.id}.jpg`;
    if (existsSync(path.join(ROOT, guess))) own.push(guess);
  }
  // Shop photo first because it is the cleaner one, then the owner's own.
  const sources = [it.image_url, ...own].filter(Boolean);
  const ready = (await Promise.all(sources.map(makeImage))).filter(Boolean);
  const missed = it.image_url && !(await makeImage(it.image_url)) && /^https?:\/\//.test(it.image_url);
  // If the shop photo could not be copied but still exists, link to it, but only after the ones that surely load.
  if (missed && !gone.has(it.image_url)) ready.push({ thumb: it.image_url, full: it.image_url });
  if (ready.length) it.images = ready;
  if (it.group_photo) { const g = await makeImage(it.group_photo); if (g) it.groupImage = g; }
  for (const k of ['photo', 'photo_2', 'group_photo']) delete it[k];
}

const config = await loadConfig();
const items = (await loadItems(config)).filter(it => !twice(it));
await rm(OUT, { recursive: true, force: true });
await mkdir(path.join(OUT, 'img'), { recursive: true });
await mkdir(path.join(OUT, 'data'), { recursive: true });
await mkdir(path.join(CACHE, 'remote'), { recursive: true });
await cp(path.join(ROOT, 'site'), OUT, { recursive: true });
await fillFromListings(items);
await pool(items, 6, attachImages);
await writeFile(path.join(OUT, 'data/items.json'), JSON.stringify({ updated: new Date().toISOString(), items }));
// Listings the sorter offers as matches, on top of what is already in the collection.
const guideFile = path.join(ROOT, 'data/merch-guide.csv');
const guide = existsSync(guideFile) ? await readCSV(guideFile) : [];
await pool(guide, 6, async g => { const made = g.image_url && await makeImage(g.image_url); if (made) g.images = [made]; else if (g.image_url && !gone.has(g.image_url)) g.images = [{ thumb: g.image_url, full: g.image_url }]; });
await writeFile(path.join(OUT, 'data/merch-guide.json'), JSON.stringify(guide));
await writeFile(path.join(OUT, '.nojekyll'), '');
warnings.slice(0, 20).forEach(w => console.warn('warning:', w));
if (warnings.length > 20) console.warn(`warning: ${warnings.length - 20} more`);
console.log(`Built ${items.length} items, ${items.filter(i => i.images).length} with a photo, ${made.size} images looked at.`);
