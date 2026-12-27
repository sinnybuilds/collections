import { h, toast, calm } from './dom.js';
import { openStore, owner } from './store.js';
import { home } from './views/home.js';
import { categoryPage } from './views/category.js';
import { searchPage, wishlistPage, trackingPage } from './views/lists.js';
import { openItem } from './views/item.js';
import { formPage } from './views/form.js';
import { setupPage, importPage } from './views/setup.js';
import { ownerPage } from './views/owner.js';
import { sortPage } from './views/sort.js';
import { roomPage } from './views/room.js';
import { shareDialog } from './views/share.js';

const main = document.getElementById('main'), bar = document.getElementById('bar'), foot = document.getElementById('foot'), sheet = document.getElementById('sheet');
let last = { path: null }, drawing = 0;

function parse() {
  const raw = location.hash.replace(/^#/, '') || '/';
  const [p, q = ''] = raw.split('?');
  const parts = p.split('/').filter(Boolean).map(s => { try { return decodeURIComponent(s); } catch { return s; } });
  let where = 'public', code = '';
  if (parts[0] === 'my') { where = 'my'; parts.shift(); }
  else if (parts[0] === 'shared') { where = 'shared'; code = parts[1] || ''; parts.splice(0, 2); }
  return { where, code, parts, query: new URLSearchParams(q), path: p };
}

function context(store, at) {
  const link = (path, query) => {
    const q = new URLSearchParams(Object.entries(query || {}).filter(([, v]) => v)).toString();
    return `#${store.prefix}${path}${q ? '?' + q : ''}`;
  };
  return {
    store, at, link,
    go: (path, query) => { location.hash = link(path, query); },
    /** Changes the query without a new history entry or a redraw of the page. */
    setQuery(changes) {
      const q = new URLSearchParams(at.query);
      for (const [k, v] of Object.entries(changes)) v ? q.set(k, v) : q.delete(k);
      at.query = q; const s = q.toString();
      history.replaceState(null, '', `#${at.path}${s ? '?' + s : ''}`);
    },
    show(id) { const q = new URLSearchParams(at.query); q.set('item', id); last.pushed = true; location.hash = `#${at.path}?${q}`; },
    hide() {
      if (last.pushed) { last.pushed = false; history.back(); return; }
      this.setQuery({ item: '' }); sheet.close();
    },
    refresh: () => render(true),
  };
}

function setTheme(name) { document.documentElement.dataset.theme = name || 'home'; }

function drawBar(ctx) {
  const { store, link, at } = ctx, { config } = store;
  const select = h('select', { name: 'in', 'aria-label': 'Search in' }, h('option', { value: '' }, 'Everything'), config.categories.map(c => h('option', { value: c.id }, c.name)));
  select.value = at.parts[0] === 'c' ? at.parts[1] : at.query.get('in') || '';
  const input = h('input', { type: 'search', name: 'q', placeholder: 'Name, event, colour', 'aria-label': 'Search the collection', value: at.query.get('q') || '', autocomplete: 'off', enterkeyhint: 'search' });
  const run = () => {
    const q = input.value.trim();
    if (at.parts[0] === 'search') { ctx.setQuery({ q, in: select.value }); dispatchEvent(new CustomEvent('search')); }
    else if (q) { focusAfter = true; ctx.go('/search', { q, in: select.value }); }
  };
  let wait; input.addEventListener('input', () => { clearTimeout(wait); wait = setTimeout(run, 220); });
  select.addEventListener('change', () => {
    if (at.parts[0] === 'c' && !input.value.trim() && select.value) ctx.go(`/c/${select.value}`); else run();
  });
  const mode = h('button', { type: 'button', class: 'item', onclick: () => {
    const next = document.documentElement.dataset.mode === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.mode = next; try { localStorage.setItem('mode', next); } catch { /* private window */ }
    mode.textContent = next === 'dark' ? 'Use light mode' : 'Use dark mode';
  } }, document.documentElement.dataset.mode === 'dark' ? 'Use light mode' : 'Use dark mode');
  const menu = h('div', { id: 'menu', popover: 'auto' },
    config.categories.map(c => h('a', { class: 'item', href: link(`/c/${c.id}`) }, c.name)), h('hr'),
    h('a', { class: 'item', href: link('/wishlist') }, 'Wishlist'), h('a', { class: 'item', href: link('/tracking') }, 'On the way'),
    config.categories.some(c => c.theme === 'stage') && h('a', { class: 'item', href: link('/room') }, 'The room'), h('hr'),
    store.canEdit && h('a', { class: 'item', href: link('/add') }, 'Add an item'),
    h('button', { type: 'button', class: 'item', onclick: () => { menu.hidePopover(); shareDialog(ctx); } }, 'Share'), mode, h('hr'),
    store.mode === 'public' ? h('a', { class: 'item', href: '#/setup' }, 'Make your own tracker') : h('a', { class: 'item', href: '#/' }, 'Back to the original collection'),
    store.mode === 'my' && h('a', { class: 'item', href: '#/my/setup' }, 'Tracker settings'));
  menu.addEventListener('click', e => { if (e.target.closest('a')) menu.hidePopover(); });
  bar.replaceChildren(
    h('a', { class: 'brand', href: link('/') }, config.title),
    h('form', { class: 'find', role: 'search', onsubmit: e => { e.preventDefault(); clearTimeout(wait); run(); } }, select, input),
    h('nav', { 'aria-label': 'Main' },
      h('a', { class: 'wide', href: link('/wishlist'), 'aria-current': at.parts[0] === 'wishlist' && 'page' }, 'Wishlist'),
      h('a', { class: 'wide', href: link('/tracking'), 'aria-current': at.parts[0] === 'tracking' && 'page' }, 'On the way'),
      store.canEdit && h('a', { class: 'add', href: link(at.parts[0] === 'c' ? `/add/${at.parts[1]}` : '/add') }, 'Add'),
      h('button', { type: 'button', class: 'menu', popovertarget: 'menu' }, 'Menu')),
    menu);
  if (focusAfter) { focusAfter = false; input.focus(); input.setSelectionRange(input.value.length, input.value.length); }
}
let focusAfter = false;

function drawFoot(ctx) {
  const { store } = ctx;
  foot.replaceChildren(
    h('p', {}, store.mode === 'my' ? 'This tracker is saved in this browser only. Export a backup from Tracker settings now and then.'
      : store.mode === 'shared' ? 'You are looking at a tracker someone shared with you.'
      : 'A personal, non-profit log. Product photos belong to their shops and labels.'),
    h('p', {}, store.mode === 'public' && h('a', { href: '#/setup' }, 'Make your own tracker'), store.mode === 'public' && h('a', { href: '#/owner' }, owner.get() ? 'Owner settings' : 'Owner')));
}

function page(ctx) {
  const [first, second] = ctx.at.parts;
  if (!first) return home(ctx);
  if (first === 'c' && ctx.store.category(second)) return categoryPage(ctx, ctx.store.category(second));
  if (first === 'sort' && ctx.store.category(second)) return sortPage(ctx, ctx.store.category(second));
  if (first === 'room' && ctx.store.config.categories.some(c => c.theme === 'stage')) return roomPage(ctx, ctx.store.config.categories.find(c => c.theme === 'stage'));
  if (first === 'search') return searchPage(ctx);
  if (first === 'wishlist') return wishlistPage(ctx);
  if (first === 'tracking') return trackingPage(ctx);
  if ((first === 'add' || first === 'edit') && ctx.store.canEdit) return formPage(ctx, first, second);
  if (first === 'setup') return setupPage(ctx);
  if (first === 'import' && ctx.store.mode === 'my') return importPage(ctx);
  if (first === 'owner' && ctx.store.mode === 'public') return ownerPage(ctx);
  return { theme: 'home', title: 'Not here', el: h('section', { class: 'page narrow' }, h('h1', {}, 'Nothing at this address'), h('p', {}, 'The link may be old, or the item moved.'), h('a', { class: 'btn', href: ctx.link('/') }, 'Go to the collection')) };
}

async function render(force) {
  const at = parse(), turn = ++drawing;
  let store;
  try { store = await openStore(at.where, at.code); }
  catch (e) {
    console.error(e);
    main.replaceChildren(h('section', { class: 'page narrow' }, h('h1', {}, at.where === 'shared' ? 'This share link is damaged' : 'The collection did not load'),
      h('p', {}, at.where === 'shared' ? 'Part of the link is missing. Ask for it again.' : 'Check your connection and try again.'),
      h('button', { class: 'btn', onclick: () => location.reload() }, 'Try again')));
    return;
  }
  if (turn !== drawing) return;
  if (!store) { location.replace('#/setup'); return; }
  const ctx = context(store, at);

  // Only the item sheet changed, so leave the page and its scroll position alone.
  if (!force && last.path === at.path) {
    const other = new URLSearchParams(at.query), before = new URLSearchParams(last.query);
    other.delete('item'); before.delete('item');
    if (other.toString() === before.toString()) { last.query = at.query; last.ctx.at.query = at.query; showSheet(last.ctx); return; }
  }
  const keep = last.path === at.path ? scrollY : null;
  const draw = () => {
    const view = page(ctx);
    setTheme(view.theme);
    document.title = view.title ? `${view.title} · ${store.config.title}` : store.config.title;
    drawBar(ctx); drawFoot(ctx);
    main.replaceChildren(view.el);
    document.documentElement.style.scrollBehavior = 'auto';
    scrollTo(0, keep ?? 0);
    document.documentElement.style.scrollBehavior = '';
    view.ready?.();
  };
  const first = last.path === null;
  const pushed = last.pushed;
  last = { path: at.path, query: at.query, ctx, pushed: at.query.get('item') ? pushed : false };
  if (document.startViewTransition && !first && !calm() && keep === null && !focusAfter) {
    const t = document.startViewTransition(draw); t.ready.catch(() => {}); await t.updateCallbackDone;
  } else draw();
  if (!first && keep === null && !main.contains(document.activeElement) && !bar.contains(document.activeElement)) main.focus({ preventScroll: true });
  showSheet(ctx);
}

function showSheet(ctx) {
  const id = ctx.at.query.get('item'), it = id && ctx.store.byId(id);
  if (it) openItem(ctx, sheet, it); else { if (sheet.open) sheet.close(); if (id) toast('That item is no longer in the collection.'); }
}
sheet.addEventListener('cancel', e => { e.preventDefault(); last.ctx.hide(); });
sheet.addEventListener('click', e => { if (e.target === sheet) last.ctx.hide(); });
addEventListener('hashchange', () => render());
addEventListener('keydown', e => {
  if (e.key === '/' && !/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName) && !document.querySelector('dialog[open]')) { e.preventDefault(); bar.querySelector('input[type=search]').focus(); }
});
render();
