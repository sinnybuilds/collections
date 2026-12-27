// Every column the tracker knows about. Shared by the site, the build and the tests.
// All fields are optional. `private` columns never leave the owner's Sheet.
export const FIELDS = {
  id:            { label: 'ID', kind: 'text', system: true },
  collections:   { label: 'Collections', kind: 'collections' },
  have:          { label: 'Do I have it?', kind: 'select', options: ['owned', 'wishlist', 'no'] },
  tracking:      { label: 'Order status', kind: 'select', options: ['ordered', 'paid', 'shipped', 'at forwarder', 'arrived', 'cancelled'] },
  nickname:      { label: 'Nickname', kind: 'text' },
  official_name: { label: 'Official name', kind: 'text' },
  event:         { label: 'Event or release', kind: 'text' },
  type:          { label: 'Type', kind: 'text' },
  colour:        { label: 'Colour', kind: 'text' },
  version:       { label: 'Version', kind: 'text' },
  theme:         { label: 'Theme', kind: 'text' },
  section:       { label: 'Section', kind: 'text' },
  build_status:  { label: 'Build', kind: 'select', options: ['built', 'not built'] },
  set_number:    { label: 'Set number', kind: 'text' },
  piece_count:   { label: 'Pieces', kind: 'number' },
  group:         { label: 'Group', kind: 'text' },
  member:        { label: 'Member', kind: 'text' },
  artist_credit: { label: 'Credited as', kind: 'text' },
  format:        { label: 'Format', kind: 'text' },
  region:        { label: 'Region', kind: 'text' },
  catalog_no:    { label: 'Catalogue number', kind: 'text' },
  release_date:  { label: 'Released', kind: 'date' },
  quantity:      { label: 'Quantity', kind: 'number' },
  date_acquired: { label: 'Got it on', kind: 'date' },
  added_on:      { label: 'Logged on', kind: 'date' },
  seller:        { label: 'Seller', kind: 'text' },
  ordered_on:    { label: 'Ordered on', kind: 'date' },
  shipped_on:    { label: 'Shipped on', kind: 'date' },
  expected_on:   { label: 'Expected', kind: 'date' },
  arrived_on:    { label: 'Arrived on', kind: 'date' },
  listing_url:   { label: 'Listing link', kind: 'url' },
  image_url:     { label: 'Photo link', kind: 'url' },
  photo:         { label: 'Own photo', kind: 'image' },
  photo_2:       { label: 'Second photo', kind: 'image' },
  group_photo:   { label: 'Theme photo', kind: 'image' },
  tags:          { label: 'Tags', kind: 'tags' },
  notes:         { label: 'Notes', kind: 'long' },
  instruction_pdf:   { label: 'Instructions file', kind: 'text' },
  instruction_pages: { label: 'Instruction pages', kind: 'text' },
  price_paid:    { label: 'Price paid', kind: 'number', private: true },
  shipping_cost: { label: 'Shipping', kind: 'number', private: true },
  other_fees:    { label: 'Other fees', kind: 'number', private: true },
  amount_owed:   { label: 'Still owed', kind: 'number', private: true },
  currency:      { label: 'Currency', kind: 'text', private: true },
  tracking_no:   { label: 'Parcel tracking number', kind: 'text', private: true },
  private_notes: { label: 'Private notes', kind: 'long', private: true },
};

export const COLUMNS = Object.keys(FIELDS);
export const PRIVATE = COLUMNS.filter(c => FIELDS[c].private);
export const PUBLIC = COLUMNS.filter(c => !FIELDS[c].private);
export const ON_THE_WAY = ['ordered', 'paid', 'shipped', 'at forwarder'];

// Other spellings seen in exports and in other people's spreadsheets.
const ALIASES = {
  name: 'official_name', title: 'official_name', item: 'official_name', 'item name': 'official_name', product: 'official_name',
  event_or_release: 'event', release: 'event', album: 'event', series: 'theme', 'set': 'set_number', 'set no': 'set_number',
  color: 'colour', variant: 'version', edition: 'version', category: 'section', collection: 'collections',
  owned: 'have', status: 'have', qty: 'quantity', count: 'quantity', pieces: 'piece_count', url: 'listing_url', link: 'listing_url',
  image: 'image_url', picture: 'image_url', photo_url: 'image_url', price: 'price_paid', cost: 'price_paid', paid: 'price_paid',
  shipping: 'shipping_cost', owed: 'amount_owed', remarks: 'notes', note: 'notes', 'date bought': 'date_acquired', 'date acquired': 'date_acquired',
};
export function guessField(header) {
  const h = header.trim().toLowerCase();
  const snake = h.replace(/[\s-]+/g, '_');
  if (FIELDS[snake]) return snake;
  const byLabel = COLUMNS.find(c => FIELDS[c].label.toLowerCase() === h);
  return byLabel || ALIASES[h] || ALIASES[snake] || '';
}

const YES = /^(yes|y|true|1|owned|have|got|built|sealed|x|✓)$/i;
const WISH = /^(wish|wishlist|want|wanted)$/i;
export function normaliseHave(value) {
  const v = String(value ?? '').trim();
  if (!v) return '';
  if (YES.test(v)) return 'owned';
  if (WISH.test(v)) return 'wishlist';
  return 'no';
}

export const list = v => String(v ?? '').split(/[;,]/).map(s => s.trim()).filter(Boolean);
export const slug = s => String(s ?? '').normalize('NFKD').toLowerCase().replace(/[\u0300-\u036f]/g, '')
  .replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '').slice(0, 60);

/** Clean one row: trims, drops blanks, tidies `have` and collection names. */
export function normaliseItem(raw, categories = []) {
  const it = {};
  for (const [k, v] of Object.entries(raw)) {
    const s = typeof v === 'string' ? v.trim() : v;
    if (s !== '' && s != null) it[k] = s;
  }
  if (it.have) it.have = normaliseHave(it.have);
  if (it.tracking) it.tracking = String(it.tracking).toLowerCase();
  if (it.collections) {
    const known = list(it.collections).map(c => {
      const hit = categories.find(k => k.id === c.toLowerCase() || k.name.toLowerCase() === c.toLowerCase());
      return hit ? hit.id : slug(c);
    });
    it.collections = [...new Set(known)].join(';');
  }
  return it;
}

/** Gives rows without an id a stable one, and keeps ids unique. */
export function assignIds(items) {
  const seen = new Set();
  for (const it of items) {
    let id = it.id || [list(it.collections)[0], slug(it.nickname || it.official_name || it.event || it.listing_url || 'item')].filter(Boolean).join('-');
    const base = id;
    for (let n = 2; seen.has(id); n++) id = `${base}-${n}`;
    seen.add(id);
    it.id = id;
  }
  return items;
}

export function withoutPrivate(item, extraPrivate = []) {
  const out = { ...item };
  for (const c of [...PRIVATE, ...extraPrivate]) delete out[c];
  return out;
}

/** Whether the owner has the thing now. A parcel still in the post does not count yet. */
export const isOwned = it => it.have === 'owned' && !isOnTheWay(it);
export const isOnTheWay = it => ON_THE_WAY.includes(it.tracking);
export const inCollection = (it, id) => list(it.collections).includes(id);
export const titleOf = it => it.nickname || it.official_name || it.event || 'Unnamed item';
export const howMany = it => { const n = parseInt(it.quantity, 10); return n > 0 ? n : 1; };
