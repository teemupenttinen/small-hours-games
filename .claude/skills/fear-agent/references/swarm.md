# Building with a swarm

Use one only when the person asked for it: it costs a lot. One fear is a job for one agent.

## Division
- **One owner per file**, one copy of the repo each (`git worktree add --detach`). Agents never commit. One coordinator takes files over, tests, commits.
- Shared files (engine, contract, director, sound) belong to nobody but the coordinator or one named owner. Others put the exact lines they want into their report.
- Sound gets an owner of its own. The others write one line per sound they need: name, length, how it should sound, how it is called. A missing sound is silent and never an error.
- Judges own nothing.

## The brief every agent reads
1. What the game is, in ten lines, and what is forbidden.
2. The contract, and where the player, the lights, the picture and the sound are found.
3. Budgets. Here: 30 fps at 1280x720 on a laptop, under 250k triangles and 60 draw calls per fear, `update()` under 1 ms, constructor under 250 ms, assets under 1.5 MB.
4. How to run things on this machine.
5. Fairness, and what "done" means, **shown by a run and not by reading**.
6. What the report must say: what works and how you know, what was not checked, what is weak, wanted changes in shared files. Under 250 words.

Keep a second, living file with what the judges found. It was binding for every later round, and it is where `SKILL.md` comes from.

## Done means
- The life check has no errors, no NaN, and the same world before and after.
- Somebody who keeps the rule survives a 60 s hunt and gets through the ending. Somebody who breaks it is caught.
- A whole night of each kind reaches the end card.
- Somebody has looked at pictures of it near, in a hunt and at its strongest stage.

## The machine
- Browsers go through `scripts/queue.sh`: two slots without drawing, two with. A drawn picture can take minutes on a computer without a graphics card, a whole night without drawing about 15 to 25 s.
- Do nearly everything without drawing. Plan pictures, and take several in one page load.
- Stop only what you started. Close every browser.

## Taking work over
1. Look at the pictures before believing the report.
2. Copy the file, run the life check and three or four nights, keeping and breaking, with other second fears than the agent used.
3. Commit with one line that says what the player will notice.
4. Give every worktree the newest state before its next round. Judge and build in the newest light only.
5. When the shared frame changes, everything built for the old one has to be looked at again.

## Rounds
Whole first version, a fright round by the builder, first judges, changes, darker frame, second judges, and so on. Each circle should ask for less than the one before. Announce the last one, so that judges name faults and not wishes.
