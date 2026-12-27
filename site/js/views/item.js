import { h, safeUrl, toast, copy, niceDate, calm } from '../dom.js';
import { list, titleOf, FIELDS } from '../fields.js';
import { owner } from '../store.js';
import { photo, themeOf, stateLabel } from './cards.js';
import { fieldDef } from './filter.js';

const SKIP = new Set(['id', 'collections', 'have', 'nickname', 'official_name', 'listing_url', 'image_url', 'photo', 'photo_2', 'group_photo', 'images', 'groupImage', 'notes', 'tags', 'added_on']);

export function openItem(ctx, sheet, it) {
  const { store } = ctx, theme = themeOf(ctx, it, ctx.at.parts[0] === 'c' ? ctx.at.parts[1] : null);
  const cats = list(it.collections).map(c => store.category(c)).filter(Boolean);
  const title = titleOf(it), state = stateLabel(it), listing = safeUrl(it.listing_url);
  const stage = h('div', { class: 'big' }, photo(it, theme, { size: 'full', eager: true }));
  const thumbs = (it.images || []).length > 1 && h('div', { class: 'thumbs' }, it.images.map((im, i) => h('button', { type: 'button', 'aria-label': `Photo ${i + 1}`, 'aria-pressed': String(i === 0), onclick: e => {
    stage.replaceChildren(photo({ ...it, images: [im] }, theme, { size: 'full', eager: true }));
    thumbs.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b === e.currentTarget)));
  } }, h('img', { src: safeUrl(im.thumb), alt: '', onerror: e => { e.target.parentElement.remove(); if (thumbs.children.length < 2) thumbs.remove(); } }))));

  const known = Object.keys(FIELDS).concat(Object.keys(store.config.fields || {}));
  const facts = h('dl', { class: 'facts' });
  const fact = k => { const d = fieldDef(store.config, k); const v = it[k]; facts.append(h('div', { class: d.private ? 'private' : '' }, h('dt', {}, d.label), h('dd', {}, d.kind === 'date' ? niceDate(v) : d.kind === 'url' && safeUrl(v) ? h('a', { href: safeUrl(v), target: '_blank', rel: 'noopener noreferrer' }, 'Open link') : String(v)))); };
  [...new Set(known)].filter(k => it[k] && !SKIP.has(k) && it[k] !== title).forEach(fact);

  // The cards behind the sheet give the order for the arrows.
  const around = [...document.querySelectorAll('#main .card[href], #main .parcel')].map(a => new URLSearchParams(a.getAttribute('href').split('?')[1]).get('item'));
  const at = around.indexOf(it.id), step = d => { const id = around[at + d]; if (id) { ctx.setQuery({ item: id }); openItem(ctx, sheet, store.byId(id)); } };
  const share = async () => {
    const url = location.href;
    if (navigator.share && matchMedia('(pointer: coarse)').matches) { try { await navigator.share({ title, url }); } catch { /* closed */ } }
    else toast(await copy(url) ? 'Link copied.' : 'Copy the link from the address bar.');
  };
  const fees = store.mode === 'public' && owner.get()?.url && h('button', { type: 'button', class: 'btn', onclick: async e => {
    const b = e.currentTarget; b.disabled = true;
    try {
      const { item } = await owner.call('private', { id: it.id });
      const keys = Object.keys(item).filter(k => item[k] !== '' && fieldDef(store.config, k).private);
      keys.forEach(k => { it = { ...it, [k]: item[k] }; fact(k); });
      const sum = ['price_paid', 'shipping_cost', 'other_fees'].reduce((n, k) => n + (parseFloat(item[k]) || 0), 0);
      if (sum) facts.append(h('div', { class: 'private' }, h('dt', {}, 'Total cost'), h('dd', {}, `${sum.toFixed(2)} ${item.currency || ''}`.trim())));
      keys.length ? b.remove() : (b.textContent = 'No prices logged');
    } catch (err) { b.disabled = false; toast(err.message); }
  } }, 'Show what I paid');

  sheet.dataset.theme = theme;
  sheet.setAttribute('aria-label', title);
  sheet.onkeydown = e => { if (e.target.closest('input,select,textarea')) return; if (e.key === 'ArrowRight') step(1); if (e.key === 'ArrowLeft') step(-1); };
  sheet.replaceChildren(h('div', { class: 'item-sheet' },
    h('div', { class: 'sheet-bar' }, h('button', { type: 'button', class: 'round', 'aria-label': 'Previous item', disabled: at <= 0, onclick: () => step(-1) }, '‹'), h('button', { type: 'button', class: 'round', 'aria-label': 'Next item', disabled: at < 0 || at >= around.length - 1, onclick: () => step(1) }, '›'), h('button', { type: 'button', class: 'round close', 'aria-label': 'Close', onclick: () => ctx.hide() }, '×')),
    h('div', { class: 'pics' }, stage, thumbs),
    h('div', { class: 'words' }, state && h('p', { class: 'state' }, state), h('h2', {}, title), it.nickname && it.official_name && h('p', { class: 'official' }, it.official_name),
      cats.length > 0 && h('p', { class: 'in' }, cats.length > 1 ? 'In ' : '', cats.map(c => h('a', { class: 'chip', href: ctx.link(`/c/${c.id}`), 'data-theme': c.theme }, c.name))),
      it.notes && h('p', { class: 'notes' }, it.notes), facts,
      it.tags && h('p', { class: 'tags' }, list(it.tags).map(t => h('a', { class: 'chip', href: ctx.link('/search', { q: t }) }, t.replace(/-/g, ' ')))),
      h('div', { class: 'acts' }, listing && h('a', { class: 'btn solid', href: listing, target: '_blank', rel: 'noopener noreferrer' }, 'See the listing'), h('button', { type: 'button', class: 'btn', onclick: share }, 'Share'), store.canEdit && h('a', { class: 'btn', href: ctx.link(`/edit/${encodeURIComponent(it.id)}`) }, 'Edit'), fees))));
  if (!sheet.open) { sheet.showModal(); if (!calm()) sheet.animate([{ opacity: 0, transform: 'translateY(28px) scale(.985)' }, { opacity: 1, transform: 'none' }], { duration: 380, easing: 'cubic-bezier(.2,.8,.2,1)' }); }
  sheet.scrollTop = 0; sheet.focus();
}
