import { h, calm, toast, safeUrl } from '../dom.js';
import { inCollection, isOwned, titleOf } from '../fields.js';
import { isPlush, isPenpen, noEvent, shortEvent } from '../sorting.js';
import { plush, lightstick, walker, furniture, box } from '../pixels.js';

const H = 190, FLOOR = 150, PER = 5, SLOT = 24, ROW = 33, CASE = PER * SLOT + 10, GAP = 62;
const ROOMS = {
  butter: { name: 'Butter', wall: '#efe0b4', stripe: '#e8d6a2', skirt: '#f8efd4', cloth: '#dfa9a0', cloth2: '#eec7bd' },
  mint: { name: 'Mint', wall: '#cfdfcb', stripe: '#c3d6bf', skirt: '#edf3e6', cloth: '#d9b88a', cloth2: '#ead2ac' },
  berry: { name: 'Berry', wall: '#eacbc8', stripe: '#e2bebb', skirt: '#f8e7e2', cloth: '#a9bf9d', cloth2: '#c5d5ba' },
  sky: { name: 'Sky', wall: '#c9d8e4', stripe: '#bccedd', skirt: '#eaf1f6', cloth: '#e0bf7c', cloth2: '#efd8a6' },
};
const WOOD = { wood: '#b98a5e', dark: '#8c6240', floor: '#d3a878', floor2: '#c69966', back: '#a0744c', leaf: '#6f9a63', leaf2: '#8fb880', pot: '#c97b5a', sky: '#a9d3e8' };
const NIGHT = { wood: '#7d5d49', dark: '#574034', floor: '#7b604f', floor2: '#6f5546', back: '#624839', leaf: '#4c6b4b', leaf2: '#628460', pot: '#8a5544', sky: '#2b3557', night: true };
const dim = hex => '#' + [1, 3, 5].map((i, n) => Math.round(parseInt(hex.slice(i, i + 2), 16) * [.45, .41, .43][n]).toString(16).padStart(2, '0')).join('');
const saved = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };

const kindOf = it => isPlush(it) && isPenpen(it) || /pen ?pen/i.test(titleOf(it)) && /pouch|voice|face keyring|cushion/i.test(titleOf(it)) ? 'plush' : it.type === 'lightstick' || /light ?stick$/i.test(titleOf(it)) ? 'stick' : /album/.test(it.type || '') || /\bCD\b|DVD|Blu|Vinyl|Photobook/i.test(it.format || '') ? 'cover' : 'thing';

/** Shelves in order: plushies by concert, then albums, discs and light sticks, then the rest of the merch by concert. */
function rowsOf(items) {
  const groups = new Map(), put = (rank, name, it) => { const k = `${rank}|${name}`; groups.has(k) ? groups.get(k).push(it) : groups.set(k, [it]); };
  for (const it of items) {
    const kind = kindOf(it), event = noEvent(it) ? 'Not sorted yet' : shortEvent(it.event);
    if (kind === 'plush') put(noEvent(it) ? 1 : 0, event, it);
    else if (kind === 'cover') put(2, it.section || 'Albums', it);
    else if (kind === 'stick') put(3, 'Light sticks', it);
    else put(4, event, it);
  }
  // An event with one or two pieces shares a shelf, so there are no long empty rows.
  for (const [k, list] of [...groups]) if (/^[04]/.test(k) && list.length < 3) { groups.delete(k); list.forEach(it => put(k[0], k[0] === '0' ? 'More plushies' : 'More merch', it)); }
  return [...groups].sort(([a, x], [b, y]) => a[0].localeCompare(b[0]) || y.length - x.length)
    .flatMap(([k, list]) => Array.from({ length: Math.ceil(list.length / PER) }, (_, i) => ({ name: i ? '' : k.slice(2), items: list.slice(i * PER, i * PER + PER) })));
}

