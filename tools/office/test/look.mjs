// node look.mjs "mode=office&cp=s1&fear=dark" out.jpg "js for the page: G is there, step(secs) runs the game by hand, return something"
import { open } from './lib.mjs';
const [q, out, js] = process.argv.slice(2), o = await open(q);
console.log(JSON.stringify(await o.page.evaluate(`(async () => { if (!G.ready) return document.getElementById('play').textContent; document.getElementById('play').click(); G.manual = true; const step = (s, draw = 6) => { const n = Math.round(s * 30); for (let i = 0; i < n; i++) { G.step(1 / 30); if (i >= n - draw) G.pipe.render(1 / 30, G.t); } }; step(1); ${js || ''} })()`)));
if (out) await o.shot(out); console.log(o.logs.slice(0, 12).join('\n')); await o.close(); process.exit(0);
