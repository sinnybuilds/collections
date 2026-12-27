import { h, plural, niceDate } from '../dom.js';
import { inCollection, isOnTheWay, titleOf, list } from '../fields.js';
import { card, photo, themeOf } from './cards.js';
import { search, STATES, inState } from './filter.js';

export function searchPage(ctx) {
  const { store, at } = ctx, out = h('div', { class: 'shelf' }), head = h('h1', {}), seg = h('div', { class: 'seg', role: 'group', 'aria-label': 'Show' });
  const el = h('section', { class: 'page' }, head, seg, out);
  function draw() {
    const q = at.query.get('q') || '', where = at.query.get('in') || '', state = at.query.get('have') || '', cat = store.category(where);
    const hits = search(store.items.filter(it => !cat || inCollection(it, where)), q, store.config), shown = hits.filter(it => inState(it, state));
    head.textContent = q ? `${plural(hits.length, 'match', 'matches')} for “${q}”${cat ? ` in ${cat.name}` : ''}` : 'Type something to search';
    const states = STATES.filter(([s]) => !s || hits.some(it => inState(it, s)));
    seg.hidden = states.length < 3 || !q;
    seg.replaceChildren(...states.map(([s, name]) => h('button', { type: 'button', 'aria-pressed': String(s === state), onclick: () => { ctx.setQuery({ have: s }); draw(); } }, name, h('span', {}, hits.filter(it => inState(it, s)).length))));
    out.replaceChildren(!q ? h('p', {}, 'Search covers nicknames, official names, events, colours, types and catalogue numbers.')
      : shown.length ? h('div', { class: 'grid' }, shown.slice(0, 240).map(it => card(ctx, it, cat?.id)))
      : h('div', { class: 'none' }, h('p', {}, cat ? `Nothing in ${cat.name}. ` : 'Try fewer words, or part of the name.'), cat && h('button', { class: 'btn', onclick: () => ctx.go('/search', { q }) }, 'Search everything')));
  }
  const again = () => el.isConnected ? draw() : removeEventListener('search', again);
  addEventListener('search', again); draw();
  return { theme: 'home', title: 'Search', el };
}

export function wishlistPage(ctx) {
  const { store } = ctx, items = store.items.filter(it => inState(it, 'wishlist'));
  const el = h('section', { class: 'page' }, h('h1', {}, 'Wishlist'), h('p', { class: 'lead' }, items.length ? `${plural(items.length, 'thing')} still to find.` : 'Nothing on the wishlist right now.'),
    store.config.categories.map(c => { const mine = items.filter(it => list(it.collections)[0] === c.id); return mine.length > 0 && h('section', { class: 'group' }, h('header', {}, h('h2', {}, c.name)), h('div', { class: 'grid' }, mine.map(it => card(ctx, it, c.id)))); }),
    items.some(it => !list(it.collections).length) && h('div', { class: 'grid' }, items.filter(it => !list(it.collections).length).map(it => card(ctx, it))));
  return { theme: 'home', title: 'Wishlist', el };
}

const STEPS = [['ordered', 'Ordered'], ['paid', 'Paid'], ['shipped', 'Shipped'], ['at forwarder', 'At forwarder'], ['arrived', 'Arrived']];
export function trackingPage(ctx) {
  const { store } = ctx, coming = store.items.filter(isOnTheWay);
  const landed = store.items.filter(it => it.tracking === 'arrived').sort((a, b) => (b.arrived_on || '').localeCompare(a.arrived_on || '')).slice(0, 12);
  const row = it => {
    const at = STEPS.findIndex(([s]) => s === it.tracking), late = it.expected_on && it.tracking !== 'arrived' && it.expected_on < new Date().toISOString().slice(0, 10);
    return h('li', {}, h('a', { class: 'parcel', href: ctx.link('/tracking', { item: it.id }), onclick: e => { e.preventDefault(); ctx.show(it.id); } },
      h('div', { class: 'pic' }, photo(it, themeOf(ctx, it))),
      h('div', { class: 'cap' }, h('strong', {}, titleOf(it)), h('span', {}, [it.event, it.seller].filter(Boolean).join(', ')),
        it.expected_on && it.tracking !== 'arrived' && h('span', { class: late ? 'late' : '' }, `${late ? 'Was expected' : 'Expected'} ${niceDate(it.expected_on)}`), it.arrived_on && h('span', {}, `Arrived ${niceDate(it.arrived_on)}`)),
      h('ol', { class: 'steps', 'aria-label': `Status: ${it.tracking}` }, STEPS.map(([, name], i) => h('li', { class: i <= at ? 'done' : '', 'aria-current': i === at && 'step' }, name)))));
  };
  const el = h('section', { class: 'page' }, h('h1', {}, 'On the way'),
    coming.length ? h('ul', { class: 'parcels' }, coming.map(row)) : h('p', { class: 'lead' }, 'No parcels on the way.'),
    landed.length > 0 && [h('h2', {}, 'Arrived lately'), h('ul', { class: 'parcels' }, landed.map(row))]);
  return { theme: 'home', title: 'On the way', el };
}
