import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import { parseCSV, toObjects, toCSV } from '../site/js/csv.js';
import { PUBLIC, PRIVATE, COLUMNS, FIELDS, normaliseItem, assignIds, withoutPrivate, guessField, isOwned, isOnTheWay } from '../site/js/fields.js';
import { loadConfig, loadItems } from '../scripts/lib/data.mjs';
import { parseListing } from '../scripts/lib/listing.mjs';
import { sheetToItems } from '../scripts/sync-sheet.mjs';
import { search } from '../site/js/views/filter.js';

const config = await loadConfig();
const read = f => readFile(new URL(`../${f}`, import.meta.url), 'utf8');

test('CSV survives quotes, commas, new lines and Japanese text', () => {
  const items = [{ a: 'say "hi", ok', b: 'two\nlines' }, { a: '初回生産限定盤A', b: '' }];
  assert.deepEqual(toObjects(parseCSV(toCSV(items, ['a', 'b']))), items);
  assert.deepEqual(parseCSV('a\tb\r\n1\t2\r\n'), [['a', 'b'], ['1', '2']]);
});

test('the original exports load with nothing lost and unique ids', async () => {
  const items = await loadItems(config);
  assert.ok(items.length > 0);
  assert.equal(new Set(items.map(i => i.id)).size, items.length);
  for (const it of items) for (const p of PRIVATE) assert.ok(!(p in it), `${it.id} has ${p}`);
});

test('private columns sit last and never come out of the Sheet sync', () => {
  assert.deepEqual(COLUMNS.slice(0, PUBLIC.length), PUBLIC);
  const csv = 'id,collections,official_name,price_paid,private_notes\nx,Lego,Fox,12.50,gift for Sam\n';
  const { items, columns, leaked } = sheetToItems(csv, config);
  assert.deepEqual(items, [{ id: 'x', collections: 'lego', official_name: 'Fox' }]);
  assert.deepEqual(leaked, ['price_paid', 'private_notes']);
  assert.ok(!/12\.50|Sam/.test(toCSV(items, columns)));
  assert.deepEqual(withoutPrivate({ id: 1, price_paid: 2 }), { id: 1 });
});

test('the sync refuses a web page or a tab without headers', () => {
  assert.throws(() => sheetToItems('<!doctype html>', config), /Publish to web/);
  assert.throws(() => sheetToItems('a,b\n1,2', config), /header/);
});

test('any field can be blank and ids stay unique', () => {
  const items = assignIds([{}, {}, { nickname: 'Penguin', collections: 'kpop' }, { nickname: 'Penguin', collections: 'kpop' }].map(r => normaliseItem(r, config.categories)));
  assert.deepEqual(items.map(i => i.id), ['item', 'item-2', 'kpop-penguin', 'kpop-penguin-2']);
});

test('collections accept names or ids, several at once', () => {
  assert.equal(normaliseItem({ collections: "McDonald's toys; other" }, config.categories).collections, 'mcs;other');
});

test('a parcel still in the post is not counted as owned', () => {
  const it = { have: 'owned', tracking: 'shipped' };
  assert.ok(isOnTheWay(it) && !isOwned(it));
  assert.ok(isOwned({ have: 'owned', tracking: 'arrived' }));
});

test('spreadsheet headers from other people are recognised', () => {
  for (const [h, f] of [['Name', 'official_name'], ['Color', 'colour'], ['Price', 'price_paid'], ['Remarks', 'notes'], ['Qty', 'quantity'], ['Set No', 'set_number'], ['Mystery', '']]) assert.equal(guessField(h), f, h);
});

test('search matches nickname, name, event and colour, any word order, ignoring accents', () => {
  const items = [{ id: 1, nickname: 'Peng', official_name: 'Café doll', event: "2PM 'THE RETURN'", colour: 'yellow' }, { id: 2, official_name: 'Other' }];
  for (const q of ['peng', 'yellow cafe', 'return 2pm']) assert.deepEqual(search(items, q, config).map(i => i.id), [1], q);
  assert.equal(search(items, 'peng other', config).length, 0);
});

test('listing pages give a name, photo, shop and price', () => {
  const shop = `<title>x</title><meta property="og:site_name" content="K &amp; Co"><script type="application/ld+json">{"@graph":[{"@type":"Product","name":"BAG CHARM","image":["/img/a.jpg?v=1"],"offers":{"price":"3300","priceCurrency":"JPY"}}]}</script>`;
  assert.deepEqual(parseListing(shop, 'https://shop.example/p/1'), { official_name: 'BAG CHARM', image_url: 'https://shop.example/img/a.jpg?v=1', seller: 'K & Co', price: '3300', currency: 'JPY' });
  const og = `<meta content='Light Stick' property='og:title'><meta property="og:image" content="//cdn.example/b.png">`;
  assert.deepEqual(parseListing(og, 'https://www.shop.example/p'), { official_name: 'Light Stick', image_url: 'https://cdn.example/b.png', seller: 'shop.example', price: '', currency: '' });
  assert.equal(parseListing(`<meta property="og:image" content="javascript:alert(1)">`, 'https://a.example/').image_url, '');
});

