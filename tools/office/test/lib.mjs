// const { page, logs, shot, close } = await open('mode=office&cp=s1&fear=dark')   a headless browser on the game. ALWAYS close().
// Needs playwright-core (npm i --no-save playwright-core) and a Chromium: CHROME=<path>, or the one playwright installs. node serve.mjs must be running.
// Pointer lock is faked: a test must never take anybody's real mouse. SOFT=1 (the default on Linux) draws without a graphics card: right, but slow.
import { chromium } from 'playwright-core';
const soft = process.env.SOFT ? process.env.SOFT !== '0' : process.platform === 'linux';
export async function open(query, { w = 1280, h = 720, secs = 300 } = {}) {
  const b = await chromium.launch({ executablePath: process.env.CHROME || undefined, headless: true, args: [...(soft ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : ['--use-angle=metal', '--enable-gpu']), '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--mute-audio'] });
  const kill = setTimeout(() => { console.log('page open for too long, closed'); b.close().catch(() => {}); }, secs * 1000); kill.unref?.();
  const page = await b.newPage({ viewport: { width: w, height: h } });
  await page.addInitScript(() => { let el = null; Object.defineProperty(document, 'pointerLockElement', { get: () => el, configurable: true }); const ev = () => setTimeout(() => document.dispatchEvent(new Event('pointerlockchange')), 0); Element.prototype.requestPointerLock = function () { el = this; ev(); return Promise.resolve(); }; Document.prototype.exitPointerLock = function () { if (el) { el = null; ev(); } }; });
  const logs = []; page.on('console', m => { if (m.type() !== 'log') logs.push(m.type() + ': ' + m.text()); }); page.on('pageerror', e => logs.push('PAGEERROR ' + e.stack)); page.on('response', r => { if (r.status() >= 400) logs.push(r.status() + ' ' + r.url()); });
  await page.goto('http://127.0.0.1:8617/index.html?' + query); await page.waitForFunction(() => window.G?.ready || document.getElementById('play').textContent.includes('not'), null, { timeout: secs * 800 });
  return { page, logs, shot: p => page.screenshot({ path: p, type: 'jpeg', quality: 85 }), close: async () => { clearTimeout(kill); await b.close().catch(() => {}); } };
}
