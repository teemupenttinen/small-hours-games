---
name: realism
description: Make a real-time 3D scene look and sound like real recorded footage - bodycam or found-footage picture, light in dark rooms, believable people, skin, cloth and creatures, ordinary places, synthesised sound - and check it honestly from pictures. Use when something looks like a video game, plastic, flat, too clean, too evenly lit, too dark to read or like a sticker, when building characters, rooms, materials, cameras, lighting or sound for a game in the style of this repo, or when asked whether a picture would pass as footage. For what frightens and why, use the fear-agent skill.
---

# Realism

How Visiting Hours, The Way Home and Exit Interview get close to footage in a browser, with three.js and nothing downloaded while playing. Written from the code in this repo and from what judges found wrong in pictures.

The one question for every picture: **would somebody who does not know the game believe that this was recorded?** Then the second one: what gave it away first? Mend that, and look again.

## Order of effect

Work from the top. Better textures do not save a scene that is lit wrong.

1. **Light**: where it comes from, and where there is none.
2. **The camera**: a cheap machine worn by a person, with a lens, a sensor and a file.
3. **Shape**: silhouette and proportion.
4. **Movement**: weight, delay, stillness.
5. **Surface**: uneven roughness, wear, dirt, seams.
6. **Sound**: the room itself.
7. Detail.

## Light

- Every light has a source one could point at: a lamp, a screen, a sign, a window, the torch. Nothing glows for the camera's sake.
- **Rooms at night are mostly not lit.** In Exit Interview about one lamp in three lives after the power fails, some of them failing, fewer with every stage. Before that, every picture was "an evenly lit grey office" and the torch hardly mattered.
- **Black is made on purpose.** Auto exposure lifts whatever you take away from the lamps. Limit the gain (`uTop` in `js/render.js`), and let unlit areas sink **after** the metering. Turning lamps down is not enough.
- Keep the way readable with signs, screens, windows and one lamp ahead. Murk in which nothing can be seen is as wrong as flat light.
- **Bounced light** is what makes a room a room. `js/gi.js` keeps a grid of 20 cm cells around the player. Furniture needs colliders to take part.
- **Side light draws shape, frontal light erases it.** A relief, a face or a fold with the torch straight on is a pale smudge. The same model lit from one side is a person.
- For something dark against something dark: a lit surface behind it, or a thin rim. Not more light on it.
- The torch is a source with a size. Without care it explodes at arm's length, so the falloff begins behind the lens.
- In the engine: a fixed set of lights whose strength changes. Adding a light or switching `.visible` rebuilds every shader and stalls the picture.

## The camera

The camera is a character. Here it is worn on the chest, 1.42 m up, 78 degrees high, and it sees worse than an eye.

- **Lens**: barrel bend, colour fringes that grow towards the edge, vignette before the sensor, a little grease that shows only against light.
- **Sensor**: exposure that reacts late, quickly down and slowly up, sometimes overshooting a little; a long shoulder in the highlights; almost no colour near black; white balance that follows the light but never all the way; rolling shutter when knocked.
- **Noise and file, in this order**: coloured noise in the dark, then the firmware's smoothing, then compression in 8 by 8 blocks **against the last picture**, so that faint noise stands still until something changes. Fresh fine grain goes on last. An overlay of noise and lines on a clean picture looks like a filter, because that order is missing.
- **Damage** follows cause: lost blocks stick, drag the way the picture was moving, and mend with the next full picture.
- **Restraint.** Each effect should be missed when it is gone and not noticed when it is there. The effects must never hide the thing one is supposed to see: in catches, blocks used to destroy the face a second too early.
- The body in the picture: hands with weight, that lag behind the turn, breathe and pull back from walls. Movement blur near the lens needs a switch for close scenes.

## People and creatures

Read `references/bodies.md` before building one. The short form:

- **Silhouette first.** It must be recognised in half a second as a flat black shape. If not, no material will help.
- **Half seen beats well made.** If it is weak in full light, the answer is usually less light and a better edge, not more polygons.
- **Small wrongness.** A person who blinks too seldom, whose head turns a few degrees too far, who is half a second late. Big wrongness reads as a mask.
- What gave people away, in this order: gaping collars, hair like a jagged cap, flat plastic skin, arms spread like a puppet, a calm neutral face.

## Places

- Start from a plan with real measures: door 0.9 m, corridor 1.5 to 2 m, ceiling 2.6 m, desk 0.73 m. Wrong proportions are felt before they are seen.
- **Evidence of people**: a jacket over a chair, a cup, a note, a screen left on. Each one says who sat there, and can be used later.
- Repetition is right for an office and wrong for everything on the desks. No two chairs at the same angle.
- Wear lies where hands and feet go. Dust lies where they do not.
- Things touch: contact shadows, dents, cables that hang. Whatever floats by 1 cm is seen at once.

## Sound

- **Silence is a sound.** A room has air, machines, traffic behind glass. It must be there so that it can stop.
- A microphone on a chest: little above 6 kHz, breath and cloth near, everything else further than one would think.
- Walls and doors make things duller and quieter and leave more of the room. A sound comes through the opening, not through the wall.
- Every repeated sound needs variants in pitch, strength and length, and pauses that do not repeat.
- Name what is struck, by what, on what: a list of resonances per material, a sharp beginning, its own decay. Everything here is worked out sample by sample (`js/woods/sound.js`, `js/office/sound.js`). Nothing is recorded.
- `node tools/office/test/sounds.mjs` finds clipping, clicks, seams and missing names. **It cannot tell whether something sounds right.** A person has to listen.

## Checking

1. Take pictures from a real run at the light the game has then, at the size people play at. Read `references/pictures.md`.
2. Look at the whole picture first, small. Can you tell what it is? Then large, for what gives it away.
3. Measure when in doubt: `scripts/measure.py picture.jpg x0 y0 x1 y1`. Something that is to be seen needs a 95th percentile of about 60 of 255, and it must differ from what is behind it.
4. Write down what is wrong before writing down what is good. "The faces hold up" was wrong twice here.
5. Say what you did not check: real hardware, sound, movement. A software renderer shows the right picture and says nothing about speed.

## Budgets that held

30 fps at 1280x720 on a laptop was the aim (never measured on one by the agents). Per creature: under 250k triangles in view, 60 draw calls, 1 ms per update, 250 ms to construct, 1.5 MB of assets. Everything that will ever be visible exists from the start, so that its shaders are ready.

## Honest sources

Own work, or CC0 with its source written down (here: Poly Haven for props and surfaces, the MakeHuman base mesh for human bodies). Every generated asset has the script that made it in `tools/`. No scans or likenesses of real people, no brands, nothing taken from other games or films.
