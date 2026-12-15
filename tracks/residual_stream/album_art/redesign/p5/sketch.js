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
// ambient phase origin: the ambient clock restarts at movement entry, so settling
// into a movement starts its animation clean (angle 0) instead of jumping to the
// big already-rotated angle that absolute page time would carry into it
let animT0 = 0;
let tintMode = 'off';
let inkMode = 'off';
let lenMode = 'off';
let lenShape = 1;
let lenAmount = 0.3;
let lenWave = 'sine';
let inkWave = 'sine';
let inkAmount = 0.3;
let globalLW = 1; // global base stroke width, driven by the dedicated linewidth slider (all pages)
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
// manual (Blender-style) camera state: drag orbits, scroll wheel / trackpad pinch
// zooms (dolly), middle-button drag / trackpad two-finger drag pans (screen offset)
const camM = { yaw: 0, pitch: 0.3, drag: false, pdrag: false, lx: 0, ly: 0, dolly: 1, ox: 0, oy: 0 };
// alignment branch rotation: one primary's whole subtree turns rigidly about the
// world Y axis through the root (the root stays fixed). The panel toggles pick the
// branch; MIDI note-on starts a rotation (each successive note-on moves to the next
// branch) and note-off stops it — the branch HOLDS the angle it reached (only regen
// resets), and every activation picks a new random direction so successive
// performances never repeat the same swing
let rotCtl = { which: -1, speed: 30, attack: 0.5, decay: 0.5, sustain: 0.6, release: 0.8 };
const rotAngles = [0, 0, 0];
// per-branch sense and axis: a stopped branch keeps turning about ITS OWN axis at
// ITS OWN held angle, independent of which branch (if any) is currently active —
// note-off must never snap a branch back to its initial position
const rotDirs = [1, 1, 1];
const rotAxes = [[0, 1, 0], [0, 1, 0], [0, 1, 0]];
// one ADSR voice per branch (max 3 poly): attack ramps the speed 0 → peak, decay
// eases to the sustain speed while the note is held, release eases the speed to 0
// on note-off so the turn stops smoothly and the branch HOLDS its position; notes
// on different branches overlap, so several branches can turn at once
const rotVel = [0, 0, 0];
const rotVoice = [false, false, false];
const rotAge = [0, 0, 0];
const rotRel = [0, 0, 0];
const rotV0 = [0, 0, 0];
// camera fit envelope (side-chain style): the zoom-out that keeps rotated content
// in view is instant; the zoom-in holds for a holdoff after the last zoom-out and
// then releases slowly toward the canonical framing, so the camera never pumps
let camFitEnv = { s: 0, t: 0 };
let camFitPrev = 0;
let canonIII = null; // cached unrotated alignment world segs (the envelope's release target)
// MIDI input state: the selected device (id) and the note-on cycle counter
let midiAccess = null;
let midiPort = null;
let midiPortId = '';
let midiName = ''; // last selected device's name, so it can be listed while unavailable
let midiCycle = 0;
let transCam = false; // transition camera: angled vantage in settle, orbit in grow
let growPose = null; // last i→ii grow camera pose, copied into ii on the hand-off
let treeCam = null; // {yaw,pitch} override for the ii / free-tangle view
// accumulated camera phase: advances ONLY while the cam is on, so toggling starts
// motion from the current pose and toggling off freezes it (no jumps). reset per
// movement so each view begins at its base pose.
let camPh = 0;
let camPrev = 0;
// seamless camera-type switching: `camOri` tracks the orientation the camera is
// actually at (updated every camRender), and `camAnchor` carries that orientation
// across a type change so orbit/sway/tumble/dolly start from where manual left off
// instead of jumping back to the base pose. reset per movement.
const camAnchor = { yaw: 0, pitch: 0 };
let camOriYaw = 0, camOriPitch = 0;
// ---- jitter cam + camera presets ----
// jitter mode listens on its OWN device (+ optional channel): every note-on jumps
// the view by a random offset per axis, within that axis's range; CCs on learned
// numbers drive the ranges themselves. Presets snapshot the whole camera setup and
// each scene can have one assigned, recalled on scene change. The zoom / pan state
// (camM.dolly / ox / oy) is persistent: every mode starts from the current view.
const camJit = {
  dev: '', ccDev: '', chan: -1, // trigger device (+ channel) and controller device
  ranges: { yaw: 0.6, pitch: 0.4, zoom: 0.5 },
  ccs: { yaw: null, pitch: null, zoom: null },
  learn: null,
};
const JIT_MAX = { yaw: 1.5, pitch: 1.5, zoom: 0.9 };
let midiJitPort = null; // trigger device port
let midiJitCcPort = null; // controller device port
let midiLive = []; // last live MIDI input list (so ports can be re-attached)
let camPresets = {}; // name -> snapshot of the whole camera setup
let camScene = {};   // movement key -> preset name assigned to that scene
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
  // iii-abl copies the iii view: its base pose is CAM_III plus the pose delta that
  // was on screen at entry, so the hand-off view is identical
  if (movement === 'iii-abl') return { ...CAM_III, yaw: CAM_III.yaw + ablCam.yaw, pitch: CAM_III.pitch + ablCam.pitch };
  // iii-slp copies the abl view the same way: its base pose carries the copied delta
  if (movement === 'iii-slp') return { ...CAM_III, yaw: CAM_III.yaw + slpCam.yaw, pitch: CAM_III.pitch + slpCam.pitch };
  // ii→iii inherits the polysemanticity camera (treePose/treeCam) so the hand-off
  // keeps the same view instead of jumping to a flat pose
  if (movement === 'ii' || movement === 'ii-int' || movement === 'ii-poly' || movement === 'ii-iii') return { ...treePose() };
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
// rest-pose fit so the orbit keeps a stable size instead of auto-fitting each frame.
// the y sign matches project()/fit3() (canvas y-down vs world y-up), so every
// projection path draws the same orientation
const camPt3 = (p, focus, pose, f, dist, scale, center) => {
  let q = [p[0] - focus[0], p[1] - focus[1], (p[2] || 0) - (focus[2] || 0)];
  q = rotX(rotY(q, pose.yaw), pose.pitch);
  const d = f / (f + q[2] + dist);
  return [center[0] + q[0] * d * scale, center[1] - q[1] * d * scale];
};

// the 3D world for the current view: true 3D geometry where available, else the
// current 2D list lifted onto a flat plane (carrying its colour/width/alpha)
function currentWorldSegs(list) {
  const m = MOVEMENTS[movement];
  if (!seqActive && !journeyActive && !tweenActive && !m.morph && !m.trackFrom && m.build3) return m.build3(seed);
  return (Array.isArray(list) ? list : []).map((p) => ({ a: [p.a[0], p.a[1], 0], b: [p.b[0], p.b[1], 0], dash: p.dash, alpha: p.alpha, color: p.color, width: p.width }));
}

