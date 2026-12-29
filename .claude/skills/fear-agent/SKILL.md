---
name: fear-agent
description: Design, build, judge and repair what frightens in a first-person horror game - a creature, a hunt, a nightmare, a scare, the pacing of a night - alone or with a swarm of agents. Use when somebody wants a new fear or monster, says a game is not scary enough, too scary, dull, unfair or repetitive, wants a horror game like the ones in this repo, or wants an independent verdict on how frightening something is. For how it looks and sounds, use the realism skill as well.
---

# Fear agent

How the thirteen nightmares of Exit Interview (`js/office/`) were made to work, written down so that the next game starts from there and not from nothing.

What this rests on: dozens of whole nights played by a scripted player, and four circles of independent judges that looked at pictures from them. The judges were AI agents, and no person had listened to the sound or tested it on real hardware when this was written. Treat the rules as strong starting points, and let real players overrule them.

## What frightens, in this order

1. **Expecting it.** It was there, now it is not. The sound stops. The room is not as you left it.
2. **Being noticed.** It changes what it does because of you.
3. **Recognition.** It uses what the player did, said or chose tonight.
4. **Too near, too quiet.**
5. **Only then a sudden thing**, seldom, and earned.

Ask of every scene: What does the player expect now, and how is that used against them? What do they hear before they see? What do they half see? Is there ever a moment of real safety, so that it can be broken once? Does the third meeting go otherwise than the first?

## The shape of a fear

Decide these six before writing code. If one has no good answer, the idea is not ready.

| Part | Question | Example (`small`: what crawls) |
|---|---|---|
| Everyday thing | Which ordinary thing in this place becomes wrong? | the ceiling tiles |
| Rule | One short rule that keeps you alive, learnt by watching | keep moving |
| Dilemma | What does keeping the rule cost? | you cannot hide or wait |
| Answer | What does it do when you obey? | a leg feels the floor where you stood |
| Catch | One readable picture to remember | legs into the top of the frame, then the eyes |
| Facing it | At the end the player must do the opposite of the rule | stand still and let them |

The last row is the best structural idea here: a whole night teaches a habit, and the ending asks the player to break it.

Own ideas only. Copy nothing from films or games. No gore, nothing sexual, no real people or companies. If a body part can be misread as something sexual, make a new one; a new colour does not mend it (an ear-shaped head had to become a drum skin on a hoop).

## Rules that made the difference

**Seeing**
- **Darkness hides the approach, never the payoff.** Within 3 m and in view, or in a catch, a face or an outline must be readable. Measure it: 95th percentile brightness of the creature's area at least about 60 of 255. Below about 45 it is lost.
- **Never the whole body in lit space.** Shown whole and evenly lit, every creature became "a mannequin", "a costume", "a stock alien". A hand round a door frame, half a shape in it, a silhouette against a lit doorway.
- **Scarcity.** The best-judged creature of the first circle was in view for 5 of 235 hunted seconds. One in view for 69 of 399 was "a costume".
- **But heard is not enough.** Once in every hunt, about 5 s in, somebody who keeps the rule sees something clear for 1 to 2 s, inside the middle of the view, 2 to 4 m ahead. Then silence for several seconds.
- Place such a moment by the **player's view and walking direction**, not at a fixed spot, and try again if they turned away.
- First sight shows something recognisable for at least 1 s. Never a sliver, an empty doorway or somebody just walking past.

**Rule and answer**
- **What a careful player never meets does not exist.** Early on, all the best scenes fired only when the rule was broken. Give at least one near, harmless meeting per stage to those who obey.
- **When the player obeys, the creature answers**, or the rule is a chore. Hold your breath, and the face in the wall turns its ear to you and slides nearer.
- No rule before a fright, and no caption that explains what was just seen. Say a rule once or twice a night at most.

**Sound and time**
- **No metronomes.** One creature took 307 identical steps in a night. After the third they mean nothing. Three sounds, then 3 to 8 s of silence, with variants.
- **One long silence a night** (60 to 75 s) in which everything stops, the creature's sounds too, and at its end one thing in the room has changed.
- Budget the danger: a night of 7 to 10 minutes held 1 to 2 minutes of hunting, in short hunts, the first within about 45 s of the start of danger. More is only work.
- A sentence, a scare or a death text that comes twice in one night is a bug.
- Random loud noises and screamers without build-up are forbidden.

**The catch**
- One clear picture, held clean for at least a second before the picture breaks up. Hard light from one side or from below, never flat from the front.
- Every creature needs its **own** last picture. Left alone, agents converge on the same one: a pale bald face with a round open mouth.
- Less face is often worse for the player: a blank skin that moves with their own breath beat a sculpted face, which was unintentionally funny.
- Never take control for more than about 1.5 s before a catch.

**Fairness**
- The danger can be noticed before it can catch. Somebody who keeps the rule survives without luck; somebody who breaks it stubbornly is caught.
- Nothing appears within 5 m in plain sight. Nothing shuts the only way for more than 2 s while the player wants through.
- Once it has clearly caught you out, no timer may call it back. A creature that turns away at the moment of capture kills the fear.
- The player always knows what to do next. Being lost is not dread. Neither is waiting at a blank wall.
- Honour a calm mode (less flashing). It turned out clearer, and so scarier.

## Work order

1. **Place and frame first**: the light of the night, the pacing, the errands. Creatures are judged only in the light the game really has.
2. **One contract, one file per fear.** See `js/office/fears/base.js`: `start omen stage hunt calm face cameo second reset`. The story may call anything in any order, repeatedly. `reset()` puts back every lamp, door, collider, effect and loop.
3. **Rule and hunt without looks**, played by the scripted player, one that keeps the rule and one that breaks it.
4. **Body, light, sound** (realism skill).
5. **Whole nights**, then every pair if fears are mixed.
6. **Fresh judges**, then one or two changes per fear, then judges who have not seen the earlier verdicts.
7. **Stop** when judges say "leave it alone" and changes no longer clearly raise a mark. A last round is for faults only.
8. **A person plays it.** Nothing above replaces that.

## Read when you need it

- `references/judging.md`: how to judge, the marks, a ready prompt for an independent judge.
- `references/swarm.md`: one agent per file, brief, shared files, machine queue, integration.
- `references/faults.md`: faults that really happened and how each was found. Read it before calling anything done.
- `references/case-studies.md`: what each of the thirteen fears taught.

## Tools

All need `node tools/office/test/serve.mjs` running and `playwright-core` with a Chromium (see `tools/office/test/lib.mjs`). Set `CHROME=<path>` if it is not found.

| What | Command |
|---|---|
| Whole night, no drawing, seconds long | `cd tools/office/test; LOGIC=1 SEED=7 node night.mjs small dark - keeps` (or `breaks`) |
| One fear through its whole life twice, state compared | `LOGIC=1 node .claude/skills/fear-agent/scripts/life.mjs small` |
| Every pair of fears | `.claude/skills/fear-agent/scripts/matrix.sh out.txt` |
| Watch for lights, camera or effects that are not a number | `PRE="$(cat .claude/skills/fear-agent/scripts/nan-watch.js)" POST=NANS LOGIC=1 node tools/office/test/night.mjs eyes hush - breaks` |
| Many agents on one machine | `.claude/skills/fear-agent/scripts/queue.sh node …` |
| Is it bright enough to be seen? | `.claude/skills/realism/scripts/measure.py picture.jpg x0 y0 x1 y1` |
