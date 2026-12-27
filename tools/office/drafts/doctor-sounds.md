# Sounds of the doctor (js/office/fears/doctor.js)
- doctor_wheel: loop, voice (moves), 4 to 6 s. A steel trolley pushed slowly on carpet and lino: low rolling rumble, instruments that shiver on enamel, and one dry castor that squeaks once per turn (about 0.9 s apart, never quite even). The squeak must carry through walls: it is how the player knows where it is. voice(name, pos, { gain }), gain 0..0.95 with its speed; stopped within 0.12 s.
- doctor_stop: one-shot, 0.5 s. The trolley is stopped: rubber on floor, two or three things on it touch once, then nothing. gain 0.4 to 0.9, rate 1 to 1.1.
- doctor_step: one-shot, 0.35 s, 4 or more variations. A wooden-soled clog, slow and heavy, set down heel first. gain 0.35 to 0.95, rate 0.94 to 1.06.
- doctor_bell: one-shot, 2.5 s. A small brass counter bell, struck once with a palm. Clean, polite, far too near. Said when it has seen you. gain 0.7 to 1.3.
- doctor_breath: loop, voice, 6 s. Slow breath through several layers of gauze: in for 2 s, out for 3 s. Wet at the end. gain 0.55 to 0.9.
- doctor_hm: one-shot, 0.9 s, 3 variations. A closed-mouth "hm" behind the mask, falling, not unfriendly, much too low for somebody that thin. gain 0.7 to 1.1, rate 0.85 to 1.
- doctor_knock: one-shot, 0.8 s. Two soft knocks with a gloved knuckle on an office door. gain 1.2.
- doctor_mirror: one-shot, 0.25 s. The mirror is turned down over the eye: small stiff hinge, then a click. gain 1.
- doctor_tape: one-shot, 1.4 s. A waxed cloth tape pulled from its case, and stopped with a thumb. gain 1.
- doctor_tap: one-shot, 0.3 s. A rubber hammer on a knee: dull, felt more than heard. gain 1.
- doctor_write: one-shot, 1.2 s, 3 variations. A ballpoint on paper over a hard board: one short word and a full stop. gain 0.8.
- doctor_curtain: one-shot, 0.9 s, 3 variations. A heavy cotton curtain on metal rings, drawn along a rail; at gain 0.45, rate 1.1 it is somebody who brushes against it. gain 0.45 to 1.

Round 2 uses no new names. The trolley during the examination is doctor_stop at rate 1.1 to 1.45; the stool that comes to you is chair_roll at rate 0.8; the visit of somebody else is doctor_bell, chair_roll, step_other, door_office_close, doctor_hm; the callipers and the lamp far off are doctor_mirror; the file is paper and doctor_write.
