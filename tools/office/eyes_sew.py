# What is sewn onto the draped clothes: collar, tie, lapels, button strip, neckband. For eyes-bodies.py.
# The falling cloth leaves a ragged edge round the neck. So the garment is cut back a little, and a clean piece goes from there up to the skin of the neck, with the collar standing on it: nowhere can one look in.
# Everything is laid out as grids in the rest pose of the skeleton, once over the cloth as it hangs standing and once sitting, and then posed like the cloth. ALL grids are wound with their outer side out.
import math, numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
v3 = lambda *a: np.array(a, float); norm = lambda v: v / np.maximum(1e-9, np.linalg.norm(v, axis=-1, keepdims=True)); PI = math.pi
def ss(a, b, x): t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def tris(F): return np.concatenate([F[:, [0, 1, 2]], F[:, [0, 2, 3]]]) if F.shape[1] == 4 else F
def quads(nu, nv): i = np.arange((nu - 1) * nv).reshape(nu - 1, nv)[:, :-1].ravel(); return np.stack([i, i + 1, i + nv + 1, i + nv], 1)
def even(G, n, closed=False, across=True):   # a grid (u, v, ...) with its unevenness taken out; the edges in v stay
    for _ in range(n):
        A = np.concatenate([G[-2:-1], G, G[1:2]]) if closed else np.concatenate([G[:1], G, G[-1:]]); G = A[:-2] * .25 + A[1:-1] * .5 + A[2:] * .25
        if across: G[:, 1:-1] = G[:, :-2] * .25 + G[:, 1:-1] * .5 + G[:, 2:] * .25
    return G
class Skin:
    def __init__(s, D, low, slope):
        s.D = D; s.t = D.dist.t; s.z0 = -.012 if not D.f else -.016; s.c = v3(.0006, D.ny - .10, .026); s.low = low; s.slope = slope; s.memo = {}
    def ray(s, a, f, t=None):   # from inside the chest outwards: a round the neck (0 in front), f up
        d = v3(math.sin(a) * math.cos(f), math.sin(f), math.cos(a) * math.cos(f)); p, n, i, l = (t or s.t).ray_cast(Vector(s.c), Vector(d)); return None if p is None else np.array(p)
    def at(s, a, h):   # the skin of the neck, h above the line on which the collar stands
        k = (round(a, 5), round(h, 5))
        if k in s.memo: return s.memo[k]
        lo, hi = -.9, 1.42
        for _ in range(26):
            m = (lo + hi) / 2; p = s.ray(a, m)
            if p is None or p[1] - (s.D.ny + s.low + h - s.slope * (p[2] - s.z0)) > 0: hi = m
            else: lo = m
        s.memo[k] = s.ray(a, lo); return s.memo[k]
class Cloth:   # a garment in the rest pose, as it hangs in one of the two poses
    def __init__(s, P, F): s.t = BVHTree.FromPolygons(P.tolist(), tris(F).tolist())
    def over(s, c, n, far=.075):   # how far out it hangs over the point c of the skin
        o, l = Vector(c), 0.
        while True:
            p, _, i, d = s.t.ray_cast(o, Vector(n), far - l)
            if p is None: return l if l else np.nan
            l += d + 1e-4; o = Vector(np.array(c) + np.array(n) * l)
def fill(h, closed=False):   # gaps take what is beside them
    h = h.copy(); bad = np.isnan(h)
    if bad.all(): return np.zeros_like(h)
    while np.isnan(h).any():
        A = np.pad(h, 1, constant_values=np.nan)
        if closed: A[0, 1:-1] = h[-2]; A[-1, 1:-1] = h[1]
        S = np.stack([A[:-2, 1:-1], A[2:, 1:-1], A[1:-1, :-2], A[1:-1, 2:]]); c = (~np.isnan(S)).sum(0); m = np.where(c > 0, np.nansum(S, 0) / np.maximum(c, 1), np.nan); h = np.where(np.isnan(h), m, h)
    return h
