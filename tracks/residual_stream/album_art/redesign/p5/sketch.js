// residual stream · live p5 sketch · movement registry
// album order: i (hatch) -> i→ii -> ii (free) -> ii→iii -> iii (aligned) -> iv/v/vi (slots)
// transitions keep one topology and lerp between two embeddings; i→ii resamples a
// hatch field into the free tangle. expose window.AlignmentTree.

const SEED_DEFAULT = 7;
const W = 1000, H = 800;
let seed = SEED_DEFAULT;
let movement = 'i-expect';
let prims = [];
let tParam = 0;
let animMode = 'rot';
let animSpeed = 0.3;
let animAmount = 0.3;
let tintMode = 'off';
let inkMode = 'off';
let lenMode = 'off';
let lenShape = 1;
let lenAmount = 0.3;
let lenWave = 'sine';
let inkWave = 'sine';
let inkAmount = 0.3;
let driftOn = false;
let hueA = 210, hueB = 20;
let seq = null;
let seqActive = false;
let transPlaying = true;
let camOn = false;
let cur3 = null;
let morphSegs = [];
let morphNorm = [];
let itoII = { src: [], tgt: [] };
let trackMorph = null;
let trackAnim = false;
let journeyQueue = [];
let journeyIdx = 0;
let journeyT = 0;
let journeyActive = false;
let fadeOld = [];
let fadeNew = [];
let fadeT = 0;
let fadeActive = false;

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const AX = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
const rotY = (p, t) => [p[0] * Math.cos(t) - p[2] * Math.sin(t), p[1], p[0] * Math.sin(t) + p[2] * Math.cos(t)];
const rotX = (p, t) => [p[0], p[1] * Math.cos(t) - p[2] * Math.sin(t), p[1] * Math.sin(t) + p[2] * Math.cos(t)];
const CAM3 = { yaw: 0.2, pitch: 0.15, f: 900, dist: 200 };

function project(p, cam = CAM3) {
  const cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw);
  const cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
  const x1 = p[0] * cy - p[2] * sy, z1 = p[0] * sy + p[2] * cy;
  const y1 = p[1] * cp - z1 * sp, z2 = p[1] * sp + z1 * cp;
  const d = cam.f / (cam.f + z2 + cam.dist);
  return [x1 * d, -y1 * d];
}

function fit3(segs, cam, w, h, pad) {
  const pts = [];
  segs.forEach((s) => { pts.push(project(s.a, cam), project(s.b, cam)); });
  let minx = 1e9, maxx = -1e9, miny = 1e9, maxy = -1e9;
  pts.forEach(([x, y]) => { minx = Math.min(minx, x); maxx = Math.max(maxx, x); miny = Math.min(miny, y); maxy = Math.max(maxy, y); });
  const s = Math.min((w - 2 * pad) / (maxx - minx), (h - 2 * pad) / (maxy - miny));
  const ox = pad + (w - 2 * pad - (maxx - minx) * s) / 2 - minx * s;
  const oy = pad + (h - 2 * pad - (maxy - miny) * s) / 2 - miny * s;
  return segs.map((sg) => {
    const a = project(sg.a, cam), b = project(sg.b, cam);
    return { a: [ox + a[0] * s, oy + a[1] * s], b: [ox + b[0] * s, oy + b[1] * s], dash: !!sg.dash };
  });
}

// ---- i · initialization : activation hatch ----
// one FULL lattice (no holes) with a uniform stroke length; base / expect /
// wrong differ ONLY in per-element rotation, so morphing between them keeps
// every element in its spot and just rotates it — a soft animation — while a
// noise field applied gradually surfaces superpatterns:
//   base  i = uniform rotation (the pristine field)
//   expect = gradual noise-field rotation (superpatterns emerge)
//   wrong  = expect + a resonant filter (ringing + clipping + aliasing) = chaos
const HATCH_INIT = { step: 10 };
const HATCH_CLEAN = { step: 10, rot: 'noise' };
const HATCH_WRONG = { step: 10, rot: 'noise', ring: 0.9, clip: true, alias: true };

// smooth 2D value noise in [0,1]; the gradual rotation field behind expect/wrong.
function noiseField(sd, cell) {
  const rng = mulberry32(sd);
  const cache = new Map();
  const val = (ix, iy) => {
    const k = ix + ',' + iy;
    let v = cache.get(k);
    if (v === undefined) { v = rng(); cache.set(k, v); }
    return v;
  };
  const sm = (t) => t * t * (3 - 2 * t);
  return (x, y) => {
    const gx = x / cell, gy = y / cell;
    const ix = Math.floor(gx), iy = Math.floor(gy);
    const fx = sm(gx - ix), fy = sm(gy - iy);
    const a = val(ix, iy), b = val(ix + 1, iy), c = val(ix, iy + 1), d = val(ix + 1, iy + 1);
    const top = a + (b - a) * fx, bot = c + (d - c) * fx;
    return top + (bot - top) * fy;
  };
}

