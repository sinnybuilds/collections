// Where the items come from. Three places share one shape:
//   public  the owner's collection, built from the Sheet (editing goes through the owner's Sheet)
//   my      a tracker someone made for themselves, kept in their own browser
//   shared  a small tracker opened from a share link, read only
import { twice } from './sorting.js';
import { normaliseItem, assignIds, withoutPrivate, PUBLIC } from './fields.js';

const DB = 'collection-tracker';
function idb(mode, run) {
  return new Promise((ok, no) => {
    const open = indexedDB.open(DB, 1);
    open.onupgradeneeded = () => open.result.createObjectStore('kv');
    open.onerror = () => no(open.error);
    open.onsuccess = () => {
      const tx = open.result.transaction('kv', mode), req = run(tx.objectStore('kv'));
      tx.oncomplete = () => { open.result.close(); ok(req.result); };
      tx.onerror = tx.onabort = () => { open.result.close(); no(tx.error); };
    };
  });
}

/** Adds the `images` list the cards use when an item only has links or uploads. */
export function withImages(it) {
  if (it.images) return it;
  const list = [it.photo, it.image_url, it.photo_2].filter(Boolean).map(u => ({ thumb: u, full: u }));
  return list.length ? { ...it, images: list } : it;
}

let publicCache;
async function loadPublic() {
  publicCache ??= (async () => {
    const [config, data] = await Promise.all(['config.json', 'data/items.json'].map(async f => {
      const r = await fetch(f, { cache: 'no-cache' }); if (!r.ok) throw new Error(`${f}: ${r.status}`); return r.json();
    }));
    return { mode: 'public', prefix: '', config, items: data.items, updated: data.updated };
  })();
  publicCache.catch(() => { publicCache = null; });
  return publicCache;
}

export const owner = {
  get() { try { return JSON.parse(localStorage.getItem('owner')) || null; } catch { return null; } },
  set(v) { v ? localStorage.setItem('owner', JSON.stringify(v)) : localStorage.removeItem('owner'); },
  async call(action, body = {}) {
    const o = this.get();
    if (!o?.url) throw new Error('The Sheet is not connected on this device.');
    // text/plain keeps this a simple request, which is the only kind Apps Script accepts from a page.
    const res = await fetch(o.url, { method: 'POST', headers: { 'content-type': 'text/plain' }, body: JSON.stringify({ key: o.key, action, ...body }) });
    const out = await res.json();
    if (!out.ok) throw new Error(out.error || 'The Sheet refused the change.');
    return out;
  },
};

/**
 * Sorting decisions on the public site. They show on this device at once, and wait here until the Sheet has them.
 * Each one holds only the columns that changed, so nothing else in the row is touched.
 */
export const edits = {
  all() { try { return JSON.parse(localStorage.getItem('edits')) || {}; } catch { return {}; } },
  write(v) { localStorage.setItem('edits', JSON.stringify(v)); },
  put(id, changes) { const all = this.all(); all[id] = { changes: { ...all[id]?.changes, ...changes }, at: Date.now(), touched: !!(all[id]?.touched || all[id]?.sent) }; this.write(all); },
  drop(id) { const all = this.all(); delete all[id]; this.write(all); },
  waiting() { return Object.entries(this.all()).filter(([, e]) => !e.sent); },
  /** Forget the ones the published site has caught up with. Google can take some minutes to republish, hence the margin. */
  tidy(updated) {
    const all = this.all(), built = Date.parse(updated) - 15 * 60000;
    for (const [id, e] of Object.entries(all)) if (e.sent && e.sent < built) delete all[id];
    this.write(all);
  },
  async send() {
    if (sending) return sending;
    sending = (async () => {
      let sent = 0; const failed = [];
      for (const [id, e] of this.waiting()) {
        try { await owner.call('update', { item: { id, ...e.changes } }); }
        catch (err) { if (!/^No row/.test(err.message)) throw err; failed.push(id); continue; }
        const all = this.all();
        if (all[id]?.at === e.at) { all[id].sent = Date.now(); this.write(all); }
        sent++;
      }
      return { sent, failed };
    })();
    try { return await sending; } finally { sending = null; }
  },
};
let sending = null;

let guideCache;
/** Shop listings that help tell which event a piece came from. */
export const loadGuide = () => (guideCache ??= fetch('data/merch-guide.json').then(r => (r.ok ? r.json() : [])).catch(() => []));

export async function loadMine() {
  const saved = await idb('readonly', s => s.get('mine')).catch(() => null);
  return saved ? { mode: 'my', prefix: '/my', config: saved.config, items: saved.items } : null;
}
export async function saveMine(config, items) {
  await idb('readwrite', s => s.put({ config, items: items.map(({ images, groupImage, ...it }) => it) }, 'mine'));
  navigator.storage?.persist?.();
}
export const deleteMine = () => idb('readwrite', s => s.delete('mine'));

/* Share links: the public columns, compressed into the link itself. */
const b64 = bytes => { let s = ''; for (const b of bytes) s += String.fromCharCode(b); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const unb64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const pipe = async (bytes, stream) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());

