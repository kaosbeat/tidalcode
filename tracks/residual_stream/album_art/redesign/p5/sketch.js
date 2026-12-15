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
let gravity = 1; // i→ii part-1 attractor pull strength
let orbit = 0.8; // tangential / orbital component of the pull
let chaos = 1; // turbulent force amplitude: breaks regular orbits into chaos
let launch = 0.6; // random initial x,y speed scale
let settle = 24; // threshold radius: elements within it count as part of a seed
let pauseT = 0.08; // hold on the seed stage before the tree starts growing (t units)
let growDur = 20; // seconds the tree-growth phase (part 2) takes
let settleDur = 15; // seconds the attractor/settle phase (part 1) takes
let hueA = 210, hueB = 20;
let seq = null;
let seqActive = false;
let transPlaying = true;
let camCtl = { on: false, type: 'orbit', speed: 30, lens: 900, dist: 260 };
let transCam = false; // transition camera: angled vantage in settle, orbit in grow
let growPose = null; // last i→ii grow camera pose, copied into ii on the hand-off
let treeCam = null; // {yaw,pitch} override for the ii / free-tangle view
// accumulated camera phase: advances ONLY while the cam is on, so toggling starts
// motion from the current pose and toggling off freezes it (no jumps). reset per
// movement so each view begins at its base pose.
let camPh = 0;
let camPrev = 0;
let transPh = 0; // accumulated phase for the transition cam (grow orbit)
let transRotCur = 0; // current pause vantage angle (grows while cam on, freezes off)
let cur3 = null;
let morphSegs = [];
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
let tweenFrom = '';
let tweenT = 0;
let tweenActive = false;

// ---- debug logging: trace scene changes / draw branches ----
// toggle with window.rsLog(false). prints to the browser console.
let LOG_ON = true;
let _lastBranch = '';
let _lastPhase = '';
window.__rslog = [];
function rslog(...a) {
  if (!LOG_ON) return;
  window.__rslog.push(a.map((x) => (typeof x === 'object' ? JSON.stringify(x) : String(x))).join(' '));
  if (window.__rslog.length > 400) window.__rslog.shift();
  console.log('[rs]', ...a);
}
window.rsLog = (v) => { LOG_ON = !!v; rslog('logging', LOG_ON ? 'on' : 'off'); };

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
// a stronger 3D pose for the alignment tree so its depth / orthogonal axes read as
// 3D (the ii→iii morph lands on exactly this pose at t=1)
const CAM_III = { yaw: 0.5, pitch: 0.3, f: 900, dist: 200 };
// shared clearly-3D pose for the free tangle: the i→ii grow ends on exactly this
// pose so the hand-off to ii does not flatten, and ii reads as 3D on its own
const CAM_TREE = { yaw: 0.6, pitch: 0.4, f: 900, dist: 240 };
// the ii / free-tangle camera pose: the shared CAM_TREE, or the pose inherited
// from the i→ii grow (treeCam) so the hand-off view is identical
const treePose = () => (treeCam ? { ...CAM_TREE, yaw: treeCam.yaw, pitch: treeCam.pitch } : CAM_TREE);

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

// ---- camera : an orbiting perspective camera around the focus object ----
// when enabled the whole view is re-projected through a camera that circles the
// content's centroid (the focus). 2D fields are lifted to a flat z=0 plane so the
// camera tilts/spins them in 3D; movements with a 3D builder (ii/iii) orbit their
// true 3D geometry. `speed` scales the orbit rate, `lens` is the focal length
// (higher = flatter / more telephoto), `type` picks the movement path.
// the movement's default camera pose (the pose the view rests at when the cam
// offset is zero); the orbit cam adds a DELTA on top so toggling never jumps
function basePose() {
  if (movement === 'iii') return { ...CAM_III };
  if (movement === 'ii') return { ...treePose() };
  return { ...CAM3 };
}

// camera movement as a DELTA from the base pose, driven by the accumulated phase
// (camPh). at camPh=0 every delta is 0, so enabling the cam starts exactly at the
// current (base) pose and disabling freezes the delta where it is.
function camDelta() {
  const w = camPh * (camCtl.speed / 100);
  if (camCtl.type === 'sway') return { dYaw: Math.sin(w * 0.6) * 0.7, dPitch: 0, dolly: 1 };
  if (camCtl.type === 'tumble') return { dYaw: w * 0.6, dPitch: Math.sin(w * 0.45) * 0.55, dolly: 1 };
  if (camCtl.type === 'dolly') return { dYaw: 0, dPitch: 0, dolly: 1 + Math.sin(w * 0.5) * 0.35 };
  return { dYaw: w * 0.6, dPitch: 0, dolly: 1 }; // orbit
}

// rotate about the focus, then perspective-project with the lens; `scale` is the
// rest-pose fit so the orbit keeps a stable size instead of auto-fitting each frame
const camPt3 = (p, focus, pose, f, dist, scale, center) => {
  let q = [p[0] - focus[0], p[1] - focus[1], (p[2] || 0) - (focus[2] || 0)];
  q = rotX(rotY(q, pose.yaw), pose.pitch);
  const d = f / (f + q[2] + dist);
  return [center[0] + q[0] * d * scale, center[1] + q[1] * d * scale];
};

// the 3D world for the current view: true 3D geometry where available, else the
// current 2D list lifted onto a flat plane (carrying its colour/width/alpha)
function currentWorldSegs(list) {
  const m = MOVEMENTS[movement];
  if (!seqActive && !journeyActive && !tweenActive && !m.morph && !m.trackFrom && m.build3) return m.build3(seed);
  return (Array.isArray(list) ? list : []).map((p) => ({ a: [p.a[0], p.a[1], 0], b: [p.b[0], p.b[1], 0], dash: p.dash, alpha: p.alpha, color: p.color, width: p.width }));
}

