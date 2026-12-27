/**
 * Google Apps Script for the collection Sheet.
 * Paste all of this into Extensions > Apps Script, save, then reload the Sheet.
 *
 * It gives the Sheet a "Collection" menu, and lets the site's add and edit pages write to it.
 * Only someone with the owner key can use it. The key lives in this script's own settings.
 */
var TAB = 'Items';

function onOpen() {
  SpreadsheetApp.getUi().createMenu('Collection')
    .addItem('Fill in details from listing links', 'fillFromLinks')
    .addItem('Apply the Sorted tab', 'applySorted')
    .addSeparator()
    .addItem('Show owner key', 'showKey')
    .addItem('Make a new owner key', 'newKey')
    .addToUi();
}

function showKey() {
  var ui = SpreadsheetApp.getUi();
  ui.alert('Owner key', ownerKey() + '\n\nPaste this into the Owner page of the site. Anyone who has it can edit this Sheet and see your prices.', ui.ButtonSet.OK);
}

function newKey() {
  PropertiesService.getScriptProperties().deleteProperty('OWNER_KEY');
  showKey();
}

function ownerKey() {
  var props = PropertiesService.getScriptProperties(), key = props.getProperty('OWNER_KEY');
  if (!key) { key = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, ''); props.setProperty('OWNER_KEY', key); }
  return key;
}

/** Looks at every row that has a link but no name or photo, and fills only the empty cells. */
function fillFromLinks() {
  var t = table(), done = 0, failed = 0, start = Date.now(), left = 0;
  t.rows.forEach(function (row, i) {
    var link = String(row[t.at.listing_url] || '').trim();
    if (!/^https?:/i.test(link) || (row[t.at.official_name] !== '' && row[t.at.image_url] !== '')) return;
    if (Date.now() - start > 280000) { left++; return; } // Apps Script stops a run at 6 minutes.
    try {
      var got = lookup(link), change = {};
      var pairs = { official_name: got.official_name, image_url: got.image_url, seller: got.seller, price_paid: got.price, currency: got.currency };
      Object.keys(pairs).forEach(function (k) { if (pairs[k] && k in t.at && row[t.at[k]] === '') change[k] = pairs[k]; });
      writeCells(t, i + 2, change);
      done++;
    } catch (e) { failed++; }
  });
  SpreadsheetApp.getUi().alert(done + ' filled in, ' + failed + ' could not be read.' + (left ? ' ' + left + ' left, run it again.' : ''));
}

/** Copies answers from the site's sorter, pasted into a tab called Sorted, onto the matching rows. Blank cells are left alone. */
function applySorted() {
  var ui = SpreadsheetApp.getUi(), tab = SpreadsheetApp.getActive().getSheetByName('Sorted');
  if (!tab) { ui.alert('Make a tab called Sorted first, and paste the table from the site into cell A1.'); return; }
  var rows = tab.getDataRange().getDisplayValues(), names = rows[0], t = table(), done = 0, missing = [];
  if (names[0] !== 'id') { ui.alert('The first cell of the Sorted tab should say id. Paste the whole table into cell A1.'); return; }
  rows.slice(1).forEach(function (r) {
    if (!r[0]) return;
    var change = {};
    names.forEach(function (k, i) { if (i && k && r[i] !== '') change[k] = r[i] === '(empty)' ? '' : r[i]; });
    try { writeCells(t, findRow(t, r[0]), change); done++; } catch (e) { missing.push(r[0]); }
  });
  ui.alert(done + ' rows updated.' + (missing.length ? ' Not found: ' + missing.join(', ') : ' You can delete the Sorted tab now.'));
}

