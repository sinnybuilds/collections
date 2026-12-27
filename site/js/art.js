// The drawn scenes. Each one is made from the collection itself, so they change as it grows.
import { h, calm } from './dom.js';
import { isOwned, titleOf } from './fields.js';

const BRICKS = [['#d8483b', '#a8332a', '#7f241e'], ['#e3b23c', '#b58a26', '#8a681a'], ['#4d8fd6', '#346aa6', '#254f7e'], ['#5aa469', '#3f7d4d', '#2d5c38'], ['#e8e4da', '#b9b4a6', '#928d80'], ['#e58a4a', '#b46631', '#874a21'], ['#9a86cf', '#7261a3', '#54467c']];
const W = 26, H = 13, Z = 17;

function brick(x, y, colours, solid) {
  const pts = a => a.map(p => p.join()).join(' ');
  const top = [[x, y - H], [x + W, y], [x, y + H], [x - W, y]];
  const left = [[x - W, y], [x, y + H], [x, y + H + Z], [x - W, y + Z]];
  const right = [[x + W, y], [x, y + H], [x, y + H + Z], [x + W, y + Z]];
  const paint = i => solid ? { fill: colours[i] } : { class: 'ghost', style: { '--c': colours[0] } };
  const studs = [[-W / 2, 0], [0, -H / 2], [W / 2, 0], [0, H / 2]].map(([dx, dy]) => solid
    ? h('g', {}, h('ellipse', { cx: x + dx, cy: y + dy - 1, rx: 6, ry: 3, fill: colours[1] }), h('ellipse', { cx: x + dx, cy: y + dy - 4, rx: 6, ry: 3, fill: colours[0], stroke: colours[1], 'stroke-width': .5 }))
    : h('ellipse', { cx: x + dx, cy: y + dy - 2, rx: 5.5, ry: 2.7, class: 'ghost', style: { '--c': colours[0] } }));
  return h('g', {}, h('polygon', { points: pts(left), ...paint(2) }), h('polygon', { points: pts(right), ...paint(1) }), h('polygon', { points: pts(top), ...paint(0) }), studs);
}

/** One tower per theme, one brick per figure. Built figures are solid, the rest are outlines. */
export function brickCity(items, { groupBy = 'theme', onpick } = {}) {
  const groups = new Map();
  for (const it of items) { const k = it[groupBy] || 'No theme'; groups.has(k) ? groups.get(k).push(it) : groups.set(k, [it]); }
  let towers = [...groups].map(([name, list]) => ({ name, list: [...list].sort((a, b) => (b.build_status === 'built') - (a.build_status === 'built')) })).sort((a, b) => b.list.length - a.list.length).slice(0, 36);
  if (!towers.length) towers = [{ name: '', list: [{}] }];
  const cols = Math.ceil(Math.sqrt(towers.length)) || 1;
  // Tall towers go to the back corner so nothing short is hidden.
  const spots = Array.from({ length: cols * cols }, (_, i) => ({ c: i % cols, r: Math.floor(i / cols) })).sort((a, b) => (a.c + a.r) - (b.c + b.r) || a.c - b.c);
  towers.forEach((t, i) => Object.assign(t, spots[i], { colour: BRICKS[i % BRICKS.length] }));
  const gap = 1.34, sx = t => (t.c - t.r) * W * gap, sy = t => (t.c + t.r) * H * gap;
  const top = Math.min(...towers.map(t => sy(t) - t.list.length * Z)) - 24, bottom = (cols - 1) * 2 * H * gap + H + Z + 18, half = cols * W * gap + 12;
  const plate = (() => { const m = (cols - 1) * H * gap + Z, a = cols * W * gap, b = cols * H * gap; return [[0, m - b], [a, m], [0, m + b], [-a, m]].map(p => p.join()).join(' '); })();
  const svg = h('svg', { viewBox: `${-half} ${top} ${half * 2} ${bottom - top}`, class: 'city', role: 'group', 'aria-label': 'Brick towers, one per theme' }, h('polygon', { points: plate, class: 'plate' }));
  for (const t of [...towers].sort((a, b) => (a.c + a.r) - (b.c + b.r))) {
    const g = h('g', { class: 'tower', style: { '--i': t.c + t.r } }, t.list.map((it, z) => h('g', { class: 'b', style: { '--z': z } }, brick(sx(t), sy(t) - z * Z, t.colour, it.build_status === 'built'))));
    if (onpick && t.name) {
      const built = t.list.filter(i => i.build_status === 'built').length;
      g.setAttribute('tabindex', '0'); g.setAttribute('role', 'button');
      g.setAttribute('aria-label', `${t.name}, ${t.list.length} figures, ${built} built`);
      const say = on => () => svg.dispatchEvent(new CustomEvent('tower', { detail: on ? { name: t.name, n: t.list.length, built } : null }));
      g.addEventListener('pointerenter', say(true)); g.addEventListener('pointerleave', say(false));
      g.addEventListener('focus', say(true)); g.addEventListener('blur', say(false));
      g.addEventListener('click', () => onpick(t.name));
      g.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onpick(t.name); } });
    }
    svg.append(g);
  }
  return svg;
}

