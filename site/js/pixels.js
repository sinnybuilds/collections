// Hand-set pixels for the room. Every plush starts as the same penguin and is dressed from the words in its name.
const PENGUIN = [
  '......kkkkkk......', '....kkkkkkkkkk....', '...kkkkkkkkkkkk...', '..kkwwwkkkkwwwkk..', '..kwwwwwkkwwwwwk..', '..kwwwwwwwwwwwwk..',
  '..kweewwwwwweewk..', '..kwwewwwwwwewwk..', '..kppwwoooowwppk..', '..kppwwwddwwwppk..', '...kwwwwwwwwwwk...',
  '..kkkwwwwwwwwkkk..', '.kkkwwwwwwwwwwkkk.', '.kkkwwwhwwhwwwkkk.', '.kkkwwwhhhhwwwkkk.', '.kkkwwwwhhwwwwkkk.', '..kkwwwwwwwwwwkk..', '...kkwwwwwwwwkk...',
  '....oooo..oooo....', '...ooooo..ooooo...',
];
const STAR = [
  '........ss........', '.......ssss.......', '.......ssss.......', '......ssssss......', '.ssssssssssssssss.', '.ssssssssssssssss.', '..ssswwwsswwwsss..',
  '...sweewwwweews...', '...swwwwwwwwwws...', '...sppwoooowpps...', '...sswwwddwwwss...', '..ssssssssssssss..', '..ssssssssssssss..', '..sssssssssssss...', '.ssssss....ssssss.', '.sssss......sssss.', '.sss..........sss.',
];
const STICK = ['....yyyy....', '..yyyyyyyy..', '.yyywwyyyyy.', '.yywwyyyyyy.', '.yyyyyyyyyy.', '..yyyyyyyy..', '....yyyy....', '....gggg....', '....gkkg....', '....gkkg....', '....gkkg....', '....gkkg....', '....gkkg....', '....gkkg....', '....gggg....'];
const BASE = { k: '#2b2a33', w: '#fbf7ee', e: '#2b2a33', p: '#f3a9b8', o: '#ee9a45', d: '#c9742a', h: '#ee9a45', s: '#f4d35e', y: '#f3dc8a', g: '#8d8577' };

export function stamp(c, rows, x, y, colours = {}, flip = false) {
  const pal = { ...BASE, ...colours };
  rows.forEach((row, j) => [...row].forEach((ch, i) => { if (ch === '.' || !pal[ch]) return; c.fillStyle = pal[ch]; c.fillRect(x + (flip ? row.length - 1 - i : i), y + j, 1, 1); }));
}
const box = (c, col, x, y, w, h) => { c.fillStyle = col; c.fillRect(x, y, w, h); };

