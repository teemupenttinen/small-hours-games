// Where each printed thing lies in assets/office/props-print.webp. tools/office/props-print.mjs draws the picture from the same table, so change both together.
const row = (n, w, h, k) => Array.from({ length: k }, (_, i) => [n + i, w, h]);
const LIST = [['board', 896, 576], ['plan', 512, 360], ['dir', 384, 512], ...row('poster', 288, 400, 3), ...row('paper', 192, 272, 8), ...row('note', 192, 256, 9), ['cal', 192, 256], ['file', 256, 336], ['cork', 256, 256], ...row('spine', 48, 256, 16),
  ...row('bag', 112, 144, 6), ...row('srv', 512, 64, 5), ...row('photo', 160, 112, 4), ['exit', 256, 128], ['plate', 512, 96], ['card', 256, 160], ['pad', 128, 160], ['copier', 256, 112], ['coffee', 128, 160], ['price', 256, 32], ...row('can', 96, 96, 6), ...row('sticky', 96, 96, 18), ...row('label', 160, 96, 8), ['white', 64, 64], ['grille', 128, 96], ['clock', 128, 128], ['keys', 128, 32], ['wc', 96, 96], ['book', 256, 176]];
export const SIZE = 2048;
// shelves, tallest first
export const CELL = (() => { const out = {}; let x = 0, y = 0, h = 0; for (const [n, w, t] of [...LIST].sort((a, b) => b[2] - a[2] || b[1] - a[1])) { if (x + w > SIZE) { x = 0; y += h; h = 0; } out[n] = [x, y, w, t]; x += w; h = Math.max(h, t); } out.end = y + h; return out; })();
// u0, v0 (bottom left), u1, v1 of a cell, a little inside its edge
export const uv = n => { const [x, y, w, h] = CELL[n], e = n === 'white' ? 24 : 1.2; return [(x + e) / SIZE, 1 - (y + h - e) / SIZE, (x + w - e) / SIZE, 1 - (y + e) / SIZE]; };