function hatch(sd, o = HATCH_CLEAN) {
  const rng = mulberry32(sd);
  const bumps = [];
  for (let i = 0; i < 5; i++) bumps.push({ x: rng() * W, y: rng() * H, s: 120 + rng() * 180, w: rng() * 2 - 1 });
  const ringF = (x, y) => {
    let r = 0;
    for (const b of bumps) { const d2 = ((x - b.x) ** 2 + (y - b.y) ** 2) / (b.s * b.s); r += Math.sin(Math.sqrt(d2) * 9) * Math.exp(-d2); }
    return r;
  };
  const rot = o.rot === 'noise' ? noiseField(sd ^ 0x9e3779b9, 240) : null;
  const out = [];
  const step = o.step;
  const OS = 140; // overscan: exceeds the square letterbox offset ((W-H)/2=100) so the field fills the whole square, never showing white
  const len = step * 0.7; // uniform: only rotation varies across the i family
  for (let y = -OS; y < H + OS; y += step)
    for (let x = -OS; x < W + OS; x += step) {
      let ang = 0;
      if (rot) {
        ang = (rot(x, y) - 0.5) * 2.4;
        if (o.ring) ang += o.ring * ringF(x, y);
        if (o.clip) ang = Math.max(-2.4, Math.min(2.4, ang));
        if (o.alias) ang = Math.round(ang / (Math.PI / 6)) * (Math.PI / 6);
      }
      const dx = Math.cos(ang) * len / 2, dy = Math.sin(ang) * len / 2;
      out.push({ a: [x - dx, y - dy], b: [x + dx, y + dy], dash: false });
    }
  return out;
}

// ---- ii · training : free-direction tangle ----
function treeFreeII(sd) {
  const rng = mulberry32(sd);
  const out = [];
  const unit = () => {
    const v = [rng() * 2 - 1, rng() * 2 - 1, rng() * 2 - 1];
    const m = Math.hypot(v[0], v[1], v[2]) || 1;
    return [v[0] / m, v[1] / m, v[2] / m];
  };
  const grow = (p, dir, len, energy) => {
    const q = [p[0] + dir[0] * len, p[1] + dir[1] * len, p[2] + dir[2] * len];
    out.push({ a: p, b: q, dash: false });
    if (energy <= 0) return;
    const roll = rng();
    let n = 0;
    if (roll < 0.1) n = 0; else if (roll < 0.4) n = 1; else if (roll < 0.7) n = 2; else if (roll < 0.9) n = 3; else n = 4;
    for (let k = 0; k < n; k++) {
      const j = [(rng() * 2 - 1) * 0.6, (rng() * 2 - 1) * 0.6, (rng() * 2 - 1) * 0.6];
      let nd = [dir[0] + j[0], dir[1] + j[1], dir[2] + j[2]];
      const m = Math.hypot(nd[0], nd[1], nd[2]) || 1;
      nd = [nd[0] / m, nd[1] / m, nd[2] / m];
      const nl = Math.max(8, len * (0.65 + rng() * 0.3));
      const ne = energy - (1 + Math.floor(rng() * 2));
      grow(q, nd, nl, ne);
    }
  };
  for (let i = 0; i < 6; i++) grow([0, 0, 0], unit(), 70, 10);
  return out;
}

// ---- iii · alignment : orthogonal stochastic tree ----
function treeIII(sd) {
  const rng = mulberry32(sd);
  const o = { len: 90, energy: 12, skew: 0.4, skewPrimary: 2, gapPrimary: 1 };
  const out = [];
  const skewPt = (p) => rotX(rotY(p, o.skew), o.skew * 0.6);
  [0, 1, 2].forEach((pi) => {
    const sk = pi === o.skewPrimary, dash = pi === o.gapPrimary;
    const base = o.len * (1 + (rng() * 2 - 1) * 0.35);
    const rec = (p, d, l, energy) => {
      const q = [p[0] + d[0] * l, p[1] + d[1] * l, p[2] + d[2] * l];
      const a = sk ? skewPt(p) : p, b = sk ? skewPt(q) : q;
      out.push({ a, b, dash });
      if (energy <= 0) return;
      const roll = rng();
      let n = 0;
      if (roll < 0.08) n = 0; else if (roll < 0.33) n = 1; else if (roll < 0.63) n = 2; else if (roll < 0.85) n = 3; else n = 4;
      for (let k = 0; k < n; k++) {
        const ax = AX[Math.floor(rng() * 3)];
        const nl = Math.max(10, l * (0.78 + (rng() * 2 - 1) * 0.12));
        const ne = energy - (1 + Math.floor(rng() * 2));
        rec(q, ax, nl, ne);
      }
    };
    rec([0, 0, 0], AX[pi], base, o.energy);
  });
  return out;
}

