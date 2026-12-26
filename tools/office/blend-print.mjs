// Draws the pictures of js/office/fears/blend.js (see blend-print.js) in a browser: needs the fonts of macOS, cwebp, and the game's server running (URL=...).
// LIB=<path of the test browser module with open()> SHOTS=<folder with card1..4.jpg, photoA1 A2 B1 B2.jpg, see blend-shots.mjs> node tools/office/blend-print.mjs  -> assets/office/blend-a.webp, blend-n.webp
import fs from 'fs'; import { execFileSync } from 'child_process'; import { fileURLToPath } from 'url'; import path from 'path'; import os from 'os';
const { open } = await import(process.env.LIB), base = process.env.URL || 'http://127.0.0.1:8617/', here = path.dirname(fileURLToPath(import.meta.url)), tmp = process.env.PNG || os.tmpdir(), shots = {};
if (process.env.SHOTS) for (const f of fs.readdirSync(process.env.SHOTS)) if (/^(card\d|photo[AB]\d)\.jpg$/.test(f)) shots[f.slice(0, -4)] = 'data:image/jpeg;base64,' + fs.readFileSync(path.join(process.env.SHOTS, f)).toString('base64');
const { page, logs, close } = await open(base + 'assets/alien.json'); await page.evaluate(() => Promise.all(['600 28px "Bradley Hand"', '700 28px "Helvetica Neue"'].map(f => document.fonts.load(f))));
const r = await page.evaluate(async s => (await import('/tools/office/blend-print.js')).draw(s), shots); await close(); console.log(logs.filter(l => !/404/.test(l)).join('\n'));
for (const [k, q] of [['a', ['-q', '82', '-alpha_q', '90', '-exact']], ['n', ['-q', '88', '-sharp_yuv']]]) { const png = path.join(tmp, `blend-${k}.png`), out = path.join(here, `../../assets/office/blend-${k}.webp`); fs.writeFileSync(png, Buffer.from(r[k].split(',')[1], 'base64')); execFileSync('cwebp', ['-quiet', '-m', '6', ...q, png, '-o', out]); console.log(k, fs.statSync(out).size); }
process.exit(0);
