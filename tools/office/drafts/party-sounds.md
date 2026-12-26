# Sounds the party needs (js/office/fears/party.js)
- party_tape: loop, played as voice(name, pos, { gain, rate }) and its playbackRate is driven every frame (0.05 .. 1.15), so at rate 1 it must be EXACTLY 116 beats a minute and a whole number of 8-beat bars, first beat at 0 s. 16 or 32 beats (8.28 or 16.55 s). A children's dance on a cheap electric organ and a wood block, recorded on a worn cassette in mono: band 250 to 4500 Hz, wow, hiss, a drop-out or two. Cheerful, simple, four or five notes, own melody. The wood block marks every beat clearly: the player hears it through walls. gain 0.35 to 1.6
- party_click: one-shot, 0.12 s. The big mechanical key of a cassette player: spring, plastic, clunk. Start of the music gain 0.9 rate 1; stop gain 1.2 rate 0.85. It must be the clearest sound of the night
- party_end: one-shot, 2.5 s. The tape runs out: the tune sinks in pitch, the end of the tape flaps against the reel, slower and slower, key springs up. gain 1.2
- party_step: one-shot, 0.25 s, 3 variations. A big foot of wet plush on a hard floor: soft thud, a little squelch. gain 0.55 walking, 1.1 running, rate 0.92 to 1.08
- party_rush: one-shot, 0.9 s. A large stuffed body starts to run at once: cloth, the strap, one hard breath through felt, no voice. gain 0.8
- party_card: one-shot, 0.35 s. A big sheet of cardboard is knocked, and slaps on the floor. gain 0.7 rate 1 when it tips, gain 1 rate 0.8 when it lands
- party_pop: one-shot, 0.5 s. A balloon bursts in the next room: a dry crack, the room answers, rubber ticks on the floor. gain 1
- party_laugh: one-shot, 1.4 s. A laughing box inside plush: a mechanical giggle, slightly too slow, that breaks off. Used when it gives the player away to another fear. gain 1.2
- party_hug: one-shot, 1.6 s, no place. Wet plush closes round the microphone: everything is dulled, stuffing creaks, a seam gives way stitch by stitch towards the end. gain 1.1