function lookup(url) {
  if (!/^https?:\/\//i.test(url)) throw new Error('That is not a web link.');
  var res = UrlFetchApp.fetch(url, { muteHttpExceptions: true, followRedirects: true });
  if (res.getResponseCode() >= 400) throw new Error('The shop page answered ' + res.getResponseCode() + '. Type the details in by hand.');
  return parseListing(res.getContentText(), url);
}

function table() {
  var sheet = SpreadsheetApp.getActive().getSheetByName(TAB);
  if (!sheet) throw new Error('There is no tab called ' + TAB + '.');
  var all = sheet.getDataRange().getValues(), at = {};
  all[0].forEach(function (name, i) { if (name) at[String(name).trim()] = i; });
  return { sheet: sheet, at: at, rows: all.slice(1) };
}

/** Text that looks like a formula is stored as text, so nothing typed on the site can run in the Sheet. */
function plain(value) {
  var s = String(value == null ? '' : value).slice(0, 5000);
  return /^[=+@-]/.test(s) && isNaN(Number(s)) ? "'" + s : s;
}

function writeCells(t, rowNumber, item) {
  Object.keys(item).forEach(function (k) { if (k in t.at) t.sheet.getRange(rowNumber, t.at[k] + 1).setValue(plain(item[k])); });
}

function findRow(t, id) {
  for (var i = 0; i < t.rows.length; i++) if (String(t.rows[i][t.at.id]) === String(id)) return i + 2;
  // Rows typed by hand may have no id yet, while the site has made one up for them.
  throw new Error('No row in the Sheet has the id ' + id + '. Type that id into column A of its row, then save again.');
}

function firstEmptyRow(t) {
  for (var i = t.rows.length - 1; i >= 0; i--) if (t.rows[i].some(function (c) { return c !== ''; })) return i + 3;
  return 2;
}

function readRow(t, rowNumber) {
  var row = t.rows[rowNumber - 2], out = {}, zone = SpreadsheetApp.getActive().getSpreadsheetTimeZone();
  Object.keys(t.at).forEach(function (k) {
    var v = row[t.at[k]];
    out[k] = v instanceof Date ? Utilities.formatDate(v, zone, 'yyyy-MM-dd') : String(v);
  });
  return out;
}

var PRIVATE = ['price_paid', 'shipping_cost', 'other_fees', 'amount_owed', 'currency', 'tracking_no', 'private_notes'];

function doPost(e) {
  var out;
  try { out = answer(JSON.parse(e.postData.contents)); out.ok = true; }
  catch (err) { out = { ok: false, error: String(err.message || err) }; }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

function answer(body) {
  if (!body.key || String(body.key) !== ownerKey()) { Utilities.sleep(800); throw new Error('The owner key is wrong.'); }
  if (body.action === 'lookup') return { found: lookup(String(body.url || '')) };
  if (body.action === 'check') return { count: table().rows.filter(function (r) { return r.some(function (c) { return c !== ''; }); }).length };
  if (body.action === 'private') {
    var t = table(), full = readRow(t, findRow(t, body.id)), item = {};
    PRIVATE.forEach(function (k) { if (full[k]) item[k] = full[k]; });
    return { item: item };
  }
  if (body.action !== 'add' && body.action !== 'update') throw new Error('Unknown request.');

  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var now = table(), given = body.item || {};
    if (body.action === 'add') {
      if (now.rows.some(function (r) { return String(r[now.at.id]) === String(given.id); })) throw new Error('That id is already in the Sheet. Reload the page and try again.');
      writeCells(now, firstEmptyRow(now), given);
    } else writeCells(now, findRow(now, given.id), given);
    SpreadsheetApp.flush();
    return { id: given.id };
  } finally { lock.releaseLock(); }
}

// <listing-parser>
function decodeEntities(s) {
  var named = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
  return String(s).replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, function (all, code) {
    if (code.charAt(0) === '#') {
      var hex = code.charAt(1).toLowerCase() === 'x';
      var n = parseInt(code.slice(hex ? 2 : 1), hex ? 16 : 10);
      return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : all;
    }
    return named[code.toLowerCase()] || all;
  });
}

function parseListing(html, pageUrl) {
  var meta = {};
  (html.match(/<meta\b[^>]*>/gi) || []).forEach(function (tag) {
    var key = /(?:property|name|itemprop)\s*=\s*["']([^"']+)["']/i.exec(tag);
    var val = /content\s*=\s*"([^"]*)"/i.exec(tag) || /content\s*=\s*'([^']*)'/i.exec(tag);
    if (key && val && !meta[key[1].toLowerCase()]) meta[key[1].toLowerCase()] = decodeEntities(val[1]).trim();
  });

  // Shops usually describe the product in JSON-LD, which is more exact than the page title.
  var product = {};
  function visit(node) {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) { node.forEach(visit); return; }
    if ([].concat(node['@type'] || []).some(function (t) { return /^Product(Group)?$/i.test(t); }) && !product.name) product = node;
    if (node['@graph']) visit(node['@graph']);
  }
  var re = /<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi, m;
  while ((m = re.exec(html))) { try { visit(JSON.parse(m[1].trim())); } catch (e) { /* not valid JSON, skip it */ } }

  var image = [].concat(product.image || [])[0];
  if (image && typeof image === 'object') image = image.url || image.contentUrl;
  image = image || meta['og:image:secure_url'] || meta['og:image'] || meta['twitter:image'] || '';
  if (image) image = absoluteUrl(decodeEntities(image), pageUrl);

  var offer = [].concat(product.offers || [])[0] || {};
  var title = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html);
  var name = product.name || meta['og:title'] || (title ? title[1] : '');
  var host = (/^https?:\/\/([^\/?#:]+)/i.exec(pageUrl) || ['', ''])[1].replace(/^www\./, '');
  return {
    official_name: decodeEntities(name).replace(/\s+/g, ' ').trim(),
    image_url: image,
    seller: meta['og:site_name'] || host,
    price: String(offer.price || offer.lowPrice || meta['product:price:amount'] || meta['og:price:amount'] || ''),
    currency: String(offer.priceCurrency || meta['product:price:currency'] || meta['og:price:currency'] || '')
  };
}

function absoluteUrl(link, pageUrl) {
  var origin = (/^(https?:)\/\/[^\/?#]+/i.exec(pageUrl) || ['', 'https:']);
  if (/^https?:\/\//i.test(link)) return link;
  if (/^\/\//.test(link)) return origin[1] + link;
  if (/^[a-z][a-z0-9+.-]*:/i.test(link)) return '';
  if (link.charAt(0) === '/') return origin[0] + link;
  return pageUrl.replace(/[?#].*$/, '').replace(/[^\/]*$/, '') + link;
}
// </listing-parser>
