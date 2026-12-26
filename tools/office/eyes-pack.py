# Packs what eyes-bodies.py made into assets/office/eyes-people.json and .bin (gzip): thinned meshes in three sizes that share their vertices, small numbers.
#   blender -b -P tools/office/eyes-pack.py -- INDIR assets/office
import bpy, os, sys, json, gzip, pickle, math, numpy as np
from mathutils.kdtree import KDTree
IN, TO = sys.argv[sys.argv.index('--') + 1:][:2]; norm = lambda v: v / np.maximum(1e-9, np.linalg.norm(v, axis=-1, keepdims=True)); tris = lambda F: np.concatenate([F[:, [0, 1, 2]], F[:, [0, 2, 3]]]) if F.shape[1] == 4 else F
buf = bytearray(); J = dict(types={}, heads={}, hair={}, sex={})
def put(a, t):
    a = np.asarray(a); a = np.clip(np.round(a), *((0, 255) if t == 'u1' else (0, 65535) if t == 'u2' else (-127, 127) if t == 'i1' else (-32767, 32767) if t == 'i2' else (0, 2**32 - 1))).astype('<' + t)
    while len(buf) % 4: buf.append(0)
    o = len(buf); buf.extend(a.tobytes()); return [o, int(a.size), t]
P16 = lambda p: put((p + 1.0) / 3.0 * 65535, 'u2'); D16 = lambda p: put(p / .5 * 32767, 'i2'); N8 = lambda n: put(n * 127, 'i1')      # places -1..2 m, differences +-.5 m
def thin(P, T, ratio):   # fewer triangles, standing on some of the old points
    if ratio >= 1: return T
    bpy.ops.wm.read_factory_settings(use_empty=True); me = bpy.data.meshes.new('a'); me.from_pydata(P.tolist(), [], T.tolist()); ob = bpy.data.objects.new('a', me); bpy.context.collection.objects.link(ob); m = ob.modifiers.new('d', 'DECIMATE'); m.ratio = ratio; m.use_collapse_triangulate = True
    e = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).data; kd = KDTree(len(P)); used = np.unique(T); [kd.insert(P[i], int(i)) for i in used]; kd.balance(); mp = np.array([kd.find(v.co)[1] for v in e.vertices]); F = mp[np.array([p.vertices[:] for p in e.polygons])]
    F = F[(F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2])]; return F
def back(M, W, p, n):   # out of a pose again
    names = list(M); R = np.einsum('vb,bij->vij', W, np.stack([M[k][0] for k in names])); t = W @ np.stack([M[k][1] for k in names]); I = np.linalg.inv(R); return np.einsum('vij,vj->vi', I, p - t), norm(np.einsum('vji,vj->vi', R, n))
