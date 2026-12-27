# The colleagues (js/office/fears/eyes.js): a man in shirt and tie, a man in a suit, a woman in a jumper; six heads, five heads of hair.
# Bodies: eyes_human.py. Clothes are cut a little too large around the body, and Blender's cloth lets them fall twice: once standing, once sitting at a desk.
# Both results are taken back to the rest pose of the skeleton, so that the game can go from one to the other (a morph) while the bones move.
#   nice -n 15 blender -b -P tools/office/eyes-bodies.py -- OUTDIR shirt|suit|knit|sew-shirt|sew-suit|sew-knit|heads ...     then: python3 tools/office/eyes-pack.py OUTDIR
import bpy, sys, os, json, math, pickle, numpy as np
from mathutils.bvhtree import BVHTree
from mathutils import Vector
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import eyes_human as H, eyes_sew
A = sys.argv[sys.argv.index('--') + 1:]; OUT = A[0]; ONLY = A[1:] or ['shirt', 'suit', 'knit', 'heads']; os.makedirs(OUT, exist_ok=True)
ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
norm = lambda v: v / np.maximum(1e-9, np.linalg.norm(v, axis=-1, keepdims=True)); v3 = lambda *a: np.array(a, float)

# ---------- people ----------
MAN = dict(sex='male', old=.12, weight=.52); WOMAN = dict(sex='female', old=.12, weight=.48)
HEADS = dict(m1=('m', MAN), m2=('m', dict(sex='male', old=.60, weight=.66)), m3=('m', dict(sex='male', old=.22, race=dict(caucasian=.45, asian=.55), weight=.42)), m4=('m', dict(sex='male', old=.30, race=dict(african=.65, caucasian=.35))),
    f1=('f', WOMAN), f2=('f', dict(sex='female', old=.52, weight=.55)), f3=('f', dict(sex='female', old=.2, race=dict(african=.5, asian=.2, caucasian=.3))), tall=('m', dict(sex='male', old=.34, weight=.12, muscle=.3)))
def bones(P):
    j = lambda n: H.joint(P, n); hip = (j('l-upper-leg') + j('r-upper-leg')) / 2; nk = j('neck'); sh = (j('l-shoulder') + j('r-shoulder')) / 2; y0 = hip[1] + .02; ch = nk[1] - .03; at = lambda t, z: v3(0, y0 + (ch - y0) * t, z)
    B = dict(hips=(None, at(0, .0)), spine=('hips', at(.26, -.012)), chest=('spine', at(.56, -.02)), neck=('chest', v3(0, nk[1] - .035, nk[2] - .022)), head=('neck', v3(0, j('head')[1] - .010, j('head')[2] - .018)))
    for n in 'LR':
        l = n.lower() + '-'; B['uarm' + n] = ('chest', j(l + 'shoulder')); B['farm' + n] = ('uarm' + n, j(l + 'elbow')); B['hand' + n] = ('farm' + n, j(l + 'hand')); q = [j(l + 'finger-%d-%d' % (f, k)) for f in (2, 3, 4, 5) for k in (1, 2, 3, 4)]
        B['fa' + n] = ('hand' + n, sum(q[0::4]) / 4); B['fb' + n] = ('fa' + n, sum(q[1::4]) / 4); B['fc' + n] = ('fb' + n, sum(q[2::4]) / 4); B['ft' + n] = ('hand' + n, j(l + 'finger-1-2'))
        B['thigh' + n] = ('hips', j(l + 'upper-leg')); B['shin' + n] = ('thigh' + n, j(l + 'knee')); B['foot' + n] = ('shin' + n, j(l + 'ankle'))
    return B
MAP = dict(pelvis='hips', Root='hips', spine_01='spine', spine_02='spine', spine_03='chest', neck_01='neck', head='head', clavicle='chest', upperarm='uarm', lowerarm='farm', hand='hand', thigh='thigh', calf='shin', foot='foot', ball='foot', thumb_01='hand', thumb_02='ft', thumb_03='ft', **{f + '_0' + k: v for f in ('index', 'middle', 'ring', 'pinky') for k, v in (('1', 'fa'), ('2', 'fb'), ('3', 'fc'))})
def weights_mh(B):
    N = list(B); W = np.zeros((H.N, len(N)))
    for g, l in H.WEIGHTS.items():
        s = g[-2:] in ('_l', '_r'); m = MAP[g[:-2] if s else g]; m = m + (g[-1].upper() if s and m not in ('chest', 'hips') else '')
        if l: a = np.array(l); W[a[:, 0].astype(int), N.index(m)] += a[:, 1]
    # the torso bones are cut anew by height: three are enough, and they stand elsewhere
    y = None; return W / np.maximum(1e-9, W.sum(1, keepdims=True))
def rot(v):   # turning by a vector: axis * angle
    a = np.linalg.norm(v)
    if a < 1e-9: return np.eye(3)
    x, y, z = np.asarray(v) / a; K = np.array([[0, -z, y], [z, 0, -x], [-y, x, 0]]); return np.eye(3) + math.sin(a) * K + (1 - math.cos(a)) * K @ K
def vec(M):   # and back
    a = math.acos(np.clip((np.trace(M) - 1) / 2, -1, 1)); return np.zeros(3) if a < 1e-6 else a / (2 * math.sin(a)) * v3(M[2, 1] - M[1, 2], M[0, 2] - M[2, 0], M[1, 0] - M[0, 1])
def arc(a, b): a, b = norm(a), norm(b); c = np.cross(a, b); s = np.linalg.norm(c); return np.eye(3) if s < 1e-7 else rot(c / s * math.atan2(s, a @ b))
def frame(a, n): a = norm(np.asarray(a, float)); n = np.asarray(n, float); n = norm(n - a * (n @ a)); return np.stack([a, n, np.cross(a, n)], 1)
def palm(B, P, n): l = n.lower() + '-finger-'; w = B['hand' + n][1]; q = norm(np.cross(H.joint(P, l + '2-1') - w, H.joint(P, l + '5-1') - w)); q = q if q[1] < 0 else -q; return norm(B['fa' + n][1] - w), q
# a pose: how every bone is turned in the body's own space, and where the hips are
def pose(name, B, P):
    R, X = {}, lambda a: rot((a, 0, 0)); d = lambda a, b: B[b][1] - B[a][1]; seat = name == 'seat'
    t = dict(hips=-.10, spine=.05, chest=.17, neck=.24, head=.08) if seat else dict(hips=.02, spine=.02, chest=.05, neck=.12, head=.02)
    for n, a in t.items(): R[n] = X(a)
    for n, s in (('L', 1), ('R', -1)):
        a, q = palm(B, P, n); fr = frame(a, q); fa = frame(d('farm' + n, 'hand' + n), q)
        if seat: ua, fd, hd, hp, mid = v3(s * .20, -1, .50), v3(-s * .20, -.06, 1), v3(-s * .06, -.10, 1), v3(-s * .15, -1, -.1), v3(-s * .55, -.8, 0)
        else: ua, fd, hd, hp, mid = v3(s * .13, -1, -.05), v3(s * .02, -1, .22), v3(-s * .02, -1, .16), v3(-s * 1, 0, -.25), v3(-s * .8, 0, -.7)
        R['uarm' + n] = arc(d('uarm' + n, 'farm' + n), ua); R['farm' + n] = frame(fd, mid) @ fa.T; h = R['hand' + n] = frame(hd, hp) @ fr.T; ax = h @ np.cross(a, q)
        for f, u in (('fa', .28 if seat else .30), ('fb', .62 if seat else .70), ('fc', .85 if seat else 1.0)): R[f + n] = rot(ax * u) @ h
        R['ft' + n] = rot(ax * .15) @ h
        td, sd = d('thigh' + n, 'shin' + n), d('shin' + n, 'foot' + n)
        R['thigh' + n] = rot((0, s * .10, 0)) @ arc((0, -1, 0), (0, -.07, 1)) @ arc(td, (0, -1, 0)) if seat else arc(td, (s * .015, -1, .02)); R['shin' + n] = arc(sd, (s * .03, -1, -.10)) if seat else arc(sd, (s * .01, -1, -.05)); R['foot' + n] = rot((0, s * (.02 if seat else -.02), 0))
    leg = sum(np.linalg.norm(d(a, b)) for a, b in (('thighL', 'shinL'), ('shinL', 'footL'))); return R, v3(0, .562 if seat else leg * .998 + B['footL'][1][1] + .02, 0)