function camRender(segs3, canon) {
  if (!segs3.length) return [];
  const base = basePose();
  // the camera only moves while it is ON: manual mode uses the drag-driven
  // orientation, the automatic types add a delta on top of the base pose. With the
  // cam off every cam-rendered view is its BASE pose (no frozen offset, no leftover
  // manual pose, base focal length), so settled views, landings, journeys and the
  // fit3 lists all agree — a frozen or manual offset made the settled view a
  // rotated/rescaled copy of the hand-off frame (the "zoom jump" on next)
  const on = camCtl.on;
  // manual and jitter both read the same ABSOLUTE view state (camM): manual drags /
  // zooms / pans it, jitter jumps it per MIDI note-on, and either one's view is the
  // start point the next mode picks up. Automatic types multiply the persistent
  // zoom (camM.dolly) instead of resetting it, so a manual zoom-out carries into
  // orbit and every mode starts from the current view (no jump)
  const manual = on && (camCtl.type === 'manual' || camCtl.type === 'jitter');
  const pose = manual
    ? { yaw: camM.yaw, pitch: camM.pitch, dolly: camM.dolly }
    : on ? (() => { const d = camDelta(); return { yaw: base.yaw + camAnchor.yaw + d.dYaw, pitch: base.pitch + camAnchor.pitch + d.dPitch, dolly: camM.dolly * d.dolly }; })()
      : { ...base, dolly: 1 };
  camOriYaw = pose.yaw; camOriPitch = pose.pitch;
  const f = on ? camCtl.lens : base.f; // lens only while on; off matches the fit3 lists
  const dist = base.dist / pose.dolly; // rest pose (offset 0) matches the base view
  // rest-pose fit: the 2D bbox of the BASE-pose projection with fit3's exact scale /
  // offset rule, so the rest view equals fit3() — and with it the landing, journey
  // and settled lists — byte-for-byte, while staying stable in size while orbiting
  const pad = 60;
  const bboxOf = (segs) => {
    let minx = 1e9, maxx = -1e9, miny = 1e9, maxy = -1e9;
    segs.forEach((s) => {
      [s.a, s.b].forEach((p) => {
        const q = project(p, base);
        minx = Math.min(minx, q[0]); maxx = Math.max(maxx, q[0]);
        miny = Math.min(miny, q[1]); maxy = Math.max(maxy, q[1]);
      });
    });
    return { minx, maxx, miny, maxy };
  };
  const fitS = (bb) => Math.min((W - 2 * pad) / ((bb.maxx - bb.minx) || 1), (H - 2 * pad) / ((bb.maxy - bb.miny) || 1));
  const bb = bboxOf(segs3);
  // fit envelope, like a side-chain compressor: the zoom-out that keeps rotated
  // content in view is instant; the zoom-in holds for a holdoff after the last
  // zoom-out and then releases slowly toward the canonical framing, so the camera
  // never pumps back and forth while a branch sweeps
  const nowMs = performance.now();
  const dtc = Math.min(0.1, Math.max(0, (nowMs - camFitPrev) / 1000));
  camFitPrev = nowMs;
  // EVERY zoom change eases — nothing snaps: zoom-out toward the content tracks at
  // a fast-but-smooth tau; zoom-in holds ~1.2 s after the last zoom-out and then
  // releases slowly toward the canonical framing (only when nothing is held), so
  // the camera never pumps and never zooms in / out too fast
  if (!camFitEnv.s) { camFitEnv.s = fitS(bb); camFitEnv.t = nowMs; }
  const held = rotAngles.some((v) => Math.abs(v) > 1e-3);
  const target = canon && !held ? fitS(bboxOf(canon)) : fitS(bb);
  if (target < camFitEnv.s - 1e-6) { camFitEnv.s += (target - camFitEnv.s) * Math.min(1, dtc / 0.2); camFitEnv.t = nowMs; }
  else if (nowMs - camFitEnv.t > 1200) camFitEnv.s += (target - camFitEnv.s) * Math.min(1, dtc / 3.5);
  const scale = camFitEnv.s;
  const center = [
    // jitter keeps the content CENTERED: pan is a manual-only gesture, so the
    // screen offset is suppressed in jitter mode (and never randomized into the view)
    pad + (W - 2 * pad - (bb.maxx - bb.minx) * scale) / 2 - bb.minx * scale + (on && camCtl.type !== 'jitter' ? camM.ox : 0),
    pad + (H - 2 * pad - (bb.maxy - bb.miny) * scale) / 2 - bb.miny * scale + (on && camCtl.type !== 'jitter' ? camM.oy : 0),
  ];
  return segs3.map((s) => ({
    a: camPt3(s.a, [0, 0, 0], pose, f, dist, scale, center),
    b: camPt3(s.b, [0, 0, 0], pose, f, dist, scale, center),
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

// ---- shared ii / iii skeleton : one topology, two embeddings ----
// ii (training) and iii (alignment) grow THE SAME tree: three primaries from the
// origin with identical topology and identical lengths. Only the branch DIRECTIONS
// differ — in ii they point wherever they grew (free, jittered), in iii every
// branch is snapped onto one of the three axes (aligned). buildAlign emits both
// embeddings per segment, so the ii→iii fold is a pure rotation of one skeleton and
// lands exactly on iii's tree at t=1.
// the topology stream (rng) is consumed in the old standalone treeIII's exact order
// (base length, roll, then per child axis / length ratio / energy decrement), so the
// aligned embedding — and therefore treeIII — is unchanged from before.
function buildAlign(sd) {
  const rng = mulberry32(sd); // topology: shared by BOTH embeddings
  const jr = mulberry32((sd ^ 0x9e3779b9) >>> 0); // free-direction jitter: ii embedding only
  const nodes = [];
  [0, 1, 2].forEach((pi) => {
    const base = 90 * (1 + (rng() * 2 - 1) * 0.35);
    const grow = (par, energy) => {
      if (energy <= 0) return;
      const r = rng();
      let n = 0;
      if (r < 0.08) n = 0; else if (r < 0.33) n = 1; else if (r < 0.63) n = 2; else if (r < 0.85) n = 3; else n = 4;
      for (let k = 0; k < n; k++) {
        const axisIdx = Math.floor(rng() * 3);
        const ratio = rng();
        const dec = 1 + Math.floor(rng() * 2);
        const len = Math.max(10, nodes[par].len * (0.78 + (ratio * 2 - 1) * 0.12));
        nodes.push({ par, pi, axisIdx, len });
        grow(nodes.length - 1, energy - dec);
      }
    };
    nodes.push({ par: -1, pi, axisIdx: pi, len: base });
    grow(nodes.length - 1, 12);
  });
  // emit the two embeddings: free (ii) directions from the jitter stream, aligned
  // (iii) directions on the axes; topology and lengths are shared
  const F = [], A = [], out = [];
  nodes.forEach((nd) => {
    let fd;
    if (nd.par < 0) {
      const v = [jr() * 2 - 1, jr() * 2 - 1, jr() * 2 - 1];
      const m = Math.hypot(v[0], v[1], v[2]) || 1;
      fd = [v[0] / m, v[1] / m, v[2] / m];
    } else {
      const pd = F[nd.par].dir;
      const j = [(jr() * 2 - 1) * 0.6, (jr() * 2 - 1) * 0.6, (jr() * 2 - 1) * 0.6];
      let v = [pd[0] + j[0], pd[1] + j[1], pd[2] + j[2]];
      const m = Math.hypot(v[0], v[1], v[2]) || 1;
      fd = [v[0] / m, v[1] / m, v[2] / m];
    }
    const ad = AX[nd.par < 0 ? nd.pi : nd.axisIdx];
    const fa = nd.par < 0 ? [0, 0, 0] : F[nd.par].b;
    const fb = [fa[0] + fd[0] * nd.len, fa[1] + fd[1] * nd.len, fa[2] + fd[2] * nd.len];
    const aa = nd.par < 0 ? [0, 0, 0] : A[nd.par].b;
    const ab = [aa[0] + ad[0] * nd.len, aa[1] + ad[1] * nd.len, aa[2] + ad[2] * nd.len];
    F.push({ dir: fd, b: fb });
    A.push({ b: ab });
    out.push({ fa, fb, aa, ab, par: nd.par, pi: nd.pi, dash: nd.pi === 1 });
  });
  return out;
}

// ---- ii · training : free-direction tangle — the free embedding of the shared skeleton ----
function treeFreeII(sd) {
  return buildAlign(sd).map((s) => ({ a: s.fa, b: s.fb, dash: false }));
}

// ---- iii · alignment : orthogonal stochastic tree — the aligned embedding of the
// shared skeleton, with the skewPrimary (pi 2) subtree hinged about the origin (its
// base) and the gapPrimary (pi 1) dashed, exactly as the old standalone treeIII ----
function treeIII(sd) {
  const skewPt = (p) => rotX(rotY(p, 0.4), 0.4 * 0.6);
  return buildAlign(sd).map((s) => (s.pi === 2
    ? { a: skewPt(s.aa), b: skewPt(s.ab), dash: s.dash }
    : { a: s.aa, b: s.ab, dash: s.dash }));
}

// the aligned tree as WORLD segs carrying its topology (par/pi), so one primary's
// whole subtree can be turned rigidly about the root (the alignment rotation)
function treeIIIWorld(sd) {
  const skewPt = (p) => rotX(rotY(p, 0.4), 0.4 * 0.6);
  return buildAlign(sd).map((s) => ({
    a: s.pi === 2 ? skewPt(s.aa) : s.aa,
    b: s.pi === 2 ? skewPt(s.ab) : s.ab,
    dash: s.dash, par: s.par, pi: s.pi,
  }));
}

// ---- iii-abl · misaligned abliteration : breaks, splits and slides ----
// entered by a direct copy of the iii view (the exact tree on screen, held rotations
// included, plus the camera pose). MIDI note-ons then break instead of rotate: the
// first breaks a solid primary off the root to a horizontal line at the top of the
// view, the second breaks the other solid primary so the two align and connect into
// one straight line; further note-ons split the dashed gap branch into equal parts
// (by path length) and graft one part per note-on at a random point of the solid
// tree, keeping the tree's orthogonal alignment (the misalignment lives in the
// break); once every part has
// migrated from the root, each further note-on cycles to the next part and holds it
// SLIDING over the solid tree as a random walk (a random child at every fork,
// backtracking at a dead end) under the previous scene's ADSR envelope, note-off
// easing it to a stop where it stands. Everything eases over ABL_DUR.
let abl = null;
const ablCam = { yaw: 0, pitch: 0 }; // camera pose copied from iii at entry
let ablSplit = 8; // max equal parts the gap branch splits into (slider 2..16)
let ablPalette = 'black'; // dotted-parts palette (#ablgrp select); standard is black
let ablDottedLW = 1; // separate stroke width for the dotted parts (#abllw slider)
const ABL_DUR = 0.5;
const smooth = (u) => u * u * (3 - 2 * u);

function ablInit(sd) {
  // the copied view: the tree exactly as iii shows it, held rotations included
  let base = treeIIIWorld(sd);
  for (let k = 0; k < 3; k++) if (rotAngles[k]) base = rotateBranch(base, k, rotAngles[k], rotAxes[k]);
  // chunk map for the dashed (gap) primary: its preorder segments split into
  // `ablSplit` contiguous parts of (near) equal path length
  const chunkOf = base.map(() => -1);
  const gapIdx = [];
  base.forEach((g, i) => { if (g.pi === 1) gapIdx.push(i); });
  const lens = gapIdx.map((i) => Math.hypot(base[i].b[0] - base[i].a[0], base[i].b[1] - base[i].a[1], base[i].b[2] - base[i].a[2]));
  const total = lens.reduce((s, v) => s + v, 0);
  const chunkFirst = [];
  let acc = 0, c = 0;
  gapIdx.forEach((gi, k) => {
    if (c === 0 || chunkFirst[c] == null) chunkFirst[c] = gi;
    chunkOf[gi] = c;
    acc += lens[k];
    if (acc >= (total * (c + 1)) / ablSplit - 1e-9 && c < ablSplit - 1) c++;
  });
  let ty = -1e9;
  base.forEach((g) => { ty = Math.max(ty, g.a[1], g.b[1]); });
  // break targets: primary k rotates about the root (the origin) until horizontal,
  // then slides to the top anchor; the second primary points the other way so the
  // two broken bases align and connect into one straight line
  const brk = [0, 1].map((k) => {
    const pi = k === 0 ? 0 : 2;
    const first = base.find((g) => g.pi === pi);
    const d = norm3([first.b[0] - first.a[0], first.b[1] - first.a[1], first.b[2] - first.a[2]]);
    const target = k === 0 ? [1, 0, 0] : [-1, 0, 0];
    // the angle comes from the UN-normalised cross (its length is sin of the
    // angle); normalising first would collapse every angle towards ~0.785
    const cr = cross3(d, target);
    const axis = norm3(cr);
    const ang = Math.atan2(Math.hypot(cr[0], cr[1], cr[2]), d[0] * target[0] + d[1] * target[1] + d[2] * target[2]);
    return { axis: Math.hypot(cr[0], cr[1], cr[2]) < 0.5 ? [1, 0, 0] : axis, ang };
  });
  // adjacency for the slide random walk: node -> child edges, the solid edge list,
  // and per-edge lengths
  const kids = {};
  const solid = [];
  const elen = base.map(() => 0);
  base.forEach((g, i) => {
    elen[i] = Math.hypot(g.b[0] - g.a[0], g.b[1] - g.a[1], g.b[2] - g.a[2]);
    if (g.pi === 1) return;
    solid.push(i);
    if (g.par >= 0) (kids[g.par] = kids[g.par] || []).push(i);
  });
  abl = {
    base, chunkOf, chunkFirst, brk,
    anchor: [0, ty + 60, 0],
    broken: [false, false], breakT: [1, 1],
    detached: 0, graft: [], graftT: [],
    // slide phase (once every part has left the root): each part walks the solid
    // tree as a random walk under the previous scene's ADSR
    kids, solid, elen, walk: [],
    sStarted: [], sOn: [], sAge: [], sVel: [], sV0: [], sRel: [],
    slideNote: {}, slideCycle: 0,
  };
}

// where a walking part's root is now: a point on its current solid edge, carried by
// that primary's break transform
function ablWalkPos(c) {
  const w = abl.walk[c];
  const g = abl.base[w.e];
  const p = [
    g.a[0] + (g.b[0] - g.a[0]) * w.t,
    g.a[1] + (g.b[1] - g.a[1]) * w.t,
    g.a[2] + (g.b[2] - g.a[2]) * w.t,
  ];
  const k = g.pi === 0 ? 0 : 1;
  return ablBreakPt(p, k, abl.breakT[k]);
}

// rigid break transform: rotate about the root by ang*e, then slide to the anchor
function ablBreakPt(p, k, u) {
  const e = smooth(u);
  const q = rotAxis(p, abl.brk[k].axis, abl.brk[k].ang * e);
  return [q[0] + abl.anchor[0] * e, q[1] + abl.anchor[1] * e, q[2] + abl.anchor[2] * e];
}

// graft transform: the chunk's root eases to its attachment point (then rides the
// walk path once its slide voice has started); the part keeps its orthogonal
// (axis-aligned) orientation — its local coords never turn
function ablGraftPt(p, c, u) {
  const e = smooth(u);
  const g = abl.graft[c];
  const home = abl.base[abl.chunkFirst[c]].a;
  let root;
  if (abl.sStarted[c] && u >= 1) {
    root = ablWalkPos(c);
  } else {
    root = [
      home[0] + (g.p[0] - home[0]) * e,
      home[1] + (g.p[1] - home[1]) * e,
      home[2] + (g.p[2] - home[2]) * e,
    ];
  }
  return [root[0] + p[0] - home[0], root[1] + p[1] - home[1], root[2] + p[2] - home[2]];
}



// detach chunk c: it grafts onto a random point of its walk path (the path of the
// solid tree it will later slide along). The part KEEPS the tree's orthogonal
// alignment — only its root moves; the misalignment lives in the break
function ablDetach(c) {
  const e = abl.solid[Math.floor(Math.random() * abl.solid.length)];
  const g = abl.base[e];
  const t = Math.random();
  let p = [g.a[0] + (g.b[0] - g.a[0]) * t, g.a[1] + (g.b[1] - g.a[1]) * t, g.a[2] + (g.b[2] - g.a[2]) * t];
  const k = g.pi === 0 ? 0 : 1;
  if (abl.broken[k]) p = ablBreakPt(p, k, 1);
  abl.walk[c] = { e, t, dir: 1 };
  abl.graft[c] = { p };
  abl.graftT[c] = 0;
}

// slide voices reuse the previous scene's envelope: attack ramps the speed up from 0
// at the part's current position, decay eases to the sustain speed while the note is
// held, release eases it back to 0 on note-off so the part stops smoothly and HOLDS
// where it reached
function startSlide(c) { abl.sStarted[c] = true; abl.sOn[c] = true; abl.sAge[c] = 0; abl.sVel[c] = 0; }
function releaseSlide(c) { abl.sOn[c] = false; abl.sV0[c] = abl.sVel[c]; abl.sRel[c] = 0; }
const ablColor = (i) => (PALETTES[ablPalette] || PALETTES.spectrum)[i % 4];

// the abl scene's world segs: base tree with broken primaries at the top line and
// detached chunks grafted onto the solid branches
function ablSegs(sd) {
  if (!abl) ablInit(sd);
  return abl.base.map((g, i) => {
    if (g.pi === 0 && abl.broken[0]) {
      return { a: ablBreakPt(g.a, 0, abl.breakT[0]), b: ablBreakPt(g.b, 0, abl.breakT[0]), dash: g.dash, par: g.par, pi: g.pi };
    }
    if (g.pi === 2 && abl.broken[1]) {
      return { a: ablBreakPt(g.a, 1, abl.breakT[1]), b: ablBreakPt(g.b, 1, abl.breakT[1]), dash: g.dash, par: g.par, pi: g.pi };
    }
    if (g.pi === 1) {
      const c = abl.chunkOf[i];
      // the dotted parts carry their palette colour so they read against the solids
      const col = c >= 0 ? ablColor(c) : undefined;
      if (c >= 0 && c < abl.detached) {
        return { a: ablGraftPt(g.a, c, abl.graftT[c]), b: ablGraftPt(g.b, c, abl.graftT[c]), dash: g.dash, par: g.par, pi: g.pi, color: col, width: ablDottedLW };
      }
      return { a: g.a, b: g.b, dash: g.dash, par: g.par, pi: g.pi, color: col, width: ablDottedLW };
    }
    return g;
  });
}

// ---- iii-slp · ungrokking sleeper agent ----
// entered with a FULL COPY of the state misaligned abliteration was left in (the
// broken primaries, the split parts and their positions) plus the camera pose. Then
// everything settles: the colours fade back to black and — once the fade is
// complete — the dotted lines become full lines. EXCEPT one part (the sleeper): it
// stays dotted and coloured, keeps moving very fast across BOTH remaining trees
// (the two broken primaries, joined at the anchor), and changes colour and
// direction on every note trigger — a chaotic impression.
let slp = null;
const slpCam = { yaw: 0, pitch: 0 };
const SLP_FADE = 1.5;  // colours fade back to black over this long
const SLP_SPEED = 260; // the sleeper's cruise speed (units/s) — very fast
const slpRandColor = () => `hsl(${(Math.random() * 360) | 0} 90% 55%)`;

// hex colour faded toward black by t (the settle fade)
function hexLerpBlack(h, t) {
  const a = parseInt(h.slice(1), 16);
  const r = ((a >> 16) & 255) * (1 - t), g = ((a >> 8) & 255) * (1 - t), b = (a & 255) * (1 - t);
  return `rgb(${r | 0},${g | 0},${b | 0})`;
}

function slpInit() {
  if (!abl) ablInit(seed);
  const s = JSON.parse(JSON.stringify(abl)); // the full copy of the last abl state
  s.fadeT = 0;
  s.solid = false;
  // per-chunk colour at copy time: the fade starts from it
  s.colors = {};
  s.chunkOf.forEach((c) => { if (c >= 0 && s.colors[c] == null) s.colors[c] = ablColor(c); });
  s.agentC = s.detached > 0 ? 0 : -1; // the sleeper: the first detached part
  s.agentColor = slpRandColor();
  // every other detached part FREEZES where the copy left it
  s.frozen = [];
  for (let c = 0; c < s.detached; c++) s.frozen[c] = slpWalkPos(s, c);
  // the two solid trees' roots: the anchor joins them, so the sleeper can cross
  s.roots = [];
  s.base.forEach((g, i) => { if (g.par === -1 && g.pi !== 1) s.roots.push(i); });
  slp = s;
}

// a walking part's root on its current edge, carried by the primary's break transform
function slpWalkPos(s, c) {
  const w = s.walk[c];
  if (!w) return s.base[s.chunkFirst[c]].a;
  const g = s.base[w.e];
  const p = [
    g.a[0] + (g.b[0] - g.a[0]) * w.t,
    g.a[1] + (g.b[1] - g.a[1]) * w.t,
    g.a[2] + (g.b[2] - g.a[2]) * w.t,
  ];
  const k = g.pi === 0 ? 0 : 1;
  return ablBreakPt(p, k, s.breakT[k]);
}

// one step of the sleeper's walk on the COMBINED graph: a random child at every
// fork, backtracking at a dead end, and at either root the OTHER tree's root joins
// the fork so the sleeper crosses both remaining trees
function slpStep(s, w, rem) {
  for (let guard = 0; guard < 16 && rem > 1e-9; guard++) {
    const len = s.elen[w.e] || 1;
    if (w.dir > 0) {
      const avail = (1 - w.t) * len;
      if (rem <= avail) { w.t += rem / len; rem = 0; break; }
      rem -= avail;
      const kids = s.kids[w.e] || [];
      if (kids.length) { w.e = kids[(Math.random() * kids.length) | 0]; w.dir = 1; w.t = 0; }
      else { w.dir = -1; w.t = 1; }
    } else {
      const avail = w.t * len;
      if (rem <= avail) { w.t -= rem / len; rem = 0; break; }
      rem -= avail;
      const P = s.base[w.e].par;
      if (P >= 0) { w.e = P; w.dir = -1; w.t = 1; }
      else {
        // at the origin / anchor both trees' root edges join the fork, preferring
        // the OTHER tree so the sleeper keeps crossing between them
        const opts = s.roots.filter((r) => r !== w.e);
        const kids = opts.length ? opts : s.roots;
        if (kids.length) { w.e = kids[(Math.random() * kids.length) | 0]; w.dir = 1; w.t = 0; }
        else { w.dir = 1; w.t = 0; }
      }
    }
  }
}

// a note trigger: the sleeper changes colour AND direction — it hops to the end of
// its current edge and takes a random branch there (the other tree's root joins the
// fork when it is at one)
function slpAgentTurn(s) {
  s.agentColor = slpRandColor();
  const w = s.walk[s.agentC];
  if (!w) return;
  const node = w.dir > 0 ? w.e : s.base[w.e].par;
  const moves = [];
  if (node < 0) {
    // at the origin / anchor: the OTHER tree's root edge, so a trigger always
    // changes direction AND crosses
    const opts = s.roots.filter((r) => r !== w.e);
    (opts.length ? opts : s.roots).forEach((r) => moves.push({ e: r, dir: 1, t: 0 }));
  } else {
    (s.kids[node] || []).forEach((c) => moves.push({ e: c, dir: 1, t: 0 }));
    if (s.base[node].par >= 0) moves.push({ e: node, dir: -1, t: 1 });
  }
  if (moves.length) {
    const mv = moves[(Math.random() * moves.length) | 0];
    w.e = mv.e; w.dir = mv.dir; w.t = mv.t;
  }
}

// the slp scene's world segs: the copied abl state settling — colours fade to
// black, then dotted → full — except the sleeper, which stays dotted, coloured and
// moving
function slpSegs() {
  if (!slp) slpInit(); // self-init, like ablSegs: journey hand-offs never see a blank scene
  const s = slp;
  const e = smooth(s.fadeT);
  return s.base.map((g, i) => {
    if (g.pi === 0 && s.broken[0]) {
      return { a: ablBreakPt(g.a, 0, s.breakT[0]), b: ablBreakPt(g.b, 0, s.breakT[0]), dash: g.dash, par: g.par, pi: g.pi };
    }
    if (g.pi === 2 && s.broken[1]) {
      return { a: ablBreakPt(g.a, 1, s.breakT[1]), b: ablBreakPt(g.b, 1, s.breakT[1]), dash: g.dash, par: g.par, pi: g.pi };
    }
    if (g.pi === 1) {
      const c = s.chunkOf[i];
      const home = s.base[s.chunkFirst[c]].a;
      if (c === s.agentC) {
        const root = slpWalkPos(s, c);
        return {
          a: [root[0] + g.a[0] - home[0], root[1] + g.a[1] - home[1], root[2] + g.a[2] - home[2]],
          b: [root[0] + g.b[0] - home[0], root[1] + g.b[1] - home[1], root[2] + g.b[2] - home[2]],
          dash: true, color: s.agentColor, par: g.par, pi: g.pi,
        };
      }
      const detached = c >= 0 && c < s.detached;
      const root = detached ? s.frozen[c] : home;
      const col = s.solid ? '#000' : hexLerpBlack(s.colors[c] || '#000', e);
      return {
        a: [root[0] + g.a[0] - home[0], root[1] + g.a[1] - home[1], root[2] + g.a[2] - home[2]],
        b: [root[0] + g.b[0] - home[0], root[1] + g.b[1] - home[1], root[2] + g.b[2] - home[2]],
        dash: s.solid ? false : g.dash, color: col, par: g.par, pi: g.pi,
      };
    }
    return g;
  });
}

// turn one primary's whole subtree rigidly about an arbitrary axis through the
// origin (the root stays fixed; the axis is picked per activation, so the branch
// can swing in any direction in 3D)
function rotateBranch(segs, which, ang, axis) {
  if (which < 0 || !ang) return segs;
  const ax = axis && Math.hypot(axis[0], axis[1], axis[2]) > 0.5 ? axis : [0, 1, 0];
  return segs.map((g) => {
    if (g.pi !== which) return g;
    return { a: rotAxis(g.a, ax, ang), b: rotAxis(g.b, ax, ang), dash: g.dash, par: g.par, pi: g.pi };
  });
}

// ---- live 3D tree (exhibiting intelligence) : branches retreat & regrow ----
// a MUTABLE 3D tree; on a timer a random branch retreats 2-5 levels and a new
// branch regrows from a leaf, so the tree is constantly changing. It is rendered
// in TRUE 3D through the perspective camera (never the flat projection).
let treeCtl = { speed: 40, size: 3, mult: 1, complexity: 3, collapse: 'shrink', grow: 'burst', palette: 'spectrum', dash: 'solid', polyN: 4 };
let liveTree = null;
let mFadeColors = true; // phase-0 option: fade the poly colours out before folding
let dbgOn = false; // top-bar debug toggle: log live-tree stats to the console
let dbgPrev = 0;

// colour palettes for the polysemanticity mutation; 'black' keeps everything
// monochrome, the others give the simultaneous divergent branches distinct hues
const PALETTES = {
  black: ['#000', '#000', '#000', '#000'],
  spectrum: ['#1565c0', '#c62828', '#2e7d32', '#ef6c00'],
  ice: ['#0d47a1', '#00838f', '#455a64', '#7b1fa2'],
  ember: ['#bf360c', '#e65100', '#f9a825', '#4e342e'],
};
const paletteColor = (i) => (PALETTES[treeCtl.palette] || PALETTES.spectrum)[i % 4];
// line flavours: solid plus four dotted/dashed patterns
const DASHES = { solid: [], dot: [2, 4], dash: [7, 4], dotdot: [7, 3, 2, 3], long: [11, 5] };
const dashArr = (flav) => DASHES[flav] || DASHES.solid;

const easeBurst = (g) => { const c = 1.7, t = g - 1; return 1 + (c + 1) * t * t * t + c * t * t; };
const easeSprout = (g) => 1 - (1 - g) * (1 - g);
const growEase = (g) => (treeCtl.grow === 'burst' ? easeBurst(g) : treeCtl.grow === 'sprout' ? easeSprout(g) : g);

function liveTreeMake(sd) {
  const rng = mulberry32(sd);
  const segs = [];
  const tree = { rng, segs, timer: 0, target: 0, alive: 0 };
  // seed from the EXACT ii (training) 3D tangle; store dir/len so regrowth can
  // continue with the SAME morphology formula (treeFreeII), only from a new seed,
  // so new branches read as the same bush / genus
  const key = (p) => p[0].toFixed(3) + ',' + p[1].toFixed(3) + ',' + p[2].toFixed(3);
  const base = treeFreeII(sd);
  const idxOfB = new Map();
  base.forEach((s, i) => { const k = key(s.b); if (!idxOfB.has(k)) idxOfB.set(k, i); });
  base.forEach((s) => {
    const pk = idxOfB.get(key(s.a));
    const par = pk != null && pk < segs.length ? pk : -1;
    const d = [s.b[0] - s.a[0], s.b[1] - s.a[1], s.b[2] - s.a[2]];
    const m = Math.hypot(d[0], d[1], d[2]) || 1;
    segs.push({ par, a: s.a, b: s.b, depth: par >= 0 ? segs[par].depth + 1 : 0, dir: [d[0] / m, d[1] / m, d[2] / m], len: m, g: 1, d: 0, die: false });
  });
  tree.target = segs.length;
  tree.alive = segs.length;
  // headroom above the target so regrowth can top the tree back up even for large
  // seeds (a fixed cap would block regrowth and let the tree shrink)
  tree.cap = Math.max(900, Math.ceil(segs.length * 1.15) + 50);
  // grow a new branch continuing a parent's direction/length with the treeFreeII
  // child formula. The cap is on the LIVE count (not the total incl. dead), so
  // piled-up dead segments can never block regrowth and drain the tree.
  const growFrom = (idx, energy, g, budget, fork, col) => {
    const s = segs[idx];
    if (energy <= 0 || tree.alive >= tree.cap || (budget && budget.left <= 0)) return;
    const roll = rng();
    let n = 0;
    if (roll < 0.1) n = 0; else if (roll < 0.4) n = 1; else if (roll < 0.7) n = 2; else if (roll < 0.9) n = 3; else n = 4;
    if (fork && n < 2) n = 2;
    for (let k = 0; k < n; k++) {
      if ((!fork && budget && budget.left <= 0) || tree.alive >= tree.cap) return;
      const j = [(rng() * 2 - 1) * 0.6, (rng() * 2 - 1) * 0.6, (rng() * 2 - 1) * 0.6];
      let d = [s.dir[0] + j[0], s.dir[1] + j[1], s.dir[2] + j[2]];
      const m = Math.hypot(d[0], d[1], d[2]) || 1;
      d = [d[0] / m, d[1] / m, d[2] / m];
      // same child-length formula as the shared skeleton's free embedding, so regrown
      // branches keep reading as the same bush / genus as the seed tree
      const nl = Math.max(10, s.len * (0.78 + (rng() * 2 - 1) * 0.12));
      segs.push({ par: idx, a: s.b, b: [s.b[0] + d[0] * nl, s.b[1] + d[1] * nl, s.b[2] + d[2] * nl], depth: s.depth + 1, dir: d, len: nl, g: g == null ? 1 : g, d: 0, die: false, poly: col == null ? -1 : col });
      tree.alive++;
      if (budget) budget.left--;
      growFrom(segs.length - 1, energy - (1 + Math.floor(rng() * 2)), g, budget, false, col);
    }
  };
  tree.growFrom = growFrom;
  return tree;
}

function liveChildren(tree) {
  const kids = tree.segs.map(() => []);
  tree.segs.forEach((s, i) => { if (s.par >= 0 && kids[s.par]) kids[s.par].push(i); });
  return kids;
}

// live-tree stats for the debug toggle: alive / forking / total / target
function treeStats(tree) {
  const s = tree.segs;
  const aliveIdx = s.map((x, i) => i).filter((i) => !s[i].die);
  const kids = {};
  aliveIdx.forEach((i) => { if (s[i].par >= 0 && !s[s[i].par].die) (kids[s[i].par] = kids[s[i].par] || []).push(i); });
  const forks = aliveIdx.filter((i) => (kids[i] || []).length >= 2).length;
  return { alive: aliveIdx.length, forks, total: s.length, target: tree.target };
}

// one change event: retreat a random branch 2-5 levels, regrow from a leaf
function liveEvent(tree) {
  const { rng, segs } = tree;
  const kids = liveChildren(tree);
  const alive = segs.map((s, i) => i).filter((i) => !segs[i].die);
  tree.alive = alive.length; // recompute from the array; the counter can drift
  if (!alive.length) return;
  // ---- polysemanticity mutation (ii-poly): reuse the retreat, then sprout up to
  // polyN divergent, differently-coloured branches on one branch; after a short
  // grow window keep one and collapse the rest with the chosen collapse mode
  if (MOVEMENTS[movement] && MOVEMENTS[movement].poly) {
    tree.polyCd = (tree.polyCd == null ? 6 : tree.polyCd) - 1;
    if (tree.poly) {
      tree.poly.t++;
      if (tree.poly.t >= 6) {
        // collapse every DISCARDED branch's whole subtree (root + twigs), so no
        // child is left orphaned/floating; the kept branch survives intact
        const kidsNow = {};
        segs.forEach((s, i) => { if (s.par >= 0) (kidsNow[s.par] = kidsNow[s.par] || []).push(i); });
        const kill = (id) => { (kidsNow[id] || []).forEach((c) => { if (!segs[c].die) { segs[c].die = true; tree.alive--; kill(c); } }); };
        const keepId = tree.poly.ids[Math.floor(rng() * tree.poly.ids.length)];
        tree.poly.ids.forEach((id) => { if (id !== keepId && segs[id] && !segs[id].die) { segs[id].die = true; tree.alive--; kill(id); } });
        tree.poly = null;
      }
    } else if (tree.polyCd <= 0) {
      const br = alive.filter((i) => segs[i].depth > 0);
      const n0 = br[Math.floor(rng() * br.length)];
      const base = segs[n0];
      // the multiplier scales the divergent sprout burst too, so polysemanticity
      // responds to it as chunkily as its retreat (capped to stay readable)
      const cnt = Math.min(12, Math.max(2, Math.round(treeCtl.polyN * treeCtl.mult)));
      const ids = [];
      for (let k = 0; k < cnt; k++) {
        const v = [rng() * 2 - 1, rng() * 2 - 1, rng() * 2 - 1];
        const m = Math.hypot(v[0], v[1], v[2]) || 1;
        const d = [v[0] / m, v[1] / m, v[2] / m];
        const nl = Math.max(10, base.len * 0.8);
        segs.push({ par: n0, a: base.b, b: [base.b[0] + d[0] * nl, base.b[1] + d[1] * nl, base.b[2] + d[2] * nl], depth: base.depth + 1, dir: d, len: nl, g: 0, d: 0, die: false, poly: k });
        const id = segs.length - 1;
        ids.push(id);
        tree.alive++;
        tree.growFrom(id, treeCtl.complexity + 2, 0, null, false, k);
      }
      tree.poly = { ids, t: 0 };
      tree.polyCd = 8 + Math.floor(rng() * 8);
    }
  }
  // retreat: prune LEAVES from a random branch's subtree, working downward. A
  // segment is only removed once it has no living children left, so a branch is
  // never cut mid-way and no child is ever orphaned.
  // retreat amount = multiplier × retreat depth: a bigger, chunkier change per event
  const removedCount = Math.max(1, Math.round(treeCtl.mult * treeCtl.size));
  // retreat only in the OUTER CANOPY (deep segments) so the trunk / mid skeleton
  // is never eroded and the tree keeps its volume instead of collapsing to a dot
  const deep = alive.filter((i) => segs[i].depth >= 3);
  const cand = deep.length ? deep : alive.filter((i) => segs[i].depth > 0);
  const root = cand.length ? cand[Math.floor(rng() * cand.length)] : alive[Math.floor(rng() * alive.length)];
  const sub = [];
  const st = [root];
  const seen = new Set([root]);
  while (st.length) { const i = st.pop(); sub.push(i); kids[i].forEach((c) => { if (!seen.has(c)) { seen.add(c); st.push(c); } }); }
  let removed = 0, forksRemoved = 0;
  for (let s = 0; s < removedCount; s++) {
    // a leaf in the subtree: alive, not dying, and no living children
    const leaf = sub.find((i) => !segs[i].die && kids[i].every((c) => segs[c].die));
    if (leaf == null) break;
    if ((kids[leaf] || []).length >= 2) forksRemoved++; // a fork point was removed
    segs[leaf].die = true;
    tree.alive--;
    removed++;
  }
  // re-add the SAME amount that was removed (and, as often as forks were removed,
  // forked entries) so the total and the branching character are restored; the
  // regrowth may land as one big forky branch or as several small ones (random
  // leaves). never below the target density either
  const aliveNow = tree.alive;
  const deficit = Math.max(0, (tree.target || segs.length) - aliveNow);
  const budget = { left: Math.max(removed, deficit) };
  let guard = 0;
  while (budget.left > 0 && guard++ < 16 + forksRemoved) {
    const live = segs.map((s, i) => i).filter((i) => !segs[i].die);
    const leaves = live.filter((i) => (!kids[i] || !kids[i].length) && segs[i].depth > 0);
    const src = leaves.length ? leaves[Math.floor(rng() * leaves.length)] : live[Math.floor(rng() * live.length)];
    if (src == null) break;
    tree.growFrom(src, treeCtl.complexity + 5, 0, budget, true);
  }
  // guaranteed fill: if the branch growth left budget unspent, add single segments
  // (continuing a random leaf's morphology) until the deficit is closed, so alive
  // always returns to target and the tree can never drift downward
  let fill = 0;
  while (budget.left > 0 && fill++ < 200) {
    const live = segs.map((s, i) => i).filter((i) => !segs[i].die);
    if (!live.length) break;
    const leaves = live.filter((i) => (!kids[i] || !kids[i].length) && segs[i].depth > 0);
    const src = (leaves.length ? leaves : live)[Math.floor(rng() * (leaves.length ? leaves.length : live.length))];
    const s = segs[src];
    const j = [(rng() * 2 - 1) * 0.6, (rng() * 2 - 1) * 0.6, (rng() * 2 - 1) * 0.6];
    let d = [s.dir[0] + j[0], s.dir[1] + j[1], s.dir[2] + j[2]];
    const m = Math.hypot(d[0], d[1], d[2]) || 1;
    d = [d[0] / m, d[1] / m, d[2] / m];
    // same child-length formula as the shared skeleton's free embedding (as growFrom)
    const nl = Math.max(10, s.len * (0.78 + (rng() * 2 - 1) * 0.12));
    segs.push({ par: src, a: s.b, b: [s.b[0] + d[0] * nl, s.b[1] + d[1] * nl, s.b[2] + d[2] * nl], depth: s.depth + 1, dir: d, len: nl, g: 0, d: 0, die: false });
    tree.alive++;
    budget.left--;
  }
  if (dbgOn) rslog('event', 'removed', removed, 'deficit', deficit, 'alive', tree.alive, 'cap', tree.cap, 'budgetLeft', budget.left);
}

// advance the tree and return it projected in 3D (through the orbit camera)
function liveTreeFrame(tree, dt) {
  tree.timer += dt * (treeCtl.speed / 100);
  if (tree.timer > 0.45) { tree.timer = 0; liveEvent(tree); }
  const rate = Math.min(1, dt * 3);
  tree.segs.forEach((s) => {
    s.g += (1 - s.g) * rate;
    s.d += ((s.die ? 1 : 0) - s.d) * Math.min(1, dt * 2.5);
  });
  // prune fully-dead segments (remap parents) once they pile up. Mutate the SAME
  // array in place — reassigning tree.segs would orphan the growth closure, which
  // still pushes to the old array, so regrowth would silently stop and the tree
  // could never recover.
  const dead = tree.segs.filter((s) => s.d >= 0.99).length;
  if (dead > 60) {
    const map = new Map();
    const keep = [];
    tree.segs.forEach((s, i) => { if (s.d < 0.99) { map.set(i, keep.length); keep.push(s); } });
    const remapped = keep.map((s) => ({ ...s, par: s.par >= 0 && map.has(s.par) ? map.get(s.par) : -1 }));
    tree.segs.length = 0;
    remapped.forEach((s) => tree.segs.push(s));
  }
  const segs3 = tree.segs.filter((s) => s.d < 0.99).map((s) => {
    const L = growEase(s.g) * (1 - s.d);
    let bx = s.a[0] + (s.b[0] - s.a[0]) * L;
    let by = s.a[1] + (s.b[1] - s.a[1]) * L;
    let bz = s.a[2] + (s.b[2] - s.a[2]) * L;
    if (treeCtl.collapse === 'explode') { // fling the dying segment outward
      bx += (s.b[0] - s.a[0]) * s.d * 2; by += (s.b[1] - s.a[1]) * s.d * 2; bz += (s.b[2] - s.a[2]) * s.d * 2;
    } else if (treeCtl.collapse === 'fold') { // collapse onto its own start (fold back)
      bx += (s.a[0] - bx) * s.d * 0.5; by += (s.a[1] - by) * s.d * 0.5; bz += (s.a[2] - bz) * s.d * 0.5;
    }
    const isPoly = s.poly != null && s.poly >= 0;
    return {
      a: [s.a[0], s.a[1], s.a[2]], b: [bx, by, bz],
      dash: isPoly ? dashArr(treeCtl.dash) : s.dash,
      color: isPoly ? paletteColor(s.poly) : undefined,
    };
  });
  // same projection path as ii (camRender) so the hand-off view is identical
  return camRender(segs3);
}

const norm3 = (v) => { const m = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / m, v[1] / m, v[2] / m]; };
const cross3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
// Rodrigues rotation of v about a unit axis by ang
function rotAxis(v, axis, ang) {
  const c = Math.cos(ang), s = Math.sin(ang);
  const d = axis[0] * v[0] + axis[1] * v[1] + axis[2] * v[2];
  const cx = axis[1] * v[2] - axis[2] * v[1], cy = axis[2] * v[0] - axis[0] * v[2], cz = axis[0] * v[1] - axis[1] * v[0];
  return [v[0] * c + cx * s + axis[0] * d * (1 - c), v[1] * c + cy * s + axis[1] * d * (1 - c), v[2] * c + cz * s + axis[2] * d * (1 - c)];
}
const rotAbout = (p, H, axis, ang) => { const q = [p[0] - H[0], p[1] - H[1], p[2] - H[2]]; const r = rotAxis(q, axis, ang); return [H[0] + r[0], H[1] + r[1], H[2] + r[2]]; };
// palette colour faded toward black during phase 0 (when the fade option is on)
function fadeColor(i, t) {
  const f = Math.max(0, 1 - t / M_P0);
  const base = PALETTES[treeCtl.palette] || PALETTES.spectrum;
  const c = base[i % 4];
  const r = parseInt(c.slice(1, 3), 16) * f, g = parseInt(c.slice(3, 5), 16) * f, b = parseInt(c.slice(5, 7), 16) * f;
  return `rgb(${r | 0},${g | 0},${b | 0})`;
}

// phase bounds for the ii→iii transition
const M_P0 = 0.15, M_P1 = 0.8;

// ii → iii in TRUE 3D: hold the live tree (phase 0, optional colour fade), fold the
// branches into the orthogonal grid one at a time (phase 1), then twist one base
// branch on its hinge leaving a dotted copy of the original (phase 2)
function morphIII3(t) {
  const segs = morphSegs;
  const n = segs.length;
  const fold = Math.max(0, Math.min(1, (t - M_P0) / (M_P1 - M_P0)));
  const out = [];
  const ends = new Array(n);
  // fold order: origin root (creation order) or leaves (reversed); next (sequence)
  // or random (shuffled). each branch's START is anchored to its parent's CURRENT
  // end, so the whole structure below a folding point moves along and no branch
  // ever floats / disconnects.
  const order = segs.map((_, i) => i);
  const tf = document.getElementById('tfold');
  const opt = tf ? tf.value : 'root-next';
  if (opt.indexOf('leaves') === 0) order.reverse();
  if (opt.indexOf('random') > 0) {
    const rr = mulberry32(1234);
    for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(rr() * (i + 1)); const tmp = order[i]; order[i] = order[j]; order[j] = tmp; }
  }
  const rank = new Array(n);
  order.forEach((idx, k) => { rank[idx] = k / n; });
  for (let i = 0; i < n; i++) {
    const s = segs[i];
    const e = Math.max(0, Math.min(1, (fold - rank[i] * 0.7) / 0.3));
    const ee = e * e * (3 - 2 * e);
    const L = (a, b) => [a[0] + (b[0] - a[0]) * ee, a[1] + (b[1] - a[1]) * ee, a[2] + (b[2] - a[2]) * ee];
    const bEnd = L(s.fb, s.ab);
    const aStart = s.par >= 0 && ends[s.par] ? ends[s.par] : L(s.fa, s.aa);
    ends[i] = bEnd;
    const col = s.poly >= 0 ? (mFadeColors && t < M_P0 ? fadeColor(s.poly, t) : paletteColor(s.poly)) : undefined;
    // the gap primary dashes on exactly as its segments land on the grid, so t=0
    // matches ii (all solid) and t=1 matches treeIII (gap dashed) with no pops
    out.push({ a: aStart, b: bEnd, dash: s.dash && ee >= 1, color: col });
  }
  if (t > M_P1) {
    const tw = (t - M_P1) / (1 - M_P1);
    // hinge target: the skewPrimary (pi===2) subtree of a shared-skeleton morph —
    // its hinge skew is ramped in so the transition completes EXACTLY onto iii —
    // otherwise (live-tree morph) the first root twists on its own hinge
    let hinge = morphSegs.findIndex((s) => s.par < 0 && s.pi === 2);
    const skewMode = hinge >= 0;
    if (!skewMode) hinge = morphSegs.findIndex((s) => s.par < 0);
    if (hinge >= 0) {
      let H = null, axis = null;
      if (!skewMode) {
        H = out[hinge].a;
        const dir = norm3([out[hinge].b[0] - H[0], out[hinge].b[1] - H[1], out[hinge].b[2] - H[2]]);
        axis = norm3(cross3(dir, [0, 1, 0]));
        // a hinge aligned with the reference axis would cross to zero and shrink
        // the subtree instead of rotating it — fall back to the x axis
        if (Math.hypot(axis[0], axis[1], axis[2]) < 0.5) axis = [1, 0, 0];
      }
      const kids = {};
      morphSegs.forEach((s, i) => { if (s.par >= 0) (kids[s.par] = kids[s.par] || []).push(i); });
      const sub = []; const st = [hinge]; const seen = new Set([hinge]);
      while (st.length) { const i = st.pop(); sub.push(i); (kids[i] || []).forEach((c) => { if (!seen.has(c)) { seen.add(c); st.push(c); } }); }
      // no dotted copy: a ghost branch that pops in and fades out read as an extra
      // artifact, so the hinge simply ramps the skew into place and the final frame
      // is exactly the target tree
      sub.forEach((i) => {
        if (skewMode) {
          // ramp the skewPrimary hinge: rotY then rotX about the origin (the
          // primary's base), ending exactly at treeIII's skew when tw = 1
          out[i].a = rotX(rotY(out[i].a, 0.4 * tw), 0.24 * tw);
          out[i].b = rotX(rotY(out[i].b, 0.4 * tw), 0.24 * tw);
        } else {
          out[i].a = rotAbout(out[i].a, H, axis, tw * 0.8); // rotates on its hinge, does not deform
          out[i].b = rotAbout(out[i].b, H, axis, tw * 0.8);
        }
      });
    }
  }
  return out;
}

// project the phased 3D morph to the screen: orbit camera when on, else settle onto
// iii's alignment pose as the fold completes (the wobble keeps the fold alive
// mid-transition and vanishes at both ends), so the final frame is exactly the iii
// view — tree AND camera — not just the tree
function morphIII(t) {
  const out = morphIII3(t);
  if (camCtl.on) return camRender(out);
  const bp = basePose();
  const k = t * t * (3 - 2 * t); // smoothstep settle factor
  return fit3(out, {
    ...CAM_III,
    yaw: bp.yaw + (CAM_III.yaw - bp.yaw) * k + Math.sin(t * Math.PI) * 0.25,
    pitch: bp.pitch + (CAM_III.pitch - bp.pitch) * k,
    dist: bp.dist + (CAM_III.dist - bp.dist) * k,
  }, W, H, 60);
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
      dash: s.dash, // keep the source field's dashes (see lerpList)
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
  // the arrival target of ii→iii IS iii's settled view: same geometry, same pose AND
  // full density (no resample), so journeying ii→iii → iii renders the exact settled
  // image — a thinned resampled list read as an intermediary frame on `next`
  if (key === 'ii-iii') return fit3(treeIII(seed), CAM_III, W, H, 60);
  return e.build(seed); // full density: never thin a dense field for the journey
}

function lerpList(A, B, t) {
  if (A.length !== B.length) B = resample(B, A.length); // equalise only when counts differ
  return A.map((s, i) => {
    const g = B[i];
    return {
      a: [s.a[0] + (g.a[0] - s.a[0]) * t, s.a[1] + (g.a[1] - s.a[1]) * t],
      b: [s.b[0] + (g.b[0] - s.b[0]) * t, s.b[1] + (g.b[1] - s.b[1]) * t],
      // keep the source field's dashes: dropping them made the gap primary flash
      // solid for the whole journey and snap back dashed on settle
      dash: s.dash,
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
  // per-scene camera preset: recall the assignment saved for this scene
  const pnScene = camScene[movement];
  if (pnScene && camPresets[pnScene]) camApplyPreset(pnScene);
  animT0 = millis() / 1000; // the new movement's ambient animation starts here
  document.getElementById('movement').value = target;
  // NOTE: no loadAnim here — the user's animation effects (motion/tint/ink/...)
  // persist across navigation; only the field crossfades.
  // every branch clears the other animation modes, or a stale tween/fade keeps
  // draw() in the wrong branch and the canvas never reaches the new phase.
  tweenActive = false;
  fadeActive = false;
  camPh = 0; // each movement starts at its base pose (no leftover orbit offset)
  camFitEnv.s = 0; // and the fit envelope starts fresh too
  camAnchor.yaw = 0; camAnchor.pitch = 0; // a fresh movement carries no type anchor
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
  // the live tree is a stateful simulation, not a field morph: enter it directly
  // polysemanticity shares the SAME live tree and camera as ii-int: entering it
  // preserves the current tree/view and just starts the poly mutation
  if (target === 'ii-poly') {
    if (!liveTree) liveTree = liveTreeMake(seed);
    seqActive = false;
    journeyActive = false;
    tweenActive = false;
    trackAnim = false;
    rslog('navigate -> ii-poly (preserve tree/cam)');
    syncTransUI();
    redraw();
    return;
  }
  if (target === 'ii-int') {
    // arriving from ii: inherit ii's exact camera view so the hand-off is seamless
    // (camOri is the orientation the camera is actually at — manual or automatic)
    if (fromKey === 'ii') {
      treeCam = { yaw: camOriYaw, pitch: camOriPitch };
    }
    liveTree = liveTreeMake(seed);
    camPh = 0;
    seqActive = false;
    journeyActive = false;
    tweenActive = false;
    trackAnim = false;
    rslog('navigate -> ii-int (live tree)', fromKey === 'ii' ? 'cam copied' : '');
    syncTransUI();
    redraw();
    return;
  }
  if (target === 'iii-abl') {
    // direct copy of the whole view: the abl scene is built from the exact tree on
    // screen (held rotations included) and the camera pose delta is copied over
    ablInit(seed);
    ablCam.yaw = camOriYaw - CAM_III.yaw;
    ablCam.pitch = camOriPitch - CAM_III.pitch;
    rslog('navigate -> iii-abl (view copied)');
    syncTransUI();
    redraw();
    return;
  }
  if (target === 'iii-slp') {
    // full copy of the state misaligned abliteration was left in, plus the view
    slpInit();
    slpCam.yaw = camOriYaw - CAM_III.yaw;
    slpCam.pitch = camOriPitch - CAM_III.pitch;
    rslog('navigate -> iii-slp (abl state copied)');
    syncTransUI();
    redraw();
    return;
  }
  if (m.morph) {
    // the i→ii attractor starts from the wrong-preset field, so the pre-lerp
    // target is i-wrong (not base i) — entering from wrong preset goes straight
    // into the attractor without resetting the state.
    const src = m.morph === 'i-ii' ? 'i-wrong' : 'ii';
    // arriving at ii→iii from a live-tree track: inherit the polysemanticity camera
    // so the view is continuous, and morph the tree that is ON SCREEN into the
    // canonical ii tree first (the pre-lerp below) — the fold itself always runs on
    // the shared skeleton, so it lands exactly on iii whatever the entry was
    const fromLive = m.morph === 'iii' && (fromKey === 'ii-poly' || fromKey === 'ii-int');
    if (fromLive && liveTree) {
      treeCam = { yaw: camOriYaw, pitch: camOriPitch };
    }
    if (m.morph === 'i-ii') { itoII = m.build(seed); cur3 = null; transPh = 0; transRotCur = 0; }
    else { morphSegs = m.build(seed); cur3 = null; }
    const steps = [];
    if (fromLive && liveTree) {
      steps.push({ kind: 'lerp', a: resample(liveTreeFrame(liveTree, 0), JN), b: resample(MOVEMENTS[src].build(seed), JN) });
    } else {
      // the pre-lerp only makes sense from a drawable lattice field: morph entries
      // (i→ii / ii→iii) build internal structures, not {a,b} lists, so entering a
      // transition FROM another transition cuts straight into it instead of crashing
      const curList = cur.build ? cur.build(seed) : null;
      const lerpOk = Array.isArray(curList) && curList.length > 0 && curList[0] && curList[0].a;
      if (cur.key !== src && lerpOk) steps.push({ kind: 'lerp', a: resample(curList, JN), b: resample(MOVEMENTS[src].build(seed), JN) });
    }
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
  const tree = movement === 'ii-int' || movement === 'ii-poly';
  const poly = movement === 'ii-poly';
  // during a transition (or on a live-tree track) the generic effect rows are
  // replaced: transitions show the phase groups, the tree tracks show #treegrp.
  const fx = document.getElementById('fxrows');
  if (fx) fx.style.display = (morph || tree) ? 'none' : 'flex';
  const tr = document.getElementById('trans');
  if (tr) tr.style.display = MOVEMENTS[movement].morph === 'i-ii' ? 'flex' : 'none';
  const t3 = document.getElementById('trans3');
  if (t3) t3.style.display = MOVEMENTS[movement].morph === 'iii' ? 'flex' : 'none';
  const tg = document.getElementById('treegrp');
  if (tg) tg.style.display = tree ? 'flex' : 'none';
  // the alignment branch-rotation group belongs to the base alignment view only;
  // the abliteration parts slider belongs to the misaligned abliteration scene
  // the alignment rotation group carries the branch buttons on iii, and the slide
  // envelope + speed sliders on iii-abl (the slide voices reuse that envelope); the
  // branch buttons themselves belong to the base alignment view only
  const rg = document.getElementById('rotgrp');
  if (rg) rg.style.display = (movement === 'iii' || movement === 'iii-abl') ? 'flex' : 'none';
  const rgLabel = rg && rg.querySelector('.glabel');
  if (rgLabel) rgLabel.textContent = movement === 'iii-abl' ? 'abliteration · slide envelope' : 'alignment · branch rotation';
  for (let k = 1; k <= 3; k++) {
    const b = document.getElementById('rot' + k);
    if (b) b.style.display = movement === 'iii' ? '' : 'none';
  }
  const ag = document.getElementById('ablgrp');
  if (ag) ag.style.display = movement === 'iii-abl' ? 'flex' : 'none';
  // the abl scene drops the tint / ink / length effect rows (not needed here); the
  // dotted parts get their palette in #ablgrp instead
  const ablScene = movement === 'iii-abl';
  ['fx-tint', 'fx-ink', 'fx-len'].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.style.display = ablScene ? 'none' : '';
  });
  syncRotUI();
  // within #treegrp, show the controls that apply to the current track and hide
  // the redundant ones (poly swaps retreat/complexity/grow for palette/dash/count)
  const showCtl = (id, on) => { const el = document.getElementById(id); const l = el && el.closest('label'); if (l) l.style.display = on ? '' : 'none'; };
  showCtl('tspeed', true);
  showCtl('tcollapse', true);
  showCtl('tsize', !poly);
  showCtl('tmult', true);
  showCtl('tcomplex', !poly);
  showCtl('tgrow', !poly);
  showCtl('tpalette', poly);
  showCtl('tdash', poly);
  showCtl('tpn', poly);
  // the orbit-camera group is a view control for the settled movements and the
  // live tree; not needed during the i family or while a morph transition runs
  const cg = document.getElementById('camgrp');
  if (cg) cg.style.display = (HATCH_KEYS.has(movement) || (morph && MOVEMENTS[movement].morph !== 'iii')) ? 'none' : 'flex';
  const pb = document.getElementById('play');
  if (pb) pb.textContent = transPlaying ? 'pause' : 'play';
  syncPhaseUI();
}

// ---- alignment branch rotation : buttons + MIDI ----
// the active branch's button is filled; clicking it stops it, clicking another
// selects that branch instead (one branch turns at a time)
function setRot(which) {
  // starting a voice: the envelope attacks from zero speed at the branch's CURRENT
  // position (no jump), and every activation picks a new random axis + sense
  if (which >= 0) {
    rotVoice[which] = true;
    rotAge[which] = 0;
    rotVel[which] = 0;
    rotDirs[which] = Math.random() < 0.5 ? 1 : -1;
    const v = [Math.random() * 2 - 1, Math.random() * 2 - 1, Math.random() * 2 - 1];
    const m = Math.hypot(v[0], v[1], v[2]) || 1;
    rotAxes[which] = [v[0] / m, v[1] / m, v[2] / m];
  } else if (rotCtl.which >= 0) releaseRot(rotCtl.which); // stop / note-off
  rotCtl.which = which;
  syncRotUI();
}
// note-off / stop for one branch: the release eases its speed to 0, then it holds
function releaseRot(k) {
  rotVoice[k] = false;
  rotV0[k] = rotVel[k];
  rotRel[k] = 0;
}
function syncRotUI() {
  for (let k = 0; k < 3; k++) {
    const b = document.getElementById('rot' + (k + 1));
    // a branch button reads as on while its voice is active — a held angle after
    // note-off must NOT keep the button lit (the branch still shows rotated)
    if (b) b.classList.toggle('on', rotVoice[k]);
  }
}
// MIDI: note-on starts a rotation — each successive note-on moves to the next
// branch (1 → 2 → 3 → 1 …); note-off (or a note-on with velocity 0) stops the
// branch THAT NOTE started, tracked per note number, so an overlapping note-on
// before a previous note-off can never mis-release another voice
const midiActive = {}; // note number -> branch that note currently holds
function onMidi(e) {
  const st = e.data[0];
  const hi = st & 0xf0;
  const note = e.data[1];
  const vel = e.data.length > 2 ? e.data[2] : 0;
  // in the abl scene note-ons break instead of rotate: solids first (pi 0 then
  // pi 2), then one gap-branch part per note-on; once every part has left the root
  // each note-on cycles to the next part and holds it sliding along its walk path,
  // and note-off releases exactly the slide voice that note started
  // in the slp scene note-ons trigger the sleeper: colour + direction change
  if (movement === 'iii-slp') {
    if (hi !== 0x90 || vel === 0) return;
    if (!slp) slpInit();
    slpAgentTurn(slp);
    return;
  }
  if (movement === 'iii-abl') {
    if (!abl) ablInit(seed);
    if (hi !== 0x90 || vel === 0) {
      const c = abl.slideNote[note];
      if (c != null) { delete abl.slideNote[note]; releaseSlide(c); }
      return;
    }
    if (!abl.broken[0]) { abl.broken[0] = true; abl.breakT[0] = 0; return; }
    if (!abl.broken[1]) { abl.broken[1] = true; abl.breakT[1] = 0; return; }
    if (abl.detached < ablSplit) { ablDetach(abl.detached++); return; }
    const c = abl.slideCycle % abl.detached;
    abl.slideCycle++;
    startSlide(c);
    abl.slideNote[note] = c;
    return;
  }
  if (hi === 0x90 && vel > 0) {
    const branch = midiCycle++ % 3;
    midiActive[note] = branch;
    setRot(branch);
  } else if (hi === 0x80 || (hi === 0x90 && vel === 0)) {
    const branch = midiActive[note];
    if (branch != null) {
      delete midiActive[note];
      releaseRot(branch);
      if (rotCtl.which === branch) rotCtl.which = -1;
      syncRotUI();
    }
  }
}
// a MIDI port carries ONE onmidimessage, and the same hardware can hold several
// roles at once (rotation device + jitter trigger + controller): every attach
// assigns a dispatcher that checks the CURRENT role ids at message time, so no
// role can steal a port from another (the jitter attach used to overwrite the
// rotation handler whenever both pickers named the same device)
function midiHandler(id) {
  return (e) => {
    if (id === midiPortId) onMidi(e);
    if (id === camJit.dev) onJitTrigger(e);
    if (id === camJit.ccDev) onJitCc(e);
  };
}
// rewire EVERY live port at once (a port changing roles must not unhook another
// role's handler), then keep the per-role references in sync
function rewireMidi(live) {
  midiLive = live || [];
  midiPort = midiLive.find((p) => p.id === midiPortId) || null;
  midiJitPort = midiLive.find((p) => p.id === camJit.dev) || null;
  midiJitCcPort = midiLive.find((p) => p.id === camJit.ccDev) || null;
  midiLive.forEach((p) => { p.onmidimessage = midiHandler(p.id); });
}
function attachMidi(live) { rewireMidi(live); }
// jitter cam MIDI: TWO ports — a TRIGGER device (note-ons jump the view to a new
// offset from the current one, per axis within the range) and a CONTROLLER device
// (the CCs: learn + range control). They can be different hardware; while an axis
// is "learning", the next CC on the controller device binds to it
function onJitTrigger(e) {
  const st = e.data[0];
  const hi = st & 0xf0;
  const chan = st & 0x0f;
  if (camJit.chan >= 0 && chan !== camJit.chan) return;
  if (hi !== 0x90 || (e.data[2] || 0) === 0) return;
  if (camCtl.type !== 'jitter') return; // the trigger only moves the view in jitter mode
  const R = camJit.ranges;
  const rnd = (m) => (Math.random() * 2 - 1) * m;
  camM.yaw += rnd(R.yaw);
  camM.pitch = Math.max(-1.45, Math.min(1.45, camM.pitch + rnd(R.pitch)));
  camM.dolly = Math.max(0.2, Math.min(5, camM.dolly * Math.exp(rnd(R.zoom))));
  rslog('jitter', 'view jump', { yaw: +camM.yaw.toFixed(2), pitch: +camM.pitch.toFixed(2), dolly: +camM.dolly.toFixed(2) });
  redraw();
}
function onJitCc(e) {
  const st = e.data[0];
  if ((st & 0xf0) !== 0xb0) return;
  const cc = e.data[1];
  if (camJit.learn) { camJit.ccs[camJit.learn] = cc; camJit.learn = null; syncCamUI(); persist(); return; }
  const v = (e.data[2] || 0) / 127;
  let hit = false;
  for (const ax of Object.keys(camJit.ccs)) {
    if (camJit.ccs[ax] === cc) { setJitRange(ax, v); hit = true; }
  }
  if (hit) { syncCamUI(); persist(); }
}
function attachJitMidi(live) { rewireMidi(live); }
function setJitRange(ax, v) {
  camJit.ranges[ax] = Math.max(0, Math.min(JIT_MAX[ax], v * JIT_MAX[ax]));
  const el = document.getElementById('j' + ax);
  if (el) el.value = camJit.ranges[ax];
}
// camera presets: a snapshot of the whole camera setup; the scene page's selector
// assigns one per scene and the assignment is recalled on scene change
function camSnapshot() {
  return {
    on: camCtl.on, type: camCtl.type, speed: camCtl.speed, lens: camCtl.lens,
    jit: { dev: camJit.dev, ccDev: camJit.ccDev, chan: camJit.chan, ranges: { ...camJit.ranges }, ccs: { ...camJit.ccs } },
  };
}
function camApplyPreset(name) {
  const p = camPresets[name];
  if (!p) return;
  camCtl.on = !!p.on; camCtl.type = p.type; camCtl.speed = p.speed; camCtl.lens = p.lens;
  if (p.jit) {
    camJit.dev = p.jit.dev || '';
    camJit.ccDev = p.jit.ccDev || '';
    camJit.chan = typeof p.jit.chan === 'number' ? p.jit.chan : -1;
    if (p.jit.ranges) Object.assign(camJit.ranges, p.jit.ranges);
    if (p.jit.ccs) Object.assign(camJit.ccs, p.jit.ccs);
    attachJitMidi(midiLive);
  }
  syncCamUI();
  // the loaded preset's name autofills the name field, so tweaking the camera and
  // pressing save OVERWRITES that preset unless the name was changed
  const pn = document.getElementById('pname');
  if (pn) pn.value = name;
  persist();
}
// reflect camCtl / camJit / the scene assignment in the overlay + scene controls
function syncCamUI() {
  const set = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
  const co = document.getElementById('ccamon');
  if (co) co.classList.toggle('on', camCtl.on);
  set('ccamtype', camCtl.type); set('ccamspeed', camCtl.speed); set('ccamlens', camCtl.lens);
  set('jdev', camJit.dev); set('jccdev', camJit.ccDev); set('jchan', String(camJit.chan));
  for (const ax of Object.keys(camJit.ranges)) {
    set('j' + ax, camJit.ranges[ax]);
    const b = document.getElementById('jl-' + ax);
    if (b) b.textContent = camJit.learn === ax ? 'listening…' : (camJit.ccs[ax] == null ? 'learn' : 'cc ' + camJit.ccs[ax]);
  }
  const fillSel = (id, withNone) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.innerHTML = '';
    if (withNone) { const o = document.createElement('option'); o.value = ''; o.textContent = '— none —'; el.appendChild(o); }
    Object.keys(camPresets).sort().forEach((n) => { const o = document.createElement('option'); o.value = n; o.textContent = n; el.appendChild(o); });
  };
  fillSel('campreset', true);
  fillSel('plist', false);
  const ps = document.getElementById('campreset');
  if (ps) ps.value = camScene[movement] || '';
}
// global setting (top bar): pick the MIDI input device. The choice (id + name)
// persists with the session config; a saved device that is not currently
// connected / permitted stays listed with an " (unavailable)" suffix and is
// re-selected the moment it reappears
function midiSetup() {
  const sel = document.getElementById('midi');
  if (!sel) return;
  const fill = (live) => {
    const cur = sel.value;
    sel.innerHTML = '';
    const none = document.createElement('option'); none.value = ''; none.textContent = 'none';
    sel.appendChild(none);
    live.forEach((p) => {
      const o = document.createElement('option');
      o.value = p.id; o.textContent = p.name || p.id;
      sel.appendChild(o);
    });
    if (midiPortId && !live.some((p) => p.id === midiPortId)) {
      const o = document.createElement('option');
      o.value = midiPortId;
      o.textContent = (midiName || midiPortId) + ' (unavailable)';
      sel.appendChild(o);
    }
    if (midiPortId) sel.value = midiPortId; // keep the saved selection even while unavailable
    else if ([...sel.options].some((o) => o.value === cur)) sel.value = cur;
    attachMidi(live);
    // jitter cam's device pickers (trigger + controller), fed the same list
    midiLive = live;
    const fillJit = (id, cur) => {
      const el = document.getElementById(id);
      if (!el) return;
      const jcur = el.value;
      el.innerHTML = '';
      const none = document.createElement('option'); none.value = ''; none.textContent = 'none';
      el.appendChild(none);
      live.forEach((p) => {
        const o = document.createElement('option');
        o.value = p.id; o.textContent = p.name || p.id;
        el.appendChild(o);
      });
      if (cur && !live.some((p) => p.id === cur)) {
        const o = document.createElement('option');
        o.value = cur; o.textContent = cur + ' (unavailable)';
        el.appendChild(o);
      }
      el.value = cur || (live.some((p) => p.id === jcur) ? jcur : '');
    };
    fillJit('jdev', camJit.dev);
    fillJit('jccdev', camJit.ccDev);
    attachJitMidi(live);
  };
  if (navigator.requestMIDIAccess) {
    navigator.requestMIDIAccess().then((acc) => {
      midiAccess = acc;
      fill([...acc.inputs.values()]);
      acc.onstatechange = () => fill([...acc.inputs.values()]);
    }).catch(() => fill([]));
  } else fill([]);
  sel.onchange = () => {
    midiPortId = sel.value;
    const o = sel.options[sel.selectedIndex];
    const txt = o ? o.textContent : '';
    midiName = txt.endsWith(' (unavailable)') ? (midiName || midiPortId) : (txt || midiName);
    persist();
    attachMidi(midiAccess ? [...midiAccess.inputs.values()] : []);
  };
}

// light the indicator of the transition phase that is active right now and grey
// (but keep clickable) the phases that are not, so it is clear which controls are
// in play. phases: 1 attract (t<p1) · 2 settle/pause · 3 grow.
function syncPhaseUI() {
  const p1 = 0.5;
  const growStart = Math.min(0.98, p1 + pauseT);
  const activeItoII = tParam < p1 ? 1 : tParam < growStart ? 2 : 3;
  const activeItoIII = tParam < M_P0 ? 0 : tParam < M_P1 ? 1 : 2;
  const mark = (sel, active) => {
    document.querySelectorAll(sel).forEach((g) => {
      const on = +g.dataset.ph === active;
      g.classList.toggle('active', on);
      g.classList.toggle('idle', !on);
    });
  };
  mark('#trans .grp.ph', activeItoII);
  mark('#trans3 .grp.ph', activeItoIII);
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
  { key: 'ii-poly', label: 'polysemanticity', indent: 1, poly: true, trackFrom: 'ii', anim: { mode: 'spin', speed: 30, amount: 25 }, build: (sd) => fit3(treeFreeII(sd), treePose(), W, H, 60) },
  { key: 'ii-iii', label: 'ii → iii', grey: 1, morph: 'iii', anim: { mode: 'rot', speed: 20, amount: 5 }, build: (sd) => buildAlign(sd) },
  // III · alignment / intervention
  { key: 'iii', label: 'iii · alignment', anim: { mode: 'scale', speed: 40, amount: 15 }, build: (sd) => fit3(treeIII(sd), CAM_III, W, H, 60), build3: (sd) => { // every held branch keeps its angle, active or not
      let segs = treeIIIWorld(sd);
      for (let k = 0; k < 3; k++) if (rotAngles[k]) segs = rotateBranch(segs, k, rotAngles[k], rotAxes[k]);
      return segs;
    } },
  { key: 'iii-abl', label: 'misaligned abliteration', indent: 1, anim: { mode: 'scale', speed: 40, amount: 15 }, build: (sd) => fit3(treeIII(sd), CAM_III, W, H, 60), build3: (sd) => ablSegs(sd) },
  { key: 'iii-slp', label: 'ungrokking sleeper agent', indent: 1, anim: { mode: 'off', speed: 0, amount: 0 }, build: (sd) => fit3(treeIII(sd), CAM_III, W, H, 60), build3: () => slpSegs() },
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
  animT0 = millis() / 1000; // regenerated field starts its ambient animation here
  rotAngles[0] = rotAngles[1] = rotAngles[2] = 0; // a regenerated tree starts unrotated
  rotVel[0] = rotVel[1] = rotVel[2] = 0;
  rotVoice[0] = rotVoice[1] = rotVoice[2] = false;
  rotCtl.which = -1;
  abl = null; // the abl scene is rebuilt from the current view on every entry
  slp = null; // the slp scene copies the abl state on every entry
  canonIII = treeIIIWorld(seed); // the fit envelope's release target for iii
  const m = MOVEMENTS[movement];
  rslog('regen', 'seed=', sd, 'movement=', movement, 'rest=', !!rest);
  cur3 = m.build3 ? m.build3(seed) : null;
  if (movement === 'ii-int' || movement === 'ii-poly') liveTree = liveTreeMake(seed); // fresh live tree per seed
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
  for (let k = 0; k < 3; k++) {
    const b = document.getElementById('rot' + (k + 1));
    if (b) b.onclick = () => {
      // per-branch toggle: clicking a sounding branch releases it, clicking a
      // silent one starts it (resuming a held angle)
      if (rotVoice[k]) {
        releaseRot(k);
        if (rotCtl.which === k) rotCtl.which = -1;
        syncRotUI();
      } else setRot(k);
      persist();
    };
  }
  const rs = document.getElementById('rotspeed');
  if (rs) rs.oninput = () => { rotCtl.speed = +rs.value; persist(); };
  [['rotatk', 'attack'], ['rotdec', 'decay'], ['rotsus', 'sustain'], ['rotrel', 'release']].forEach(([id, key]) => {
    const el = document.getElementById(id);
    if (el) el.oninput = () => { rotCtl[key] = +el.value; persist(); };
  });
  const ab = document.getElementById('ablparts');
  if (ab) ab.oninput = () => {
    ablSplit = +ab.value;
    // before any part is detached the slider re-splits the gap branch live; after
    // that the split is frozen until regen
    if (abl && abl.detached === 0) ablInit(seed);
    persist();
  };
  const ap = document.getElementById('ablpalette');
  if (ap) ap.onchange = () => { ablPalette = ap.value; persist(); };
  const alw = document.getElementById('abllw');
  if (alw) alw.oninput = () => { ablDottedLW = +alw.value; persist(); };
  midiSetup();
  const camSync = () => { applyCamFromDOM(); persist(); };
  let lastCamType = camCtl.type;
  const camTypeChanged = () => {
    applyCamFromDOM();
    // seamless type switch: the new movement starts from the orientation the camera
    // is actually at (camOri), so leaving/entering manual never jumps the viewpoint.
    // manual keeps its absolute orientation; the automatic types carry it as an
    // anchor and restart their delta phase so it begins exactly there.
    if (camCtl.type === 'manual' || camCtl.type === 'jitter') {
      // absolute-view modes pick up the orientation the camera is actually at; the
      // zoom / pan stay where they are (they are persistent for every mode)
      camM.yaw = camOriYaw; camM.pitch = camOriPitch;
    } else {
      const bp = basePose();
      camAnchor.yaw = camOriYaw - bp.yaw;
      camAnchor.pitch = camOriPitch - bp.pitch;
      camPh = 0;
    }
    lastCamType = camCtl.type;
    persist();
  };
  const cob = document.getElementById('ccamon');
  // toggling the cam off drops the offset state (delta phase, type anchor, absolute
  // orientation / zoom / pan) so the off view is the base pose and toggling on
  // resumes from it without a jump
  if (cob) cob.onclick = () => {
    camCtl.on = !camCtl.on;
    if (!camCtl.on) { camPh = 0; camAnchor.yaw = 0; camAnchor.pitch = 0; camM.yaw = 0; camM.pitch = 0.3; camM.dolly = 1; camM.ox = 0; camM.oy = 0; }
    applyCamFromDOM(); persist(); redraw();
  };
  ['ccamtype'].forEach((id) => { const el = document.getElementById(id); if (el) { el.onchange = camTypeChanged; el.oninput = camTypeChanged; } });
  ['ccamspeed', 'ccamlens'].forEach((id) => { const el = document.getElementById(id); if (el) { el.onchange = camSync; el.oninput = camSync; } });
  // the camera config overlay: open / close (semi-transparent, so the cam stays
  // visible while configuring)
  const copen = document.getElementById('camopen');
  const ccfg = document.getElementById('camcfg');
  if (copen && ccfg) copen.onclick = () => { ccfg.style.display = 'flex'; syncCamUI(); };
  const cclose = document.getElementById('ccfgclose');
  if (cclose && ccfg) cclose.onclick = () => { ccfg.style.display = 'none'; };
  // per-scene preset assignment: the selector on the scene page changes it and the
  // selection is saved so it is recalled when changing scenes
  const cps = document.getElementById('campreset');
  if (cps) cps.onchange = () => {
    camScene[movement] = cps.value;
    if (cps.value) camApplyPreset(cps.value); else persist();
  };
  const psav = document.getElementById('psave');
  if (psav) psav.onclick = () => {
    const nm = (document.getElementById('pname').value || '').trim();
    if (!nm) return;
    camPresets[nm] = camSnapshot();
    camScene[movement] = nm;
    document.getElementById('pname').value = '';
    syncCamUI(); persist();
  };
  const pload = document.getElementById('pload');
  if (pload) pload.onclick = () => {
    const nm = document.getElementById('plist').value;
    if (nm) camApplyPreset(nm);
  };
  const pdel = document.getElementById('pdel');
  if (pdel) pdel.onclick = () => {
    const nm = document.getElementById('plist').value;
    if (nm && camPresets[nm]) { delete camPresets[nm]; syncCamUI(); persist(); }
  };
  ['jyaw', 'jpitch', 'jzoom'].forEach((id) => {
    const el = document.getElementById(id);
    const ax = id.slice(1);
    if (el) el.oninput = () => { camJit.ranges[ax] = +el.value; persist(); };
  });
  for (const ax of Object.keys(camJit.ccs)) {
    const b = document.getElementById('jl-' + ax);
    if (b) b.onclick = () => { camJit.learn = camJit.learn === ax ? null : ax; syncCamUI(); };
  }
  const jdev = document.getElementById('jdev');
  if (jdev) jdev.onchange = () => { camJit.dev = jdev.value; attachJitMidi(midiLive); persist(); };
  const jccdev = document.getElementById('jccdev');
  if (jccdev) jccdev.onchange = () => { camJit.ccDev = jccdev.value; attachJitMidi(midiLive); persist(); };
  const jchan = document.getElementById('jchan');
  if (jchan) jchan.onchange = () => { camJit.chan = +jchan.value; persist(); };
  // global line width: a dedicated control present on every page; drawList uses it
  // as the default stroke width, so it reaches the tree, transitions and i family
  // too (not just the settled movements with the ink row).
  const lwIn = document.getElementById('lw');
  if (lwIn) {
    const lwSync = () => { globalLW = +lwIn.value; const lv = document.getElementById('lwval'); if (lv) lv.textContent = globalLW.toFixed(2); persist(); };
    lwIn.oninput = lwSync; lwIn.onchange = lwSync;
  }
  // manual orbit: dragging on the canvas rotates the camera, Blender-style
  const cvEl = document.querySelector('#canvas-host canvas');
  if (cvEl) {
    // manual camera gestures: left drag orbits, middle drag pans
    cvEl.addEventListener('pointerdown', (e) => {
      if (!(camCtl.on && camCtl.type === 'manual')) return;
      camM.lx = e.clientX; camM.ly = e.clientY;
      if (e.button === 0) camM.drag = true;
      else if (e.button === 1) camM.pdrag = true;
    });
    // the middle button's default (autoscroll) must not fire while panning
    cvEl.addEventListener('mousedown', (e) => { if (e.button === 1) e.preventDefault(); });
    window.addEventListener('pointermove', (e) => {
      if (camM.drag) {
        camM.yaw += (e.clientX - camM.lx) * 0.008;
        camM.pitch = Math.max(-1.45, Math.min(1.45, camM.pitch + (e.clientY - camM.ly) * 0.008));
        camM.lx = e.clientX; camM.ly = e.clientY;
      } else if (camM.pdrag) {
        camM.ox += e.clientX - camM.lx;
        camM.oy += e.clientY - camM.ly;
        camM.lx = e.clientX; camM.ly = e.clientY;
        redraw();
      }
    });
    window.addEventListener('pointerup', () => {
      if (camM.pdrag) persist();
      camM.drag = false; camM.pdrag = false;
    });
    // zoom / pan gestures: trackpad pinch (ctrl+wheel) and the mouse wheel zoom;
    // a trackpad's two-finger drag (fractional deltas) pans — the gesture
    // counterpart of the middle-button drag
    cvEl.addEventListener('wheel', (e) => {
      if (!(camCtl.on && camCtl.type === 'manual')) return;
      e.preventDefault();
      if (e.ctrlKey || (Number.isInteger(e.deltaY) && Math.abs(e.deltaY) >= 50)) {
        camM.dolly = Math.max(0.2, Math.min(5, camM.dolly * Math.exp(-e.deltaY * 0.0015)));
      } else {
        camM.ox += e.deltaX;
        camM.oy += e.deltaY;
      }
      persist();
      redraw();
    }, { passive: false });
  }
  // the transition cam toggle (settle vantage + grow orbit); both phase buttons
  // drive the same flag
  ['tcam2', 'tcam3'].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.onclick = () => { transCam = !transCam; applyTransCam(); persist(); };
  });
  const tf = document.getElementById('tfade');
  if (tf) tf.onclick = () => { mFadeColors = !mFadeColors; tf.classList.toggle('on', mFadeColors); persist(); };
  // live-tree parameters (exhibiting intelligence)
  const treeSync = () => { applyTreeFromDOM(); persist(); };
  ['tspeed', 'tsize', 'tmult', 'tcomplex', 'tcollapse', 'tgrow', 'tpalette', 'tdash', 'tpn'].forEach((id) => {
    const el = document.getElementById(id);
    if (el) { el.onchange = treeSync; el.oninput = treeSync; }
  });
  const dbg = document.getElementById('dbg');
  if (dbg) dbg.onchange = () => { dbgOn = dbg.checked; rslog('debug logging', dbgOn ? 'on' : 'off'); };
  const restored = restore();
  sel.value = movement;
  if (!restored) loadAnim(movement);
  applyAnimFromDOM();
  applyCamFromDOM();
  applyTransCam();
  applyTreeFromDOM();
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
  const lwEl = document.getElementById('lw');
  if (lwEl) { globalLW = +lwEl.value; const lv = document.getElementById('lwval'); if (lv) lv.textContent = globalLW.toFixed(2); }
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
  const ty = document.getElementById('ccamtype');
  const sp = document.getElementById('ccamspeed');
  const ln = document.getElementById('ccamlens');
  if (ty) camCtl.type = ty.value;
  if (sp) camCtl.speed = +sp.value;
  if (ln) camCtl.lens = +ln.value;
  const b = document.getElementById('ccamon');
  if (b) b.classList.toggle('on', camCtl.on);
}

// reflect the transition-cam flag on both phase cam buttons
function applyTransCam() {
  ['tcam2', 'tcam3'].forEach((id) => {
    const b = document.getElementById(id);
    if (b) b.classList.toggle('on', transCam);
  });
}

// read the live-tree controls into treeCtl
function applyTreeFromDOM() {
  const g = (id) => document.getElementById(id);
  if (g('tspeed')) treeCtl.speed = +g('tspeed').value;
  if (g('tsize')) treeCtl.size = +g('tsize').value;
  if (g('tmult')) treeCtl.mult = +g('tmult').value;
  if (g('tcomplex')) treeCtl.complexity = +g('tcomplex').value;
  if (g('tcollapse')) treeCtl.collapse = g('tcollapse').value;
  if (g('tgrow')) treeCtl.grow = g('tgrow').value;
  if (g('tpalette')) treeCtl.palette = g('tpalette').value;
  if (g('tdash')) treeCtl.dash = g('tdash').value;
  if (g('tpn')) treeCtl.polyN = +g('tpn').value;
}
function applyTree(c) {
  if (!c) return;
  if (typeof c.speed === 'number' && document.getElementById('tspeed')) document.getElementById('tspeed').value = c.speed;
  if (typeof c.size === 'number' && document.getElementById('tsize')) document.getElementById('tsize').value = c.size;
  if (typeof c.mult === 'number' && document.getElementById('tmult')) document.getElementById('tmult').value = c.mult;
  if (typeof c.complexity === 'number' && document.getElementById('tcomplex')) document.getElementById('tcomplex').value = c.complexity;
  if (c.collapse && document.getElementById('tcollapse')) document.getElementById('tcollapse').value = c.collapse;
  if (c.grow && document.getElementById('tgrow')) document.getElementById('tgrow').value = c.grow;
  if (c.palette && document.getElementById('tpalette')) document.getElementById('tpalette').value = c.palette;
  if (c.dash && document.getElementById('tdash')) document.getElementById('tdash').value = c.dash;
  if (typeof c.polyN === 'number' && document.getElementById('tpn')) document.getElementById('tpn').value = c.polyN;
  applyTreeFromDOM();
}

function currentConfig() {
  return {
    v: 1,
    movement,
    seed,
    midi: { id: midiPortId, name: midiName },
    rot: { speed: rotCtl.speed, attack: rotCtl.attack, decay: rotCtl.decay, sustain: rotCtl.sustain, release: rotCtl.release },
    abl: { split: ablSplit, palette: ablPalette, lw: ablDottedLW },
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
    lw: globalLW,
    cam: { on: camCtl.on, type: camCtl.type, speed: camCtl.speed, lens: camCtl.lens, trans: transCam, jit: { dev: camJit.dev, ccDev: camJit.ccDev, chan: camJit.chan, ranges: { ...camJit.ranges }, ccs: { ...camJit.ccs } } },
    camPresets,
    camScene,
    tree: { speed: treeCtl.speed, size: treeCtl.size, mult: treeCtl.mult, complexity: treeCtl.complexity, collapse: treeCtl.collapse, grow: treeCtl.grow, palette: treeCtl.palette, dash: treeCtl.dash, polyN: treeCtl.polyN },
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
  if (typeof c.midi === 'string') { midiPortId = c.midi; midiName = ''; }
  else if (c.midi && typeof c.midi === 'object') { midiPortId = c.midi.id || ''; midiName = c.midi.name || ''; }
  if (c.rot) {
    ['speed', 'attack', 'decay', 'sustain', 'release'].forEach((key) => {
      if (typeof c.rot[key] === 'number') rotCtl[key] = c.rot[key];
    });
    const set = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
    set('rotspeed', rotCtl.speed); set('rotatk', rotCtl.attack); set('rotdec', rotCtl.decay);
    set('rotsus', rotCtl.sustain); set('rotrel', rotCtl.release);
  }
  if (c.abl) {
    if (typeof c.abl.split === 'number') {
      ablSplit = c.abl.split;
      const el = document.getElementById('ablparts');
      if (el) el.value = ablSplit;
    }
    if (c.abl.palette) {
      ablPalette = c.abl.palette;
      const el = document.getElementById('ablpalette');
      if (el) el.value = ablPalette;
    }
    if (typeof c.abl.lw === 'number') {
      ablDottedLW = c.abl.lw;
      const el = document.getElementById('abllw');
      if (el) el.value = ablDottedLW;
    }
  }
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
    if (c.camPresets) camPresets = c.camPresets;
    if (c.camScene) camScene = c.camScene;
    const pn0 = (c.camScene || camScene)[movement];
    if (pn0 && camPresets[pn0]) camApplyPreset(pn0);
  if (c.tree) applyTree(c.tree);
  document.getElementById('movement').value = movement;
  applyAnimFromDOM();
  applyCamFromDOM();
  applyTransCam();
  applyTreeFromDOM();
  regen(seed);
  syncTransUI();
  layout();
}

// set the camera group DOM from a config object
function applyCam(c) {
  if (typeof c.on === 'boolean') camCtl.on = c.on;
  if (c.type) { camCtl.type = c.type; const t = document.getElementById('ccamtype'); if (t) t.value = c.type; }
  if (typeof c.speed === 'number') { camCtl.speed = c.speed; const s = document.getElementById('ccamspeed'); if (s) s.value = c.speed; }
  if (typeof c.lens === 'number') { camCtl.lens = c.lens; const l = document.getElementById('ccamlens'); if (l) l.value = c.lens; }
  if (typeof c.trans === 'boolean') transCam = c.trans;
  if (c.jit) {
    camJit.dev = c.jit.dev || '';
    camJit.ccDev = c.jit.ccDev || '';
    camJit.chan = typeof c.jit.chan === 'number' ? c.jit.chan : -1;
    if (c.jit.ranges) Object.assign(camJit.ranges, c.jit.ranges);
    if (c.jit.ccs) Object.assign(camJit.ccs, c.jit.ccs);
  }
  syncCamUI();
}

function restore() {
  try {
    const c = JSON.parse(localStorage.getItem(LS_KEY) || 'null');
    if (!c) return false;
    if (c.movement && MOVEMENTS[c.movement]) movement = c.movement;
    if (typeof c.seed === 'number') seed = c.seed;
    if (typeof c.midi === 'string') { midiPortId = c.midi; midiName = ''; }
    else if (c.midi && typeof c.midi === 'object') { midiPortId = c.midi.id || ''; midiName = c.midi.name || ''; }
    if (c.rot) {
      ['speed', 'attack', 'decay', 'sustain', 'release'].forEach((key) => {
        if (typeof c.rot[key] === 'number') rotCtl[key] = c.rot[key];
      });
      const set = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
      set('rotspeed', rotCtl.speed); set('rotatk', rotCtl.attack); set('rotdec', rotCtl.decay);
      set('rotsus', rotCtl.sustain); set('rotrel', rotCtl.release);
    }
    if (c.abl) {
      if (typeof c.abl.split === 'number') {
        ablSplit = c.abl.split;
        const el = document.getElementById('ablparts');
        if (el) el.value = ablSplit;
      }
      if (c.abl.palette) {
        ablPalette = c.abl.palette;
        const el = document.getElementById('ablpalette');
        if (el) el.value = ablPalette;
      }
    }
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
    if (typeof c.lw === 'number') {
      const lwEl = document.getElementById('lw');
      if (lwEl) { lwEl.value = c.lw; globalLW = c.lw; const lv = document.getElementById('lwval'); if (lv) lv.textContent = globalLW.toFixed(2); }
    }
    if (c.cam) applyCam(c.cam);
    if (c.camPresets) camPresets = c.camPresets;
    if (c.camScene) camScene = c.camScene;
    const pn0 = (c.camScene || camScene)[movement];
    if (pn0 && camPresets[pn0]) camApplyPreset(pn0);
  if (c.tree) applyTree(c.tree);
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
  const tt = (t - animT0) * animSpeed;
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
  // independent tint / ink layers: rot / radial give a per-segment linewidth wave
  // around the base (amplitude = amount). the GLOBAL base width is not set here —
  // it lives in the dedicated linewidth control (globalLW, applied in drawList) so
  // it is available on every page, not just where the ink row shows.
  if (inkMode === 'rot') width = Math.max(0.25, 1 + inkAmount * waveValue(i, rotOf(a, b), 1, inkWave));
  else if (inkMode === 'radial') width = Math.max(0.25, 1 + inkAmount * (uFromRad(mx, my) - 0.5) * 2);
  // the tint / ink layers win when active, else per-segment colour and width
  // (e.g. the abl scene's dotted-part palette and its own linewidth) survive the
  // ambient rebuild
  return { a, b, dash: p.dash, color: color || p.color || null, width: width != null ? width : p.width != null ? p.width : null };
}

function drawList(list, animate) {
  if (!Array.isArray(list)) return;
  const t = millis() / 1000;
  stroke(0); strokeWeight(1);
  list.forEach((p, i) => {
    const q = animate ? ambient(p, i, t) : p;
    if (q.dot) { fill(0); circle(q.dot[0], q.dot[1], 5); noFill(); return; }
    drawingContext.setLineDash(Array.isArray(q.dash) ? q.dash : (q.dash ? [4, 6] : []));
    drawingContext.strokeStyle = q.color || '#000';
    drawingContext.lineWidth = q.width != null ? q.width : globalLW;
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
  // the delta phase only advances while the cam is on; off keeps it at zero so
  // toggling on starts from the base pose (the off view IS the base pose)
  if (camCtl.on) camPh += dt; else camPh = 0;
  // alignment rotation: per-branch ADSR voices — attack ramps the speed up from the
  // branch's current position, decay eases into the sustain speed while the note is
  // held, release eases the speed to 0 on note-off; stopped branches HOLD their
  // position, and voices on different branches overlap (max 3 poly)
  if (movement === 'iii') {
    const sp = rotCtl.speed / 100;
    for (let k = 0; k < 3; k++) {
      if (rotVoice[k]) {
        rotAge[k] += dt;
        const a = rotCtl.attack, d = rotCtl.decay;
        let m;
        if (rotAge[k] < a) m = a > 0 ? rotAge[k] / a : 1;
        else if (rotAge[k] < a + d) m = 1 + (rotCtl.sustain - 1) * (d > 0 ? (rotAge[k] - a) / d : 1);
        else m = rotCtl.sustain;
        rotVel[k] = rotDirs[k] * sp * m;
      } else if (rotVel[k] !== 0) {
        rotRel[k] += dt;
        const r = rotCtl.release;
        rotVel[k] = r > 0 ? rotV0[k] * Math.max(0, 1 - rotRel[k] / r) : 0;
        if (rotVel[k] === 0) { rotV0[k] = 0; rotRel[k] = 0; }
      }
      if (rotVel[k] !== 0) rotAngles[k] += rotVel[k] * dt;
    }
  }
  // abl break / graft animations ease over ABL_DUR
  if (movement === 'iii-abl' && abl) {
    for (let i = 0; i < 2; i++) if (abl.breakT[i] < 1) abl.breakT[i] = Math.min(1, abl.breakT[i] + dt / ABL_DUR);
    for (let c = 0; c < abl.detached; c++) if (abl.graftT[c] < 1) abl.graftT[c] = Math.min(1, abl.graftT[c] + dt / ABL_DUR);
    // slide voices: the previous scene's ADSR on the speed of the random walk
    const sp = rotCtl.speed * 4;
    for (let c = 0; c < abl.detached; c++) {
      if (abl.sOn[c]) {
        abl.sAge[c] += dt;
        const a = rotCtl.attack, d = rotCtl.decay;
        let mv;
        if (abl.sAge[c] < a) mv = a > 0 ? abl.sAge[c] / a : 1;
        else if (abl.sAge[c] < a + d) mv = 1 + (rotCtl.sustain - 1) * (d > 0 ? (abl.sAge[c] - a) / d : 1);
        else mv = rotCtl.sustain;
        abl.sVel[c] = sp * mv;
      } else if (abl.sVel[c] !== 0) {
        abl.sRel[c] += dt;
        const r = rotCtl.release;
        abl.sVel[c] = r > 0 ? abl.sV0[c] * Math.max(0, 1 - abl.sRel[c] / r) : 0;
        if (abl.sVel[c] === 0) { abl.sV0[c] = 0; abl.sRel[c] = 0; }
      }
      // random walk on the solid tree: a random child at every fork, backtracking
      // at a dead end (and at the root, into a new random child) so parts keep
      // moving instead of piling up at a path end
      if (abl.sVel[c] !== 0 && abl.sStarted[c]) {
        const w = abl.walk[c];
        let rem = Math.abs(abl.sVel[c]) * dt;
        for (let guard = 0; guard < 12 && rem > 1e-9; guard++) {
          const len = abl.elen[w.e] || 1;
          if (w.dir > 0) {
            const avail = (1 - w.t) * len;
            if (rem <= avail) { w.t += rem / len; rem = 0; break; }
            rem -= avail;
            const kids = abl.kids[w.e] || [];
            if (kids.length) { w.e = kids[(Math.random() * kids.length) | 0]; w.dir = 1; w.t = 0; }
            else { w.dir = -1; w.t = 1; }
          } else {
            const avail = w.t * len;
            if (rem <= avail) { w.t -= rem / len; rem = 0; break; }
            rem -= avail;
            const P = abl.base[w.e].par;
            if (P >= 0) { w.e = P; w.dir = -1; w.t = 1; }
            else {
              const kids = abl.kids[P] || [];
              if (kids.length) { w.e = kids[(Math.random() * kids.length) | 0]; w.dir = 1; w.t = 0; }
              else { w.dir = 1; w.t = 0; }
            }
          }
        }
      }
    }
  }
  // slp: the settle fade, then dotted → full; the sleeper cruises very fast
  if (movement === 'iii-slp' && slp) {
    slp.fadeT = Math.min(1, slp.fadeT + dt / SLP_FADE);
    if (slp.fadeT >= 1) slp.solid = true;
    if (slp.agentC >= 0 && slp.walk[slp.agentC]) {
      // per-frame speed jitter adds to the chaotic impression
      slpStep(slp, slp.walk[slp.agentC], SLP_SPEED * (0.7 + Math.random() * 0.6) * dt);
    }
  }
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
  // debug toggle: once a second, log the live tree's alive / fork / total counts
  if (dbgOn && (movement === 'ii-int' || movement === 'ii-poly') && liveTree) {
    const nowS = millis() / 1000;
    if (nowS - dbgPrev > 1) {
      dbgPrev = nowS;
      const t = treeStats(liveTree);
      rslog('tree', 'alive', t.alive, 'forks', t.forks, 'total', t.total, 'target', t.target);
    }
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
  let list;
  if (movement === 'ii-int' || movement === 'ii-poly') {
    // the live 3D retreat/regrow tree: already projected through the orbit camera,
    // so no extra camRender and no flat ambient here
    if (!liveTree) liveTree = liveTreeMake(seed);
    list = liveTreeFrame(liveTree, dt);
    drawList(list, false);
    pop();
    return;
  }
  list = currentList();
  // the camera re-projects the whole view around the focus when enabled; iii passes
  // its canonical (unrotated) framing as the fit envelope's release target
  if (camActiveNow() && Array.isArray(list)) list = camRender(currentWorldSegs(list), movement === 'iii' ? canonIII : null);
  drawList(list, ambientOn());
  pop();
}

window.AlignmentTree = { MOVEMENTS, ORDER, regen, saveSVG, get prims() { return prims; }, get seed() { return seed; }, get movement() { return movement; }, get tParam() { return tParam; }, get rot() { return rotCtl.which; }, get rotAngles() { return rotAngles; }, get rotAxes() { return rotAxes; }, get rotVel() { return rotVel; }, get rotVoice() { return rotVoice; }, get camFit() { return camFitEnv.s; }, get camM() { return camM; }, get midi() { return { id: midiPortId, name: midiName }; }, get abl() { return abl; }, get ablPalette() { return ablPalette; }, get camJit() { return camJit; }, get camPresets() { return camPresets; }, get camScene() { return camScene; }, get camZoom() { return camM.dolly; }, get midiPorts() { return { rot: midiPort, jit: midiJitPort, cc: midiJitCcPort }; }, get slp() { return slp; } };