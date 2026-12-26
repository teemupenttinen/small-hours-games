Sounds of js/office/fears/call.js. Until they exist, what stands behind "now:" is played.
No words are recorded: every voice is a synthesised murmur with the length and melody of the phrase, as heard through a telephone (300 to 3400 Hz, a little overload, a breath before it). Same speaker in all of them, middle-aged, kind, close to the mouthpiece. One must nearly understand it. FIRST plays them at rate 1, the second voice at 0.88.

- call_hello: one-shot, 0.9 s. "Hello?" Two syllables, the second longer and rising. gain 1 (0.85 second voice). now: dark_whisper
- call_here: one-shot, 0.9 s. "In here." Low, then a step up and a slow fall; the friendliest one. Also used for "Come here.", "Come home." and "Please.". gain 1. now: dark_whisper
- call_you: one-shot, 1.1 s. "Is it you?" / "Are you alone?" / "Who is it?" Three or four syllables, rising at the end. gain 1. now: dark_whisper
- call_late: one-shot, 1.4 s. "It is late." / "One moment." / "Do not turn round." Level and slow, each syllable the same, falls only on the last. gain 1. now: dark_whisper
- call_yes: one-shot, 0.7 s. "Yes." One long falling syllable, very near, a smile in it and then no breath. When it takes somebody. gain 1 to 1.3. now: dark_whisper
- call_ring: one-shot, 2.3 s. An old bell telephone on a hard floor: two brass gongs and a clapper, two bursts of 0.8 s with 0.25 s between, wooden rattle under it, and the bell goes on for half a second. It must carry round corners. Called every 3.1 s, gain 0.8 to 1.3, rate 0.86 to 1. now: phone_ring
- call_pick: one-shot, 0.6 s. A heavy receiver leaves the cradle: two spring clicks, bakelite on bakelite, then line noise that begins. gain 1. now: phone_pick
- call_down: one-shot, 0.8 s. The receiver is put down gently: a cup touches, the other cup, the cradle goes down with a click, one very small ring of the gong. Then nothing. This says "the way is free", so it must be easy to know again. gain 1 to 1.4. now: phone_pick
- call_tone: loop with a place (voice), 6 s. The tone of a dead line out of a small receiver a metre away, 425 Hz thin, slightly unsteady, now and then somebody behind it who draws breath. gain 0 to 0.5. now: silent
