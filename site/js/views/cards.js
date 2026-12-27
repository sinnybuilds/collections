import { h, safeUrl } from '../dom.js';
import { list, titleOf, isOwned, isOnTheWay, howMany } from '../fields.js';
import { placeholder } from '../art.js';

/** An image that falls back to the next source, then to a drawn placeholder. */
export function photo(it, theme, { size = 'thumb', eager = false } = {}) {
  const sources = (it.images || []).map(i => ({ src: safeUrl(i[size]), w: i.w, h: i.h })).filter(i => i.src);
  if (!sources.length) return placeholder(it, theme);
  let n = 0;
  const img = h('img', { src: sources[0].src, alt: titleOf(it), loading: eager ? null : 'lazy', decoding: 'async', width: sources[0].w, height: sources[0].h });
  img.addEventListener('error', () => { if (++n < sources.length) img.src = sources[n].src; else img.replaceWith(placeholder(it, theme)); });
  return img;
}

export const themeOf = (ctx, it, here) => (ctx.store.category(here) || ctx.store.category(list(it.collections)[0]))?.theme || 'plain';

export function stateLabel(it) {
  if (isOnTheWay(it)) return it.tracking[0].toUpperCase() + it.tracking.slice(1);
  if (it.have === 'wishlist') return 'Wishlist';
  if (it.have === 'no') return 'Not owned';
  return '';
}

export function card(ctx, it, here) {
  const theme = themeOf(ctx, it, here);
  const others = list(it.collections).filter(c => c !== here).map(c => ctx.store.category(c)?.name).filter(Boolean);
  const title = titleOf(it), state = stateLabel(it);
  // The nickname leads, with the official name right under it.
  const under = it.nickname && it.official_name ? it.official_name : it.event && it.event !== title ? it.event : it.theme || '';
  const small = [it.version, it.colour, it.type].filter(Boolean).slice(0, 2).join(', ');
  const q = new URLSearchParams(ctx.at.query); q.set('item', it.id);
  return h('a', { class: `card ${isOwned(it) ? 'has' : 'hasnt'}`, href: `#${ctx.at.path}?${q}`, 'data-theme': theme, onclick: e => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); ctx.show(it.id); } },
    h('div', { class: 'pic' }, photo(it, theme), state && h('span', { class: `state ${isOnTheWay(it) ? 'moving' : ''}` }, state), howMany(it) > 1 && isOwned(it) && h('span', { class: 'qty' }, `×${howMany(it)}`)),
    h('div', { class: 'cap' }, h('strong', {}, title), under && h('span', {}, under), small && h('span', { class: 'small' }, small),
      others.length > 0 && here && h('span', { class: 'also' }, `Also in ${others.join(', ')}`)));
}