def solve(B, PZ, k=1.):   # world matrices of the bones at k of the way from rest to the pose
    R, hip = PZ; Q = {}; at = {}
    for n, (p, r) in B.items():
        M = rot(vec(R[n]) * k) if k < 1 else R[n]; Q[n] = M; at[n] = B['hips'][1] * (1 - k) + hip * k if p is None else at[p] + Q[p] @ (r - B[p][1])
    return {n: (Q[n], at[n] - Q[n] @ B[n][1]) for n in B}      # x -> Q x + t

# ---------- solids ----------
def cap(p, a, b, ra, rb):
    a, b = np.asarray(a, float), np.asarray(b, float); d = b - a; t = np.clip(((p - a) @ d) / (d @ d), 0, 1); return np.linalg.norm(p - a - t[..., None] * d, axis=-1) - (ra + (rb - ra) * t)
def ell(p, c, r): q = (p - np.asarray(c)) / np.asarray(r); l = np.linalg.norm(q, axis=-1); g = np.linalg.norm(q / np.asarray(r), axis=-1); return l * (l - 1) / np.maximum(g, 1e-6)
def smin(a, b, k): h = np.maximum(k - np.abs(a - b), 0) / k; return np.minimum(a, b) - h * h * k * .25
def join(l, k=.03):
    o = l[0]
    for d in l[1:]: o = smin(o, d, k)
    return o
class Dist:   # signed distance to a mesh
    def __init__(s, P, F): s.t = BVHTree.FromPolygons(P.tolist(), [list(f) for f in F.tolist()])
    def __call__(s, p, far=.09):
        o = np.full(len(p), far); f = s.t.find_nearest
        for i, q in enumerate(p.tolist()):
            c, n, _, d = f(q, far)
            if c is not None: o[i] = d if (q[0] - c[0]) * n[0] + (q[1] - c[1]) * n[1] + (q[2] - c[2]) * n[2] > 0 else -d
        return o
    def near(s, p): return [s.t.find_nearest(q) for q in p.tolist()]
class Body:
    def __init__(s, o):
        s.f = o['sex'] == 'female'; s.P = H.person(**o); s.B = bones(s.P); s.b = {n: v[1] for n, v in s.B.items()}; s.N = list(s.B); s.W = weights_mh(s.B); y = s.P[:, 1]; b = s.b
        T = s.W[:, :4].sum(1); h = 1 - ss(b['spine'][1] - .05, b['spine'][1] + .07, y); c = ss(b['chest'][1] - .07, b['chest'][1] + .07, y); n = s.W[:, 3]; r = np.maximum(T - n, 0); s.W[:, 0], s.W[:, 1], s.W[:, 2] = r * h, r * (1 - h) * (1 - c), r * (1 - h) * c
        s.F = H.BODY; s.hy = b['thighL'][1]; s.sy = b['uarmL'][1]; s.ny = H.joint(s.P, 'neck')[1]; s.waist = s.hy + (.105 if not s.f else .115)
        u = np.unique(s.F); m = -np.ones(H.N, int); m[u] = np.arange(len(u)); s.mesh = (s.P[u], m[s.F], s.W[u]); s.dist = Dist(s.P, s.F); s.tree = s.dist
    def weights(s, p, k=3):   # as the skin under it, smoothed
        from mathutils.kdtree import KDTree
        if not hasattr(s, 'kd'):
            u = np.unique(s.F); C = s.P[s.F].mean(1); s.cw = s.W[s.F].mean(1); s.kd = KDTree(len(C))
            for i, c in enumerate(C): s.kd.insert(c, i)
            s.kd.balance()
        O = np.zeros((len(p), len(s.N)))
        for i, q in enumerate(p.tolist()):
            for c, j, d in s.kd.find_n(q, 9): O[i] += s.cw[j] / (d * d + 4e-4)
        for a in 'LR':   # no fingers in a sleeve
            for f in ('fa', 'fb', 'fc', 'ft'): O[:, s.N.index('hand' + a)] += O[:, s.N.index(f + a)]; O[:, s.N.index(f + a)] = 0
        return O / O.sum(1, keepdims=True)
def nets(f, lo, hi, h):   # surface nets: quads about h wide on the zero of f
    lo = np.array(lo); n = np.ceil((np.array(hi) - lo) / h).astype(int) + 1; X = np.stack(np.meshgrid(*[lo[i] + h * np.arange(n[i]) for i in range(3)], indexing='ij'), -1); D = np.concatenate([f(q) for q in np.array_split(X.reshape(-1, 3), 60)]).reshape(n); S = D < 0
    c = [S[a:n[0] - 1 + a, b:n[1] - 1 + b, d:n[2] - 1 + d] for a in (0, 1) for b in (0, 1) for d in (0, 1)]; s = sum(v.astype(int) for v in c); act = (s > 0) & (s < 8); I = np.argwhere(act); num = -np.ones(act.shape, int); num[act] = np.arange(len(I)); P = np.zeros((len(I), 3)); N = np.zeros(len(I))
    for ax in range(3):
        for o in ((0, 0), (0, 1), (1, 0), (1, 1)):
            q = np.insert(np.array(o), ax, 0); a = I + q; b = a.copy(); b[:, ax] += 1; da, db = D[tuple(a.T)], D[tuple(b.T)]; m = (da < 0) != (db < 0); t = np.where(m, da / np.where(m, da - db, 1), 0); v = a.astype(float); v[:, ax] += t; P[m] += v[m]; N[m] += 1
    P = lo + h * P / N[:, None]; F = []
    for ax in range(3):
        u, w = [(1, 2), (2, 0), (0, 1)][ax]; a = S[tuple(slice(0, -1) if i == ax else slice(1, -1) for i in range(3))]; b = S[tuple(slice(1, None) if i == ax else slice(1, -1) for i in range(3))]
        for sg in (0, 1):
            e = np.argwhere((a & ~b) if sg == 0 else (~a & b)); e[:, u] += 1; e[:, w] += 1; Q = []
            for du, dw in ((0, 0), (1, 0), (1, 1), (0, 1)): g = e.copy(); g[:, u] -= du; g[:, w] -= dw; Q.append(num[tuple(g.T)])
            Q = np.stack(Q, 1); F.append(Q if sg == 0 else Q[:, ::-1])
    return P, np.concatenate(F)
