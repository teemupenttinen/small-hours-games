# Exit Interview: handoff

The third game, half built. Branch `exit-interview`. Everything loads and runs; five of the eleven fears are still stand-ins. This page is for whoever goes on with it. The brief below holds the design, the contract of a fear, the sound names and the budgets: read it before touching anything.

## What the user asked for
1. A new game in the line of the other two: first questions that find out what you are afraid of, then you face that nightmare in an empty office. Built by a swarm of agents.
2. Then: "need more than five fears, more like combination and some creatures or whatever, add variety". Hence eleven fears, two mixed in every night.

## Where it stands
All of it was written by agents that were stopped in the middle of their work, so nothing here has had its last look.

| Part | File | State |
|---|---|---|
| Floor plan, colliders, doors, lamps, paths | js/office/plan.js, world.js, lights.js | done |
| Light that follows the player, ceiling panels | js/gi.js | done, checked in all three games |
| Menu with three games, controls | index.html, js/main.js | done. The controls list says little about this game yet |
| Building | rooms.js, rooms-paint.js | built, looks good; no final report |
| Furniture | props*.js | built, looks good; no final report |
| Questions | interview.js | written, with weights for all eleven. Check by simulation that each can be reached |
| Story, pace, endings | director.js | written, with two fears a night, `second()` and Blend. Not played through |
| Sound | sound.js, js/woods/sound.js, js/woods/index.js | written. The six new fears need sounds of their own (names are in their code) |
| dark, small, deep, tight | fears/*.js | written, being polished. They need `second(k)`; base.js has a plain default |
| fake | fears/fake.js | first full version |
| blend | fears/blend.js | first full version: traits and the 55 pairs |
| eyes | fears/eyes.js is a STAND-IN | the real one is drafts/eyes.js with fears/eyes-people.js. It waits for assets/office/eyes-people.bin and .json: eyes-bodies.py (Blender, about 20 min for the heads) and then eyes-pack.py |
| hound, party, doctor, call | STAND-INS | bodies are made (assets/office/*-body.bin, tools/office/*-body.mjs); the code so far is in drafts/ as numbered first parts; the rest was never written |
| fall | STAND-IN | body is made, no code yet |

Tried on 26 December 2026: the page loads in about 3 s, and smoke.mjs takes all eleven through start, stages, hunt, calm, face and reset without an error (for the stand-ins that means little).
Not tried: a whole night from the interview to the end card, being caught and surviving in each fear, two fears together, frame rate, loading time once all eleven are real.

## What comes next
1. Finish the stand-ins: hound, party, doctor, call, fall, eyes. One agent per file.
2. `second(k)` for dark, small, deep, tight and eyes.
3. Director and interview: go through them once more with all eleven real, main and second, Blend.
4. Sounds for the six new fears.
5. Play whole nights with a scripted player, one per fear, and fix what is unfair, broken or dull. Then a round only about fright and pace.
6. Check that Visiting Hours and The Way Home look and sound as before, with switching in any order.
7. Delete tools/office/drafts/ and this file, and look through README.md.

Without a graphics card the picture is right but slow: judge rules and logic there, and looks and frame rate on a real Mac.

---

# The brief

The repo is plain ES modules, three.js in vendor/, no build step. Two finished games live there (js/ = Visiting Hours, js/woods/ = The Way Home). We are making the third, js/office/. The user's words: "add a new game following the other two games where you are first prompted with questions that determines what you are afraid of and then you have to face the nightmare in an empty office". It must be as frightening, and look as much like real bodycam footage, as the other two.

## The game
Last day at work, 21:40, empty seventh floor. You sit at your own desk; the exit interview is on your screen. Its questions (and how you behave while answering) work out your fear. Then the power falters, and to be let out you must give back three things (plan.js ITEMS: name plate / file / key card) to the tray in the interview room. Each thing given back turns the floor further into your fear: stage 1, 2, 3. Then a door that was never there stands open in the lobby (world.lastDoor), and in the last corridor you must FACE the fear: do the opposite of the rule that kept you alive all night. 10 to 15 minutes.
Five fears, one file each in js/office/fears/: dark, eyes, small, deep, tight. A night has a main fear, and a second one that shows itself briefly (cameo).
 dark  - it is only where there is no light. Rule: stay where there is light. Face: switch the torch off and walk through the dark.
 eyes  - colleagues who sit and stand about; it comes when you look them in the face. Rule: do not look them in the face. Face: look at them until they look away.
 small - what crawls: many small ones and a big one above the ceiling tiles that comes down where somebody stands still. Rule: keep moving. Face: stand still and let them.
 deep  - black water rises on the floor, something long moves under it and feels ripples. Rule: move slowly. Face: go under.
 tight - the building closes in; somebody is in the walls and they breathe. Rule: when it breathes in, hold your breath (Space). Face: crawl into the narrowest place, and breathe.
Own ideas and own creatures; copy nothing from films or games. No gore, nothing sexual, no real people or companies. Restraint frightens more than noise: long quiet, few big moments, things seen at the edge, sound before sight.

## How it hangs together (read these first, they are short)
js/office/plan.js (map, desks, items, lamps), world.js (colliders, rays, path(), doors, lamps, lightAt()), lights.js (two claimable spots), fears/base.js (the contract of a fear), index.js, js/main.js (loop, HUD, G). For style and level of craft look at the js/woods/ file nearest to your job.
- Player: G.player { pos{x,y,z,level}, eye, yaw, pitch, stance stand|crouch|prone, moving, running, torchOn, hasTorch, breathHeld (Space), lung, noise 0..1, frozen, kick(), teleport() }. Player yaw 0 looks to -z: forward = (-sin yaw, -cos yaw). For everything else yaw 0 looks to +z.
- Picture: G.fx.{exposure,fade,white,shake,breath,dread,glitch,static,dawn} 0..1. Set every frame while you need them (they are yours only then), back to 0 after. G.settings.calm = less flashing: honour it.
- Light: ceiling panels are data (world.light(zone, goal, {rate, flicker}), world.lamps[i].dead/power/color), cost nothing and cast soft shadows through gi.js. Colliders make those shadows and the bounced light, so furniture needs colliders. Real lights: torch, moon, G.beams.claim('name')/free('name') (2 spots with shadows), world.lampLight and world.tvLight (bare points; props.js uses tvLight for your screen and lampLight for the nearest exit sign or machine; a fear may take one while it hunts and must give it back). NEVER add a three.js light or switch a light's .visible: every shader would be rebuilt.
- Materials: MeshStandardMaterial gets the bounced light by itself. ShaderMaterial works but gets none. Everything visible must exist from the constructor on (visible = false is fine): shaders are made ready during loading. No allocation storms in update().
- Sound: G.audio.play(name, {pos, gain, rate}), .set(loop, 0..1), .hush(secs), voices. All sound is synthesised in js/office/sound.js. A name that does not exist yet is silent, never an error. Use names from the list below; sound.js makes exactly these.
- Mutable things you change (doors, lamps, colliders, water, fx, audio loops) must be put back in reset().
- Files: write only the files you own. If something in a shared file (world.js, main.js, index.html, gi.js, lights.js, base.js, plan.js, index.js, render.js, player.js, audio.js) must change, do NOT edit it: say so in your final report, exact lines included. Small generated assets may go to assets/office/<yours>-*.webp|bin (total under 1.5 MB per person; make them with a script kept in tools/office/). Download nothing. Never commit, never touch git state.
- Code style as in the repo: dense but readable, long lines are fine, comments say why in plain English, file starts with a comment saying what it is. No em dashes in texts the player sees. Text for the player is short, plain, second person, dry.
- Budget: the whole game must hold 30 fps at 1280x720 High on an M-series Mac. Your part: under 250k triangles in view, under 60 draw calls (merge / instance), and update() under 1 ms.

## Sounds (names)
steps: step_carpet step_lino step_stone step_water (step_tile exists). one-shots: panel_on panel_off panel_die (tube tries and fails) breaker (power goes, far heavy clunk) type (one key) beep_soft (screen) beep_bad print_line (dot/laser printer line) lift_ding lift_doors lift_groan door_office_open door_office_close door_handle (somebody tries it) drawer paper take_item give_tray phone_ring phone_pick chair_roll chair_creak blinds tile_shift (ceiling tile lifted) duct_thump glass_tap glass_squeak vending_drop flush_far o_sting_small o_sting_big o_gone (all sound sucked away)
loops with a place (voice): aircon hum_panel fridge server_fan printer_idle drip exit_buzz
loops from nowhere (set 0..1): o_room (empty building) o_city (far traffic through glass) o_dread (low) o_fear (rises as it comes near) o_rain
dark: dark_breath dark_step (bare, slow) dark_whisper (your own name almost) dark_bulb dark_close loop dark_near
eyes: eyes_turn (vertebrae, cloth) eyes_chair eyes_stand eyes_many (forty people drawing breath) eyes_type loop eyes_murmur (a meeting next door that stops when you listen)
small: small_skitter small_drop small_tile small_many small_silk small_big loop small_swarm
deep: deep_splash deep_wake deep_groan deep_under deep_breach deep_gulp loops deep_water deep_below
tight: tight_in tight_out (it breathes) tight_plaster tight_crack tight_press tight_knock loop tight_wall

## Trying it out
Start `node tools/office/test/serve.mjs`, then in tools/office/test:
  node look.mjs "mode=office&cp=s2&fear=dark" out.jpg "js run in the page with G and step(secs); return something"
 (cp: floor, s1, s2, s3, exit; without cp the interview.) `node smoke.mjs` runs every fear through its life. lib.mjs has open() for own scripts. Headless, with a faked pointer lock: never take a real mouse. Run at most 2 browsers and one Blender at once, and always close them. G.player.teleport({x,z,yaw}) goes anywhere; G.input.keys.add('KeyW') walks.
PORT=<n> for both serve.mjs and the scripts: a server of your own. LOGIC=1 draws nothing: the page is there in 8 s and 100 s of game take one, for rules, pace and errors. Without it, on Linux, only what is drawn gets its shaders (FULL=1: load as players do).
LOOK at your pictures (Read the jpg) and judge them as a hard art director would: would somebody believe this is footage? When several agents work at once: other people's parts are being written at the same time: if the page breaks because of a file that is not yours, wait a minute and try again, and do not repair it.

# Eleven fears, and mixed nights
The user wants more than five: more variety, more creatures, combinations. New files in js/office/fears/: hound, party, doctor, fake, call, fall, and blend.js. Every night is now two fears: main and second. base.js has a new method second(k) and hurt(): read it.
 hound  - being hunted. Rule: never run, it chases what runs. Face: turn your back on it and walk.
 party  - smiling faces: the mascot of the office party. Rule: move while the music plays, stop when it stops. Face: go on when it has stopped.
 doctor - the examination: the company doctor and the trolley. Rule: stay out of its sight, it looks where it rolls. Face: sit down and hold still.
 fake   - things that are not what they seem: one piece of furniture is not furniture. Rule: touch nothing that was not there before. Face: put your hand on it.
 call   - being all alone: it calls in voices you know, over phones and from dark rooms. Rule: do not go. Face: answer.
 fall   - heights: the floors below are gone. Rule: step only where the floor is sound. Face: let go.
 blend.js - what the main creature takes over from the second fear (11 x 10 mixtures).
Interview: weights for all eleven ids. Test addresses: &second=<id> chooses the second.
Loading: eleven nightmares are built at the start, so each must construct in under 250 ms, hold under 25 MB, and share materials within itself (at most 5 materials of its own).
