# Packs what eyes-bodies.py made into assets/office/eyes-people.json and .bin (gzip): thinned meshes in three sizes that share their vertices, small numbers.
# Nothing is thrown away to make it small: points are sorted in the order the triangles meet them, and what is stored is the step from the last one, low bytes and high bytes apart. That halves the file.
#   blender -b -P tools/office/eyes-pack.py -- INDIR assets/office
import bpy, os, sys, json, gzip, pickle, math, numpy as np
from mathutils.kdtree import KDTree
IN, TO = sys.argv[sys.argv.index('--') + 1:][:2]; norm = lambda v: v / np.maximum(1e-9, np.linalg.norm(v, axis=-1, keepdims=True)); tris = lambda F: np.concatenate([F[:, [0, 1, 2]], F[:, [0, 2, 3]]]) if F.shape[1] == 4 else F
buf = bytearray(); J = dict(types={}, heads={}, hair={}, sex={})
def put(a, t):
    a = np.asarray(a); a = np.clip(np.round(a), *((0, 255) if t == 'u1' else (0, 65535) if t == 'u2' else (-127, 127) if t == 'i1' else (-32767, 32767) if t == 'i2' else (0, 2**32 - 1))).astype('<' + t)
    while len(buf) % 4: buf.append(0)
    o = len(buf); buf.extend(a.tobytes()); return [o, int(a.size), t]
# rows of numbers, written as steps from row to row. drop: how many of the lowest bits go (2: a fifth of a millimetre, for cloth and hair; never for faces, whose normals come from the points). Undone by raw() in eyes-people.js
def rows(a, t, drop=0):
    a = np.asarray(a); w = 8 if t[1] == '1' else 16; q = np.clip(np.round(a / (1 << drop)), *((0, (1 << w) - 1 >> drop) if t[0] == 'u' else (-(1 << w - 1) + 1 >> drop, (1 << w - 1) - 1 >> drop))).astype(np.int64); d = np.diff(q, axis=0, prepend=0); m = 1 << w; d = (d + m // 2) % m - m // 2; return code(d, a.size, t, a.shape[1], drop)
def code(d, size, t, k, drop=0):
    z = np.where(d >= 0, 2 * d, -2 * d - 1).astype(np.uint32); b = [z & 255] + ([z >> 8] if t[1] == '2' else [])
    while len(buf) % 4: buf.append(0)
    o = len(buf); [buf.extend(q.T.astype(np.uint8).tobytes()) for q in b]; return [o, int(size), t, k, drop]
def tri(T):   # corners as how far behind the newest point they are: 0 is one that was not there yet
    T = np.asarray(T); d = np.zeros(T.size, np.int64); hw = 0
    for i, v in enumerate(T.ravel()): d[i] = hw - v; hw = max(hw, v + 1)
    return code(d.reshape(-1, 3), T.size, 'u2', 3, -1)
def walk(T):   # the triangles in an order in which each touches one before it
    T = np.asarray(T)
    if not len(T): return T
    E = {}; [E.setdefault((min(a, b), max(a, b)), []).append(i) for i, t in enumerate(T.tolist()) for a, b in ((t[0], t[1]), (t[1], t[2]), (t[2], t[0]))]; done = np.zeros(len(T), bool); out = []; L = T.tolist()
    for s in range(len(T)):
        st = [(s, 0)]
        while st:
            i, r = st.pop()
            if done[i]: continue
            done[i] = True; t = L[i][r:] + L[i][:r]; out.append(t)
            for a, b in ((t[2], t[0]), (t[1], t[2]), (t[0], t[1])):
                for j in E[(min(a, b), max(a, b))]:
                    if not done[j]: q = L[j]; st.append((j, next(k for k in range(3) if {q[k], q[(k + 1) % 3]} == {a, b})))
    return np.array(out)
def order(l, n):   # -> the points in the order they are met, and where each has gone
    f = np.concatenate([np.asarray(t).ravel() for t in l] + [np.arange(n)]); u, i = np.unique(f, return_index=True); us = u[np.argsort(i)]; mm = np.empty(n, int); mm[us] = np.arange(n); return us, mm
P16 = lambda p, drop=0: rows((p + 1.0) / 3.0 * 65535, 'u2', drop); D16 = lambda p, drop=0: rows(p / .5 * 32767, 'i2', drop); N8 = lambda n: rows(n * 127, 'i1')      # places -1..2 m, differences +-.5 m
def thin(P, T, ratio):   # fewer triangles, standing on some of the old points
    if ratio >= 1: return T
    bpy.ops.wm.read_factory_settings(use_empty=True); me = bpy.data.meshes.new('a'); me.from_pydata(P.tolist(), [], T.tolist()); ob = bpy.data.objects.new('a', me); bpy.context.collection.objects.link(ob); m = ob.modifiers.new('d', 'DECIMATE'); m.ratio = ratio; m.use_collapse_triangulate = True
    e = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).data; kd = KDTree(len(P)); used = np.unique(T); [kd.insert(P[i], int(i)) for i in used]; kd.balance(); mp = np.array([kd.find(v.co)[1] for v in e.vertices]); F = mp[np.array([p.vertices[:] for p in e.polygons])]
    F = F[(F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2])]; return F