// ---- ii → iii transition : one topology, two embeddings ----
function buildMorph(sd) {
  const rng = mulberry32(sd);
  const segs = [];
  const fdir = (d) => {
    const j = [(rng() * 2 - 1) * 0.7, (rng() * 2 - 1) * 0.7];
    const v = [d[0] + j[0], d[1] + j[1]];
    const m = Math.hypot(v[0], v[1]) || 1;
    return [v[0] / m, v[1] / m, 0];
  };
  const rec = (pA, pF, dF, len, energy) => {
    if (energy <= 0) return;
    const roll = rng();
    let n = 0;
    if (roll < 0.08) n = 0; else if (roll < 0.33) n = 1; else if (roll < 0.63) n = 2; else if (roll < 0.85) n = 3; else n = 4;
    for (let k = 0; k < n; k++) {
      const ax = AX[Math.floor(rng() * 3)];
      const fd = fdir(dF);
      const nl = Math.max(10, len * (0.78 + (rng() * 2 - 1) * 0.12));
      const ne = energy - (1 + Math.floor(rng() * 2));
      const cA = [pA[0] + ax[0] * nl, pA[1] + ax[1] * nl, pA[2] + ax[2] * nl];
      const cF = [pF[0] + fd[0] * nl, pF[1] + fd[1] * nl, 0];
      segs.push({ fa: pF, fb: cF, aa: pA, ab: cA, dash: false });
      rec(cA, cF, fd, nl, ne);
    }
  };
  [0, 1, 2].forEach((pi) => {
    const base = 90 * (1 + (rng() * 2 - 1) * 0.35);
    rec([0, 0, 0], [0, 0, 0], [Math.cos(pi * 2.1), Math.sin(pi * 2.1), 0], base, 12);
  });
  return segs;
}

function prepMorph(segs) {
  const bb = (pts) => {
    let minx = 1e9, maxx = -1e9, miny = 1e9, maxy = -1e9;
    pts.forEach(([x, y]) => { minx = Math.min(minx, x); maxx = Math.max(maxx, x); miny = Math.min(miny, y); maxy = Math.max(maxy, y); });
    return { minx, maxx, miny, maxy };
  };
  const flatPts = [], alPts = [];
  segs.forEach((s) => { flatPts.push(project(s.fa), project(s.fb)); alPts.push(project(s.aa), project(s.ab)); });
  const bf = bb(flatPts), ba = bb(alPts);
  const nf = (p, b) => [(p[0] - b.minx) / ((b.maxx - b.minx) || 1), (p[1] - b.miny) / ((b.maxy - b.miny) || 1)];
  return segs.map((s) => ({
    nfA: nf(project(s.fa), bf), nfB: nf(project(s.fb), bf),
    naA: nf(project(s.aa), ba), naB: nf(project(s.ab), ba),
  }));
}

function morphIII(t) {
  const pad = 60;
  const M = (n) => [pad + n[0] * (W - 2 * pad), pad + n[1] * (H - 2 * pad)];
  const L = (a, b) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  return morphNorm.map((s) => ({ a: M(L(s.nfA, s.naA)), b: M(L(s.nfB, s.naB)), dash: false }));
}

// ---- i → ii transition : hatch field resampled into the free tangle ----
function resample(arr, N) {
  const n = arr.length;
  const out = [];
  for (let i = 0; i < N; i++) out.push(arr[Math.floor((i / N) * n) % n]);
  return out;
}

function buildItoII(sd) {
  return {
    src: resample(hatch(sd, HATCH_CLEAN), 1200),
    tgt: resample(fit3(treeFreeII(sd), CAM3, W, H, 60), 1200),
  };
}

function morphItoII(t) {
  return itoII.src.map((s, i) => {
    const g = itoII.tgt[i];
    return {
      a: [s.a[0] + (g.a[0] - s.a[0]) * t, s.a[1] + (g.a[1] - s.a[1]) * t],
      b: [s.b[0] + (g.b[0] - s.b[0]) * t, s.b[1] + (g.b[1] - s.b[1]) * t],
      dash: false,
    };
  });
}

function morphTrack(t) {
  return trackMorph.a.map((s, i) => {
    const g = trackMorph.b[i];
    return {
      a: [s.a[0] + (g.a[0] - s.a[0]) * t, s.a[1] + (g.a[1] - s.a[1]) * t],
      b: [s.b[0] + (g.b[0] - s.b[0]) * t, s.b[1] + (g.b[1] - s.b[1]) * t],
      dash: false,
    };
  });
}

