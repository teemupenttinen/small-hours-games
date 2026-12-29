# Pacing: a director that keeps the night frightening

From The Way Home (`js/woods/fear.js`), which has the most complete one in this repo. Visiting Hours has a simpler deck (`js/director.js`, "dread"). Use this when a game is long enough to wear out: when the fifth quiet minute is dull, or the third fright in a row is only noise.

The idea: **guess how afraid the player is, know how afraid they should be here, and deal small moments so that the two meet.** Creatures and big story moments are separate. This fills what lies between them.

## 1. The curve: how afraid they should be
A list of `[metres walked, 0..1]` along the way (or seconds, or stages). It climbs, but in waves. The dips are meant: **quiet, but not safe**. In The Way Home it begins at .22, first peaks at .7 a quarter of the way in, falls to .42, reaches .95 at the bog, drops to .48 where one may think it is over, and ends at 1.

## 2. The guess: how afraid they are
From what the player gives away, no sensors needed. Weights in the game (clamped to 0..1):

| Part | Weight | Comes from |
|---|---|---|
| base | .10 | |
| last frights | .46 | each adds .75 of its strength, and fades with a time constant of 20 s |
| **waiting for the next** | .62 | rises from 3 to 22 s after the last one, wears off between 55 and 110 s, times how strong the last ones were |
| danger near | .42 | only a third of that until the player **knows** about it (has seen it 1.2 s) |
| being seen | .20 | |
| behaviour | .16 | turning round, torch on and off, running, standing still |
| dark, silence | .12, .10 | |

It rises in about a second and falls in about seven. The largest single part is waiting. That is the whole theory of the thing: **after a good fright, doing nothing is the strongest move for about a minute, and after two minutes it is worth nothing.**

## 3. The deck
Some fifty small moments: a twig, one step after yours, a whistle, a car door far behind, wind that stops, a chair beside the path. Each is one line of data:

`id, kind, strength 0..1, cost (seconds of peace afterwards), where, how long it must have been quiet before, shock or not, which player it suits, condition, what it does`

How one is chosen:
- never the same twice in a night, never two of a kind in a row, rather one that this computer has not shown on earlier nights;
- as strong as the gap between target and guess asks for;
- **suited to the player**: whoever runs gets things that keep up or fall silent, whoever stands still gets things that come closer, whoever looks back gets something to see there;
- it may refuse (no room, in view, wrong moment), and then the next is tried;
- **a sighting counts only once it has been seen.** Unseen, it goes back into the deck, three tries at most.

Not dealt at all while something hunts and has seen the player, during story moments, or just before one.

## 4. Shocks are rationed
- The Way Home: five in a night at most, never in the first 70 s, 80 s apart, only where the curve is above .5, none in calm mode. The longer none has come, the likelier one is.
- Visiting Hours: two at full volume before the last assault, 70 s apart, none in calm mode.
- Each is paid for with quiet: 24 to 34 s, against 2 to 18 for the small ones.

## 5. The same guess drives the hunter
`pressure = .25 + .55 * target + .7 * (target - guess)`, times mercy. Too comfortable, and it pushes harder; had enough, and it backs off. Mercy falls by a tenth with each death in the same place, to .6 at the lowest. A long hunt lets go sooner and rests longer.

## 6. Silence
- Nature goes quiet **at once** and comes back **slowly**. Players learn that crickets mean nobody is near. Then their stopping says everything, with no new sound.
- The story can claim a silence, and nothing else may use it.

## 7. Later nights
Who has played before knows the big moments and waits for them. So each later night **leaves out two of them**, never one that was missing the last time, and moves others to another place. Waiting for what does not come is a fright that costs nothing. Kept in the browser's own storage, and only there.

## Judging it
`G.fear.log` holds a line every second and one for each moment: `{ t, s, level, target, beat, note }`. Draw level against target. Look for long stretches where nothing was dealt, for the same kind again and again, and for `unseen`. To see it (with `node tools/office/test/serve.mjs` running, no drawing):

```bash
cd tools/office/test && LOGIC=1 node look.mjs "mode=woods&cp=hunt" "" "step(60); return G.fear.log.filter(l => l.beat)"
```

The player stands still in that example. Move them for a real curve. `G.fear.off = true` turns the deck off: play both ways, to know whether it adds anything.

The guess is a guess. The weights were set by hand and have never been compared with real players. That is the first thing to do with it.
