// House plan, in metres. x = east, z = south, y = up. Ground floor is y 0, cellar floor is y -2.7.
export const H = 2.6;
export const CELLAR_Y = -2.7;
export const SLAB = 0.25;
export const CELLAR = { x0: 4, x1: 12, z0: 0.12, z1: 5.6, wall: 'stone', floor: 'earth', ceil: 'ceilPlank' };
export const STAIR = { x0: 7.06, x1: 8.24, zTop: 3.9, zBot: 0.9, steps: 12 };

export const ROOMS = [
  { id: 'bedroom', name: 'bedroom', x0: 0, x1: 4.5, z0: 0, z1: 4.2, wall: 'logLime', paper: ['z', 4.5], floor: 'planks' }, // one papered wall, behind the bed
  { id: 'bath', name: 'bathroom', x0: 4.5, x1: 7, z0: 0, z1: 4.2, wall: 'boards', floor: 'tile' },
  { id: 'stairs', name: 'cellar stairs', x0: 7, x1: 8.3, z0: 0, z1: 4.2, wall: 'log', floor: 'planks' },
  { id: 'study', name: 'spare room', x0: 8.3, x1: 13, z0: 0, z1: 4.2, wall: 'log', floor: 'planks' },
  { id: 'hall', name: 'hallway', x0: 0, x1: 13, z0: 4.2, z1: 5.6, wall: 'log', floor: 'planks' },
  { id: 'living', name: 'living room', x0: 0, x1: 6.8, z0: 5.6, z1: 10, wall: 'log', floor: 'planks' },
  { id: 'kitchen', name: 'kitchen', x0: 6.8, x1: 13, z0: 5.6, z1: 10, wall: 'log', floor: 'planks' },
];

const win = (id, name, c, w, y0 = 0.85, y1 = 2.1) => ({ kind: 'window', id, name, c, w, y0, y1 });
const door = (id, c, w = 0.86) => ({ kind: 'door', id, c, w, y0: 0, y1: 2.06 });
const arch = (c, w) => ({ kind: 'arch', c, w, y0: 0, y1: 2.12 });
const ext = (id, name, c) => ({ kind: 'extdoor', id, name, c, w: 0.96, y0: 0, y1: 2.08 });

// axis: direction the wall runs. at: its fixed coordinate. out: outward normal sign (exterior walls only).
export const WALLS = [
  { axis: 'x', at: 0, a: 0, b: 13, t: 0.24, out: -1, open: [win('bedN', 'bedroom window', 2.0, 1.2), win('bathN', 'bathroom window', 5.75, 0.7, 1.3, 2.05), win('studyN', 'spare room window', 10.6, 1.2)] },
  { axis: 'x', at: 10, a: 0, b: 13, t: 0.24, out: 1, open: [win('livS1', 'living room window', 1.9, 1.4), win('livS2', 'living room window', 4.9, 1.4), win('kitS', 'kitchen window', 9.6, 1.3, 1.0)] },
  { axis: 'z', at: 0, a: 0, b: 10, t: 0.24, out: -1, open: [win('bedW', 'bedroom window', 2.0, 1.1), ext('front', 'front door', 4.9), win('livW', 'living room window', 7.9, 1.2)] },
  { axis: 'z', at: 13, a: 0, b: 10, t: 0.24, out: 1, open: [ext('back', 'back door', 6.7)] },
  { axis: 'x', at: 4.2, a: 0, b: 13, t: 0.12, open: [door('dBed', 3.6), door('dBath', 5.75), door('dCellar', 7.65), door('dStudy', 9.35)] },
  { axis: 'x', at: 5.6, a: 0, b: 13, t: 0.12, open: [arch(3.2, 1.6), arch(8.6, 1.3)] },
  { axis: 'z', at: 4.5, a: 0, b: 4.2, t: 0.12, open: [] },
  { axis: 'z', at: 7, a: 0, b: 4.2, t: 0.12, open: [] },
  { axis: 'z', at: 8.3, a: 0, b: 4.2, t: 0.12, open: [] },
  { axis: 'z', at: 6.8, a: 5.6, b: 10, t: 0.12, open: [arch(8.9, 1.0)] },
];

