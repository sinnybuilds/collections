import { h, plural, niceDate } from '../dom.js';
import { inCollection, isOwned, howMany, isOnTheWay } from '../fields.js';
import { brickCity, crowd, storefront, cabinet } from '../art.js';
import { card, photo } from './cards.js';

const total = list => list.filter(isOwned).reduce((n, it) => n + howMany(it), 0);

export function scene(theme, items, opts = {}) {
  if (theme === 'brick') return brickCity(items, opts);
  if (theme === 'stage') return crowd(items, opts);
  const pics = items.filter(i => isOwned(i) && i.images).slice(0, 8);
  if (theme === 'store') return h('div', { class: 'store-scene' }, storefront(), h('div', { class: 'window' }, Array.from({ length: 4 }, (_, i) => h('div', { class: 'spot' }, pics[i] && photo(pics[i], theme)))));
  return cabinet(pics.map(i => i.images[0].thumb));
}

export function home(ctx) {
  const { store, link } = ctx, { config, items } = store;
  const count = total(items);
  const owned = items.filter(isOwned);
  const pictures = owned.filter(i => i.images);
  // Take turns between collections so one big collection does not fill the wall.
  const piles = config.categories.map(c => pictures.filter(i => inCollection(i, c.id)));
  const wall = [];
  for (let i = 0; wall.length < 40 && piles.some(p => p[i]); i++) for (const p of piles) if (p[i] && wall.length < 40 && !wall.includes(p[i])) wall.push(p[i]);

  const recent = [...owned].map((it, i) => ({ it, i })).sort((a, b) => (b.it.added_on || '').localeCompare(a.it.added_on || '') || !!b.it.images - !!a.it.images || b.i - a.i).slice(0, 14).map(x => x.it);
  const coming = items.filter(isOnTheWay).length, wishes = items.filter(i => i.have === 'wishlist' && !isOnTheWay(i)).length;

  const el = h('div', { class: 'home' },
    h('section', { class: 'hero' },
      wall.length >= 12 && h('div', { class: 'wall', 'aria-hidden': 'true' }, h('div', { class: 'tilt' }, wall.map(it => h('div', { class: 'tile' }, photo(it, 'plain', { eager: true }))))),
      h('div', { class: 'hero-text' }, h('h1', {}, config.title), config.tagline && h('p', { class: 'lead' }, config.tagline),
        h('dl', { class: 'counts' },
          h('div', {}, h('dt', {}, 'Things I have'), h('dd', {}, count.toLocaleString())),
          config.categories.map(c => h('div', {}, h('dt', {}, c.name), h('dd', {}, h('a', { href: link(`/c/${c.id}`) }, total(items.filter(i => inCollection(i, c.id))).toLocaleString()))))))),
    h('div', { class: 'worlds' }, config.categories.map((c, i) => {
      const mine = items.filter(it => inCollection(it, c.id)), n = total(mine), all = mine.length;
      return h('section', { class: 'world', 'data-theme': c.theme, style: { '--n': i } },
        h('a', { class: 'world-link', href: link(`/c/${c.id}`), onclick: e => { document.querySelectorAll('.world').forEach(w => w.style.viewTransitionName = ''); e.currentTarget.parentElement.style.viewTransitionName = 'world'; } },
          h('div', { class: 'world-text' }, h('h2', {}, c.name), c.blurb && h('p', {}, c.blurb),
            h('p', { class: 'tally' }, all === 0 ? `No ${c.noun || 'things'} logged yet` : all > n && mine.some(m => m.have === 'no') ? `${n} owned, ${all} in the catalogue` : plural(n, (c.noun || 'things').replace(/s$/, ''), c.noun || 'things')),
            h('span', { class: 'btn' }, 'Open')),
          h('div', { class: 'world-scene' }, scene(c.theme, mine, { groupBy: c.groupBy }))));
    })),
    (recent.length > 0 || coming > 0 || wishes > 0) && h('section', { class: 'recent' },
      h('div', { class: 'row-head' }, h('h2', {}, 'Recently added'), h('p', {}, recent[0]?.added_on && `Last logged ${niceDate(recent[0].added_on)}. `, h('a', { href: link('/tracking') }, `${coming} on the way`), ', ', h('a', { href: link('/wishlist') }, `${wishes} on the wishlist`))),
      h('div', { class: 'rail', tabindex: '0', role: 'group', 'aria-label': 'Recently added items' }, recent.map(it => card(ctx, it)))),
    store.mode === 'public' && h('section', { class: 'invite' }, h('h2', {}, 'Collect something too?'),
      h('p', {}, 'Pick what you want to keep track of and get your own version of this. You can start with this catalogue and tick off what you have.'), h('a', { class: 'btn solid', href: '#/setup' }, 'Make your own tracker')));
  return { theme: 'home', title: '', el };
}