function camRender(segs3) {
  if (!segs3.length) return [];
  const base = basePose();
  const d = camDelta();
  const pose = { yaw: base.yaw + d.dYaw, pitch: base.pitch + d.dPitch, dolly: d.dolly };
  const f = camCtl.lens; // default lens equals the base pose's focal length, so the
  const dist = base.dist / pose.dolly; // rest pose (offset 0) matches the base view
  let minx = 1e9, maxx = -1e9, miny = 1e9, maxy = -1e9, sx = 0, sy = 0, sz = 0, n = 0;
  segs3.forEach((s) => {
    [s.a, s.b].forEach((p) => {
      minx = Math.min(minx, p[0]); maxx = Math.max(maxx, p[0]);
      miny = Math.min(miny, p[1]); maxy = Math.max(maxy, p[1]);
      sx += p[0]; sy += p[1]; sz += (p[2] || 0); n++;
    });
  });
  // bbox centre (not centroid) so the rest pose frames the view the same way
  // fit3 does, keeping the off/on views identical
  const focus = [(minx + maxx) / 2, (miny + maxy) / 2, sz / n];
  const pad = 60;
  const fit = Math.min((W - 2 * pad) / ((maxx - minx) || 1), (H - 2 * pad) / ((maxy - miny) || 1));
  const scale = fit * (f / (f + dist));
  const center = [W / 2, H / 2];
  return segs3.map((s) => ({
    a: camPt3(s.a, focus, pose, f, dist, scale, center),
    b: camPt3(s.b, focus, pose, f, dist, scale, center),
    dash: s.dash, alpha: s.alpha, color: s.color, width: s.width,
  }));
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

// ii → iii : the free tangle's branches rotate, one at a time (depth-first), from
// their free directions into the orthogonal (iii) configuration, in TRUE 3D. Each
// seg eases free→aligned, staggered along the recursion order, then the whole set
// is projected through the perspective camera so the alignment reads as a 3D move.
function morphIII(t) {
  const segs = morphSegs;
  const n = segs.length;
  const STAG = 0.7; // fraction of t spent staggering the branches
  const out = [];
  for (let i = 0; i < n; i++) {
    const s = segs[i];
    const e = Math.max(0, Math.min(1, (t - (i / n) * STAG) / (1 - STAG)));
    const ee = e * e * (3 - 2 * e);
    const L = (a, b) => [a[0] + (b[0] - a[0]) * ee, a[1] + (b[1] - a[1]) * ee, a[2] + (b[2] - a[2]) * ee];
    out.push({ a: L(s.fa, s.aa), b: L(s.fb, s.ab), dash: s.dash });
  }
  return fit3(out, { ...CAM3, yaw: CAM3.yaw + t * 0.3, pitch: CAM3.pitch + 0.15 }, W, H, 60);
}

// ---- i → ii transition : hatch field resampled into the free tangle ----
function resample(arr, N) {
  const n = arr.length;
  const out = [];
  for (let i = 0; i < N; i++) out.push(arr[Math.floor((i / N) * n) % n]);
  return out;
}

// ---- i → ii : condense wrong-preset anomaly centres into seeds, then grow ----
// part 1 (t 0→.5): the wrong-preset field condenses — its anomaly/ring centres
// collapse into seed points and every animated effect is stripped (static lines).
// part 2 (t .5→1): the seeds grow the ii-training tree outward to its saved form.
function anomalySeeds(sd) {
  const rng = mulberry32(sd);
  const pts = [];
  for (let i = 0; i < 5; i++) {
    const x = rng() * W, y = rng() * H;
    rng(); rng(); // s and w of the bump
    pts.push([x, y]);
  }
  return pts;
}

const nearestSeed = (seeds, x, y) => {
  let best = seeds[0], bd = 1e9;
  for (const s of seeds) { const d = (s[0] - x) ** 2 + (s[1] - y) ** 2; if (d < bd) { bd = d; best = s; } }
  return best;
};

// world→screen camera: rotate about the focus point, scale, then place focus at center
const camPt = (p, s, focus, rot, center) => {
  const dx = p[0] - focus[0], dy = p[1] - focus[1];
  const ca = Math.cos(rot), sa = Math.sin(rot);
  return [center[0] + (dx * ca - dy * sa) * s, center[1] + (dx * sa + dy * ca) * s];
};

function buildItoII(sd) {
  const wrong = hatch(sd, HATCH_WRONG);
  const N = wrong.length; // full density: match the wrong-preset display so there
  const K = 240;          // is no thinning "jump" when the transition starts
  const seeds = anomalySeeds(sd); // ringed anomaly centres; recomputed per seed/regen
  const A = wrong;
  const seedOf = A.map((p) => nearestSeed(seeds, (p.a[0] + p.b[0]) / 2, (p.a[1] + p.b[1]) / 2));
  const half = A.map((p) => (p.b[0] - p.a[0]) / 2);
  // part-1 physics: every element launches with a random x,y speed; the seeds act
  // as gravity centres (softened inverse-square pull + tangential orbit + damping)
  // so elements swing, orbit and eventually fall into the centres.
  const rng = mulberry32(sd ^ 0x5f3759df);
  const pos = [], vel = [], oSign = [], oScale = [], nPh = [];
  for (let i = 0; i < N; i++) {
    pos.push([(A[i].a[0] + A[i].b[0]) / 2, (A[i].a[1] + A[i].b[1]) / 2]);
    const ang = rng() * Math.PI * 2, sp = launch * (2 + rng() * 8);
    vel.push([Math.cos(ang) * sp, Math.sin(ang) * sp]);
    // per-element chaos traits: mixed orbit direction/scale + noise phase, so the
    // swarm never settles into uniform concentric circles
    oSign.push(rng() < 0.5 ? -1 : 1);
    oScale.push(0.5 + rng());
    nPh.push(rng() * Math.PI * 2);
  }
  const traj = [];
  for (let k = 0; k < K; k++) {
    traj.push(pos.map((p) => [p[0], p[1]]));
    // ramp the pull up over the phase: early = loose orbit, late = capture so
    // everything falls into the centres by the end of part 1
    const uS = k / K;
    for (let i = 0; i < N; i++) {
      const s = seedOf[i];
      const dx = s[0] - pos[i][0], dy = s[1] - pos[i][1];
      const r = Math.hypot(dx, dy) || 1;
      if (r < settle) { pos[i] = [s[0], s[1]]; vel[i] = [0, 0]; continue; }
      const G = ((gravity * 1400) / (r * 0.6 + 140)) * (0.4 + 1.8 * uS);
      const ux = dx / r, uy = dy / r;
      const orb = orbit * oScale[i] * oSign[i] * G * 0.6;
      let ax = ux * G - uy * orb;
      let ay = uy * G + ux * orb;
      // turbulence: a smooth time-varying pseudo-noise FIELD (shared across
      // neighbours, so streams stay coherent) breaks regular orbits into chaotic,
      // non-repeating paths without scattering the swarm
      const tx = Math.sin(pos[i][1] * 0.02 + k * 0.13) * Math.cos(pos[i][0] * 0.017 - k * 0.11);
      const ty = Math.cos(pos[i][0] * 0.021 - k * 0.12) * Math.sin(pos[i][1] * 0.019 + k * 0.1);
      ax += tx * chaos * G * 0.6;
      ay += ty * chaos * G * 0.6;
      vel[i][0] = (vel[i][0] + ax) * 0.95;
      vel[i][1] = (vel[i][1] + ay) * 0.95;
      pos[i][0] += vel[i][0];
      pos[i][1] += vel[i][1];
      // terminal convergence: in the last third, steadily suck everything into its
      // centre so part 1 ends on the seeds (orbiting stays irregular before this)
      if (uS > 0.7) { const c = ((uS - 0.7) / 0.3) * 0.25; pos[i][0] += (s[0] - pos[i][0]) * c; pos[i][1] += (s[1] - pos[i][1]) * c; }
    }
  }
  // continuation (the seed hold): the same physics keeps running WITHOUT the snap,
  // the pull ramps past 1 and a steady convergence holds, so the loose orbit rings
  // keep tightening into tight, still-moving clusters while the camera zooms in.
  // This replaces the old frozen endPos snapshot (which read as a static image of
  // loose stragglers) and removes the rings→points→ball jump at the boundary.
  const KP = 120;
  for (let k2 = 0; k2 < KP; k2++) {
    traj.push(pos.map((p) => [p[0], p[1]]));
    const k = K + k2;
    const uC = 1 + k2 / KP;
    for (let i = 0; i < N; i++) {
      const s = seedOf[i];
      const dx = s[0] - pos[i][0], dy = s[1] - pos[i][1];
      const r = Math.hypot(dx, dy) || 1;
      const G = ((gravity * 1400) / (r * 0.6 + 140)) * (0.4 + 1.8 * Math.min(2.4, uC));
      const ux = dx / r, uy = dy / r;
      const orb = orbit * oScale[i] * oSign[i] * G * 0.6;
      let ax = ux * G - uy * orb;
      let ay = uy * G + ux * orb;
      const tx = Math.sin(pos[i][1] * 0.02 + k * 0.13) * Math.cos(pos[i][0] * 0.017 - k * 0.11);
      const ty = Math.cos(pos[i][0] * 0.021 - k * 0.12) * Math.sin(pos[i][1] * 0.019 + k * 0.1);
      ax += tx * chaos * G * 0.6;
      ay += ty * chaos * G * 0.6;
      vel[i][0] = (vel[i][0] + ax) * 0.95;
      vel[i][1] = (vel[i][1] + ay) * 0.95;
      pos[i][0] += vel[i][0];
      pos[i][1] += vel[i][1];
      // steady convergence through the hold; orbit + turbulence leave a small
      // residual radius so the seeds stay alive instead of freezing to a point
      const c = 0.18 + 0.12 * (k2 / KP);
      pos[i][0] += (s[0] - pos[i][0]) * c;
      pos[i][1] += (s[1] - pos[i][1]) * c;
    }
  }
  // phase-2 tree: the raw 3D tangle (grown branch-by-branch in true 3D) plus the
  // anchored 2D projection used for the pause vantage.
  const tree3 = treeFreeII(sd);
  const fitted = fit3(tree3, CAM3, W, H, 60);
  const root = fitted[0].a;
  const seed0 = seeds[0];
  const tree = fitted.map((p) => ({
    a: [p.a[0] + seed0[0] - root[0], p.a[1] + seed0[1] - root[1]],
    b: [p.b[0] + seed0[0] - root[0], p.b[1] + seed0[1] - root[1]],
    dash: p.dash,
  }));
  let minx = 1e9, maxx = -1e9, miny = 1e9, maxy = -1e9;
  tree.forEach((p) => { minx = Math.min(minx, p.a[0]); maxx = Math.max(maxx, p.a[0]); miny = Math.min(miny, p.a[1]); maxy = Math.max(maxy, p.a[1]); });
  const bcx = (minx + maxx) / 2, bcy = (miny + maxy) / 2;
  // camera: s0 zoomed into the seed, s1 fitting the whole anchored tree; o maps
  // world→screen (screen = o + p*s), lerped between the two as the tree grows.
  const s0 = 4;
  const s1 = Math.min((W - 80) / (maxx - minx || 1), (H - 80) / (maxy - miny || 1));
  const is0 = seedOf.map((s) => s === seeds[0]);
  const rotV = 0.5; // interesting vantage angle held during the pause
  return {
    A, seedOf, half, traj, seeds, tree, tree3, seed0, s0, s1, bcx, bcy, rotV, is0,
    part1Len: K, holdFrom: K, holdLen: KP,
  };
}

function morphItoII(t) {
  const p1 = 0.5;
  const growStart = Math.min(0.98, p1 + pauseT);
  const phase = t < p1 ? 'p1' : t < growStart ? 'pause' : 'grow';
  if (phase !== _lastPhase) { _lastPhase = phase; rslog('itoII phase', phase, 't=', +t.toFixed(3), 'transCam=', transCam); }
  const { seed0, is0, s0, rotV } = itoII;
  // part 1: the attractor condense (all five seed clusters visible)
  if (t < p1) {
    const u = t / p1;
    const K = itoII.part1Len; // part 1 spans only the capture phase, not the hold
    const f = u * (K - 1);
    const i0 = Math.floor(f), i1 = Math.min(K - 1, i0 + 1), fr = f - i0;
    return itoII.traj[i0].map((pt, idx) => {
      const q = itoII.traj[i1][idx];
      const x = pt[0] + (q[0] - pt[0]) * fr, y = pt[1] + (q[1] - pt[1]) * fr;
      // keep a visible minimum size: fully collapsing to sub-pixel points made the
      // settled seeds invisible at the part-1/pause boundary
      const h = Math.max(1.6, itoII.half[idx] * Math.max(0.3, 1 - u));
      return { a: [x - h, y - h], b: [x + h, y + h], dash: false };
    });
  }
  // pause: zoom in on the first seed from an angled vantage while the other seeds'
  // elements fade out. The hold plays the CONTINUATION frames of the same
  // simulation, so the rings keep tightening into tight, still-moving clusters —
  // the zoom lands on the living, almost-collapsed seeds, not a frozen snapshot.
  if (t < growStart) {
    const up = (t - p1) / (growStart - p1 || 1);
    const s = 1 + (s0 - 1) * up;
    const rot = transRotCur; // accumulated vantage: grows while cam on, freezes off
    const f = up * (itoII.holdLen - 1);
    const i0 = itoII.holdFrom + Math.floor(f);
    const i1 = Math.min(itoII.holdFrom + itoII.holdLen - 1, i0 + 1);
    const fr = f - Math.floor(f);
    const F0 = itoII.traj[i0], F1 = itoII.traj[i1];
    return F0.map((pt, i) => {
      const q = F1[i];
      const x = pt[0] + (q[0] - pt[0]) * fr, y = pt[1] + (q[1] - pt[1]) * fr;
      const c = camPt([x, y], s, seed0, rot, [W / 2, H / 2]);
      return { a: [c[0] - 2, c[1] - 2], b: [c[0] + 2, c[1] + 2], dash: false, alpha: is0[i] ? 1 : 1 - up };
    });
  }
  // part 2: grow ONE branch at a time (depth-first) in TRUE 3D: the raw 3D tangle
  // is projected through the perspective camera each frame (like ii training), so
  // the growth reads as a 3D tree, not a flat 2D projection. The `cam` toggle adds
  // a slow orbit/tilt while growing.
  const u = (t - growStart) / (1 - growStart);
  const k = Math.max(1, Math.floor(u * itoII.tree3.length));
  const grown = itoII.tree3.slice(0, k);
  // base on the shared tree pose so the last grow frame equals ii's view (no
  // flatten at the hand-off). The orbit is a BOUNDED sway around the tree pose
  // (never swinging edge-on, which read as "flat") and keeps running after the
  // transition completes so the end frame stays visibly 3D; the cam toggle adds
  // a wider sweep on top.
  const tt = millis() / 1000;
  const sway = Math.sin(tt * 0.25) * 0.5 + Math.sin(tt * 0.11) * 0.25;
  const orbit = sway + transPh * 0.6; // transPh accumulates only while the cam is on
  const yaw = CAM_TREE.yaw + orbit;
  const pitch = CAM_TREE.pitch + Math.sin(tt * 0.18) * 0.12 + (transCam ? Math.sin(u * 3.1) * 0.16 : 0);
  growPose = { yaw, pitch }; // remembered so ii can inherit this exact view
  window.__rspose = { phase: 'grow', t: +t.toFixed(2), yaw: +yaw.toFixed(2), pitch: +pitch.toFixed(2), n: grown.length };
  return fit3(grown, { ...CAM_TREE, yaw, pitch }, W, H, 60);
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

// per-element rotation tween between two same-lattice i-family fields: element i
// rotates from its source orientation to its target orientation by eased e, keeping
// its lattice position/length; ambient animation is layered on top by drawList.
const easeInOut = (t) => t * t * (3 - 2 * t);
function trackTweenList(e) {
  const fe = MOVEMENTS[tweenFrom];
  const A = fe && fe.build ? fe.build(seed) : [];
  const B = MOVEMENTS[movement].build(seed);
  if (!Array.isArray(A) || !Array.isArray(B) || !A.length || A.length !== B.length) return Array.isArray(B) ? B : [];
  return B.map((p, i) => {
    const a = A[i];
    const rA = Math.atan2(a.b[1] - a.a[1], a.b[0] - a.a[0]);
    const rB = Math.atan2(p.b[1] - p.a[1], p.b[0] - p.a[0]);
    const r = rA + (rB - rA) * e;
    const cx = (p.a[0] + p.b[0]) / 2, cy = (p.a[1] + p.b[1]) / 2;
    const len = Math.hypot(p.b[0] - p.a[0], p.b[1] - p.a[1]);
    return { a: [cx - Math.cos(r) * len / 2, cy - Math.sin(r) * len / 2], b: [cx + Math.cos(r) * len / 2, cy + Math.sin(r) * len / 2], dash: p.dash };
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
  const fromKey = movement; // captured BEFORE movement is reassigned: the tween
  // source must be the field we are leaving, not the one we are entering
  const cur = MOVEMENTS[fromKey];
  const from = ORDER.indexOf(fromKey);
  const to = ORDER.indexOf(target);
  if (to < 0 || (from === to && !seqActive && !journeyActive)) return;
  movement = target;
  document.getElementById('movement').value = target;
  // NOTE: no loadAnim here — the user's animation effects (motion/tint/ink/...)
  // persist across navigation; only the field crossfades.
  // every branch clears the other animation modes, or a stale tween/fade keeps
  // draw() in the wrong branch and the canvas never reaches the new phase.
  tweenActive = false;
  fadeActive = false;
  camPh = 0; // each movement starts at its base pose (no leftover orbit offset)
  // leaving ii clears any inherited pose; entering ii from the i→ii grow copies
  // the grow's exact camera pose (treeCam) so the view is identical across the
  // hand-off (a direct cut — same geometry, no journey morph).
  if (target !== 'ii') treeCam = null;
  if (target === 'ii' && fromKey === 'i-ii' && growPose) {
    treeCam = { ...growPose };
    prims = m.build(seed);
    cur3 = m.build3 ? m.build3(seed) : null;
    seqActive = false;
    journeyActive = false;
    trackAnim = false;
    rslog('navigate hand-off i-ii -> ii, treeCam=', { yaw: +treeCam.yaw.toFixed(2), pitch: +treeCam.pitch.toFixed(2) });
    syncTransUI();
    redraw();
    return;
  }
  if (m.morph) {
    // the i→ii attractor starts from the wrong-preset field, so the pre-lerp
    // target is i-wrong (not base i) — entering from wrong preset goes straight
    // into the attractor without resetting the state.
    const src = m.morph === 'i-ii' ? 'i-wrong' : 'ii';
    if (m.morph === 'i-ii') { itoII = m.build(seed); cur3 = null; transPh = 0; transRotCur = 0; }
    else { morphSegs = m.build(seed); cur3 = null; }
    const steps = [];
    if (cur.key !== src) steps.push({ kind: 'lerp', a: cur.build ? resample(cur.build(seed), JN) : [], b: resample(MOVEMENTS[src].build(seed), JN) });
    steps.push({ kind: 'trans' });
    seq = { steps, idx: 0, t: 0 };
    seqActive = true;
    journeyActive = false;
    transPlaying = true;
    tParam = 0;
    trackAnim = false;
  } else if (HATCH_KEYS.has(fromKey) || m.trackFrom) {
    // per-element rotation tween from the current field to the target (no
    // crossfade overlay); the ambient animation keeps running throughout and each
    // element settles into the target's state on its own. covers both directions
    // of the i family so going back never falls into the thinning journey.
    tweenFrom = fromKey;
    tweenT = 0;
    tweenActive = true;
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
  rslog('navigate', fromKey, '->', target,
    'mode=', m.morph ? 'morph' : (HATCH_KEYS.has(fromKey) || m.trackFrom) ? 'tween' : 'journey',
    'seqActive=', seqActive, 'tweenActive=', tweenActive, 'journeyActive=', journeyActive);
  syncTransUI();
  redraw();
}

function ambientOn() {
  return !MOVEMENTS[movement].morph && !seqActive;
}

function syncTransUI() {
  const morph = !!MOVEMENTS[movement].morph;
  // during a transition the effect rows are REPLACED by the transition params:
  // hide the effect rows, show the transition row (speed lives in the top bar).
  const fx = document.getElementById('fxrows');
  if (fx) fx.style.display = morph ? 'none' : 'flex';
  const tr = document.getElementById('trans');
  if (tr) tr.style.display = morph ? 'flex' : 'none';
  // the orbit-camera group is a view control for the settled movements only: not
  // needed during the i family (the view stays at its default flat pose) and not
  // while a morph transition runs (it has its own dedicated camera)
  const cg = document.getElementById('camgrp');
  if (cg) cg.style.display = (morph || HATCH_KEYS.has(movement)) ? 'none' : 'flex';
  const pb = document.getElementById('play');
  if (pb) pb.textContent = transPlaying ? 'pause' : 'play';
  syncPhaseUI();
}

// light the indicator of the transition phase that is active right now and grey
// (but keep clickable) the phases that are not, so it is clear which controls are
// in play. phases: 1 attract (t<p1) · 2 settle/pause · 3 grow.
function syncPhaseUI() {
  const p1 = 0.5;
  const growStart = Math.min(0.98, p1 + pauseT);
  const active = tParam < p1 ? 1 : tParam < growStart ? 2 : 3;
  document.querySelectorAll('#trans .grp.ph').forEach((g) => {
    const on = +g.dataset.ph === active;
    g.classList.toggle('active', on);
    g.classList.toggle('idle', !on);
  });
  ['tcam2', 'tcam3'].forEach((id) => {
    const b = document.getElementById(id);
    if (b) b.classList.toggle('on', transCam);
  });
}

// the orbit camera only applies to settled, non-i-family views. Morph movements
// (i→ii / ii→iii) are excluded entirely: they carry their own 3D cameras, and
// letting the global orbit cam re-project their already-projected output as a flat
// z=0 plane flattened the tree the moment a transition completed.
// the settled tree movements (ii/iii/…) always render through the camera so the
// view is identical whether the cam is off (frozen offset) or on (moving) — no
// jump on toggle. i-family and morph movements keep their own views/cameras.
const camActiveNow = () => !HATCH_KEYS.has(movement) && !MOVEMENTS[movement].morph && !MOVEMENTS[movement].stub;

// ordered album sequence. movements are selectable base views; tracks are
// indented subsections that animate in from their movement base (trackFrom);
// transitions are greyed and are a phase you move to on command.
const ENTRIES = [
  // I · initialization / preset
  { key: 'i', label: 'i · initialization', anim: { mode: 'rot', speed: 30, amount: 10 }, build: (sd) => hatch(sd, HATCH_INIT) },
  { key: 'i-expect', label: 'expect experiment', indent: 1, trackFrom: 'i', anim: { mode: 'rot', speed: 30, amount: 10 }, build: (sd) => hatch(sd, HATCH_CLEAN) },
  { key: 'i-wrong', label: 'wrong preset', indent: 1, trackFrom: 'i', anim: { mode: 'chaos', speed: 50, amount: 15 }, build: (sd) => hatch(sd, HATCH_WRONG) },
  { key: 'i-ii', label: 'i → ii', grey: 1, morph: 'i-ii', anim: { mode: 'rot', speed: 20, amount: 5 }, build: (sd) => buildItoII(sd) },
  // II · training / emergence
  { key: 'ii', label: 'ii · training', anim: { mode: 'xy', speed: 30, amount: 30 }, build: (sd) => fit3(treeFreeII(sd), treePose(), W, H, 60), build3: (sd) => treeFreeII(sd) },
  { key: 'ii-int', label: 'exhibiting intelligence', indent: 1, trackFrom: 'ii', anim: { mode: 'xy', speed: 30, amount: 30 }, build: (sd) => fit3(treeFreeII(sd), treePose(), W, H, 60) },
  { key: 'ii-poly', label: 'polysemanticity', indent: 1, trackFrom: 'ii', anim: { mode: 'spin', speed: 30, amount: 25 }, build: (sd) => fit3(treeFreeII(sd), treePose(), W, H, 60) },
  { key: 'ii-iii', label: 'ii → iii', grey: 1, morph: 'iii', anim: { mode: 'rot', speed: 20, amount: 5 }, build: (sd) => buildMorph(sd) },
  // III · alignment / intervention
  { key: 'iii', label: 'iii · alignment', anim: { mode: 'scale', speed: 40, amount: 15 }, build: (sd) => fit3(treeIII(sd), CAM_III, W, H, 60), build3: (sd) => treeIII(sd) },
  { key: 'iii-abl', label: 'misaligned abliteration', indent: 1, trackFrom: 'iii', anim: { mode: 'scale', speed: 40, amount: 15 }, build: (sd) => fit3(treeIII(sd), CAM_III, W, H, 60) },
  { key: 'iii-slp', label: 'ungrokking sleeper agent', indent: 1, trackFrom: 'iii', anim: { mode: 'rot', speed: 25, amount: 20 }, build: (sd) => fit3(treeIII(sd), CAM_III, W, H, 60) },
  // IV · deployment / degradation
  { key: 'iv', label: 'iv · deployment', stub: true },
  { key: 'iv-conf', label: 'vectorial confabulation', indent: 1, stub: true },
  { key: 'iv-col', label: 'model collapse', indent: 1, stub: true },
  // V · termination
  { key: 'v', label: 'v · termination', stub: true },
  { key: 'v-tag', label: 'synaptic tagging', indent: 1, stub: true },
  { key: 'v-av', label: 'neuronal avalanche', indent: 1, stub: true },
  { key: 'v-eng', label: 'criticality engram', indent: 1, stub: true },
  // VI · epoch / apophasis
  { key: 'vi', label: 'vi · epoch', stub: true },
  { key: 'vi-soup', label: 'model soup', indent: 1, stub: true },
  { key: 'vi-ckpt', label: 'orphaned checkpoint', indent: 1, stub: true },
  { key: 'vi-ign', label: 'global ignition', indent: 1, stub: true },
  { key: 'vi-ent', label: 'maximum entropy', indent: 1, stub: true },
  { key: 'vi-apo', label: 'apophasis', indent: 1, stub: true },
  { key: 'vi-omega', label: 'omega point', indent: 1, stub: true },
  { key: 'vi-rep', label: 'expect experiment (reprise)', indent: 1, stub: true },
];

const ORDER = ENTRIES.map((e) => e.key);
const MOVEMENTS = Object.fromEntries(ENTRIES.map((e) => [e.key, e]));
// the i family shares one lattice, so any pair can be joined by the per-element
// rotation tween (and backwards, without the resampling journey)
const HATCH_KEYS = new Set(['i', 'i-expect', 'i-wrong']);

function transitionList() {
  const m = MOVEMENTS[movement];
  if (m.morph === 'i-ii') return morphItoII(tParam);
  if (m.morph === 'iii') return morphIII(tParam);
  return [];
}

function currentList() {
  if (seqActive && seq) {
    const st = seq.steps[seq.idx];
    if (st.kind === 'lerp') return _logList('lerp', lerpList(st.a, st.b, seq.t));
    return _logList('trans', transitionList());
  }
  const m = MOVEMENTS[movement];
  if (m.stub) return null;
  if (m.trackFrom && trackAnim && trackMorph) return _logList('trackMorph', morphTrack(tParam));
  if (m.morph) return _logList('transitionList', transitionList());
  return _logList('prims', prims);
}
let _lastSrc = '';
function _logList(src, list) {
  if (src !== _lastSrc || movement !== _lastSrcMove) { _lastSrc = src; _lastSrcMove = movement; rslog('list source', src, 'movement=', movement, 'n=', list ? list.length : 0); }
  return list;
}
let _lastSrcMove = '';

function regen(sd, rest) {
  seed = sd;
  const m = MOVEMENTS[movement];
  rslog('regen', 'seed=', sd, 'movement=', movement, 'rest=', !!rest);
  cur3 = m.build3 ? m.build3(seed) : null;
  trackAnim = false;
  if (m.trackFrom) {
    // full same-length lists so index i is the same lattice cell: the morph
    // only rotates each element in place (soft), never swaps positions.
    trackMorph = { a: MOVEMENTS[m.trackFrom].build(seed), b: m.build(seed) };
    tParam = rest ? 1 : 0;
    trackAnim = !rest;
    prims = m.build(seed);
  } else if (m.morph === 'iii') { morphSegs = m.build(seed); if (rest) tParam = 1; prims = []; }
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
  document.getElementById('loadjson').onclick = () => document.getElementById('jsonfile').click();
  document.getElementById('jsonfile').onchange = (e) => {
    const f = e.target.files && e.target.files[0];
    if (!f) return;
    const rd = new FileReader();
    rd.onload = () => { try { applyConfig(JSON.parse(rd.result)); } catch (err) { /* bad file */ } };
    rd.readAsText(f);
    e.target.value = '';
  };
  const syncAnim = () => { applyAnimFromDOM(); persist(); };
  ['amode', 'tint', 'ink', 'iwave', 'iamt', 'len', 'lwave', 'lshape', 'lamt', 'aspeed', 'aamount', 'huea', 'hueb', 'grav', 'orb', 'chao', 'lnch', 'setl', 'pause', 'gdur', 'sdur'].forEach((id) => {
    const el = document.getElementById(id);
    if (el) { el.onchange = syncAnim; el.oninput = syncAnim; }
  });
  const dr = document.getElementById('drift');
  if (dr) dr.onchange = syncAnim;
  const ensureTrans = () => {
    if (!seqActive && MOVEMENTS[movement].morph) { seq = { steps: [{ kind: 'trans' }], idx: 0 }; seqActive = true; }
  };
  const tIn = document.getElementById('t');
  if (tIn) tIn.oninput = () => { transPlaying = false; tParam = tIn.value / 100; rslog('t slider', tParam, 'movement=', movement, 'seqActive=', seqActive); ensureTrans(); syncTransUI(); redraw(); };
  const pb = document.getElementById('play');
  if (pb) pb.onclick = () => { if (tParam >= 1) tParam = 0; transPlaying = !transPlaying; rslog('play toggle', transPlaying, 'tParam=', tParam); ensureTrans(); syncTransUI(); redraw(); };
  const camSync = () => { applyCamFromDOM(); persist(); };
  const cob = document.getElementById('camon');
  if (cob) cob.onclick = () => { camCtl.on = !camCtl.on; applyCamFromDOM(); persist(); redraw(); };
  ['camtype', 'camspeed', 'camlens'].forEach((id) => {
    const el = document.getElementById(id);
    if (el) { el.onchange = camSync; el.oninput = camSync; }
  });
  // the transition cam toggle (settle vantage + grow orbit); both phase buttons
  // drive the same flag
  ['tcam2', 'tcam3'].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.onclick = () => { transCam = !transCam; applyTransCam(); persist(); };
  });
  const restored = restore();
  sel.value = movement;
  if (!restored) loadAnim(movement);
  applyAnimFromDOM();
  applyCamFromDOM();
  applyTransCam();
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
  gravity = document.getElementById('grav').value / 100;
  orbit = document.getElementById('orb').value / 100;
  chaos = document.getElementById('chao').value / 100;
  launch = document.getElementById('lnch').value / 100;
  settle = +document.getElementById('setl').value;
  pauseT = document.getElementById('pause').value / 100;
  growDur = +document.getElementById('gdur').value;
  settleDur = +document.getElementById('sdur').value;
  // live-tune the attractor: rebuild the simulated trajectory on param change
  if (MOVEMENTS[movement] && MOVEMENTS[movement].morph === 'i-ii' && itoII && itoII.traj) itoII = buildItoII(seed);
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

// read the camera group controls into camCtl and reflect the on/off state
function applyCamFromDOM() {
  const ty = document.getElementById('camtype');
  const sp = document.getElementById('camspeed');
  const ln = document.getElementById('camlens');
  if (ty) camCtl.type = ty.value;
  if (sp) camCtl.speed = +sp.value;
  if (ln) camCtl.lens = +ln.value;
  const b = document.getElementById('camon');
  if (b) { b.style.background = camCtl.on ? '#000' : '#fff'; b.style.color = camCtl.on ? '#fff' : '#000'; }
}

// reflect the transition-cam flag on both phase cam buttons
function applyTransCam() {
  ['tcam2', 'tcam3'].forEach((id) => {
    const b = document.getElementById(id);
    if (b) b.classList.toggle('on', transCam);
  });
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
    trans: {
      gravity: document.getElementById('grav').value / 100,
      orbit: document.getElementById('orb').value / 100,
      chaos: document.getElementById('chao').value / 100,
      launch: document.getElementById('lnch').value / 100,
      settle: +document.getElementById('setl').value,
      pause: document.getElementById('pause').value / 100,
      growDur: +document.getElementById('gdur').value,
      settleDur: +document.getElementById('sdur').value,
    },
    hue: { a: hueA, b: hueB },
    cam: { on: camCtl.on, type: camCtl.type, speed: camCtl.speed, lens: camCtl.lens, trans: transCam },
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

// apply a loaded config object (used by "load json")
function applyConfig(c) {
  if (c.movement && MOVEMENTS[c.movement]) movement = c.movement;
  if (typeof c.seed === 'number') seed = c.seed;
  if (c.anim) {
    if (c.anim.mode) document.getElementById('amode').value = c.anim.mode;
    if (c.anim.tint) document.getElementById('tint').value = c.anim.tint;
    if (c.anim.ink) document.getElementById('ink').value = c.anim.ink;
    if (c.anim.len) document.getElementById('len').value = c.anim.len;
    if (typeof c.anim.speed === 'number') document.getElementById('aspeed').value = c.anim.speed;
    if (typeof c.anim.amount === 'number') document.getElementById('aamount').value = c.anim.amount;
  }
  if (c.trans) {
    document.getElementById('grav').value = c.trans.gravity * 100;
    document.getElementById('orb').value = c.trans.orbit * 100;
    document.getElementById('chao').value = c.trans.chaos * 100;
    document.getElementById('lnch').value = c.trans.launch * 100;
    document.getElementById('setl').value = c.trans.settle;
    document.getElementById('pause').value = c.trans.pause * 100;
    document.getElementById('gdur').value = c.trans.growDur;
    document.getElementById('sdur').value = c.trans.settleDur;
  }
  if (c.hue) {
    document.getElementById('huea').value = c.hue.a;
    document.getElementById('hueb').value = c.hue.b;
  }
  if (c.cam) applyCam(c.cam);
  document.getElementById('movement').value = movement;
  applyAnimFromDOM();
  applyCamFromDOM();
  applyTransCam();
  regen(seed);
  syncTransUI();
  layout();
}

// set the camera group DOM from a config object
function applyCam(c) {
  if (typeof c.on === 'boolean') camCtl.on = c.on;
  if (c.type) { camCtl.type = c.type; const t = document.getElementById('camtype'); if (t) t.value = c.type; }
  if (typeof c.speed === 'number') { camCtl.speed = c.speed; const s = document.getElementById('camspeed'); if (s) s.value = c.speed; }
  if (typeof c.lens === 'number') { camCtl.lens = c.lens; const l = document.getElementById('camlens'); if (l) l.value = c.lens; }
  if (typeof c.trans === 'boolean') transCam = c.trans;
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
    if (c.trans) {
      document.getElementById('grav').value = c.trans.gravity * 100;
      document.getElementById('orb').value = c.trans.orbit * 100;
      document.getElementById('chao').value = c.trans.chaos * 100;
      document.getElementById('lnch').value = c.trans.launch * 100;
      document.getElementById('setl').value = c.trans.settle;
      document.getElementById('pause').value = c.trans.pause * 100;
      document.getElementById('gdur').value = c.trans.growDur;
      document.getElementById('sdur').value = c.trans.settleDur;
    }
    if (c.hue) {
      document.getElementById('huea').value = c.hue.a;
      document.getElementById('hueb').value = c.hue.b;
    }
    if (c.cam) applyCam(c.cam);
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
  if (!Array.isArray(list)) return;
  const t = millis() / 1000;
  stroke(0); strokeWeight(1);
  list.forEach((p, i) => {
    const q = animate ? ambient(p, i, t) : p;
    if (q.dot) { fill(0); circle(q.dot[0], q.dot[1], 5); noFill(); return; }
    drawingContext.setLineDash(q.dash ? [4, 6] : []);
    drawingContext.strokeStyle = q.color || '#000';
    drawingContext.lineWidth = q.width || 1;
    drawingContext.globalAlpha = q.alpha != null ? q.alpha : 1;
    line(q.a[0], q.a[1], q.b[0], q.b[1]);
    drawingContext.globalAlpha = 1;
  });
  drawingContext.setLineDash([]);
}

function draw() {
  // advance the accumulated camera phases ONLY while their cam is on, so toggling
  // starts from / freezes at the current pose (no jumps)
  const nowS = millis() / 1000;
  const dt = Math.min(0.1, Math.max(0, nowS - camPrev));
  camPrev = nowS;
  if (camCtl.on) camPh += dt;
  if (MOVEMENTS[movement].morph === 'i-ii') {
    const gs = Math.min(0.98, 0.5 + pauseT);
    if (transCam) {
      transPh += dt;
      if (tParam >= 0.5 && tParam < gs) transRotCur = Math.min(0.5, transRotCur + dt * 0.5);
    }
  }
  background(255);
  push();
  translate(0, (W - H) / 2); // letterbox the 1000x800 art into the square window
  const m = MOVEMENTS[movement];
  // log only when the draw branch / movement / seq step changes (not every frame)
  const branch = m.stub ? 'stub' : tweenActive ? 'tween' : fadeActive ? 'fade'
    : seqActive ? 'seq:' + (seq ? seq.steps[seq.idx].kind : '?') + '#' + (seq ? seq.idx : -1)
      : journeyActive ? 'journey' : 'main';
  const sig = branch + '|' + movement + '|' + (seq ? seq.idx : -1);
  if (sig !== _lastBranch) {
    _lastBranch = sig;
    rslog('draw branch', branch, 'movement=', movement, 't=', +tParam.toFixed(2), 'seqActive=', seqActive, 'camActive=', camActiveNow());
  }
  if (m.stub) {
    push();
    fill(0); noStroke(); textAlign(CENTER, CENTER); textSize(12);
    text(`${m.label} — slot registered, not yet ported`, W / 2, H / 2);
    pop();
    pop();
    return;
  }
  if (tweenActive) {
    // per-element rotation tween into the target field; ambient keeps running
    let tl = trackTweenList(easeInOut(tweenT));
    if (camActiveNow()) tl = camRender(currentWorldSegs(tl));
    drawList(tl, true);
    tweenT = Math.min(1, tweenT + 0.01 * animSpeed);
    if (tweenT >= 1) {
      tweenActive = false;
      // commit the target field: without this the first non-tween frame falls back
      // to the stale pre-navigation `prims`, which read as a snap back to the
      // pristine hatch right after the tween had shown the new state.
      const mm = MOVEMENTS[movement];
      if (!mm.morph && !mm.stub) prims = mm.build(seed);
    }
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
      if (seq.t >= 1) { seq.idx++; seq.t = 0; if (seq.idx >= seq.steps.length) { rslog('seq: all steps done'); seqActive = false; seq = null; } }
    } else {
      // part 1 + pause run at the direct settle duration (seconds); part 2 growth
      // follows the global speed slider scaled by the grow slider
      if (transPlaying) {
        const growStart = Math.min(0.98, 0.5 + pauseT);
        const rate = tParam < growStart
          ? 0.5 / (settleDur * 60)
          : (1 - growStart) / (growDur * 60);
        tParam = Math.min(1, tParam + rate);
        if (tParam >= 1) { transPlaying = false; syncTransUI(); }
      }
      const tIn = document.getElementById('t');
      if (tIn) tIn.value = Math.round(tParam * 100);
      syncPhaseUI(); // keep the phase indicator in step with playback
      if (tParam >= 1 && !transPlaying) { rslog('transition complete -> seq ends, movement stays', movement); seqActive = false; seq = null; }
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
  // the camera re-projects the whole view around the focus when enabled
  if (camActiveNow() && Array.isArray(list)) list = camRender(currentWorldSegs(list));
  drawList(list, ambientOn());
  pop();
}

window.AlignmentTree = { MOVEMENTS, ORDER, regen, saveSVG, get prims() { return prims; }, get seed() { return seed; }, get movement() { return movement; }, get tParam() { return tParam; } };