// Every way in from outside: position, inward normal, planks needed to seal it.
export const ENTRIES = WALLS.filter(w => w.out).flatMap(w => w.open.map(o => ({
  ...o, axis: w.axis, need: o.kind === 'extdoor' ? 3 : 2,
  x: w.axis === 'x' ? o.c : w.at, z: w.axis === 'x' ? w.at : o.c,
  nx: w.axis === 'x' ? 0 : -w.out, nz: w.axis === 'x' ? -w.out : 0,
  facade: w.axis === 'x' ? (w.out < 0 ? 'N' : 'S') : (w.out < 0 ? 'W' : 'E'),
})));

const P = Math.PI;
// m: model, at: x, y, z of the base centre, ry: yaw (0 faces south), s: scale, solid: blocks movement, col: its box if not the model's own (centre x, z, half sizes), c: darken, dull: tarnished glass
export const PROPS = [
  // bedroom
  { m: 'painted_wooden_nightstand', at: [4.14, 0, 2.62], ry: -P / 2, solid: 1 },
  { m: 'alarm_clock_01', at: [4.2, 0.62, 2.74], ry: -P / 2 - 0.3 },
  { m: 'painted_wooden_cabinet', at: [0.45, 0, 3.32], ry: P / 2, solid: 1 },
  { m: 'ceramic_vase_02', at: [0.4, 1.18, 3.0], ry: 0, c: 0.36 },
  { m: 'scandinavian_masonry_heater', at: [0.586, 0, 0.72], ry: P / 4, s: 0.84, solid: 1, col: [0.54, 0.54, 0.36, 0.36] },
  { m: 'wooden_lantern_01', at: [1.12, 0, 0.42], ry: 0.5 },
  { m: 'hanging_picture_frame_01', at: [4.42, 1.35, 3.3], ry: -P / 2 },
  { m: 'vintage_oil_lamp', at: [0.42, 1.182, 3.3], ry: 0.7, s: 0.5 },
  { m: 'standing_picture_frame_02', at: [0.44, 1.182, 2.84], ry: -P / 2 + 0.35, s: 0.8 },
  // bathroom
  { m: 'worn_metal_rack', at: [6.62, 0, 2.6], ry: -P / 2, s: 0.92, solid: 1 },
  { m: 'cleaner_tin_01', at: [6.6, 1.297, 2.38], ry: 1 },
  { m: 'bleach_bottle', at: [6.8, 0, 1.72], ry: -0.7 },
  { m: 'plunger', at: [6.72, 0, 0.42], ry: 0.4 },
  { m: 'wicker_basket_01', at: [6.6, 0.396, 2.58], ry: 1.5 },
  // spare room
  { m: 'old_bed_frame', at: [12.38, 0, 1.4], ry: 0, solid: 1 },
  { m: 'painted_wooden_table', at: [10.58, 0, 0.62], ry: 0.012, s: 0.82, solid: 1, c: 0.7 },
  { m: 'painted_wooden_chair_02', at: [10.85, 0, 1.62], ry: P - 0.95, s: 0.82, solid: 1, c: 0.55, chip: 1 },
  // three cartons stand here: see world-hirsi.js
  { m: 'fancy_picture_frame_01', at: [8.38, 1.45, 3.1], ry: P / 2 },
  { m: 'desk_lamp_arm_01', at: [9.82, 0.788, 0.42], ry: 0.5, s: 0.8 },
  { m: 'binder_notebook', at: [10.95, 0.79, 0.52], ry: -0.15 },
  { m: 'stationery_supplies', at: [10.16, 0.79, 0.4], ry: 0.2 },
  { m: 'boombox', at: [12.38, 0.84, 3.7], ry: -2.2, s: 0.66, c: 0.5 },
  { m: 'clipboard', at: [11.75, 0.47, 3.8], ry: 0.7 },
  // hallway
  { m: 'vintage_grandfather_clock_01', at: [12.62, 0, 4.9], ry: -P / 2, solid: 1 },
  { m: 'rubber_boots', at: [1.36, 0, 4.45], ry: 0.1, c: 0.5 },
  { m: 'painted_wooden_nightstand', at: [5.35, 0, 5.28], ry: P, s: 1.1, solid: 1 },
  { m: 'ceramic_vase_02', at: [5.35, 0.68, 5.3], ry: 1, s: 0.8 },
  { m: 'hanging_picture_frame_01', at: [1.7, 1.3, 4.275], ry: 0, s: 0.8, rot: [0, 0, 0.035] },
  { m: 'fancy_picture_frame_01', at: [6.7, 1.45, 5.525], ry: P, rot: [0, P, 0.05] },
  { m: 'hanging_picture_frame_01', at: [11.2, 1.3, 4.275], ry: 0, s: 0.8 },
  { m: 'fishermans_hat', at: [1.02, 1.6, 4.36], ry: 0, rot: [1.35, 0, 0.2] },
  // living room
  { m: 'painted_wooden_sofa', at: [2.72, 0, 8.02], ry: P / 2 - 0.035, s: 0.93, solid: 1, c: 0.75 },
  { m: 'spinning_wheel_01', at: [5.35, 0, 9.25], ry: 2.5, solid: 1 },
  { m: 'wooden_stool_01', at: [4.72, 0, 9.42], ry: 0.6, solid: 1 },
  { m: 'wicker_basket_02', at: [5.95, 0, 9.55], ry: 0.8 },
  { m: 'scandinavian_masonry_heater', at: [6.135, 0, 6.15], ry: -P / 4, s: 0.84, solid: 1, col: [6.32, 6.1, 0.36, 0.36] },
  { m: 'vintage_wooden_drawer_01', at: [6.36, 0, 7.3], ry: -P / 2, s: 0.68, solid: 1, c: 0.5 },
  { m: 'Television_01', at: [6.36, 0.74, 7.3], ry: -P / 2 },
  { m: 'wooden_bookshelf_worn', at: [4.98, 0, 5.98], ry: 0, solid: 1 },
  { m: 'vintage_cabinet_01', at: [1.2, 0, 6.02], ry: 0, s: 0.93, solid: 1, hue: [0.95, 1.75, 1.6], chip: 1 },
  { m: 'Rockingchair_01', at: [0.75, 0, 9.2], ry: 2.3, solid: 1 },
  { m: 'mantel_clock_01', at: [1.2, 0.848, 6.2], ry: 0.12 },
  { m: 'wooden_bowl_01', at: [4.02, 0.43, 8.33], ry: 0.4, s: 0.9 },
  { m: 'potted_plant_02', at: [6.3, 0, 9.58], ry: 1.1, s: 0.86, solid: 1 },
  { m: 'book_encyclopedia_set_01', at: [4.93, 1.663, 6.0], ry: 0 },
  // kitchen
  { m: 'WoodenTable_01', at: [10.3, 0, 7.45], ry: 0, s: 1.32, solid: 1 },
  { m: 'painted_wooden_chair_02', at: [9.5, 0, 8.22], ry: P + 0.55, s: 0.82, solid: 1, c: 0.55, chip: 1 },
  { m: 'painted_wooden_chair_02', at: [10.62, 0, 6.8], ry: -0.42, s: 0.82, solid: 1, c: 0.55, chip: 1 },
  { m: 'painted_wooden_chair_02', at: [8.6, 0, 7.42], ry: P / 2 - 0.75, s: 0.82, solid: 1, c: 0.55, chip: 1 },
  { m: 'pot_enamel_01', at: [11.77, 0.826, 9.42], ry: 0.6 },
  { m: 'wooden_bucket_01', at: [12.62, 0, 8.28], ry: 0.7 },
  { m: 'wooden_axe_02', at: [11.33, 0.0, 9.07], ry: 0.3, rot: [-0.16, 0.3, -0.12] },
  { m: 'brass_pan_01', at: [10.75, 0.92, 9.55], ry: 0.8 },
  { m: 'painted_wooden_cabinet_02', at: [11.35, 0, 6.03], ry: 0, s: 0.95, solid: 1 },
  { m: 'wall_clock', at: [7.02, 1.75, 7.3], ry: P / 2 },
  { m: 'tea_set_01', at: [11.35, 1.11, 6.02], ry: 0.1, s: 0.7 },
  { m: 'wooden_bowl_01', at: [10.55, 0.742, 7.3], ry: 0 },
  { m: 'food_apple_01', at: [10.5, 0.775, 7.27], ry: 0.4, s: 0.8 },
  { m: 'food_apple_01', at: [10.6, 0.775, 7.29], ry: 2.4, s: 0.76 },
  { m: 'food_apple_01', at: [10.55, 0.777, 7.37], ry: 4.1, s: 0.82 },
  { m: 'trashbag', at: [7.2, 0, 9.66], ry: 0.6, s: 0.8, solid: 1 },
  { m: 'wooden_broom', at: [7.04, 0, 5.8], ry: 0.5, rot: [-0.09, 0.5, 0.06] },
  // cellar
  { m: 'WoodenTable_01', at: [11.4, -2.7, 2.5], ry: -P / 2, s: 1.5, solid: 1 },
  { m: 'metal_tool_chest', at: [11.5, -1.875, 1.62], ry: -P / 2 + 0.12, c: 0.4 },
  { m: 'handsaw_wood', at: [11.2, -1.87, 3.3], ry: 0.4, rot: [0, 0.5, P / 2] },
  { m: 'metal_jerrycan_green', at: [11.6, -2.7, 4.4], ry: -1.1, solid: 1 },
  { m: 'steel_frame_shelves_01', at: [4.35, -2.7, 2.2], ry: P / 2, s: 0.09, solid: 1, c: 0.45 },
  { m: 'cardboard_box_01', at: [4.35, -1.9, 2.05], ry: 1.5, s: 0.8 },
  { m: 'wine_barrel_01', at: [4.6, -2.7, 0.75], ry: 0.4, solid: 1 },
  { m: 'wine_barrel_01', at: [5.45, -2.7, 0.62], ry: 2.1, solid: 1 },
  { m: 'Barrel_01', at: [4.45, -2.7, 5.1], ry: 0.9, solid: 1 },
  { m: 'wooden_crate_01', at: [5.4, -2.7, 5.2], ry: 0.12, solid: 1 },
  { m: 'wooden_crate_01', at: [5.45, -2.35, 5.22], ry: -0.1 },
  { m: 'wooden_crate_01', at: [10.3, -2.7, 0.52], ry: 0.09, solid: 1 },
  { m: 'vintage_hand_drill', at: [11.32, -1.876, 2.28], ry: 0.6, rot: [P / 2, 0, 0.7] },
  { m: 'pliers', at: [11.12, -1.866, 2.5], ry: 0, rot: [-P / 2, 0, 0.6] },
  { m: 'measuring_tape_01', at: [11.15, -1.876, 3.02], ry: 0.8 },
  { m: 'oil_tin', at: [11.78, -1.876, 2.95], ry: -1.4 },
  { m: 'small_oil_can_01', at: [11.62, -1.876, 3.45], ry: 2.2 },
  { m: 'garden_gloves_01', at: [11.25, -1.876, 1.98], ry: 1.1 },
  { m: 'Lantern_01', at: [11.76, -1.876, 2.52], ry: 0.4 },
  { m: 'lubricant_spray', at: [4.42, -1.669, 2.5], ry: 0.3 },
  { m: 'can_rusted', at: [4.36, -1.669, 2.33], ry: 1.2 },
  { m: 'can_rusted', at: [11.55, -2.7, 5.35], ry: 0.4 },
  { m: 'old_tyre', at: [6.75, -2.42, 5.38], ry: 0, rot: [-0.22, 0.05, 0.3] },
  { m: 'rusted_spade_01', at: [4.2, -2.7, 4.35], ry: P / 2, rot: [0, P / 2, 0.12] },
  { m: 'plastic_bottle_gallon', at: [4.38, -2.579, 2.52], ry: 0.7 },
  { m: 'power_box_01', at: [9.0, -1.6, 0.34], ry: 0 },
];

