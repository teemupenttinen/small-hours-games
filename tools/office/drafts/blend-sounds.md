Sounds of js/office/fears/blend.js (two fears in one night) that nobody makes yet. All with a place (pos). Most important first: the first two are the whole warning of their trait and have no stand-in, so without them those nights are silent.

- `blend_tape`: loop, via audio.voice() (gain and rate are changed while it runs), about 8 s without a seam. Cheerful party music from a small worn cassette player inside something soft: thin, a little wow, muffled middle. Called with gain 0..0.9 and rate 0.5..1 (it winds up when the creature starts to walk, and down when it stops).
- `blend_wheel`: loop, via audio.voice(), about 3 s. One dry squeaking wheel of a steel hospital trolley on a hard floor, a squeak each turn, a faint rattle under it. gain 0..0.85, rate 0.55..1.05 with its speed.
- `blend_tape_stop`: one-shot, 0.7 s. The key of the cassette player goes up: the music sags and a plastic clunk. gain 0.9.
- `blend_sniff`: one-shot, 1 s, 3 variations. A big animal draws in air twice, close to the carpet. gain 0.5..1.1, rate 1 or 1.15. (stand-in: dark_breath)
- `blend_step`: one-shot, 0.6 s, 3 variations. A step much too heavy for the floor: a dull blow, the plates give. gain 0.55..0.9. (stand-in: duct_thump)
- `blend_crack`: one-shot, 0.8 s, 3 variations. A stone floor cracks in one short run. gain 0.8, rate 1 or 1.1. (stand-in: tight_crack)
- `blend_far`: one-shot, 2 s, 2 variations. Grit lands a very long way down, with the echo of a shaft. gain 0.7..0.9. No stand-in.
- `blend_wet`: one-shot, 0.4 s, 3 variations. A soaked foot is put down on wet carpet. gain 0.5..0.75. (stand-in: step_water)
- `blend_drip`: one-shot, 0.3 s, 3 variations. Heavy drops from wet cloth onto carpet. gain 0.5. No stand-in.
- `blend_claw`: one-shot, 0.7 s, 3 variations. Claws drawn once down a plastered wall. gain 0.4..0.9, rate 1 or 1.3. (stand-in: tight_plaster)
- `blend_call`: one-shot, 1.2 s, 2 variations. A voice calls a name down a corridor. The name cannot be made out, only that it is yours. gain 0.5..0.95. (stand-in: dark_whisper)