export function roomPage(ctx, cat) {
  const { store } = ctx, items = store.items.filter(it => inCollection(it, cat.id) && isOwned(it));
  const head = h('header', { class: 'room-head' }, h('div', {}, h('h1', {}, 'The room'), h('p', { class: 'aside' }, 'Tap the floor to walk PenPen around. Tap anything on a shelf to see what it is.')));
  if (!items.length) return { theme: cat.theme, title: 'The room', el: h('section', { class: 'page' }, head, h('div', { class: 'none' }, h('h2', {}, 'The shelves are still empty'), h('p', {}, 'Things you own show up here by themselves.'), h('a', { class: 'btn', href: ctx.link(`/c/${cat.id}`) }, `Go to ${cat.name}`))) };

  const rows = rowsOf(items), cases = []; for (let i = 0; i < rows.length; i += 3) cases.push(rows.slice(i, i + 3));
  const W = 96 + cases.length * (CASE + GAP) + 40;
  const placeKey = `room-place:${store.mode}`, lookKey = 'room-look';
  let place = saved(placeKey) || {}, look = ROOMS[saved(lookKey)] ? saved(lookKey) : 'butter', moving = false, held = null, chosen = null;

  const canvas = h('canvas', { width: W, height: H, 'aria-hidden': 'true' }), g = canvas.getContext('2d');
  const pet = h('canvas', { class: 'pet', width: 18, height: 21, 'aria-hidden': 'true' }), pc = pet.getContext('2d');
  const bubble = h('span', { class: 'bubble', 'aria-hidden': 'true' });
  const world = h('div', { class: 'room-world' }, canvas), scroll = h('div', { class: 'room-scroll', tabindex: '0', role: 'group', 'aria-label': 'The room. Left and right arrow keys walk PenPen.' }, world);
  const note = h('div', { class: 'room-note', role: 'status' });

  /* Slots, and who sits in them. A swap is remembered by the slot's first owner, so new items never push others around. */
  const slots = [];
  cases.forEach((shelf, n) => shelf.forEach((row, r) => row.items.forEach((it, i) => slots.push({ home: it.id, x: 96 + n * (CASE + GAP) + 5 + i * SLOT, y: FLOOR - 4 - (2 - r) * ROW }))));
  const known = new Set(slots.map(s => s.home));
  const valid = Object.entries(place).filter(([a, b]) => known.has(a) && known.has(b));
  if (new Set(valid.map(v => v[1])).size !== valid.length || valid.some(([, b]) => !valid.some(([a]) => a === b))) place = {}; else place = Object.fromEntries(valid);
  const sitting = s => store.byId(place[s.home] || s.home);

  const art = new Map();
  function picture(it) {
    if (art.has(it.id)) return art.get(it.id);
    const src = (it.images || []).map(i => safeUrl(i.thumb)).find(Boolean); if (!src) { art.set(it.id, null); return null; }
    const img = new Image(); art.set(it.id, null);
    img.onload = () => {
      const small = h('canvas', { width: 20, height: 20 }), c = small.getContext('2d'), side = Math.min(img.naturalWidth, img.naturalHeight);
      c.imageSmoothingQuality = 'high'; c.filter = 'saturate(1.35) contrast(1.15) brightness(1.08)'; c.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, 20, 20);
      art.set(it.id, small); later();
    };
    img.src = src; return null;
  }
  let due = 0; const later = () => { due ||= setTimeout(() => { due = 0; paint(); }, 60); };

  function drawItem(s) {
    const it = sitting(s), kind = kindOf(it), name = [it.official_name, it.nickname, it.version, it.colour].filter(Boolean).join(' '), { x, y } = s;
    if (kind === 'plush') { plush(g, x + 3, y, name); return; }
    if (kind === 'stick') { lightstick(g, x + 6, y); return; }
    const p = picture(it);
    if (kind === 'cover') { box(g, '#2c241c', x + 2, y - 22, 21, 22); p ? g.drawImage(p, x + 2, y - 22) : box(g, '#e4d49b', x + 2, y - 22, 20, 20); box(g, '#f8f1dc', x + 2, y - 2, 20, 1); }
    else { box(g, '#fffaf0', x + 3, y - 21, 18, 21); p ? g.drawImage(p, x + 5, y - 19, 14, 14) : box(g, '#d9c48c', x + 5, y - 19, 14, 14); box(g, '#d9cfb6', x + 3, y - 1, 18, 1); }
  }

  function paint() {
    const night = document.documentElement.dataset.mode !== 'light', base = ROOMS[look], p = night ? { ...Object.fromEntries(Object.entries(base).map(([k, v]) => [k, k === 'name' ? v : dim(v)])), ...NIGHT } : { ...base, ...WOOD };
    box(g, p.wall, 0, 0, W, FLOOR); for (let x = 0; x < W; x += 14) box(g, p.stripe, x, 0, 7, FLOOR);
    box(g, p.skirt, 0, FLOOR - 7, W, 7); box(g, p.stripe, 0, FLOOR - 8, W, 1);
    box(g, p.floor, 0, FLOOR, W, H - FLOOR); for (let r = 0; r < 4; r++) { box(g, p.floor2, 0, FLOOR + r * 11, W, 1); for (let x = (r % 2) * 27; x < W; x += 54) box(g, p.floor2, x, FLOOR + r * 11, 1, 11); }
    // Fairy lights along the top
    for (let x = 0; x < W; x++) { const y = 12 + Math.round(6 * Math.sin((x % 90) / 90 * Math.PI)); box(g, p.dark, x, y, 1, 1); if (x % 15 === 7) box(g, ['#f3d67a', '#eeb1a7', '#b9d4a8', '#a9cfe2'][(x / 15 | 0) % 4], x - 1, y + 1, 3, 4); }
    furniture.bed(g, 10, FLOOR, p);
    cases.forEach((shelf, n) => {
      const x = 96 + n * (CASE + GAP), top = FLOOR - 3 * ROW - 5;
      box(g, p.dark, x - 1, top - 1, CASE + 2, FLOOR - top + 1); box(g, p.wood, x, top, CASE, FLOOR - top); box(g, p.back, x + 4, top + 4, CASE - 8, FLOOR - top - 8);
      for (let r = 0; r < 3; r++) { const y = FLOOR - 4 - (2 - r) * ROW; box(g, p.wood, x, y, CASE, 5); box(g, p.dark, x + 4, y + 5, CASE - 8, 1); }
      const gap = x + CASE + 2;
      ['window', 'plant', 'lamp', 'table'].slice(n % 4, n % 4 + 1).forEach(k => furniture[k](g, gap + 9, FLOOR, p));
      if (n % 2 === 0) furniture.rug(g, x + 30, FLOOR, p);
    });
    slots.forEach(drawItem);
    note.dataset.night = night;
  }

  /* Real buttons lie over the pixels, so touch, keyboard and screen readers all work. */
  const pct = (v, of) => `${v / of * 100}%`;
  const spots = slots.map(s => { const b = h('button', { type: 'button', class: 'nook', style: { left: pct(s.x, W), top: pct(s.y - 26, H), width: pct(SLOT, W), height: pct(26, H) }, onclick: () => tap(s, b) }); return b; });
  const names = () => slots.forEach((s, i) => { spots[i].setAttribute('aria-label', titleOf(sitting(s))); spots[i].title = titleOf(sitting(s)); });
  cases.forEach((shelf, n) => shelf.forEach((row, r) => row.name && world.append(h('span', { class: 'plate-name', style: { left: pct(96 + n * (CASE + GAP) + 6, W), top: pct(FLOOR - 4 - (2 - r) * ROW, H), 'max-width': pct(CASE - 12, W) } }, row.name))));
  world.append(...spots, h('div', { class: 'ground', style: { top: pct(FLOOR, H) }, onclick: e => walkTo((e.clientX - world.getBoundingClientRect().left) / world.clientWidth * W) }), pet, bubble);

  function tap(s, b) {
    const it = sitting(s);
    if (moving) {
      if (!held) { held = { s, b }; b.classList.add('held'); say(`Now tap where ${titleOf(it)} should go.`); return; }
      const a = held.s; held.b.classList.remove('held'); held = null;
      if (a !== s) { const one = sitting(a).id, two = it.id; place[a.home] = two; place[s.home] = one; try { localStorage.setItem(placeKey, JSON.stringify(place)); } catch { /* private window */ } paint(); names(); }
      say('Swapped. Tap another one to keep going.'); return;
    }
    chosen = it; walkTo(s.x + 3); talk(isPenpen(it) ? '♥' : '♪');
    note.replaceChildren(h('div', {}, h('strong', {}, titleOf(it)), h('span', {}, noEvent(it) ? 'Event not known yet' : it.event)), h('button', { type: 'button', class: 'btn', onclick: () => ctx.show(it.id) }, 'See it'));
  }
  const say = text => note.replaceChildren(h('span', {}, text));

  /* PenPen */
  let at = innerWidth < 700 ? 90 : 70, goal = at, flip = false, tick = 0, timer, quiet;
  const stand = () => { pet.style.left = pct(at, W); bubble.style.left = pct(at + 9, W); };
  function walkTo(x) { goal = Math.max(4, Math.min(W - 24, x)); if (calm()) { at = goal; stand(); } }
  function talk(t) { bubble.textContent = t; bubble.classList.add('on'); clearTimeout(quiet); quiet = setTimeout(() => bubble.classList.remove('on'), 1400); }
  function step() {
    if (!world.isConnected) { clearInterval(timer); watch.disconnect(); return; }
    if (document.hidden) return;
    tick++;
    const gap = goal - at, walks = Math.abs(gap) > 1.5;
    if (walks) { flip = gap < 0; at += Math.sign(gap) * Math.min(Math.abs(gap), Math.abs(gap) > 120 ? 6 : 2.5); stand(); }
    if (!calm() || walks || tick < 3) walker(pc, walks ? tick % 4 : 0, flip, !walks && tick % 42 > 39);
    if (!walks && tick % 150 === 149 && !calm()) walkTo(at + (Math.random() * 80 - 40));
  }
  pet.addEventListener('click', () => talk(['♥', '펭!', '♪'][tick % 3]));
  scroll.addEventListener('keydown', e => {
    if (e.target !== scroll || !/^Arrow(Left|Right)$/.test(e.key)) return; e.preventDefault();
    walkTo(at + (e.key === 'ArrowLeft' ? -26 : 26));
    const px = goal / W * world.clientWidth; if (px < scroll.scrollLeft + 80 || px > scroll.scrollLeft + scroll.clientWidth - 120) scroll.scrollTo({ left: px - scroll.clientWidth / 2, behavior: calm() ? 'auto' : 'smooth' });
  });

  const watch = new MutationObserver(paint); watch.observe(document.documentElement, { attributeFilter: ['data-mode'] });
  function size() {
    if (!world.isConnected) { removeEventListener('resize', size); return; }
    const n = Math.max(2, Math.min(5, Math.floor(Math.min(innerHeight * .74, 860) / H))); world.style.width = `${W * n}px`; world.style.height = `${H * n}px`; world.style.setProperty('--px', `${n}px`);
  }
  const walls = h('select', { 'aria-label': 'Wallpaper', onchange: e => { look = e.target.value; try { localStorage.setItem(lookKey, JSON.stringify(look)); } catch { /* private window */ } paint(); } }, Object.entries(ROOMS).map(([k, r]) => h('option', { value: k }, `${r.name} walls`)));
  walls.value = look;
  const swap = h('button', { type: 'button', class: 'btn', 'aria-pressed': 'false', onclick: () => {
    moving = !moving; held?.b.classList.remove('held'); held = null; swap.setAttribute('aria-pressed', String(moving)); swap.textContent = moving ? 'Done moving' : 'Move things'; scroll.classList.toggle('moving', moving);
    moving ? say('Tap one thing, then tap another to swap them.') : hello();
  } }, 'Move things');
  const reset = h('button', { type: 'button', class: 'text', onclick: () => { place = {}; localStorage.removeItem(placeKey); paint(); names(); toast('Everything is back where it started.'); } }, 'Put everything back');
  const hello = () => say(`${items.length} pieces on ${cases.length} shelves. Scroll sideways to look around.`);
  head.append(h('div', { class: 'picks' }, walls, swap, reset));
  const el = h('section', { class: 'page room' }, head, scroll, note, store.canEdit && h('a', { class: 'btn', href: ctx.link(`/sort/${cat.id}`) }, 'Sort by swiping'));
  hello(); names();
  return { theme: cat.theme, title: 'The room', el, ready() { size(); if (innerWidth < 700) scroll.scrollLeft = 74 / W * world.clientWidth; addEventListener('resize', size); paint(); stand(); step(); timer = setInterval(step, 90); } };
}