/** A concert crowd with one lightstick per catalogue item. The ones owned are lit. */
export function crowd(items, { onpick } = {}) {
  const canvas = h('canvas', { class: 'crowd', role: 'img', 'aria-label': `A crowd of ${items.length} lightsticks, ${items.filter(isOwned).length} of them lit` });
  const tip = h('span', { class: 'tip', 'aria-hidden': 'true' });
  const box = h('div', { class: 'crowd-box' }, canvas, tip);
  const list = items.length ? items : Array.from({ length: 90 }, () => ({}));
  // A fixed shuffle spreads the lit ones through the crowd, and keeps each light in the same seat every visit.
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const seats = list.map(it => ({ it, on: isOwned(it), r: rnd(), p: rnd() * 6.28, j: rnd() })).sort((a, b) => a.r - b.r);
  let w = 0, ht = 0, raf = 0, seen = false, hover = null;
  const ctx = canvas.getContext('2d');
  function seat() {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    w = box.clientWidth; ht = box.clientHeight; if (!w || !ht) return;
    canvas.width = w * dpr; canvas.height = ht * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const rows = Math.max(5, Math.round(Math.sqrt(seats.length * ht / w) * 1.5));
    const weights = Array.from({ length: rows }, (_, r) => 1 / (.45 + r / rows)), sum = weights.reduce((a, b) => a + b);
    let i = 0;
    for (let r = 0; r < rows; r++) {
      const depth = r / (rows - 1), n = r === rows - 1 ? seats.length - i : Math.round(seats.length * weights[r] / sum);
      for (let c = 0; c < n && i < seats.length; c++, i++) {
        const s = seats[i];
        s.s = .42 + depth * .95; s.x = (c + .5 + (s.j - .5) * .55 + (r % 2 ? .25 : -.25)) / n * w; s.y = ht * (.2 + .72 * Math.pow(depth, 1.15)) + (s.p - 3) * 2.2 * s.s;
      }
    }
    draw(0);
  }
  function draw(t) {
    ctx.clearRect(0, 0, w, ht);
    const css = getComputedStyle(box), lit = css.getPropertyValue('--lit').trim() || '#e9d58c', off = css.getPropertyValue('--unlit').trim() || '#4a452f';
    for (const s of seats) {
      if (s.x == null) continue;
      const a = Math.sin(t / 1400 + s.x / 190 + s.p * .12) * .2, L = 25 * s.s, R = 5.2 * s.s;
      ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(a);
      ctx.globalAlpha = s.on ? .8 : .55; ctx.strokeStyle = off; ctx.lineWidth = 2.6 * s.s; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -L); ctx.stroke();
      if (s.on) {
        const g = ctx.createRadialGradient(0, -L - R, 0, 0, -L - R, R * 4.6);
        g.addColorStop(0, lit); g.addColorStop(1, lit + '00');
        ctx.globalAlpha = .34; ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, -L - R, R * 4.6, 0, 7); ctx.fill();
      }
      ctx.globalAlpha = 1; ctx.fillStyle = s.on ? lit : off;
      ctx.beginPath(); ctx.arc(0, -L - R, s === hover ? R * 1.7 : R, 0, 7); ctx.fill();
      ctx.restore();
    }
  }
  const loop = t => { draw(t); raf = seen ? requestAnimationFrame(loop) : 0; };
  new ResizeObserver(seat).observe(box);
  new IntersectionObserver(([e]) => { seen = e.isIntersecting && !calm(); if (seen && !raf) raf = requestAnimationFrame(loop); }).observe(box);
  const near = e => {
    const b = canvas.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top; let best = null, d = 26;
    for (const s of seats) { const q = Math.hypot(s.x - x, s.y - 28 * s.s - y); if (q < d) { d = q; best = s; } }
    return best?.it.id ? best : null;
  };
  if (onpick) {
    box.addEventListener('pointermove', e => {
      hover = near(e); canvas.style.cursor = hover ? 'pointer' : ''; tip.classList.toggle('on', !!hover);
      if (hover) { tip.textContent = titleOf(hover.it) + (hover.on ? '' : ' (not owned)'); tip.style.left = `${Math.min(Math.max(hover.x, 110), w - 110)}px`; tip.style.top = `${hover.y - 50 * hover.s}px`; }
      if (!seen) draw(0);
    });
    box.addEventListener('pointerleave', () => { hover = null; tip.classList.remove('on'); });
    box.addEventListener('click', e => { const s = near(e); if (s) onpick(s.it); });
  }
  return box;
}

