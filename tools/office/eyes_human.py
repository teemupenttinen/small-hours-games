# Human bodies for eyes-bodies.py, made from the MakeHuman base mesh and its shape targets (both released as CC0, see the header of base.obj), as they lie on this computer inside Blender's MPFB add-on, or in MPFB=<its data folder>.
# Only numbers are read: which vertices there are and how far each target moves them. Metres, y up, facing +z, feet on y = 0.
import os, gzip, json, glob, numpy as np
D = os.environ.get('MPFB') or (glob.glob(os.path.expanduser('~/Library/Application Support/Blender/*/extensions/*/mpfb/data')) + [''])[0]
def base():
    V, F, g, G = [], [], '', []
    for l in open(D + '/3dobjs/base.obj'):
        q = l.split()
        if not q: continue
        if q[0] == 'v': V.append([float(a) for a in q[1:4]])
        elif q[0] == 'g': g = q[1]
        elif q[0] == 'f': F.append([int(a.split('/')[0]) - 1 for a in q[1:5]]); G.append(g)
    return np.array(V), F, G
def target(name, n):
    T = np.zeros((n, 3)); f = f'{D}/targets/{name}.target.gz'
    for l in gzip.open(f, 'rt'):
        q = l.split()
        if len(q) == 4 and q[0][0] != '#': T[int(q[0])] = [float(a) for a in q[1:]]
    return T
_c = {}
def T(name, n):
    if name not in _c: _c[name] = target(name, n)
    return _c[name]
V0, F0, G0 = base(); N = len(V0); GROUPS = {}
for f, g in zip(F0, G0): GROUPS.setdefault(g, []).append(f)
JOINT = {g[6:]: np.unique(np.array(f)) for g, f in GROUPS.items() if g.startswith('joint-')}
BODY = np.array([f for f in GROUPS['body']]); EYE = {s: np.array(GROUPS['helper-%s-eye' % s]) for s in 'lr'}; HAIR = np.array(GROUPS['helper-hair']); LASH = np.array(sum((GROUPS[f'helper-{s}-eyelashes-{i}'] for s in 'lr' for i in (1, 2)), []))
# sex 'male' | 'female', old 0..1, weight 0..1 (.5 average), race {name: share}, more: {target: amount}
def person(sex, old=0., muscle=.5, weight=.5, race=dict(caucasian=1.), more={}):
    P = V0.copy(); ages = [('young', 1 - old), ('old', old)]; two = lambda v, a, b, c: [(a, 1 - 2 * v), (b, 2 * v)] if v < .5 else [(b, 2 - 2 * v), (c, 2 * v - 1)]
    for a, k in ages:
        for r, w in race.items(): P += T(f'macrodetails/{r}-{sex}-{a}', N) * k * w
        for m, u in two(muscle, 'minmuscle', 'averagemuscle', 'maxmuscle'):
            for q, w in two(weight, 'minweight', 'averageweight', 'maxweight'):
                if k * u * w > 1e-6: P += T(f'macrodetails/universal-{sex}-{a}-{m}-{q}', N) * k * u * w
    for t, k in more.items():
        for s in ('lr' if '*' in t else ' '): P += T(t.replace('*', s).replace('LEFT', 'left' if s == 'l' else 'right'), N) * k
    P *= .1; P[:, 1] -= P[GROUPS_FEET][:, 1].min(); return P
GROUPS_FEET = np.unique(BODY)
def joint(P, n): return P[JOINT[n]].mean(0)
WEIGHTS = json.load(open(D + '/rigs/standard/weights.game_engine.json'))['weights']
