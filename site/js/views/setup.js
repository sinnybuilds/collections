import { h, toast, copy, download, plural } from '../dom.js';
import { loadMine, saveMine, deleteMine, openStore, cleanConfig, cleanItems, publicCopy } from '../store.js';
import { parseCSV, toCSV } from '../csv.js';
import { FIELDS, COLUMNS, guessField, slug, inCollection } from '../fields.js';
import { trackerFile } from './share.js';

const LOOKS = { brick: 'Bricks', stage: 'Concert', store: 'Toy store', plain: 'Plain' };
/** Starting points. The words are matched against what someone types, so "pokemon cards" finds cards. */
const IDEAS = [
  { name: 'Brick sets', match: 'lego brick block nanoblock', theme: 'brick', noun: 'sets', groupBy: 'theme', fields: ['theme', 'set_number', 'piece_count', 'build_status', 'colour'] },
  { name: 'Kpop merch', match: 'kpop k-pop idol album photocard merch concert lightstick', theme: 'stage', noun: 'pieces', groupBy: 'event', fields: ['group', 'member', 'event', 'type', 'version', 'colour'] },
  { name: 'Fast food toys', match: 'mcdonald happy meal toy kids fast food', theme: 'store', noun: 'toys', groupBy: 'theme', fields: ['theme', 'type', 'colour', 'release_date', 'region'] },
  { name: 'Trading cards', match: 'card pokemon tcg magic yugioh sports', theme: 'plain', noun: 'cards', groupBy: 'theme', fields: ['theme', 'catalog_no', 'version', 'type'], custom: { condition: { label: 'Condition', kind: 'select', options: ['mint', 'near mint', 'played', 'damaged'] }, grade: { label: 'Grade', kind: 'text' } } },
  { name: 'Blind boxes', match: 'blind box figure figurine popmart pop mart labubu sonny angel gacha', theme: 'store', noun: 'figures', groupBy: 'theme', fields: ['theme', 'colour', 'version'], custom: { secret: { label: 'Secret or chase', kind: 'select', options: ['yes', 'no'] } } },
  { name: 'Vinyl and CDs', match: 'vinyl record cd music cassette', theme: 'stage', noun: 'records', groupBy: 'artist_credit', fields: ['artist_credit', 'format', 'version', 'release_date', 'catalog_no', 'colour'] },
  { name: 'Books', match: 'book manga comic novel', theme: 'plain', noun: 'books', groupBy: 'theme', fields: ['theme', 'version', 'release_date'], custom: { author: { label: 'Author', kind: 'text' }, read: { label: 'Read', kind: 'select', options: ['yes', 'reading', 'no'] } } },
  { name: 'Sneakers', match: 'shoe sneaker trainer', theme: 'plain', noun: 'pairs', groupBy: 'type', fields: ['type', 'colour', 'version', 'release_date'], custom: { brand: { label: 'Brand', kind: 'text' }, size: { label: 'Size', kind: 'text' } } },
  { name: 'Plushies', match: 'plush plushie soft toy jellycat stuffed', theme: 'store', noun: 'plushies', groupBy: 'theme', fields: ['theme', 'colour', 'type'], custom: { size: { label: 'Size', kind: 'text' }, name_given: { label: 'Its name', kind: 'text' } } },
  { name: 'Stamps and coins', match: 'stamp coin note currency', theme: 'plain', noun: 'pieces', groupBy: 'region', fields: ['region', 'release_date', 'catalog_no'], custom: { condition: { label: 'Condition', kind: 'text' } } },
];
const CHOICES = ['theme', 'event', 'type', 'colour', 'version', 'section', 'group', 'member', 'artist_credit', 'format', 'region', 'release_date', 'catalog_no', 'set_number', 'piece_count', 'build_status'];

const AI_PROMPT = what => `I am setting up a collection tracker for: ${what || '[describe what you collect]'}.
Suggest the collections and the fields each one needs. Reply with only this JSON and nothing else:
{"title":"My collection","tagline":"one plain sentence","categories":[{"id":"short-id","name":"Name","theme":"plain","noun":"items","blurb":"one plain sentence","groupBy":"theme","fields":["theme","type","colour"],"filters":["theme","type"]}],"fields":{"my_field":{"label":"My field","kind":"text"}}}
Rules: theme is one of brick, stage, store, plain. Ready-made fields are ${CHOICES.join(', ')}. Any other field a collection uses must be described under "fields", with a lowercase id and kind text, number, date, or select (select also has "options":["a","b"]). groupBy is one of that collection's fields. At most 6 collections and 8 fields each.`;