def back(M, W, p, n):   # out of a pose again
    names = list(M); R = np.einsum('vb,bij->vij', W, np.stack([M[k][0] for k in names])); t = W @ np.stack([M[k][1] for k in names]); I = np.linalg.inv(R); return np.einsum('vij,vj->vi', I, p - t), norm(np.einsum('vji,vj->vi', R, n))
def weights(W, k=4): i = np.argsort(-W, 1)[:, :k]; w = np.take_along_axis(W, i, 1); w = w / w.sum(1, keepdims=True); q = np.round(w * 255).astype(int); q[:, 0] += 255 - q.sum(1); return i, q
# the cloth as it was cut leaves crumbs under the chin, and here and there a sewn-on strip that missed it and hangs across the body: away with them
def clean(name, P, F):
    if name in ('shirt', 'jacket', 'knit', 'trousers', 'front'):
        r = np.arange(len(P))
        while True:
            q = r.copy(); m = r[F].min(1); [np.minimum.at(q, F[:, i], m) for i in range(F.shape[1])]; q = q[q]
            if (q == r).all(): break
            r = q
        u, c = np.unique(r, return_counts=True); F = F[np.isin(r[F[:, 0]], u[c > .5 * c.max()])]
    if name == 'front': F = F[(np.abs(P[F][:, :, 0]) < .098).all(1)]      # no more of the shirt than shows between the lapels
    if name in ('lapel', 'flap', 'placket', 'lanyard', 'tie', 'button'):
        e = np.max([np.linalg.norm(P[F[:, i]] - P[F[:, i - 1]], axis=1) for i in range(F.shape[1])], 0); F = F[(e < .07) & (P[F][:, :, 2] > (.0 if name == 'flap' else .02)).all(1)]
    return F
# sleeves and trouser legs, let out for the cloth to fall well, are taken in a little: r0 is as wide as they may be at the top and at the end, what is over is halved
def slim(P, W, B, N, k, name):
    P = P.copy(); at = {n: np.array(q) for n, _, q in B}
    for s in 'LR':
        for a, b, c, R in (('uarm', 'farm', 'hand', (.072, .056, .041)),) if name != 'trousers' else (('thigh', 'shin', 'foot', (.098, .072, .066)),):
            w = sum(W[:, N.index(n + s)] for n in (a, b, c)); X = [at[n + s] for n in (a, b, c)]; best = None
            for i in (0, 1):
                d = X[i + 1] - X[i]; t = ((P - X[i]) @ d) / (d @ d); t = np.clip(t, 0, 1.6 if i else 1); q = X[i] + t[:, None] * d; l = np.linalg.norm(P - q, axis=1); r0 = R[i] + (R[i + 1] - R[i]) * np.clip(t, 0, 1); best = (q, l, r0) if best is None else tuple(np.where((l < best[1])[:, None] if j == 0 else l < best[1], x, y) for j, (x, y) in enumerate(zip((q, l, r0), best)))
            q, l, r0 = best; r0 = r0 * k; to = np.where(l > r0, r0 + (l - r0) * .35, l); P += (q - P) * ((1 - to / np.maximum(l, 1e-6)) * np.clip((w - .55) / .4, 0, 1))[:, None]
    return P
