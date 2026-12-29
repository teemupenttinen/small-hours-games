# Visiting Hours / The Way Home / Exit Interview

Three first-person horror games seen through a body camera, on one engine.

**Visiting Hours.** You wake at 03:12 in an old log house (hirsitalo) deep in the Finnish forest. Something bright is moving between the trees. Last until dawn.

**The Way Home.** Your car has died, and home is a walk away through the forest, alone, at night. There is a cabin on the way. What you take from its cellar decides what follows you. About ten to fifteen minutes a night, with four different ones to survive.

**Exit Interview.** Your last day at work, on an empty seventh floor. Six questions on your screen work out what you are afraid of. Then the building becomes it. Give back three things and find the way out. Thirteen different fears, two of them mixed in every night, about eight to twelve minutes a night. Best alone, in the dark, with headphones.

The buttons on the start screen switch between them.

## Play

Browsers will not load the game from a double-clicked file, so serve the folder:

    python3 -m http.server 8000

Then open http://localhost:8000 in desktop Chrome, Edge, Firefox or Safari. No build step, no network needed. Headphones recommended. Contains flashing lights; Settings has a "Less flashing" option.

| Key | Does |
|---|---|
| W A S D, mouse | Move, look |
| X | Crawl. Beams pass over you below a windowsill |
| C | Crouch |
| Shift | Run (loud) |
| E | Use, open, hide, place a plank |
| Hold mouse | Hammer (very loud) |
| F | Torch (they can see it) |
| Space | Hold your breath |

Hammering and planks belong to Visiting Hours. The start screen lists the keys for each game.

### Game controller

Connect a PS5 (DualSense), PS4 or Xbox controller by cable or Bluetooth and press a button. The prompts change to that controller's buttons.

| PlayStation | Xbox | Does |
|---|---|---|
| Left stick | Left stick | Walk; a light push is a slow, quiet step |
| Right stick | Right stick | Look |
| ✕ | A | Use, open, hide, take |
| ○ | B | Crouch |
| □ | X | Crawl |
| △ | Y | Torch |
| L3 or L1 | LS or LB | Run |
| L2 | LT | Hold your breath |
| R2 | RT | Hammer |
| Options | Menu | Pause |

Vibration follows your heartbeat where the browser supports it. Settings turns it off.

## The code

- `js/layout.js` house plan, furniture, hiding places
- `js/director.js` the night: objectives, attack timing, difficulty, endings. `SIEGE_SECS` sets the length of the siege
- `js/world*.js` house geometry, doors, planks, collision, path-finding
- `js/beams.js` the searching lights; `js/player.js` movement, hands, torch
- `js/hide.js` how you get into and out of each hiding place
- `js/alien.js` behaviour; `js/alien-body.js` body, skin and animation
- `js/render.js` bodycam picture; `js/audio.js` all sound, synthesised

- `js/pad.js` game controllers

Add `?cp=siege` or `?cp=final` to the address to start at a later part.

The Way Home lives in `js/woods/` and is loaded only when chosen:

- `plan.js` the map: path, heights, places
- `land.js` forest, bog, sky, mist; `places.js` car, marks, fence, home
- `cabin.js` the cabin and its cellar; `below.js` what is under it
- `director.js` the story; `fear.js` decides when something happens, and when nothing does
- `hunters/` the four who may follow you, one file each
- `lights.js`, `sound.js`

Add `?mode=woods` to start there, with `&cp=bog` for a later part and `&hunter=cow` (guest, mourner, cow, double) to choose who follows.

Exit Interview lives in `js/office/` and is loaded only when chosen:

- `plan.js` the floor plan: rooms, walls, desks, lamps
- `world.js` colliders, doors, lamps, path-finding; `lights.js` two movable lamps
- `rooms.js` the building; `props.js` what stands in it
- `interview.js` the questions, and what the answers say about you
- `director.js` the story, the pace, the endings; `haunt.js` what the building does by itself, and the long silence
- `fears/` the thirteen nightmares, one file each (some with a second file for bodies or paint); `base.js` is what they share, `blend.js` mixes two of them
- `sound.js`

Add `?mode=office` to start there, with `&cp=floor` (s1, s2, s3, exit) for a later part and `&fear=dark` (eyes, small, deep, tight, hound, party, doctor, fake, call, fall, hush, double) to choose the nightmare, and `&second=deep` for the one mixed into it.

`tools/office/` holds the scripts that made its bodies and prints, and `tools/office/test/` a player that plays whole nights in a headless browser: `node night.mjs dark deep - keeps` (it needs Playwright; `SEED=7` for another night, `breaks` for somebody who breaks the rule).

## Make your own

What was learnt while making these three games is written down as two skills for Claude Code, in `.claude/skills/`. Whoever opens this repo with Claude Code has them; for another project, copy the folders. They can be read by people too.

- `fear-agent` what frightens and what does not, the shape of a nightmare, how to judge one, how to build with several agents, and the faults that really happened
- `realism` light, camera, bodies, places and sound that pass for footage, and how to check that honestly

## Credits

Furniture, props, plants and surface scans: [Poly Haven](https://polyhaven.com), CC0. [Three.js](https://threejs.org), MIT (`vendor/THREE-LICENSE`). The alien, the creatures of the forest and the office, hands, wallpaper and sound were made for these games.

## License

[MIT](LICENSE): use, change, share and sell it freely, as long as you keep the copyright notice. This covers the code and everything made for these games. The Poly Haven assets stay CC0, and Three.js keeps its own MIT license.
