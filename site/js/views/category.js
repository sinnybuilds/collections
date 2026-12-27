import { h, plural } from '../dom.js';
import { inCollection, isOwned } from '../fields.js';
import { scene } from './home.js';
import { card } from './cards.js';
import { STATES, inState, SORTS, values, fieldDef } from './filter.js';

export function categoryPage(ctx, cat) {
  const { store, at, link } = ctx, { config } = store;
  const items = store.items.filter(it => inCollection(it, cat.id));
  const get = k => at.query.get(k) || '';
  const groupKey = cat.groupBy;

  const pickGroup = name => { ctx.setQuery({ [groupKey]: name }); sync(); draw(); jump(); };
  const art = scene(cat.theme, items, { groupBy: groupKey, onpick: cat.theme === 'brick' ? pickGroup : it => ctx.show(it.id) });
  const hint = h('p', { class: 'hint', 'aria-live': 'polite' });
  if (cat.theme === 'brick') {
    const rest = items.length ? 'Tap a tower to see its figures.' : '';
    hint.textContent = rest;
    art.addEventListener('tower', e => { hint.textContent = e.detail ? `${e.detail.name}: ${e.detail.n} ${e.detail.n === 1 ? 'figure' : 'figures'}, ${e.detail.built} built` : rest; });
  } else if (cat.theme === 'stage' && items.length) hint.textContent = 'Each light is one piece from the catalogue. Tap one to see it.';

  const states = STATES.filter(([s]) => !s || items.some(it => inState(it, s)));
  const seg = states.length > 2 && h('div', { class: 'seg', role: 'group', 'aria-label': 'Show' }, states.map(([s, name]) =>
    h('button', { type: 'button', 'data-s': s, onclick: () => { ctx.setQuery({ have: s }); sync(); draw(); } }, name, h('span', {}, items.filter(it => inState(it, s)).length))));
  const picks = [...new Set([groupKey, ...(cat.filters || [])])].filter(Boolean).map(k => [k, values(items, k)]).filter(([, v]) => v.length > 1);
  const selects = picks.map(([k, v]) => {
    const def = fieldDef(config, k);
    return h('select', { 'aria-label': def.label, 'data-k': k, onchange: e => { ctx.setQuery({ [k]: e.target.value }); sync(); draw(); } }, h('option', { value: '' }, `${def.label}: any`), v.map(([name, n]) => h('option', { value: name }, `${name} (${n})`)));
  });
  const sort = h('select', { 'aria-label': 'Sort by', onchange: e => { ctx.setQuery({ sort: e.target.value }); draw(); } }, Object.entries(SORTS).map(([k, [name]]) => h('option', { value: k }, name)));
  const clear = h('button', { type: 'button', class: 'text', onclick: () => { ctx.setQuery({ have: '', ...Object.fromEntries(picks.map(([k]) => [k, ''])) }); sync(); draw(); } }, 'Clear filters');
  const tools = h('div', { class: 'tools' }, seg, h('div', { class: 'picks' }, selects, items.length > 8 && sort, clear));
  const shelf = h('div', { class: 'shelf' });
  const jump = () => tools.scrollIntoView({ block: 'start', behavior: 'smooth' });

  function sync() {
    seg && seg.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.s === get('have'))));
    selects.forEach(s => { s.value = get(s.dataset.k); s.classList.toggle('set', !!s.value); });
    sort.value = get('sort');
    clear.hidden = !get('have') && !picks.some(([k]) => get(k));
  }

  function draw() {
    let shown = items.filter(it => inState(it, get('have')) && picks.every(([k]) => !get(k) || it[k] === get(k)));
    const by = SORTS[get('sort')]?.[1];
    if (by) shown = [...shown].sort(by);
    if (!items.length) { shelf.replaceChildren(empty(ctx, cat)); return; }
    if (!shown.length) { shelf.replaceChildren(h('div', { class: 'none' }, h('h2', {}, 'Nothing matches those filters'), h('button', { class: 'btn', onclick: () => clear.click() }, 'Clear filters'))); return; }
    if (by || !groupKey) { shelf.replaceChildren(h('div', { class: 'grid' }, shown.map(it => card(ctx, it, cat.id)))); return; }
    const groups = new Map();
    for (const it of shown) { const k = it[groupKey] || ''; groups.has(k) ? groups.get(k).push(it) : groups.set(k, [it]); }
    const blocks = [...groups].sort((a, b) => !a[0] - !b[0]);
    // Big groups get their own heading. Many small groups flow together, each led by a label tile.
    const small = shown.length / blocks.length < 9 && blocks.length > 1;
    const label = (name, list) => {
      const all = items.filter(i => (i[groupKey] || '') === name), have = all.filter(isOwned).length;
      const built = all.filter(i => i.build_status === 'built').length;
      const line = all.some(i => i.build_status) ? `${built} of ${all.length} built` : have < all.length ? `${have} of ${all.length} owned` : plural(list.length, 'item');
      return [h('h2', {}, name || 'Everything else'), h('p', {}, line), h('span', { class: 'meter', style: { '--p': (all.some(i => i.build_status) ? built : have) / all.length } })];
    };
    shelf.replaceChildren(small
      ? h('div', { class: 'grid' }, blocks.map(([name, list]) => [h('div', { class: 'label' }, list[0].groupImage && h('img', { src: list[0].groupImage.thumb, alt: `${name} together`, loading: 'lazy' }), h('div', {}, label(name, list))), list.map(it => card(ctx, it, cat.id))]))
      : h('div', {}, blocks.map(([name, list]) => h('section', { class: 'group' }, h('header', {}, label(name, list)), h('div', { class: 'grid' }, list.map(it => card(ctx, it, cat.id)))))));
  }

  const owned = items.filter(isOwned).length;
  const cats = config.categories, next = cats[(cats.indexOf(cat) + 1) % cats.length];
  const el = h('article', { class: `category t-${cat.theme}` },
    cats.length > 1 && h('nav', { class: 'hop', 'aria-label': 'Collections' }, cats.map(c => h('a', { href: link(`/c/${c.id}`), 'aria-current': c === cat && 'page' }, c.name))),
    h('header', { class: 'cat-head' }, h('div', { class: 'cat-text' }, h('h1', {}, cat.name), cat.blurb && h('p', { class: 'lead' }, cat.blurb),
      cat.theme === 'store' && menuBoard(items), hint,
      h('div', { class: 'acts' }, store.canEdit && h('a', { class: 'btn solid', href: link(`/add/${cat.id}`) }, `Add to ${cat.name}`),
        cat.theme === 'stage' && items.some(isOwned) && h('a', { class: 'btn', href: link('/room') }, 'Visit the room'),
        items.length > 0 && store.canEdit && h('a', { class: 'btn', href: link(`/sort/${cat.id}`) }, 'Sort by swiping'))),
      h('div', { class: 'cat-scene' }, art)),
    items.length > 0 && tools, h('p', { class: 'sr', role: 'status' }, `${owned} owned of ${items.length}`), shelf,
    next !== cat && h('p', { class: 'onward' }, h('a', { class: 'btn', href: link(`/c/${next.id}`) }, `Next: ${next.name}`)));
  sync(); draw();
  return { theme: cat.theme, title: cat.name, el };
}

/** The store's stats are written up like the menu above a counter. */
function menuBoard(items) {
  const line = (name, s) => h('div', {}, h('dt', {}, name), h('dd', {}, items.filter(it => inState(it, s)).length));
  return h('dl', { class: 'board' }, line('On display', 'owned'), line('On the way', 'way'), line('Wishlist', 'wishlist'));
}

function empty(ctx, cat) {
  const can = ctx.store.canEdit;
  return h('div', { class: 'grid empty' }, h('div', { class: 'note' }, h('h2', {}, `No ${cat.noun || 'items'} here yet`),
    h('p', {}, can ? 'Paste a listing link or type a name to log the first one.' : 'They will show up here once they are logged.'),
    can && h('a', { class: 'btn solid', href: ctx.link(`/add/${cat.id}`) }, 'Add the first one')), Array.from({ length: 6 }, () => h('div', { class: 'card vacant', 'aria-hidden': 'true', 'data-theme': cat.theme }, h('div', { class: 'pic' }))));
}