def cut(P, F, keep, planes=()):   # keep(p) > 0 stays; the edge is pulled onto keep = 0
    k = keep(P); G = F[(k[F] > 0).sum(1) >= 2]; us = np.unique(G); m = -np.ones(len(P), int); m[us] = np.arange(len(us)); P, G = P[us], m[G]; k = k[us]
    e = np.concatenate([G[:, [i, (i + 1) % 4]] for i in range(4)]); q = {}
    for a, b in e: t = (min(a, b), max(a, b)); q[t] = q.get(t, 0) + 1
    rim = np.unique([v for t, c in q.items() if c == 1 for v in t])
    for _ in range(6):
        g = np.stack([(keep(P[rim] + d) - keep(P[rim] - d)) / .002 for d in np.eye(3) * .001], 1); P[rim] -= (keep(P[rim]) / np.maximum(.05, (g * g).sum(1)))[:, None] * g * .8
    nb = {v: [] for v in rim}
    for t, c in q.items():
        if c == 1: nb[t[0]].append(t[1]); nb[t[1]].append(t[0])
    for _ in range(3): P[rim] = np.stack([P[v] * .5 + .5 * P[nb[v]].mean(0) for v in rim])
    return P, G, rim

# ---------- cloth ----------
Z = lambda v: np.stack([v[..., 0], -v[..., 2], v[..., 1]], -1); Y = lambda v: np.stack([v[..., 0], v[..., 2], -v[..., 1]], -1)
def skin(M, W, P): return np.einsum('vb,vbi->vi', W, np.stack([P @ q.T + t for q, t in M.values()], 1))
def animate(ob, frames, base):
    ob.shape_key_add(name='rest', from_mix=False)
    for i, (f, v) in enumerate(frames):
        k = ob.shape_key_add(name='k%d' % i, from_mix=False); k.data.foreach_set('co', Z(v).astype('f').ravel()); k.slider_max = 1
        for g, val in ((frames[i - 1][0] if i else 0, 0), (f, 1), (frames[i + 1][0] if i + 1 < len(frames) else 999, 0 if i + 1 < len(frames) else 1)): k.value = val; k.keyframe_insert('value', frame=g)
    ad = ob.data.shape_keys.animation_data
    try: cu = ad.action.fcurves
    except AttributeError: cu = ad.action.layers[0].strips[0].channelbag(ad.action_slot).fcurves
    for c in cu:
        for q in c.keyframe_points: q.interpolation = 'LINEAR'
def mesh(name, P, F): me = bpy.data.meshes.new(name); me.from_pydata(Z(P).tolist(), [], F.tolist()); me.update(); ob = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(ob); return ob
MOVE, END, STEPS = 28, 74, 9
def drape(D, name, P, F, pin, o, W, under=[]):   # -> the garment as it hangs in that pose
    bpy.ops.wm.read_factory_settings(use_empty=True); S = bpy.context.scene; S.frame_start = 1; S.frame_end = END; pz = pose(name, D.B, D.P)
    BP, BF, BW = D.mesh; ks = [(1 + (MOVE - 1) * (i + 1) / STEPS, solve(D.B, pz, (i + 1) / STEPS)) for i in range(STEPS)]; things = [(BP, BF, BW)] + under
    for i, (bp, bf, bw) in enumerate(things):
        ob = mesh('body%d' % i, bp, bf); animate(ob, [(f, skin(M, bw, bp)) for f, M in ks], bp); m = ob.modifiers.new('c', 'COLLISION'); ob.collision.thickness_outer = .003; ob.collision.thickness_inner = .02; ob.collision.cloth_friction = o.get('fric', 12); ob.collision.damping = .3
    ob = mesh('cloth', P, F); animate(ob, [(f, skin(M, W, P)) for f, M in ks], P); g = ob.vertex_groups.new(name='pin')
    for i in np.nonzero(pin > .001)[0]: g.add([int(i)], float(pin[i]), 'REPLACE')
    m = ob.modifiers.new('cloth', 'CLOTH'); s, c = m.settings, m.collision_settings; s.quality = 9; s.mass = o.get('mass', .18); s.tension_stiffness = s.compression_stiffness = o.get('stiff', 22); s.shear_stiffness = o.get('shear', 8); s.bending_stiffness = o.get('bend', .12); s.tension_damping = s.compression_damping = 6; s.shear_damping = 4; s.bending_damping = .6; s.air_damping = 1.2; s.vertex_group_mass = 'pin'; s.pin_stiffness = 2.; s.shrink_min = -o.get('slack', .05)
    c.collision_quality = 4; c.distance_min = .003; c.use_self_collision = True; c.self_distance_min = .003; c.self_friction = 5
    m.point_cache.frame_start = 1; m.point_cache.frame_end = END
    for f in range(1, END + 1): S.frame_set(f)
    e = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()); q = np.empty(len(P) * 3, 'f'); e.data.vertices.foreach_get('co', q); q = Y(q.reshape(-1, 3).astype(float)); far = np.linalg.norm(q - skin(ks[-1][1], W, P), axis=1); print('  ', name, len(P), 'moved', far.mean().round(4), far.max().round(4), flush=True); return q
def normals(P, F):
    a, b, c = P[F[:, 0]], P[F[:, 1]], P[F[:, 2]]; n = np.cross(b - a, c - a); d = P[F[:, 3]] if F.shape[1] == 4 else None
    if d is not None: n = n + np.cross(c - a, d - a)
    N = np.zeros_like(P)
    for i in range(F.shape[1]): np.add.at(N, F[:, i], n)
    return norm(N)

# ---------- a set of clothes ----------
def blurred(f, lo, hi, h, n=2):   # a field, softened: cloth does not follow every hollow
    lo = np.array(lo); m = np.ceil((np.array(hi) - lo) / h).astype(int) + 1; X = np.stack(np.meshgrid(*[lo[i] + h * np.arange(m[i]) for i in range(3)], indexing='ij'), -1); G = f(X.reshape(-1, 3)).reshape(m)
    for _ in range(n):
        for a in range(3): g = np.pad(G, [(1, 1) if i == a else (0, 0) for i in range(3)], mode='edge'); s = lambda o: g[tuple(slice(o, o + m[i]) if i == a else slice(None) for i in range(3))]; G = (s(0) + 2 * s(1) + s(2)) / 4
    def at(p):
        q = np.clip((p - lo) / h, 0, m - 1.001); i = q.astype(int); t = q - i; o = 0
        for a in (0, 1):
            for b in (0, 1):
                for c in (0, 1): o = o + G[i[:, 0] + a, i[:, 1] + b, i[:, 2] + c] * (t[:, 0] if a else 1 - t[:, 0]) * (t[:, 1] if b else 1 - t[:, 1]) * (t[:, 2] if c else 1 - t[:, 2])
        return o
    return at