const r = (x, y, w, ht, cls, rx = 0) => h('rect', { x, y, width: w, height: ht, class: cls, rx });
/** A burger-place frontage at night. The toys sit in the window, which is laid over the drawing. */
export function storefront() {
  return h('svg', { viewBox: '0 50 900 430', class: 'front', 'aria-hidden': 'true' },
    r(20, 462, 860, 8, 'kerb', 4),
    h('path', { d: 'M70 170 L128 70 H772 L830 170 Z', class: 'roof' }),
    [170, 290, 410, 530, 650].map(x => h('path', { d: `M${x} 70 h26 l${(x - 437) / 12} 100 h-34 z`, class: 'beam' })),
    r(60, 166, 780, 18, 'trim'), r(92, 184, 716, 280, 'wall'),
    r(120, 212, 470, 206, 'glass', 6), r(120, 418, 470, 14, 'trim'),
    r(626, 212, 148, 252, 'door', 6),
    [150, 260, 370, 480].map(x => h('g', { class: 'swing' }, h('line', { x1: x + 40, y1: 212, x2: x + 40, y2: 232, class: 'cord' }), h('path', { d: `M${x + 18} 250 q22 -34 44 0 z`, class: 'lamp' }))),
    r(120, 212, 470, 206, 'shine', 6), keeper(648, 354, 10));
}

const KEEPER = ['..rrrrrr..', '.rrrrrrrr.', '.yyyyyyyyy', '..hssssh..', '..sksksh..', '..ssssss..', '..ssmmss..', '..rryyrr..', '.rrryyrrr.', '.srryyrrs.', '..rryyrr..'];
/** The shopkeeper, drawn pixel by pixel. The arm is separate so it can wave. */
function keeper(x, y, p) {
  const ink = { r: '#b8231a', y: '#ffc83d', h: '#3b1a12', s: '#e8b48a', k: '#2a0d0b', m: '#8a2f22' };
  return h('g', { class: 'keeper' }, KEEPER.flatMap((row, j) => [...row].map((c, i) => ink[c] && h('rect', { x: x + i * p, y: y + j * p, width: p + .4, height: p + .4, fill: ink[c] }))),
    h('g', { class: 'arm' }, h('rect', { x: x + 9 * p, y: y + 5 * p, width: p, height: p * 4, fill: ink.r }), h('rect', { x: x + 9 * p, y: y + 4 * p, width: p, height: p, fill: ink.s })));
}

/** Empty display cabinet for the plain theme. */
export function cabinet(images = []) {
  const slots = Array.from({ length: 8 }, (_, i) => images[i]);
  return h('div', { class: 'cabinet', 'aria-hidden': 'true' }, slots.map(src => h('div', { class: 'slot' }, src ? h('img', { src, alt: '', loading: 'lazy' }) : null)));
}

const ICONS = {
  brick: it => { const c = BRICKS[[...(it.theme || it.official_name || 'x')].reduce((a, ch) => a + ch.codePointAt(0), 0) % BRICKS.length]; return h('svg', { viewBox: '-34 -20 68 56' }, brick(0, 0, c, it.build_status === 'built')); },
  stage: () => h('svg', { viewBox: '0 0 60 60', class: 'line' }, h('circle', { cx: 30, cy: 18, r: 11 }), h('path', { d: 'M27 29h6l-1 24h-4z' })),
  store: () => h('svg', { viewBox: '0 0 60 60', class: 'line' }, h('path', { d: 'M12 24h36l-3 28H15z M12 24l6-8h24l6 8 M23 16c0-9 14-9 14 0' }), h('path', { d: 'M23 36q7 8 14 0' })),
  plain: () => h('svg', { viewBox: '0 0 60 60', class: 'line' }, h('path', { d: 'M30 10 50 20v20L30 50 10 40V20z M10 20l20 10 20-10 M30 30v20' })),
};
export const placeholder = (it, theme) => h('div', { class: 'blank', 'aria-hidden': 'true' }, (ICONS[theme] || ICONS.plain)(it));
