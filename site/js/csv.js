// CSV reading and writing, shared by the site and the build scripts.
export function parseCSV(text, delimiter) {
  text = String(text).replace(/^\uFEFF/, '');
  if (!delimiter) {
    const first = text.slice(0, (text.indexOf('\n') + 1 || text.length + 1) - 1);
    delimiter = first.split('\t').length > first.split(',').length ? '\t' : ',';
  }
  const rows = [];
  let row = [], cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"' && cell === '') quoted = true;
    else if (c === delimiter) { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += c;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows.filter(r => r.some(c => c.trim() !== ''));
}

export function toObjects(rows) {
  if (!rows.length) return [];
  const head = rows[0].map(h => h.trim());
  return rows.slice(1).map(r => Object.fromEntries(head.map((h, i) => [h, (r[i] ?? '').trim()]).filter(([h]) => h)));
}

const quote = v => /[",\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
export function toCSV(items, columns) {
  const line = cells => cells.map(c => quote(String(c ?? ''))).join(',');
  return [line(columns), ...items.map(it => line(columns.map(c => it[c])))].join('\n') + '\n';
}
