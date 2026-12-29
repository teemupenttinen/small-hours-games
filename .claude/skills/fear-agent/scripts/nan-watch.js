// For the page of Exit Interview, given to night.mjs as PRE. After every step it looks at each light, lamp, picture effect and the camera for a value that is not a number.
// One such light makes the whole picture white. What it finds is in NANS (at most 5): ask for it with POST=NANS. An empty list is good.
(() => {
  const lights = [], ok = v => v === undefined || Number.isFinite(v), step = G.step, note = (...a) => { if (NANS.length < 5) NANS.push([...a, 'at ' + (window.B?.t ?? G.t).toFixed(1), G.director?.fear?.name, G.director?.fear?.state]); };
  window.NANS = []; G.scene.traverse(o => { if (o.isLight) lights.push(o); });
  G.step = function () {
    const r = step.apply(this, arguments), c = G.camera;
    for (const l of lights) { const p = l.position, t = l.target?.position; if (![p.x, p.y, p.z, l.intensity, l.distance, l.angle, t?.x, t?.y, t?.z].every(ok)) note(l.type); }
    for (const l of G.world.lamps || []) if (![l.power, l.goal, l.k].every(ok)) note('lamp', l.zone);
    for (const k in G.fx) if (typeof G.fx[k] === 'number' && !ok(G.fx[k])) note('fx', k);
    if (c && ![c.position.x, c.position.y, c.position.z, c.quaternion.x].every(ok)) note('camera'); return r;
  };
})()