export function setupPage(ctx) {
  const editing = ctx.store.mode === 'my';
  const config = editing ? structuredClone(ctx.store.config) : { title: 'My collection', tagline: '', categories: [], fields: {} };
  config.fields ||= {};
  let start = null; // items to begin with: { config, items }
  const catsBox = h('div', { class: 'cats' }), ideasBox = h('div', { class: 'ideas' });

  function add(idea, name) {
    const nm = name || idea.name; let id = slug(nm) || 'things'; const base = id;
    for (let n = 2; config.categories.some(c => c.id === id); n++) id = `${base}-${n}`;
    Object.assign(config.fields, idea.custom || {});
    const fields = [...idea.fields, ...Object.keys(idea.custom || {})];
    config.categories.push({ id, name: nm, theme: idea.theme, noun: idea.noun, groupBy: idea.groupBy, blurb: '', fields, filters: fields.slice(0, 4) });
    draw();
  }
  function draw() {
    catsBox.replaceChildren(...config.categories.map((c, i) => {
      const chips = [...new Set([...CHOICES, ...Object.keys(config.fields)])].map(f => h('label', { class: 'tick' }, h('input', { type: 'checkbox', checked: c.fields.includes(f), onchange: e => { c.fields = e.target.checked ? [...c.fields, f] : c.fields.filter(x => x !== f); c.filters = c.fields.slice(0, 5); if (!c.fields.includes(c.groupBy)) c.groupBy = c.fields[0] || ''; draw(); } }), h('span', {}, config.fields[f]?.label || FIELDS[f].label)));
      const custom = h('input', { id: `own-${i}`, placeholder: 'Add a field of your own' });
      const addOwn = () => { const label = custom.value.trim(); if (!label) return; const key = slug(label).replace(/-/g, '_'); if (!key || FIELDS[key]?.private || FIELDS[key]?.system) { toast('That name is already in use.'); return; } if (!FIELDS[key]) config.fields[key] ||= { label, kind: 'text' }; if (!c.fields.includes(key)) c.fields.push(key); c.filters = c.fields.slice(0, 5); draw(); };
      custom.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); addOwn(); } });
      return h('section', { class: 'cat-edit', 'data-theme': c.theme },
        h('div', { class: 'fields' },
          h('div', { class: 'field' }, h('label', { for: `n-${i}` }, 'Collection'), h('input', { id: `n-${i}`, value: c.name, oninput: e => { c.name = e.target.value; } })),
          h('div', { class: 'field' }, h('label', { for: `l-${i}` }, 'Look'), h('select', { id: `l-${i}`, value: c.theme, onchange: e => { c.theme = e.target.value; draw(); } }, Object.entries(LOOKS).map(([k, v]) => h('option', { value: k, selected: k === c.theme }, v)))),
          h('div', { class: 'field' }, h('label', { for: `g-${i}` }, 'Group by'), h('select', { id: `g-${i}`, onchange: e => { c.groupBy = e.target.value; } }, h('option', { value: '' }, 'No groups'), c.fields.map(f => h('option', { value: f, selected: f === c.groupBy }, config.fields[f]?.label || FIELDS[f]?.label || f))))),
        h('fieldset', {}, h('legend', {}, 'Fields to track'), h('div', { class: 'ticks' }, chips)),
        h('div', { class: 'link-row' }, h('div', { class: 'field' }, h('label', { for: `own-${i}`, class: 'sr' }, 'Your own field'), custom), h('button', { type: 'button', class: 'btn', onclick: addOwn }, 'Add field'), h('button', { type: 'button', class: 'btn', onclick: () => { config.categories.splice(i, 1); draw(); } }, 'Remove collection')));
    }));
    go.disabled = !config.categories.length;
  }
  function drawIdeas(text) {
    const words = text.toLowerCase().split(/[\s,]+/).filter(w => w.length > 2);
    const fits = words.length ? IDEAS.filter(i => words.some(w => i.match.includes(w.replace(/s$/, '')))) : IDEAS;
    ideasBox.replaceChildren(...fits.map(i => h('button', { type: 'button', class: 'chip', 'data-theme': i.theme, onclick: () => add(i) }, `+ ${i.name}`)),
      words.length ? h('button', { type: 'button', class: 'chip', onclick: () => add({ theme: 'plain', noun: 'items', groupBy: 'type', fields: ['type', 'colour', 'theme'] }, text.trim().slice(0, 40)) }, `+ “${text.trim().slice(0, 40)}” from scratch`) : '');
  }

  const what = h('input', { id: 's-what', placeholder: 'Sneakers, pokemon cards, mugs…', oninput: () => drawIdeas(what.value) });
  const go = h('button', { type: 'button', class: 'btn solid', onclick: async () => {
    if (!config.categories.length) return;
    const clean = cleanConfig(config);
    const items = editing ? ctx.store.items : start ? cleanItems(start.items, clean) : [];
    if (!editing && await loadMine() && !go.dataset.sure) { go.dataset.sure = 1; go.textContent = 'Replace the tracker already in this browser'; toast('You already have a tracker here. Tap again to replace it.'); return; }
    await saveMine(clean, items);
    toast(editing ? 'Tracker updated.' : 'Your tracker is ready.');
    location.hash = '#/my';
  } }, editing ? 'Save changes' : 'Create my tracker');

  const ai = h('textarea', { id: 's-ai', rows: 4, placeholder: 'Paste the reply here' });
  const aiBox = h('details', {}, h('summary', {}, 'Get suggestions from an AI'), h('p', {}, 'Copy the request, give it to Claude or any other assistant, then paste the reply back.'),
    h('div', { class: 'acts' }, h('button', { type: 'button', class: 'btn', onclick: async () => toast(await copy(AI_PROMPT(what.value)) ? 'Request copied.' : 'Copying was blocked by the browser.') }, 'Copy the request')),
    h('div', { class: 'field' }, h('label', { for: 's-ai' }, 'Reply'), ai), h('button', { type: 'button', class: 'btn', onclick: () => {
      try {
        const got = cleanConfig(JSON.parse(ai.value.slice(ai.value.indexOf('{'), ai.value.lastIndexOf('}') + 1)));
        for (const c of got.categories) { c.fields = c.fields.filter(f => (FIELDS[f] && !FIELDS[f].private) || got.fields[f]); c.filters = c.filters.filter(f => c.fields.includes(f)); }
        config.categories = editing ? [...config.categories, ...got.categories.filter(c => !config.categories.some(k => k.id === c.id))] : got.categories;
        Object.assign(config.fields, got.fields); if (!editing) { config.title = got.title; config.tagline = got.tagline; title.value = got.title; tagline.value = got.tagline; }
        draw(); toast(`${plural(got.categories.length, 'collection')} suggested. Change anything you like.`);
      } catch { toast('That reply is not in the right format. Paste all of it, from { to }.'); }
    } }, 'Use the reply'));

  const fileInput = h('input', { type: 'file', id: 's-file', accept: '.json,.csv,.tsv,.txt', class: 'sr', onchange: async () => {
    const f = fileInput.files[0]; if (!f) return; const text = await f.text(); fileInput.value = '';
    if (text.trim().startsWith('{')) {
      try {
        const j = JSON.parse(text), clean = cleanConfig(j.config), items = cleanItems(j.items, clean);
        if (await loadMine() && !confirmReplace.checked) { toast('You already have a tracker here. Tick the box to replace it.'); confirmReplace.parentElement.hidden = false; return; }
        await saveMine(clean, items); toast(`${plural(items.length, 'item')} loaded.`); location.hash = '#/my'; if (editing) ctx.refresh();
      } catch (e) { toast(e instanceof SyntaxError ? 'That file is damaged or is not a tracker file.' : e.message); }
      return;
    }
    sessionStorage.setItem('import', text);
    if (!editing && !await loadMine()) {
      if (!config.categories.length) { toast('Pick a collection first, then choose the spreadsheet again.'); return; }
      await saveMine(cleanConfig(config), []);
    }
    location.hash = '#/my/import';
  } });
  const confirmReplace = h('input', { type: 'checkbox' });

  const fromHere = !editing && h('section', { class: 'step' }, h('h2', {}, 'Start with this catalogue'), h('p', {}, 'Copy a collection from this site with everything marked as not owned, then tick off what you have.'), h('div', { class: 'ideas' }));
  if (fromHere) openStore('public').then(pub => {
    fromHere.lastChild.append(...pub.config.categories.map(c => [c, pub.items.filter(i => inCollection(i, c.id))]).filter(([, l]) => l.length).map(([c, l]) => h('button', { type: 'button', class: 'chip', 'data-theme': c.theme, 'aria-pressed': 'false', onclick: e => {
      if (config.categories.some(k => k.id === c.id)) { toast(`${c.name} is already in your list.`); return; }
      config.categories.push(structuredClone({ ...c, blurb: '' }));
      const fresh = publicCopy(pub.config, l).map(({ quantity, date_acquired, tracking, ordered_on, shipped_on, expected_on, arrived_on, nickname, photo, photo_2, added_on, ...it }) => ({ ...it, have: 'no', collections: c.id, ...(it.build_status ? { build_status: 'not built' } : {}) }));
      start = { items: [...(start?.items || []), ...fresh] };
      e.currentTarget.setAttribute('aria-pressed', 'true'); draw(); toast(`${l.length} items will be copied in.`);
    } }, `${c.name} (${l.length})`)));
  }).catch(() => fromHere.remove());

  const title = h('input', { id: 's-title', value: config.title, oninput: () => { config.title = title.value; } });
  const tagline = h('input', { id: 's-tag', value: config.tagline || '', placeholder: 'Optional', oninput: () => { config.tagline = tagline.value; } });
  const el = h('section', { class: 'page form setup' }, h('h1', {}, editing ? 'Tracker settings' : 'Make your own tracker'),
    h('p', { class: 'lead' }, editing ? 'Rename things, add collections or change what you keep track of.' : 'Choose what you collect. You can change all of this later.'),
    fromHere,
    h('section', { class: 'step' }, h('h2', {}, editing ? 'Add a collection' : 'What do you collect?'), h('div', { class: 'field' }, h('label', { for: 's-what', class: 'sr' }, 'What do you collect?'), what), ideasBox, aiBox),
    catsBox,
    h('section', { class: 'step' }, h('h2', {}, 'Name it'), h('div', { class: 'fields' }, h('div', { class: 'field' }, h('label', { for: 's-title' }, 'Title'), title), h('div', { class: 'field' }, h('label', { for: 's-tag' }, 'One line about it'), tagline)), h('div', { class: 'acts' }, go, editing && h('a', { class: 'btn', href: '#/my' }, 'Cancel'))),
    h('section', { class: 'step' }, h('h2', {}, 'Bring in a list you already have'), h('p', {}, 'Open a tracker file someone sent you, or a spreadsheet saved as CSV. You choose what each column means.'),
      h('label', { class: 'tick', hidden: true }, confirmReplace, h('span', {}, 'Replace the tracker in this browser')),
      h('div', { class: 'acts' }, h('label', { class: 'btn', for: 's-file' }, 'Choose a file'), fileInput)),
    editing && h('section', { class: 'step' }, h('h2', {}, 'Backup and publishing'), h('p', {}, 'The backup holds everything, including prices and uploaded photos, so keep it to yourself. To put your tracker on its own web address, follow "Make your own copy" in the project\'s README and use the two files on the right.'),
      h('div', { class: 'acts' }, h('button', { type: 'button', class: 'btn solid', onclick: () => download('tracker-backup.json', trackerFile(ctx.store.config, ctx.store.items, true), 'application/json') }, 'Download backup'),
        h('button', { type: 'button', class: 'btn', onclick: () => download('config.json', JSON.stringify(ctx.store.config, null, 2), 'application/json') }, 'config.json'),
        h('button', { type: 'button', class: 'btn', onclick: () => download('items.csv', toCSV(publicCopy(ctx.store.config, ctx.store.items), [...COLUMNS.filter(c => !FIELDS[c].private), ...Object.keys(ctx.store.config.fields || {})]), 'text/csv') }, 'items.csv'),
        (() => { const b = h('button', { type: 'button', class: 'btn warn', onclick: async () => { if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Tap again to delete everything'; return; } await deleteMine(); location.hash = '#/'; toast('Tracker deleted.'); } }, 'Delete tracker'); return b; })())));
  draw(); drawIdeas('');
  return { theme: 'home', title: editing ? 'Tracker settings' : 'Make your own tracker', el };
}

/** Matches the columns of a spreadsheet to fields, with a guess to start from. */
export function importPage(ctx) {
  const { store } = ctx, rows = parseCSV(sessionStorage.getItem('import') || '');
  if (rows.length < 2) return { theme: 'home', title: 'Import', el: h('section', { class: 'page narrow' }, h('h1', {}, 'No rows found'), h('p', {}, 'The file needs a header row and at least one item under it.'), h('a', { class: 'btn', href: '#/my/setup' }, 'Choose another file')) };
  const head = rows[0], custom = store.config.fields || {}, used = new Set();
  const map = head.map(name => { let f = custom[slug(name).replace(/-/g, '_')] ? slug(name).replace(/-/g, '_') : guessField(name); if (used.has(f)) f = ''; if (f) used.add(f); return f; });
  const into = h('select', { id: 'i-into' }, store.config.categories.map(c => h('option', { value: c.id }, c.name)));
  const options = v => [h('option', { value: '' }, 'Leave out'), h('option', { value: '+' }, 'Keep as a new field'), ...[...COLUMNS.filter(c => !FIELDS[c].system), ...Object.keys(custom).filter(k => !FIELDS[k])].map(c => h('option', { value: c, selected: c === v }, custom[c]?.label || FIELDS[c].label))];
  const table = h('div', { class: 'map' }, head.map((name, i) => h('div', { class: 'field' }, h('label', { for: `m-${i}` }, name || `Column ${i + 1}`), h('select', { id: `m-${i}`, onchange: e => { map[i] = e.target.value; } }, options(map[i])), h('p', { class: 'aside' }, rows.slice(1).map(r => r[i]).find(Boolean) || 'Empty'))));
  const run = async () => {
    const config = structuredClone(store.config); config.fields ||= {}; const cat = config.categories.find(c => c.id === into.value);
    const keys = map.map((m, i) => { if (m !== '+') return m; const k = slug(head[i]).replace(/-/g, '_') || `field_${i + 1}`; const key = FIELDS[k] ? `${k}_2` : k; config.fields[key] = { label: head[i] || `Column ${i + 1}`, kind: 'text' }; if (!cat.fields.includes(key)) cat.fields.push(key); return key; });
    const fresh = rows.slice(1).map(r => { const it = {}; keys.forEach((k, i) => { if (k && r[i]?.trim()) it[k] = it[k] ? `${it[k]} ${r[i]}` : r[i]; }); it.collections ||= cat.id; it.have ||= 'owned'; return it; }).filter(it => Object.keys(it).length > 2);
    const clean = cleanConfig(config);
    // Collections named in the file that do not exist yet are made on the way in.
    const items = cleanItems([...store.items.map(({ images, groupImage, ...it }) => it), ...fresh], clean);
    for (const id of new Set(items.flatMap(it => (it.collections || '').split(';')).filter(Boolean))) if (!clean.categories.some(c => c.id === id)) clean.categories.push({ ...structuredClone(cat), id, name: id.replace(/-/g, ' ').replace(/^./, c => c.toUpperCase()), theme: 'plain', blurb: '' });
    await saveMine(clean, items); sessionStorage.removeItem('import'); toast(`${plural(fresh.length, 'item')} imported.`); location.hash = `#/my/c/${cat.id}`;
  };
  return { theme: 'home', title: 'Import', el: h('section', { class: 'page form' }, h('h1', {}, `Import ${plural(rows.length - 1, 'row')}`), h('p', { class: 'lead' }, 'Check what each column means. The line under each box is an example from your file.'), h('div', { class: 'field' }, h('label', { for: 'i-into' }, 'Put them in'), into), table, h('div', { class: 'acts sticky' }, h('button', { type: 'button', class: 'btn solid', onclick: run }, 'Import'), h('a', { class: 'btn', href: '#/my' }, 'Cancel'))) };
}
