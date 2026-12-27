// Pulls a name, photo, shop and price out of a shop listing page.
// The block between the markers is copied word for word into sheet/Code.gs (a test checks it).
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

export { parseListing };

export async function fetchListing(url) {
  const res = await fetch(url, {
    headers: { 'user-agent': 'Mozilla/5.0 (compatible; collection-tracker)', accept: 'text/html,*/*' },
    signal: AbortSignal.timeout(20000),
  });
  if (!res.ok) throw new Error(`${res.status} from the listing page`);
  return parseListing(await res.text(), res.url || url);
}
