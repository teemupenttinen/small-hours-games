// Exit Interview: the seventh floor. Pure numbers, no three.js. x east, z south, metres; the carpet is y 0 and the ceiling tiles hang at H.
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t, ss = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const rng = seed => { let s = seed % 2147483647 || 1; return () => ((s = (s * 16807) % 2147483647) / 2147483647); };
export const H = 2.6, T = 0.12, DOOR_H = 2.08, SIZE = { x0: 0, x1: 42, z0: 0, z1: 19 };      // T: how thick the inner walls are

// floor, wall, ceil: names in world.M. step: what is underfoot (step_*). space: how it sounds (setSpace)
export const ROOMS = [
  { id: 'office', name: 'open office', x0: 0, x1: 17, z0: 0, z1: 11.4, floor: 'carpet', wall: 'paint', ceil: 'tiles', step: 'carpet', space: 'office' },
  { id: 'hr', name: 'interview room', x0: 17.12, x1: 21.4, z0: 0, z1: 5, floor: 'carpet', wall: 'paint', ceil: 'tiles', step: 'carpet', space: 'small' },
  { id: 'meeting', name: 'meeting room', x0: 21.52, x1: 26, z0: 0, z1: 5, floor: 'carpet', wall: 'paint', ceil: 'tiles', step: 'carpet', space: 'small' },
  { id: 'passage', name: 'passage', x0: 17.12, x1: 26, z0: 5.12, z1: 6.5, floor: 'carpet', wall: 'paint', ceil: 'tiles', step: 'carpet', space: 'corridor' },
  { id: 'boss', name: "manager's office", x0: 17.12, x1: 26, z0: 6.62, z1: 11.4, floor: 'carpet', wall: 'panel', ceil: 'tiles', step: 'carpet', space: 'small' },
  { id: 'corridor', name: 'corridor', x0: 0, x1: 26, z0: 11.52, z1: 13.4, floor: 'lino', wall: 'paint', ceil: 'tiles', step: 'lino', space: 'corridor' },
  { id: 'kitchen', name: 'kitchen', x0: 0, x1: 6, z0: 13.52, z1: 19, floor: 'lino', wall: 'paint', ceil: 'tiles', step: 'lino', space: 'small' },
  { id: 'toilets', name: 'toilets', x0: 6.12, x1: 9.6, z0: 13.52, z1: 19, floor: 'wetTile', wall: 'wetTile', ceil: 'tiles', step: 'tile', space: 'tiled' },
  { id: 'archive', name: 'archive', x0: 9.72, x1: 15.4, z0: 13.52, z1: 19, floor: 'lino', wall: 'paint', ceil: 'tiles', step: 'lino', space: 'small' },
  { id: 'server', name: 'server room', x0: 15.52, x1: 19.4, z0: 13.52, z1: 19, floor: 'lino', wall: 'paint', ceil: 'tiles', step: 'lino', space: 'small' },
  { id: 'lobby', name: 'lift lobby', x0: 19.52, x1: 26, z0: 13.52, z1: 19, floor: 'stone', wall: 'panel', ceil: 'tiles', step: 'stone', space: 'corridor' },
  { id: 'exit', name: 'the last corridor', x0: 26.12, x1: 42, z0: 15.2, z1: 17, floor: 'lino', wall: 'paint', ceil: 'tiles', step: 'lino', space: 'corridor' },
];
export const roomAt = (x, z) => ROOMS.find(r => x >= r.x0 - 0.06 && x < r.x1 + 0.06 && z >= r.z0 - 0.06 && z < r.z1 + 0.06);
export const room = id => ROOMS.find(r => r.id === id), mid = id => { const r = room(id); return { x: (r.x0 + r.x1) / 2, z: (r.z0 + r.z1) / 2 }; };

