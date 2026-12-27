import { h, toast, calm, copy, plural } from '../dom.js';
import { titleOf, isOwned, inCollection } from '../fields.js';
import { owner, edits, loadGuide } from '../store.js';
import { photo } from './cards.js';
import { sectionsOf, guesses, asksEvent, matches, eventsFor, isPlush, isPenpen, noEvent } from '../sorting.js';

const keep = { get: k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set: (k, v) => localStorage.setItem(k, JSON.stringify(v)) };

/** Swipe through a collection one card at a time: right for yes, left for no. */
export function sortPage(ctx, cat) {
  const { store } = ctx, key = cat.groupBy || 'type', mark = `sorted:${store.mode}:${cat.id}`;
  if (!store.canEdit) return locked(ctx, cat);
  const all = store.items.filter(it => inCollection(it, cat.id));
  const done = new Set(keep.get(mark) || []), added = [], trail = [];
  const decks = [
    ['mine', 'Things I have', isOwned], ['plush', 'My plushies', it => isOwned(it) && isPlush(it) && (cat.theme !== 'stage' || isPenpen(it))],
    ['where', 'Mine with no event yet', it => isOwned(it) && noEvent(it)], ['all', 'Everything', () => true],
  ].map(([id, name, test]) => ({ id, name, items: all.filter(test) })).filter(d => d.items.length);
  let deck = decks.find(d => d.id === ctx.at.query.get('deck')) || decks[0], queue = [], it = null, order = [], turn = 0, options = [], guide = [], step = 'section', picked = '';

  const pick = h('select', { 'aria-label': 'What to sort', onchange: e => { deck = decks.find(d => d.id === e.target.value); ctx.setQuery({ deck: deck.id }); fill(); } });
  const count = h('p', { class: 'aside', role: 'status' }), bar = h('span', { class: 'meter' });
  const back = h('button', { type: 'button', class: 'btn', onclick: undo }, 'Undo');
  const table = h('div', { class: 'table' }), ask = h('h2', { 'aria-live': 'polite' }), tray = h('div', { class: 'tray' });
  const no = h('button', { type: 'button', class: 'btn', onclick: () => fling(-1) }, 'No'), later = h('button', { type: 'button', class: 'btn', onclick: skip }, 'Skip'), yes = h('button', { type: 'button', class: 'btn solid', onclick: () => fling(1) }, 'Yes');
  const acts = h('div', { class: 'swipe-acts' }, no, later, yes), sync = h('div', { class: 'sync' });
  const board = h('div', { class: 'board-sort' }, ask, table, acts, tray);

  function fill() {
    queue = deck.items.filter(i => !done.has(i.id)); trail.length = 0; next();
  }
  function next() { it = queue[0]; turn = 0; step = 'section'; picked = ''; if (it) order = guesses(it, sectionsOf(all, key, added), key); draw(); }

  function draw() {
    const total = deck.items.length, left = queue.length;
    pick.replaceChildren(...decks.map(d => h('option', { value: d.id }, `${d.name} (${d.items.filter(i => !done.has(i.id)).length} left)`))); pick.value = deck.id;
    count.textContent = `${total - left} of ${total} sorted`; bar.style.setProperty('--p', total ? (total - left) / total : 0);
    back.disabled = !trail.length; drawSync();
    if (!it) {
      board.replaceChildren(h('div', { class: 'none' }, h('h2', {}, total ? 'All sorted' : 'Nothing here to sort'),
        h('p', {}, 'Pick another pile above, or see how it looks now.'),
        h('div', { class: 'acts' }, h('a', { class: 'btn solid', href: ctx.link(`/c/${cat.id}`) }, `See ${cat.name}`), cat.theme === 'stage' && h('a', { class: 'btn', href: ctx.link('/room') }, 'See the room'),
          total > 0 && h('button', { type: 'button', class: 'btn', onclick: () => { deck.items.forEach(i => done.delete(i.id)); keep.set(mark, [...done]); fill(); } }, 'Go through them again'))));
      return;
    }
    if (!board.contains(table)) board.replaceChildren(ask, table, acts, tray);
    step === 'section' ? drawSection() : drawEvent();
  }

  const face = (thing, extra) => h('div', { class: 'swipe', tabindex: '-1' }, h('div', { class: 'pic' }, photo(thing, cat.theme, { eager: true })),
    h('span', { class: 'stamp yes', 'aria-hidden': 'true' }, 'Yes'), h('span', { class: 'stamp no', 'aria-hidden': 'true' }, 'No'), h('div', { class: 'cap' }, extra));

  function drawSection() {
    const guess = order[turn];
    ask.replaceChildren(...(guess ? ['Is this ', h('mark', {}, guess), '?'] : ['Where does this go?']));
    const front = face(it, [h('strong', {}, titleOf(it)), it.event && h('span', {}, noEvent(it) ? 'Event not known yet' : it.event)]);
    const under = queue[1] && h('div', { class: 'swipe under', 'aria-hidden': 'true' }, h('div', { class: 'pic' }, photo(queue[1], cat.theme, { eager: true })));
    table.className = 'table one'; table.replaceChildren(...[under, front].filter(Boolean));
    drag(front); no.hidden = yes.hidden = !guess;
    const chips = [...order].sort((a, b) => a.localeCompare(b)).map(s => h('button', { type: 'button', class: 'bin', 'aria-pressed': String(it[key] === s), onclick: () => file(s) }, s));
    tray.replaceChildren(h('p', { class: 'aside' }, 'Or tap where it goes'), h('div', { class: 'bins' }, chips), maker('New category', name => { added.push(name); file(name); }),
      !noEvent(it) && h('button', { type: 'button', class: 'text', onclick: () => { picked = it[key] || order[0]; toEvents(); } }, 'The event is wrong'));
  }

  function file(section) { picked = section; if (asksEvent(it)) toEvents(); else commit({ [key]: section }); }
  function toEvents() { step = 'event'; turn = 0; options = matches(it, all, guide); draw(); }

  function drawEvent() {
    const c = options[turn];
    ask.textContent = c ? 'Is it this one?' : 'Which event is it from?';
    const mine = h('div', { class: 'swipe still' }, h('div', { class: 'pic' }, photo(it, cat.theme, { eager: true, size: 'full' })), h('div', { class: 'cap' }, h('span', {}, 'Yours'), h('strong', {}, titleOf(it))));
    const front = c && face({ ...c, id: c.name, official_name: c.name, type: 'merch' }, [h('span', {}, c.event || 'Event not listed'), c.taken && h('span', { class: 'also' }, 'Already in your log'), h('strong', {}, c.name), c.listing_url && h('a', { href: c.listing_url, target: '_blank', rel: 'noopener noreferrer' }, 'See the listing')]);
    table.className = 'table two'; table.replaceChildren(...[mine, front].filter(Boolean));
    if (front) drag(front); no.hidden = yes.hidden = !c;
    const events = h('select', { 'aria-label': 'Pick the event', onchange: e => e.target.value && commit({ [key]: picked, event: e.target.value }) }, h('option', { value: '' }, 'Pick the event from a list'), eventsFor(all, guide).map(n => h('option', { value: n }, n)));
    tray.replaceChildren(c && h('p', { class: 'aside' }, `Listing ${turn + 1} of ${options.length}`), h('div', { class: 'picks' }, events,
      c?.taken && h('button', { type: 'button', class: 'btn', onclick: () => commit({ tags: [it.tags, `duplicate-of:${c.id}`].filter(Boolean).join(';') }) }, 'Same one, logged twice'),
      c?.event && h('button', { type: 'button', class: 'btn', onclick: () => commit({ [key]: picked, event: c.event }) }, 'Same event, different item'),
      h('button', { type: 'button', class: 'btn', onclick: () => commit({ [key]: picked }) }, 'Not sure, leave the event')), maker('New event', name => commit({ [key]: picked, event: name })));
  }

  function maker(label, use) {
    const input = h('input', { 'aria-label': label, placeholder: label, autocomplete: 'off', maxlength: 120 });
    return h('form', { class: 'maker', onsubmit: e => { e.preventDefault(); const v = input.value.trim(); if (v) use(v); } }, input, h('button', { class: 'btn' }, 'Add'));
  }

  function answer(way) {
    if (step === 'section') { if (way > 0) return file(order[turn]); turn++; return draw(); }
    const c = options[turn];
    if (way < 0) { turn++; return draw(); }
    const changes = { [key]: picked };
    if (c.event) changes.event = c.event;
    // A made-up description gives way to the shop's own name. A real one stays.
    if (c.name && (/^descriptive name/i.test(it.notes || '') || !it.official_name)) { changes.official_name = c.name; if (!it.nickname && it.official_name) changes.nickname = it.official_name; }
    if (c.listing_url && !it.listing_url) changes.listing_url = c.listing_url;
    commit(changes);
  }

  async function commit(changes) {
    const now = it, before = Object.fromEntries(Object.keys(changes).map(k => [k, now[k] || '']));
    const real = Object.fromEntries(Object.entries(changes).filter(([k, v]) => v !== before[k]));
    trail.push({ id: now.id, before: Object.fromEntries(Object.keys(real).map(k => [k, before[k]])) });
    done.add(now.id); keep.set(mark, [...done]); queue.shift(); next();
    if (Object.keys(real).length) { await store.patch(now.id, real); send(); }
  }
  function skip() { if (queue.length > 1) queue.push(queue.shift()); else toast('This is the last one in the pile.'); next(); }
  async function undo() {
    const last = trail.pop(); if (!last) return;
    done.delete(last.id); keep.set(mark, [...done]);
    queue = [store.byId(last.id), ...queue.filter(q => q.id !== last.id)];
    if (Object.keys(last.before).length) { await store.patch(last.id, last.before); send(); }
    next();
  }

  /* Dragging. Sideways only, so the page still scrolls under a thumb. */
  let flying = false;
  function drag(card) {
    let from = null, dx = 0, t0 = 0;
    const lean = () => { card.style.transform = `translateX(${dx}px) rotate(${dx / 22}deg)`; card.style.setProperty('--yes', Math.min(1, Math.max(0, dx / 90))); card.style.setProperty('--no', Math.min(1, Math.max(0, -dx / 90))); };
    card.addEventListener('pointerdown', e => { if (flying || e.button || e.target.closest('a')) return; from = e.clientX; dx = 0; t0 = e.timeStamp; card.setPointerCapture(e.pointerId); card.classList.add('held'); });
    card.addEventListener('pointermove', e => { if (from != null) { dx = e.clientX - from; if (yes.hidden) dx *= .2; lean(); } });
    const drop = e => {
      if (from == null) return; from = null; card.classList.remove('held');
      const quick = Math.abs(dx) > 40 && Math.abs(dx) / Math.max(1, e.timeStamp - t0) > .5;
      if (e.type === 'pointerup' && !yes.hidden && (Math.abs(dx) > 100 || quick)) fling(Math.sign(dx)); else { dx = 0; lean(); }
    };
    card.addEventListener('pointerup', drop); card.addEventListener('pointercancel', drop);
    card.addEventListener('dragstart', e => e.preventDefault());
  }
  async function fling(way) {
    const card = table.querySelector('.swipe:not(.under):not(.still)');
    if (flying || !card || yes.hidden) return;
    flying = true;
    // A "no" on the category keeps the same card, so it only shakes its head. Everything else leaves the table.
    const stays = step === 'section' && way < 0, away = way * (innerWidth / 2 + 260);
    card.style.setProperty(way > 0 ? '--yes' : '--no', 1);
    if (!calm()) await card.animate(stays ? [{ transform: card.style.transform || 'none' }, { transform: 'translateX(-70px) rotate(-5deg)' }, { transform: 'none' }] : [{ transform: card.style.transform || 'none' }, { transform: `translateX(${away}px) rotate(${way * 18}deg)`, opacity: .2 }], { duration: stays ? 260 : 230, easing: 'cubic-bezier(.3,.6,.4,1)', fill: 'forwards' }).finished.catch(() => {});
    flying = false; answer(way);
  }
  const keys = e => {
    if (!board.isConnected) { removeEventListener('keydown', keys); return; }
    if (/^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName) || e.metaKey || e.ctrlKey || e.altKey || document.querySelector('dialog[open]') || !it) return;
    if (e.key === 'ArrowRight') fling(1); else if (e.key === 'ArrowLeft') fling(-1); else if (e.key === 'ArrowDown') skip(); else if (e.key === 'Backspace') undo(); else return;
    e.preventDefault();
  };
  addEventListener('keydown', keys);

  /* Getting the answers into the Sheet. */
  let trouble = '';
  async function send() {
    if (store.mode !== 'public') return;
    if (!owner.get()?.url) { drawSync(); return; }
    trouble = '';
    try { const { failed } = await edits.send(); if (failed.length) trouble = `${plural(failed.length, 'row')} could not be found in the Sheet: ${failed.join(', ')}`; }
    catch (e) { trouble = e instanceof TypeError || e instanceof SyntaxError ? 'The Sheet did not answer. Your sorting is safe on this device.' : e.message; }
    drawSync(); if (!trouble && edits.waiting().length) send();
  }
  function drawSync() {
    if (store.mode !== 'public') { sync.replaceChildren(); return; }
    const waiting = edits.waiting(), n = waiting.length, linked = !!owner.get()?.url;
    if (!n) { sync.replaceChildren(h('p', { class: 'aside' }, linked ? 'Your Sheet is up to date.' : 'Your answers are kept on this device until you send them to your Sheet.')); return; }
    if (linked) { sync.replaceChildren(h('p', { class: 'aside' }, trouble || `Sending ${plural(n, 'change')} to your Sheet`), trouble && h('button', { type: 'button', class: 'btn', onclick: send }, 'Try again')); return; }
    sync.replaceChildren(h('p', {}, h('strong', {}, `${plural(n, 'change')} not in your Sheet yet.`), ' Connect the Sheet once and they all go in by themselves, now and from then on.'),
      h('div', { class: 'acts' }, h('a', { class: 'btn solid', href: '#/owner' }, 'Connect the Sheet'),
        h('button', { type: 'button', class: 'btn', onclick: async () => {
          const cols = [...new Set(waiting.flatMap(([, e]) => Object.keys(e.changes)))], cell = v => String(v ?? '').replace(/[\t\r\n]+/g, ' ');
          const text = [['id', ...cols], ...waiting.map(([id, e]) => [id, ...cols.map(c => (c in e.changes ? e.changes[c] || '(empty)' : ''))])].map(r => r.map(cell).join('\t')).join('\n');
          toast(await copy(text) ? 'Copied. Paste it into cell A1 of a new tab called Sorted, then choose Collection, Apply the Sorted tab.' : 'Copying was blocked by the browser.');
        } }, 'Copy as a table')));
  }

  const el = h('section', { class: 'page sort' }, h('header', { class: 'sort-head' }, h('div', {}, h('h1', {}, `Sort ${cat.name}`), h('p', { class: 'aside keys' }, 'Swipe right for yes, left for no. Arrow keys work too.')), h('div', { class: 'picks' }, pick, back)),
    h('div', { class: 'sort-count' }, bar, count), board, sync);
  fill();
  loadGuide().then(g => { guide = g; if (step === 'event') toEvents(); });
  send();
  return { theme: cat.theme, title: `Sort ${cat.name}`, el };
}

function locked(ctx, cat) {
  return { theme: cat.theme, title: `Sort ${cat.name}`, el: h('section', { class: 'page narrow' }, h('h1', {}, `Sort ${cat.name}`),
    h('p', { class: 'lead' }, 'This is for the person who owns the collection. Nothing you do here can change it for anyone else.'),
    h('button', { type: 'button', class: 'btn solid', onclick: () => { owner.set({ sheet: '' }); ctx.refresh(); } }, 'This is my collection')) };
}
