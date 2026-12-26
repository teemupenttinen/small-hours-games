// node interview.mjs [n]   the judgement of the exit interview without a screen: who gets which fear. Exits 1 if a limit is broken.
// dice: people who answer anything, behaving anyhow. honest: thirteen people, each afraid of one thing, who answer as such a person would.
// LIKELY was written by reading the questions as that person, not by reading the weights: letters are the answers they could give, the first is given most often.
// Where nothing fits (-) they answer anything. No browser and no server needed.
import { registerHooks } from 'node:module';
const root = new URL('../../../', import.meta.url); registerHooks({ resolve: (s, c, next) => s === 'three' ? { url: new URL('vendor/three.module.min.js', root).href, shortCircuit: true, format: 'module' } : next(s, c) });
const { FEARS, QUESTIONS, offered, decide, honest, shuffled, evening, foretold, SCARES, NOTICES, GLASS } = await import(new URL('js/office/interview.js', root).href);
const N = +process.argv[2] || 40000; let seed = 7; const R = () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }, any = a => a[Math.floor(R() * a.length)], FIX = QUESTIONS.filter(q => q.say);
//                light seat  hair  swim  lift  tiles three home  name  desk  hear
const LIKELY = {
  dark:   'a     -     -     ba    c     -     dc    -     -     b     cb',
  eyes:   'd     bd    -     -     -     d     -     -     a     c     -',
  small:  'a     -     ab    a     -     bc    b     -     -     -     b',
  deep:   '-     -     -     a     b     a     -     -     -     -     a',
  tight:  '-     a     -     -     a     c     -     -     -     -     c',
  hound:  'ab    da    -     d     -     -     -     -     da    -     c',
  party:  '-     ab    ca    -     d     -     -     c     -     -     -',
  doctor: '-     -     b     -     -     -     a     -     -     -     d',
  fake:   'ca    d     -     -     -     -     c     -     -     d     -',
  call:   'b     a     -     c     -     -     d     -     b     -     bc',
  fall:   '-     c     -     -     b     -     -     d     -     -     -',
  double: '-     -     d     -     -     -     c     a     c     a     -',
  hush:   'b     b     -     -     -     -     -     b     a     bc    cb' };
// what somebody does with their eyes and breath meanwhile, through the interview's own arithmetic
const { Interview } = await import(new URL('js/office/interview.js', root).href);
// an answer nearly given now and then, a slow one, and the lamp: woken at once, late, or never
const habits = picks => { const x = {}, add = (w, k) => { for (const f in w) x[f] = (x[f] || 0) + w[f] * k; }; for (const q of FIX) { if (R() < 0.12) { const i = Math.floor(R() * q.say.length); if (i !== picks[q.id]) { add(q.say[i][1], 0.1); add({ double: 1 }, 0.12); } } if (R() < 0.08) add({ doctor: 1 }, 0.12); } const l = R() * 3; if (l < 0.35) add({ dark: 1 }, 0.35); else if (l > 2.65) add({ call: 1 }, 0.35); return x; };
const acting = o => { const some = m => R() < 0.4 ? 0 : -Math.log(1 - R()) * m, back = Math.round(some(2)); return Interview.prototype.behaviour.call({ extra: habits(o), back: { n: back, quick: Math.round(back * R()), secs: back * 1.5 * R() * 2 }, seen: { window: some(4), ceiling: some(3) }, air: some(2) }); };
const count = () => Object.fromEntries(FEARS.map(f => [f, 0])), pc = (x, n) => (100 * x / n).toFixed(1).padStart(5);
const run = (n, who, act) => { const m = count(), s = count(), seen = count(); let same = 0; for (let k = 0; k < n; k++) { const { picks, f } = who(), x = act ? acting(picks) : {}; if (act && R() < 0.2) { const id = any(SCARES.self), q = FIX.find(e => e.id === id), before = {}; for (const e of FIX) { if (e === q) break; before[e.id] = picks[e.id]; } picks[q.id] = foretold(q, before, x); x.double = (x.double || 0) + 0.3; }      // one question answers itself
    const o = offered(picks, x); for (const e of o) seen[e]++; picks.refuse = f && o.includes(f) ? f : any(o); const r = decide(picks, x); m[r.main]++; s[r.second]++; if (r.main === r.second) same++; } return { m, s, seen, same }; };