/** [pattern, colours, what to add behind, what to add in front] */
const LOOKS = [
  [/bayaba/, { w: '#3a3942', k: '#201f27', h: '#3a3942', e: '#8f8d99' }],
  [/silver/, { k: '#b4b8c2', o: '#8f939e', d: '#737782', h: '#8f939e' }, , c => { box(c, '#e6e8ee', 7, 0, 1, 2); box(c, '#e6e8ee', 10, 0, 1, 2); box(c, '#e6e8ee', 7, 2, 4, 1); }],
  [/snow/, { k: '#cfe0ef', o: '#86b2d8', d: '#5f93c0', h: '#86b2d8', p: '#b7d5ec', e: '#4c78a3' }],
  [/heart baby|pink|white day/, { k: '#eda3b7', h: '#d8607f' }],
  [/baby ice/, { k: '#a5cfe3', h: '#7fb7d6' }],
  [/tan/, { k: '#4a3128', w: '#eccba2' }],
  [/sunflower/, { k: '#e9b949', h: '#a8692c' }, c => { for (const [x, y] of [[0, 3], [0, 8], [3, 0], [8, -1], [13, 0], [15, 3], [15, 8]]) box(c, '#f6d568', x, y, 3, 3); }],
  [/sunny/, { k: '#f0cd55' }],
  [/moon|float/, {}, c => { box(c, '#f4d977', -1, 1, 5, 17); box(c, '#f4d977', 1, 15, 14, 4); box(c, '#fbeeb0', -1, 3, 1, 13); box(c, '#f4d977', 0, 0, 7, 3); }],
  [/strawberry/, {}, , c => { box(c, '#d8434a', 3, 0, 12, 4); box(c, '#d8434a', 2, 2, 14, 2); for (const [x, y] of [[4, 1], [8, 2], [12, 1], [6, 3], [10, 0], [14, 3]]) box(c, '#f8dca0', x, y, 1, 1); box(c, '#5c9a4f', 7, -1, 4, 1); box(c, '#5c9a4f', 8, -2, 2, 1); }],
  [/panda/, { k: '#f4f0e8' }, , c => { box(c, '#2b2a33', 2, 0, 4, 3); box(c, '#2b2a33', 12, 0, 4, 3); box(c, '#2b2a33', 1, 12, 3, 4); box(c, '#2b2a33', 14, 12, 3, 4); }],
  [/check/, {}, , c => { for (let y = 10; y < 16; y++) for (let x = 2; x < 16; x++) box(c, x % 4 < 2 && y % 4 < 2 ? '#e8c84d' : (x + y) % 2 ? '#faeeb4' : '#f5e08a', x, y, 1, 1); }],
  [/red outfit|red /, {}, , c => { box(c, '#cf3f43', 2, 11, 14, 6); box(c, '#a92f36', 8, 11, 2, 6); box(c, '#f3e3d3', 4, 14, 3, 2); box(c, '#f3e3d3', 11, 14, 3, 2); }],
  [/black jacket/, {}, , c => { box(c, '#43414e', 2, 11, 5, 6); box(c, '#43414e', 11, 11, 5, 6); box(c, '#8a8797', 6, 11, 1, 5); box(c, '#8a8797', 11, 11, 1, 5); }],
  [/dots/, {}, , c => { for (const [x, y] of [[3, 1], [9, 1], [13, 4], [2, 9], [6, 12], [12, 12], [4, 16], [10, 15], [14, 9]]) box(c, '#7fb3dc', x, y, 2, 2); }],
  [/bath/, {}, , c => { box(c, '#f4f1ea', 2, 1, 14, 3); box(c, '#f4f1ea', 0, 1, 3, 4); box(c, '#f4f1ea', 15, 1, 3, 4); box(c, '#cfd9e2', 3, 3, 12, 1); }],
  [/devil|angel/, {}, , c => { box(c, '#c8393f', 3, -1, 2, 3); box(c, '#c8393f', 13, -1, 2, 3); box(c, '#f6dd7d', 6, -3, 6, 1); }],
  [/scarf/, {}, , c => { box(c, '#3a63b8', 3, 10, 12, 2); box(c, '#3a63b8', 11, 12, 2, 4); }],
  [/crown/, {}, , c => { box(c, '#f1c84c', 6, -1, 6, 2); box(c, '#f1c84c', 6, -3, 1, 2); box(c, '#f1c84c', 8, -3, 2, 2); box(c, '#f1c84c', 11, -3, 1, 2); }],
  [/fish|taiyaki|bungeo/, {}, , c => { box(c, '#c98b4a', 5, 13, 7, 3); box(c, '#c98b4a', 12, 12, 2, 5); box(c, '#7a4b22', 6, 14, 1, 1); }],
  [/x'?mas|christmas/, {}, , c => { box(c, '#c8393f', 4, 0, 10, 3); box(c, '#c8393f', 7, -2, 5, 2); box(c, '#fbf7ee', 3, 3, 12, 1); box(c, '#fbf7ee', 12, -3, 2, 2); }],
  [/baby/, { k: '#8f929c' }],
];

/** Draws one plush, standing on y. Returns nothing, so callers can treat it like any other sprite. */
export function plush(c, x, y, name) {
  const text = name.toLowerCase();
  c.save();
  if (/\bstar\b/.test(text)) { c.translate(x, y - STAR.length); stamp(c, STAR, 0, 0); c.restore(); return; }
  const face = /pouch|voice|face|cushion|coin/.test(text), rows = face ? PENGUIN.slice(0, 11) : PENGUIN;
  c.translate(x, y - rows.length);
  const on = LOOKS.filter(([re]) => re.test(text)), colours = Object.assign({}, ...on.map(l => l[1]).reverse());
  if (!face) on.forEach(l => l[2]?.(c));
  stamp(c, rows, 0, 0, colours);
  if (!face) on.forEach(l => l[3]?.(c));
  c.restore();
}
export const lightstick = (c, x, y) => stamp(c, STICK, x, y - STICK.length);

/** The one that lives in the room. Two frames make a waddle. */
export function walker(c, frame, flip, blink) {
  c.clearRect(0, 0, 18, 21);
  const rows = PENGUIN.map(r => r);
  if (blink) { rows[6] = rows[5]; rows[7] = '..kweewwwwwweewk..'; }
  if (frame === 1) rows[19] = '...ooooo..........'; if (frame === 3) rows[19] = '..........ooooo...';
  stamp(c, rows, 0, frame % 2 ? 0 : 1, {}, flip);
}

/** Room furniture. `p` is the palette of the chosen wallpaper; everything stands on the floor line `f`. */
export const furniture = {
  window(c, x, f, p) {
    box(c, p.wood, x, f - 104, 42, 48); box(c, p.sky, x + 3, f - 101, 36, 42);
    if (p.night) { box(c, '#f6ecc4', x + 26, f - 96, 7, 7); box(c, p.sky, x + 24, f - 97, 5, 5); for (const [a, b] of [[8, 92], [14, 76], [20, 86], [32, 72], [10, 66]]) box(c, '#f6ecc4', x + a, f - b, 1, 1); }
    else { box(c, '#fff', x + 7, f - 92, 11, 3); box(c, '#fff', x + 10, f - 94, 6, 2); box(c, '#fff', x + 23, f - 80, 12, 3); box(c, '#fff', x + 26, f - 82, 5, 2); }
    box(c, p.wood, x + 20, f - 101, 2, 42); box(c, p.wood, x + 3, f - 81, 36, 2); box(c, p.dark, x - 2, f - 57, 46, 3);
    box(c, p.cloth, x - 3, f - 107, 9, 44); box(c, p.cloth, x + 36, f - 107, 9, 44); box(c, p.cloth2, x - 1, f - 107, 2, 44); box(c, p.cloth2, x + 40, f - 107, 2, 44); box(c, p.dark, x - 5, f - 109, 52, 2);
  },
  plant(c, x, f, p) {
    for (const [a, b, h] of [[10, 34, 18], [15, 40, 24], [20, 36, 20], [6, 28, 12], [25, 29, 13]]) { box(c, p.leaf, x + a, f - b, 4, h); box(c, p.leaf2, x + a + 1, f - b, 1, h); }
    box(c, p.pot, x + 8, f - 14, 18, 14); box(c, p.dark, x + 7, f - 15, 20, 3);
  },
  lamp(c, x, f, p) {
    c.globalAlpha = p.night ? .16 : .07; c.fillStyle = '#ffe9a8'; c.beginPath(); c.moveTo(x + 11, f - 62); c.lineTo(x + 27, f - 62); c.lineTo(x + 46, f); c.lineTo(x - 8, f); c.fill(); c.globalAlpha = 1;
    box(c, p.dark, x + 18, f - 62, 2, 60); box(c, p.dark, x + 12, f - 2, 14, 2); box(c, '#f6e2a0', x + 9, f - 74, 20, 12); box(c, '#e6c878', x + 9, f - 64, 20, 2);
  },
  bed(c, x, f, p) {
    box(c, p.wood, x, f - 34, 5, 34); box(c, p.wood, x + 71, f - 24, 5, 24); box(c, p.dark, x + 5, f - 10, 66, 5); box(c, '#f7f1e4', x + 5, f - 20, 66, 10);
    box(c, p.cloth, x + 24, f - 23, 47, 14); box(c, p.cloth2, x + 24, f - 23, 47, 2); for (let i = 0; i < 5; i++) box(c, p.cloth2, x + 29 + i * 9, f - 16, 3, 3);
    box(c, '#fffaf0', x + 7, f - 26, 15, 8);
  },
  table(c, x, f, p) {
    box(c, p.wood, x, f - 20, 40, 4); box(c, p.dark, x, f - 16, 40, 1); box(c, p.wood, x + 4, f - 16, 3, 16); box(c, p.wood, x + 33, f - 16, 3, 16);
    box(c, '#fbf7ee', x + 8, f - 26, 7, 6); box(c, '#fbf7ee', x + 15, f - 24, 2, 3); box(c, '#d6a06a', x + 9, f - 26, 5, 1); box(c, '#d8434a', x + 24, f - 26, 8, 6); box(c, '#f8dca0', x + 26, f - 24, 1, 1); box(c, '#f8dca0', x + 29, f - 23, 1, 1); box(c, '#5c9a4f', x + 26, f - 27, 4, 1);
  },
  rug(c, x, f, p) { c.fillStyle = p.cloth2; c.beginPath(); c.ellipse(x + 30, f + 18, 34, 8, 0, 0, 7); c.fill(); c.fillStyle = p.cloth; c.beginPath(); c.ellipse(x + 30, f + 18, 28, 6, 0, 0, 7); c.fill(); },
};
export { box };
