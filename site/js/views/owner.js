import { h, toast } from '../dom.js';
import { owner } from '../store.js';

/** Unlocks editing on this device. Visitors who open this page can do nothing without the key. */
export function ownerPage(ctx) {
  const now = owner.get() || {};
  const input = (id, label, props, help) => h('div', { class: 'field' }, h('label', { for: id }, label), h('input', { id, name: id, autocomplete: 'off', value: now[id] || '', ...props }), help && h('p', { class: 'aside' }, help));
  const form = h('form', { onsubmit: async e => {
    e.preventDefault();
    const v = Object.fromEntries(['url', 'key', 'sheet'].map(k => [k, form.elements[k].value.trim()])), b = form.querySelector('.solid');
    if (v.url && !/^https:\/\/script\.google\.com\//.test(v.url)) { toast('The web app link starts with https://script.google.com/'); return; }
    if (v.url) {
      b.disabled = true; owner.set(v);
      try { const { count } = await owner.call('check'); toast(`Connected. The Sheet has ${count} items.`); }
      catch (err) { owner.set(now.url || now.sheet ? now : null); b.disabled = false; toast(err instanceof TypeError || err instanceof SyntaxError ? 'No answer from that link. Check that the web app is set to "Anyone".' : err.message); return; }
    } else { owner.set({ sheet: v.sheet }); toast('Editing is on. New items come out as a row to paste.'); }
    ctx.go('/');
  } },
    input('url', 'Web app link', { type: 'url', placeholder: 'https://script.google.com/macros/s/…/exec' }, 'From the Sheet: Extensions, Apps Script, Deploy.'),
    input('key', 'Owner key', { type: 'password' }, 'From the Sheet menu: Collection, Show owner key.'),
    input('sheet', 'Link to your Sheet', { type: 'url' }, 'Only used for the "Open the Sheet" button on this device.'),
    h('div', { class: 'acts' }, h('button', { class: 'btn solid' }, 'Turn on editing'), owner.get() && h('button', { type: 'button', class: 'btn', onclick: () => { owner.set(null); toast('Editing is off on this device.'); ctx.go('/'); } }, 'Turn off on this device')));
  return { theme: 'home', title: 'Owner', el: h('section', { class: 'page narrow form' }, h('h1', {}, 'Edit from here'),
    h('p', { class: 'lead' }, 'This is for the person who owns the collection. With the Sheet connected, items you add or change here go straight into it.'),
    h('p', {}, 'Not set up yet? Leave the first two boxes empty. The add form will then give you a finished row to paste into the Sheet.'), form) };
}
