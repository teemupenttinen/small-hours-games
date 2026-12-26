// const { page, logs, shot, close } = await open('mode=office&cp=s1&fear=dark')   a headless browser on the game. ALWAYS close().
// Needs playwright-core (npm i --no-save playwright-core) and a Chromium: CHROME=<path>, or the one playwright installs. node serve.mjs must be running.
// Pointer lock is faked: a test must never take anybody's real mouse. SOFT=1 (the default on Linux) draws without a graphics card: right, but slow.
import fs from 'fs';
import { chromium } from 'playwright-core';
const soft = process.env.SOFT ? process.env.SOFT !== '0' : process.platform === 'linux';
export async function open(query, { w = +process.env.W || (soft ? 960 : 1280), h = Math.round(w * 9 / 16), secs = 300 } = {}) {
  const b = await chromium.launch({ executablePath: process.env.CHROME || undefined, headless: true, args: [...(soft ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : ['--use-angle=metal', '--enable-gpu']), '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--mute-audio'] });
  const kill = setTimeout(() => { console.log('page open for too long, closed'); b.close().catch(() => {}); }, secs * 1000); kill.unref?.();
  const page = await b.newPage({ viewport: { width: w, height: h } });
  await page.addInitScript(() => { let el = null; Object.defineProperty(document, 'pointerLockElement', { get: () => el, configurable: true }); const ev = () => setTimeout(() => document.dispatchEvent(new Event('pointerlockchange')), 0); Element.prototype.requestPointerLock = function () { el = this; ev(); return Promise.resolve(); }; Document.prototype.exitPointerLock = function () { if (el) { el = null; ev(); } }; });
  // Without a graphics card, making every shader ready takes minutes. Unless FULL=1, only what is really drawn gets its shaders, when it is drawn; and the page's own loop does not draw: step() and draw() in the test do
  if (soft && !process.env.FULL) await page.route('**/js/main.js', async r => { const q = await r.fetch(); let t = await q.text(); for (const [a, b] of [['if (first) yield* shaders();', ''], ['warm(); if (first) yield [0.96, drawn()];', 'G.pipe.cut?.();'], ['if (G.manual) return;', 'return;']]) { if (!t.includes(a)) throw new Error('lib.mjs: main.js has changed: ' + a); t = t.replace(a, b); } await r.fulfill({ response: q, body: t }); });
  // LOGIC=1: nothing is drawn at all. Whole nights pass in seconds: for rules, pace and errors, not for looks
  if (process.env.LOGIC) await page.addInitScript(() => { const p = WebGL2RenderingContext.prototype; for (const k of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced', 'drawRangeElements', 'texImage2D', 'texSubImage2D', 'texImage3D', 'texSubImage3D', 'compressedTexImage2D', 'generateMipmap', 'readPixels', 'blitFramebuffer', 'clear', 'finish']) p[k] = () => {}; });
  const logs = []; page.on('console', m => { if (m.type() !== 'log') logs.push(m.type() + ': ' + m.text()); }); page.on('pageerror', e => logs.push('PAGEERROR ' + e.stack)); page.on('response', r => { if (r.status() >= 400) logs.push(r.status() + ' ' + r.url()); });
  await page.goto(`http://127.0.0.1:${process.env.PORT || 8617}/index.html?` + query); await page.waitForFunction(() => window.G?.ready || document.getElementById('play').textContent.includes('not'), null, { timeout: secs * 800 });
  return { page, logs, shot: async p => {      // the canvas itself (page.screenshot waits for a frame that a slow machine never finishes). The texts of the HUD are not in it
      const u = await page.evaluate(() => { G.pipe.render(1 / 30, G.t); return document.querySelector('canvas').toDataURL('image/jpeg', 0.85); }); fs.writeFileSync(p, Buffer.from(u.split(',')[1], 'base64')); }, close: async () => { clearTimeout(kill); await b.close().catch(() => {}); } };
}