// static prim list for a phase (transitions represent their arrival target),
// resampled to a common count so any two phases can be lerped.
const JN = 1200;
function staticPrims(key) {
  const e = MOVEMENTS[key];
  if (!e || e.stub) return [];
  if (key === 'i-ii') return resample(fit3(treeFreeII(seed), CAM3, W, H, 60), JN);
  if (key === 'ii-iii') return resample(fit3(treeIII(seed), CAM3, W, H, 60), JN);
  return e.build(seed); // full density: never thin a dense field for the journey
}

function lerpList(A, B, t) {
  if (A.length !== B.length) B = resample(B, A.length); // equalise only when counts differ
  return A.map((s, i) => {
    const g = B[i];
    return {
      a: [s.a[0] + (g.a[0] - s.a[0]) * t, s.a[1] + (g.a[1] - s.a[1]) * t],
      b: [s.b[0] + (g.b[0] - s.b[0]) * t, s.b[1] + (g.b[1] - s.b[1]) * t],
      dash: false,
    };
  });
}

// move to a target phase, animating through every intermediate phase in order.
function navigate(target) {
  const m = MOVEMENTS[target];
  const cur = MOVEMENTS[movement];
  const from = ORDER.indexOf(movement);
  const to = ORDER.indexOf(target);
  if (to < 0 || (from === to && !seqActive && !journeyActive)) return;
  movement = target;
  document.getElementById('movement').value = target;
  // NOTE: no loadAnim here — the user's animation effects (motion/tint/ink/...)
  // persist across navigation; only the field crossfades.
  if (m.morph) {
    const src = m.morph === 'i-ii' ? 'i' : 'ii';
    if (m.morph === 'i-ii') { itoII = m.build(seed); cur3 = null; }
    else { morphSegs = m.build(seed); morphNorm = prepMorph(morphSegs); cur3 = null; }
    const steps = [];
    if (cur.key !== src) steps.push({ kind: 'lerp', a: cur.build ? resample(cur.build(seed), JN) : [], b: resample(MOVEMENTS[src].build(seed), JN) });
    steps.push({ kind: 'trans' });
    seq = { steps, idx: 0, t: 0 };
    seqActive = true;
    journeyActive = false;
    transPlaying = true;
    tParam = 0;
    trackAnim = false;
  } else if (m.trackFrom) {
    // crossfade: keep the outgoing field's ambient animation running and fade the
    // new field in over it, instead of a position morph that resets it.
    fadeOld = (cur.build && !cur.morph && !cur.stub) ? cur.build(seed) : staticPrims(movement);
    fadeNew = m.build(seed);
    fadeT = 0;
    fadeActive = true;
    seqActive = false;
    journeyActive = false;
    trackAnim = false;
  } else {
    const dir = to > from ? 1 : -1;
    const queue = [];
    let k = from;
    while (k !== to) { const nk = k + dir; queue.push({ a: staticPrims(ORDER[k]), b: staticPrims(ORDER[nk]) }); k = nk; }
    if (!queue.length) return;
    journeyQueue = queue;
    journeyIdx = 0;
    journeyT = 0;
    journeyActive = true;
    seqActive = false;
    trackAnim = false;
  }
  syncTransUI();
  redraw();
}

function ambientOn() {
  return !MOVEMENTS[movement].morph && !seqActive;
}

function syncTransUI() {
  const tr = document.getElementById('trans');
  if (tr) tr.style.display = MOVEMENTS[movement].morph ? 'flex' : 'none';
  const pb = document.getElementById('play');
  if (pb) pb.textContent = transPlaying ? 'pause' : 'play';
}

// ordered album sequence. movements are selectable base views; tracks are
// indented subsections that animate in from their movement base (trackFrom);
// transitions are greyed and are a phase you move to on command.
const ENTRIES = [
  { key: 'i', label: 'i · initialization', anim: { mode: 'rot', speed: 30, amount: 10 }, build: (sd) => hatch(sd, HATCH_INIT) },
  { key: 'i-expect', label: 'expect experiment', indent: 1, trackFrom: 'i', anim: { mode: 'rot', speed: 30, amount: 10 }, build: (sd) => hatch(sd, HATCH_CLEAN) },
  { key: 'i-wrong', label: 'wrong preset', indent: 1, trackFrom: 'i', anim: { mode: 'chaos', speed: 50, amount: 15 }, build: (sd) => hatch(sd, HATCH_WRONG) },
  { key: 'i-ii', label: 'i → ii', grey: 1, morph: 'i-ii', anim: { mode: 'rot', speed: 20, amount: 5 }, build: (sd) => buildItoII(sd) },
  { key: 'ii', label: 'ii · training', anim: { mode: 'xy', speed: 30, amount: 30 }, build: (sd) => fit3(treeFreeII(sd), CAM3, W, H, 60), build3: (sd) => treeFreeII(sd) },
  { key: 'ii-iii', label: 'ii → iii', grey: 1, morph: 'iii', anim: { mode: 'rot', speed: 20, amount: 5 }, build: (sd) => buildMorph(sd) },
  { key: 'iii', label: 'iii · alignment', anim: { mode: 'scale', speed: 40, amount: 15 }, build: (sd) => fit3(treeIII(sd), CAM3, W, H, 60), build3: (sd) => treeIII(sd) },
  { key: 'iv', label: 'iv · deployment', stub: true },
  { key: 'v', label: 'v · termination', stub: true },
  { key: 'vi', label: 'vi · epoch', stub: true },
];