export function publicCopy(config, items) {
  const hidden = Object.entries(config.fields || {}).filter(([, f]) => f.private).map(([k]) => k);
  return items.map(({ images, groupImage, ...it }) => {
    const out = withoutPrivate(it, hidden);
    for (const k of ['photo', 'photo_2', 'group_photo']) if (/^data:/.test(out[k] || '')) delete out[k];
    return out;
  });
}
export async function packShare(config, items) {
  const text = JSON.stringify({ config, items: publicCopy(config, items) });
  return b64(await pipe(new TextEncoder().encode(text), new CompressionStream('deflate-raw')));
}
const sharedCache = new Map();
export async function unpackShare(code) {
  if (!sharedCache.has(code)) {
    const { config, items } = JSON.parse(new TextDecoder().decode(await pipe(unb64(code), new DecompressionStream('deflate-raw'))));
    sharedCache.set(code, { mode: 'shared', prefix: `/shared/${code}`, config: cleanConfig(config), items: cleanItems(items, config) });
  }
  return sharedCache.get(code);
}

const THEMES = ['brick', 'stage', 'store', 'plain'];
/** Imported and shared configs come from other people, so only known shapes get through. */
export function cleanConfig(c) {
  const str = (v, n = 200) => String(v ?? '').slice(0, n);
  const cats = (Array.isArray(c?.categories) ? c.categories : []).slice(0, 40).map(k => ({
    id: str(k.id, 60).replace(/[^\p{L}\p{N}-]/gu, '') || 'things', name: str(k.name, 60) || 'Things', theme: THEMES.includes(k.theme) ? k.theme : 'plain',
    groupBy: str(k.groupBy, 40), noun: str(k.noun, 30) || 'things', blurb: str(k.blurb), 
    fields: (k.fields || []).map(f => str(f, 40)), filters: (k.filters || []).map(f => str(f, 40)),
  }));
  if (!cats.length) throw new Error('This file has no collections in it.');
  const fields = {};
  for (const [k, f] of Object.entries(c.fields || {}).slice(0, 60)) {
    fields[str(k, 40)] = { label: str(f.label, 60) || k, kind: ['text', 'number', 'date', 'url', 'long', 'select'].includes(f.kind) ? f.kind : 'text', private: !!f.private, ...(f.options ? { options: f.options.map(o => str(o, 40)) } : {}) };
  }
  return { title: str(c.title, 60) || 'My collection', tagline: str(c.tagline), categories: cats, fields };
}
export function cleanItems(items, config) {
  return assignIds((Array.isArray(items) ? items : []).map(it => {
    const flat = Object.fromEntries(Object.entries(it).filter(([, v]) => typeof v === 'string' || typeof v === 'number').map(([k, v]) => [k, String(v)]));
    return normaliseItem(flat, config.categories);
  }));
}

export async function openStore(where, code) {
  const base = where === 'my' ? await loadMine() : where === 'shared' ? await unpackShare(code) : await loadPublic();
  if (!base) return null;
  let changed = {};
  if (base.mode === 'public') { edits.tidy(base.updated); changed = edits.all(); }
  const store = { ...base, items: base.items.map(it => ({ ...withImages({ ...it, ...changed[it.id]?.changes }) })).filter(it => !twice(it)) };
  store.byId = id => store.items.find(i => i.id === id);
  store.category = id => store.config.categories.find(c => c.id === id);
  store.canEdit = store.mode === 'my' || (store.mode === 'public' && !!owner.get());

  /** Saves an item. Returns 'saved', or 'copy' when the owner has no live link to the Sheet and must paste the row. */
  store.save = async (it, isNew) => {
    if (store.mode === 'my') {
      if (isNew) { delete it.id; assignIds([...base.items, it]); }
      const at = base.items.findIndex(x => x.id === it.id);
      if (at < 0) base.items.push(it); else base.items[at] = it;
      await saveMine(base.config, base.items);
      return 'saved';
    }
    if (isNew) assignIds([...base.items, it]);
    if (!owner.get()?.url) return 'copy';
    await owner.call(isNew ? 'add' : 'update', { item: it });
    // Show it here at once. Everyone else sees it after the next site build.
    const old = base.items.find(x => x.id === it.id);
    const pub = publicCopy(base.config, [it])[0];
    if (old?.images && (!it.image_url || it.image_url === old.image_url)) pub.images = old.images;
    if (old?.groupImage) pub.groupImage = old.groupImage;
    if (old) base.items[base.items.indexOf(old)] = pub; else base.items.push(pub);
    return 'saved';
  };
  /** Saves a few columns of an item that is already there. */
  store.patch = async (id, changes) => {
    Object.assign(store.byId(id), changes);
    const from = base.items.find(x => x.id === id);
    if (store.mode === 'my') {
      Object.assign(base.items.find(x => x.id === id), changes);
      await saveMine(base.config, base.items);
    } else {
      edits.put(id, changes);
      // Undone before it ever reached the Sheet: nothing left to send.
      const now = edits.all()[id].changes;
      if (!edits.all()[id].touched && Object.entries(now).every(([k, v]) => (from[k] || '') === v)) edits.drop(id);
    }
  };
  store.remove = async id => {
    if (store.mode !== 'my') throw new Error('Delete the row in your Sheet to remove an item from the site.');
    base.items = base.items.filter(x => x.id !== id);
    await saveMine(base.config, base.items);
  };
  return store;
}
export { PUBLIC };
