import { h, toast, copy, safeUrl } from '../dom.js';
import { COLUMNS, FIELDS, list, normaliseItem, titleOf } from '../fields.js';
import { owner } from '../store.js';
import { fieldDef, values } from './filter.js';

const MONEY = ['price_paid', 'shipping_cost', 'other_fees', 'amount_owed', 'currency'];
const PARCEL = ['tracking', 'seller', 'ordered_on', 'shipped_on', 'expected_on', 'arrived_on', 'tracking_no'];
const today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10);

/** Shrinks an uploaded photo so a tracker with hundreds of them still fits in the browser. */
async function shrink(file) {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }), k = Math.min(1, 900 / Math.max(bmp.width, bmp.height));
  const c = h('canvas', { width: Math.round(bmp.width * k), height: Math.round(bmp.height * k) });
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  return c.toDataURL('image/webp', .82);
}

export function formPage(ctx, action, arg) {
  const { store } = ctx, { config } = store, isNew = action === 'add';
  const old = isNew ? null : store.byId(arg);
  if (!isNew && !old) return { theme: 'home', title: 'Edit', el: h('section', { class: 'page narrow' }, h('h1', {}, 'That item is not in the collection')) };
  const draft = { ...(old || {}) }; delete draft.images; delete draft.groupImage;
  const chosen = new Set(isNew ? [store.category(arg)?.id || config.categories[0].id] : list(old.collections));
  const live = store.mode === 'public' && !!owner.get()?.url, copyMode = store.mode === 'public' && !live;
  if (isNew) draft.have = 'owned';

  const inputs = {};
  const showPrivate = store.mode === 'my' || isNew || live;
  function field(key) {
    const d = fieldDef(config, key), v = draft[key] ?? '';
    let el;
    if (d.kind === 'select') el = h('select', {}, h('option', { value: '' }, 'Not set'), [...new Set([...d.options, ...(v ? [v] : [])])].map(o => h('option', { value: o }, key === 'have' ? { owned: 'Yes, I have it', wishlist: 'On my wishlist', no: "No, just in the catalogue" }[o] : o[0].toUpperCase() + o.slice(1))));
    else if (d.kind === 'long') el = h('textarea', { rows: 3 });
    else {
      const known = ['text', 'tags'].includes(d.kind) && values(store.items, key).slice(0, 200);
      const id = `known-${key}`;
      el = h('input', { type: d.kind === 'date' ? 'date' : d.kind === 'url' ? 'url' : 'text', inputmode: d.kind === 'number' ? 'decimal' : null, list: known?.length ? id : null, placeholder: d.kind === 'tags' ? 'signed; gift' : null });
      if (known?.length) lists.append(h('datalist', { id }, known.map(([o]) => h('option', { value: o }))));
    }
    el.value = v; el.id = `f-${key}`; inputs[key] = el;
    el.addEventListener('input', () => { draft[key] = el.value; if (['image_url', 'official_name', 'nickname', 'event'].includes(key)) preview(); });
    return h('div', { class: `field ${d.kind}` }, h('label', { for: el.id }, d.label), el);
  }
  const lists = h('div', { hidden: true });
  const fill = got => { for (const [k, v] of Object.entries(got)) if (v && inputs[k] && !inputs[k].value) { inputs[k].value = v; draft[k] = v; } preview(); };

  const pic = h('div', { class: 'preview' });
  const find = h('p', { class: 'find-links' });
  function preview() {
    const src = safeUrl(draft.photo) || safeUrl(draft.image_url) || old?.images?.[0]?.thumb;
    pic.replaceChildren(src ? h('img', { src, alt: 'Photo preview', onerror: e => e.target.replaceWith(h('p', {}, 'That photo link does not load here.')) }) : h('p', {}, 'No photo yet'));
    const q = [draft.official_name || draft.nickname, draft.event].filter(Boolean).join(' ');
    find.replaceChildren(...(q ? ['Look it up: ', h('a', { target: '_blank', rel: 'noopener', href: `https://www.google.com/search?udm=2&q=${encodeURIComponent(q)}` }, 'photos'), ', ', h('a', { target: '_blank', rel: 'noopener', href: `https://www.google.com/search?q=${encodeURIComponent(q + ' official goods')}` }, 'listings')] : []));
  }

  const linkField = field('listing_url');
  const lookup = h('button', { type: 'button', class: 'btn', onclick: async () => {
    const url = inputs.listing_url.value.trim();
    if (!/^https?:\/\//.test(url)) { toast('Paste the full link, starting with https://'); return; }
    lookup.disabled = true; lookup.textContent = 'Reading the page…';
    try { const { found } = await owner.call('lookup', { url }); fill({ official_name: found.official_name, image_url: found.image_url, seller: found.seller, price_paid: found.price, currency: found.currency }); toast(found.official_name ? 'Details filled in. Check them before saving.' : 'The page has no product details to read.'); }
    catch (e) { toast(e.message); }
    lookup.disabled = false; lookup.textContent = 'Fill in from the link';
  } }, 'Fill in from the link');

  const own = new Set();
  const boxes = config.categories.map(c => h('label', { class: 'tick', 'data-theme': c.theme }, h('input', { type: 'checkbox', checked: chosen.has(c.id), onchange: e => { e.target.checked ? chosen.add(c.id) : chosen.delete(c.id); drawOwn(); } }), h('span', {}, c.name)));
  const ownBox = h('div', { class: 'fields' });
  const main = ['nickname', 'official_name', 'have', 'quantity', 'date_acquired'], tail = ['image_url', 'tags', 'notes'];
  function drawOwn() {
    own.clear();
    for (const c of config.categories) if (chosen.has(c.id)) for (const f of c.fields || []) if (![...main, ...tail, ...MONEY, ...PARCEL, 'listing_url'].includes(f)) own.add(f);
    ownBox.replaceChildren(...[...own].map(field));
    title.textContent = isNew ? `Add to ${config.categories.filter(c => chosen.has(c.id)).map(c => c.name).join(' and ') || 'the log'}` : `Edit ${titleOf(old)}`;
  }

  const upload = store.mode === 'my' && h('div', { class: 'field' }, h('label', { for: 'f-upload' }, 'Upload a photo'), h('input', { id: 'f-upload', type: 'file', accept: 'image/*', onchange: async e => {
    const f = e.target.files[0]; if (!f) return;
    try { draft.photo = await shrink(f); preview(); } catch { toast('That file is not a photo this browser can read.'); }
  } }));
  const title = h('h1', {});
  const group = (name, open, ...kids) => h('details', { open }, h('summary', {}, name), h('div', { class: 'fields' }, kids));
  const parcelKeys = PARCEL.filter(k => showPrivate || !FIELDS[k].private);

  const gather = () => {
    const allowed = [...COLUMNS, ...Object.keys(config.fields || {})];
    const it = normaliseItem(Object.fromEntries(Object.entries({ ...draft, collections: [...chosen].join(';') }).filter(([k]) => allowed.includes(k))), config.categories);
    if (isNew) it.added_on ||= today();
    // Updates to the Sheet need the emptied boxes too, or old values would stay.
    if (live && !isNew) for (const k of Object.keys(inputs)) if (inputs[k].isConnected && it[k] == null && !(FIELDS[k]?.private && !privateLoaded)) it[k] = '';
    return it;
  };
  let privateLoaded = store.mode === 'my';

  async function submit(again) {
    const it = gather();
    save.disabled = more.disabled = true;
    try {
      const how = await store.save(it, isNew);
      if (how === 'copy') { pasteRow(it); return; }
      toast(isNew ? `${titleOf(it)} added.` : 'Changes saved.');
      if (again) { ctx.refresh(); return; }
      const cat = list(it.collections)[0];
      ctx.go(cat ? `/c/${cat}` : '/', { item: it.id });
    } catch (e) { toast(e.name === 'QuotaExceededError' ? 'This browser is out of space. Export a backup, then use photo links instead of uploads.' : e.message); }
    finally { save.disabled = more.disabled = false; }
  }
  function pasteRow(it) {
    const cols = [...COLUMNS, ...Object.keys(config.fields || {}).filter(k => !FIELDS[k])];
    const row = cols.map(c => String(it[c] ?? '').replace(/[\t\r\n]+/g, ' ').replace(/^(?=[=+@])/, "'")).join('\t');
    const sheetUrl = safeUrl(owner.get()?.sheet);
    const d = h('dialog', { class: 'small-dialog' }, h('h2', {}, isNew ? 'Paste this row into your Sheet' : 'Paste this over the old row'),
      h('p', {}, isNew ? 'Copy the row, open the Items tab, click the first empty cell in column A and paste.' : `Copy the row, find ${it.id} in the Items tab, click its cell in column A and paste. Prices, shipping and private notes are not in this copy, so paste them again if the row had any.`),
      h('div', { class: 'acts' }, h('button', { type: 'button', class: 'btn solid', onclick: async () => toast(await copy(row) ? 'Row copied.' : 'Copying was blocked by the browser.') }, 'Copy row'), sheetUrl && h('a', { class: 'btn', href: sheetUrl, target: '_blank', rel: 'noopener' }, 'Open the Sheet'), h('button', { type: 'button', class: 'btn', onclick: () => d.close() }, 'Done')));
    d.addEventListener('close', () => d.remove()); document.body.append(d); d.showModal();
  }

  const save = h('button', { class: 'btn solid' }, copyMode ? 'Make the row' : isNew ? 'Add item' : 'Save changes');
  const more = h('button', { type: 'button', class: 'btn', onclick: () => submit(true) }, 'Save and add another');
  const remove = !isNew && store.mode === 'my' && h('button', { type: 'button', class: 'btn warn', onclick: async () => { if (!remove.dataset.sure) { remove.dataset.sure = 1; remove.textContent = 'Tap again to delete'; return; } await store.remove(old.id); toast('Deleted.'); ctx.go('/'); } }, 'Delete');

  const el = h('section', { class: 'page form' }, title, h('p', { class: 'lead' }, 'Every box is optional. Save with whatever you know now and fill in the rest later.'),
    h('form', { novalidate: true, onsubmit: e => { e.preventDefault(); submit(false); } }, lists,
      h('div', { class: 'link-row' }, linkField, live && lookup),
      copyMode && h('p', { class: 'aside' }, 'Paste the link and save: the site fills in the missing name and photo by itself the next time it builds.'),
      h('div', { class: 'two' }, h('div', {}, h('fieldset', {}, h('legend', {}, 'Goes in'), h('div', { class: 'ticks' }, boxes)), h('div', { class: 'fields' }, main.map(field)), ownBox), h('aside', {}, pic, find, field('image_url'), upload)),
      h('div', { class: 'fields' }, ['tags', 'notes'].map(field)),
      group('Order and delivery', !!draft.tracking, parcelKeys.map(field)),
      showPrivate && group('What it cost', false, h('p', { class: 'aside' }, store.mode === 'my' ? 'Left out of anything you share.' : 'Only kept in your Sheet. Never shown on the site.'), MONEY.map(field), field('private_notes')),
      h('div', { class: 'acts sticky' }, save, isNew && !copyMode && more, remove, h('a', { class: 'btn', href: isNew ? ctx.link(`/c/${[...chosen][0] || ''}`) : ctx.link(`/c/${list(old.collections)[0] || ''}`, { item: old.id }) }, 'Cancel'))));
  drawOwn(); preview();
  if (live && !isNew) owner.call('private', { id: old.id }).then(({ item }) => { privateLoaded = true; for (const [k, v] of Object.entries(item)) if (inputs[k] && !inputs[k].value) { inputs[k].value = v; draft[k] = v; } }).catch(e => toast(`Prices could not be loaded: ${e.message}`));
  return { theme: store.category([...chosen][0])?.theme || 'home', title: isNew ? 'Add an item' : 'Edit', el };
}