const ORDER = ENTRIES.map((e) => e.key);
const MOVEMENTS = Object.fromEntries(ENTRIES.map((e) => [e.key, e]));

function transitionList() {
  const m = MOVEMENTS[movement];
  if (m.morph === 'i-ii') return morphItoII(tParam);
  if (m.morph === 'iii') return morphIII(tParam);
  return [];
}

function currentList() {
  if (seqActive && seq) {
    const st = seq.steps[seq.idx];
    if (st.kind === 'lerp') return lerpList(st.a, st.b, seq.t);
    return transitionList();
  }
  const m = MOVEMENTS[movement];
  if (m.stub) return null;
  if (m.trackFrom && trackAnim && trackMorph) return morphTrack(tParam);
  if (m.morph) return transitionList();
  return prims;
}

function regen(sd, rest) {
  seed = sd;
  const m = MOVEMENTS[movement];
  cur3 = m.build3 ? m.build3(seed) : null;
  trackAnim = false;
  if (m.trackFrom) {
    // full same-length lists so index i is the same lattice cell: the morph
    // only rotates each element in place (soft), never swaps positions.
    trackMorph = { a: MOVEMENTS[m.trackFrom].build(seed), b: m.build(seed) };
    tParam = rest ? 1 : 0;
    trackAnim = !rest;
    prims = m.build(seed);
  } else if (m.morph === 'iii') { morphSegs = m.build(seed); morphNorm = prepMorph(morphSegs); if (rest) tParam = 1; prims = []; }
  else if (m.morph === 'i-ii') { itoII = m.build(seed); if (rest) tParam = 1; prims = []; }
  else { prims = m.stub ? [] : m.build(seed); }
  redraw();
  const out = document.getElementById('seedout');
  if (out) out.textContent = seed;
  const inp = document.getElementById('seed');
  if (inp && document.activeElement !== inp) inp.value = seed;
  syncTransUI();
  persist();
}

