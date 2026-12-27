/** Small element builder. Text always goes in as text, never as HTML, because data comes from sheets and imports. */
const SVG = new Set(['svg', 'g', 'path', 'polygon', 'ellipse', 'circle', 'rect', 'line', 'defs', 'linearGradient', 'radialGradient', 'stop', 'clipPath', 'use']);
export function h(tag, attrs, ...children) {
  const el = SVG.has(tag) ? document.createElementNS('http://www.w3.org/2000/svg', tag) : document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.setAttribute('class', v);
    else if (k === 'style' && typeof v === 'object') for (const [p, x] of Object.entries(v)) el.style.setProperty(p, x);
    else if (k === 'value') { el.value = v; if (tag === 'option') el.setAttribute('value', v); }
    else if (k === 'checked' || k === 'selected') el[k] = !!v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...children.flat(3).filter(c => c != null && c !== false && c !== ''));
  return el;
}

export function safeUrl(u) {
  u = String(u || '').trim();
  if (/^https?:\/\//i.test(u) || /^data:image\/(png|jpe?g|webp|gif);base64,/i.test(u) || /^img\/[\w-]+\.webp$/.test(u)) return u;
  return '';
}

let timer;
export function toast(text) {
  const t = document.getElementById('toast');
  t.textContent = text; t.classList.add('on');
  clearTimeout(timer); timer = setTimeout(() => t.classList.remove('on'), 3800);
}

export async function copy(text) {
  try { await navigator.clipboard.writeText(text); return true; }
  catch {
    const a = h('textarea', { style: { position: 'fixed', opacity: 0 } }); a.value = text;
    (document.querySelector('dialog[open]') || document.body).append(a); a.select();
    const ok = document.execCommand('copy'); a.remove(); return ok;
  }
}

export function download(name, text, type = 'text/plain') {
  const url = URL.createObjectURL(new Blob([text], { type }));
  h('a', { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export const plural = (n, one, many = one + 's') => `${n.toLocaleString()} ${n === 1 ? one : many}`;
export function niceDate(d) {
  const t = /^\d{4}-\d{2}-\d{2}$/.test(d) ? new Date(d + 'T00:00:00') : null;
  return t && !isNaN(t) ? t.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : d;
}
