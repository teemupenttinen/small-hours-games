# Taking pictures one can trust

## Commands
From the root of the repo, with `node tools/office/test/serve.mjs` running in another terminal:

```bash
cd tools/office/test && node look.mjs "mode=office&cp=s2&fear=dark" /tmp/out.jpg "step(5, 12); return G.t"
```

- `step(seconds, frames)` runs the game and draws only the last frames (6 if nothing is said, which is too few after a jump).
- `lib.mjs` has `open()` for own scripts: several pictures in one page load. The pointer lock is faked, so a test never takes anybody's mouse.
- On Linux without a graphics card the picture is right but slow: from half a minute to several minutes for one. `LOGIC=1` draws nothing, for everything that is not about looks.

## Rules
- **Real before placed.** Teleporting and turning the camera is for building. It flatters. Say "placed" whenever you show such a picture.
- After a jump in time: `G.pipe.cut()`, then at least 10 drawn frames. Exposure, compression and bounced light need them. With 5 the picture was about a tenth too dark.
- The same moment in the same light before and after a change.
- Look at pictures singly and large, too. In a sheet of twelve everything looks good.
- A picture that is all white or all black is a finding and not a failure of the recorder, until proven otherwise. One such picture here was a real fault.
- Movement cannot be judged from one picture. Take a row, 0.2 s apart.

## Comparing an engine change with before
When a shared file changes, other scenes must stay as they were:
- the same scene, seed and time from the old and the new version, compared pixel by pixel. Here at most 4 of 255 differed;
- sounds that are worked out in code compared sample by sample;
- switching between the games in any order.

## Measuring
`scripts/measure.py picture.jpg x0 y0 x1 y1` prints the brightness inside the box and in a band around it.

| 95th percentile inside | Means |
|---|---|
| under about 45 | lost |
| about 60 and more | can be seen |
| over about 200, evenly | fully lit: a costume |

The numbers are for the finished picture (0 to 255) and came from comparing them with what judges could and could not see. They are a check of the eye and do not replace it.