/* The Sheet script, run against a small stand-in for Google's services. */
async function sheetScript(rows) {
  const grid = rows.map(r => [...r]);
  const sheet = {
    getDataRange: () => ({ getValues: () => grid.map(r => [...r]) }),
    getRange: (r, c) => ({ setValue: v => { while (grid.length < r) grid.push(grid[0].map(() => '')); grid[r - 1][c - 1] = v; } }),
  };
  const props = { OWNER_KEY: 'secret' };
  const box = vm.createContext({
    SpreadsheetApp: { getActive: () => ({ getSheetByName: () => sheet, getSpreadsheetTimeZone: () => 'Asia/Singapore' }), flush() {} },
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => props[k], setProperty() {}, deleteProperty() {} }) },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) }, Utilities: { sleep() {} },
    ContentService: { MimeType: {}, createTextOutput: t => ({ setMimeType: () => t }) },
  });
  vm.runInContext(await read('sheet/Code.gs'), box);
  return { grid, post: body => JSON.parse(box.doPost({ postData: { contents: JSON.stringify(body) } })) };
}

test('the Sheet script adds and edits rows only with the owner key', async () => {
  const s = await sheetScript([['id', 'official_name', 'price_paid'], ['a', 'Fox', 5], ['', '', '']]);
  assert.match(s.post({ key: 'nope', action: 'private', id: 'a' }).error, /key is wrong/);
  assert.match(s.post({ action: 'add', item: { id: 'z' } }).error, /key is wrong/);
  assert.deepEqual(s.post({ key: 'secret', action: 'private', id: 'a' }), { item: { price_paid: '5' }, ok: true });
  assert.ok(s.post({ key: 'secret', action: 'add', item: { id: 'b', official_name: '=IMPORTDATA("x")', nonsense: 1 } }).ok);
  assert.deepEqual(s.grid[2], ['b', '\'=IMPORTDATA("x")', '']);
  assert.ok(s.post({ key: 'secret', action: 'update', item: { id: 'a', official_name: '' } }).ok);
  assert.deepEqual(s.grid[1], ['a', '', 5]);
  assert.match(s.post({ key: 'secret', action: 'add', item: { id: 'a' } }).error, /already/);
});

test('the Sheet script uses the same listing parser and private list as the site', async () => {
  const block = s => s.split('// <listing-parser>')[1].split('// </listing-parser>')[0].trim();
  const gs = await read('sheet/Code.gs');
  assert.equal(block(gs), block(await read('scripts/lib/listing.mjs')));
  for (const p of PRIVATE) assert.ok(gs.includes(`'${p}'`), p);
  assert.ok(Object.values(FIELDS).every(f => f.label));
});

test('the sorter puts PenPen plushies on their own shelf and offers the right listing first', async () => {
  const { sectionsOf, guesses, asksEvent, matches, eventsFor, shortEvent, PLUSH_SECTION } = await import('../site/js/sorting.js');
  const all = [
    { id: 'a', official_name: 'PenPen face pouch', type: 'merch', section: 'PengPeng goods', event: 'PenPen plushies to identify', have: 'owned' },
    { id: 'b', official_name: 'SOFT TOY - Emperor PenPen', type: 'merch', section: 'PengPeng goods', event: '2PM『White Day Collection』 2024', images: [{}] },
    { id: 'c', official_name: 'NO.5', type: 'album', format: 'CD', section: 'Korean albums & singles', region: 'Korea', event: 'NO.5' },
  ];
  const sections = sectionsOf(all, 'section');
  assert.equal(guesses(all[1], sections, 'section')[0], PLUSH_SECTION);
  assert.equal(guesses(all[2], sections, 'section')[0], 'Korean albums & singles');
  assert.deepEqual([asksEvent(all[0]), asksEvent(all[1]), asksEvent(all[2])], [true, false, false]);
  const guide = [{ event: "LEE JUNHO FAN MEETING 2026 'Stunning Us'", name: 'PENPEN FACE POUCH (BABY ver.)', kind: 'goods', year: '2026' }];
  assert.equal(matches(all[0], all, guide)[0].name, 'PENPEN FACE POUCH (BABY ver.)');
  const twin = { id: 'd', official_name: 'BAG CHARM - PenPen', type: 'merch', have: 'owned', event: 'X', images: [{}] };
  const first = matches(all[0], [...all, twin], [...guide, { fits: 'a', same_as: 'd' }])[0];
  assert.deepEqual([first.id, first.taken], ['d', true]);
  assert.ok(!eventsFor(all, guide).some(e => /to identify/.test(e)));
  assert.equal(shortEvent("2PM 15th Anniversary Concert 'It's 2PM' 2023"), "It's 2PM");
  assert.equal(shortEvent('2PM『White Day Collection』 2024'), 'White Day Collection');
});

test('the Sorted tab fills only the cells it names, and can empty one', async () => {
  const items = [['id', 'section', 'event', 'price_paid'], ['a', 'Old', 'Keep', 12], ['b', 'Old', 'Gone', 5]], shown = [];
  const sheet = rows => ({ getDataRange: () => ({ getValues: () => rows, getDisplayValues: () => rows }), getRange: (r, c) => ({ setValue: v => { rows[r - 1][c - 1] = v; } }) });
  const tabs = { Items: sheet(items), Sorted: sheet([['id', 'section', 'event'], ['a', 'New', ''], ['b', '', '(empty)'], ['zz', 'New', '']]) };
  const box = vm.createContext({ SpreadsheetApp: { getUi: () => ({ alert: t => shown.push(t) }), getActive: () => ({ getSheetByName: n => tabs[n] }) } });
  vm.runInContext(await read('sheet/Code.gs'), box);
  box.applySorted();
  assert.deepEqual(items.slice(1), [['a', 'New', 'Keep', 12], ['b', 'Old', '', 5]]);
  assert.match(shown[0], /2 rows updated.*zz/);
});