// stand: where you use it from (and where an alien stands to check it). cam: camera inside it. yaw: 0 looks north.
// mouths: the ways in. p: where you get down, in: where you pass the edge, cam: where you end up if not in the usual spot. hide.js moves you through them.
export const HIDES = [
  { id: 'bed', room: 'bedroom', label: 'under the bed', stand: [3.1, 2.75], at: [3.3, 0.45, 1.9], cam: [3.2, 0.15, 1.75], yaw: P, range: 1.1, kind: 'under', feet: 1, hem: 0.3, mouths: [{ p: [3.2, 2.84], in: [3.2, 2.25] }] },
  { id: 'wardrobe', room: 'bedroom', label: 'in the wardrobe', stand: [1.75, 2.9], at: [1.75, 1.1, 3.55], cam: [1.75, 1.42, 3.88], mouths: [{ p: [1.75, 2.86], in: [1.75, 3.54] }], yaw: 0, range: 0.75, kind: 'closet', box: [1.2, 2.3, 3.54, 4.14], face: [0, -1] },
  { id: 'tub', room: 'bath', label: 'behind the shower curtain', stand: [5.8, 1.5], at: [5.25, 0.9, 1.4], cam: [4.95, 0.8, 1.15], yaw: -P / 2, range: 1.0, kind: 'curtain', mouths: [{ p: [5.86, 1.46], in: [5.4, 1.4] }] },
  { id: 'closet', room: 'study', label: 'in the closet', stand: [9.45, 1.6], at: [8.95, 1.1, 1.6], cam: [8.64, 1.42, 1.6], mouths: [{ p: [9.64, 1.6], in: [8.96, 1.6] }], yaw: -P / 2, range: 0.75, kind: 'closet', box: [8.36, 8.96, 1.05, 2.15], face: [1, 0] },
  { id: 'table', room: 'kitchen', label: 'under the table', stand: [10.3, 8.35], at: [10.3, 0.5, 7.9], cam: [10.22, 0.31, 7.64], yaw: 0.3, range: 3.2, kind: 'under', hem: 0.41, mouths: [{ p: [10.34, 8.42], in: [10.3, 7.93] }, { p: [9.7, 6.56], in: [9.74, 6.97], cam: [9.86, 0.31, 7.26], yaw: P + 0.35 }] },
  { id: 'stairs', room: 'cellar', label: 'under the stairs', stand: [6.4, 3.2], at: [7.0, -1.7, 3.2], cam: [7.62, -1.75, 3.25], yaw: P / 2, range: 1.0, kind: 'closet', level: -1, mouths: [{ p: [6.2, 3.32], in: [7.0, 3.26] }] },
];

export const START = { x: 3.35, z: 1.5, yaw: P / 2 + 0.5 };
export const KEY_AT = [12.84, 1.45, 5.92];
export const TOOLS_AT = [11.3, -1.86, 2.75];
export const PLANKS_AT = [9.7, -2.5, 5.05];

export const roomAt = (x, z, y = 0) => (y < -1.2 ? { id: 'cellar', name: 'cellar', ...CELLAR } : ROOMS.find(r => x >= r.x0 && x < r.x1 && z >= r.z0 && z < r.z1));