const dice = () => { const picks = {}; for (const q of FIX) picks[q.id] = Math.floor(R() * q.say.length); return { picks }; };
// somebody in a hurry: always the same row, through the interview's own shuffling
const lazy = row => { const at = l => row < 0 ? l.length - 1 : row, picks = {}; for (const q of FIX) picks[q.id] = q.say.indexOf(shuffled(q.say, R)[at(q.say)]); const o = shuffled(offered(picks), R); picks.refuse = o[at(o)]; return decide(picks).main; };
// slip: how often they answer something else after all
const person = (f, slip) => () => { const picks = dice().picks, L = LIKELY[f].split(/\s+/); FIX.forEach((q, i) => { if (L[i] !== '-' && R() >= slip) picks[q.id] = L[i].charCodeAt(R() < 0.75 ? 0 : Math.floor(R() * L[i].length)) - 97 || 0; }); return { picks, f }; };
let bad = 0; const fail = t => { bad++; console.log('  FAIL ' + t); };
for (const act of [false, true]) { const r = run(N, dice, act); console.log(`dice, ${act ? 'behaving anyhow' : 'sitting still'}\n         main second offered  (%)`); for (const f of FEARS) { console.log(f.padEnd(7), pc(r.m[f], N), pc(r.s[f], N), pc(r.seen[f], N)); const p = 100 * r.m[f] / N, q = 100 * r.s[f] / N; if (p > 12 || p < 5) fail(`main ${f}`); if (q > 18 || q < 4) fail(`second ${f}`); } if (r.same) fail('second is main'); }
console.log('always the same row: main (%)'); for (const [name, row] of [['first', 0], ['second', 1], ['last', -1]]) { const m = count(); for (let k = 0; k < N; k++) m[lazy(row)]++; console.log(' ', name.padEnd(7), FEARS.map(f => f + pc(m[f], N)).join(' ')); for (const f of FEARS) if (m[f] > N * 0.25 || m[f] < N * 0.04) fail(`always the ${name}: ${f}`); }
console.log('honest: main (%) when they always say so | one answer in four is something else | and the seconds they get'); const M = 20000;
for (const f of FEARS) { seed = 100 + FEARS.indexOf(f); const a = run(M, person(f, 0), true), b = run(M, person(f, 0.25), true), S = FEARS.filter(g => a.s[g] > M * 0.02).length; console.log(f.padEnd(7), pc(a.m[f], M), pc(b.m[f], M), `  ${S} kinds, most often ${FEARS.reduce((x, g) => a.s[g] > a.s[x] ? g : x)} ${pc(Math.max(...Object.values(a.s)), M)}`); if (a.m[f] < M * 0.95) fail(`honest ${f}`); if (b.m[f] < M * 0.75) fail(`nearly honest ${f}`); if (S < 6 || Math.max(...Object.values(a.s)) > M * 0.5) fail(`seconds of ${f}`); if (process.env.MORE) console.log('   ', FEARS.map(g => g + pc(a.s[g], M)).join(' ')); if (decide(honest(f)).main !== f) fail(`honest() ${f}`); }
// behaviour: how often it changes the main fear of a person throwing dice, and whether any act alone can beat a person who says plainly what it is
let moved = 0; for (let k = 0; k < N; k++) { const { picks } = dice(); picks.refuse = any(offered(picks)); if (decide(picks).main !== decide(picks, acting(picks)).main) moved++; } console.log(`behaviour changes the main fear in ${pc(moved, N)} % of dice nights`); if (moved < N * 0.05 || moved > N * 0.35) fail('weight of behaviour');
console.log('one habit, to its limit, with dice for answers: how often its fears are main (%)');
for (const [h, x] of Object.entries({ 'looks round all the time': { eyes: 0.6, hound: 0.6, fake: 0.6, hush: 0.6 }, 'stares out of the window': { tight: 0.6, fall: 0.6 }, 'looks at the ceiling': { small: 0.6 }, 'holds the breath': { deep: 0.6, hush: 0.24 }, 'wakes the lamp at once': { dark: 0.35 }, 'waits in the dark': { call: 0.35 }, 'slow with everything': { doctor: 0.36 }, 'changes every answer': { double: 0.45 } })) { const m = count(); for (let k = 0; k < 10000; k++) { const { picks } = dice(); picks.refuse = any(offered(picks, x)); m[decide(picks, x).main]++; } console.log(' ', h.padEnd(26), Object.keys(x).map(f => f + pc(m[f], 10000)).join('  ')); for (const f in x) if (m[f] > 3000 || m[f] < 770) fail(h); }
let over = 0; const wild = Object.fromEntries(FEARS.map(f => [f, 9])); for (const f of FEARS) for (let k = 0; k < 500; k++) { const { picks } = person(f, 0)(); picks.refuse = f; if (decide(picks, { ...wild, [f]: 0 }).main !== f) over++; } console.log(`the wildest behaviour for all twelve others beats a plain speaker in ${pc(over, 6500)} %`); if (over > 6500 * 0.1) fail('behaviour decides');
// the evenings: two things and one in the glass, none twice running, none before the fourth question
{ let last = [], n = 0; const seen = {}; for (let k = 0; k < N; k++) { const e = evening(last, R), l = Object.values(e.plan); if (l.length !== 2 || l.some(x => last.includes(x)) || last.includes(e.glass) || Object.entries(e.plan).some(([q, x]) => !SCARES[x].includes(q) || QUESTIONS.findIndex(y => y.id === q) < 3)) n++; last = [...l, e.glass]; for (const x of last) seen[x] = (seen[x] || 0) + 1; } console.log('evenings (%): ' + [...Object.keys(SCARES), ...GLASS].map(k => k + pc(seen[k] || 0, N)).join('  ')); if (n) fail(`${n} evenings`); for (const k of [...Object.keys(SCARES), ...GLASS]) if (!(seen[k] > N * 0.05)) fail('never ' + k); }
for (const q of QUESTIONS) { const T = [q.ask, q.slip || '', q.short, ...(q.say || []).flatMap(a => [a[0], a[2] || ''])].join(' '); if (/[\u2013\u2014]/.test(T)) fail('dash in ' + q.id); }
console.log(bad ? `${bad} limits broken` : 'all limits kept'); process.exit(bad ? 1 : 0);