function saveSVG() {
  const list = currentList();
  if (!list) return;
  let body = '';
  list.forEach((p) => {
    if (p.dot) { body += `<circle cx="${p.dot[0].toFixed(1)}" cy="${p.dot[1].toFixed(1)}" r="2.5" fill="#000"/>`; return; }
    body += `<line x1="${p.a[0].toFixed(1)}" y1="${p.a[1].toFixed(1)}" x2="${p.b[0].toFixed(1)}" y2="${p.b[1].toFixed(1)}" stroke="#000" stroke-width="1"${p.dash ? ' stroke-dasharray="4 6"' : ''}/>`;
  });
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" data-seed="${seed}" data-movement="${movement}"><!-- residual stream · ${MOVEMENTS[movement].label} · seed ${seed} -->\n<rect width="${W}" height="${H}" fill="#fff"/>\n${body}\n</svg>`;
  const blob = new Blob([svg], { type: 'image/svg+xml' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${movement}-seed-${seed}.svg`;
  a.click();
  URL.revokeObjectURL(a.href);
}

function goto(idx) {
  navigate(ORDER[(idx + ORDER.length) % ORDER.length]);
}

// keep the control frame exactly as wide as the square canvas. p5 writes inline
// width/height on the canvas, so set them (with priority) to a square that fits
// the viewport, and size the frame to the same square.
function layout() {
  const cv = document.querySelector('#canvas-host canvas');
  const frame = document.getElementById('frame');
  if (!cv || !frame) return;
  const S = Math.max(300, Math.min(window.innerWidth - 32, window.innerHeight * 0.72));
  cv.style.setProperty('width', S + 'px', 'important');
  cv.style.setProperty('height', S + 'px', 'important');
  frame.style.width = S + 'px';
}

function setup() {
  const c = createCanvas(W, W); // square window; the 1000x800 art is letterboxed inside
  c.parent(document.getElementById('canvas-host'));
  stroke(0); strokeWeight(1); noFill();
  const sel = document.getElementById('movement');
  ENTRIES.forEach((e) => {
    const o = document.createElement('option');
    o.value = e.key;
    o.textContent = (e.indent ? '    ' : '') + e.label;
    if (e.grey) o.style.color = '#999';
    sel.appendChild(o);
  });
  sel.value = movement;
  sel.onchange = () => navigate(sel.value);
  document.getElementById('prev').onclick = () => goto(ORDER.indexOf(movement) - 1);
  document.getElementById('next').onclick = () => goto(ORDER.indexOf(movement) + 1);
  document.getElementById('regen').onclick = () => regen(Math.floor(Math.random() * 1e9));
  document.getElementById('apply').onclick = () => regen(parseInt(document.getElementById('seed').value, 10) || 0);
  document.getElementById('save').onclick = saveSVG;
  document.getElementById('savejson').onclick = saveConfig;
  const syncAnim = () => { applyAnimFromDOM(); persist(); };
  ['amode', 'tint', 'ink', 'iwave', 'iamt', 'len', 'lwave', 'lshape', 'lamt', 'aspeed', 'aamount', 'huea', 'hueb'].forEach((id) => {
    const el = document.getElementById(id);
    if (el) { el.onchange = syncAnim; el.oninput = syncAnim; }
  });
  const dr = document.getElementById('drift');
  if (dr) dr.onchange = syncAnim;
  const ensureTrans = () => {
    if (!seqActive && MOVEMENTS[movement].morph) { seq = { steps: [{ kind: 'trans' }], idx: 0 }; seqActive = true; }
  };
  const tIn = document.getElementById('t');
  if (tIn) tIn.oninput = () => { transPlaying = false; tParam = tIn.value / 100; ensureTrans(); syncTransUI(); redraw(); };
  const pb = document.getElementById('play');
  if (pb) pb.onclick = () => { if (tParam >= 1) tParam = 0; transPlaying = !transPlaying; ensureTrans(); syncTransUI(); redraw(); };
  const cb = document.getElementById('cam');
  if (cb) cb.onclick = () => {
    camOn = !camOn;
    cb.style.background = camOn ? '#000' : '#fff';
    cb.style.color = camOn ? '#fff' : '#000';
  };
  const restored = restore();
  sel.value = movement;
  if (!restored) loadAnim(movement);
  applyAnimFromDOM();
  regen(seed);
  layout();
  setTimeout(layout, 120);
  window.addEventListener('resize', () => setTimeout(layout, 60));
}

function noise1(i, t) {
  return Math.sin(i * 0.73 + t) * 0.5 + Math.sin(i * 1.31 + t * 0.53) * 0.5;
}

function loadAnim(key) {
  const a = (MOVEMENTS[key] && MOVEMENTS[key].anim) || { mode: 'rot', speed: 30, amount: 30 };
  animMode = a.mode;
  animSpeed = a.speed / 100;
  animAmount = a.amount / 100;
  const am = document.getElementById('amode');
  const as = document.getElementById('aspeed');
  const aa = document.getElementById('aamount');
  if (am) am.value = a.mode;
  if (as) as.value = a.speed;
  if (aa) aa.value = a.amount;
}

// ---- session config: localStorage autosave + json export ----
const LS_KEY = 'residual-stream-config';

function applyAnimFromDOM() {
  animMode = document.getElementById('amode').value;
  tintMode = document.getElementById('tint').value;
  inkMode = document.getElementById('ink').value;
  lenMode = document.getElementById('len').value;
  lenWave = document.getElementById('lwave').value;
  lenShape = +document.getElementById('lshape').value;
  lenAmount = document.getElementById('lamt').value / 100;
  inkWave = document.getElementById('iwave').value;
  inkAmount = document.getElementById('iamt').value / 100;
  driftOn = document.getElementById('drift').checked;
  animSpeed = document.getElementById('aspeed').value / 100;
  animAmount = document.getElementById('aamount').value / 100;
  hueA = +document.getElementById('huea').value;
  hueB = +document.getElementById('hueb').value;
  updateHueBar();
}

function updateHueBar() {
  const bar = document.getElementById('huebar');
  if (bar) bar.style.background = `linear-gradient(90deg, hsl(${hueA},80%,45%), hsl(${hueB},80%,45%))`;
}

function currentConfig() {
  return {
    v: 1,
    movement,
    seed,
    anim: {
      mode: document.getElementById('amode').value,
      tint: document.getElementById('tint').value,
      ink: document.getElementById('ink').value,
      len: document.getElementById('len').value,
      lenWave: document.getElementById('lwave').value,
      lenShape: +document.getElementById('lshape').value,
      lenAmount: +document.getElementById('lamt').value,
      inkWave: document.getElementById('iwave').value,
      inkAmount: +document.getElementById('iamt').value,
      drift: document.getElementById('drift').checked,
      speed: +document.getElementById('aspeed').value,
      amount: +document.getElementById('aamount').value,
    },
    hue: { a: hueA, b: hueB },
  };
}

function persist() {
  try { localStorage.setItem(LS_KEY, JSON.stringify(currentConfig())); } catch (e) { /* private mode */ }
}

function saveConfig() {
  persist();
  const blob = new Blob([JSON.stringify(currentConfig(), null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'residual-stream-config.json';
  a.click();
  URL.revokeObjectURL(a.href);
}

function restore() {
  try {
    const c = JSON.parse(localStorage.getItem(LS_KEY) || 'null');
    if (!c) return false;
    if (c.movement && MOVEMENTS[c.movement]) movement = c.movement;
    if (typeof c.seed === 'number') seed = c.seed;
    if (c.anim) {
      document.getElementById('amode').value = c.anim.mode;
      if (c.anim.tint) document.getElementById('tint').value = c.anim.tint;
      if (c.anim.ink) document.getElementById('ink').value = c.anim.ink;
      if (c.anim.len) document.getElementById('len').value = c.anim.len;
      if (c.anim.lenWave) document.getElementById('lwave').value = c.anim.lenWave;
      if (c.anim.lenShape) document.getElementById('lshape').value = c.anim.lenShape;
      if (typeof c.anim.lenAmount === 'number') document.getElementById('lamt').value = c.anim.lenAmount;
      if (c.anim.inkWave) document.getElementById('iwave').value = c.anim.inkWave;
      if (typeof c.anim.inkAmount === 'number') document.getElementById('iamt').value = c.anim.inkAmount;
      document.getElementById('drift').checked = !!c.anim.drift;
      document.getElementById('aspeed').value = c.anim.speed;
      document.getElementById('aamount').value = c.anim.amount;
    }
    if (c.hue) {
      document.getElementById('huea').value = c.hue.a;
      document.getElementById('hueb').value = c.hue.b;
    }
    return true;
  } catch (e) { return false; }
}

// ---- combinable ambient layers: motion (geometry) + tint (colour) + ink (width) ----
// the three are independent selectors; tint/ink read the motion-updated geometry,
// so a changing rotation also drives the colour / linewidth fields.
const rotOf = (a, b) => Math.atan2(b[1] - a[1], b[0] - a[0]);
// the field's rotations span about +/-1.4 rad; map that range across 0..1 so the
// whole gradient is used instead of the middle of the circle.
const uFromRot = (ang) => Math.max(0, Math.min(1, (ang / 1.4 + 1) / 2));
const uFromRad = (mx, my) => Math.max(0, Math.min(1, Math.hypot(mx - W / 2, my - H / 2) / (W * 0.55)));
const hueAt = (u, off = 0) => `hsl(${Math.round((hueA + (hueB - hueA) * u + off) % 360)},80%,45%)`;

// selectable waveform in [-1,1], periodic in 2π for the rotation-driven fields so
// sine/triangle/square wrap smoothly; saw jumps by design; random is a stable
// per-element value (speckle), not tied to rotation.
function waveValue(i, ang, harm, wave) {
  const p = harm * ang;
  const q = ((p / (Math.PI * 2)) % 1 + 1) % 1;
  if (wave === 'saw') return q * 2 - 1;
  if (wave === 'triangle') return 1 - 4 * Math.abs(q - 0.5);
  if (wave === 'square') return Math.sin(p) >= 0 ? 1 : -1;
  if (wave === 'random') return noise1(i, 0);
  return Math.sin(p);
}

function ambient(p, i, t) {
  const tt = t * animSpeed;
  const cx = (p.a[0] + p.b[0]) / 2, cy = (p.a[1] + p.b[1]) / 2;
  let a = p.a, b = p.b;
  const spinTo = (ang) => {
    const ca = Math.cos(ang), sa = Math.sin(ang);
    a = [cx + (p.a[0] - cx) * ca - (p.a[1] - cy) * sa, cy + (p.a[0] - cx) * sa + (p.a[1] - cy) * ca];
    b = [cx + (p.b[0] - cx) * ca - (p.b[1] - cy) * sa, cy + (p.b[0] - cx) * sa + (p.b[1] - cy) * ca];
  };
  if (animMode === 'rot') spinTo(tt * 0.3);
  else if (animMode === 'spin') spinTo(tt * (0.3 + noise1(i, 0) * 0.5));
  else if (animMode === 'chaos') spinTo(noise1(i, tt) * animAmount * 0.8);
  else if (animMode === 'xy') {
    const dx = noise1(i, tt) * animAmount * 20, dy = noise1(i + 97, tt) * animAmount * 20;
    a = [p.a[0] + dx, p.a[1] + dy]; b = [p.b[0] + dx, p.b[1] + dy];
  } else if (animMode === 'scale') {
    const s = 1 + noise1(i, tt) * animAmount * 0.3;
    a = [cx + (p.a[0] - cx) * s, cy + (p.a[1] - cy) * s]; b = [cx + (p.b[0] - cx) * s, cy + (p.b[1] - cy) * s];
  }
  // length field scales the stroke around its centre (independent of motion).
  // rotation uses a sine centred on the base size: smooth and wrap-continuous
  // (sin(shape*0) == sin(shape*2π)), so no jump at 359°→0°. radius (no wrap)
  // uses a centred linear ramp.
  if (lenMode === 'rot' || lenMode === 'radial') {
    const lx = (a[0] + b[0]) / 2, ly = (a[1] + b[1]) / 2;
    const f = lenMode === 'rot'
      ? 1 + lenAmount * waveValue(i, rotOf(a, b), lenShape, lenWave)
      : 1 + lenAmount * (uFromRad(lx, ly) - 0.5) * 2;
    a = [lx + (a[0] - lx) * f, ly + (a[1] - ly) * f];
    b = [lx + (b[0] - lx) * f, ly + (b[1] - ly) * f];
  }
  // independent tint / ink layers on the (motion-updated) geometry
  let color = null, width = null;
  const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
  const off = driftOn ? (t * 12) % 360 : 0;
  if (tintMode === 'hue') color = hueAt(uFromRot(rotOf(a, b)), off);
  else if (tintMode === 'radial') color = hueAt(uFromRad(mx, my), off);
  if (inkMode === 'rot') width = Math.max(0.25, 1 + inkAmount * waveValue(i, rotOf(a, b), 1, inkWave));
  else if (inkMode === 'radial') width = Math.max(0.25, 1 + inkAmount * (uFromRad(mx, my) - 0.5) * 2);
  return { a, b, dash: p.dash, color, width };
}

function drawList(list, animate) {
  const t = millis() / 1000;
  stroke(0); strokeWeight(1);
  list.forEach((p, i) => {
    const q = animate ? ambient(p, i, t) : p;
    if (q.dot) { fill(0); circle(q.dot[0], q.dot[1], 5); noFill(); return; }
    drawingContext.setLineDash(q.dash ? [4, 6] : []);
    drawingContext.strokeStyle = q.color || '#000';
    drawingContext.lineWidth = q.width || 1;
    line(q.a[0], q.a[1], q.b[0], q.b[1]);
  });
  drawingContext.setLineDash([]);
}

function draw() {
  background(255);
  push();
  translate(0, (W - H) / 2); // letterbox the 1000x800 art into the square window
  const m = MOVEMENTS[movement];
  if (m.stub) {
    push();
    fill(0); noStroke(); textAlign(CENTER, CENTER); textSize(12);
    text(`${m.label} — slot registered, not yet ported`, W / 2, H / 2);
    pop();
    pop();
    return;
  }
  if (fadeActive) {
    // crossfade both fields with their ambient animation still running
    fadeT = Math.min(1, fadeT + 0.02);
    drawingContext.globalAlpha = 1 - fadeT;
    drawList(fadeOld, true);
    drawingContext.globalAlpha = fadeT;
    drawList(fadeNew, true);
    drawingContext.globalAlpha = 1;
    if (fadeT >= 1) { fadeActive = false; regen(seed, true); }
    pop();
    return;
  }
  if (seqActive && seq) {
    const st = seq.steps[seq.idx];
    if (st.kind === 'lerp') {
      seq.t += 0.03;
      if (seq.t >= 1) { seq.idx++; seq.t = 0; if (seq.idx >= seq.steps.length) { seqActive = false; seq = null; } }
    } else {
      if (transPlaying) { tParam = Math.min(1, tParam + 0.01); if (tParam >= 1) { transPlaying = false; syncTransUI(); } }
      const tIn = document.getElementById('t');
      if (tIn) tIn.value = Math.round(tParam * 100);
      if (tParam >= 1 && !transPlaying) { seqActive = false; seq = null; }
    }
    drawList(currentList(), false);
    pop();
    return;
  }
  if (journeyActive) {
    const st = journeyQueue[journeyIdx];
    const list = (st.a.length && st.b.length) ? lerpList(st.a, st.b, journeyT) : (st.b.length ? st.b : st.a);
    drawList(list, false);
    journeyT += 0.03;
    if (journeyT >= 1) {
      journeyIdx++;
      journeyT = 0;
      if (journeyIdx >= journeyQueue.length) { journeyActive = false; regen(seed, true); pop(); return; }
    }
    pop();
    return;
  }
  if (m.trackFrom && trackAnim) {
    // soft, slow reveal; the speed slider in the animation row scales it.
    tParam = Math.min(1, tParam + 0.012 * animSpeed);
    if (tParam >= 1) trackAnim = false;
  }
  let list = currentList();
  if (camOn && cur3) list = fit3(cur3, { ...CAM3, yaw: CAM3.yaw + Math.sin(millis() / 3000) * 0.4 }, W, H, 60);
  drawList(list, ambientOn());
  pop();
}

window.AlignmentTree = { MOVEMENTS, ORDER, regen, saveSVG, get prims() { return prims; }, get seed() { return seed; }, get movement() { return movement; }, get tParam() { return tParam; } };