def garment(D, kind):
    b = D.b; f = D.f; k = .86 if f else 1; along = lambda p, n: (p - b['hand' + n]) @ norm(b['hand' + n] - b['farm' + n]); sleeves = lambda p, c: np.minimum(c - np.where(p[:, 0] > .28, along(p, 'L'), -9), c - np.where(p[:, 0] < -.28, along(p, 'R'), -9))
    hy, sy, ny, wy = D.hy, D.sy, D.ny, D.waist; lo, hi = (-.62, hy - .22, -.24), (.62, ny + .08, .32); neckline = lambda p, dy, sl: np.maximum(ny + dy - sl * (p[:, 2] - .0) - p[:, 1], np.hypot(p[:, 0], p[:, 2] + .01) - .125); arms = lambda a, c, e: [cap(p_, b[u + n], b[v + n], r0 * k, r1 * k) for n in 'LR' for u, v, r0, r1 in (('uarm', 'farm', a, c), ('farm', 'hand', c, e))]
    if kind == 'trousers':
        lo, hi = (-.34, -.03, -.24), (.34, wy + .06, .24); d = blurred(lambda p: D.dist(p) - .009, lo, hi, .0125)
        fn = lambda p: join([d(p)] + [q for n in 'LR' for q in [cap(p, b['thigh' + n] + v3(0, -.05, 0), b['shin' + n], .092 * k, .076 * k), cap(p, b['shin' + n], b['foot' + n] + (b['foot' + n] - b['shin' + n]) * .3 + v3(0, 0, .012), .076 * k, .092 * k)]], .035)
        P, F = nets(fn, lo, hi, .0128); P, F, rim = cut(P, F, lambda p: np.minimum(wy - p[:, 1], p[:, 1] - .030 - .25 * np.maximum(0, p[:, 2] - .05)))
        return P, F, rim, np.clip((P[:, 1] - wy + .05) / .03, 0, 1), dict(slack=.030, stiff=20, bend=.35, mass=.28)
    if kind == 'shirt':
        d = blurred(lambda p: D.dist(p) - .012, lo, hi, .0125, 3); fn = lambda p: join([d(p), ell(p, (0, wy + .10, .012), (.168, .20, .128))] + [cap(p, b[u + n], b[v + n], r0, r1) for n in 'LR' for u, v, r0, r1 in (('uarm', 'farm', .066, .056), ('farm', 'hand', .056, .042))], .04); P, F = nets(fn, lo, hi, .0122)
        P, F, rim = cut(P, F, lambda p: np.minimum(np.minimum(neckline(p, -.024, .50), p[:, 1] - wy + .05), sleeves(p, -.012))); cuff = np.maximum(along(P, 'L') * (P[:, 0] > .28) - 9 * (P[:, 0] <= .28), along(P, 'R') * (P[:, 0] < -.28) - 9 * (P[:, 0] >= -.28))
        return P, F, rim, np.maximum(np.clip(1 - neckline(P, -.024, .5) / .02, 0, 1), np.maximum(np.clip((wy - .005 - P[:, 1]) / .02, 0, 1), np.clip((cuff + .035) / .02, 0, 1) * .6)), dict(slack=.070, stiff=16, bend=.06, mass=.14)
    if kind == 'knit':
        d = blurred(lambda p: D.dist(p) - .014, lo, hi, .0125, 4); fn = lambda p: join([d(p), ell(p, (0, wy + .02, .006), (.158, .26, .122))] + [cap(p, b[u + n], b[v + n], r0, r1) for n in 'LR' for u, v, r0, r1 in (('uarm', 'farm', .060, .052), ('farm', 'hand', .052, .040))], .045); P, F = nets(fn, lo, hi, .0122)
        P, F, rim = cut(P, F, lambda p: np.minimum(np.minimum(neckline(p, -.040, .55), p[:, 1] - hy + .015), sleeves(p, .006))); return P, F, rim, np.clip(1 - neckline(P, -.040, .55) / .03, 0, 1), dict(slack=.050, stiff=12, bend=.6, mass=.3, fric=25)
    # the suit jacket: open down to its one button
    d = blurred(lambda p: D.dist(p) - .020, lo, hi, .0125, 5); fn = lambda p: join([d(p), cap(p, b['uarmL'] + v3(-.02, .012, -.01), b['uarmR'] + v3(.02, .012, -.01), .070, .070), ell(p, (0, hy - .02, .004), (.205, .38, .158))] + [cap(p, b[u + n], b[v + n], r0, r1) for n in 'LR' for u, v, r0, r1 in (('uarm', 'farm', .076, .064), ('farm', 'hand', .064, .054))], .045); P, F = nets(fn, lo, hi, .0128); vee = lambda p: np.where(p[:, 2] > -.01, np.abs(p[:, 0]) - VX(D, p[:, 1]), 1.)
    P, F, rim = cut(P, F, lambda p: np.minimum(np.minimum(np.minimum(neckline(p, -.016, .45), p[:, 1] - hy + .115 - .5 * np.maximum(0, .05 - np.abs(p[:, 0])) * (p[:, 2] > 0)), sleeves(p, -.030)), vee(p)))
    v = np.where((P[:, 2] > 0) & (P[:, 1] > BY(D) - .02), np.clip(1 - vee(P) / .03, 0, 1), 0); return P, F, rim, np.maximum(np.clip(1 - neckline(P, -.016, .45) / .03, 0, 1), v), dict(slack=.026, stiff=40, shear=25, bend=2.2, mass=.45, fric=20)
BY = lambda D: D.waist + .075      # the button of the jacket, and how far it stands open above it
VX = lambda D, y: .082 * ss(BY(D), D.ny - .02, y) ** .8 * (y > BY(D))
def tris(F): return np.concatenate([F[:, [0, 1, 2]], F[:, [0, 2, 3]]]) if F.shape[1] == 4 else F
def grid(nu, nv, o=0): i = np.arange((nu - 1) * nv).reshape(nu - 1, nv)[:, :-1].ravel() + o; return np.stack([i, i + 1, i + nv + 1, i + nv], 1)
class Carrier:   # things sewn on: they go where the cloth under them goes
    def __init__(s, g): s.g = g; s.T = tris(g['F']); s.t = BVHTree.FromPolygons(g['rest'].tolist(), s.T.tolist())
    def hit(s, o, d): p, n, i, l = s.t.ray_cast(Vector(o), Vector(d)); return (p, i) if p is not None else (lambda q: (q[0], q[2]))(s.t.find_nearest(Vector(o) + Vector(d) * .8))
    def sew(s, name, mt, pts, off, F, uv):   # pts: (origin, direction) of a ray for each point
        o = {k: [] for k in ('rest', 'stand', 'seat', 'w')}; g = s.g
        for (a, d), h in zip(pts, off):
            p, i = s.hit(a, d); t = s.T[i]; A, B, C = g['rest'][t]; v0, v1, v2 = B - A, C - A, np.array(p) - A; d00, d01, d11, d20, d21 = v0 @ v0, v0 @ v1, v1 @ v1, v2 @ v0, v2 @ v1; q = d00 * d11 - d01 * d01 or 1e-12; y, z = (d11 * d20 - d01 * d21) / q, (d00 * d21 - d01 * d20) / q; w = v3(1 - y - z, y, z)
            for k in ('rest', 'stand', 'seat'): x = g[k][t]; n = (g['n_' + k][t] * w[:, None]).sum(0); o[k].append(w @ x + norm(n) * h)
            o['w'].append(w @ g['w'][t])
        return dict(name=name, mt=mt, F=F, uv=np.array(uv), **{k: np.array(v) for k, v in o.items()})