def weights(W, k=4): i = np.argsort(-W, 1)[:, :k]; w = np.take_along_axis(W, i, 1); w = w / w.sum(1, keepdims=True); q = np.round(w * 255).astype(int); q[:, 0] += 255 - q.sum(1); return i, q
RATIO = dict(trousers=(.46, .15, .055), shirt=(.62, .17, .06), jacket=(.52, .16, .06), knit=(.55, .16, .06), front=(.5, .2, .1), shoe=(.5, .2, .07), hands=(1, .45, .12), collar=(1, 1, .3), collar2=(1, 1, .3), belt=(1, .5, 0), lapel=(1, .7, .3), tie=(1, .6, .3), band=(1, .5, .2), cuff=(1, .5, .2), lanyard=(1, .5, 0), pass_=(1, 1, 0), flap=(1, .5, 0), button=(1, 0, 0), buckle=(1, 0, 0), clip=(1, 0, 0), placket=(1, 0, 0))
for name in ('shirt', 'suit', 'knit'):
    S = pickle.load(open(f'{IN}/{name}.pkl', 'rb')); n0 = 0; P0, P1, N0, N1, UV, W, I = [[] for _ in range(7)]; L = {}
    for p in S['parts']:
        r = RATIO.get(p['name'] + ('_' if p['name'] == 'pass' else ''), (1, 1, 1)); T = tris(p['F']); a0, m0 = back(S['mats']['stand'], p['w'], p['stand'], p['n_stand']); a1, m1 = back(S['mats']['seat'], p['w'], p['seat'], p['n_seat'])
        t0 = thin(p['stand'], T, r[0]); us = np.unique(t0); mm = -np.ones(len(a0), int); mm[us] = np.arange(len(us)); t0 = mm[t0]; st = p['stand'][us]; ls = [t0] + [thin(st, t0, q / r[0]) if q else np.zeros((0, 3), int) for q in r[1:]]
        for a, b in ((P0, a0), (P1, a1), (N0, m0), (N1, m1), (UV, p['uv']), (W, p['w'])): a.append(b[us])
        i = np.zeros((len(us), 4)); i[:, 0] = p['ao_stand'][us] * 255; i[:, 1] = p['ao_seat'][us] * 255; i[:, 2] = p['mt'] * 16; I.append(i); g = L.setdefault(p['name'], [[], [], []]); [g[k].append(ls[k] + n0) for k in range(3)]; n0 += len(us)
    P0, P1, N0, N1, UV, W, I = [np.concatenate(a) for a in (P0, P1, N0, N1, UV, W, I)]; wi, ww = weights(W)
    J['types'][name] = dict(n=n0, pos=P16(P0), sit=D16(P1 - P0), nor=N8(N0), nors=N8(N1), uv=put(UV / 16 * 32767, 'i2'), info=put(I, 'u1'), wi=put(wi, 'u1'), ww=put(ww, 'u1'), parts={k: [put(np.concatenate(q), 'u2') for q in v] for k, v in L.items()})
    J['sex']['f' if name == 'knit' else 'm'] = dict(bones=[[n, p, list(np.round(r, 5))] for n, p, r in S['bones']], pose={k: dict(hips=list(np.round(v['hips'], 5)), rot={n: list(np.round(m.ravel(), 5)) for n, m in v['rot'].items()}) for k, v in S['pose'].items()})
    print(name, n0, {k: [sum(len(f) for f in q) for q in v] for k, v in L.items()}, [sum(sum(len(f) for f in v[k]) for v in L.values()) for k in range(3)])
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import eyes_human as M
SHUT = .1 * sum(M.T(f'expression/units/caucasian/eye-{s}-closure', M.N) for s in ('left', 'right'))      # the first blink
Q = pickle.load(open(f'{IN}/heads.pkl', 'rb'))
for sx in 'mf':
    h = Q[sx]; P = Q['h_m1' if sx == 'm' else 'h_f1']['P']; T = tris(h['F']); wi, ww = weights(h['w']); J['heads'][sx] = dict(n=len(P), idx=[put(t, 'u2') for t in (T, thin(P, T, .42), thin(P, T, .14))], canon=D16(h['canon']), stare=put(h['stare'] / .05 * 32767, 'i2'), shut=put(SHUT[h['us']] / .05 * 32767, 'i2'), wi=put(wi, 'u1'), ww=put(ww, 'u1'), lip=put(h['lip'] * 255, 'u1'), ear=put(h['ear'] * 255, 'u1')); print('head', sx, len(P), len(T))
for k, h in Q.items():
    if k[:2] != 'h_': continue
    H = h['hair']; T = tris(H['SF']); e = np.array([np.concatenate([(c + v) / 2, [r]]) for c, r, v in h['eyes']]); rim = np.min([np.abs(np.linalg.norm(h['P'] - q[:3], axis=1) - q[3]) for q in e], 0); q = dict(sex=h['sex'], pos=P16(h['P']), ao=put(h['ao'] * 255, 'u1'), rim=put(np.clip(1 - rim / .0035, 0, 1) * 255, 'u1'), eyes=np.round(e, 5).tolist())
    T = thin(H['SP'], T, min(1, 2400 / len(T))); us = np.unique(T); mm = -np.ones(len(H['SP']), int); mm[us] = np.arange(len(us)); T = mm[T]; SP = H['SP'][us]; ti = [T, thin(SP, T, min(1, 700 / len(T)))]; q['shell'] = dict(n=len(SP), pos=P16(SP), info=put(H['SI'][us] * 255, 'u1'), w=put(H['SW'][us, 0] * 255, 'u1'), idx=[put(t, 'u2') for t in ti])
    if len(H['P']): q['cards'] = dict(n=len(H['P']), pos=P16(H['P']), nor=N8(H['N']), uv=put(H['U'] * 65535, 'u2'), info=put(H['I'] * 255, 'u1'), w=put(H['W'][:, 0] * 255, 'u1'), idx=put(tris(H['F']), 'u2'))
    J['hair'][k[2:]] = q; print(k, 'cards', len(H['F']) * 2 if len(H['P']) else 0, 'shell', [len(t) for t in ti])
z = gzip.compress(bytes(buf), 9); open(f'{TO}/eyes-people.bin', 'wb').write(z); json.dump(J, open(f'{TO}/eyes-people.json', 'w'), separators=(',', ':')); print('raw', len(buf), 'packed', len(z))
