// Everything printed or written in the office, drawn by props-print.js in a browser (needs macOS fonts).
// LIB=<path of the test browser module with open()> node tools/office/props-print.mjs  -> assets/office/props-print.webp. The game's server must be running (URL=...).
import fs from 'fs'; import { execFileSync } from 'child_process'; import { fileURLToPath } from 'url'; import path from 'path'; import os from 'os';
const { open } = await import(process.env.LIB), base = process.env.URL || 'http://127.0.0.1:8617/', here = path.dirname(fileURLToPath(import.meta.url)), out = path.join(here, '../../assets/office/props-print.webp'), tmp = process.env.PNG || path.join(os.tmpdir(), 'props-print.png');
const { page, logs, close } = await open(base + 'assets/alien.json'); await page.evaluate(() => Promise.all(['28px "Bradley Hand"', 'bold 28px Noteworthy', '28px "Marker Felt"', '28px "DIN Condensed"', '28px "Chalkboard SE"'].map(f => document.fonts.load(f))));
const png = await page.evaluate(async () => (await import('/tools/office/props-print.js')).draw()); fs.writeFileSync(tmp, Buffer.from(png.split(',')[1], 'base64')); console.log(logs.filter(l => !l.startsWith('404') && !/404/.test(l)).join('\n')); await close();
execFileSync('cwebp', ['-quiet', '-q', '84', '-m', '6', tmp, '-o', out]); console.log(fs.statSync(out).size); process.exit(0);