RATIO = dict(trousers=(.46, .15, .055), shirt=(.62, .17, .06), jacket=(.52, .16, .06), knit=(.55, .16, .06), front=(.5, .2, .1), shoe=(.5, .2, .07), hands=(1, .45, .12), collar=(1, 1, .3), collar2=(1, 1, .3), belt=(1, .5, 0), lapel=(1, .7, .3), tie=(1, .6, .3), band=(1, .5, .2), cuff=(1, .5, .2), lanyard=(1, .5, 0), pass_=(1, 1, 0), flap=(1, .5, 0), button=(1, 0, 0), buckle=(1, 0, 0), clip=(1, 0, 0), placket=(1, 0, 0))
for name in ('shirt', 'suit', 'knit'):
    S = pickle.load(open(f'{IN}/{name}.pkl', 'rb')); n0 = 0; P0, P1, N0, N1, UV, W, I = [[] for _ in range(7)]; L = {}
    for p in S['parts']:
        r = RATIO.get(p['name'] + ('_' if p['name'] == 'pass' else ''), (1, 1, 1)); T = tris(clean(p['name'], p['stand'], p['F'])); a0, m0 = back(S['mats']['stand'], p['w'], p['stand'], p['n_stand']); a1, m1 = back(S['mats']['seat'], p['w'], p['seat'], p['n_seat'])
        if p['name'] in ('shirt', 'jacket', 'knit', 'trousers'): a0, a1 = [slim(a, p['w'], S['bones'], S['N'], .88 if name == 'knit' else 1.08 if p['name'] == 'jacket' else 1, p['name']) for a in (a0, a1)]
        t0 = thin(p['stand'], T, r[0]); us = np.unique(t0); mm = -np.ones(len(a0), int); mm[us] = np.arange(len(us)); t0 = mm[t0]; st = p['stand'][us]; ls = [t0] + [thin(st, t0, q / r[0]) if q else np.zeros((0, 3), int) for q in r[1:]]; ls = [walk(l) for l in ls]; no, mm = order(ls[:1], len(us)); us = us[no]; ls = [mm[l] if len(l) else l for l in ls]
        for a, b in ((P0, a0), (P1, a1), (N0, m0), (N1, m1), (UV, p['uv']), (W, p['w'])): a.append(b[us])
        i = np.zeros((len(us), 4)); i[:, 0] = p['ao_stand'][us] * 255; i[:, 1] = p['ao_seat'][us] * 255; i[:, 2] = p['mt'] * 16; I.append(i); g = L.setdefault(p['name'], [[], [], []]); [g[k].append(ls[k] + n0) for k in range(3)]; n0 += len(us)
    P0, P1, N0, N1, UV, W, I = [np.concatenate(a) for a in (P0, P1, N0, N1, UV, W, I)]; wi, ww = weights(W)
    J['types'][name] = dict(n=n0, pos=P16(P0, 2), sit=D16(P1 - P0, 3), nor=N8(N0), nors=N8(N1), uv=rows(UV / 16 * 32767, 'i2'), info=rows(I, 'u1'), wi=rows(wi, 'u1'), ww=rows(ww, 'u1'), parts={k: [tri(np.concatenate(q)) for q in v] for k, v in L.items()})
    J['sex']['f' if name == 'knit' else 'm'] = dict(bones=[[n, p, list(np.round(r, 5))] for n, p, r in S['bones']], pose={k: dict(hips=list(np.round(v['hips'], 5)), rot={n: list(np.round(m.ravel(), 5)) for n, m in v['rot'].items()}) for k, v in S['pose'].items()})
    print(name, n0, {k: [sum(len(f) for f in q) for q in v] for k, v in L.items()}, [sum(sum(len(f) for f in v[k]) for v in L.values()) for k in range(3)])
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import eyes_human as M
SHUT = .1 * sum(M.T(f'expression/units/caucasian/eye-{s}-closure', M.N) for s in ('left', 'right'))      # the first blink
Q = pickle.load(open(f'{IN}/heads.pkl', 'rb'))
for sx in 'mf':
    h = Q[sx]; P = Q['h_m1' if sx == 'm' else 'h_f1']['P']; T = tris(h['F']); L = [walk(t) for t in (T, thin(P, T, .42), thin(P, T, .14))]; no, mm = order(L[:1], len(P)); h['no'] = no; wi, ww = weights(h['w'][no]); col = lambda a: rows(a[no].reshape(len(no), -1) * 255, 'u1'); J['heads'][sx] = dict(n=len(P), idx=[tri(mm[t]) for t in L], canon=D16(h['canon'][no]), stare=rows(h['stare'][no] / .05 * 32767, 'i2', 3), shut=rows(SHUT[h['us']][no] / .05 * 32767, 'i2', 3), wi=rows(wi, 'u1'), ww=rows(ww, 'u1'), lip=col(h['lip']), ear=col(h['ear'])); print('head', sx, len(P), len(T))