def rigid(D, name, mt, P, F, uv, w): W = np.zeros((len(P), len(D.N))); [W.__setitem__((slice(None), D.N.index(n)), v) for n, v in w.items()]; return dict(name=name, mt=mt, rest=P, F=F, uv=np.array(uv), w=W, **{q: skin(solve(D.B, pose(q, D.B, D.P)), W, P) for q in ('stand', 'seat')})
def ring(D, y, z0, a, slope):   # the skin of the neck, a turned from the front (0) to the left; the ring leans forward by slope
    d = v3(math.sin(a), 0, math.cos(a)); o = v3(0, y, z0)
    for _ in range(3): p, n, i, l = D.dist.t.ray_cast(Vector(v3(0, y, z0) + d * .3 - v3(0, 0, 0) + v3(0, o[1] - y, 0)), Vector(-d)); r = .3 - l if p is not None else .06; o[1] = y - slope * (d[2] * r)
    return d, o, min(r, .085)
def extras(D, kind, g):
    C = Carrier(g); X = []; ny, wy, hy = D.ny, D.waist, D.hy; front = lambda x, y: ((x, y, .5), (0, 0, -1)); axis = -.012 if not D.f else -.016
    def strip(name, mt, rows, off, uvs): nv = len(rows[0]); X.append(C.sew(name, mt, [front(*q) for r in rows for q in r], [o for r in off for o in r], grid(len(rows), nv), [u for r in uvs for u in r]))
    if kind == 'trousers':
        n = 56; P, U = [], []; ang = [2 * math.pi * i / (n - 1) for i in range(n)]; rays = [((math.sin(a) * .5, wy - .040 + h, math.cos(a) * .5), (-math.sin(a), 0, -math.cos(a))) for a in ang for h in (0, .003, .031, .034)]; X.append(C.sew('belt', 4, rays, [q for a in ang for q in (.001, .006, .006, .001)], grid(n, 4), [(i / n * 14, h) for i in range(n) for h in (0, .1, .9, 1)]))
        bx = [(-.019, 0), (.019, 0), (.019, .036), (-.019, .036)]; X.append(C.sew('buckle', 6, [front(x, wy - .042 + y) for x, y in bx], [.010] * 4, np.array([[0, 1, 2, 3]]), [(0, 0), (1, 0), (1, 1), (0, 1)]))
        return X
    if kind in ('shirt', 'front'):
        n = 40; a0 = .20; ang = [a0 + (2 * math.pi - 2 * a0) * i / (n - 1) for i in range(n)]; P, U = [], []
        for a in ang:   # band and leaf of the collar
            d, o, r = ring(D, ny - .020, axis, a, .50); fr = max(0, math.cos(a)) ** 3
            for h, q in ((-.012, .009), (.010, .007), (.026, .0075), (.0285, .011), (.018, .018 + .004 * fr), (-.004 - .020 * fr, .024 + .010 * fr), (-.010 - .026 * fr, .022 + .010 * fr)): P.append(v3(0, o[1] + h, axis) + d * (r + q)); U.append((a, h * 20))
        X.append(rigid(D, 'collar', 0, np.array(P), grid(n, 7), U, dict(chest=.8, neck=.2)))
        yk = ny - .046 - .5 * .055; yb = wy + .015 if kind == 'shirt' else BY(D) - .04; hw = lambda t: .0145 + .024 * t ** .8; T = np.linspace(0, 1, 26)      # tie: knot, then the blade
        rows = [[(x * (hw(t) if t < .96 else hw(t) * .45), yk - .012 + (yb - yk) * t - (0 if t < .96 else .012)) for x in (-1, -.5, 0, .5, 1)] for t in T]; strip('tie', 5, rows, [[.004, .009, .0105, .009, .004]] * 26, [[(x * hw(t) * 10, t * 5) for x in (-1, -.5, 0, .5, 1)] for t in T])
        kn = [(.021, .022, .010), (.022, .019, .019), (.017, 0, .021), (.0125, -.018, .015), (.0115, -.022, .006)]; rows = [[(x * w, yk + y) for x in (-1, -.6, 0, .6, 1)] for w, y, q in kn]; strip('tie', 5, rows, [[q * .35, q * .9, q, q * .9, q * .35] for w, y, q in kn], [[(x * w * 14 + y * 9, y * 14 + .4) for x in (-1, -.6, 0, .6, 1)] for w, y, q in kn])
        if kind == 'shirt':
            Tt = np.linspace(0, 1, 30); y1 = wy; strip('placket', 0, [[(x, yk + .01 + (y1 - yk) * t) for x in (-.017, -.015, .015, .017)] for t in Tt], [[0, .0022, .0022, 0]] * 30, [[(x * 10, t * 5) for x in (-.017, -.015, .015, .017)] for t in Tt])
            for i in range(6): y = yk - .012 + (y1 - yk) * (i + .3) / 6; X.append(C.sew('button', 6, [front(math.cos(a) * .0055, y + math.sin(a) * .0055) for a in np.arange(8) * math.pi / 4], [.0042] * 8, np.array([[0, 1, 2, 3], [0, 3, 4, 7], [4, 5, 6, 7]]), [(.5, .5)] * 8))
        if kind == 'shirt':
            for n_, s in (('L', 1), ('R', -1)):   # cuffs
                e = D.b['hand' + n_]; u = norm(e - D.b['farm' + n_]); q = norm(np.cross(u, v3(0, 0, 1))); w = np.cross(u, q); m = 16; r = .036; P = [e + u * h + (q * math.cos(a) * 1.12 + w * math.sin(a) * .92) * (r + o) for a in np.linspace(0, 2 * math.pi, m) for h, o in ((-.060, .001), (-.056, .004), (-.004, .003), (-.002, .000), (-.012, -.003))]; X.append(rigid(D, 'cuff', 0, np.array(P), grid(m, 5), [(a, h) for a in range(m) for h in range(5)], {'farm' + n_: 1.}))
    if kind in ('knit', 'shirt'):   # a lanyard with a pass
        yb = wy + (.09 if D.f else .16); yt = ny - (.055 if D.f else .030); T = np.linspace(0, 1, 26); X0 = .058 if D.f else .066
        for s in (1, -1): strip('lanyard', 9, [[(s * (.006 + X0 * (1 - t) ** .9) + w, yt - (yt - yb) * t) for w in (-.0065, .0065)] for t in T], [[.0065, .0065]] * 26, [[(w, t * 6) for w in (0, 1)] for t in T])
        strip('pass', 10, [[(x, yb - .010 + y) for x in (-.029, .029)] for y in (0, -.030, -.060, -.092)], [[.010, .010], [.012, .012], [.013, .013], [.012, .012]], [[(x, y) for x in (0, 1)] for y in (0, .33, .66, 1)]); strip('clip', 6, [[(x, yb + y) for x in (-.005, .005)] for y in (.006, -.014)], [[.012, .012], [.015, .015]], [[(0, 0), (1, 0)], [(0, 1), (1, 1)]])
    if kind == 'knit':
        n = 48; P, U = [], []
        for i in range(n):
            a = 2 * math.pi * i / (n - 1); d, o, r = ring(D, ny - .040, axis, a, .55); Q = v3(0, o[1], axis) + d * r
            for j in range(6): b = -2.0 + j * .85; P.append(Q + d * (.004 + .011 * (1 + math.cos(b)) * .6) + v3(0, .013 * math.sin(b) - .001, 0)); U.append((a * 30, j / 5))
        X.append(rigid(D, 'band', 1, np.array(P), grid(n, 6), U, dict(chest=.85, neck=.15)))
    if kind == 'jacket':
        yb, yt = BY(D) - .004, ny - .062; nt = 40; T = np.linspace(0, 1, nt)
        def width(t): w = .010 + .076 * ss(0, .62, t); return np.where(t < .74, w, np.where(t < .775, .040, .066 - .05 * (t - .775)))
        for s in (1, -1):
            rows, off, uv = [], [], []
            for t in T: y = yb + (yt - yb) * t; x0 = VX(D, np.array(y)) - .006; w = float(width(t)); rows.append([(s * (x0 + w * k), y + .012 * k * (t > .3)) for k in (0, .06, .35, .7, .97, 1)]); off.append([.004, .0125, .011, .009, .0075, .003]); uv.append([(w * k * 10, t * 5) for k in (0, .06, .35, .7, .97, 1)])
            strip('lapel', 3, rows, off, uv)
            for y0, x0, x1, h in ((hy + .035, .075, .205, .045), (D.sy - .115, .070, .165, .020))[:2 if s > 0 else 1]: strip('flap', 3, [[(s * (x0 + (x1 - x0) * k), y0 + (.006 * k) - h * j) for k in np.linspace(0, 1, 7)] for j in (0, .08, .92, 1)], [[.001] * 7, [.0055] * 7, [.0055] * 7, [.001] * 7], [[(k, j) for k in np.linspace(0, 1, 7)] for j in (0, .08, .92, 1)])
        n = 34; a0 = .62; P, U = [], []
        for i in range(n):   # its collar, round the back of the neck
            a = a0 + (2 * math.pi - 2 * a0) * i / (n - 1); d, o, r = ring(D, ny - .016, axis, a, .45); e = ss(0, .25, np.array(1 - abs(2 * i / (n - 1) - 1))); r = max(r, .055)
            for h, q in ((-.020, .012), (.004, .013), (.014 * e, .017), (.012 * e, .023), (-.012, .038), (-.034, .050), (-.040, .046)): P.append(v3(0, o[1] + h, axis) + d * (r + q)); U.append((a, h * 20))
        X.append(rigid(D, 'collar2', 3, np.array(P), grid(n, 7), U, dict(chest=.92, neck=.08)))
        for i, y in enumerate((BY(D) - .012,)): X.append(C.sew('button', 6, [front(.012 + math.cos(a) * .010, y + math.sin(a) * .010) for a in np.arange(8) * math.pi / 4], [.0065] * 8, np.array([[0, 1, 2, 3], [0, 3, 4, 7], [4, 5, 6, 7]]), [(.2, .2)] * 8))
    return X
