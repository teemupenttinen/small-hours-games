# Bodies: people and creatures

## Two ways that worked

**People: from a CC0 base mesh** (`tools/office/eyes-bodies.py`, `eyes_human.py`, `eyes_sew.py`, `eyes-pack.py`)
- MakeHuman base mesh and shape targets for age, weight and face, read as plain numbers.
- Clothes are cut a little too large around the body and fall by cloth simulation in Blender, once standing and once sitting. Both results go back to the rest pose, so the game can blend between them while the bones move.
- Packed small. Save on hair and on far versions, never on the faces seen near.

**Creatures: from a distance field** (`tools/office/deep-body.mjs`, `hush-body.mjs`, and others)
- Describe the body as ellipsoids, tapered capsules and smooth unions in a script, turn it into triangles with surface nets, and store a fine normal and an occlusion value per corner.
- It is repeatable, needs no program with a window, and a wrong neck is mended by changing a few numbers.
- Smooth unions make everything look inflated. Bone and sinew need small radii and hard steps: brow, cheekbone, jaw, sinews of the neck, knuckles, collar bones.

## What gave them away, and what mended it

| Seen in the picture | Mended by |
|---|---|
| Neck like a chess piece | thin throat, clearly narrower than the jaw, two sinews, a hollow, collar bones; darker than the face |
| One can look into the collar | raise and close it, dark inside, the neck runs down into it |
| Hair like a jagged cap | short hair painted on the scalp, dark at the root, soft edges at brow and temples by coverage |
| Skin like clay or plastic | uneven colour and roughness, pores, darker round the eyes, a wet lower lid, one small highlight in each eye |
| Arms spread like a puppet | arms down until it is near; weight on one leg |
| "Rubber crocodile" | shorter, broken lines, skin tight over bone, matted hair, worn uneven teeth, eyes with a wet edge |
| Crumpled lumps in a wall, with contours like a sticker | no contour: the height falls off over 15 to 30 cm, only the pressing points are sharp, the wall's own pattern runs over it, side light |
| A face like a theatre mask | no whole face, no outline: a stretched skin and one hollow that breathes |
| A well-known film ghost by accident | give it a head that belongs to this place; ask of every design what it reminds people of |

## Relief: somebody behind a surface
Take a real body, life size, and let a wet sheet lie over it. Bake height, not colour. The slope must be shaded by normals; painted shadows give it away as soon as the torch moves. Few and unmistakable beats many scraps: one head and two hands.

## Light on bodies
- Face from one side or from below. For eyes a small light that reaches nothing else.
- Several figures: all black with a rim, and one of them gets light, on the eyes only.
- Wet things live from the rim: a weak lamp behind them, or the green of an exit sign.
- An own light needs an owner. Take it, give it back, and never let its position be undefined for a frame.

## Movement
- Feet stay where they were put. Nothing betrays a body faster than sliding.
- Turning starts with the eyes, then the head, then the shoulders, then the feet.
- **Stillness is the strongest movement.** Stop completely, and only then do one thing.
- Copying the player exactly, then half a second late, then no longer, is worse than any attack.
- A machine-made rhythm is heard and seen at once. Vary length and pause.

From the creature in Visiting Hours (`js/alien-body.js`):
- One clock drives both feet, half a stride apart, and a planted foot keeps its place **and** its heading. In a run there is a moment with both in the air.
- It has weight: it gathers speed instead of starting at full pace, and sets off with the foot that is further back.
- After seconds of complete stillness, breath included, **one** joint goes, too fast, with a little overshoot, and the others follow late.
- Nobody stands evenly: one shoulder hangs, the head sits a little off true.
- A free hand trails along walls and frames, finger by finger. Touching the house makes it belong there.

## A test before it goes in
1. Black on grey, 100 pixels high: what is it? If the answer takes longer than half a second, change the shape.
2. In the game's real light at 6 m, 3 m and 1 m.
3. The nearest moment, measured: is it readable, and different from its background?
4. Shown to somebody who did not build it, with one question: "What is this?"
