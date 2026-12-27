import { h, toast, copy, download } from '../dom.js';
import { packShare, publicCopy } from '../store.js';
import { toCSV } from '../csv.js';
import { PUBLIC } from '../fields.js';

const fileName = s => (s || 'collection').replace(/[^\p{L}\p{N}]+/gu, '-').toLowerCase();
export const trackerFile = (config, items, all) => JSON.stringify({ kind: 'collection-tracker', version: 1, config, items: all ? items.map(({ images, groupImage, ...it }) => it) : publicCopy(config, items) }, null, 1);

export async function shareDialog(ctx) {
  const { store } = ctx, { config, items } = store;
  let url = location.href.replace(/([?&])item=[^&]*&?/, '$1').replace(/[?&]$/, ''), tooBig = false;
  if (store.mode === 'my') {
    const code = await packShare(config, items);
    tooBig = code.length > 12000;
    url = tooBig ? '' : `${location.origin}${location.pathname}#/shared/${code}`;
  }
  const columns = [...PUBLIC, ...Object.keys(config.fields || {}).filter(k => !config.fields[k].private)];
  const d = h('dialog', { class: 'small-dialog' }, h('h2', {}, `Share ${config.title}`),
    url ? [h('p', {}, store.mode === 'my' ? 'Anyone with this link sees your tracker as it is right now. Uploaded photos and prices are left out.' : 'People with the link can look around but not change anything. It opens on the page and filters you have now.'),
      h('div', { class: 'link-row' }, h('div', { class: 'field' }, h('label', { for: 'share-url' }, 'Link'), h('input', { id: 'share-url', readonly: true, value: url, onfocus: e => e.target.select() })), h('button', { type: 'button', class: 'btn solid', onclick: async () => toast(await copy(url) ? 'Link copied.' : 'Select the link and copy it by hand.') }, 'Copy'),
        navigator.share && h('button', { type: 'button', class: 'btn', onclick: () => navigator.share({ title: config.title, url }).catch(() => {}) }, 'Send'))]
      : h('p', {}, 'This tracker is too big to fit in a link. Send the tracker file instead: the other person opens it from "Make your own tracker".'),
    h('p', { class: 'aside' }, 'Or take the data:'),
    h('div', { class: 'acts' }, h('button', { type: 'button', class: 'btn', onclick: () => download(`${fileName(config.title)}.json`, trackerFile(config, items), 'application/json') }, 'Tracker file'), h('button', { type: 'button', class: 'btn', onclick: () => download(`${fileName(config.title)}.csv`, toCSV(publicCopy(config, items), columns), 'text/csv') }, 'Spreadsheet (CSV)'), h('button', { type: 'button', class: 'btn', onclick: () => d.close() }, 'Close')));
  d.addEventListener('close', () => d.remove()); d.addEventListener('click', e => { if (e.target === d) d.close(); });
  document.body.append(d); d.showModal();
}