def shoes(D):
    out = []
    for n, s in (('L', 1), ('R', -1)):
        f = D.b['foot' + n]; lo, hi = v3(f[0] - .10, -.012, f[2] - .11), v3(f[0] + .10, .13, f[2] + .25); d = blurred(lambda p: D.dist(p) - .009, lo, hi, .006, 5); q = H.joint(D.P, n.lower() + '-foot-2') if False else None; toe = D.P[np.unique(D.F)]; toe = toe[(toe[:, 0] * s > 0) & (toe[:, 1] < .06)]; zt = toe[:, 2].max(); xt = toe[toe[:, 2] > zt - .05][:, 0].mean(); zh = toe[:, 2].min(); xh = toe[toe[:, 2] < zh + .05][:, 0].mean()
        fn = lambda p: np.maximum(join([d(p), ell(p, (xt - s * .004, .020, zt - .048), (.045 if not D.f else .038, .034, .068)), np.maximum(cap(p, (xh, .0, zh + .03), (xt, .0, zt - .045), .036, .047 if not D.f else .040), p[:, 1] - .016)], .018), np.maximum(-.001 - p[:, 1], p[:, 1] - .10)); P, F = nets(fn, lo, hi, .0085); P, F, _ = cut(P, F, lambda p: .092 - p[:, 1]); out.append(rigid(D, 'shoe', 4, P, F, np.stack([P[:, 0], P[:, 1]], 1), {'foot' + n: 1.}))
    return out

# ---------- heads and hair ----------
def masks():
    m = lambda *t: (lambda q: q / q.max())(np.linalg.norm(sum(H.T(a, H.N) for a in t), axis=1)); lip = np.maximum(m('mouth/mouth-upperlip-volume-incr'), m('mouth/mouth-lowerlip-volume-incr')); ear = np.maximum(m('ears/l-ear-scale-incr'), m('ears/r-ear-scale-incr')); return lip, ear
def stare(): return .1 * sum(H.T(f'expression/units/caucasian/eye-{s}-opened-up', H.N) * 1.0 + H.T(f'expression/units/caucasian/eyebrows-{s}-up', H.N) * .25 for s in ('left', 'right'))
def head(D, o):   # another face on the same neck
    Q = H.person(**o); P = D.P; hj = lambda p: H.joint(p, 'head'); Q = Q + (hj(P) - hj(Q)); m = ss(D.ny - .02, hj(P)[1] + .015, P[:, 1])[:, None]; m = np.maximum(m, ss(.03, .10, P[:, 2:3]) * (P[:, 1:2] > D.ny - .01)); R = P + (Q - P) * m; s = .985 if D.f else 1; return R
