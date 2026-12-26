# Hangs a jacket over the back of an office chair (taskChair in js/office/props-make.js) with Blender's cloth and writes the shape down.
# blender -b --factory-startup -P tools/office/props-jacket.py -- assets/office/props-jacket.bin [prefix for pictures]
# out: u16 vertices, u16 indices, then i16 x, y, z (0.1 mm; the chair's place is the origin, whoever sits looks to +z), u16 triangles; gzip
import bpy, gzip, struct, sys, math
from mathutils import Vector
args = sys.argv[sys.argv.index('--') + 1:]
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
NX, NY, W, L, AR, ML, SL = 36, 46, .53, .69, 14, 40, .60                 # columns and rows of the body, its width and length, rows of the armhole, sleeve columns and length
SEAT, BACK, TOP, GAP = .50, -.215, 1.012, .052
V, F, key = [], [], {}
def vert(k, p, u):
    if k not in key: key[k] = len(V); V.append((p, u, k))
    return key[k]
def bend(x, y, z):                                                       # the front lies down on the seat
    if z > 0 and y < SEAT and abs(x) < .3: z, y = z + (SEAT - y), SEAT
    return (x, y, z + BACK)
def body(i, j, s):                                                       # s: 1 front, 0 back
    x = (i / NX - .5) * W * (1 + .08 * j / NY); a = abs(x); y = TOP - .20 * max(0, a - .08) - (L - .03) * j / NY; edge = min(1, (W / 2 * (1 + .08 * j / NY) - a) / .05, (j + .0) / 3 if a > .085 else 1)
    z = (1 if s else -1) * GAP * math.sqrt(max(0, min(1, edge)))
    seam = i in (0, NX) or j == 0 and a > .085; mid = s and i == NX // 2
    return x, y, z, seam, mid
def bv(i, j, s, half=0):
    x, y, z, seam, mid = body(i, j, s); k = ('b', i, j) if seam else ('b', i, j, s, half if mid else 0)
    if mid: x += half * (.012 + .05 * j / NY)
    return vert(k, bend(x, y, z), (x + .4, .75 - j / NY * L))
for s in (0, 1):
    for j in range(NY):
        for i in range(NX):
            h0 = 1 if i == NX // 2 else 0; h1 = -1 if i + 1 == NX // 2 else 0; q = [bv(i, j, s, h0), bv(i + 1, j, s, h1), bv(i + 1, j + 1, s, h1), bv(i, j + 1, s, h0)]; F.append(q if not s else q[::-1])
for side in (0, 1):                                                      # sleeves grow out of the first AR rows of the side
    e = NX if side else 0; sg = 1 if side else -1; d = (.80 * sg, -.60); n = (.60 * sg, .80)
    def sv(a, m, s):
        if m == 0: return bv(e, a, s)
        x0, y0, *_ = body(e, 0, s); t = m / ML; w = .195 * (1 - .28 * t); r = min(1, t * 5); v = (a / AR - .0) * w; across = (n[0] * r, n[1] * r + (1 - r)); l = math.hypot(*across); across = (across[0] / l, across[1] / l)
        x = x0 + d[0] * SL * t - across[0] * v; y = y0 + d[1] * SL * t - across[1] * v; f = a / AR; z = (1 if s else -1) * .042 * math.sqrt(max(0, 1 - (2 * f - 1) ** 2)); k = ('s', side, a, m) if a in (0, AR) else ('s', side, a, m, s); return vert(k, (x, y, z + BACK), (x * sg * .5 + .9, .4 + v))
    for s in (0, 1):
        for a in range(AR):
            for m in range(ML): q = [sv(a, m, s), sv(a, m + 1, s), sv(a + 1, m + 1, s), sv(a + 1, m, s)]; F.append(q if (s == 0) == (side == 1) else q[::-1])