for k, h in Q.items():
    if k[:2] != 'h_': continue
    H = h['hair']; no = Q[h['sex']]['no']; u1 = lambda a: rows(np.asarray(a).reshape(len(a), -1) * 255, 'u1'); T = tris(H['SF']); e = np.array([np.concatenate([(c + v) / 2, [r]]) for c, r, v in h['eyes']]); rim = np.min([np.abs(np.linalg.norm(h['P'] - q[:3], axis=1) - q[3]) for q in e], 0); q = dict(sex=h['sex'], pos=P16(h['P'][no]), ao=u1(h['ao'][no]), rim=u1(np.clip(1 - rim / .0035, 0, 1)[no]), eyes=np.round(e, 5).tolist())
    T = walk(thin(H['SP'], T, min(1, 2400 / len(T)))); us = order([T], len(H['SP']))[0][:len(np.unique(T))]; mm = -np.ones(len(H['SP']), int); mm[us] = np.arange(len(us)); T = mm[T]; SP = H['SP'][us]; ti = [T, walk(thin(SP, T, min(1, 700 / len(T))))]; q['shell'] = dict(n=len(SP), pos=P16(SP), info=u1(H['SI'][us]), w=u1(H['SW'][us, 0]), idx=[tri(t) for t in ti])
    if len(H['P']): C = np.stack([H['F'][:, [0, 1, 2]], H['F'][:, [0, 2, 3]]], 1).reshape(-1, 3); no, mm = order([C], len(H['P'])); q['cards'] = dict(n=len(H['P']), pos=P16(H['P'][no], 2), nor=N8(H['N'][no]), uv=rows(H['U'][no] * 65535, 'u2', 4), info=u1(H['I'][no]), w=u1(H['W'][no, 0]), idx=tri(mm[C]))
    J['hair'][k[2:]] = q; print(k, 'cards', len(H['F']) * 2 if len(H['P']) else 0, 'shell', [len(t) for t in ti])
z = gzip.compress(bytes(buf), 9); open(f'{TO}/eyes-people.bin', 'wb').write(z); json.dump(J, open(f'{TO}/eyes-people.json', 'w'), separators=(',', ':')); print('raw', len(buf), 'packed', len(z))