def lay(D, cloth, Q, extra, least, closed=False, n=3):   # a grid of points put on top of whatever is there: skin, or cloth over it
    sh = Q.shape[:2]; q = Q.reshape(-1, 3); near = [D.dist.t.find_nearest(Vector(p))[:2] for p in q]; C = np.array([np.array(a) for a, b in near]).reshape(*sh, 3); N = norm(even(np.array([np.array(b) for a, b in near]).reshape(*sh, 3), 3, closed))
    h = np.array([cloth.over(c, m) for c, m in zip(C.reshape(-1, 3), N.reshape(-1, 3))]).reshape(sh); f = np.maximum(fill(h, closed), least); g = even(f[..., None], n, closed)[..., 0]; g = np.where(np.isnan(h), g, np.maximum(g, h)); g = even(g[..., None], 1, closed)[..., 0]; return C + N * (g + extra)[..., None]
def back(M, W, p):   # out of a pose again
    k = list(M); R = np.einsum('vb,bij->vij', W, np.stack([M[n][0] for n in k])); t = W @ np.stack([M[n][1] for n in k]); return np.einsum('vij,vj->vi', np.linalg.inv(R), p - t)
def flat(G): return G.reshape(-1, 3)
def outward(D, P, F):   # wound so that the outer side is out
    T = tris(F); c = P[T].mean(1); n = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]); s = 0
    for q, m in zip(c[::max(1, len(c) // 300)], n[::max(1, len(c) // 300)]): p = np.array(D.dist.t.find_nearest(Vector(q))[1]); s += m @ p
    return F if s >= 0 else F[:, ::-1]
def sew(D, S, kind, VX, BY, posed, normals):
    """S: what eyes-bodies.py made (parts, mats). Gives the parts again, with everything about the neck new."""
    main = dict(shirt='shirt', suit='jacket', knit='knit')[kind]; parts = [p for p in S['parts'] if p['name'] not in ('collar', 'collar2', 'lapel', 'front', 'band', 'tie', 'placket', 'knot', 'yoke')]; g = next(p for p in parts if p['name'] == main); ny, wy = D.ny, D.waist; POSES = ('stand', 'seat')
    for p in parts:   # wound the wrong way round: black in the light
        if p['name'] in ('lanyard', 'pass', 'clip', 'flap', 'button', 'buckle', 'belt', 'cuff'):
            F = outward(D, p['rest'], p['F'])
            if F is not p['F']: p['F'] = F
            for q in POSES + ('rest',): p['n_' + q] = normals(p[q], p['F'])
    sk = Skin(D, *((-.004, .42) if kind != 'knit' else (-.002, .48))); R0 = {q: back(S['mats'][q], g['w'], g[q]) for q in POSES}; new = []; top = .036
    for q in POSES:   # taken in: what stands off the body by more than a finger comes half the way back
        P = R0[q]; near = [D.dist.t.find_nearest(Vector(p))[0] for p in P]; c = np.array([np.array(a) for a in near]); d = P - c; h = np.linalg.norm(d, axis=1); most = .016 if kind == 'suit' else .011; m = np.where(h > most, (most + (h - most) * .5) / np.maximum(h, 1e-6), 1.); k = ss(wy - .02, wy + .06, P[:, 1]); R0[q] = c + d * (1 + (m - 1) * k)[:, None]; g[q] = posed(S['mats'][q], g['w'], R0[q]); g['n_' + q] = normals(g[q], g['F'])
    def add(name, mt, G, uv, w=None, F=None, flip=False):   # G: a grid for each pose
        nu, nv = G['stand'].shape[:2]; F = quads(nu, nv) if F is None else F; P = {q: flat(G[q]) for q in POSES}; T = tris(F); F = F[:, ::-1] if flip else outward(D, P['stand'], F); W = D.weights(P['stand']) if w is None else w; p = dict(name=name, mt=mt, F=F, uv=np.asarray(uv, float).reshape(-1, 2), w=W, rest=P['stand'], n_rest=normals(P['stand'], F))
        for q in POSES: p[q] = posed(S['mats'][q], W, P[q]); p['n_' + q] = normals(p[q], F)
        new.append(p); return p
    def under_it(G, a, b, far):   # the garment loses what lies under a new piece, from column a to b of its grid: that is where it is ragged
        from mathutils.kdtree import KDTree
        off = np.zeros(len(R0['stand']), bool)
        for q in POSES:
            P = flat(G[q]); nv = G[q].shape[1]; kd = KDTree(len(P)); [kd.insert(p, i) for i, p in enumerate(P)]; kd.balance()
            for i, p in enumerate(R0[q].tolist()): _, j, d = kd.find(p); off[i] |= d < far and a <= j % nv <= b
        g['F'] = g['F'][~off[g['F']].any(1)]
    A = np.linspace(0, 2 * PI, 73)
    if kind == 'suit':   # what shows of the shirt
        Y = np.linspace(BY(D) - .05, ny - .045, 26); X = np.linspace(-.125, .125, 19); none = Cloth(np.zeros((3, 3)) + 9, np.array([[0, 1, 2]])); Q = np.array([[(lambda p: np.array(p) if p is not None else v3(x, y, .05))(D.dist.t.ray_cast(Vector((x, y, .6)), Vector((0, 0, -1)))[0]) for x in X] for y in Y]); G = even(lay(D, none, Q, 0, .008), 6); fr = {q: G for q in POSES}; add('front', 0, fr, np.ones((len(Y) * len(X), 2))); under = {q: Cloth(flat(G), quads(len(Y), len(X))) for q in POSES}
    else: under = {q: Cloth(R0[q], g['F']) for q in POSES}
    # the yoke: from under the collar down to where the cloth lies well
    reach = (lambda a: .180) if kind != 'suit' else (lambda a: .108 + .05 * float(ss(-.2, .6, math.cos(a))))
    def ringout(a, r):   # the skin at r from the axis of the neck, as seen from above; in front and behind, where it is steep, as far down
        lo, hi = -1.25, 1.2; b = sk.at(a, 0)
        for _ in range(22):
            m = (lo + hi) / 2; p = sk.ray(a, m); l = 9 if p is None else math.hypot(p[0], p[2] - sk.c[2]) + max(0, b[1] - p[1]) * .6
            if l > r: lo = m
            else: hi = m
        return sk.ray(a, hi)
    rows = 11; base = np.array([[sk.at(a, .006)] + [None] * (rows - 1) for a in A], dtype=object); B = np.zeros((len(A), rows, 3))
    for i, a in enumerate(A):
        p, e = sk.at(a, .006), ringout(a, reach(a)); B[i] = [p + (e - p) * t for t in np.linspace(0, 1, rows)]
    k = np.linspace(0, 1, rows)[None, :]; yo = {q: lay(D, under[q], B, .0016 - .0030 * (k > .99), .0055 - (.0035 * k if kind == 'suit' else 0), True, 4) for q in POSES}; yo = {q: np.concatenate([v[:-1], v[:1]]) for q, v in yo.items()}
    add('yoke', 1 if kind == 'knit' else 0, yo, [(1, r / rows) for a in A for r in range(rows)]); kind != 'suit' and under_it(yo, 0, rows - 4, .05); on = {q: Cloth(flat(yo[q]), quads(len(A), rows)) for q in POSES}
    out = lambda a: v3(math.sin(a), 0, math.cos(a)); same = lambda G: {q: G for q in POSES}
    if kind == 'knit':   # a neckband, close to the skin
        prof = [(-.012, .006), (-.010, .0095), (-.004, .0112), (.004, .0110), (.011, .0092), (.0150, .0060), (.0150, .0025), (.010, .0005)]; G = np.array([[sk.at(a, h) + out(a) * o for h, o in prof] for a in A]); G = even(G, 1, True, False); add('band', 1, same(G), [(a / PI * .5 * 4, j / 7 * .3) for a in A for j in range(len(prof))]); S['parts'] = parts + new; return S
    # the collar: a stand close about the neck, and the leaf that falls from it
    prof = [(-.004, .0045), (.010, .0040), (.022, .0036), (top - .004, .0038), (top, .0050)]; G = np.array([[sk.at(a, h) + out(a) * o for h, o in prof] for a in A]); G = even(G, 1, True, False); add('collar', 0, same(G), [(2, j) for a in A for j in range(len(prof))])
    a0 = .13; n = 57; L = np.linspace(a0, 2 * PI - a0, n); leaf = {}; nv = 9
    for q in POSES:
        G = np.zeros((n, nv, 3)); low = np.zeros((n, nv, 3))
        for i, a in enumerate(L):
            f = max(0, math.cos(a)); drop = .040 + .024 * f ** 3; w = a if a < PI else a - 2 * PI
            for j, t in enumerate(np.linspace(0, 1, nv)):
                h = top + .0008 - drop * max(0, t - .12) / .88 - (.0012 if t == 0 else 0); aa = w + math.copysign(.20 * f ** 4 * t, w) * (1 if abs(w) < 1.2 else 0); p = sk.at(aa, max(h, -.034)); G[i, j] = p + out(aa) * (.0045 if t == 0 else .0085 + .006 * t)
        o = lay(D, on[q], G, .0035, .008, False, 2); r = np.linalg.norm(o - sk.c, axis=-1) - np.linalg.norm(G - sk.c, axis=-1); m = (np.linspace(0, 1, nv)[None, :] > .3) & (r > 0); G = np.where(m[..., None], G + (o - G) * ss(.3, .6, np.linspace(0, 1, nv))[None, :, None], G); leaf[q] = even(G, 1)
    under2 = add('collar', 0, leaf, [(2, j) for a in L for j in range(nv)]); inner = {q: v - norm(v - sk.c) * .0016 for q, v in leaf.items()}; add('collar', 0, inner, [(2, j) for a in L for j in range(nv)], flip=True); new[-1]['F'] = under2['F'][:, ::-1]
    # tie: the knot against the collar, the blade over the shirt
    def zf(q, x, y):
        z = [t.ray_cast(Vector((x, y, .6)), Vector((0, 0, -1)))[0] for t in (D.dist.t, under[q].t, on[q].t)]; return max((p[2] + (.007 if i == 0 else 0) for i, p in enumerate(z) if p is not None), default=np.nan)
    f0 = sk.at(0, 0); yk = f0[1] - .030; ye = wy + .012 if kind == 'shirt' else BY(D) - .035; nt = 34; TY = np.linspace(yk + .012, ye, nt); hw = lambda t: .0135 + .0245 * t ** .8; cr = np.linspace(-1, 1, 7); bl = {}
    for q in POSES:
        z = np.array([np.nanmax([zf(q, x, y) for x in (-.02, -.01, 0, .01, .02)]) for y in TY]); up = np.array([z[max(0, i - 3):i + 4].max() for i in range(nt)]); w = np.convolve(np.pad(up, 4, mode='edge'), np.ones(9) / 9, 'valid'); w = np.maximum(w, z)
        bl[q] = np.array([[(c * (hw(t) if i < nt - 1 else hw(t) * .3), y - (.020 if i == nt - 1 else 0), zz + .0065 * (1 - c * c) ** .7 + (-.0015 if abs(c) == 1 else .001)) for c in cr] for i, (t, y, zz) in enumerate(zip(np.linspace(0, 1, nt), TY, w))])
    add('tie', 5, bl, [(c * hw(t) * 10, t * 5) for t in np.linspace(0, 1, nt) for c in cr])
    kn = [(.0170, .008, .001), (.0195, .006, .010), (.0200, -.002, .0150), (.0180, -.014, .0165), (.0150, -.026, .0150), (.0120, -.036, .0110), (.0110, -.038, .003)]; ck = np.linspace(-1, 1, 9); wn = f0[2] + .010; G = np.array([[(c * w, f0[1] + y, wn + .30 * (-y) + e * (1 - abs(c) ** 2.6) - .004 * abs(c) ** 3) for c in ck] for w, y, e in kn]); add('tie', 5, same(G), [(c * w * 14 + y * 9, y * 14 + .4) for w, y, e in kn for c in ck])
    if kind == 'shirt':   # the strip with the buttons
        np_ = 40; TP = np.linspace(f0[1] - .012, wy - .02, np_); xs = (-.0172, -.0160, -.006, .006, .0160, .0172); pl = {}
        for q in POSES: z = fill(np.array([[zf(q, x, y) for x in xs] for y in TP])); z = np.maximum(even(z[..., None], 3)[..., 0], z); pl[q] = np.array([[(x, y, z[i, j] + (-.001 if j in (0, 5) else .0018)) for j, x in enumerate(xs)] for i, y in enumerate(TP)])
        add('placket', 0, pl, [(2, t * 5) for t in range(np_) for x in xs]); old = [p for p in parts if p['name'] == 'button']; [parts.remove(p) for p in parts[:] if any(p is o for o in old)]
        for i in range(6):
            y = f0[1] - .040 - (f0[1] - .040 - wy) * (i + .25) / 6; bt = {}
            for q in POSES: z = zf(q, 0, y); bt[q] = np.array([[(math.cos(a) * r, y + math.sin(a) * r, z + .0018 + e) for r, e in ((.0003, .0016), (.0045, .0018), (.0056, .0004))] for a in np.linspace(0, 2 * PI, 9)])
            add('button', 6, bt, [(.5, .5)] * 27)
        S['parts'] = parts + new; return S
    # the jacket. One strip from the button up the front, round the back of the neck and down again: lapels and collar without a seam to gape
    yb = BY(D) - .004; jk = {q: Cloth(R0[q], g['F']) for q in POSES}
    path = [];
    for y in np.linspace(yb, ny - .075, 40): x = float(VX(D, np.array(y))) - .004; p = D.dist.t.ray_cast(Vector((max(x, .001), y, .6)), Vector((0, 0, -1)))[0]; path.append(np.array(p))
    for a in np.linspace(1.12, PI, 30): p = sk.at(a, -.012 + .022 * float(ss(1.2, 2.2, a))); path.append(p)
    path = np.array(path)
    for _ in range(14): path[1:-1] = path[:-2] * .25 + path[1:-1] * .5 + path[2:] * .25
    l = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))]); m = 66; u = np.linspace(0, l[-1], m); path = np.stack([np.interp(u, l, path[:, c]) for c in range(3)], 1); path[-1, 0] = 0; full = np.concatenate([path, (path * v3(-1, 1, 1))[-2::-1]])
    for _ in range(30): full[1:-1] = full[:-2] * .25 + full[1:-1] * .5 + full[2:] * .25
    N = np.array([np.array(D.dist.t.find_nearest(Vector(p))[1]) for p in full]); N = norm(even(N[:, None], 6, False, False)[:, 0]); T = norm(np.gradient(full, axis=0)); O = norm(np.cross(N, T)); O *= np.sign(O[5, 0]); U = np.minimum(np.arange(len(full)), len(full) - 1 - np.arange(len(full))) * (l[-1] / (m - 1)); Ln = l[40]
    wd = np.where(U < Ln * .84, .012 + .070 * ss(0, Ln * .62, U), np.where(U < Ln * .90, .050, .050 - .010 * ss(Ln, l[-1], U))); wd = np.where(U < .004, .008, wd); C = (-.05, 0, .06, .3, .6, .9, 1.); ex = (-.006, .003, .0062, .0070, .0062, .0052, .0012); lp = {}
    for q in POSES:
        Q = np.array([[p + o * (w * c if c > 0 else c * .16) for c in C] for p, o, w in zip(full, O, wd)]); G = lay(D, jk[q], Q, np.array(ex)[None, :], (.0165 + .0015 * ss(Ln * .55, Ln * .95, U))[:, None], False, 5); lp[q] = G
    v = (R0['stand'][:, 2] > 0) & (R0['stand'][:, 1] > yb + .004) & (np.abs(R0['stand'][:, 0]) < np.array([VX(D, np.array(y)) for y in R0['stand'][:, 1]]) + .012); g['F'] = g['F'][~v[g['F']].any(1)]; under_it(lp, 0, 3, .035)
    add('lapel', 3, lp, [(2, t * 5) for t in range(len(full)) for c in C]); S['parts'] = parts + new; return S