# collar: from the edge of the neck upwards
nk = [i for i in range(NX + 1) if abs(body(i, 0, 0)[0]) <= .0851]; ring = [(NX // 2, 1, 1)] + [(i, 1, 0) for i in nk if i > NX // 2] + [(max(nk) + 1, 0, 0)] + [(i, 0, 0) for i in reversed(nk)] + [(min(nk) - 1, 0, 0)] + [(i, 1, 0) for i in nk if i < NX // 2] + [(NX // 2, 1, -1)]
rows = [[bv(i, 0, s, h) for i, s, h in ring]]
for r in range(1, 5):
    row = []
    for c, (i, s, h) in enumerate(ring): p = V[rows[0][c]][0]; o = Vector((p[0], 0, p[2] - BACK)); o = o.normalized() if o.length > 1e-4 else Vector((0, 0, 1)); row.append(vert(('c', r, c), (p[0] + o.x * .004 * r, p[1] + .0135 * r, p[2] + o.z * .004 * r), (c * .015, .72 + r * .013)))
    rows.append(row)
for a, b in zip(rows, rows[1:]):
    for c in range(len(ring) - 1): F.append([a[c], b[c], b[c + 1], a[c + 1]])
B = lambda p: (p[0], -p[2], p[1])
me = bpy.data.meshes.new('j'); me.from_pydata([B(p) for p, u, k in V], [], F); me.validate(verbose=False); ob = bpy.data.objects.new('j', me); sc = bpy.context.scene; sc.collection.objects.link(ob)
def block(x0, x1, y0, y1, z0, z1, bev=.02):
    bpy.ops.mesh.primitive_cube_add(size=1); o = bpy.context.object; o.scale = (x1 - x0, z1 - z0, y1 - y0); o.location = ((x0 + x1) / 2, -(z0 + z1) / 2, (y0 + y1) / 2); bpy.ops.object.transform_apply(); m = o.modifiers.new('b', 'BEVEL'); m.width = bev; m.segments = 3; o.modifiers.new('c', 'COLLISION'); o.collision.thickness_outer = .006; o.collision.cloth_friction = 30; return o
block(-.215, .215, .56, .985, -.245, -.185, .025); block(-.24, .24, .40, .475, -.17, .25, .03)
for s in (-1, 1): block(s * .275 - .03, s * .275 + .03, .655, .685, -.03, .17, .01)
g = ob.vertex_groups.new(name='pin'); g.add([i for i, (p, u, k) in enumerate(V) if k[0] == 'b' and k[2] == 0 and .15 < abs(p[0]) < .22], 1, 'REPLACE')      # two spots where it rests on the corners
g2 = ob.vertex_groups.new(name='collar'); [g2.add([i], .9 if k[0] == 'c' else .25, 'REPLACE') for i, (p, u, k) in enumerate(V)]
c = ob.modifiers.new('cloth', 'CLOTH'); s = c.settings; s.quality = 12; s.mass = .32; s.tension_stiffness = s.compression_stiffness = 25; s.shear_stiffness = 8; s.bending_stiffness = .9; s.vertex_group_bending = 'collar'; s.bending_stiffness_max = 9; s.air_damping = 1.5; s.vertex_group_mass = 'pin'
cc = c.collision_settings; cc.collision_quality = 5; cc.distance_min = .006; cc.use_self_collision = True; cc.self_distance_min = .005
N = 170; sc.frame_start, sc.frame_end = 1, N; c.point_cache.frame_end = N
for f in range(1, N + 1): sc.frame_set(f)
sm = ob.modifiers.new('s', 'SMOOTH'); sm.factor = .35; sm.iterations = 2; de = ob.modifiers.new('d', 'DECIMATE'); de.ratio = float(args[2]) if len(args) > 2 else .24
ev = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()); m = ev.to_mesh(); m.calc_loop_triangles(); Q = [(v.co[0], v.co[2], -v.co[1]) for v in m.vertices]; T = [i for t in m.loop_triangles for i in t.vertices]
print('out', len(Q), len(T) // 3, [round(min(p[a] for p in Q), 3) for a in range(3)], [round(max(p[a] for p in Q), 3) for a in range(3)])
b = struct.pack('<HH', len(Q), len(T)) + b''.join(struct.pack('<3h', *[int(round(v * 1e4)) for v in p]) for p in Q) + struct.pack('<%dH' % len(T), *T); b = gzip.compress(b, 9); open(args[0], 'wb').write(b); print(len(b))
if len(args) > 1:                                                        # a look at it
    for p in me.polygons: p.use_smooth = True
    sc.render.engine = 'BLENDER_WORKBENCH'; sc.display.shading.light = 'STUDIO'; sc.display.shading.show_cavity = True; sc.render.resolution_x = sc.render.resolution_y = 700
    for i, a in enumerate((25, 205, 100)):
        cam = bpy.data.cameras.new('c'); cam.lens = 45; co = bpy.data.objects.new('c', cam); sc.collection.objects.link(co); r = math.radians(a); co.location = (math.sin(r) * 1.7, -math.cos(r) * 1.7, 1.15); co.rotation_euler = (Vector((0, 0, .7)) - co.location).to_track_quat('-Z', 'Y').to_euler(); sc.camera = co; sc.render.filepath = args[1] + str(i) + '.png'; bpy.ops.render.render(write_still=True)