def hairline(p, e, back=0.): z = p[:, 2] - e[2]; return p[:, 1] - e[1] - np.interp(z, [-.21, -.15, -.115, -.092, -.075, -.055, -.03, 0, .03, .05], [-.070, -.066, -.045, -.010, .004, .012, .036 + back * .4, .052 + back, .062 + back, .064 + back]) 
STYLES = dict(m1='short', m2='thin', m3='flop', m4='buzz', tall='slick', f1='long', f2='bob', f3='bun')
def hair(P, W, style, seed, body):
    R = np.random.default_rng(seed); e = (H.joint(P, 'l-eye') + H.joint(P, 'r-eye')) / 2; F = H.BODY; lip, ear = masks(); T = tris(F); C = P[T].mean(1); back = dict(thin=.030, slick=.010).get(style, 0.); k = (hairline(C, e, back) > 0) & (C[:, 1] > e[1] - .11) & (ear[T].max(1) < .25) & (np.abs(C[:, 0]) < .10) & (np.abs(C[:, 2] - e[2]) < .24); S = T[k]; tri = P[S]; n = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0]); ar = np.linalg.norm(n, axis=1); n = norm(n); top = P[np.unique(S)][:, 1].max(); skull = Dist(P, F).t; crown = v3(.008, top, e[2] - .135)
    N, L, w, lift, st = dict(short=(560, .045, .012, .010, 5), thin=(420, .034, .011, .005, 5), flop=(560, .070, .014, .015, 6), buzz=(1, .01, .01, .004, 3), slick=(520, .095, .013, .0045, 7), long=(330, .36, .026, .010, 13), bob=(330, .20, .025, .013, 9), bun=(420, .16, .015, .0045, 9))[style]; cards = []
    part = .022
    for i in R.choice(len(S), N if style != 'buzz' else 700, p=ar / ar.sum()):
        a, b = R.random(2); a, b = (1 - a, 1 - b) if a + b > 1 else (a, b); p = v3(1 - a - b, a, b) @ tri[i]; l = L * R.uniform(.75, 1.15); q = [p + n[i] * .001]; N0 = [n[i]]; s0 = 1 if p[0] > part else -1; h = lift * R.uniform(.5, 1.25); edge = float(hairline(p[None], e, back)[0]); h *= .35 + .65 * min(1, max(0, edge) / .04); u = None; bunp = v3(0, e[1] + .030, e[2] - .205)
        for j in range(st):
            x = q[-1]; near, m, _, dd = skull.find_nearest(Vector(x)); m = np.array(m); t = (j + 1) / st
            if style in ('short', 'buzz', 'thin'): g = norm(x - crown) * v3(1, .4, 1) + v3(s0 * .25, -.35, .25 if x[2] > e[2] - .07 else -.1)
            elif style == 'flop': g = norm(x - crown) * v3(.9, .3, 1) + v3(s0 * .55, -.45, .05)
            elif style == 'slick': g = v3(-.05 * s0, -.25 if x[2] < e[2] - .13 else .1, -1)
            elif style == 'bun': g = bunp - x
            else: g = v3(s0 * .9, -.55, -.35 if x[2] < e[2] - .03 else -.75) if x[1] > e[1] + .015 else v3(-.12 * np.sign(x[0]) * (style == 'bob') * t, -1, -.10 if x[2] > e[2] - .10 else 0)
            on = dd < .035 and x[1] > e[1] - .06 or style not in ('long', 'bob'); g = norm(g - m * (g @ m) if on else g); u = g if u is None else norm(u * .45 + g * .55 + R.normal(0, .05, 3)); y = x + u * l / st; near, m, _, dd = skull.find_nearest(Vector(y)); m = np.array(m); near = np.array(near)
            if on: y = near + m * max(.002, h * math.sin(min(1, t * 1.6) * math.pi / 2) * (1 if style != 'short' else 1) + (.004 * t if style in ('short', 'flop') else 0))
            else:
                sd = (y - near) @ m
                if dd < .012 or sd < 0: y = near + m * .012
                if body is not None and y[1] < e[1] - .10:
                    c, m2, _, d2 = body.t.find_nearest(Vector(y)); c, m2 = np.array(c), np.array(m2)
                    if (y - c) @ m2 < .022: y = c + m2 * .022
            if style == 'bun' and np.linalg.norm(y - bunp) < .035: break
            q.append(y); N0.append(m if on else norm(y - v3(0, y[1], e[2] - .11)))
        if len(q) > 2: cards.append((np.array(q), np.array(N0), w * R.uniform(.7, 1.2), int(R.integers(8)), R.random()))
    if style == 'bun':
        c = bunp
        for i in range(120): a = R.uniform(0, 6.283); ph = R.uniform(-1.2, 1.35); ax = norm(v3(math.sin(a) * .3, 1, .5)); f1 = norm(np.cross(ax, v3(1, 0, 0))); f2 = np.cross(ax, f1); q = []; r = .034; m = []; [(m.append(norm((f1 * math.cos(b) + f2 * math.sin(b)) * math.cos(ph) + ax * math.sin(ph))), q.append(c + m[-1] * v3(1, 1, .8) * (r + .002 * R.random()))) for b in a + np.linspace(0, 1.7, 7)]; cards.append((np.array(q), np.array(m), .013, int(R.integers(8)), R.random()))
    P1, N1, U1, I1, F1, pts = [], [], [], [], [], []
    for q, m, wd, col, rn in cards:
        o = len(P1); L0 = len(q); d = np.gradient(q, axis=0); 
        for j in range(L0):
            s = norm(np.cross(d[j], m[j])); t = j / (L0 - 1); ww = wd * (.55 + .45 * math.sin(min(1, t * 2.2) * 1.57)) / 2; pts.append((q[j] - m[j] * .003, rn, t))
            for sg in (-1, 1): P1.append(q[j] + s * ww * sg); N1.append(norm(m[j] + s * sg * .35)); U1.append(((col + .5 + sg * .485) / 8, 1 - t * .985)); I1.append((rn, t))
        for j in range(L0 - 1): F1.append((o + 2 * j, o + 2 * j + 1, o + 2 * j + 3, o + 2 * j + 2))
    # under the locks: one closed shape, all there is to see from further off
    from mathutils.kdtree import KDTree
    kd = KDTree(len(pts)); X = np.array([p[0] for p in pts]); [kd.insert(p, i) for i, p in enumerate(X)]; kd.balance(); r = .0125 if style in ('long', 'bob') else .0085; lo, hi = X.min(0) - .03, X.max(0) + .03
    def f(p):
        o = np.empty(len(p))
        for i, q in enumerate(p.tolist()): l = kd.find_n(q, 3); o[i] = sum(c[2] for c in l) / len(l) - r
        return o
    fb = blurred(f, lo, hi, .007, 2); sk = Dist(P, F); SP, SF = nets(lambda p: np.maximum(fb(p), -.004 - np.minimum(sk(p, .05), .05)), lo, hi, .0095); d = sk(SP, .05); keep = (d[SF] > -.001).any(1); SF = SF[keep]; us = np.unique(SF); mm = -np.ones(len(SP), int); mm[us] = np.arange(len(us)); SP, SF = SP[us], mm[SF]; G = [kd.find(q) for q in SP.tolist()]; info = np.array([(pts[g[1]][1], pts[g[1]][2], min(1, max(0, q) / .012)) for g, q in zip(G, sk(SP, .05))])
    if style == 'buzz': P1, N1, U1, I1, F1 = P1[:0], N1[:0], U1[:0], I1[:0], F1[:0]
    hy = H.joint(P, 'head')[1]; wt = lambda q: np.stack([ss(hy - .20, hy - .06, q[:, 1]), 1 - ss(hy - .20, hy - .06, q[:, 1])], 1) if len(q) else np.zeros((0, 2))      # head, chest
    print('hair', style, len(cards), 'cards', len(P1), 'shell', len(SP), flush=True); return dict(P=np.array(P1), N=np.array(N1), U=np.array(U1), I=np.array(I1), F=np.array(F1), W=wt(np.array(P1)), SP=SP, SF=SF, SI=info, SW=wt(SP))

# ---------- making them ----------
def shade(D, parts, q, obst=[]):   # how much of the open air each point sees
    V, F, o = [], [], 0
    for p in parts: t = tris(p['F']); V.append(p[q]); F.append(t + o); o += len(p[q])
    V = np.concatenate(V); t = BVHTree.FromPolygons(V.tolist(), np.concatenate(F).tolist()); G = np.random.default_rng(5); dirs = norm(G.normal(size=(26, 3)))
    for p in parts:
        n = p['n_' + q]; a = np.empty(len(n))
        for i in range(len(n)):
            d = dirs * np.sign(dirs @ n[i])[:, None]; d = norm(d + n[i] * .4); o_ = Vector(p[q][i] + n[i] * .005); a[i] = sum(1 for e in d if t.ray_cast(o_, Vector(e), .30)[0] is None) / len(d)
        p['ao_' + q] = np.clip(a * 1.25, 0, 1)
