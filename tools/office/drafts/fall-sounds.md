Sounds of the nightmare "fall" (js/office/fears/fall.js). None of them is in js/office/sound.js yet; all are played with a place (pos) unless it says otherwise.
The floor is a raised office floor: carpet tile, chipboard, 15 cm of nothing, concrete. Under that: a big empty shaft.

- fall_creak: one-shot, 0.5 s. Chipboard taking weight: a dry, slow creak with a little tick at the end. gain 0.4 to 1.1, rate 0.9 to 1.2. Every 0.2 to 0.6 s while you stand on a weak tile, so make 3 variants.
- fall_crack: one-shot, 0.25 s. The same board beginning to split: short, woody, sharper than the creak. gain 0.6 to 1.1, rate 0.9 to 1.15. 3 variants.
- fall_give: one-shot, 0.9 s. A tile lets go: one crack, the scrape of a board edge, grit following it. gain 0.7 to 1.
- fall_land: one-shot, 2.5 s. The same tile arriving far below, 2.1 s later (the game waits): a small flat slap with a very long, dark echo. gain 0.7 to 1, pos 9 m down.
- fall_knock: one-shot, 0.35 s. A knuckle on the underside of a hollow floor, felt more than heard: 90 to 200 Hz with a wooden tick. Comes in threes, 0.3 to 0.5 s apart, gain 0.65 to 1.26. This is the warning, so it must cut through.
- fall_tile: one-shot, 0.4 s. A lifted tile dropped back into its place: flat clap, a puff of air. gain 0.8.
- fall_hand: one-shot, 0.2 s. A bare, heavy hand on concrete or carpet: slap and a short drag of skin. gain 0.45 to 1.1, rate 0.8 to 1.2, up to six a second, so make 5 variants. This is how one hears where it is.
- fall_breath: one-shot, 2.2 s. It has come up into the air: a long breath in through a mouth that is too wide, almost no voice. gain 1.
- fall_wind: loop, no place, set('fall_wind', 0..1). The shaft: slow air, a low open tone about 45 Hz, now and then a far door. 0.3 to 0.9 near a hole; 1 while you fall, where it must be a rush of air.
- fall_grab: one-shot, 0.8 s. Several hands closing on cloth at once and the breath going out of you. gain 0.5 (you save yourself, rate 1.2) to 1.3 (caught).
- fall_rush: one-shot, 1.5 s. The first moment of a fall: a gulp of air and the room going away upwards. gain 1 to 1.2.