// Walls. axis x: runs along x at z = at; axis z: runs along z at x = at. open: holes from u0 to u1 along the wall.
// kind: 'gap' (nothing in it), 'door' (a leaf that opens), 'window' (glass y0..y1, night outside), 'glass' (floor to ceiling, see-through, stops walking)
export const WALLS = [
  { id: 'north', axis: 'x', at: -0.06, u0: -0.12, u1: 26.12, out: true, open: [[1, 4.4], [5, 8.4], [9, 12.4], [13, 16.4], [22, 25.6]].map(([u0, u1]) => ({ kind: 'window', u0, u1, y0: 0.85, y1: 2.3 })) },
  { id: 'west', axis: 'z', at: -0.06, u0: 0, u1: 19, out: true, open: [[1, 5], [6, 10], [14.5, 17.5]].map(([u0, u1]) => ({ kind: 'window', u0, u1, y0: 0.85, y1: 2.3 })) },
  { id: 'south', axis: 'x', at: 19.06, u0: -0.12, u1: 26.12, out: true, open: [{ kind: 'lift', id: 'lift1', u0: 20.6, u1: 21.7 }, { kind: 'lift', id: 'lift2', u0: 23, u1: 24.1 }] },      // lift doors: shut unless the story opens them (1.4 m deep cars behind)
  { id: 'east', axis: 'z', at: 26.06, u0: 0, u1: 19, out: true, open: [{ kind: 'door', id: 'last', u0: 15.65, u1: 16.55 }] },                                                        // it is not there at first: see world.lastDoor
  { id: 'hrBossWest', axis: 'z', at: 17.06, u0: 0, u1: 11.4, open: [{ kind: 'glass', u0: 0.6, u1: 4.6 }, { kind: 'gap', u0: 5.25, u1: 6.4 }] },
  { id: 'hrMeeting', axis: 'z', at: 21.46, u0: 0, u1: 5, open: [] },
  { id: 'passageNorth', axis: 'x', at: 5.06, u0: 17, u1: 26, open: [{ kind: 'door', id: 'hr', u0: 19.6, u1: 20.5 }, { kind: 'glass', u0: 21.8, u1: 24.4 }, { kind: 'door', id: 'meeting', u0: 24.7, u1: 25.6 }] },
  { id: 'passageSouth', axis: 'x', at: 6.56, u0: 17, u1: 26, open: [{ kind: 'door', id: 'boss', u0: 21.4, u1: 22.3 }] },
  { id: 'corridorNorth', axis: 'x', at: 11.46, u0: 0, u1: 26, open: [{ kind: 'gap', u0: 1.9, u1: 3.3 }, { kind: 'gap', u0: 13.3, u1: 14.7 }, { kind: 'door', id: 'boss2', u0: 23.2, u1: 24.1 }] },
  { id: 'corridorSouth', axis: 'x', at: 13.46, u0: 0, u1: 26, open: [{ kind: 'gap', u0: 2.3, u1: 3.7 }, { kind: 'door', id: 'toilets', u0: 7.4, u1: 8.3 }, { kind: 'door', id: 'archive', u0: 10.5, u1: 11.4 }, { kind: 'door', id: 'server', u0: 16.9, u1: 17.8 }, { kind: 'gap', u0: 21.8, u1: 23.6 }] },
  { id: 'kitchenToilets', axis: 'z', at: 6.06, u0: 13.4, u1: 19, open: [] },
  { id: 'toiletsArchive', axis: 'z', at: 9.66, u0: 13.4, u1: 19, open: [] },
  { id: 'archiveServer', axis: 'z', at: 15.46, u0: 13.4, u1: 19, open: [{ kind: 'door', id: 'back', u0: 17.5, u1: 18.4 }] },
  { id: 'serverLobby', axis: 'z', at: 19.46, u0: 13.4, u1: 19, open: [] },
  { id: 'exitNorth', axis: 'x', at: 15.14, u0: 26.12, u1: 42.12, open: [] },
  { id: 'exitSouth', axis: 'x', at: 17.06, u0: 26.12, u1: 42.12, open: [] },
  { id: 'exitEnd', axis: 'z', at: 42.06, u0: 15.08, u1: 17.12, out: true, open: [{ kind: 'door', id: 'out', u0: 15.65, u1: 16.55 }] },
];

// Desks stand in six islands of four. n: 0..23. face: yaw of somebody sitting there and looking at the screen (0 looks to -z, as the player's yaw does)
export const DESK = { w: 1.5, d: 0.76, h: 0.73 };
export const DESKS = [3.4, 8.2, 13].flatMap((cx, i) => [2.9, 8.1].flatMap((cz, j) => [-1, 1].flatMap(s => [-1, 1].map(k => ({ island: i * 2 + j, x: cx + k * 0.76, z: cz + s * 0.4, face: s > 0 ? 0 : Math.PI, seat: { x: cx + k * 0.76, z: cz + s * 1.12 } }))))).map((d, n) => ({ n, ...d }));
export const MINE = DESKS.findIndex(d => d.island === 2 && d.face === 0 && d.x > 8.2);         // your desk: its screen asks the questions, the window is ahead and the whole dark floor is behind you
export const SCREEN = { x: DESKS[MINE].x, y: 1.06, z: DESKS[MINE].z - 0.1, w: 0.52, h: 0.33 };   // the glass of your screen, facing +z

// Things that must be given back, and the tray for them. [x, y, z] is where the thing lies; whoever builds the furniture puts furniture under it
export const ITEMS = { plate: { room: 'boss', at: [21.6, 0.77, 9.2], take: 'Take your name plate' }, file: { room: 'archive', at: [12.6, 1.12, 18.7], take: 'Take your file' }, card: { room: 'server', at: [18.9, 0.98, 14.4], take: 'Take the key card' } };
export const TRAY = { room: 'hr', at: [19.3, 0.76, 2.3] }, START = { x: DESKS[MINE].seat.x, z: DESKS[MINE].seat.z, yaw: 0 };

// Lamps. zone: they are switched together. y is under the tiles
const row = (zone, xs, zs) => zs.flatMap(z => xs.map(x => ({ zone, kind: 'panel', x, y: H - 0.03, z })));
export const LAMPS = [...row('nw', [2.4, 6.4], [2, 4.4]), ...row('ne', [10.6, 14.6], [2, 4.4]), ...row('sw', [2.4, 6.4], [7.2, 9.6]), ...row('se', [10.6, 14.6], [7.2, 9.6]), ...row('hr', [19.2], [2.4]), ...row('meeting', [23.8], [1.7, 3.5]), ...row('passage', [21.6], [5.8]), ...row('boss', [19.4, 23.8], [9]),
  ...row('corrW', [2.4, 7.2], [12.46]), ...row('corrE', [12, 16.8], [12.46]), ...row('corrL', [22.4], [12.46]), ...row('kitchen', [3], [15, 17.4]), ...row('toilets', [7.86], [15, 17.4]), ...row('archive', [12.5], [14.9, 17.4]), ...row('server', [17.5], [16.2]), ...row('lobby', [22.7], [15, 17.4]), ...row('exit', [28, 31.4, 34.8, 38.2, 41], [16.1])].map((l, n) => ({ n, ...l }));
export const ZONES = [...new Set(LAMPS.map(l => l.zone))];
export const zoneAt = (x, z) => { const r = roomAt(x, z)?.id; return r === 'office' ? (z < 5.8 ? 'n' : 's') + (x < 8.5 ? 'w' : 'e') : r === 'corridor' ? (x < 9.6 ? 'corrW' : x < 19.4 ? 'corrE' : 'corrL') : r; };