def sets(name):
    f, kinds = dict(shirt=(MAN, ['trousers', 'shirt']), suit=(MAN, ['trousers', 'jacket']), knit=(WOMAN, ['trousers', 'knit']))[name]; D = Body(f); print(name, 'height', D.P[np.unique(D.F)][:, 1].max(), 'waist', D.waist, 'neck', D.ny, flush=True); parts = []; under = []
    for k in kinds:
        P, F, rim, pin, o = garment(D, k); W = D.weights(P); g = dict(name=k, mt=dict(trousers=2, shirt=0, jacket=3, knit=1)[k], rest=P, F=F, w=W, uv=np.zeros((len(P), 2)))
        from mathutils.kdtree import KDTree
        kd = KDTree(len(rim)); [kd.insert(P[r], i) for i, r in enumerate(rim)]; kd.balance(); g['uv'][:, 0] = [min(1, kd.find(q)[2] / .1) for q in P.tolist()]
        for q in ('stand', 'seat'): x = drape(D, q, P, F, pin, o, W, under); x = soft(x, F, 2); g[q] = x; g['n_' + q] = normals(x, F)
        g['n_rest'] = normals(P, F); parts.append(g); parts += extras(D, k, g)
        if k == 'trousers': m = (P[F][:, :, 1] > D.hy - .35).all(1); us = np.unique(F[m]); mm = -np.ones(len(P), int); mm[us] = np.arange(len(us)); under = [((P + g['n_rest'] * .003)[us], mm[F[m]], W[us])]
        if k == 'jacket':   # what shows of the shirt under it
            lo, hi = (-.16, BY(D) - .08, -.02), (.16, D.ny + .03, .26); d = blurred(lambda p: D.dist(p) - .010, lo, hi, .0125, 3); P2, F2 = nets(d, lo, hi, .013); P2, F2, _ = cut(P2, F2, lambda p: np.minimum(np.minimum(np.minimum(p[:, 2] - .012, .125 - np.abs(p[:, 0])), p[:, 1] - BY(D) + .05), D.ny - .020 - .5 * p[:, 2] - p[:, 1])); W2 = D.weights(P2); s = dict(name='front', mt=0, rest=P2, F=F2, w=W2, uv=np.ones((len(P2), 2)))
            for q in ('stand', 'seat'): s[q] = skin(solve(D.B, pose(q, D.B, D.P)), W2, P2); s['n_' + q] = normals(s[q], F2)
            s['n_rest'] = normals(P2, F2); parts.append(s); parts += extras(D, 'front', s)
    parts += shoes(D)
    wr = {n: norm(D.b['hand' + n] - D.b['farm' + n]) for n in 'LR'}; P = D.P; T = D.F; isn = np.zeros(H.N, bool)
    for n, s in (('L', 1), ('R', -1)): isn |= (P[:, 0] * s > .28) & ((P - D.b['hand' + n]) @ wr[n] > -.055)
    hF = T[isn[T].all(1)]; us = np.unique(hF); mm = -np.ones(H.N, int); mm[us] = np.arange(len(us)); parts.append(rigid_w(D, 'hands', 7, P[us], mm[hF], D.W[us]))
    for p in parts:
        for q in ('stand', 'seat'): p['n_' + q] = p.get('n_' + q, normals(p[q], p['F']))
    hd = P[:, 1] > D.ny - .06; nF = T[hd[T].all(1) & (np.abs(P[T][:, :, 0]).max(1) < .13)]; us = np.unique(nF); mm = -np.ones(H.N, int); mm[us] = np.arange(len(us)); hp = rigid_w(D, 'head', 8, P[us], mm[nF], D.W[us])
    for q in ('stand', 'seat'): hp['n_' + q] = normals(hp[q], hp['F']); shade(D, parts + [hp], q)
    pickle.dump(dict(bones=[(n, p, r) for n, (p, r) in D.B.items()], N=D.N, pose={q: (lambda z: dict(hips=z[1], rot=z[0]))(pose(q, D.B, P)) for q in ('stand', 'seat')}, mats={q: solve(D.B, pose(q, D.B, P)) for q in ('stand', 'seat')}, parts=parts), open(f'{OUT}/{name}.pkl', 'wb')); print('saved', name, flush=True)
def sewn(name):   # collars, ties, lapels: made anew on top of the cloth that is there (a few seconds, no cloth falls)
    S = pickle.load(open(f'{OUT}/{name}.pkl', 'rb')); D = Body(WOMAN if name == 'knit' else MAN); S = eyes_sew.sew(D, S, name, VX, BY, skin, normals)
    hd = D.P[:, 1] > D.ny - .06; nF = D.F[hd[D.F].all(1) & (np.abs(D.P[D.F][:, :, 0]).max(1) < .13)]; us = np.unique(nF); mm = -np.ones(H.N, int); mm[us] = np.arange(len(us)); hp = rigid_w(D, 'head', 8, D.P[us], mm[nF], D.W[us])
    for q in ('stand', 'seat'): hp['n_' + q] = normals(hp[q], hp['F']); shade(D, S['parts'] + [hp], q)
    f = f'{OUT}/{name}.pkl'; os.path.islink(f) and os.unlink(f); pickle.dump(S, open(f, 'wb')); print('sewn', name, [(p['name'], len(p['F'])) for p in S['parts']], flush=True)
def rigid_w(D, name, mt, P, F, W): return dict(name=name, mt=mt, rest=P, F=F, uv=np.zeros((len(P), 2)), w=W, **{q: skin(solve(D.B, pose(q, D.B, D.P)), W, P) for q in ('stand', 'seat')})
def soft(P, F, n):   # one breath of smoothing: the solver leaves teeth
    e = np.concatenate([F[:, [i, (i + 1) % 4]] for i in range(4)]); e = np.concatenate([e, e[:, ::-1]])
    for _ in range(n): S = np.zeros_like(P); c = np.zeros(len(P)); np.add.at(S, e[:, 0], P[e[:, 1]]); np.add.at(c, e[:, 0], 1); P = P * .55 + .45 * S / np.maximum(c, 1)[:, None]
    return P
def heads():
    lip, ear = masks(); st = stare(); out = {}; DD = dict(m=Body(MAN), f=Body(WOMAN)); canon = DD['m'].P - (H.joint(DD['m'].P, 'l-eye') + H.joint(DD['m'].P, 'r-eye')) / 2
    for sx, D in DD.items():
        P = D.P; hd = P[:, 1] > D.ny - .06; nF = D.F[hd[D.F].all(1) & (np.abs(P[D.F][:, :, 0]).max(1) < .13)]; us = np.unique(nF); mm = -np.ones(H.N, int); mm[us] = np.arange(len(us)); out[sx] = dict(us=us, F=mm[nF], w=D.W[us], lip=lip[us], ear=ear[us], canon=canon[us], stare=st[us] * ss(D.ny + .06, D.ny + .10, P[us, 1])[:, None], N=D.N)
    for i, (n, (sx, o)) in enumerate(HEADS.items()):
        D = DD[sx]; P = head(D, o); q = dict(sex=sx, P=P[out[sx]['us']], hair=hair(P, D.W, STYLES[n], 11 + i, D.dist)); q['eyes'] = []
        for s in 'lr': c = H.joint(P, s + '-eye'); v = P[np.unique(H.EYE[s])]; q['eyes'].append((c, float(np.median(np.linalg.norm(v - v.mean(0), axis=1))), v.mean(0)))
        t = Dist(P, D.F).t; G = np.random.default_rng(3); dirs = norm(G.normal(size=(30, 3))); nm = normals(P, D.F)[out[sx]['us']]; q['ao'] = np.array([sum(1 for e in norm(dirs * np.sign(dirs @ m)[:, None] + m * .4) if t.ray_cast(Vector(p + m * .002), Vector(e), .12)[0] is None) / 30 for p, m in zip(q['P'], nm)]); out['h_' + n] = q; print('head', n, q['eyes'][0], flush=True)
    pickle.dump(out, open(f'{OUT}/heads.pkl', 'wb'))
if __name__ == '__main__':
    for name in ONLY: heads() if name == 'heads' else sewn(name[4:]) if name[:4] == 'sew-' else (sets(name), sewn(name))
