# Whoever is in the walls (js/office/fears/tight.js): a body from the MakeHuman base mesh (CC0, see eyes_human.py) leans against a wet sheet from behind. Writes assets/office/tight-relief.bin.
#   MPFB=<data folder of mpfb> python3 tools/office/tight-bodies.py [names of tiles to try] [--look=picture.png]      about 2 minutes for all; with names nothing is written
# The wall is z = 0, the room is +z, metres. What lies in front of the wall lifts the sheet; the sheet is a membrane over it: it hangs down slowly to the wall all round (LEN), is drawn into the hollows of the body (suck), and has folds from one pressing point to the next.
import sys, os, gzip, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import eyes_human as H
A = [a for a in sys.argv[1:] if a[0] != '-']; LOOK = next((a[7:] for a in sys.argv if a.startswith('--look=')), None); N = 512; v3 = lambda *a: np.array(a, float); nrm = lambda v: v / max(1e-9, np.linalg.norm(v))
def rot(ax, d): ax = nrm(ax); a = np.radians(d); K = np.array([[0, -ax[2], ax[1]], [ax[2], 0, -ax[0]], [-ax[1], ax[0], 0]]); return np.eye(3) + np.sin(a) * K + (1 - np.cos(a)) * K @ K
X, Y, Z = np.eye(3)
def turn(a, b): a, b = nrm(a), nrm(b); c = np.cross(a, b); s = np.linalg.norm(c); return np.eye(3) if s < 1e-6 else rot(c, np.degrees(np.arctan2(s, a @ b)))
frame = lambda f, n: np.stack([nrm(f), nrm(np.cross(n, f)), nrm(np.cross(f, np.cross(n, f)))], 1)

# ---------- the body ----------
U = 'expression/units/caucasian/'; SHUT = {U + 'eye-left-closure': 1., U + 'eye-right-closure': 1.}
OPEN = {**SHUT, U + 'mouth-open': 1.5, U + 'eyebrows-left-inner-up': .8, U + 'eyebrows-right-inner-up': .8, U + 'mouth-retraction': -.25}
WHO = dict(sex='male', old=.42, weight=.2, muscle=.42)
BONE = dict(Root='', pelvis='pelvis', spine_01='spine-4', spine_02='spine-3', spine_03='spine-2', neck_01='neck', head='head')
for s in 'lr': BONE.update({f'clavicle_{s}': f'{s}-clavicle', f'upperarm_{s}': f'{s}-shoulder', f'lowerarm_{s}': f'{s}-elbow', f'hand_{s}': f'{s}-hand', f'thigh_{s}': f'{s}-upper-leg', f'calf_{s}': f'{s}-knee', f'foot_{s}': f'{s}-ankle', f'ball_{s}': f'{s}-foot-1', **{f'{f}_0{k}_{s}': f'{s}-finger-{i}-{k}' for i, f in enumerate(('thumb', 'index', 'middle', 'ring', 'pinky'), 1) for k in (1, 2, 3)}})
def up(b):
    s = b[-2:]; q = b[:-2]
    if b in ('Root', 'pelvis'): return None if b == 'Root' else 'Root'
    if q[:-3] in ('thumb', 'index', 'middle', 'ring', 'pinky'): return f'{q[:-1]}{int(q[-1]) - 1}{s}' if q[-1] > '1' else 'hand' + s
    return {'spine_01': 'pelvis', 'spine_02': 'spine_01', 'spine_03': 'spine_02', 'neck_01': 'spine_03', 'head': 'neck_01'}.get(b) or {'clavicle': 'spine_03', 'upperarm': 'clavicle' + s, 'lowerarm': 'upperarm' + s, 'hand': 'lowerarm' + s, 'thigh': 'pelvis', 'calf': 'thigh' + s, 'foot': 'calf' + s, 'ball': 'foot' + s}[q]
ORDER = ['Root', 'pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'head'] + [f'{b}_{s}' for s in 'lr' for b in ('clavicle', 'upperarm', 'lowerarm', 'hand', 'thigh', 'calf', 'foot', 'ball', *(f'{f}_0{k}' for f in ('thumb', 'index', 'middle', 'ring', 'pinky') for k in (1, 2, 3)))]
W = np.zeros((H.N, len(ORDER)))
for g, l in H.WEIGHTS.items():
    if g in ORDER and l: a = np.array(l); W[a[:, 0].astype(int), ORDER.index(g)] = a[:, 1]
W /= np.maximum(W.sum(1, keepdims=True), 1e-9); QUADS = np.vstack([H.BODY, H.EYE['l'], H.EYE['r']]); W[np.unique(np.vstack([H.EYE['l'], H.EYE['r']]))] = np.eye(len(ORDER))[ORDER.index('head')]
_p = {}; MOUTH = H.person(**WHO)[np.unique(H.JOINT['mouth'])].mean(0) if 'mouth' in H.JOINT else None
# lean, bend: the trunk (degrees forward). head: (yaw, pitch, roll). l, r: a hand: wrist x, y from the shoulder line's middle, z in front of the wall is worked out; turn of the hand, spread of the fingers, how far each finger bends (3 joints), tip: how much the palm is lifted off
def pose(face=SHUT, lean=8, bend=0, head=(0, 0, 0), l=None, r=None, knee=None, who=WHO):
    key = str(sorted(face.items())); P = _p.setdefault(key, H.person(**who, more=face)); J = {b: H.joint(P, BONE[b]) if BONE[b] else v3(0, 0, 0) for b in ORDER}; R = {}; pos = {}; tw = {}
    R['Root'] = np.eye(3); R['pelvis'] = rot(X, lean); R['spine_01'] = rot(X, lean + bend * .3); R['spine_02'] = rot(X, lean + bend * .7); R['spine_03'] = rot(X, lean + bend); hd = rot(Y, head[0]) @ rot(X, head[1]) @ rot(Z, head[2]); R['head'] = hd; R['neck_01'] = rot(Y, head[0] * .5) @ rot(X, (lean + bend + head[1]) * .5) @ rot(Z, head[2] * .5)
    def place(b): p = up(b); pos[b] = J[b] if p is None else R[p] @ (J[b] - J[p]) + pos[p]
    for b in ORDER[:7]: place(b)
    for s, h, sg in (('l', l, 1), ('r', r, -1)):
        n = lambda q: f'{q}_{s}'; k = (knee or {}).get(s, 0); R[n('thigh')] = rot(Y, sg * 6) @ rot(X, lean - k); R[n('calf')] = rot(X, lean + k * .8 if k else lean); R[n('foot')] = R[n('ball')] = R[n('calf')]; R[n('clavicle')] = R['spine_03'] @ (rot(Z, sg * 14) if h else np.eye(3)); place(n('clavicle')); place(n('upperarm'))
        S = pos[n('upperarm')]; a, b, c = J[n('upperarm')], J[n('lowerarm')], J[n('hand')]; L1, L2 = np.linalg.norm(b - a), np.linalg.norm(c - b)
        if h:
            T = pos['spine_03'] * v3(1, 0, 0) + v3(h['x'] * sg, 0, 0) + v3(0, h['y'] + pos['spine_03'][1] + .2, h['z']); d = T - S; D = min(np.linalg.norm(d), (L1 + L2) * .995); d = nrm(d); T = S + d * D; q = (L1 * L1 - L2 * L2 + D * D) / (2 * D); pole = nrm(v3(sg * h.get('out', .8), -1, -.55)); pole = nrm(pole - d * (pole @ d)); E = S + d * q + pole * np.sqrt(max(0, L1 * L1 - q * q))
            R[n('upperarm')] = turn(b - a, E - S); R[n('lowerarm')] = turn(c - b, T - E); t = np.radians(h.get('turn', 0)) * sg; f = v3(np.sin(t), np.cos(t), -np.sin(np.radians(h.get('tip', 0)))); m0 = J[n('middle_01')] - c; ac = J[n('pinky_01')] - J[n('index_01')]; n0 = np.cross(m0, ac) * -sg; F0 = frame(m0, n0); F1 = frame(f, v3(0, 0, 1)); R[n('hand')] = F1 @ F0.T
            rel = R[n('lowerarm')].T @ R[n('hand')] @ turn(c - b, c - b); ax = nrm(c - b); pr = v3(*(rel @ nrm(np.cross(ax, n0)))); u = nrm(np.cross(ax, n0)); w_ = np.cross(ax, u); tw[s] = (b, ax, L2, np.arctan2(pr @ w_, pr @ u))
        else: R[n('upperarm')] = R['spine_03'] @ rot(Z, -sg * 22) @ rot(X, 14); R[n('lowerarm')] = R[n('upperarm')]; R[n('hand')] = R[n('lowerarm')]; h = {}
        for q in ('lowerarm', 'hand', 'thigh', 'calf', 'foot', 'ball'): place(n(q))
        across = nrm(J[n('pinky_01')] - J[n('index_01')]) * sg
        for i, fn in enumerate(('thumb', 'index', 'middle', 'ring', 'pinky')):
            cu = h.get('curl', (6, 8, 4)); cu = cu[i] if isinstance(cu[0], tuple) else cu; sp = h.get('spread', 5) * (0, -1.4, -.2, .8, 2)[i]; pn = nrm(np.cross(J[n('middle_01')] - c, across)) * (1 if s == 'l' else 1); acc = 0
            for k in (1, 2, 3): acc += cu[k - 1] * (.45 if i == 0 else 1); R[n(f'{fn}_0{k}')] = R[n('hand')] @ rot(pn, -sp * sg * h.get('ss', 1)) @ rot(across, acc * h.get('cs', 1)); place(n(f'{fn}_0{k}'))
    V = P.copy(); O = np.zeros_like(V)
    for s, (b, ax, L, ang) in tw.items():
        i = ORDER.index('lowerarm_' + s); k = W[:, i] > 0; t = np.clip(((P[k] - b) @ ax) / L, 0, 1) * ang; r0 = P[k] - b; c_, s_ = np.cos(t)[:, None], np.sin(t)[:, None]; T = b + r0 * c_ + np.cross(ax, r0) * s_ + ax * (r0 @ ax)[:, None] * (1 - c_); O[k] += W[k, i][:, None] * ((T - J['lowerarm_' + s]) @ R['lowerarm_' + s].T + pos['lowerarm_' + s])
    for i, b in enumerate(ORDER):
        if b[:-2] == 'lowerarm' and b[-1] in tw: continue
        k = W[:, i] > 0; O[k] += W[k, i][:, None] * ((V[k] - J[b]) @ R[b].T + pos[b])
    return O, pos, R

# ---------- body to height, height to sheet ----------
def raster(O, cx, cy, z0, L, n=N, K=22):
    q = O[QUADS]; a = (np.arange(K) + .5) / K; u, v = [t.ravel()[None, :, None] for t in np.meshgrid(a, a)]; q = q[(q[:, :, 2].max(1) > z0 - .25)]; out = np.full(n * n, -9.)
    for part in np.array_split(q, 12): p = (part[:, None, 0] * (1 - u) * (1 - v) + part[:, None, 1] * u * (1 - v) + part[:, None, 2] * u * v + part[:, None, 3] * (1 - u) * v).reshape(-1, 3); i = ((p[:, 0] - cx) / L + .5) * n; j = (.5 - (p[:, 1] - cy) / L) * n; k = (i >= 0) & (i < n) & (j >= 0) & (j < n); np.maximum.at(out, j[k].astype(int) * n + i[k].astype(int), p[k, 2] - z0)
    return out.reshape(n, n)
def blur(a, s):
    if s < .3: return a
    r = int(3 * s) + 1; k = np.exp(-.5 * (np.arange(-r, r + 1) / s) ** 2); k /= k.sum(); b = np.pad(a, r, mode='edge'); b = np.apply_along_axis(lambda m: np.convolve(m, k, 'valid'), 0, b); return np.apply_along_axis(lambda m: np.convolve(m, k, 'valid'), 1, b)
ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
def half(a, f=np.max): n = a.shape[0] // 2; return f(a.reshape(n, 2, n, 2), axis=(1, 3))
def twice(a): b = np.pad(a, 1, mode='edge'); f = lambda q: np.stack([q[1:-1] * .75 + q[:-2] * .25, q[1:-1] * .75 + q[2:] * .25], 1).reshape(-1, q.shape[1]); return f(f(b).T).T
# the sheet: h >= body, h >= 0, else h'' = h / LEN^2 + suck
def sheet(solid, px, LEN=.11, suck=0., rounds=(900, 500, 260, 90)):
    S = [solid]; F = [suck * np.ones_like(solid)]
    while len(S) < 4: S.append(half(S[-1], np.mean) if S[-1].min() > -1 else half(S[-1])); F.append(half(F[-1], np.mean))
    h = None
    for lv in (3, 2, 1, 0):
        s, f, p = np.maximum(S[lv], 0), F[lv], px * 2 ** lv; h = s.copy() if h is None else np.maximum(twice(h), s); n = h.shape[0]; ji, ii = np.indices((n, n)); red = (ji + ii) % 2 == 0; c = 1 / (4 + p * p / LEN ** 2); w = 1.9 if lv > 0 else 1.8
        for _ in range(rounds[3 - lv]):
            for m in (red, ~red): t = np.zeros_like(h); t[1:-1, 1:-1] = (h[:-2, 1:-1] + h[2:, 1:-1] + h[1:-1, :-2] + h[1:-1, 2:]) - f[1:-1, 1:-1] * p * p; g = np.maximum(h + w * (t * c - h), s); g[0] = g[-1] = 0; g[:, 0] = g[:, -1] = 0; h = np.where(m, g, h)
    return h
def shade(h, px, light=(-.7, .45, .4)):
    gy, gx = np.gradient(h, px); n = np.stack([-gx, gy, np.ones_like(h)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True); l = nrm(v3(*light)); return np.clip(n @ l, 0, 1) * 235
# a fold: the sheet is pulled straight from one pressing point to another, or from one out into the wall (then b is a point on it)
def fold(h, G, a, b, w=.012, sag=.35, top=1., bow=0.):
    x, y = G[:2]; a, b = np.array(a, float), np.array(b, float); d = b - a; L = np.hypot(*d); d /= L; t = ((x - a[0]) * d[0] + (y - a[1]) * d[1]) / L; e = (x - a[0]) * -d[1] + (y - a[1]) * d[0] - bow * np.clip(4 * t * (1 - t), 0, 1); at = lambda p: h[np.clip(int((.5 - (p[1] - G[2]) / G[4]) * N), 0, N - 1), np.clip(int(((p[0] - G[3]) / G[4] + .5) * N), 0, N - 1)]
    ha, hb = at(a), at(b); tt = np.clip(t, 0, 1); go = ha + (hb - ha) * tt - sag * (ha + hb) / 2 * 4 * tt * (1 - tt); ww = w * (.7 + 1.1 * 4 * tt * (1 - tt)) + .02 * tt * (hb < .01); d_ = go - h; return h + (.5 * (d_ + np.sqrt(d_ * d_ + 4e-5))) * np.exp(-.5 * (e / ww) ** 2) * top * ss(-.02, .12, t) * ss(1.02, .8, t)
F_ = ('thumb', 'index', 'middle', 'ring', 'pinky')
def bake(L, face=SHUT, head=(0, 0, 0), l=None, r=None, out=.10, cy=0., only=None, LEN=.10, suck=26., soft=1.4, lean=8, bend=0, knee=None, folds=True, floor=False, fade=.1, mouth=0, who=WHO):
    O, p, _ = pose(face, lean, bend, head, knee=knee, who=who); ids = np.unique(H.BODY); y = O[ids]; k = y[:, 1] > p['head'][1] - .03; z0 = y[k][:, 2].max() - out; nose = y[k][np.argmax(y[k][:, 2])]; hz = lambda h: h and {**h, 'z': h['z'] + z0}; O, p, R = pose(face, lean, bend, head, hz(l), hz(r), knee, who); px = L / N
    tips = {s: [p[f'{f}_03_{s}'] + (p[f'{f}_03_{s}'] - p[f'{f}_02_{s}']) * .75 for f in F_] for s, h in (('l', l), ('r', r)) if h}; cx = 0; yc = p['head'][1] + cy
    if only: q = p['hand_' + only] * .35 + p['middle_01_' + only] * .65; cx, yc = q[0], q[1]; hide = ~(W[:, [ORDER.index(b) for b in ORDER if b.endswith('_' + only) and b[:4] not in ('thig', 'calf', 'foot', 'ball', 'clav', 'uppe')]].sum(1) > .5); O = O.copy(); O[hide, 2] = -9
    s = raster(O, cx, yc, z0, L); px_soft = soft * .002 / px; s = np.where(s < -.2, -.2, s); y, x = np.indices((N, N)); X_ = ((x + .5) / N - .5) * L + cx; Y_ = (.5 - (y + .5) / N) * L + yc; edge = np.minimum(np.minimum(x, N - 1 - x), np.minimum(y, N - 1 - y)) * px
    if floor: s = np.minimum(s, .035 + .2 * ss(.12, .5, Y_))      # toes only just
    s = blur(s, px_soft); s = np.where(edge < fade, s - .25 * ss(fade, .0, edge) ** 1.2, s) if not floor else np.where(np.minimum(x, N - 1 - x) * px < fade, -.1, s)
    if not only: s = s + (blur(s, .013 / px) - s) * ss(-.08, -.2, Y_ - p['head'][1])
    if not only and not floor: s = s - .2 * ss(-.1, -.62, Y_ - p['head'][1])      # the trunk only leans: no edge to be seen there
    if not only: s = s + (.5 * (s + np.sqrt(s * s + (.03 if l else .012) ** 2)) * ss(-.2, -.08, s) - .02 * (1 - ss(-.2, -.08, s)) - s) * ss(-.09, -.17, Y_ - p['head'][1])      # where the trunk meets the sheet there is no line either
    inside = blur((s > -.012).astype(float), .022 / px); inside = blur((inside > .5).astype(float), .010 / px); f = suck * inside; mo = p['head'] + R['head'] @ (MOUTH - v3(0, .022 * (mouth > 0), 0) - H.joint(_p[str(sorted(face.items()))], 'head')); f = f + mouth * np.exp(-((X_ - mo[0]) ** 2 / .017 ** 2 + (Y_ - mo[1]) ** 2 / .028 ** 2) ** 2); h = sheet(s, px, LEN, f)
    G = (X_, Y_, yc, cx, L)
    if folds:
        rs = np.random.RandomState(5); f0 = h.copy(); far = lambda a, d, r_: (a[0] + d[0] * r_, a[1] + d[1] * r_)
        for sd, T in tips.items():
            if only not in (None, sd): continue
            q = p['middle_01_' + sd]
            for i, t in enumerate(T): d = nrm(v3(*(t - p['hand_' + sd])[:2], 0)); h = np.maximum(h, fold(f0, G, t[:2], far(t, d, (.11, .15, .19, .16, .12)[i]), .007, .5, .75))
            if not only:
                ch = nose[:2] + v3(0, -.085); br = nose[:2] + v3(.05 * (1 if sd == 'l' else -1), .075); h = np.maximum(h, fold(f0, G, T[0][:2], br, .012, .45, .7, .012)); h = np.maximum(h, fold(f0, G, p['hand_' + sd][:2], ch, .014, .5, .7, -.015))
        h = np.maximum(h, 0)
    if not only: h = h + (blur(h, (.006 if floor else .012) / px) - h) * ss(-.10, -.17, Y_ - p['head'][1])
    if not floor: h = h * ss(0, .05, edge)
    else: h = h * ss(0, .05, np.minimum(np.minimum(x, N - 1 - x), y) * px)
    return h

# ---------- the eight reliefs, in the order tight.js knows them: name, side of the tile in metres, how it stands ----------
HL, HR = dict(x=.27, y=.0, z=.03, turn=10, spread=7), dict(x=.28, y=.11, z=.03, turn=16, spread=9); PRESS = dict(tip=-14, curl=(16, 26, 18), z=.005)
UP = dict(cy=-.14, lean=10, bend=6, out=.115, soft=1.6, suck=22)
TILES = [('face', 1.0, dict(lean=16)), ('mouth', 1.0, dict(face=OPEN, lean=16, out=.105, mouth=620)), ('ear', 1.0, dict(head=(62, 0, -6), lean=18, out=.1, suck=20, soft=1.8)), ('palm', .8, dict(l=HL, only='l')), ('press', .8, dict(l={**HL, **PRESS}, only='l')),
    ('lean', 1.5, dict(l=HL, r=HR, head=(-9, 5, 6), **UP)), ('lean2', 1.5, dict(face=OPEN, mouth=620, l={**HL, **PRESS}, r={**HR, **PRESS}, head=(9, -5, -7), **UP)), ('body', 2.2, dict(l=HL, r=HR, cy=-.65, floor=True, lean=1, bend=5, head=(-14, 4, 6), out=.14, knee=dict(l=28), soft=2.2, suck=16))]
if __name__ == '__main__':
    out = []
    for name, L, k in TILES:
        if A and name not in A: continue
        h = bake(L, **k); out.append((name, L, h)); print(name, L, 'm, stands out', round(float(h.max()), 3))
    if LOOK:
        from PIL import Image
        im = [np.vstack([shade(h, L / N, l) for l in ((-.75, .35, .45), (.05, .05, 1), (.8, -.2, .5))]) for _, L, h in out]; Image.fromarray(np.hstack(im).astype(np.uint8)).save(LOOK)
    if not A:
        v = np.round(np.stack([h for *_, h in out]) / 5e-5).astype(np.int64); d = v.copy(); d[:, :, 1:] -= v[:, :, :-1]; d = (d & 65535).ravel(); z = gzip.compress(np.concatenate([d & 255, d >> 8]).astype(np.uint8).tobytes(), 9, mtime=0); open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../assets/office/tight-relief.bin'), 'wb').write(z); print(len(z), 'bytes')
