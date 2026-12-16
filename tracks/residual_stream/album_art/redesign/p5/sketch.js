// residual stream · live p5 sketch · movement registry
// album order: i (hatch) -> i→ii -> ii (free) -> ii→iii -> iii (aligned) -> iv/v/vi (slots)
// transitions keep one topology and lerp between two embeddings; i→ii resamples a
// hatch field into the free tangle. expose window.AlignmentTree.

const SEED_DEFAULT = 7;
const W = 1000, H = 1000;
// the global palette's art pair (ground, ink): the canvas follows the same
// binary as the chrome, so a palette restyles the graphics too
let artBg = '#000000', artInk = '#ffffff';
// the binary palette: one ink/ground pair, shared by the chrome CSS vars and the
// canvas art (the app is two colours; scene palettes are opt-in accents on top)
const ART_PALETTES = {
  mono: ['#000000', '#ffffff'],
  green: ['#000000', '#56d489'],
  blackgreen: ['#56d489', '#000000'],
  blackorange: ['#d97b29', '#000000'],
  blackwhite: ['#ffffff', '#000000'],
  cyanblack: ['#000000', '#52d7e0'],
  cyanmagenta: ['#8d3f85', '#52d7e0'],
  magentablack: ['#000000', '#d456c9'],
};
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
// true while the ii→iii fold runs on the LIVE tree (folded in place); the landing
// is reconciled into the canonical iii by a crossfade so `next` never jumps
let foldLive = false;
let transPlaying = true;
let camCtl = { on: false, type: 'orbit', speed: 30, lens: 900, dist: 260, frame: 'wide' };
// "wider" framing: a static distant view — the content sits centred and small at a
// multiplied distance, and the camera itself does not move or shake (the automatic
// motion delta is zeroed); manual gestures remain available as user control
const CAM_WIDER_DIST = 2.2;
const CAM_WIDER_SCALE = 0.55;
const CAM_WIDER_STILL = { dYaw: 0, dPitch: 0, dolly: 1 };
// manual (Blender-style) camera state: drag orbits, scroll wheel / trackpad pinch
// zooms (dolly), middle-button drag / trackpad two-finger drag pans (screen offset)
const camM = { yaw: 0, pitch: 0.3, drag: false, pdrag: false, lx: 0, ly: 0, dolly: 1, ox: 0, oy: 0 };
// the effective base pose eases toward the movement's base pose (scene hand-offs
// tween the viewport instead of snapping); camTween eases programmatic view sets
// (preset lens etc.) — both persist across navigation, a manual gesture cancels
let camPoseCur = null; // initialized on the first camRender (CAM3 is declared below)
let camTween = null;
let camFitMove = ''; // movement the fit envelope's holdoff was last armed for
// close framing rests the camera at a distance matched to its target (the grid
// scenes rest at dist 30000, where the confabulated trees are distant and small);
// camCloseMix fades the lattice / colony content out in close framing, since at
// close range the far copies would sit behind the camera plane and streak
let camDistCur = 0;
let camCloseMix = 0;
let camLastOut = null; // last projected frame (debug via camDbg)
let camDbgT = null; // last close-framing target maths (debug via camDbg)
// spring-eased screen centre: the view centre chases its desired position with a
// critically damped spring (deceleration then acceleration — no jerking)
const camCenterCur = { x: 0, y: 0, vx: 0, vy: 0, init: false };
// previous frame's desired centre: the velocity feed-forward below derives the
// ramp of cDes from it (a critically damped spring lags a ramping input by
// ~2*v/om, which pushed orbiting far-off content — the folded pile — off-screen)
const camFF = { x: 0, y: 0, vx: 0, vy: 0, init: false };
// eased rotation centre (the framed content's centroid): see camRender
const camRotC = { x: 0, y: 0, z: 0, init: false };
function camTweenTo(to, dur = 0.7) {
  camTween = { from: { yaw: camM.yaw, pitch: camM.pitch, dolly: camM.dolly, ox: camM.ox, oy: camM.oy, lens: camCtl.lens }, to, t: 0, dur };
}
// seamless camera-type switch: the new type starts from the orientation the camera
// is actually at (manual/jitter take it as absolute; automatic types carry it as an
// anchor), so switching type never jumps the viewpoint
function camTypeSwitch() {
  if (camCtl.type === 'manual' || camCtl.type === 'jitter') {
    camM.yaw = camOriYaw; camM.pitch = camOriPitch;
  } else {
    const bp = basePose();
    camAnchor.yaw = camOriYaw - bp.yaw;
    camAnchor.pitch = camOriPitch - bp.pitch;
    camPh = 0;
  }
}
// restart the orbit phase at zero against the view the camera is actually at:
// entering a scene (or recalling a preset) must never inherit a stale accumulated
// phase — a phase carried over from earlier scenes would ease the hand-off onto a
// target whole rotations away, sweeping the view through 4x360° of "catch-up" spin
// (the longer the cam had been on before the cut, the longer the sweep)
function camPhaseResync() {
  if (camCtl.type === 'manual' || camCtl.type === 'jitter') return; // absolute types own the view
  const bp = basePose();
  camAnchor.yaw = camOriYaw - bp.yaw;
  camAnchor.pitch = camOriPitch - bp.pitch;
  camPh = 0;
}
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
  devName: '', ccDevName: '', // saved names: follow a re-enumerated device by name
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
// ---- camera hand-off: one shot, no cuts ----
// on every scene entry the outgoing view (effective pose, fit scale, screen
// centre) is frozen; the incoming scene's transform fades in over CAM_HANDOFF
// seconds on the same curve, so the previous camera position is slowly erased
// while the new movement fades in — the first frame of the next scene is the
// previous scene's last frame plus the start of the ease, never a cut.
const CAM_HANDOFF = 1.1;
const Cam = { handoff: null, influence: 1, lastPose: null };
function camFreezeHandoff() {
  if (!Cam.lastPose || !camFitEnv.s || !camCenterCur.init) return; // nothing rendered yet
  Cam.handoff = {
    pose: { yaw: Cam.lastPose.yaw, pitch: Cam.lastPose.pitch, f: Cam.lastPose.f, dist: Cam.lastPose.dist, dolly: Cam.lastPose.dolly == null ? 1 : Cam.lastPose.dolly },
    scale: camFitEnv.s, cx: camCenterCur.x, cy: camCenterCur.y,
    t0: performance.now(),
  };
  Cam.influence = 0;
}
const camHandoffS = () => {
  if (!Cam.handoff) return 1;
  const u = Math.min(1, (performance.now() - Cam.handoff.t0) / (CAM_HANDOFF * 1000));
  return u * u * (3 - 2 * u);
};
let cur3 = null;
let rsDrawn = null; // last stroked 2D list (probe metric: rendered frame, not a source list)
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
  // the last 2D transform fit3 applied: scenes that draw a fit3 list directly
  // (the i→ii morph) feed this into the camera hand-off state so the freeze at a
  // cut reads the transform that was actually on screen, not a stale camera pose
  fit3Last = { s, ox, oy, cam };
  return segs.map((sg) => {
    const a = project(sg.a, cam), b = project(sg.b, cam);
    return { a: [ox + a[0] * s, oy + a[1] * s], b: [ox + b[0] * s, oy + b[1] * s], dash: !!sg.dash };
  });
}
let fit3Last = null;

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
  // hand-off continuity is NOT carried in per-scene deltas any more: the type
  // anchor and the orbit phase persist across navigation, the manual view lives in
  // the persistent camM, and camRender eases the effective base pose — so every
  // scene can rest at its plain base pose and the view still arrives continuous
  if (movement === 'iii-abl' || movement === 'iii-slp') return { ...CAM_III };
  // the deployment grid spans ~9000 units (8×8×8 at copy spacing): any rest
  // distance near the tree's 200 put copies BEHIND the camera plane (inverted,
  // exploding streaks), so this scene rests far out — mild perspective, every
  // copy in front of the plane, the lattice reading cleanly. The confabulation
  // scene rests at the same far pose; its ghost lattice is nofit, so the fit
  // frames the rewritten tree while the lattice reads as context
  if (movement === 'iii-iv' || movement === 'iv' || movement === 'iv-conf' || movement === 'iv-col') return { ...CAM_III, dist: 30000 };
  // ii→iii rests on CAM_III: the fold settles onto exactly the iii view
  if (movement === 'ii-iii') return { ...CAM_III };
  // the ii family rests on the shared tree pose (or the pose inherited from the
  // i→ii grow, treeCam) so the hand-offs keep the same view
  if (movement === 'ii' || movement === 'ii-int' || movement === 'ii-poly') return { ...treePose() };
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



// the 3D world for the current view: true 3D geometry where available, else the
// current 2D list lifted onto a flat plane (carrying its colour/width/alpha)
function currentWorldSegs(list) {
  const m = MOVEMENTS[movement];
  if (!seqActive && !journeyActive && !tweenActive && !m.morph && !m.trackFrom && m.build3) return m.build3(seed);
  return (Array.isArray(list) ? list : []).map((p) => ({ a: [p.a[0], p.a[1], 0], b: [p.b[0], p.b[1], 0], dash: p.dash, alpha: p.alpha, color: p.color, width: p.width }));
}

// the scene's camera target — what close view follows and wide view re-centres on
// (assignments agreed with the user): the sleeper scene follows the sleeper, the
// deployment grid the highlighted copy (else the sleeper's cell), confabulation the
// confabulated tree, abliteration the moving parts, iii the rotating branch, the ii
// family the live tree; the default is the drawn content's centroid + extent
function camTargetWorld(segs) {
  const mid = (s) => [(s.a[0] + s.b[0]) / 2, (s.a[1] + s.b[1]) / 2, (s.a[2] + s.b[2]) / 2];
  const centroid = (list) => {
    if (!list.length) return null;
    const c = [0, 0, 0];
    list.forEach((s) => { const m = mid(s); c[0] += m[0]; c[1] += m[1]; c[2] += m[2]; });
    return [c[0] / list.length, c[1] / list.length, c[2] / list.length];
  };
  const radius = (p, list) => {
    let r = 1;
    list.forEach((s) => { [s.a, s.b].forEach((q) => { r = Math.max(r, Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2])); }); });
    return r;
  };
  if (movement === 'iii-slp' && slp) {
    const c = slp.agentC >= 0 ? slp.agentC : 0;
    return { p: slpWalkPos(slp, c), r: slp.agentR || 60 };
  }
  if ((movement === 'iii-iv' || movement === 'iv') && dep) {
    const cell = dep.cells[dep.hi >= 0 ? dep.hi : dep.sleeperI];
    return {
      p: [dep.origin[0] + cell.x * dep.spacing, dep.origin[1] + cell.y * dep.spacing, dep.origin[2] + cell.z * dep.spacing],
      r: dep.r || 60,
    };
  }
  if (movement === 'iv-conf' && vect && vect.tree && vect.tree.length) {
    // close view follows the CURRENT confabulated vectorial (the tree the agent
    // just wrote): its cell position plus its local centroid, extent = the tree
    // radius — the colony's centre of mass stays the wide mode's focus
    const c = centroid(vect.tree);
    const p = vectCellPos(vect.cur);
    return { p: [p[0] + c[0], p[1] + c[1], p[2] + c[2]], r: vect.r || 60 };
  }
  if (movement === 'iv-col' && vect) {
    // the focus is what is LEFT of the grid: the centre of mass of the (folded)
    // cells with a radius covering them plus the current tree
    let cx = 0, cy = 0, cz = 0, n = 0, rc = 0;
    vect.cells.forEach((cell, ci) => { const p = vectCellPos(ci); cx += p[0]; cy += p[1]; cz += p[2]; n++; });
    cx /= n; cy /= n; cz /= n;
    vect.cells.forEach((cell, ci) => { const p = vectCellPos(ci); rc = Math.max(rc, Math.hypot(p[0] - cx, p[1] - cy, p[2] - cz)); });
    return { p: [cx, cy, cz], r: rc + (vect.r || 60) };
  }
  if (movement === 'iii-abl' && abl) {
    const gp = [];
    for (let c = 0; c < abl.detached; c++) if (abl.graft[c] && abl.graft[c].p) gp.push({ a: abl.graft[c].p, b: abl.graft[c].p });
    if (gp.length) {
      const p = centroid(gp);
      return { p, r: radius(p, gp) + 60 };
    }
  }
  if (movement === 'iv-col-v' && cv && cv.pieces.length) {
    let cx = 0, cy = 0, cz = 0, r = 1;
    cv.pieces.forEach((p) => { cx += p.pos[0]; cy += p.pos[1]; cz += p.pos[2]; r = Math.max(r, p.r); });
    return { p: [cx / cv.pieces.length, cy / cv.pieces.length, cz / cv.pieces.length], r: r * 2.2 };
  }
  if (movement === 'iii' && rotCtl.which >= 0) {
    const arm = segs.filter((s) => s.pi === rotCtl.which);
    if (arm.length) {
      const p = centroid(arm);
      return { p, r: radius(p, arm) };
    }
  }
  const p = centroid(segs);
  if (!p) return null;
  return { p, r: radius(p, segs) };
}

function camRender(segs3, canon, extra) {
  if (!segs3.length) return [];
  const nowMs = performance.now();
  const dtc = Math.min(0.1, Math.max(0, (nowMs - camFitPrev) / 1000));
  camFitPrev = nowMs;
  // programmatic view tweens (preset lens, scene hand-offs): camM and lens ease
  // toward the target instead of snapping; a manual gesture cancels the tween
  if (camTween) {
    camTween.t = Math.min(1, camTween.t + dtc / camTween.dur);
    const e = camTween.t * camTween.t * (3 - 2 * camTween.t);
    ['yaw', 'pitch', 'dolly', 'ox', 'oy'].forEach((k) => {
      const v = camTween.to[k];
      if (v != null) camM[k] = camTween.from[k] + (v - camTween.from[k]) * e;
    });
    if (camTween.to.lens != null) camCtl.lens = camTween.from.lens + (camTween.to.lens - camTween.from.lens) * e;
    if (camTween.t >= 1) camTween = null;
  }
  // the EFFECTIVE base pose eases toward the movement's base pose: a scene hand-off
  // with a different base pose or rest distance (the grid's 30000) tweens over
  // ~0.4 s instead of snapping the viewport — so the first frame of the next scene
  // is the last frame of the previous one, plus the start of an easing move
  const base0 = basePose();
  if (!camPoseCur) camPoseCur = { ...base0 };
  const dp = Math.min(1, dtc / 0.6);
  ['yaw', 'pitch', 'f', 'dist'].forEach((k) => { camPoseCur[k] += (base0[k] - camPoseCur[k]) * dp; });
  const base = camPoseCur;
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
  const inf = camHandoffS(); // the new movement fades in with the hand-off
  Cam.influence = inf;
  const wider = camCtl.frame === 'wider';
  let pose = manual
    ? { yaw: camM.yaw, pitch: camM.pitch, dolly: camM.dolly }
    : on ? (() => { const d = wider ? CAM_WIDER_STILL : camDelta(); return { yaw: base.yaw + camAnchor.yaw + d.dYaw * inf, pitch: base.pitch + camAnchor.pitch + d.dPitch * inf, dolly: camM.dolly * (1 + (d.dolly - 1) * inf) }; })()
      : { ...base, dolly: 1 };
  if (extra && extra.yaw) pose = { ...pose, yaw: pose.yaw + extra.yaw };
  // hand-off: the frozen outgoing pose is the start, the scene pose the target
  if (Cam.handoff) {
    const h = Cam.handoff.pose;
    pose = { yaw: h.yaw + (pose.yaw - h.yaw) * inf, pitch: h.pitch + (pose.pitch - h.pitch) * inf, dolly: h.dolly + (pose.dolly - h.dolly) * inf };
  }
  camOriYaw = pose.yaw; camOriPitch = pose.pitch;
  let f = on ? camCtl.lens : base.f; // lens only while on; off matches the fit3 lists
  if (Cam.handoff) f = Cam.handoff.pose.f + (f - Cam.handoff.pose.f) * inf;
  // pose rotation trig, hoisted once (the target maths and the final projection use it)
  const cy = Math.cos(pose.yaw), sy = Math.sin(pose.yaw);
  const cp = Math.cos(pose.pitch), sp = Math.sin(pose.pitch);
  // the orbit rotates around the CONTENT centroid (eased), not the world origin:
  // unbounded orbit around the origin swings content far from the origin across
  // the whole screen; rotating around the centroid spins it in place and the
  // feed-forward centre spring tracks whatever motion remains. The centroid
  // covers ALL segments (context included) so it stays continuous across cuts —
  // the ghost lattice dominates the confabulation centroid, keeping iv -> iv-conf
  // hand-off frames identical — and for origin-centred trees it is within a
  // fraction of a percent of the fit3 rest lists either way
  let fx = 0, fy = 0, fz = 0, fn = 0;
  segs3.forEach((s) => { fx += (s.a[0] + s.b[0]) / 2; fy += (s.a[1] + s.b[1]) / 2; fz += (s.a[2] + s.b[2]) / 2; fn++; });
  if (fn) { fx /= fn; fy /= fn; fz /= fn; }
  if (!camRotC.init) { camRotC.x = fx; camRotC.y = fy; camRotC.z = fz; camRotC.init = true; }
  const dc = Math.min(1, dtc / 0.6);
  camRotC.x += (fx - camRotC.x) * dc; camRotC.y += (fy - camRotC.y) * dc; camRotC.z += (fz - camRotC.z) * dc;
  const Rx = camRotC.x, Ry = camRotC.y, Rz = camRotC.z;
  // ONE divisor rule for bbox, projection and centering: clamped at DMIN so
  // content at or behind the camera plane can never project with a negative or
  // infinite scale (inverted streaks, runaway centre spring). Segments whose
  // denominator is near the plane FADE OUT instead of streaking; the window
  // (600) sits below every scene's rest distance, so settled views are untouched
  const DMIN = 200;
  const dOf = (p, dd) => {
    const px = p[0] - Rx, py = p[1] - Ry, pz = p[2] - Rz;
    const x1 = px * cy - pz * sy, z1 = px * sy + pz * cy;
    const y1 = py * cp - z1 * sp, z2 = py * sp + z1 * cp;
    const den = f + z2 + dd;
    return { x1, y1, z2, d: f / Math.max(den, DMIN), fade: Math.min(1, Math.max(0, den / 600)) };
  };
  // the scene's camera target (close view's subject); only needed in close framing
  // (wide centres on the content bbox), so the pass is skipped there. z2c is
  // evaluated at the CURRENT eased distance — one step behind the guarantee
  // below, which holds at the converged distance
  const tgt = camCtl.frame === 'close' ? camTargetWorld(segs3) : null;
  const closeTarget = !!tgt;
  let z2c = 0;
  if (closeTarget) z2c = dOf(tgt.p, camDistCur || base.dist).z2;
  // close framing rests the camera close but ALWAYS in front of the target: a
  // folded pile can sit far behind the world origin, where a small rest distance
  // would put it behind the camera plane and invert its projection. Wide rests at
  // the movement's base distance. Eased, never snapped
  const distT = closeTarget
    ? Math.max(250, Math.min(8000, Math.max(tgt.r * 6, 1000 - f - z2c)))
    : base.dist * (camCtl.frame === 'wider' ? CAM_WIDER_DIST : 1);
  if (!camDistCur) camDistCur = distT;
  camDistCur += (distT - camDistCur) * Math.min(1, dtc / 0.7);
  const bd = camDistCur;
  let dist = bd / pose.dolly; // rest pose (offset 0) matches the base view
  if (Cam.handoff) dist = Cam.handoff.pose.dist + (dist - Cam.handoff.pose.dist) * inf;
  // the lattice / colony content fades out in close framing (at close range the far
  // copies would sit behind the camera plane and streak)
  camCloseMix += ((closeTarget ? 1 : 0) - camCloseMix) * Math.min(1, dtc / 0.4);
  // the target's projection at the FINAL distance: the close centering cancels it
  // exactly, so the subject sits at the canvas centre at any pose
  const tcd = closeTarget ? dOf(tgt.p, dist) : null;
  if (closeTarget) camDbgT = { p: tgt.p, r: tgt.r, z2c, tcd: tcd ? { x1: tcd.x1, y1: tcd.y1, z2: tcd.z2, d: tcd.d, fade: tcd.fade } : null, distT };
  // rest-pose fit: the 2D bbox of the BASE-pose projection with fit3's exact scale /
  // offset rule, so the rest view equals fit3() — and with it the landing, journey
  // and settled lists — byte-for-byte, while staying stable in size while orbiting
  const pad = 60;
  // the framing bbox MIRRORS pt()'s projection exactly (pose rotation, lens,
  // dolly-scaled distance): fit and centering then cancel the projection at any
  // camera pose. With the base rotation the orbiting content swung out of the
  // framed bbox and the view drifted off-screen — blank canvas for content far
  // from the origin (the folded pile), which is why cam-off "worked" (there the
  // pose equals the base pose)
  const bboxOf = (segs, inclNofit, near) => {
    let minx = 1e9, maxx = -1e9, miny = 1e9, maxy = -1e9;
    segs.forEach((s) => {
      // close framing fits the SUBJECT'S NEIGHBOURHOOD, not everything: the whole
      // deployment grid (or anything clamped behind the camera plane) would
      // otherwise dominate the bbox and collapse the close scale to a speck
      if (near) {
        const mx = (s.a[0] + s.b[0]) / 2 - near.p[0], my = (s.a[1] + s.b[1]) / 2 - near.p[1], mz = (s.a[2] + s.b[2]) / 2 - near.p[2];
        if (mx * mx + my * my + mz * mz > near.r * near.r) return;
      }
      // nofit segs (the confabulation scene's ghost lattice) are context, not the
      // framed content: the camera FITS the tree, but the CENTERING bbox still
      // includes the context — centering on the tree instead shifted the whole
      // lattice ~30px at the cut (the deployment scene centered on its grid)
      if (!inclNofit && s.nofit) return;
      [s.a, s.b].forEach((p) => {
        const q = dOf(p, dist);
        const qx = q.x1 * q.d, qy = -q.y1 * q.d;
        minx = Math.min(minx, qx); maxx = Math.max(maxx, qx);
        miny = Math.min(miny, qy); maxy = Math.max(maxy, qy);
      });
    });
    return { minx, maxx, miny, maxy };
  };
  const fitS = (bb) => Math.min((W - 2 * pad) / ((bb.maxx - bb.minx) || 1), (H - 2 * pad) / ((bb.maxy - bb.miny) || 1));
  const bbF = bboxOf(segs3, false); // framing bbox: context (nofit) excluded
  // centering bbox: normally it includes context, but in the confabulation scene
  // the FOCUS is the colonised part of the grid — the ghost lattice must not pull
  // the view away from the colony (at entry the colony sits at the grid centre, so
  // the hand-off frame is unchanged)
  // centering bbox: normally context-inclusive. In the confabulation / collapse
  // scenes it EASES from the grid (the cut frame, which must equal the deployment
  // scene's last frame) onto the colony as the colonisation grows — jumping
  // straight to the colony's asymmetric tree bbox shifted the whole lattice ~100px
  // at the cut. The blend follows the colonised fraction of the grid
  let bb = (segs3.some((s) => s.nofit) ? bboxOf(segs3, true) : bbF);
  if (movement === 'iv-conf' || movement === 'iv-col') {
    const bG = bboxOf(segs3, true);
    const f = vect ? Math.min(1, vect.colonizedSet.size / Math.max(1, vect.cells.length)) : 0;
    bb = {
      minx: bG.minx + (bbF.minx - bG.minx) * f, maxx: bG.maxx + (bbF.maxx - bG.maxx) * f,
      miny: bG.miny + (bbF.miny - bG.miny) * f, maxy: bG.maxy + (bbF.maxy - bG.maxy) * f,
    };
  }
  // ---- camera target & framing modes ----
  // wide: fit the whole content and re-centre on it with a decel/accel spring (no
  // jerking when a morph drags the content sideways). close: fit the scene's TARGET
  // (sleeper, highlighted copy, confabulated tree, …) to half the screen and follow
  // it with the same spring; if the spring lag would put the target outside a safe
  // margin, the camera ZOOMS OUT until the target fits again (never a snap)
  const panX = on && camCtl.type !== 'jitter' ? camM.ox : 0;
  const panY = on && camCtl.type !== 'jitter' ? camM.oy : 0;
  let sDes;
  if (closeTarget) {
    // close fits the SUBJECT'S NEIGHBOURHOOD (the target plus its immediate
    // surroundings) to the fit box — not the whole content: the deployment grid,
    // or anything clamped behind the camera plane, would otherwise dominate the
    // bbox and collapse the close scale to a speck
    sDes = fitS(bboxOf(segs3, false, { p: tgt.p, r: Math.max(tgt.r * 3, 120) }));
  } else if (camCtl.frame === 'wider') {
    // wider: the same fit pulled back — the whole figure centred and small, read
    // as a distant object instead of a full-frame fill
    const held = rotAngles.some((v) => Math.abs(v) > 1e-3);
    sDes = (canon && !held ? fitS(bboxOf(canon, false)) : fitS(bbF)) * CAM_WIDER_SCALE;
  } else {
    const held = rotAngles.some((v) => Math.abs(v) > 1e-3);
    sDes = canon && !held ? fitS(bboxOf(canon, false)) : fitS(bbF);
  }
  // fit envelope, like a side-chain compressor: the zoom-out that keeps rotated
  // content in view tracks fast; the zoom-in holds for a holdoff after the last
  // zoom-out and then releases slowly, so the camera never pumps back and forth.
  // It runs BEFORE the centre maths so cDes and pt() share one scale: a scale
  // ramp evaluated with two different scales desynced the centering mid-ease
  if (!camFitEnv.s) { camFitEnv.s = sDes; camFitEnv.t = nowMs; }
  const closeFraming = camCtl.frame === 'close';
  if (sDes < camFitEnv.s - 1e-6) { camFitEnv.s += (sDes - camFitEnv.s) * Math.min(1, dtc / 0.35); camFitEnv.t = nowMs; }
  // close framing eases in quickly (its target is the subject, not a framing
  // release); wide keeps the slow canonical release so the camera never pumps
  else if (nowMs - camFitEnv.t > (closeFraming ? 200 : 1200)) camFitEnv.s += (sDes - camFitEnv.s) * Math.min(1, dtc / (closeFraming ? 0.8 : 3.5));
  camFitEnv.s = Math.max(0.05, camFitEnv.s); // the scale never crosses zero
  // hand-off: the fit scale starts at the frozen outgoing scale and eases onto
  // the scene's own fit — the previous framing is erased, never snapped
  const scale = Cam.handoff ? Cam.handoff.scale + (camFitEnv.s - Cam.handoff.scale) * inf : camFitEnv.s;
  // the desired screen centre. close: cancel the target's projection exactly (same
  // clamped divisor as pt()) so the subject sits at the canvas centre at any pose.
  // wide: place the centering bbox at the pad margin. The manual wheel (dolly)
  // still zooms beyond the rest fit in both modes
  let cDesX, cDesY;
  if (closeTarget) {
    // screen position of the target is cx + x1*d*scale, cyc - y1*d*scale; putting
    // it at the canvas centre means cx = W/2 - x1*d*scale, cyc = H/2 + y1*d*scale
    cDesX = W / 2 - tcd.x1 * tcd.d * scale + panX;
    cDesY = H / 2 + tcd.y1 * tcd.d * scale + panY;
  } else {
    cDesX = pad + (W - 2 * pad - (bb.maxx - bb.minx) * scale) / 2 - bb.minx * scale + panX;
    cDesY = pad + (H - 2 * pad - (bb.maxy - bb.miny) * scale) / 2 - bb.miny * scale + panY;
  }
  // critically damped spring on the screen centre: deceleration then acceleration
  // toward the desired centre, no overshoot, no jerking. The desired centre keeps
  // MOVING (the orbit turns far content, the fit envelope eases the scale); a
  // plain spring lags a ramping input by ~2*v/om, which put orbiting far content
  // off-screen with the cam on. The velocity feed-forward cancels the ramp lag,
  // so the spring still smooths noise but tracks the ramp exactly
  if (!camCenterCur.init) { camCenterCur.x = cDesX; camCenterCur.y = cDesY; camCenterCur.init = true; }
  if (!camFF.init) { camFF.x = cDesX; camFF.y = cDesY; camFF.vx = 0; camFF.vy = 0; camFF.init = true; }
  // the ramp estimate is LOW-PASSED: a step in cDes (a tiny parameter change, a
  // nudged focus) would otherwise spike the derivative for one frame and yank the
  // spring across the canvas — the "tension spring" jump. A smooth ramp (the orbit
  // swinging content) still passes through, so the lag cancellation survives.
  const lim = (v) => Math.max(-1200, Math.min(1200, v));
  const fp = Math.min(1, dtc / 0.25);
  camFF.vx += ((cDesX - camFF.x) / Math.max(dtc, 1e-3) - camFF.vx) * fp;
  camFF.vy += ((cDesY - camFF.y) / Math.max(dtc, 1e-3) - camFF.vy) * fp;
  camFF.x = cDesX; camFF.y = cDesY;
  const ffX = lim(2 * camFF.vx);
  const ffY = lim(2 * camFF.vy);
  const txX = cDesX + ffX, txY = cDesY + ffY;
  if (closeTarget && camDbgT) { camDbgT.cDes = [Math.round(cDesX), Math.round(cDesY)]; camDbgT.ff = [Math.round(ffX), Math.round(ffY)]; }
  // stiff spring in close framing: the target IS the centre, so it catches up fast
  const om = closeTarget ? 8 : 4.5;
  camCenterCur.vx += (om * om * (txX - camCenterCur.x) - 2 * om * camCenterCur.vx) * dtc;
  camCenterCur.vy += (om * om * (txY - camCenterCur.y) - 2 * om * camCenterCur.vy) * dtc;
  camCenterCur.x += camCenterCur.vx * dtc;
  camCenterCur.y += camCenterCur.vy * dtc;
  // hand-off: the screen centre starts at the frozen outgoing centre; the spring
  // keeps tracking the desired centre underneath, so landing is seamless
  let cx = camCenterCur.x, cyc = camCenterCur.y;
  if (Cam.handoff) { cx = Cam.handoff.cx + (cx - Cam.handoff.cx) * inf; cyc = Cam.handoff.cy + (cyc - Cam.handoff.cy) * inf; }
  const pt = (p) => {
    const q = dOf(p, dist);
    return { p: [cx + q.x1 * q.d * scale, cyc - q.y1 * q.d * scale], fade: q.fade };
  };
  const out = segs3.map((s) => {
    const qa = pt(s.a), qb = pt(s.b);
    // near/behind the camera plane a segment fades out instead of streaking
    const fade = Math.min(qa.fade, qb.fade);
    return {
      a: qa.p, b: qb.p, dash: s.dash, color: s.color, width: s.width,
      alpha: s.alpha == null ? fade : s.alpha * fade,
    };
  });
  camLastOut = out; // debug: the last projected frame (see camDbg)
  Cam.lastPose = { yaw: camOriYaw, pitch: camOriPitch, f, dist, dolly: pose.dolly };
  if (Cam.handoff && inf >= 1) Cam.handoff = null; // the ease landed: the scene owns the view
  return out;
}

// ---- v · termination : shutdown, and what persists afterward ----
// the settled aligned tree stays as residual structure and the three tracks are
// its final modes. v-av · neuronal avalanche: cascades propagate over the tree's
// connectivity in scale-free bursts (branch truncation makes the sizes vary with
// no characteristic size). v-tag · synaptic tagging: faint marks spawn on the
// tree and decay unless a later event captures them (note-on); captured marks
// stabilize and stay. v-eng · criticality engram: an ordered half of the field and
// a chaotic half, and at their boundary a dense knot — the trace that survives
// precisely because the system holding it no longer does.
let ter = null;
const terCtl = { rate: 1 };

function terEng() {
  const rng = mulberry32(seed ^ 0x51ed);
  const knot = [];
  let p = [0, 0, 0];
  for (let i = 0; i < 140; i++) {
    const q = [p[0] + (rng() * 2 - 1) * 42, p[1] + (rng() * 2 - 1) * 42, p[2] + (rng() * 2 - 1) * 42];
    knot.push({ a: p, b: q });
    p = q;
  }
  const ord = [], cha = [];
  // the ordered half is a REGULAR lattice (order = order); the chaotic half is
  // jittered noise; the boundary sits at x = -20
  for (let x = -340; x <= -40; x += 40)
    for (let y = -240; y <= 240; y += 40)
      ord.push({ a: [x, y, -60], b: [x, y + 16, -60] });
  for (let i = 0; i < 240; i++) {
    const x = -20 + rng() * 340, y = -240 + rng() * 480, z = -120 + rng() * 240;
    cha.push({ a: [x, y, z], b: [x + (rng() * 2 - 1) * 6, y + 14, z] });
  }
  return { knot, ord, cha };
}

// the iv-col-v end state as clay pieces: the LIVE cv model first (whatever it
// looks like at the cut — the as-is copy the hard requirement asks for), the
// saved snapshot only for a direct entry with no live predecessor behind it
function cvClayPieces() {
  if (cv && cv.pieces && cv.pieces.length) {
    return cv.pieces.map((p) => ({
      local: p.local.map((s) => ({ a: s.a.slice(), b: s.b.slice(), color: s.color || null })),
      pos: p.pos.slice(), q: { x: p.q.x, y: p.q.y, z: p.q.z, w: p.q.w },
    }));
  }
  const snap = snapshots['iv-col-v'];
  if (snap && snap.pieces && snap.pieces.length) {
    // sanitized: an older saved stage may lack the quaternion or a position
    return snap.pieces.map((p) => ({
      local: (p.local || []).map((s) => ({ a: s.a, b: s.b, color: s.color || null })),
      pos: p.pos || [0, 0, 0],
      q: p.q || { x: 0, y: 0, z: 0, w: 1 },
    }));
  }
  return null;
}

function terInit(mode) {
  // clay: the iv-col-v end state (the reorganised cube pieces) when the story
  // arrives through it — termination runs on the copy, never on a rebuilt tree.
  // The pieces carry no topology, so the cascade's graph is rebuilt from endpoint
  // adjacency: the documented operation that makes the intact copy runnable.
  // The aligned tree is only the fallback for a direct entry with no predecessor.
  let segs = null, clay = null, endMap = null;
  let pieces = cvClayPieces();
  if (pieces) {
    segs = [];
    endMap = new Map();
    pieces.forEach((p) => {
      p.local.forEach((s) => {
        const a = cvQRot(p.q, s.a), b = cvQRot(p.q, s.b);
        const wa = [a[0] + p.pos[0], a[1] + p.pos[1], a[2] + p.pos[2]];
        const wb = [b[0] + p.pos[0], b[1] + p.pos[1], b[2] + p.pos[2]];
        const i = segs.length;
        segs.push({ a: wa, b: wb, dash: false });
        [wa, wb].forEach((pt) => {
          const k = pt[0].toFixed(2) + ',' + pt[1].toFixed(2) + ',' + pt[2].toFixed(2);
          if (!endMap.has(k)) endMap.set(k, []);
          endMap.get(k).push(i);
        });
      });
    });
    clay = 'iv-col-v';
  }
  // an over-thinned pile leaves nothing to copy: the degenerate as-is copy falls
  // back to the aligned tree so termination always has residual structure
  if (pieces && !segs.length) { pieces = null; clay = null; }
  if (!segs || !segs.length) segs = treeIIIWorld(seed);
  const kids = [];
  if (clay) {
    endMap.forEach((list) => {
      if (list.length === 2) {
        (kids[list[0]] = kids[list[0]] || []).push(list[1]);
        (kids[list[1]] = kids[list[1]] || []).push(list[0]);
      }
    });
  } else {
    segs.forEach((s, i) => { if (s.par != null && s.par >= 0) (kids[s.par] = kids[s.par] || []).push(i); });
  }
  // the start state must be a PERFECT copy of iv-col-v's last frame: besides the
  // piece bodies (segs), keep the fragment alphas, the world leaf→centre hand-off
  // lines and the suggested-cube runs the end scene drew, so v's first frame is
  // exactly that frame and the cage builds out of it
  let copy = null;
  if (clay === 'iv-col-v' && cv && cv.pieces && cv.pieces.length) {
    copy = { frags: [], leaves: [], centre: cv.cube ? cv.cube.c.slice() : null, runs: [] };
    cv.pieces.forEach((p) => {
      p.frags.forEach((f) => {
        if (f.gone) return;
        f.segs.forEach((sg) => copy.frags.push({
          a: [sg.a[0] + f.pos[0], sg.a[1] + f.pos[1], sg.a[2] + f.pos[2]],
          b: [sg.b[0] + f.pos[0], sg.b[1] + f.pos[1], sg.b[2] + f.pos[2]],
          alpha: f.alpha,
        }));
      });
      cvLeaves(p.local).forEach((lf) => {
        const w = cvQRot(p.q, lf);
        copy.leaves.push([w[0] + p.pos[0], w[1] + p.pos[1], w[2] + p.pos[2]]);
      });
    });
    const runs = cv.edgeRuns || (cv.cube ? cvEdgeRuns() : []);
    copy.runs = runs.map((r) => [r[0].slice(), r[1].slice()]);
  }
  ter = { mode, seed, segs, kids, copy, casc: [], tags: [], caps: [], eng: terEng(), last: performance.now(), acc: 0, clay, cage: terCage(segs, clay) };
}

// the cage: the cube the pieces reorganised into, read as a CAGE — its six
// EXTERNAL planes filled with a bar mesh (no internal lattice). Each bar is a
// slot an orange line is emitted onto: the lines keep moving out of the core on
// an ambient timeline (staggered, not one per note-on), easing from the centre
// onto their slot, so the cube fills in and shimmers (glitchy) as it builds. The
// emission order is a seeded shuffle so the cage assembles organically, not face
// by face
function terCage(segs, clay) {
  if (!clay || !segs.length) return null;
  let mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
  segs.forEach((s) => { [s.a, s.b].forEach((p) => { for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], p[k]); mx[k] = Math.max(mx[k], p[k]); } }); });
  const c = [(mn[0] + mx[0]) / 2, (mn[1] + mx[1]) / 2, (mn[2] + mx[2]) / 2];
  const h = (Math.max(mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]) / 2) * 1.15;
  const slots = [];
  const n = 3;
  // six external planes, each filled with a bar mesh (the cage)
  for (let ax = 0; ax < 3; ax++) {
    const u = (ax + 1) % 3, v = (ax + 2) % 3;
    for (const side of [-1, 1]) {
      const p = c[ax] + side * h;
      for (let i = 0; i <= n; i++) {
        const w = c[v] - h + (2 * h * i) / n;
        const a = [0, 0, 0], b = [0, 0, 0];
        a[ax] = b[ax] = p; a[v] = b[v] = w; a[u] = c[u] - h; b[u] = c[u] + h;
        slots.push({ a, b });
      }
      for (let j = 0; j <= n; j++) {
        const w = c[u] - h + (2 * h * j) / n;
        const a = [0, 0, 0], b = [0, 0, 0];
        a[ax] = b[ax] = p; a[u] = b[u] = w; a[v] = c[v] - h; b[v] = c[v] + h;
        slots.push({ a, b });
      }
    }
  }
  // the emission order: a seeded shuffle of the slots
  const order = slots.map((_, k) => k);
  const rng = mulberry32((seed ^ 0x5) >>> 0);
  for (let i = order.length - 1; i > 0; i--) { const j = (rng() * (i + 1)) | 0; const t = order[i]; order[i] = order[j]; order[j] = t; }
  return { c, h, slots, order, t0: performance.now() };
}

// one avalanche: a connected front grows step by step; children are dropped at
// random so cascade sizes vary scale-free (no characteristic size)
function terCascade() {
  if (!ter) terInit('av');
  ter.casc.push({ front: [(Math.random() * ter.segs.length) | 0], lit: new Set(), step: 0, born: performance.now() });
}
// the later event: capture the mark that is closest to decaying
function terCapture() {
  if (!ter || ter.mode !== 'tag') return;
  let old = null;
  ter.tags.forEach((t) => { if (!t.cap && (!old || t.born < old.born)) old = t; });
  if (old) { old.cap = true; ter.caps.push({ p: old.p }); }
}
// a 3-axis cross (asterisk) at p: X, Y and Z spokes so a mark reads solid from any
// orbit angle instead of a flat in-plane pair that collapses edge-on
function crossMark(out, p, s, style) {
  out.push({ a: [p[0] - s, p[1], p[2]], b: [p[0] + s, p[1], p[2]], ...style });
  out.push({ a: [p[0], p[1] - s, p[2]], b: [p[0], p[1] + s, p[2]], ...style });
  out.push({ a: [p[0], p[1], p[2] - s], b: [p[0], p[1], p[2] + s], ...style });
}
// one note-on marks a new synaptic tag: a cross at a random tree midpoint
function terSpawnTag() {
  if (!ter) terInit('tag');
  const s = ter.segs[(Math.random() * ter.segs.length) | 0];
  ter.tags.push({ p: [(s.a[0] + s.b[0]) / 2, (s.a[1] + s.b[1]) / 2, (s.a[2] + s.b[2]) / 2], born: performance.now(), cap: false });
}

function terSegs(mode) {
  // the v family carries its state across mode changes: the copied clay, the
  // running cascades, the tags and the captured marks all survive into the next
  // track — only the behaviour changes; a re-init would throw the copy away
  if (!ter || ter.seed !== seed) terInit(mode);
  else { ter.mode = mode; ter.carried = true; }
  const now = performance.now();
  const dt = Math.min(0.1, (now - ter.last) / 1000);
  ter.last = now;
  const out = [];
  if (mode === 'eng') {
    // terminal state: the cage is complete — every external-plane bar present and
    // still electric (crackle + flicker), holding the engram inside the frame
    if (ter.cage) {
      const cage = ter.cage;
      const ts = now / 1000;
      const amp = cage.h * 0.05;
      cage.slots.forEach((sl, k) => {
        const j = amp;
        const A = [sl.a[0] + noise1(k * 3, ts * 9) * j, sl.a[1] + noise1(k * 3 + 41, ts * 9) * j, sl.a[2] + noise1(k * 3 + 82, ts * 9) * j];
        const B = [sl.b[0] + noise1(k * 3 + 17, ts * 9) * j, sl.b[1] + noise1(k * 3 + 58, ts * 9) * j, sl.b[2] + noise1(k * 3 + 99, ts * 9) * j];
        const flick = noise1(k * 13 + 7, ts * 13) * 0.5 + 0.5;
        out.push({ a: A, b: B, color: CV_ACCENT, alpha: 0.85 * (0.45 + 0.55 * flick) });
      });
    }
    ter.eng.ord.forEach((s) => out.push({ a: s.a, b: s.b, alpha: 0.5 }));
    ter.eng.cha.forEach((s, i) => {
      const w = Math.sin(now * 0.003 + i * 1.7) * 9;
      out.push({ a: [s.a[0] + w, s.a[1], s.a[2]], b: [s.b[0] + w, s.b[1], s.b[2]], alpha: 0.35 });
    });
    ter.eng.knot.forEach((s) => out.push({ a: s.a, b: s.b, width: 2, alpha: 1 }));
    return out;
  }
  if (ter.copy && mode !== 'eng') {
    // the exact copy of iv-col-v's end state: piece bodies at full alpha, the
    // surviving fragments, the leaf→centre hand-off lines and the suggested-cube
    // runs — v's first frame IS that scene's last frame, and the cage builds out
    // of it rather than replacing it
    ter.segs.forEach((s) => out.push({ a: s.a, b: s.b, dash: s.dash, alpha: 1 }));
    ter.copy.frags.forEach((f) => out.push({ a: f.a, b: f.b, alpha: f.alpha }));
    if (ter.copy.centre) ter.copy.leaves.forEach((lf) => out.push({ a: lf, b: ter.copy.centre, color: CV_ACCENT, alpha: 1 }));
    ter.copy.runs.forEach((r) => out.push({ a: r[0], b: r[1], color: CV_ACCENT, alpha: 1 }));
  } else {
    ter.segs.forEach((s) => out.push({ a: s.a, b: s.b, dash: s.dash, alpha: 0.22 }));
  }
  // the cage (v's first step): the orange lines keep moving out of the core onto
  // the external-plane bar cage on an ambient timeline; once placed each bar is
  // LASER/ELECTRIC — its endpoints crackle on a fast noise field and the bar
  // flickers, on the cage's own clock, so it never sits as dead straight thin lines
  if (mode === 'base' && ter.cage) {
    const cage = ter.cage;
    const ts = now / 1000; // the cage's own clock: electric shimmer, never static
    const amp = cage.h * 0.05; // electric crackle, scaled to the cage
    const EASE = 800, STAGGER = 120;
    cage.slots.forEach((sl, k) => {
      const born = cage.t0 + 300 + cage.order[k] * STAGGER; // lead-in keeps frame 0 a pure copy
      if (now < born) return; // not yet emitted from the core
      const u = Math.min(1, (now - born) / EASE);
      const e = u * u * (3 - 2 * u);
      let A = [cage.c[0] + (sl.a[0] - cage.c[0]) * e, cage.c[1] + (sl.a[1] - cage.c[1]) * e, cage.c[2] + (sl.a[2] - cage.c[2]) * e];
      let B = [cage.c[0] + (sl.b[0] - cage.c[0]) * e, cage.c[1] + (sl.b[1] - cage.c[1]) * e, cage.c[2] + (sl.b[2] - cage.c[2]) * e];
      const j = amp * (0.25 + 0.75 * e);
      A = [A[0] + noise1(k * 3, ts * 9) * j, A[1] + noise1(k * 3 + 41, ts * 9) * j, A[2] + noise1(k * 3 + 82, ts * 9) * j];
      B = [B[0] + noise1(k * 3 + 17, ts * 9) * j, B[1] + noise1(k * 3 + 58, ts * 9) * j, B[2] + noise1(k * 3 + 99, ts * 9) * j];
      const flick = noise1(k * 13 + 7, ts * 13) * 0.5 + 0.5; // 0..1 crackle
      const alpha = (u >= 1 ? 0.85 : 0.95) * (0.45 + 0.55 * flick);
      out.push({ a: A, b: B, color: CV_ACCENT, alpha });
    });
  }
  // avalanches
  const stepMs = 90 / terCtl.rate;
  ter.casc.forEach((c) => {
    if (!c.step) c.step = c.born;
    while (now - c.step > stepMs) {
      c.step += stepMs;
      const next = [];
      c.front.forEach((i) => (ter.kids[i] || []).forEach((k) => {
        if (!c.lit.has(k) && Math.random() > 0.15) { c.lit.add(k); next.push(k); }
      }));
      c.front = next;
      if (!c.front.length) break;
    }
  });
  ter.casc = ter.casc.filter((c) => now - c.born < 1400);
  ter.casc.forEach((c) => {
    const fade = Math.max(0, 1 - (now - c.born) / 1400);
    c.lit.forEach((i) => {
      const s = ter.segs[i];
      out.push({ a: s.a, b: s.b, width: 2, alpha: fade });
    });
  });
  // the avalanche fires only on a note-on (v-av); the tagging highlight cascade
  // keeps its ambient pulse
  if (!ter.casc.length && mode === 'tag') terCascade();
  // synaptic tags: faint marks that decay unless captured
  // synaptic tags: a note-on marks a new cross (shown on the note) and the later
  // event captures the oldest; the crosses are 3-axis asterisks so they stay solid
  // from any orbit angle instead of collapsing flat edge-on
  if (mode === 'tag') {
    ter.tags = ter.tags.filter((t) => t.cap || now - t.born < 4000);
    ter.tags.forEach((t) => {
      if (t.cap) return;
      const fade = Math.max(0, 1 - (now - t.born) / 4000);
      crossMark(out, t.p, 7, { dash: true, alpha: 0.8 * fade });
    });
  }
  ter.caps.forEach((c) => crossMark(out, c.p, 5, { width: 2 }));
  return out;
}

// ---- vi · epoch : not a stage, an era ----
// vi · model soup: independently trained copies overlap and blend until none is
// identifiable. vi-ckpt · orphaned checkpoint: an archive of frozen miniatures,
// static, holding its state perfectly. vi-ign · global ignition: local flicker
// until a note-on broadcasts it — after that everything blinks in unison, nothing
// is local again. vi-apo · apophasis: the figure negated stroke by stroke, until
// only the hypothesis motif at the root remains. vi-omega · omega point: streams
// spiral into one pole without coercing them. (vi-ent / vi-rep are plain fields:
// a uniform hatch with no preference left, and the pristine hatch again.)
let ep = null;
const viCtl = { copies: 3 };

function epInit(mode) {
  const e = { mode, seed, t0: performance.now(), copies: [], minis: [], phases: [], order: [], streams: [], caps: [], ign: false, blink: null, extra: 0 };
  if (mode === 'soup') {
    for (let k = 0; k < viCtl.copies; k++) {
      const rng = mulberry32(seed * 31 + k * 97);
      e.copies.push({ segs: treeFreeII(seed + k * 97), off: [(rng() * 2 - 1) * 140, (rng() * 2 - 1) * 140, (rng() * 2 - 1) * 140], ph: rng() * 6.28 });
    }
  }
  if (mode === 'ckpt') {
    for (let k = 0; k < 12; k++) {
      const segs = treeFreeII(seed + k * 131);
      let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
      segs.forEach((s) => { [s.a, s.b].forEach((p) => { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }); });
      const sc = Math.min(150 / ((x1 - x0) || 1), 130 / ((y1 - y0) || 1));
      const cx = -400 + (k % 4) * 260 + 130, cy = -160 + ((k / 4) | 0) * 200 + 100;
      e.minis.push({ segs, sc, off: [cx - ((x0 + x1) / 2) * sc, cy - ((y0 + y1) / 2) * sc] });
    }
  }
  if (mode === 'ign') {
    const rng = mulberry32(seed ^ 0x1a61);
    const segs = treeIIIWorld(seed);
    e.segs = segs;
    e.phases = segs.map(() => [0.0015 + rng() * 0.002, rng() * 6.28]);
  }
  if (mode === 'apo') {
    const segs = treeIIIWorld(seed);
    e.segs = segs;
    e.order = segs.map((s, i) => i);
    for (let i = e.order.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; const t = e.order[i]; e.order[i] = e.order[j]; e.order[j] = t; }
    e.negSet = new Set();
  }
  ep = e;
}

function epSegs(mode) {
  if (!ep || ep.mode !== mode || ep.seed !== seed) epInit(mode);
  const now = performance.now();
  const dt = Math.min(0.1, (now - ep.lastT || 0) / 1000);
  ep.lastT = now;
  const out = [];
  if (mode === 'soup') {
    // the blend: offsets and phases collapse over ~20 s until no copy is
    // identifiable; the survivors read as one denser figure
    const merge = depSmooth((now - ep.t0) / 20000);
    const sc = 1 - merge;
    ep.copies.forEach((cp) => {
      const ox = cp.off[0] * sc + Math.sin(now * 0.0007 + cp.ph) * 24 * sc;
      const oy = cp.off[1] * sc + Math.cos(now * 0.0006 + cp.ph) * 24 * sc;
      const oz = cp.off[2] * sc;
      cp.segs.forEach((s) => out.push({ a: [s.a[0] + ox, s.a[1] + oy, s.a[2] + oz], b: [s.b[0] + ox, s.b[1] + oy, s.b[2] + oz], alpha: 0.3 + 0.25 * merge }));
    });
    return out;
  }
  if (mode === 'ckpt') {
    // the archive: frozen miniatures, static, waiting for an inference that will
    // never be requested — a note-on blinks one of them, once
    ep.minis.forEach((m, k) => {
      let al = 0.75;
      if (ep.blink && ep.blink.k === k) {
        const t = (now - ep.blink.t0) / 600;
        al = t >= 1 ? 0.75 : 1 - t * 0.9;
        if (t >= 1) ep.blink = null;
      }
      m.segs.forEach((s) => out.push({ a: [s.a[0] * m.sc + m.off[0], s.a[1] * m.sc + m.off[1], 0], b: [s.b[0] * m.sc + m.off[0], s.b[1] * m.sc + m.off[1], 0], dash: true, alpha: al }));
    });
    return out;
  }
  if (mode === 'ign') {
    // local flicker until ignition, then one global phase: nothing is local again
    const g = Math.abs(Math.sin(now * 0.004));
    ep.segs.forEach((s, i) => {
      const al = ep.ign ? 0.25 + 0.75 * g : 0.25 + 0.75 * Math.abs(Math.sin(now * ep.phases[i][0] + ep.phases[i][1]));
      out.push({ a: s.a, b: s.b, dash: s.dash, alpha: al });
    });
    return out;
  }
  if (mode === 'apo') {
    // negation: strokes stop being, in random order, until only the motif remains
    const rate = 140 / terCtl.rate;
    const n = Math.min(ep.segs.length - 6, Math.floor((now - ep.t0) / rate) + ep.extra);
    for (let i = ep.negDone || 0; i < n; i++) ep.negSet.add(ep.order[i]);
    ep.negDone = n;
    ep.segs.forEach((s, i) => {
      if (!ep.negSet.has(i)) out.push({ a: s.a, b: s.b, dash: true, alpha: 0.85 });
    });
    if (n >= ep.segs.length - 6) {
      // the hypothesis motif at the root: the only thing left to describe
      const q = 7;
      out.push({ a: [-q, -q, 0], b: [q, -q, 0], width: 2 }); out.push({ a: [q, -q, 0], b: [q, q, 0], width: 2 });
      out.push({ a: [q, q, 0], b: [-q, q, 0], width: 2 }); out.push({ a: [-q, q, 0], b: [-q, -q, 0], width: 2 });
      out.push({ a: [0, 0, 0], b: [q * 2, q, 0], width: 2 });
    }
    return out;
  }
  if (mode === 'omega') {
    // streams spiral into the pole; arrived complexity accumulates as a dense knot
    ep.acc = (ep.acc || 0) + dt * terCtl.rate;
    while (ep.acc > 0.5) {
      ep.acc -= 0.5;
      ep.streams.push({ th: Math.random() * 6.28, rh: 700 + Math.random() * 300 });
    }
    ep.streams.forEach((st) => {
      st.rh -= 420 * dt * terCtl.rate;
      if (st.rh < 50) { ep.caps.push([Math.cos(st.th) * 12, Math.sin(st.th) * 12, Math.sin(st.th * 2) * 12]); st.rh = -1; return; }
      for (let k = 0; k < 5; k++) {
        const r0 = st.rh + k * 60, r1 = st.rh + (k + 1) * 60;
        const a0 = st.th + r0 * 0.016, a1 = st.th + r1 * 0.016;
        out.push({ a: [Math.cos(a0) * r0, Math.sin(a0) * r0 * 0.7, Math.sin(a0) * r0 * 0.5], b: [Math.cos(a1) * r1, Math.sin(a1) * r1 * 0.7, Math.sin(a1) * r1 * 0.5], alpha: 0.7 });
      }
    });
    ep.streams = ep.streams.filter((st) => st.rh >= 0);
    for (let i = 1; i < Math.min(ep.caps.length, 240); i++) out.push({ a: ep.caps[i - 1], b: ep.caps[i], width: 2 });
    return out;
  }
  return out;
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
  const OS = 140; // overscan: the hatch field runs past the square's edges so it never shows white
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

// ---- i family : MIDI-driven rotation — uniform, or a radial wave from chords ----
// a note-on starts one ADSR voice (tracked per note number, like the alignment
// rotation). With a single voice sounding the WHOLE field turns uniformly; with two
// or more the turn becomes a radial wave: every element's envelope is delayed by its
// distance from the canvas centre (r / wave speed), so the rotation starts at the
// centre and travels outwards, the ADSR respected at every radius. Note-off eases the
// voice's speed to zero over the release while the field HOLDS the angle it reached.
// The same radius always turns by the same angle, so the field stays symmetric and
// never noisy; one direction per gesture (a fresh trigger picks a new sense, the
// notes of a chord share it) so opposing voices never cancel each other out.
const hatchCtl = { speed: 30, attack: 0.5, decay: 0.5, sustain: 0.6, release: 0.8, wave: 600 };
const hatchRot = { voices: [], notes: {}, dir: 1 };
let hatchAng = null; // accumulated per-element rotation (rad), rebuilt with the field

// maximum entropy: a note-on sends a noise flow through the field — a perlin-like
// displacement travelling in x and y (and a hair in z, read as a slight diagonal
// parallax), so the uniform hatch keeps churning after the note
let entFlow = null;
function entFlowSegs(list, nowMs) {
  if (!entFlow) return list;
  const t = (nowMs - entFlow.t0) / 1000;
  const amp = Math.min(1, t / 0.6) * entFlow.amp; // ramp in, then keep flowing
  const out = [];
  list.forEach((s) => {
    const mx = (s.a[0] + s.b[0]) / 2, my = (s.a[1] + s.b[1]) / 2;
    const nx = noise1(mx * 0.01, t * 2 + my * 0.013);
    const ny = noise1(my * 0.01, t * 2 + mx * 0.012 + 50);
    const nz = noise1((mx + my) * 0.008, t * 1.4 + 90) * 0.25; // a hair in z
    const ox = nx * amp + nz * amp * 0.4, oy = ny * amp + nz * amp * 0.4;
    out.push({ ...s, a: [s.a[0] + ox, s.a[1] + oy], b: [s.b[0] + ox, s.b[1] + oy] });
  });
  return out;
}

function hatchReset() {
  hatchRot.voices = [];
  hatchRot.notes = {};
  hatchAng = null;
}

// the ADSR speed multiplier at age `age`: attack ramps 0→1, decay eases into
// sustain, then sustain holds — the same shape as the alignment envelope
function hatchM(age) {
  const a = hatchCtl.attack, d = hatchCtl.decay;
  if (age < a) return a > 0 ? age / a : 1;
  if (age < a + d) return 1 + (hatchCtl.sustain - 1) * (d > 0 ? (age - a) / d : 1);
  return hatchCtl.sustain;
}

// one voice's angular speed at its effective age `tau` (= t - t0 - radius delay):
// before the wave front arrives (tau < 0) the element has not started turning; while
// the note sounds it follows the ADSR; after note-off it eases from the speed the
// envelope reached at note-off down to zero over the release
function hatchVel(v, tau) {
  if (tau < 0) return 0;
  const sp = hatchCtl.speed / 100; // slider 5..200 -> 0.05..2 rad/s (the alignment convention)
  if (v.offT == null) return v.dir * sp * hatchM(tau);
  const rel = v.offT - v.t0;
  if (tau < rel) return v.dir * sp * hatchM(tau);
  const rt = tau - rel;
  if (rt >= hatchCtl.release) return 0;
  return v.dir * sp * hatchM(rel) * (1 - rt / hatchCtl.release);
}

// advance the field's rotation one frame: integrate every voice's speed into the
// per-element angle. Uniform while one voice sounds, a radial wave while two or more
// do (the delay is the element's distance from the centre over the wave speed). Voices
// whose release has fully landed are pruned — their angle is held in hatchAng.
function hatchRotStep(list, t, dt) {
  const n = list.length;
  if (!hatchAng || hatchAng.length !== n) hatchAng = new Float32Array(n);
  const waveSpeed = Math.max(50, hatchCtl.wave);
  const maxDelay = Math.hypot(W / 2, H / 2) / waveSpeed;
  hatchRot.voices = hatchRot.voices.filter((v) => v.offT == null || t < v.offT + maxDelay + hatchCtl.release + 0.1);
  if (!hatchRot.voices.length) return;
  const vs = hatchRot.voices;
  if (vs.length < 2) {
    // one voice: every element shares the same speed — a uniform rotation
    let dv = 0;
    for (let k = 0; k < vs.length; k++) dv += hatchVel(vs[k], t - vs[k].t0);
    if (dv) { const da = dv * dt; for (let e = 0; e < n; e++) hatchAng[e] += da; }
    return;
  }
  // two or more: each element's envelope is delayed by its radius over the wave
  // speed, so the turn starts at the centre and travels outwards
  const cx = W / 2, cy = H / 2;
  for (let e = 0; e < n; e++) {
    const p = list[e];
    const mx = (p.a[0] + p.b[0]) / 2 - cx, my = (p.a[1] + p.b[1]) / 2 - cy;
    const d = Math.sqrt(mx * mx + my * my) / waveSpeed;
    let dv = 0;
    for (let k = 0; k < vs.length; k++) dv += hatchVel(vs[k], t - vs[k].t0 - d);
    if (dv) hatchAng[e] += dv * dt;
  }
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
// the saved ii→iii final model (re-saved on every fold completion, so a re-fold
// updates it): the alignment scene and everything downstream of it continue from
// the tree the fold produced instead of rebuilding a canonical skeleton
function iiiFoldWorld() {
  const st = snapshots['ii-iii'] && snapshots['ii-iii'].fold;
  if (!st || !st.length) return null;
  const piOf = new Array(st.length);
  let rootN = 0;
  st.forEach((s, i) => {
    if (s.par < 0) { piOf[i] = rootN; rootN++; }
    else piOf[i] = piOf[s.par];
  });
  return st.map((s, i) => ({ a: s.a, b: s.b, dash: s.dash, par: s.par, pi: piOf[i] }));
}

function treeIII(sd) {
  return treeIIIWorld(sd).map((s) => ({ a: s.a, b: s.b, dash: s.dash }));
}

// the aligned tree as WORLD segs carrying its topology (par/pi), so one primary's
// whole subtree can be turned rigidly about the root (the alignment rotation);
// when a fold model was saved it IS the tree (the fold baked its own skew)
function treeIIIWorld(sd) {
  const fold = iiiFoldWorld();
  if (fold) return fold;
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
const ablColor = (i) => {
  // the 'black' palette means "ink, no colour": it resolves to the theme's ink so
  // the strokes stay visible on dark grounds instead of literal black-on-black
  const pal = ablPalette === 'black' ? null : (PALETTES[ablPalette] || PALETTES.spectrum);
  return pal ? pal[i % 4] : artInk;
};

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
  s.settled = false; // dotted → full once the fade completes (s.solid is the edge list!)
  // per-chunk colour at copy time: the fade starts from it
  s.colors = {};
  s.chunkOf.forEach((c) => { if (c >= 0 && s.colors[c] == null) s.colors[c] = ablColor(c); });
  // the sleeper: the first part — it moves even if nothing was ever detached
  s.agentC = 0;
  // the sleeper's extent (for the camera target): its chunk's radius about the root
  {
    const h0 = s.base[s.chunkFirst[0]].a;
    let ar = 60;
    s.base.forEach((g, i) => {
      if (s.chunkOf[i] !== 0) return;
      [g.a, g.b].forEach((q) => { ar = Math.max(ar, Math.hypot(q[0] - h0[0], q[1] - h0[1], q[2] - h0[2])); });
    });
    s.agentR = ar;
  }
  // continuity: the sleeper enters in the colour abliteration showed part 0 in, so
  // the hand-off frame matches; note-ons randomise it from then on
  s.agentColor = ablColor(0);
  if (!s.walk[0]) {
    // start the sleeper on the solid edge closest to where part 0 stands in the
    // abl state (its graft root, or its walk position) — a random edge teleported
    // it at the hand-off
    const g0 = abl.graft[0];
    const p0 = (g0 && g0.p) || s.base[s.chunkFirst[0]].a;
    let best = 0, bestD = 1e9, bestT = 0;
    s.solid.forEach((e, i) => {
      const g = s.base[e];
      const dx = g.b[0] - g.a[0], dy = g.b[1] - g.a[1], dz = g.b[2] - g.a[2];
      const L = dx * dx + dy * dy + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((p0[0] - g.a[0]) * dx + (p0[1] - g.a[1]) * dy + (p0[2] - g.a[2]) * dz) / L));
      const q = [g.a[0] + dx * t, g.a[1] + dy * t, g.a[2] + dz * t];
      const d = Math.hypot(q[0] - p0[0], q[1] - p0[1], q[2] - p0[2]);
      if (d < bestD) { bestD = d; best = i; bestT = t; }
    });
    s.walk[0] = { e: s.solid[best], t: bestT, dir: 1 };
  }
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
      const col = s.settled ? artInk : blendHex(s.colors[c] || artInk, artInk, e);
      return {
        a: [root[0] + g.a[0] - home[0], root[1] + g.a[1] - home[1], root[2] + g.a[2] - home[2]],
        b: [root[0] + g.b[0] - home[0], root[1] + g.b[1] - home[1], root[2] + g.b[2] - home[2]],
        dash: s.settled ? false : g.dash, color: col, par: g.par, pi: g.pi,
      };
    }
    return g;
  });
}

// ---- iii-iv · deployment : the sleeper agent, copied into an 8×8×8 grid ----
// the transition out of the sleeper scene, in two beats: first everything but the
// sleeper DECONSTRUCTS (the sleeper's shape freezes and all other lines fade out),
// then the grid BUILDS UP — the sleeper is one of the grid elements (the inner cell
// nearest the middle, so the lattice centre sits half a cell off it) and the
// remaining 8×8×8 copies fill the lattice ONE BY ONE at random positions. MIDI
// note-ons highlight a different copy every time (one highlighted at a time); once
// the fill completes, the deployment is complete.
let dep = null;
const DEP_DUR = 4.0; // deconstruct everything but the sleeper, then the grid builds up
const DEP_N = 8;     // the grid is 8×8×8 copies

function depInit() {
  if (!slp) slpInit();
  const s = slp;
  const c = s.agentC >= 0 ? s.agentC : 0;
  // deep copy of the sleeper's shape: local offsets from the chunk root
  const home = s.base[s.chunkFirst[c]].a;
  const shape = [];
  s.base.forEach((g, i) => {
    if (g.pi !== 1 || s.chunkOf[i] !== c) return;
    shape.push({
      a: [g.a[0] - home[0], g.a[1] - home[1], g.a[2] - home[2]],
      b: [g.b[0] - home[0], g.b[1] - home[1], g.b[2] - home[2]],
    });
  });
  // the sleeper, frozen where it stopped: it becomes ONE of the grid elements (the
  // inner cell nearest the middle), so the lattice centre sits half a cell off it —
  // "near" the middle rather than pinned to it
  const root = slpWalkPos(s, c);
  // grid spacing from the shape's extent
  let r = 1;
  shape.forEach((sg) => { [sg.a, sg.b].forEach((p) => { r = Math.max(r, Math.hypot(p[0], p[1], p[2])); }); });
  const spacing = r * 2.4;
  const cells = gridLattice(DEP_N);
  const sleeperI = cells.findIndex((cc) => cc.x === -0.5 && cc.y === -0.5 && cc.z === -0.5);
  const so = cells[sleeperI];
  // lattice origin so the sleeper's cell lands exactly on the frozen sleeper
  const origin = [root[0] - so.x * spacing, root[1] - so.y * spacing, root[2] - so.z * spacing];
  // random fill order (Fisher-Yates), the sleeper's cell first: the copies appear
  // one by one at random positions of the grid during the build-up
  const order = cells.map((_, i) => i);
  for (let i = order.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; const tmp = order[i]; order[i] = order[j]; order[j] = tmp; }
  order.splice(order.indexOf(sleeperI), 1);
  order.unshift(sleeperI);
  const rank = new Array(cells.length);
  order.forEach((ci, k) => { rank[ci] = k; });
  dep = { shape, root, origin, spacing, r, color: s.agentColor, t: 0, hi: -1, hiColor: artInk, cells, rank, sleeperI };
}

// an n×n×n lattice of cell offsets around the origin (the deployment grid, and the
// confabulation scene's ghost lattice at its own size)
function gridLattice(n) {
  const mid = (n - 1) / 2;
  const out = [];
  for (let x = 0; x < n; x++)
    for (let y = 0; y < n; y++)
      for (let z = 0; z < n; z++) out.push({ x: x - mid, y: y - mid, z: z - mid });
  return out;
}

// the deployment scene's world segs, in two beats: first everything but the
// sleeper deconstructs (fades out), then the grid BUILDS UP — the sleeper is the
// middle cell's copy from the start and the remaining copies fill the lattice one
// by one at random positions (rank order), each popping in over a short window
function depSegs() {
  if (!dep) depInit();
  // the settled deployment STATE never replays the fade (regen on `iv` rebuilds it
  // straight at its end frame)
  if (movement === 'iv' && dep.t < 1) dep.t = 1;
  const d = dep;
  const out = [];
  // beat 1 · deconstruct: all but the sleeper fades out — the fade starts a beat
  // after the cut so the first frame is exactly the previous scene's last frame
  const fade = 1 - depSmooth(Math.max(0, d.t - 0.06) / 0.3);
  if (fade > 0.001 && slp) {
    slpSegs().forEach((g, i) => {
      const b = slp.base[i];
      if (b.pi === 1 && slp.chunkOf[i] === slp.agentC) return; // the sleeper is a cell now
      out.push({ a: g.a, b: g.b, dash: g.dash, color: g.color, alpha: fade, par: g.par, pi: g.pi });
    });
  }
  // beat 2 · build-up: copies fill the lattice one by one, random positions
  const n = d.cells.length;
  d.cells.forEach((cell, ci) => {
    const sleeper = ci === d.sleeperI;
    const start = sleeper ? 0 : 0.28 + 0.6 * (d.rank[ci] / (n - 1));
    const ap = sleeper ? 1 : Math.max(0, Math.min(1, (d.t - start) / 0.08));
    if (ap <= 0.001) return;
    const ox = d.origin[0] + cell.x * d.spacing;
    const oy = d.origin[1] + cell.y * d.spacing;
    const oz = d.origin[2] + cell.z * d.spacing;
    const col = ci === d.hi ? d.hiColor : sleeper ? d.color : artInk;
    d.shape.forEach((sg) => {
      out.push({ a: [ox + sg.a[0], oy + sg.a[1], oz + sg.a[2]], b: [ox + sg.b[0], oy + sg.b[1], oz + sg.b[2]], dash: true, color: col, alpha: ap, par: -1, pi: 1 });
    });
  });
  return out;
}
const depSmooth = (u) => { const t = Math.max(0, Math.min(1, u)); return t * t * (3 - 2 * t); };

// ---- phase end-state snapshots ----
// scenes continue their predecessor's story on entry (slp copies abl, dep copies
// slp, conf copies dep), so jumping straight to one — dropdown, `next` before the
// triggers arrived, `prev` with nothing built — would show an unprocessed state.
// Each scene auto-saves its end-state the moment it completes, and the top bar's
// "save state" button saves the current state on demand; on navigate, a missing or
// unfinished predecessor state falls back to the saved snapshot (deep-cloned, so
// playing never mutates the snapshot). Snapshots persist in localStorage and
// export / import with save json / load json.
let snapshots = {};
const SNAP_KEY = { 'ii-iii': 'ii-iii', 'iii-abl': 'iii-abl', 'iii-slp': 'iii-slp', 'iii-iv': 'iv', 'iv': 'iv', 'iv-col-v': 'iv-col-v' };

function snapSave(key) {
  const get = {
    'ii-iii': () => (morphSegs && morphSegs.length ? {
      // the final model = the aligned endpoints morphIII3 lands on (aa/ab); the
      // hinge skew is baked into the HINGE SUBTREE only, exactly as the t=1 frame
      // applies it, so alignment continues the view ii→iii actually settled on
      fold: (() => {
        const skew = morphSegs.some((s) => s.par < 0 && s.pi === 2);
        const pt = (p) => rotX(rotY(p, 0.4), 0.24);
        let inSub = null;
        if (skew) {
          const hinge = morphSegs.findIndex((s) => s.par < 0 && s.pi === 2);
          const kids = {};
          morphSegs.forEach((s, i) => { if (s.par >= 0) (kids[s.par] = kids[s.par] || []).push(i); });
          inSub = new Set([hinge]);
          const st = [hinge];
          while (st.length) { const i = st.pop(); (kids[i] || []).forEach((c) => { if (!inSub.has(c)) { inSub.add(c); st.push(c); } }); }
        }
        return morphSegs.map((s, i) => {
          const sk = skew && inSub.has(i);
          return { par: s.par, a: sk ? pt(s.aa.slice()) : s.aa.slice(), b: sk ? pt(s.ab.slice()) : s.ab.slice(), dash: !!s.dash };
        });
      })(),
    } : null),
    'iii-abl': () => abl, 'iii-slp': () => slp, 'iv': () => dep,
    'iv-col-v': () => { const p = cvClayPieces(); return p ? { pieces: p } : null; },
  }[key];
  if (!get) return false;
  const st = get();
  if (!st) return false;
  snapshots[key] = JSON.parse(JSON.stringify(st));
  persist();
  rslog('snapshot saved', key);
  logPush('event', 'snap ' + key + ' saved');
  return true;
}

// the predecessor state a scene needs, and whether the live one is unfinished
function snapPrereq(target) {
  if (target === 'iii-slp') return { key: 'iii-abl', ready: !!abl && !!abl.broken[0] && !!abl.broken[1] && abl.detached >= ablSplit };
  if (target === 'iii-iv' || target === 'iv') return { key: 'iii-slp', ready: !!slp && !!slp.settled };
  if (target === 'iv-conf') return { key: 'iv', ready: !!dep && dep.t >= 1 };
  if (target === 'v') return { key: 'iv-col-v', ready: !!cv && cv.done };
  return null;
}

function snapUse(target) {
  const p = snapPrereq(target);
  if (!p || p.ready || !snapshots[p.key]) return;
  const s = JSON.parse(JSON.stringify(snapshots[p.key]));
  if (p.key === 'iii-abl') abl = s;
  else if (p.key === 'iii-slp') { slp = s; slp.fadeT = 1; slp.settled = true; }
  else if (p.key === 'iv-col-v') { /* cvInit restores the saved cube pieces itself */ }
  else { dep = s; dep.t = 1; }
  rslog('snapshot restored', p.key, 'for', target);
}

// ---- iv-conf · vectorial confabulation : the agent colonises the grid ----
// inside the deployment grid a coloured confabulated tree COLONISES: every MIDI
// note-on it hops to a random node NEXT TO the colonised region (any side of the
// frontier), replaces that sleeper copy with a freshly drawn orthogonal tree (new
// seed, same size as the sleeper's shape, drawn in segment by segment) and the
// previous tree stays behind as a colonised node. Once no frontier is left (the
// whole grid colonised) it starts replacing random nodes instead. Uncolonised
// cells keep their sleeper copy as a faint ghost context (nofit: the camera frames
// the trees, the lattice reads as context). Parameters: tree size, forks
// (complexity), grid size, root orientation, palette.
const VECT_NBR = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
let vect = null;
let vectCtl = { size: 1, forks: 3, grid: DEP_N, orient: 'up', palette: 'spectrum', build: 1 }; // build = draw-in seconds
const VECT_DIR = { up: [0, 1, 0], down: [0, -1, 0], left: [-1, 0, 0], right: [1, 0, 0], front: [0, 0, 1], back: [0, 0, -1] };

// a random ORTHOGONAL tree: axis-aligned segments, forks by complexity, a segment
// budget from the sleeper shape's size; ci is the colour lineage (a fork starts a
// new lineage) so the palette can tint the branches apart
function vectMake(sd, unit, budget, forks) {
  const rng = mulberry32(sd);
  const dirs = AX.concat(AX.map((a) => [-a[0], -a[1], -a[2]]));
  const eq = (a, b) => Math.abs(a[0] - b[0]) < 0.5 && Math.abs(a[1] - b[1]) < 0.5 && Math.abs(a[2] - b[2]) < 0.5;
  const back = (d) => [-d[0], -d[1], -d[2]];
  const segs = [];
  const frontier = [{ p: [0, 0, 0], d: [0, 1, 0], ci: 0 }];
  const forkP = 0.06 + forks * 0.1;
  let guard = 0;
  while (frontier.length && segs.length < budget && guard++ < budget * 10) {
    const n = frontier.splice((rng() * frontier.length) | 0, 1)[0];
    let d = n.d;
    if (rng() < 0.5) {
      const opts = dirs.filter((v) => !eq(v, back(n.d)));
      d = opts[(rng() * opts.length) | 0];
    }
    const len = unit * (0.7 + rng() * 0.9);
    const p = [n.p[0] + d[0] * len, n.p[1] + d[1] * len, n.p[2] + d[2] * len];
    segs.push({ a: n.p, b: p, ci: n.ci });
    const kids = rng() < forkP && segs.length < budget - 1 ? 2 : 1;
    for (let k = 0; k < kids; k++) {
      let cd = d;
      if (k === 1) {
        const opts = dirs.filter((v) => !eq(v, back(d)) && !eq(v, d));
        if (opts.length) cd = opts[(rng() * opts.length) | 0];
      }
      frontier.push({ p: p.slice(), d: cd, ci: (n.ci + 1) % 4 });
    }
  }
  return segs;
}

// turn the whole tree so its root grows toward the chosen direction (the generation
// always grows up; the orientation parameter rotates it into place)
function vectOrient(segs, orient) {
  const t = VECT_DIR[orient] || VECT_DIR.up;
  const dot = Math.max(-1, Math.min(1, t[1]));
  if (dot > 0.9999) return segs;
  if (dot < -0.9999) return segs.map((g) => ({ ...g, a: [g.a[0], -g.a[1], g.a[2]], b: [g.b[0], -g.b[1], g.b[2]] }));
  const ax = norm3(cross3([0, 1, 0], t));
  const ang = Math.acos(dot);
  return segs.map((g) => ({ ...g, a: rotAxis(g.a, ax, ang), b: rotAxis(g.b, ax, ang) }));
}

function vectInit() {
  if (!dep) depInit();
  const d = dep;
  let unit = 0;
  d.shape.forEach((sg) => { unit += Math.hypot(sg.b[0] - sg.a[0], sg.b[1] - sg.a[1], sg.b[2] - sg.a[2]); });
  unit = d.shape.length ? unit / d.shape.length : 40;
  // clay: the deployed end grid — dep's lattice and its sleeper shape — placed
  // as the ghost lattice the colonisation runs on; the first frame is exactly
  // the deployment state's last frame. The grid slider is the documented rebuild
  // operation and drops the clay when it changes the lattice. The lattice always
  // comes from the (possibly restored) grid size, not dep's fixed 8×8×8, so a
  // saved grid size is applied on reload exactly as the slider shows it
  const n = vectCtl.grid;
  vect = {
    unit, budget: d.shape.length,
    cells: gridLattice(n),
    N: n, colonized: {}, colonizedSet: new Set(), cur: -1, tree: null, t: 0,
    clayDep: true, ghostShape: d.shape,
  };
  vectReset();
}

// (re)start the colonisation: the sleeper's cell is the first colonised node and
// holds the first confabulated tree (also used when the grid size changes)
function vectReset() {
  let cur = vect.cells.findIndex((cc) => cc.x === -0.5 && cc.y === -0.5 && cc.z === -0.5);
  if (cur < 0) cur = 0;
  vect.colonized = {};
  vect.colonizedSet = new Set([cur]);
  vect.cur = cur;
  vectHop(true);
}

// colonise the next node and rewrite the tree there: the previous tree freezes
// into its cell (it stays as a colonised node); the new target is a random frontier
// cell next to the colonised region — any side of it — or, once no frontier is
// left (or in model collapse, where triggers replace random nodes), any random
// cell in the grid
function vectHop(first, random) {
  if (!vect) return;
  if (!first && vect.tree) vect.colonized[vect.cur] = vect.tree;
  const N = vect.N;
  const mid = (N - 1) / 2;
  const frontier = new Set();
  vect.colonizedSet.forEach((ci) => {
    const c = vect.cells[ci];
    const ix = c.x + mid, iy = c.y + mid, iz = c.z + mid;
    VECT_NBR.forEach(([dx, dy, dz]) => {
      const jx = ix + dx, jy = iy + dy, jz = iz + dz;
      if (jx < 0 || jy < 0 || jz < 0 || jx >= N || jy >= N || jz >= N) return;
      const j = (jx * N + jy) * N + jz;
      if (!vect.colonizedSet.has(j)) frontier.add(j);
    });
  });
  // hop to the frontier (a random side of the colonised region); when nothing is
  // left to colonise — or in model collapse — replace random nodes instead
  const target = !random && frontier.size
    ? [...frontier][(Math.random() * frontier.size) | 0]
    : (Math.random() * vect.cells.length) | 0;
  vect.cur = target;
  vect.colonizedSet.add(target);
  const sd = (Math.random() * 1e9) | 0;
  // the un-oriented tree is kept so the orientation parameter can re-aim the live
  // tree without regenerating it
  vect.raw = vectMake(sd, vect.unit, Math.max(8, Math.round(vect.budget * vectCtl.size)), vectCtl.forks);
  vect.tree = vectOrient(vect.raw, vectCtl.orient);
  // the tree's extent about its root (for the camera target)
  vect.r = 60;
  vect.tree.forEach((sg) => { [sg.a, sg.b].forEach((q) => { vect.r = Math.max(vect.r, Math.hypot(q[0], q[1], q[2])); }); });
  vect.t = 0;
}

// ---- model collapse : the grid folds, it never empties ----
// collapse Z / Y push the top layer of that axis one level down per press
// (8×8×8 → 8×8×7 → … → 8×8×1); collapse X folds everything onto a single layer in
// one press. Nodes are NEVER removed — they stack on top of each other, and the
// triggers keep replacing random nodes in the pile. The camera focuses on what is
// left of the grid (the centre of mass of the folded cells).
function colSpread(a) {
  if (!vect) return 0;
  let mn = 1e9, mx = -1e9;
  vect.cells.forEach((c) => { mn = Math.min(mn, c[a]); mx = Math.max(mx, c[a]); });
  return mx - mn;
}
function collapseAxis(a) {
  if (!vect) return;
  if (a === 'x') {
    let mn = 1e9;
    vect.cells.forEach((c) => { mn = Math.min(mn, c.x); });
    vect.cells.forEach((c) => { c.x = mn; });
    rslog('collapse X', 'grid folded onto one layer');
  } else {
    if (colSpread(a) <= 0) return;
    let mx = -1e9;
    vect.cells.forEach((c) => { mx = Math.max(mx, c[a]); });
    vect.cells.forEach((c) => { if (c[a] === mx) c[a] -= 1; });
    rslog('collapse', a.toUpperCase(), 'layer folded down');
  }
}
function syncColUI() {
  const st = document.getElementById('colstat');
  if (st && vect) st.textContent = 'grid ' + ['x', 'y', 'z'].map((a) => colSpread(a) + 1).join('×');
  ['x', 'y', 'z'].forEach((a) => { const b = document.getElementById('col' + a); if (b) b.disabled = colSpread(a) <= 0; });
}

// world position of a grid cell (the lattice origin + the cell offset)
function vectCellPos(ci) {
  const d = dep, c = vect.cells[ci];
  if (!c) return [d.origin[0], d.origin[1], d.origin[2]];
  return [d.origin[0] + c.x * d.spacing, d.origin[1] + c.y * d.spacing, d.origin[2] + c.z * d.spacing];
}

// the confabulation scene's world segs: the uncolonised sleeper copies (ghost
// lattice), the colonised nodes' frozen trees, and the current tree drawing in
// over its cell's fading sleeper copy (ghosts are nofit: the camera frames the
// trees, the lattice reads as context around it)
// ---- iv-col → v · thinning → reorganise ----
// phase 0: the collapsed pile breaks apart — ~30% of each tree's segments are cut
// out at random, the loose branches drift off in every direction and fade, and the
// camera stays on the pile until `gone` (CC slider) of the fragments are gone.
// phase 1: the remaining pieces reorganise into a cube about twice an average
// piece's size, each pointing inwards from a corner — the eight biggest pieces
// take the eight corners, the rest sit on edge midpoints — and once settled every
// leaf draws a straight accent line to the centre: the handoff to v · termination.
const CV_ACCENT = '#d9a441';
const CV_FADE = 2.2, CV_REORG = 3;
let cv = null;
let cvFresh = false; // regen builds a new pile instead of replaying the saved stage
const cvCtl = { gone: 0.8, drift: 90, cube: 2, edge: 0.35 };
const cvPilePiece = (p) => ({ local: p.local, pos: p.pos, r: p.r, axis: p.axis });

const cvQFromTo = (a, b) => {
  const d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  if (d < -0.99999) {
    const t = Math.abs(a[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
    const p = [a[1] * t[2] - a[2] * t[1], a[2] * t[0] - a[0] * t[2], a[0] * t[1] - a[1] * t[0]];
    const l = Math.hypot(p[0], p[1], p[2]) || 1;
    return { x: p[0] / l, y: p[1] / l, z: p[2] / l, w: 0 };
  }
  const c = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const q = { x: c[0], y: c[1], z: c[2], w: 1 + d };
  const l = Math.hypot(q.x, q.y, q.z, q.w);
  return { x: q.x / l, y: q.y / l, z: q.z / l, w: q.w / l };
};
const cvQRot = (q, p) => {
  const tx = 2 * (q.y * p[2] - q.z * p[1]), ty = 2 * (q.z * p[0] - q.x * p[2]), tz = 2 * (q.x * p[1] - q.y * p[0]);
  return [p[0] + q.w * tx + (q.y * tz - q.z * ty),
    p[1] + q.w * ty + (q.z * tx - q.x * tz),
    p[2] + q.w * tz + (q.x * ty - q.y * tx)];
};
// the 24 axis-aligned rotations (signed permutations with det +1): reorganised
// pieces stay orthogonal so the result still reads as a cube
const CV_OCTET = (() => {
  const out = [];
  for (const p of [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]]) {
    for (const sg of [[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]]) {
      const m = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
      for (let i = 0; i < 3; i++) m[i][p[i]] = sg[i];
      out.push(m);
    }
  }
  return out;
})();
const cvMatQuat = (m) => {
  const tr = m[0][0] + m[1][1] + m[2][2];
  let x, y, z, w;
  if (tr > 0) { const s = Math.sqrt(tr + 1) * 2; w = s / 4; x = (m[2][1] - m[1][2]) / s; y = (m[0][2] - m[2][0]) / s; z = (m[1][0] - m[0][1]) / s; }
  else if (m[0][0] > m[1][1] && m[0][0] > m[2][2]) { const s = Math.sqrt(1 + m[0][0] - m[1][1] - m[2][2]) * 2; w = (m[2][1] - m[1][2]) / s; x = s / 4; y = (m[0][1] + m[1][0]) / s; z = (m[0][2] + m[2][0]) / s; }
  else if (m[1][1] > m[2][2]) { const s = Math.sqrt(1 + m[1][1] - m[0][0] - m[2][2]) * 2; w = (m[0][2] - m[2][0]) / s; x = (m[0][1] + m[1][0]) / s; y = s / 4; z = (m[1][2] + m[2][1]) / s; }
  else { const s = Math.sqrt(1 + m[2][2] - m[0][0] - m[1][1]) * 2; w = (m[1][0] - m[0][1]) / s; x = (m[0][2] + m[2][0]) / s; y = (m[1][2] + m[2][1]) / s; z = s / 4; }
  const l = Math.hypot(x, y, z, w);
  return { x: x / l, y: y / l, z: z / l, w: w / l };
};

const cvQNlerp = (q0, q1, t) => {
  const d = q0.x * q1.x + q0.y * q1.y + q0.z * q1.z + q0.w * q1.w;
  const s = d < 0 ? -1 : 1;
  const q = {
    x: q0.x + (s * q1.x - q0.x) * t, y: q0.y + (s * q1.y - q0.y) * t,
    z: q0.z + (s * q1.z - q0.z) * t, w: q0.w + (s * q1.w - q0.w) * t,
  };
  const l = Math.hypot(q.x, q.y, q.z, q.w) || 1;
  return { x: q.x / l, y: q.y / l, z: q.z / l, w: q.w / l };
};

// connected components of a segment list (shared endpoints, rounded): used to
// split a piece after a bridge cut
function cvComponents(segs) {
  const key = (p) => Math.round(p[0] * 20) + ',' + Math.round(p[1] * 20) + ',' + Math.round(p[2] * 20);
  const byKey = new Map();
  segs.forEach((sg, i) => {
    [key(sg.a), key(sg.b)].forEach((k) => {
      if (!byKey.has(k)) byKey.set(k, []);
      byKey.get(k).push(i);
    });
  });
  const par = segs.map((_, i) => i);
  const find = (i) => { while (par[i] !== i) { par[i] = par[par[i]]; i = par[i]; } return i; };
  byKey.forEach((idxs) => {
    for (let i = 1; i < idxs.length; i++) {
      const a = find(idxs[0]), b = find(idxs[i]);
      if (a !== b) par[a] = b;
    }
  });
  const groups = new Map();
  segs.forEach((sg, i) => {
    const r = find(i);
    if (!groups.has(r)) groups.set(r, []);
    groups.get(r).push(sg);
  });
  return [...groups.values()];
}

const cvRadius = (segs) => {
  let cx = 0, cy = 0, cz = 0;
  segs.forEach((s) => { cx += (s.a[0] + s.b[0]) / 2; cy += (s.a[1] + s.b[1]) / 2; cz += (s.a[2] + s.b[2]) / 2; });
  cx /= segs.length; cy /= segs.length; cz /= segs.length;
  let r = 1;
  segs.forEach((s) => [s.a, s.b].forEach((p) => { r = Math.max(r, Math.hypot(p[0] - cx, p[1] - cy, p[2] - cz)); }));
  return r;
};
const cvAxis = (segs) => {
  const a = [0, 0, 0];
  segs.forEach((s) => {
    const d = [s.b[0] - s.a[0], s.b[1] - s.a[1], s.b[2] - s.a[2]];
    const l = Math.hypot(d[0], d[1], d[2]) || 1;
    a[0] += d[0] / l; a[1] += d[1] / l; a[2] += d[2] / l;
  });
  const l = Math.hypot(a[0], a[1], a[2]);
  return l < 1e-6 ? [0, 0, 1] : [a[0] / l, a[1] / l, a[2] / l];
};
const cvLeaves = (segs) => {
  const key = (p) => Math.round(p[0] * 20) + ',' + Math.round(p[1] * 20) + ',' + Math.round(p[2] * 20);
  const deg = new Map();
  segs.forEach((s) => [key(s.a), key(s.b)].forEach((k) => deg.set(k, (deg.get(k) || 0) + 1)));
  const out = [];
  segs.forEach((s) => [s.a, s.b].forEach((p) => { if (deg.get(key(p)) === 1) out.push(p); }));
  return out;
};

// the pile as the live collapse scene currently has it: the colonised (mutated)
// trees at their CURRENT cell positions — collapsed or not, this is the state
// the transition must operate on
function cvPileFromVect() {
  const out = [];
  if (!vect || !vect.colonizedSet || !vect.colonizedSet.size) return out;
  vect.colonizedSet.forEach((ci) => {
    const tr = vect.colonized[ci];
    if (tr && tr.length) out.push({ local: tr, pos: vectCellPos(ci) });
  });
  if (vect.tree && vect.tree.length) out.push({ local: vect.tree, pos: vectCellPos(vect.cur) });
  return out;
}

// the collapse scene's end stage is the transition's saved stage: snapshot it
// when leaving iv-col, so a later direct entry replays that collapsed pile
function cvSavePile() {
  const src = cvPileFromVect();
  if (!src.length) return false;
  snapshots['iv-col-v'] = { pieces: src.map((sp) => ({ local: sp.local, pos: sp.pos, r: cvRadius(sp.local), axis: cvAxis(sp.local) })) };
  persist();
  rslog('snapshot saved iv-col-v (collapse end stage)');
  return true;
}

function cvInit(sd) {
  const rng = mulberry32(sd);
  cvCtl.gone = (+document.getElementById('cvth').value || 80) / 100;
  cvCtl.drift = +document.getElementById('cvdr').value || 90;
  cvCtl.cube = (+document.getElementById('cvcu').value || 10) / 10;
  cvCtl.edge = (+document.getElementById('cvedge').value || 35) / 100;
  const pieces = [];
  const addPiece = (local, pos) => {
    if (!local || !local.length) return;
    pieces.push({
      local: local.slice(), pos: pos.slice(), q: { x: 0, y: 0, z: 0, w: 1 },
      pos0: null, q0: null, pos1: null, q1: null,
      r: cvRadius(local), axis: cvAxis(local),
      frags: [],
    });
  };
  // the LIVE collapsed state first: the transition operates on the pile exactly
  // as the collapse scene left it. The saved stage is only a fallback for a
  // direct entry with no live scene behind it — restoring it over the live pile
  // would "blow the grid open" back to whatever it was when it was saved
  const live = cvPileFromVect();
  const saved = !live.length && snapshots['iv-col-v'];
  if (live.length) {
    live.forEach((sp) => addPiece(sp.local, sp.pos));
  } else if (saved && saved.pieces && saved.pieces.length) {
    saved.pieces.forEach((sp) => addPiece(sp.local, sp.pos));
  }
  if (!pieces.length) {
    // direct entry: a synthetic collapsed pile of small orthogonal trees
    for (let k = 0; k < 12; k++) {
      const cell = [Math.floor(rng() * 5) - 2, Math.floor(rng() * 5) - 2, Math.floor(rng() * 5) - 2];
      addPiece(vectMake(sd + k, 8 + rng() * 6, 36 + rng() * 44, 0.4), [cell[0] * 90, cell[1] * 90, cell[2] * 90]);
    }
  }
  cv = {
    pieces, phase: 0, t: 0, t1: 0, done: false, linesT: 0,
    totalSegs: pieces.reduce((n, p) => n + p.local.length, 0), goneSegs: 0, brokenSegs: 0,
    rng: mulberry32((seed ^ 0xc01a55) >>> 0), lastAuto: 0,
  };
  cvFresh = false;
}

// one trigger breaks one part: cut a bridge out of a piece's CURRENT body — the
// detached part (plus the cut segment) floats away and fades, and the body
// shrinks with every break, so the gone share is the fraction of ALL geometry
function cvBreakOne() {
  // the thinning stops at the gone-share threshold: once the gone share is
  // reached the scene reorganises into the cube (phase 1) and deletes nothing —
  // triggers after that point are no-ops, not more destruction
  if (!cv || cv.phase !== 0 || cv.done) return false;
  const cand = cv.pieces.filter((p) => p.local.length >= 1);
  if (!cand.length) return false;
  const p = cand[(cv.rng() * cand.length) | 0];
  const send = (segs) => {
    // the broken share counts at break time, not after the frag fade: the
    // threshold gate must stop destruction in real time, not 2 s late
    cv.brokenSegs += segs.length;
    const r = cv.rng();
    const d = [r * 2 - 1, r * 2 - 1, r * 2 - 1];
    const l = Math.hypot(d[0], d[1], d[2]) || 1;
    p.frags.push({
      segs, pos: p.pos.slice(),
      vel: [d[0] / l * cvCtl.drift, d[1] / l * cvCtl.drift, d[2] / l * cvCtl.drift],
      alpha: 1, gone: false,
    });
  };
  // a body of one segment detaches whole: the gone share can reach 100 %
  if (p.local.length === 1) { send(p.local.slice()); p.local = []; return true; }
  const i = (cv.rng() * p.local.length) | 0;
  const cut = p.local.splice(i, 1)[0];
  const comps = cvComponents(p.local);
  comps.sort((a, b) => b.length - a.length);
  p.local = comps[0];
  if (p.local.length) p.r = cvRadius(p.local);
  const loose = comps.slice(1);
  if (loose.length) send(loose[0].concat([cut]));
  else send([cut]);
  for (let k = 1; k < loose.length; k++) send(loose[k]);
  return true;
}

function cvTargets() {
  // a pile thinned to nothing still leaves its cube suggested by the edges:
  // fall back to the (empty) pieces' stored positions for the cube geometry
  const mains = cv.pieces.filter((p) => p.local.length);
  const src = mains.length ? mains : cv.pieces;
  let cx = 0, cy = 0, cz = 0;
  src.forEach((p) => { cx += p.pos[0]; cy += p.pos[1]; cz += p.pos[2]; });
  cx /= src.length; cy /= src.length; cz /= src.length;
  const avgR = src.reduce((t, p) => t + p.r, 0) / src.length || 60;
  // the pieces FORM the cube: its edge is ~1.2× an average piece's extent at
  // cube 1, so the corner pieces sit on the corners and the edge pieces between
  // them, and the silhouette reads as a cube instead of a scatter
  const half = cvCtl.cube * avgR * 1.2;
  const corners = [];
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
    corners.push([cx + sx * half, cy + sy * half, cz + sz * half]);
  }
  const edges = [];
  for (const ax of [0, 1, 2]) for (const s1 of [-1, 1]) for (const s2 of [-1, 1]) {
    const o = [0, 0, 0];
    o[(ax + 1) % 3] = s1 * half;
    o[(ax + 2) % 3] = s2 * half;
    edges.push([cx + o[0], cy + o[1], cz + o[2]]);
  }
  cv.cube = { c: [cx, cy, cz], half };
  // the biggest pieces take the eight corners; with fewer pieces than corners
  // they cycle the corners so all eight are still used. the orientation stays
  // ORTHOGONAL (the 24 axis-aligned rotations): the piece turns to whichever
  // axis rotation points its growth axis best towards the cube's inside, so the
  // packed result still reads as a cube
  mains.slice().sort((a, b) => b.r - a.r).forEach((p, i) => {
    const at = i < 8 ? corners[i] : i < 8 + edges.length ? edges[(i - 8) % edges.length] : [cx, cy, cz];
    p.pos0 = p.pos.slice();
    p.q0 = p.q;
    p.pos1 = at;
    const dir = [at[0] - p.pos[0], at[1] - p.pos[1], at[2] - p.pos[2]];
    const dl = Math.hypot(dir[0], dir[1], dir[2]) || 1;
    const d = [dir[0] / dl, dir[1] / dl, dir[2] / dl];
    let best = CV_OCTET[0], bestDot = -2;
    CV_OCTET.forEach((m) => {
      const v = [m[0][0] * p.axis[0] + m[0][1] * p.axis[1] + m[0][2] * p.axis[2],
        m[1][0] * p.axis[0] + m[1][1] * p.axis[1] + m[1][2] * p.axis[2],
        m[2][0] * p.axis[0] + m[2][1] * p.axis[1] + m[2][2] * p.axis[2]];
      const dot = v[0] * d[0] + v[1] * d[1] + v[2] * d[2];
      if (dot > bestDot) { bestDot = dot; best = m; }
    });
    p.q1 = cvMatQuat(best);
  });
  cv.edgeRuns = null; // the suggested-cube edges regenerate for the new cube
}

// suggest the cube: random partial runs along its twelve edges in the accent
// colour — some runs touch a corner, some float inside; ~`edge` of the total
// edge length is visible (CC-configurable)
function cvEdgeRuns() {
  if (cv.edgeRuns) return cv.edgeRuns;
  const { c, half } = cv.cube;
  const rng = mulberry32((seed ^ 0x51ab3f) >>> 0);
  const corners = [];
  for (const sx of [0, 1]) for (const sy of [0, 1]) for (const sz of [0, 1]) {
    corners.push([c[0] + (sx * 2 - 1) * half, c[1] + (sy * 2 - 1) * half, c[2] + (sz * 2 - 1) * half]);
  }
  const edges = [];
  for (let i = 0; i < 8; i++) {
    for (let bit = 0; bit < 3; bit++) {
      const j = i ^ (1 << bit);
      if (j > i) edges.push([i, j]);
    }
  }
  const perEdge = cvCtl.edge * 2 * half;
  const runs = [];
  edges.forEach(([i, j]) => {
    const a = corners[i], b = corners[j];
    let budget = perEdge * (0.5 + rng());
    let guard = 0;
    while (budget > half * 0.25 && guard++ < 4) {
      const len = Math.min(budget, half * (0.3 + rng() * 1.2));
      const t0 = rng() * (1 - len / (2 * half));
      const t1 = t0 + len / (2 * half);
      runs.push([
        [a[0] + (b[0] - a[0]) * t0, a[1] + (b[1] - a[1]) * t0, a[2] + (b[2] - a[2]) * t0],
        [a[0] + (b[0] - a[0]) * t1, a[1] + (b[1] - a[1]) * t1, a[2] + (b[2] - a[2]) * t1],
      ]);
      budget -= len;
    }
  });
  cv.edgeRuns = runs;
  return runs;
}

function cvUpdate(dt) {
  if (!cv) return;
  cv.t += dt;
  cv.pieces.forEach((p, pi) => {
    p.frags.forEach((f) => {
      if (f.gone) return;
      if (!f.vel) return; // unbroken parts stay with their piece until a trigger

      f.pos = [f.pos[0] + f.vel[0] * dt, f.pos[1] + f.vel[1] * dt, f.pos[2] + f.vel[2] * dt];
      f.alpha -= dt / CV_FADE;
      if (f.alpha <= 0) { f.gone = true; cv.goneSegs += f.segs.length; }
    });
  });
  if (cv.phase === 0) {
    // with no trigger device connected the thinning trickles on its own, slowly;
    // with one, every part leaves on a note-on
    if (!midiPort && cv.t - cv.lastAuto > 2.5) { cv.lastAuto = cv.t; cvBreakOne(); }
    const frac = cv.totalSegs ? cv.brokenSegs / cv.totalSegs : 0;
    const out = document.getElementById('cvout');
    if (out) out.textContent = 'gone ' + Math.round(frac * 100) + '% / ' + Math.round(cvCtl.gone * 100) + '%';
    // phase 0 waits for the triggers until the gone-share of ALL geometry is
    // reached — a time failsafe would cut the thinning short mid-performance;
    // the only safety is a pile with nothing left to break
    if ((cv.totalSegs && frac >= cvCtl.gone) || (cv.totalSegs === 0 && cv.t > 4)) {
      cv.phase = 1; cv.t1 = cv.t; cvTargets();
      rslog('cv', 'phase 1: reorganise into the cube');
    }
  } else if (!cv.done) {
    const u = Math.min(1, (cv.t - cv.t1) / CV_REORG);
    const e = u * u * (3 - 2 * u);
    cv.pieces.forEach((p) => {
      if (!p.pos0 || !p.pos1) return; // bodies thinned to nothing have no target
      p.pos = [
        p.pos0[0] + (p.pos1[0] - p.pos0[0]) * e,
        p.pos0[1] + (p.pos1[1] - p.pos0[1]) * e,
        p.pos0[2] + (p.pos1[2] - p.pos0[2]) * e,
      ];
      p.q = cvQNlerp(p.q0, p.q1, e);
    });
    if (u >= 1) {
      cv.done = true; cv.linesT = cv.t; rslog('cv', 'handoff lines to the centre');
      // the end state is saved the moment the cube settles: v · termination
      // continues from exactly this model
      snapSave('iv-col-v');
    }
  }
  const rows = document.querySelectorAll('#transcv .grp.ph');
  if (rows.length === 2) {
    rows[0].classList.toggle('active', cv.phase === 0);
    rows[0].classList.toggle('idle', cv.phase !== 0);
    rows[1].classList.toggle('active', cv.phase === 1);
    rows[1].classList.toggle('idle', cv.phase !== 1);
  }
}

function cvSegs() {
  if (!cv) cvInit(seed);
  const out = [];
  const put = (segs, pos, q, alpha) => {
    if (alpha <= 0.001) return;
    segs.forEach((sg) => {
      const a = cvQRot(q, sg.a), b = cvQRot(q, sg.b);
      out.push({
        a: [a[0] + pos[0], a[1] + pos[1], a[2] + pos[2]],
        b: [b[0] + pos[0], b[1] + pos[1], b[2] + pos[2]],
        dash: false, color: sg.color || null, alpha,
      });
    });
  };
  cv.pieces.forEach((p) => {
    put(p.local, p.pos, p.q, 1);
    p.frags.forEach((f) => { if (!f.gone) put(f.segs, f.pos, { x: 0, y: 0, z: 0, w: 1 }, f.alpha); });
  });
  if (cv.done) {
    const la = Math.min(1, (cv.t - cv.linesT) / 0.8);
    const cx = cv.cube.c[0], cy = cv.cube.c[1], cz = cv.cube.c[2];
    cv.pieces.forEach((p) => {
      cvLeaves(p.local).forEach((lf) => {
        const a = cvQRot(p.q, lf);
        out.push({
          a: [a[0] + p.pos[0], a[1] + p.pos[1], a[2] + p.pos[2]],
          b: [cx, cy, cz], dash: false, color: CV_ACCENT, alpha: la,
        });
      });
    });
    // the cube itself, suggested by partial accent edge runs
    cvEdgeRuns().forEach(([a, b]) => {
      out.push({ a, b, dash: false, color: CV_ACCENT, alpha: la });
    });
  }
  return out;
}

function vectSegs() {
  if (!vect) vectInit();
  const v = vect, d = dep;
  const out = [];
  const pal = PALETTES[vectCtl.palette] || PALETTES.spectrum;
  // the ghost fade waits for the tree to finish drawing in, so the first frame is
  // exactly the deployment state's last frame (full-strength copies)
  const galpha = (1 - 0.9 * depSmooth((v.t - 0.45) / 0.55)) * (1 - camCloseMix);
  const curFade = (1 - Math.min(1, v.t / 0.45)) * (1 - camCloseMix);
  v.cells.forEach((cell, ci) => {
    const colonised = v.colonizedSet.has(ci);
    if (colonised && ci !== v.cur) return; // colonised: its tree is drawn below
    // the current cell's sleeper copy fades out as the new tree draws over it;
    // uncolonised cells keep their copy at the ghost alpha
    const ap = ci === v.cur ? curFade : galpha;
    if (ap <= 0.001) return;
    const p = vectCellPos(ci);
    d.shape.forEach((sg) => {
      out.push({ a: [p[0] + sg.a[0], p[1] + sg.a[1], p[2] + sg.a[2]], b: [p[0] + sg.b[0], p[1] + sg.b[1], p[2] + sg.b[2]], dash: true, color: ci === d.sleeperI && ci === v.cur ? d.color : artInk, alpha: ap, par: -1, pi: 1, nofit: true });
    });
  });
  // colonised nodes keep the tree they were colonised with (faded out in close
  // framing: at close range the far cells would streak behind the camera plane)
  const colAlpha = 1 - camCloseMix;
  if (colAlpha > 0.001) v.colonizedSet.forEach((ci) => {
    if (ci === v.cur) return;
    const tr = v.colonized[ci];
    if (!tr) return;
    const p = vectCellPos(ci);
    tr.forEach((sg) => {
      out.push({ a: [p[0] + sg.a[0], p[1] + sg.a[1], p[2] + sg.a[2]], b: [p[0] + sg.b[0], p[1] + sg.b[1], p[2] + sg.b[2]], dash: false, color: pal[sg.ci % 4], alpha: colAlpha, par: -1, pi: 1 });
    });
  });
  // the current tree draws in segment by segment
  if (v.tree) {
    const n = v.tree.length;
    const p = vectCellPos(v.cur);
    v.tree.forEach((sg, i) => {
      const ap = Math.max(0, Math.min(1, (v.t * (n + 10) - i) / 10));
      if (ap <= 0.001) return;
      out.push({ a: [p[0] + sg.a[0], p[1] + sg.a[1], p[2] + sg.a[2]], b: [p[0] + sg.b[0], p[1] + sg.b[1], p[2] + sg.b[2]], dash: false, color: pal[sg.ci % 4], alpha: ap, par: -1, pi: 1 });
    });
  }
  return out;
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
let treeCtl = { speed: 40, size: 5, mult: 1, complexity: 3, collapse: 'shrink', grow: 'burst', palette: 'spectrum', dash: 'solid', polyN: 4, par: 1, accColor: '#d9a441', accLW: 2 };
let liveTree = null;
let mFadeColors = true; // phase-0 option: fade the poly colours out before folding

// colour palettes for the polysemanticity mutation; 'black' keeps everything
// monochrome, the others give the simultaneous divergent branches distinct hues
const PALETTES = {
  black: ['#000', '#000', '#000', '#000'],
  spectrum: ['#1565c0', '#c62828', '#2e7d32', '#ef6c00'],
  ice: ['#0d47a1', '#00838f', '#455a64', '#7b1fa2'],
  ember: ['#bf360c', '#e65100', '#f9a825', '#4e342e'],
};
const paletteColor = (i) => {
  // 'black' means "ink, no colour": resolve to the theme's ink so poly branches
  // stay visible on dark grounds instead of literal black-on-black
  const pal = treeCtl.palette === 'black' ? null : (PALETTES[treeCtl.palette] || PALETTES.spectrum);
  return pal ? pal[i % 4] : artInk;
};
// line flavours: solid plus four dotted/dashed patterns
const DASHES = { solid: [], dot: [2, 4], dash: [7, 4], dotdot: [7, 3, 2, 3], long: [11, 5] };
const dashArr = (flav) => DASHES[flav] || DASHES.solid;

const easeBurst = (g) => { const c = 1.7, t = g - 1; return 1 + (c + 1) * t * t * t + c * t * t; };
const easeSprout = (g) => 1 - (1 - g) * (1 - g);
const growEase = (g) => (treeCtl.grow === 'burst' ? easeBurst(g) : treeCtl.grow === 'sprout' ? easeSprout(g) : g);

// ---- seed balance guarantee : the training tree starts balanced, and the
// balance carries into every downstream scene ----
// three primaries sprout from the root by construction, but a primary can be born
// dead (a lone root segment when its first grow rolls no children) or shallow next
// to a deep sibling; the alignment phase later needs three branches that are each a
// tree in their own right. A seed is valid when every primary holds at least
// TREE_MIN_N segments and its depth is within TREE_DEPTH_GAP of the deepest one
// (max depth 8 -> min depth 5 style balance). Invalid seeds are resampled
// deterministically at acceptance (regen), so the default seed, typed seeds and
// random regens all arrive balanced.
const TREE_MIN_N = 100;
const TREE_DEPTH_GAP = 3;
function treeSeedStats(sd) {
  const segs = buildAlign(sd);
  const kids = {};
  segs.forEach((s, i) => { if (s.par >= 0) (kids[s.par] = kids[s.par] || []).push(i); });
  const per = segs.map((s, i) => i).filter((i) => segs[i].par < 0).map((r) => {
    let n = 0, d = 0;
    const st = [[r, 0]];
    while (st.length) { const [i, dep] = st.pop(); n++; if (dep > d) d = dep; (kids[i] || []).forEach((c) => st.push([c, dep + 1])); }
    return { n, d };
  });
  return { per, maxD: per.reduce((m, p) => Math.max(m, p.d), 0) };
}
function treeSeedValid(sd) {
  const st = treeSeedStats(sd);
  return st.per.length >= 3 && st.per.every((p) => p.n >= TREE_MIN_N && p.d >= st.maxD - TREE_DEPTH_GAP);
}
// deterministic resample: the same invalid seed always lands on the same valid one
function treeSeedGuarantee(sd) {
  let s = sd >>> 0, tries = 0;
  while (tries < 4096 && !treeSeedValid(s)) { s = (s * 1664525 + 1013904223) >>> 0; tries++; }
  return s;
}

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
  // note-driven voice state: chews, the accent regrow voice, accent fades, the
  // regrow budget, its own rng stream and the fork-count reference for top-ups
  tree.chews = [];
  tree.regrow = null;
  tree.accFade = [];
  tree.budget = 0;
  tree.forksLost = 0;
  tree.rngLive = mulberry32((sd ^ 0x7e3b) >>> 0);
  tree.forksRef = treeForkCount(tree);
  // balance floors for this tree: chew stops before a primary drops below them,
  // so no branch is ever eaten down to a stub
  const kidsM = {};
  segs.forEach((s, i) => { if (s.par >= 0) (kidsM[s.par] = kidsM[s.par] || []).push(i); });
  let maxD = 0;
  segs.forEach((s, i) => {
    if (s.par >= 0) return;
    let d = 0;
    const st = [[i, 0]];
    while (st.length) { const [j, dep] = st.pop(); if (dep > d) d = dep; (kidsM[j] || []).forEach((c) => st.push([c, dep + 1])); }
    if (d > maxD) maxD = d;
  });
  tree.floorN = TREE_MIN_N;
  tree.floorD = Math.max(4, maxD - TREE_DEPTH_GAP);
  // headroom above the target so regrowth can top the tree back up even for large
  // seeds (a fixed cap would block regrowth and let the tree shrink)
  tree.cap = Math.max(900, Math.ceil(segs.length * 1.15) + 50);
  // grow a new branch continuing a parent's direction/length with the treeFreeII
  // child formula. The cap is on the LIVE count (not the total incl. dead), so
  // piled-up dead segments can never block regrowth and drain the tree.
  const growFrom = (idx, energy, g, budget, fork, col) => {
    const s = segs[idx];
    if (!s) return; // a stale index (remap / pruned parent) must never crash the frame
    if (energy <= 0 || tree.alive >= tree.cap || (budget && budget.left <= 0)) return;
    const roll = rng();
    let n = 0;
    if (roll < 0.1) n = 0; else if (roll < 0.4) n = 1; else if (roll < 0.7) n = 2; else if (roll < 0.9) n = 3; else n = 4;
    if (fork && n < 2) n = 2;
    // children are created BEFORE recursing into them: a depth-first dive would
    // spend the whole chunk budget on its first chain and never fork
    const made = [];
    for (let k = 0; k < n; k++) {
      if ((budget && budget.left <= 0) || tree.alive >= tree.cap) break;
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
      made.push(segs.length - 1);
    }
    made.forEach((id) => growFrom(id, energy - (1 + Math.floor(rng() * 2)), g, budget, fork, col));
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

// ---- live tree: note-driven breaking & regrowing ----
// a note-on starts a CHEW voice at a leaf branch: the chew deletes segments
// inward at the speed rate; when it passes a fork, every downstream branch is
// gone at once and its segments join the regrow budget -- forks stay countable,
// and regrow restores them. At the same time an accent-coloured branch regrows
// from that budget at another joint; on note-off the chew stops, the accent
// fades to the tree's ink and the leftover budget regrows in ink, so the tree
// stays balanced. There is no timer-driven auto change: the triggers are MIDI.
function treeForkCount(tree) {
  const kids = liveChildren(tree);
  return tree.segs.reduce((n, s, i) => n + (!s.die && (kids[i] || []).filter((c) => !tree.segs[c].die).length >= 2 ? 1 : 0), 0);
}

function treeLeafPath(tree) {
  const rng = tree.rngLive;
  const kids = liveChildren(tree);
  const floor = Math.max(2, treeCtl.size);
  const live = tree.segs.map((s, i) => i).filter((i) => !tree.segs[i].die && tree.segs[i].depth >= floor);
  const leaves = live.filter((i) => !(kids[i] || []).length);
  const pool = leaves.length ? leaves : live.filter((i) => tree.segs[i].depth >= 2);
  if (!pool.length) return null;
  let i = pool[Math.floor(rng() * pool.length)];
  // a chew that would cut the accent regrow's branch is rejected: retry leaves
  let guard0 = 0;
  while (i >= 0 && tree.regrow && guard0++ < 6) {
    if (!treePathHitsJoint(tree, i, tree.regrow.joint)) break;
    const alt = pool[Math.floor(rng() * pool.length)];
    if (alt === i) break;
    i = alt;
  }
  const path = [];
  let guard = 0;
  // collapsing cannot go past the root: the path stops above depth 0
  while (i >= 0 && tree.segs[i].depth > 0 && guard++ < 400) { path.push(i); i = tree.segs[i].par; }
  return path;
}

// is `a` an ancestor of `b` (or the same segment)?
function treeIsAnc(tree, a, b) {
  let i = b;
  let guard = 0;
  while (i >= 0 && guard++ < 1000) { if (i === a) return true; i = tree.segs[i].par; }
  return false;
}

// does the leaf→root chain from `leaf` run through / cut the regrow's joint?
function treePathHitsJoint(tree, leaf, joint) {
  let i = leaf;
  let guard = 0;
  while (i >= 0 && guard++ < 400) {
    if (i === joint || treeIsAnc(tree, i, joint) || treeIsAnc(tree, joint, i)) return true;
    i = tree.segs[i].par;
  }
  return false;
}

// move the accent regrow to a joint no chew path runs through / cuts
function treeRetargetRegrow(tree) {
  if (!tree.regrow) return;
  const kids = liveChildren(tree);
  const joints = tree.segs.map((s, i) => i).filter((i) => !tree.segs[i].die && tree.segs[i].depth >= 2 && (kids[i] || []).length);
  if (!joints.length) return;
  let tries = 0, pick = -1;
  while (tries++ < 24 && pick < 0) {
    const j = joints[Math.floor(tree.rngLive() * joints.length)];
    let hit = false;
    for (const c of tree.chews) {
      for (const pseg of c.path) {
        if (pseg === j || treeIsAnc(tree, pseg, j) || treeIsAnc(tree, j, pseg)) { hit = true; break; }
      }
      if (hit) break;
    }
    if (!hit) pick = j;
  }
  if (pick >= 0) { tree.regrow.joint = pick; tree.regrow.base = pick; tree.regrow.ext = 0; }
}

// does deleting `i` (with its side / fork subtrees) cut the accent branch off
// from the root: the regrow's joint, or ANY living accent segment, below it?
function treeWouldCutAccent(tree, i) {
  if (tree.regrow && treeIsAnc(tree, i, tree.regrow.joint)) return true;
  for (let k = 0; k < tree.segs.length; k++) {
    const s = tree.segs[k];
    if (s.acc && !s.die && treeIsAnc(tree, i, k)) return true;
  }
  return false;
}

// would killing `i` (with the downstream the chew takes with it) drop its primary
// below the tree's balance floors? Complete destruction of a branch leaves the
// alignment phase without a third tree; the chew stops at the floors instead, so a
// branch is eaten down to a minimum viable tree, never to a stub
function treeChewFloorOk(tree, i) {
  const segs = tree.segs;
  const kids = liveChildren(tree);
  // the segments this kill removes: passing a fork takes every downstream branch,
  // a single-child cut takes the segment and its children's subtrees
  const removed = new Set();
  const take = (id) => {
    if (removed.has(id) || segs[id].die) return;
    removed.add(id);
    (kids[id] || []).forEach((k) => { if (!segs[k].die) take(k); });
  };
  const lk = (kids[i] || []).filter((k) => !segs[k].die);
  if (lk.length >= 2) lk.forEach(take);
  else { take(i); (kids[i] || []).forEach((k) => { if (!segs[k].die) take(k); }); }
  // the primary the kill sits in, and what survives it
  let p = i;
  while (segs[p].par >= 0) p = segs[p].par;
  let n = 0, d = 0;
  const walk = (id, dep) => {
    if (removed.has(id) || segs[id].die) return;
    n++; if (dep > d) d = dep;
    (kids[id] || []).forEach((k) => walk(k, dep + 1));
  };
  walk(p, 0);
  return n >= tree.floorN && d >= tree.floorD;
}

function treeStartChew(tree, note) {
  const path = treeLeafPath(tree);
  if (!path) return false;
  tree.chews.push({ path, i: 0, acc: 0, note, done: false });
  return true;
}

// regrow a chunk of the budget from a joint; accent tags the new segments so
// they render in the accent colour/width until they fade to ink
function treeRegrowChunk(tree, joint, accent, fork) {
  // the chunk never exceeds the remaining budget, so a regrow can never push
  // the alive count past target; its size gives the new branch depth and forks
  const chunk = { left: Math.max(2, Math.min(6 + treeCtl.mult, tree.budget)) };
  const before = tree.segs.length;
  tree.growFrom(joint, treeCtl.complexity + 2 + (treeCtl.mult - 1) * 2, 0, chunk, fork !== false);
  const added = tree.segs.length - before;
  for (let i = before; i < tree.segs.length; i++) {
    if (accent) { tree.segs[i].acc = 1; tree.segs[i].accF = 0; }
  }
  tree.budget = Math.max(0, tree.budget - added);
  return added;
}

function treeSpendBudget(tree, accent) {
  let guard = 0;
  // refill stops AT the target: ii-poly's kept divergent branch adds live segments
  // outside the budget, so refilling the whole budget on top would overshoot it
  while (tree.budget > 0 && tree.alive < tree.target && guard++ < 400) {
    const kids = liveChildren(tree);
    const joints = tree.segs.map((s, i) => i).filter((i) => !tree.segs[i].die && tree.segs[i].depth >= 2 && (kids[i] || []).length);
    if (!joints.length) break;
    const j = joints[Math.floor(tree.rngLive() * joints.length)];
    if (!treeRegrowChunk(tree, j, accent, tree.forksLost > 0)) break;
  }
}

// fork top-up: restore the fork count to the make-time reference, each added
// child PAIRED with the pruning of one leaf tip whose parent holds exactly one
// child (pruning it empties a joint that was no fork, so no fork is lost and the
// alive count stays at target)
function treeTopUpForks(tree) {
  const segs = tree.segs;
  let kids2 = liveChildren(tree);
  const liveKids = (i) => (kids2[i] || []).filter((c) => !segs[c].die).length;
  const forkNow = () => segs.reduce((n, s, i) => n + (!s.die && liveKids(i) >= 2 ? 1 : 0), 0);
  const pruneCandidate = () => segs.map((s, i) => i).filter((i) => {
    if (segs[i].die || segs[i].depth < 2) return false;
    if (liveKids(i)) return false;
    const p = segs[i].par;
    return p >= 0 && liveKids(p) === 1;
  });
  const target = tree.forksRef != null ? tree.forksRef : forkNow();
  let top = 0;
  while (top++ < 14 && forkNow() < target && tree.alive < tree.target * 1.05) {
    const liveIdx = segs.map((s, i) => i).filter((i) => !segs[i].die && segs[i].depth >= 2);
    if (!liveIdx.length) break;
    let cand = liveIdx.filter((i) => liveKids(i) === 1);
    let add = 1;
    if (!cand.length) { cand = liveIdx.filter((i) => liveKids(i) === 0); add = 2; }
    if (!cand.length) break;
    if (!pruneCandidate().length) break;
    const i = cand[Math.floor(tree.rngLive() * cand.length)];
    const s = segs[i];
    for (let q = 0; q < add; q++) {
      const j = [(tree.rngLive() * 2 - 1) * 0.6, (tree.rngLive() * 2 - 1) * 0.6, (tree.rngLive() * 2 - 1) * 0.6];
      let d = [s.dir[0] + j[0], s.dir[1] + j[1], s.dir[2] + j[2]];
      const m = Math.hypot(d[0], d[1], d[2]) || 1;
      d = [d[0] / m, d[1] / m, d[2] / m];
      const nl = Math.max(10, s.len * (0.78 + (tree.rngLive() * 2 - 1) * 0.12));
      segs.push({ par: i, a: s.b, b: [s.b[0] + d[0] * nl, s.b[1] + d[1] * nl, s.b[2] + d[2] * nl], depth: s.depth + 1, dir: d, len: nl, g: 0, d: 0, die: false });
    }
    for (let q2 = 0; q2 < add; q2++) {
      const partner2 = pruneCandidate();
      if (!partner2.length) break;
      segs[partner2[Math.floor(tree.rngLive() * partner2.length)]].die = true;
    }
    kids2 = liveChildren(tree);
  }
  // and the other way: forked regrow can overshoot the reference, so prune one
  // leaf child of a two-child fork (the joint stops being a fork) PAIRED with
  // adding one child at a leaf joint (which does not create a fork): the fork
  // count comes back to the reference and alive stays at target
  let excess = 0;
  while (excess++ < 160 && forkNow() > target) {
    kids2 = liveChildren(tree);
    const forkKids = [];
    segs.forEach((s, i) => {
      if (s.die) return;
      const lk = (kids2[i] || []).filter((c) => !segs[c].die);
      if (lk.length === 2) lk.forEach((c) => { if (!(kids2[c] || []).some((k) => !segs[k].die)) forkKids.push([i, c]); });
    });
    if (!forkKids.length) break;
    const pair = forkKids[Math.floor(tree.rngLive() * forkKids.length)];
    segs[pair[1]].die = true;
    const leafJoints = segs.map((s, i) => i).filter((i) => !segs[i].die && segs[i].depth >= 2 && !(kids2[i] || []).some((k) => !segs[k].die));
    if (!leafJoints.length) break;
    const li = leafJoints[Math.floor(tree.rngLive() * leafJoints.length)];
    const s = segs[li];
    const j = [(tree.rngLive() * 2 - 1) * 0.6, (tree.rngLive() * 2 - 1) * 0.6, (tree.rngLive() * 2 - 1) * 0.6];
    let d = [s.dir[0] + j[0], s.dir[1] + j[1], s.dir[2] + j[2]];
    const m = Math.hypot(d[0], d[1], d[2]) || 1;
    d = [d[0] / m, d[1] / m, d[2] / m];
    const nl = Math.max(10, s.len * (0.78 + (tree.rngLive() * 2 - 1) * 0.12));
    segs.push({ par: li, a: s.b, b: [s.b[0] + d[0] * nl, s.b[1] + d[1] * nl, s.b[2] + d[2] * nl], depth: s.depth + 1, dir: d, len: nl, g: 0, d: 0, die: false });
  }
}

// polysemanticity sprout: divergent differently-coloured branches on one branch;
// fully note-driven: a note-on sprouts (one mutation at a time), the note-off
// releases it (treePolyCollapse keeps one and collapses the rest)
function treePolySprout(tree) {
  const { rng, segs } = tree;
  if (tree.poly) return false;
  const alive = segs.map((s, i) => i).filter((i) => !segs[i].die);
  const br = alive.filter((i) => segs[i].depth > 0);
  if (!br.length) return false;
  const n0 = br[Math.floor(rng() * br.length)];
  const base = segs[n0];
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
  tree.poly = { ids, holdT: 0 };
  return true;
}

// missed note-off failsafe: a held mutation collapses on its own after a long
// window, so a dropped note-off can never strand the colored branches
const POLY_MAX_HOLD = 12; // seconds

// note-off releases the mutation: one divergent branch is kept, the rest collapse
// with their whole subtrees
function treePolyCollapse(tree) {
  if (!tree.poly) return false;
  const kids = liveChildren(tree);
  const kill = (id) => {
    if (!tree.segs[id] || tree.segs[id].die) return;
    tree.segs[id].die = true; tree.alive--;
    (kids[id] || []).forEach(kill);
  };
  const keepId = tree.poly.ids[Math.floor(tree.rngLive() * tree.poly.ids.length)];
  tree.poly.ids.forEach((id) => { if (id !== keepId) kill(id); });
  tree.poly = null;
  return true;
}

// note-off: the chew for this note stops; the accent regrow voice fades to ink
// and the leftover budget regrows in ink, then forks/top-up rebalance
function treeEndNote(tree, note) {
  tree.chews = tree.chews.filter((c) => c.note !== note);
  if (tree.regrow && tree.regrow.note === note) {
    tree.accFade.push({ t: 0, segs: tree.segs.filter((s) => s.acc && !(s.accF >= 1)) });
    tree.regrow = null;
  }
  // recount first: chew kills never decrement tree.alive, and the refill below
  // stops at the target using it
  tree.alive = tree.segs.reduce((n, s) => n + (s.die ? 0 : 1), 0);
  treeSpendBudget(tree, false);
  treeTopUpForks(tree);
  tree.alive = tree.segs.reduce((n, s) => n + (s.die ? 0 : 1), 0);
}

// advance the tree and return it projected in 3D (through the orbit camera)
function liveTreeFrame(tree, dt) {
  // no timer auto-fire: changes come from MIDI note-ons (treeEndNote / chews)
  const rate = Math.min(1, dt * 3);
  tree.segs.forEach((s) => {
    s.g += (1 - s.g) * rate;
    s.d += ((s.die ? 1 : 0) - s.d) * Math.min(1, dt * 2.5);
  });
  // chew voices: delete inward at the speed rate; passing a fork takes every
  // downstream branch at once into the regrow budget
  if (tree.chews && tree.chews.length) {
    const kids = liveChildren(tree);
    const chewRate = treeCtl.speed / 40; // segments per second: slow enough to SEE the collapse
    tree.chews.forEach((c) => {
      if (c.done) return;
      c.acc += dt * chewRate;
      while (c.acc >= 1 && !c.done) {
        c.acc -= 1;
        const i = c.path[c.i++];
        if (i == null || tree.segs[i].die) { c.done = true; break; }
        // never cut into the branch the accent is growing on: if this segment
        // would take the regrow's joint (or any living accent segment) with it,
        // restart this chew from a leaf that stays clear of the accent
        if (treeWouldCutAccent(tree, i)) {
          const np = treeLeafPath(tree);
          if (np && np.length) { c.path = np; c.i = 0; c.acc = 0; } else { c.done = true; }
          continue;
        }
        // balance floors: the chew stops before a primary drops below a tree in
        // its own right, so destruction never leaves a stub for alignment
        if (!treeChewFloorOk(tree, i)) { c.done = true; break; }
        const liveK = (kids[i] || []).filter((k) => !tree.segs[k].die);
        if (liveK.length >= 2) {
          // passed a fork: every downstream branch is gone at once; the fork
          // joint itself and the forks inside the killed subtrees are counted
          // so the regrow can restore them — the chew keeps eating upward
          tree.forksLost++;
          let count = 0;
          const kill = (id) => {
            if (tree.segs[id].die) return;
            const lk = (kids[id] || []).filter((k) => !tree.segs[k].die);
            if (lk.length >= 2) tree.forksLost++;
            tree.segs[id].die = true; count++;
            lk.forEach(kill);
          };
          liveK.forEach(kill);
          tree.budget += count;
          if (tree.regrow && treeIsAnc(tree, i, tree.regrow.joint)) treeRetargetRegrow(tree);
        } else {
          // a single-child cut: the segment dies WITH its other living children's
          // subtrees (into the budget), so nothing is ever orphaned
          let side = 0;
          const killSide = (id) => {
            if (tree.segs[id].die) return;
            const lk = (kids[id] || []).filter((k) => !tree.segs[k].die);
            if (lk.length >= 2) tree.forksLost++;
            tree.segs[id].die = true; side++;
            lk.forEach(killSide);
          };
          kids[i].forEach((k) => { if (!tree.segs[k].die) killSide(k); });
          tree.budget += side;
          tree.segs[i].die = true;
          tree.budget += 1;
          if (tree.regrow && treeIsAnc(tree, i, tree.regrow.joint)) treeRetargetRegrow(tree);
        }
      }
    });
    const ended = tree.chews.filter((c) => c.done).length;
    tree.chews = tree.chews.filter((c) => !c.done);
    if (ended) {
      treeTopUpForks(tree);
      tree.alive = tree.segs.reduce((n, s) => n + (s.die ? 0 : 1), 0);
    }
  }
  // the accent regrow voice spends the budget while its note is held, and keeps
  // growing (forked) until the accent branch carries as many forks as the
  // collapsing has lost; it also moves away from any chew that would cut it
  if (tree.regrow) {
    const kidsR = liveChildren(tree);
    const accentForks = () => {
      let n = 0;
      tree.segs.forEach((s, i) => {
        if (s.acc && s.accF < 1 && !s.die && (kidsR[i] || []).filter((k) => !tree.segs[k].die).length >= 2) n++;
      });
      return n;
    };
    if (tree.forksLost > 0 && accentForks() >= tree.forksLost) tree.forksLost = 0;
    // collision: a chew path running through the regrow's branch (or its joint)
    // means the collapse would break the growth — grow elsewhere
    let bad = false;
    for (const c of tree.chews) {
      for (const pseg of c.path) {
        if (pseg === tree.regrow.joint || treeIsAnc(tree, pseg, tree.regrow.joint) || treeIsAnc(tree, tree.regrow.joint, pseg)) { bad = true; break; }
      }
      if (bad) break;
    }
    if (bad) {
      // the collapse would break the growing branch: both move — every chew
      // whose path runs through the joint restarts from a clear leaf, and the
      // regrow takes a joint clear of every chew path
      tree.chews.forEach((c) => {
        let hit = false;
        for (const pseg of c.path) {
          if (pseg === tree.regrow.joint || treeIsAnc(tree, pseg, tree.regrow.joint) || treeIsAnc(tree, tree.regrow.joint, pseg)) { hit = true; break; }
        }
        if (hit) { const np = treeLeafPath(tree); if (np && np.length) { c.path = np; c.i = 0; c.acc = 0; } }
      });
      treeRetargetRegrow(tree);
    }
    tree.regrow.t += dt;
    // a dead or stale joint would grow into the void: move the voice out
    if (tree.regrow.joint == null || tree.regrow.joint >= tree.segs.length || tree.segs[tree.regrow.joint].die) treeRetargetRegrow(tree);
    // the accent branch grows from the regrow budget (what the collapsing freed);
    // while it still owes forks to the collapse it grows fast to catch up
    if (tree.regrow.t >= tree.regrow.next && tree.budget > 0) {
      tree.regrow.next = tree.regrow.t + (tree.forksLost > 0 ? 0.02 : 0.06);
      const before = tree.segs.length;
      if (tree.regrow.ext >= 3) {
        // macro-fork: after a few extensions the branch retreats to the retreat
        // point, forks a new branch there and continues from it — the next
        // retreat point is a tip of that new branch, so forks land along the stem
        tree.regrow.joint = tree.regrow.base;
        treeRegrowChunk(tree, tree.regrow.joint, true, true);
        tree.regrow.ext = 0;
      } else {
        treeRegrowChunk(tree, tree.regrow.joint, true, tree.forksLost > 0);
        tree.regrow.ext++;
      }
      const added = tree.segs.length - before;
      if (added === 0) {
        // a joint that grows nothing would stall the voice: move it
        if (++tree.regrow.zero > 10) { tree.regrow.zero = 0; treeRetargetRegrow(tree); }
      } else {
        tree.regrow.zero = 0;
        // walk the growth: the next chunk continues from a new tip
        const kidsN = liveChildren(tree);
        const tips = [];
        for (let i = before; i < tree.segs.length; i++) {
          if (!tree.segs[i].die && !(kidsN[i] || []).some((k) => !tree.segs[k].die)) tips.push(i);
        }
        if (tips.length) {
          const tip = tips[Math.floor(tree.rngLive() * tips.length)];
          if (tree.regrow.ext === 0) tree.regrow.base = tip;
          tree.regrow.joint = tip;
        }
      }
    }
  }
  // accent fades to the tree's ink on note-off
  if (tree.accFade && tree.accFade.length) {
    tree.accFade.forEach((v) => {
      v.t = Math.min(1, v.t + dt / 1.5);
      v.segs.forEach((s) => { s.accF = v.t; });
    });
    tree.accFade = tree.accFade.filter((v) => v.t < 1);
  }
  // polysemanticity: the mutation is released by MIDI note-off (treePolyCollapse);
  // the hold window is a failsafe only — a missed note-off collapses it on its own
  // after POLY_MAX_HOLD seconds so the colored branches can never strand
  if (tree.poly) {
    tree.poly.holdT += dt;
    if (tree.poly.holdT > POLY_MAX_HOLD) treePolyCollapse(tree);
  }
  // prune fully-dead segments (remap parents) once they pile up. Mutate the SAME
  // array in place — reassigning tree.segs would orphan the growth closure, which
  // still pushes to the old array, so regrowth would silently stop and the tree
  // could never recover. Skipped while fade voices / chews hold segment indices.
  const dead = tree.segs.filter((s) => s.d >= 0.99).length;
  if (dead > 60 && !(tree.accFade && tree.accFade.length) && !(tree.chews && tree.chews.length) && !tree.regrow && !tree.poly) {
    const map = new Map();
    const keep = [];
    tree.segs.forEach((s, i) => { if (s.d < 0.99) { map.set(i, keep.length); keep.push(s); } });
    const old = tree.segs;
    const remapped = keep.map((s) => {
      let par = -1;
      if (s.par >= 0 && map.has(s.par)) par = map.get(s.par);
      else if (s.par >= 0) {
        // the parent was pruned: re-attach to the nearest surviving ancestor
        // instead of becoming a fresh root, which would detach the branch
        let j = s.par; let guard = 0;
        while (j >= 0 && guard++ < 5000) { if (map.has(j)) { par = map.get(j); break; } j = old[j].par; }
      }
      return { ...s, par };
    });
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
    const accF = s.acc ? Math.min(1, s.accF || 0) : 0;
    return {
      a: [s.a[0], s.a[1], s.a[2]], b: [bx, by, bz],
      dash: isPoly ? dashArr(treeCtl.dash) : s.dash,
      // the accent must never equal the ground (invisible branches): fall back to
      // the pair's ink when the picked accent is the background colour. It fades
      // to black AND to the tree's default linewidth over the same window, so
      // neither color nor width jumps when the fade ends
      color: s.acc ? blendHex(treeCtl.accColor === artBg ? artInk : treeCtl.accColor, artInk, accF) : isPoly ? paletteColor(s.poly) : undefined,
      width: s.acc ? treeCtl.accLW + (globalLW - treeCtl.accLW) * accF : undefined,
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
// hex colour blended toward another hex colour by t (the accent fade to ink)
const blendHex = (a, b, t) => {
  const pa = [parseInt(a.slice(1, 3), 16), parseInt(a.slice(3, 5), 16), parseInt(a.slice(5, 7), 16)];
  const pb = [parseInt(b.slice(1, 3), 16), parseInt(b.slice(3, 5), 16), parseInt(b.slice(5, 7), 16)];
  const c = pa.map((v, k) => Math.round(v + (pb[k] - v) * t));
  return 'rgb(' + c[0] + ',' + c[1] + ',' + c[2] + ')';
};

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
// the fold source for a live-tree entry: the tree EXACTLY as it is on screen. Free
// embedding = its current positions; aligned embedding = the same topology snapped
// onto the orthogonal grid the way buildAlign does it — a pseudo-random positive
// axis per segment, roots pinned one per axis — so the fold develops the live tree
// in place (chew gaps, mutations and regrown branches included) and lands spread
// like the canonical alignment tree instead of stacking collinear along each
// segment's dominant axis. Works for any topology and any seed.
function liveFoldSegs() {
  const keep = [];
  const map = new Map();
  liveTree.segs.forEach((s, i) => { if (!s.die && s.d < 0.99) { map.set(i, keep.length); keep.push(s); } });
  const out = keep.map((s) => {
    // nearest surviving ancestor: a parent chewed away mid-flight must not orphan
    // its subtree at the origin
    let p = -1;
    for (let q = s.par; q >= 0; q = liveTree.segs[q].par) { if (map.has(q)) { p = map.get(q); break; } }
    return {
      par: p,
      pi: s.par >= 0 ? 0 : 2, // a root carries the skew hinge
      poly: s.poly,
      dash: s.dash,
      fa: [s.a[0], s.a[1], s.a[2]], fb: [s.b[0], s.b[1], s.b[2]],
      aa: [0, 0, 0], ab: [0, 0, 0],
    };
  });
  // creation order is topological (parents before children), so the aligned
  // embedding can be reconstructed in one pass
  const rr = mulberry32(0x1111111);
  let rootN = 0;
  for (let i = 0; i < out.length; i++) {
    const s = keep[i];
    const u = out[i].par >= 0 ? AX[(rr() * 3) | 0] : AX[rootN++ % 3];
    const p = out[i].par;
    const start = p >= 0 ? out[p].ab : [0, 0, 0];
    out[i].aa = [start[0], start[1], start[2]];
    out[i].ab = [start[0] + u[0] * s.len, start[1] + u[1] * s.len, start[2] + u[2] * s.len];
  }
  return out;
}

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
// the canonical iii removes one primary into a dashed gap; the folded live tree
// has no such feature, so the settled ii→iii view dashes its largest primary
// subtree: same grammar, same tree
function applyGapDash(segs) {
  const kids = {};
  segs.forEach((s, i) => { if (s.par >= 0) (kids[s.par] = kids[s.par] || []).push(i); });
  const count = (r) => {
    let n = 0; const st = [r]; const seen = new Set([r]);
    while (st.length) { const i = st.pop(); n++; (kids[i] || []).forEach((c) => { if (!seen.has(c)) { seen.add(c); st.push(c); } }); }
    return n;
  };
  let best = -1, bestN = 0;
  segs.forEach((s, i) => { if (s.par < 0) { const n = count(i); if (n > bestN) { bestN = n; best = i; } } });
  if (best < 0) return;
  const st = [best]; const seen = new Set([best]);
  while (st.length) { const i = st.pop(); segs[i].dash = true; (kids[i] || []).forEach((c) => { if (!seen.has(c)) { seen.add(c); st.push(c); } }); }
}

function morphIII(t) {
  const out = morphIII3(t);
  // one projection path for the fold: the hand-off blend carries the incoming
  // view in, the wobble is the transition's own camera flourish (sin(t·π) vanishes
  // at both ends, so t=0 and t=1 are exact), and the rest pose is CAM_III so the
  // settled fold view IS the iii view
  return camRender(out, null, { yaw: Math.sin(t * Math.PI) * 0.25 });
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
  const pose = { ...CAM_TREE, yaw, pitch };
  const list = fit3(grown, pose, W, H, 60);
  // feed the on-screen 2D transform into the camera hand-off state: this scene
  // draws a fit3 list directly, so the freeze at the cut to ii reads the
  // transform that was actually on screen instead of a stale camera pose
  if (fit3Last) {
    camFitEnv.s = fit3Last.s; camFitEnv.t = performance.now();
    camCenterCur.x = fit3Last.ox; camCenterCur.y = fit3Last.oy;
    camCenterCur.vx = 0; camCenterCur.vy = 0; camCenterCur.init = true;
  }
  Cam.lastPose = { yaw: pose.yaw, pitch: pose.pitch, f: pose.f, dist: pose.dist, dolly: 1 };
  return list;
}

// the inherited view (treeCam) must NOT carry the orbit delta: camRender re-adds
// the live delta on top of the base pose, so inheriting camOriYaw as-is double-
// counts it and the base pose sweeps into the doubled orientation — the spin burst
// at the ii-poly -> ii-iii cut. Strip the delta; the view at the cut still matches
// (treeCam + delta == the orientation on screen) and the orbit continues from there
function inheritView() {
  const d = camDelta();
  return { yaw: camOriYaw - d.dYaw, pitch: camOriPitch - d.dPitch };
}

// two segment lists whose index pairing is meaningless (mutated live tree vs the
// canonical tree: different counts, or midpoints far apart) must crossfade, not
// lerp position by position — the pairing sweep reads as the object spinning apart
function listsDiverge(A, B) {
  if (!A.length || !B.length) return true;
  if (Math.abs(A.length - B.length) > 0.25 * Math.max(A.length, B.length)) return true;
  let d = 0, n = 0;
  for (let i = 0; i < Math.min(A.length, B.length); i += 7) {
    const a = A[i], b = B[i];
    d += Math.hypot((a.a[0] + a.b[0]) / 2 - (b.a[0] + b.b[0]) / 2, (a.a[1] + a.b[1]) / 2 - (b.a[1] + b.b[1]) / 2);
    n++;
  }
  return n === 0 || d / n > 60;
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
  // per-scene control state: store the outgoing scene's dock values, then (once
  // the new scene's groups are up) restore the incoming scene's and send every
  // bound control's value back to the controller so its faders never jump
  const from = movement;
  if (from !== target) saveSceneState(from);
  navigateRaw(target);
  if (movement !== from) { loadSceneState(movement); syncChips(); sendCCBack(); }
}

function navigateRaw(target) {
  const m = MOVEMENTS[target];
  const fromKey = movement; // captured BEFORE movement is reassigned: the tween
  // source must be the field we are leaving, not the one we are entering
  const cur = MOVEMENTS[fromKey];
  const from = ORDER.indexOf(fromKey);
  const to = ORDER.indexOf(target);
  if (to < 0 || (from === to && !seqActive && !journeyActive)) return;
  // leaving the collapse scene: its current (possibly collapsed) pile is the
  // transition's saved stage for later direct entries
  if (fromKey === 'iv-col') cvSavePile();
  // leaving polysemanticity releases a held mutation: the shared live tree must
  // not carry its colored branches into the next scene
  if (fromKey === 'ii-poly' && liveTree && liveTree.poly) treePolyCollapse(liveTree);
  // a scene entered without its predecessor's processed state falls back to the
  // saved end-state snapshot (dropdown jumps, fast `next`, `prev` with nothing built)
  // as-is leave-save: the current model is saved as this step's end state on
  // departure, so the next scene's clay is exactly what was on screen at the cut
  if (movement === 'iv-col-v' && cv) snapSave('iv-col-v');
  // freeze the outgoing view: the next scene's first frame continues exactly it
  camFreezeHandoff();
  snapUse(target);
  movement = target;
  // the i family's MIDI rotation is per-visit: entering or leaving the hatch field
  // clears the triggered voices and the held angles, so no voice can carry a stale
  // t0 back into a later scene (regen clears it too)
  if (HATCH_KEYS.has(target) || HATCH_KEYS.has(fromKey)) hatchReset();
  // per-scene camera preset: recall the assignment saved for this scene
  const pnScene = camScene[movement];
  if (pnScene && camPresets[pnScene]) camApplyPreset(pnScene);
  // the orbit phase restarts at the view on screen: a stale accumulated phase
  // would sweep the hand-off through whole rotations of catch-up spin
  camPhaseResync();
  // NOTE: the ambient clock is NOT reset here — one global phase keeps the drift
  // continuous across the hand-off (a reset made the first frame jump by the
  // ambient offset); regen() still restarts it for a freshly built field
  document.getElementById('movement').value = target;
  // NOTE: no loadAnim here — the user's animation effects (motion/tint/ink/...)
  // persist across navigation; only the field crossfades.
  // every branch clears the other animation modes, or a stale tween/fade keeps
  // draw() in the wrong branch and the canvas never reaches the new phase.
  tweenActive = false;
  fadeActive = false;
  // NOTE: the camera is NOT reset here — the orbit phase, type anchor, manual view
  // and fit envelope all persist across navigation, and camRender eases the base
  // pose toward the new scene's, so `next` never snaps the viewport
  // leaving ii clears any inherited pose; entering ii from the i→ii grow copies
  // the grow's exact camera pose (treeCam) so the view is identical across the
  // hand-off (a direct cut — same geometry, no journey morph).
  if (target !== 'ii') treeCam = null;
  if (target === 'ii' && fromKey === 'i-ii' && growPose) {
    treeCam = { ...growPose };
    camPhaseResync(); // the base pose moved with the inherited view: re-anchor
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
      treeCam = inheritView();
      camPhaseResync(); // the base pose moved with the inherited view: re-anchor
    }
    // the live tree is a stateful simulation: keep the one on screen (ii-poly shares
    // it) instead of regrowing, so the hand-off shows the same object
    if (!liveTree) liveTree = liveTreeMake(seed);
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
    // screen (held rotations included); the camera carries over on its own (the
    // base pose is the same CAM_III and the view state persists)
    ablInit(seed);
    rslog('navigate -> iii-abl (view copied)');
    syncTransUI();
    redraw();
    return;
  }
  if (target === 'iii-slp') {
    // full copy of the state misaligned abliteration was left in; the view carries
    // over on its own (same CAM_III base, persistent view state)
    slpInit();
    rslog('navigate -> iii-slp (abl state copied)');
    syncTransUI();
    redraw();
    return;
  }
  if (target === 'iv-col-v') {
    // stateful engine scene: the collapsed pile is copied straight from the
    // collapse scene (synthetic on direct entry) — a journey morph between two
    // engine lists only lerps stretched random endpoints
    cv = null;
    seqActive = false;
    journeyActive = false;
    tweenActive = false;
    trackAnim = false;
    rslog('navigate -> iv-col-v (pile copied)');
    syncTransUI();
    redraw();
    return;
  }
  if (target === 'iii-iv') {
    // the deployment transition: the sleeper's shape freezes and the grid of deep
    // copies builds up around it; the view carries over and the fit envelope eases
    // out to the grid's framing instead of snapping
    depInit();
    rslog('navigate -> iii-iv (deployment transition)');
    syncTransUI();
    redraw();
    return;
  }
  if (target === 'iv') {
    // the deployment STATE: the settled end frame of the transition. Arriving from
    // the transition keeps its grid (and any highlighted copy); entering it directly
    // settles at once instead of replaying the fade.
    if (!dep || dep.t < 1) { depInit(); dep.t = 1; }
    rslog('navigate -> iv (deployment state)');
    syncTransUI();
    redraw();
    return;
  }
  if (target === 'iv-conf') {
    // the confabulated tree stands in the deployment grid: the grid is rebuilt from
    // the slp state if needed; the view carries over and the fit eases to the tree
    vectInit();
    rslog('navigate -> iv-conf (vectorial confabulation)');
    syncTransUI();
    redraw();
    return;
  }
  if (target === 'iv-col') {
    // model collapse continues the confabulated grid: the folds persist while the
    // scene is open; entering fresh starts an unfolded grid
    if (!vect) vectInit();
    syncColUI();
    rslog('navigate -> iv-col (model collapse)');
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
    if (m.morph === 'i-ii') { itoII = m.build(seed); cur3 = null; transPh = 0; transRotCur = 0; }
    else if (fromLive && liveTree) {
      // fold the live tree in place: no pre-built skeleton replaces it
      morphSegs = liveFoldSegs();
      cur3 = null;
      foldLive = true;
    } else { morphSegs = m.build(seed); cur3 = null; foldLive = false; }
    const steps = [];
    if (!fromLive || !liveTree) {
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
  } else if (HATCH_KEYS.has(target) && !HATCH_KEYS.has(fromKey)) {
    // the i family is a flat hatch field: journeying through the tree movements
    // flashes a whole chain of unrelated images (every intermediate staticPrims)
    // before reaching the pristine field — crossfade straight to it instead.
    // hatch-to-hatch stays on the per-element rotation tween below
    fadeOld = Array.isArray(prims) ? prims : staticPrims(fromKey);
    fadeNew = m.build(seed);
    fadeT = 0;
    fadeActive = true;
    tweenActive = false;
    seqActive = false;
    journeyActive = false;
    trackAnim = false;
    rslog('navigate ->', target, '(crossfade to the hatch field)');
    syncTransUI();
    redraw();
    return;
  } else if (ENGINE_CONT.has(fromKey) && ENGINE_CONT.has(target)) {
    // continuation cut: from iii on, every scene runs on the copy of the previous
    // one — a journey morph between engine states would lerp pre-projected lists
    // and cut the view. The cut itself is covered by the hand-off blend: the
    // next scene's first frame is the previous view, eased onto its own framing
    seqActive = false;
    journeyActive = false;
    tweenActive = false;
    trackAnim = false;
    cur3 = m.build3 ? m.build3(seed) : null;
    prims = m.build ? m.build(seed) : [];
    rslog('navigate continuation', fromKey, '->', target);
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
  // the grid scenes are settled states: no ambient drift over the copies / tree
  if (movement === 'iii-iv' || movement === 'iv' || movement === 'iv-conf' || movement === 'iv-col' || movement === 'iv-col-v') return false;
  // the live tree changes through its own retreat/regrow events; ambient drift
  // on top of it shreds the figure the same way it shreds the engine scenes
  if (movement === 'ii-int' || movement === 'ii-poly') return false;
  // the v / vi engine scenes own their motion (cascades, soup, ignition, …):
  // ambient drift on top of them shreds the figure
  const VV = ['v', 'v-tag', 'v-av', 'v-eng', 'vi', 'vi-soup', 'vi-ckpt', 'vi-ign', 'vi-apo', 'vi-omega', 'vi-rep'];
  if (VV.includes(movement)) return false;
  return !MOVEMENTS[movement].morph && !seqActive;
}

function syncTransUI() {
  const morph = !!MOVEMENTS[movement].morph;
  const tree = movement === 'ii-int' || movement === 'ii-poly';
  const poly = movement === 'ii-poly';
  // during a transition (or on a live-tree track) the generic effect rows are
  // replaced: transitions show the phase groups, the tree tracks show #treegrp.
  const fx = document.getElementById('fxrows');
  // the grid scenes (deployment / confabulation) drop the generic effect rows too:
  // motion / tint / ink / length are redundant there — the scenes own their look
  const VKEYS = ['v', 'v-tag', 'v-av', 'v-eng'];
  const VIKEYS = ['vi', 'vi-soup', 'vi-ckpt', 'vi-ign', 'vi-ent', 'vi-apo', 'vi-omega', 'vi-rep'];
  const gridScene = movement === 'iii-iv' || movement === 'iv' || movement === 'iv-conf' || movement === 'iv-col' || movement === 'iv-col-v'
    || VKEYS.includes(movement) || (VIKEYS.includes(movement) && movement !== 'vi-ent');
  if (fx) fx.style.display = (morph || tree || gridScene) ? 'none' : 'flex';
  // the play / t row is shared by BOTH transitions (i→ii and ii→iii): one layout
  // for every morph, the phase groups below it differ per transition
  const tplay = document.getElementById('transplay');
  if (tplay) tplay.style.display = morph ? 'flex' : 'none';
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
  // the hatch field's rotation envelope belongs to the i family: a note turns the
  // whole field uniformly, a chord waves it out from the centre
  const hg = document.getElementById('hatchgrp');
  if (hg) hg.style.display = HATCH_KEYS.has(movement) ? 'flex' : 'none';
  const rgLabel = rg && rg.querySelector('.glabel');
  if (rgLabel) rgLabel.textContent = movement === 'iii-abl' ? 'abliteration · slide envelope' : 'alignment · branch rotation';
  for (let k = 1; k <= 3; k++) {
    const b = document.getElementById('rot' + k);
    if (b) b.style.display = movement === 'iii' ? '' : 'none';
  }
  const ag = document.getElementById('ablgrp');
  if (ag) ag.style.display = movement === 'iii-abl' ? 'flex' : 'none';
  const vg = document.getElementById('vectgrp');
  if (vg) vg.style.display = movement === 'iv-conf' ? 'flex' : 'none';
  const cgr = document.getElementById('colgrp');
  if (cgr) cgr.style.display = movement === 'iv-col' ? 'flex' : 'none';
  const tcv = document.getElementById('transcv');
  if (tcv) tcv.style.display = movement === 'iv-col-v' ? 'flex' : 'none';
  const trg = document.getElementById('vgrp');
  if (trg) trg.style.display = VKEYS.includes(movement) ? 'flex' : 'none';
  const egr = document.getElementById('vig');
  if (egr) egr.style.display = VIKEYS.includes(movement) ? 'flex' : 'none';
  layout(); // the dock's height follows the visible groups
  if (movement === 'iv-col') syncColUI();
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
    // a branch with a held angle CONTINUES around its existing axis and sense:
    // picking a new axis here would snap the held orientation somewhere else
    // entirely (the branch reads as jumping back to its origin). A new random
    // axis + sense is only for a branch starting unrotated
    if (!rotAngles[which]) {
      rotDirs[which] = Math.random() < 0.5 ? 1 : -1;
      const v = [Math.random() * 2 - 1, Math.random() * 2 - 1, Math.random() * 2 - 1];
      const m = Math.hypot(v[0], v[1], v[2]) || 1;
      rotAxes[which] = [v[0] / m, v[1] / m, v[2] / m];
    }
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
  // the HUD log aggregates MIDI instead of logging per note: midiAgg counts the
  // burst and drawLog pushes one 'N midinotes in Xs' line on a quiet gap or every
  // 10 s of continuous play
  if (hi === 0x90 || hi === 0x80) {
    const t = Date.now();
    if (!midiAgg || t - midiAgg.tLast > MIDI_QUIET_MS) midiAgg = { n: 0, t0: t, tLast: t };
    midiAgg.n++;
    midiAgg.tLast = t;
  }
  // the i family: a note-on starts one ADSR rotation voice (per note number); a
  // single voice turns the whole field uniformly, two or more turn it as a radial
  // wave from the centre outwards. Note-off releases the voice that note started;
  // the field holds the angle it reached. A fresh gesture (nothing sounding) picks a
  // new rotation sense; the notes of a chord share it so they never cancel out.
  if (HATCH_KEYS.has(movement)) {
    if (hi === 0x90 && vel > 0) {
      if (!hatchRot.notes[note]) {
        if (!hatchRot.voices.some((v) => v.offT == null)) hatchRot.dir = Math.random() < 0.5 ? 1 : -1;
        const v = { t0: millis() / 1000, dir: hatchRot.dir, offT: null };
        hatchRot.notes[note] = v;
        hatchRot.voices.push(v);
      }
    } else if (hi === 0x80 || (hi === 0x90 && vel === 0)) {
      const v = hatchRot.notes[note];
      if (v && v.offT == null) v.offT = millis() / 1000;
      delete hatchRot.notes[note];
    }
    return;
  }
  // the live tree: a note-on starts a chew at a leaf branch and an accent
  // regrow at another joint; a note-off releases: accent fades to ink and the
  // leftover budget regrows. There is no auto trigger for the tree.
  if (movement === 'ii-int' || movement === 'ii-poly') {
    if (hi === 0x90 && vel > 0) {
      if (!liveTree) liveTree = liveTreeMake(seed);
      if (movement === 'ii-poly') {
        // polysemanticity: the note triggers ONLY the mutation — the ii-int
        // chew / accent regrow voices belong to ii-int. A note-on while a
        // mutation is still held collapses it first: a missed note-off between
        // two notes must never strand the previous colored branches
        treePolyCollapse(liveTree);
        treePolySprout(liveTree);
      } else {
        const chews = Math.max(1, treeCtl.par);
        for (let k = 0; k < chews; k++) treeStartChew(liveTree, note + '/' + k);
        if (!liveTree.regrow) {
          const kids = liveChildren(liveTree);
          const joints = liveTree.segs.map((s, i) => i).filter((i) => !liveTree.segs[i].die && liveTree.segs[i].depth >= 2 && (kids[i] || []).length);
          if (joints.length) liveTree.regrow = { joint: joints[Math.floor(liveTree.rngLive() * joints.length)], t: 0, next: 0, note, ext: 0, zero: 0 };
          if (liveTree.regrow) liveTree.regrow.base = liveTree.regrow.joint;
        }
      }
      return;
    }
    if (hi === 0x80 || (hi === 0x90 && vel === 0)) {
      // the note-off releases the accent regrow (the bare note) and every chew
      // this note started (the note/k voices)
      if (liveTree) {
        treeEndNote(liveTree, note);
        for (let k = 0; k < 17; k++) treeEndNote(liveTree, note + '/' + k);
        // in polysemanticity the note-off also releases the mutation
        if (movement === 'ii-poly') treePolyCollapse(liveTree);
      }
      return;
    }
  }
  // in the collapse→termination transition note-ons ARE the thinning: each one
  // breaks a part loose and sends it floating
  if (movement === 'iv-col-v') {
    if (hi !== 0x90 || vel === 0) return;
    cvBreakOne();
    return;
  }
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
  // in the deployment scene / state note-ons highlight a different grid copy every
  // time (the settled state keeps the same interaction). The hop is RANDOM, not
  // sequential: each trigger can land far away — the close camera then follows it
  // (spring follow + safety zoom-out absorb the distance)
  if (movement === 'iii-iv' || movement === 'iv') {
    if (hi !== 0x90 || vel === 0) return;
    if (!dep) depInit();
    let next = dep.hi;
    while (next === dep.hi) next = (Math.random() * dep.cells.length) | 0;
    dep.hi = next;
    dep.hiColor = slpRandColor();
    return;
  }
  // in the confabulation scene every note-on colonises the next grid node: the
  // tree is rewritten there from scratch and the old one stays behind colonised
  if (movement === 'iv-conf') {
    if (hi !== 0x90 || vel === 0) return;
    if (!vect) vectInit();
    vectHop(false);
    return;
  }
  // termination: the cage builds on its own ambient timeline (the orange lines
  // keep moving out of the core onto the external-plane bar cage), so a note-on
  // in the base has nothing to spend; in the avalanche track note-ons fire a
  // cascade; in the tagging scene they are the later event that captures a mark;
  // the engram re-places its knot
  if (movement === 'v-av') {
    if (hi !== 0x90 || vel === 0) return;
    terCascade();
    return;
  }
  if (movement === 'v') {
    return;
  }
  if (movement === 'v-tag') {
    if (hi !== 0x90 || vel === 0) return;
    terCapture(); // the later event stabilises the oldest mark…
    terSpawnTag(); // …and this note marks a new cross
    return;
  }
  if (movement === 'v-eng') {
    if (hi !== 0x90 || vel === 0) return;
    ter.eng = terEng();
    return;
  }
  // epoch: ignition broadcasts (the flicker becomes one global phase for good);
  // a checkpoint blinks once; omega spawns a burst of streams; apophasis negates
  // a batch early; the soup re-spreads its copies
  if (movement === 'vi-ign') {
    if (hi !== 0x90 || vel === 0) return;
    if (!ep || ep.mode !== 'ign') epInit('ign');
    ep.ign = true;
    return;
  }
  if (movement === 'vi-ckpt') {
    if (hi !== 0x90 || vel === 0) return;
    if (!ep || ep.mode !== 'ckpt') epInit('ckpt');
    ep.blink = { k: (Math.random() * ep.minis.length) | 0, t0: performance.now() };
    return;
  }
  if (movement === 'vi-omega') {
    if (hi !== 0x90 || vel === 0) return;
    if (!ep || ep.mode !== 'omega') epInit('omega');
    for (let i = 0; i < 3; i++) ep.streams.push({ th: Math.random() * 6.28, rh: 700 + Math.random() * 300 });
    return;
  }
  if (movement === 'vi-apo') {
    if (hi !== 0x90 || vel === 0) return;
    if (!ep || ep.mode !== 'apo') epInit('apo');
    ep.extra += 3;
    return;
  }
  if (movement === 'vi-soup') {
    if (hi !== 0x90 || vel === 0) return;
    if (!ep || ep.mode !== 'soup') epInit('soup');
    ep.t0 = performance.now();
    return;
  }
  if (movement === 'vi-ent') {
    if (hi !== 0x90 || vel === 0) return;
    // a note-on sends the noise flow through the field (x, y, a hair of z)
    entFlow = { t0: performance.now(), amp: 16 };
    return;
  }
  // model collapse: the triggers keep changing a RANDOM node (in the pile they
  // replace each other on top of every other)
  if (movement === 'iv-col') {
    if (hi !== 0x90 || vel === 0) return;
    if (!vect) vectInit();
    vectHop(false, true);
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
    if (abl.detached < ablSplit) {
      ablDetach(abl.detached++);
      // the phase's end-state: every part has left the root — snapshot it so a
      // later jump to the sleeper / deployment scenes lands on a processed state
      if (abl.detached >= ablSplit) snapSave('iii-abl');
      return;
    }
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
const midiUnrouted = new Set();
function midiHandler(id) {
  return (e) => {
    // perform mode: all navigation is MIDI — a note-on advances the album
    if (uiMode === 'perform') {
      const st = e.data[0];
      if ((st & 0xf0) === 0x90 && (e.data[2] || 0) > 0) goto(ORDER.indexOf(movement) + 1);
      return;
    }
    let routed = false;
    if (id === midiPortId) { onMidi(e); routed = true; }
    if (id === camJit.dev) { onJitTrigger(e); routed = true; }
    if (id === camJit.ccDev) { onJitCc(e); routed = true; }
    // a message on a port no role claims means a device picker lost its id (the
    // device re-enumerated): say so once per port instead of failing silently
    if (!routed && !midiUnrouted.has(id)) {
      midiUnrouted.add(id);
      rslog('midi', 'message arrived on a port with no role assigned — pick it in a device picker:', id);
    }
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
  camTween = null; // the jump is the point: cancel any running view tween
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
  // a CC bound to a control APPLIES to it first, whatever the learn state: once
  // mapped, the controller's CC is that control's signal (trigger on 0 or 127,
  // toggle by value) — letting a learn session swallow it made mapped buttons
  // dead and re-bound the learn button instead
  const boundFirst = Object.keys(CCMAP).find((k) => k !== '__learn' && ccGet(k) === cc);
  if (boundFirst) { applyCC(boundFirst, e.data[2] || 0); return; }
  // the learn button's own binding toggles learn mode from the controller
  if (CCMAP.__learn && CCMAP.__learn.cc === cc && !armedId && !learnMode) { toggleLearn(); return; }
  // an armed control takes the next CC; with learn mode on and nothing armed the
  // next CC binds the learn button itself
  if (armedId) {
    if (!CCMAP[armedId]) { armedId = null; syncChips(); syncLearnBtns(); return; }
    ccSet(armedId, cc);
    sendCC(armedId);
    armedId = null; learnMode = false;
    syncChips(); syncLearnBtns(); persist();
    rslog('cc learn', 'bound', 'cc=', cc);
    return;
  }
  if (learnMode) {
    CCMAP.__learn = CCMAP.__learn || { el: null, chip: null, cc: null };
    CCMAP.__learn.cc = cc;
    learnMode = false;
    syncLearnBtns(); persist();
    rslog('cc learn', 'learn-button bound', 'cc=', cc);
    return;
  }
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
    on: camCtl.on, type: camCtl.type, speed: camCtl.speed, lens: camCtl.lens, frame: camCtl.frame,
  }; // the MIDI config (devices, channel, ranges, CCs) is GLOBAL: presets never
    // carry it, so recalling a scene preset can never re-bind the controllers
}
function camApplyPreset(name) {
  const p = camPresets[name];
  if (!p) return;
  // mode params switch immediately, but the VIEW must not snap: a type change goes
  // through the seamless type switch (anchor / absolute view carry-over) and the
  // lens tweens — so recalling a per-scene preset on scene change eases
  const typeChanged = !!p.type && p.type !== camCtl.type;
  camCtl.on = !!p.on;
  if (p.type) camCtl.type = p.type;
  camCtl.speed = p.speed;
  if (p.frame) camCtl.frame = p.frame; // the framing mode switch eases via the envelope + spring
  if (typeof p.lens === 'number' && p.lens !== camCtl.lens) camTweenTo({ lens: p.lens }, 0.6);
  if (typeChanged) camTypeSwitch();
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
  set('ccamframe', camCtl.frame);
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
      // the device re-enumerated with a fresh id (re-plug): follow it by its saved
      // name so the rotation role — and with it the scene triggers — never go
      // silently dead
      const byName = live.find((p) => p.name && p.name === midiName);
      if (byName) midiPortId = byName.id;
    }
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
    const fillJit = (id, cur, name) => {
      const el = document.getElementById(id);
      if (!el) return;
      // same name-follow as the rotation device: a re-plug must not silently kill
      // the jitter trigger / controller roles
      if (cur && !live.some((p) => p.id === cur) && name) {
        const byName = live.find((p) => p.name && p.name === name);
        if (byName) {
          cur = byName.id;
          // write the followed id back to the role variable: rewireMidi matches
          // roles by id, so following by name for the dropdown alone would leave
          // the role pointing at the stale id (controller dead after reload)
          if (el.id === 'jdev') camJit.dev = cur;
          else if (el.id === 'jccdev') camJit.ccDev = cur;
        }
      }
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
    fillJit('jdev', camJit.dev, camJit.devName);
    fillJit('jccdev', camJit.ccDev, camJit.ccDevName);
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
  { key: 'iii-iv', label: 'iii → iv · deployment', indent: 1, anim: { mode: 'off', speed: 0, amount: 0 }, build: (sd) => fit3(treeIII(sd), CAM_III, W, H, 60), build3: () => depSegs() },
  // IV · deployment / degradation
  // the deployment STATE: the settled end frame of the iii→iv transition — the same
  // grid fully faded in, the sleeper coloured in the middle (depSegs at t=1)
  { key: 'iv', label: 'iv · deployment', anim: { mode: 'off', speed: 0, amount: 0 }, build: (sd) => fit3(treeIII(sd), CAM_III, W, H, 60), build3: () => depSegs() },
  { key: 'iv-conf', label: 'vectorial confabulation', indent: 1, anim: { mode: 'off', speed: 0, amount: 0 }, build: (sd) => fit3(treeIII(sd), CAM_III, W, H, 60), build3: () => vectSegs() },
  { key: 'iv-col', label: 'model collapse', indent: 1, anim: { mode: 'off', speed: 0, amount: 0 }, build: (sd) => fit3(treeIII(sd), CAM_III, W, H, 60), build3: () => vectSegs() },
  { key: 'iv-col-v', label: 'iv-col → v', anim: { mode: 'off', speed: 0, amount: 0 }, build: (sd) => cvSegs(), build3: () => cvSegs() },
  // V · termination
  // V · termination: the settled tree as residual structure plus the final modes
  // (cascades / tags / engram); provisional scenes, see the v/vi engine block
  { key: 'v', label: 'v · termination', anim: { mode: 'xyz', speed: 30, amount: 15 }, build: (sd) => fit3(treeIII(sd), CAM_III, W, H, 60), build3: () => terSegs('base') },
  { key: 'v-tag', label: 'synaptic tagging', indent: 1, anim: { mode: 'xyz', speed: 30, amount: 15 }, build: (sd) => fit3(treeIII(sd), CAM_III, W, H, 60), build3: () => terSegs('tag') },
  { key: 'v-av', label: 'neuronal avalanche', indent: 1, anim: { mode: 'xyz', speed: 30, amount: 15 }, build: (sd) => fit3(treeIII(sd), CAM_III, W, H, 60), build3: () => terSegs('av') },
  { key: 'v-eng', label: 'criticality engram', indent: 1, anim: { mode: 'xyz', speed: 30, amount: 15 }, build: (sd) => fit3(treeIII(sd), CAM_III, W, H, 60), build3: () => terSegs('eng') },
  // VI · epoch / apophasis
  { key: 'vi', label: 'vi · epoch', anim: { mode: 'off', speed: 0, amount: 0 }, build: (sd) => fit3(treeFreeII(sd), treePose(), W, H, 60), build3: () => epSegs('soup') },
  { key: 'vi-soup', label: 'model soup', indent: 1, anim: { mode: 'off', speed: 0, amount: 0 }, build: (sd) => fit3(treeFreeII(sd), treePose(), W, H, 60), build3: () => epSegs('soup') },
  { key: 'vi-ckpt', label: 'orphaned checkpoint', indent: 1, anim: { mode: 'off', speed: 0, amount: 0 }, build: (sd) => fit3(treeFreeII(sd), treePose(), W, H, 60), build3: () => epSegs('ckpt') },
  { key: 'vi-ign', label: 'global ignition', indent: 1, anim: { mode: 'off', speed: 0, amount: 0 }, build: (sd) => fit3(treeFreeII(sd), treePose(), W, H, 60), build3: () => epSegs('ign') },
  { key: 'vi-ent', label: 'maximum entropy', indent: 1, anim: { mode: 'off', speed: 0, amount: 0 }, build: (sd) => hatch(sd, HATCH_INIT) },
  { key: 'vi-apo', label: 'apophasis', indent: 1, anim: { mode: 'off', speed: 0, amount: 0 }, build: (sd) => fit3(treeIII(sd), CAM_III, W, H, 60), build3: () => epSegs('apo') },
  { key: 'vi-omega', label: 'omega point', indent: 1, anim: { mode: 'off', speed: 0, amount: 0 }, build: (sd) => fit3(treeFreeII(sd), treePose(), W, H, 60), build3: () => epSegs('omega') },
  { key: 'vi-rep', label: 'expect experiment (reprise)', indent: 1, anim: { mode: 'off', speed: 0, amount: 0 }, build: (sd) => hatch(sd, HATCH_INIT) },
];

const ORDER = ENTRIES.map((e) => e.key);
const MOVEMENTS = Object.fromEntries(ENTRIES.map((e) => [e.key, e]));
// the i family shares one lattice, so any pair can be joined by the per-element
// rotation tween (and backwards, without the resampling journey)
const HATCH_KEYS = new Set(['i', 'i-expect', 'i-wrong']);
// the engine scenes from iii on: each continues the previous one's copy, so a
// navigation between any two of them is a continuation cut (hand-off blend),
// never a journey morph between pre-projected lists
const ENGINE_CONT = new Set(['ii-iii', 'iii', 'iii-abl', 'iii-slp', 'iii-iv', 'iv', 'iv-conf', 'iv-col', 'iv-col-v', 'v', 'v-tag', 'v-av', 'v-eng']);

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
    if (st.kind === 'fade') {
      // diverged topologies crossfade instead of lerping position by position:
      // index-paired lerps between a mutated live tree and the canonical tree make
      // every segment sweep across the canvas (the "spin like hell" scatter)
      const e = seq.t * seq.t * (3 - 2 * seq.t);
      return _logList('fade', st.a.map((p) => ({ a: p.a, b: p.b, dash: p.dash, alpha: 1 - e }))
        .concat(st.b.map((p) => ({ a: p.a, b: p.b, dash: p.dash, alpha: e }))));
    }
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
  // the seed is accepted through the balance guarantee: an unbalanced seed (a
  // primary born dead or shallow) is resampled deterministically before anything
  // is built from it, so every scene starts from a balanced tree
  const wantSeed = sd >>> 0;
  sd = treeSeedGuarantee(wantSeed);
  seed = sd;
  foldLive = false; // a regen replaces any in-flight live fold
  // a regen replaces the tree: the saved fold model is stale until the next fold
  if (movement === 'ii-int' || movement === 'ii-poly' || movement === 'ii-iii') delete snapshots['ii-iii'];
  animT0 = millis() / 1000; // regenerated field starts its ambient animation here
  rotAngles[0] = rotAngles[1] = rotAngles[2] = 0; // a regenerated tree starts unrotated
  rotVel[0] = rotVel[1] = rotVel[2] = 0;
  rotVoice[0] = rotVoice[1] = rotVoice[2] = false;
  rotCtl.which = -1;
  hatchReset(); // the hatch field starts pristine: no triggered voices, no held angle
  // as-is leave-save: whenever the scene is replaced (journey / fade regen), the
  // current model is saved as this step's end state first, so the next scene's
  // clay is exactly what was on screen at the cut
  if (movement === 'iv-col-v' && cv) snapSave('iv-col-v');
  cv = null;
  cvFresh = true;
  abl = null; // the abl scene is rebuilt from the current view on every entry
  slp = null; // the slp scene copies the abl state on every entry
  dep = null; // the deployment grid is rebuilt from the slp state on every entry
  vect = null; // the confabulation scene rebuilds its tree on every entry
  canonIII = treeIIIWorld(seed); // the fit envelope's release target for iii
  const m = MOVEMENTS[movement];
  rslog('regen', 'seed=', sd, 'movement=', movement, 'rest=', !!rest);
  logPush('event', 'seed ' + sd + (sd !== wantSeed ? ' (guaranteed)' : ''));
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
    if (p.dot) { body += `<circle cx="${p.dot[0].toFixed(1)}" cy="${p.dot[1].toFixed(1)}" r="2.5" fill="${artInk}"/>`; return; }
    body += `<line x1="${p.a[0].toFixed(1)}" y1="${p.a[1].toFixed(1)}" x2="${p.b[0].toFixed(1)}" y2="${p.b[1].toFixed(1)}" stroke="${artInk}" stroke-width="1"${p.dash ? ' stroke-dasharray="4 6"' : ''}/>`;
  });
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" data-seed="${seed}" data-movement="${movement}"><!-- residual stream · ${MOVEMENTS[movement].label} · seed ${seed} -->\n<rect width="${W}" height="${H}" fill="${artBg}"/>\n${body}\n</svg>`;
  const blob = new Blob([svg], { type: 'image/svg+xml' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${movement}-seed-${seed}.svg`;
  a.click();
  URL.revokeObjectURL(a.href);
}

// ---- ui modes: play (default) / edit / perform, plus the config overlay ----
// play: the canvas alone; hovering the screen edges reveals the navigation and
// the mode cluster. edit: the live-controls dock (bottom in portrait, right in
// landscape). perform: everything hidden, canvas fullscreen, navigation by MIDI
// only; ESC leaves. The config overlay opens over play/edit from the mode
// cluster or the camera group's button.
let uiMode = 'play';
let cfgOpen = false;
let autoPlay = false;
let autoAcc = 0;
let learnMode = false;
let armedId = null;

function setMode(m) {
  uiMode = m;
  document.body.classList.toggle('edit', m === 'edit');
  document.body.classList.toggle('perform', m === 'perform');
  syncTransUI();
  layout();
  rslog('mode', m);
}
function setCfg(open) {
  cfgOpen = open;
  document.getElementById('cfg').style.display = open ? 'flex' : 'none';
  document.body.classList.toggle('cfg', open);
}
function syncLearnBtns() {
  ['btnlearn', 'btnlearn2'].forEach((id) => {
    const b = document.getElementById(id);
    if (!b) return;
    b.classList.toggle('learnon', learnMode || !!armedId);
    const cc = CCMAP.__learn && CCMAP.__learn.cc;
    b.classList.toggle('set', cc != null);
    b.title = cc != null
      ? 'midi learn · cc ' + cc + ' bound — right-click to clear'
      : "midi learn: arm a control, then send a CC — right-click to clear this button's own mapping";
  });
  // learn mode on: the mappings and the per-control learn buttons appear
  document.body.classList.toggle('learn', learnMode);
}
function toggleLearn() {
  learnMode = !learnMode;
  armedId = null;
  syncChips();
  syncLearnBtns();
}

function goto(idx) {
  navigate(ORDER[(idx + ORDER.length) % ORDER.length]);
}

// ---- per-scene control state ----
// every control in the dock tagged .scctl carries the scene it belongs to: on a
// scene change the outgoing scene's values are stored and the incoming scene's
// are restored (dispatching the events, so the existing handlers apply them).
// .cconly controls are CC-learnable but their state lives elsewhere (the camera
// preset assignment is per scene already); the line-width slider and the session
// row are global and never saved per scene.
const sceneState = {};

function sceneControls() {
  return Array.from(document.querySelectorAll('#dock .scctl'));
}
function visible(el) { return !!el.offsetParent; }

function saveSceneState(key) {
  if (uiMode !== 'edit') return; // the dock is hidden: the stored state stands
  const bag = (sceneState[key] = sceneState[key] || {});
  sceneControls().forEach((el) => {
    if (!visible(el)) return;
    bag[el.id] = el.type === 'checkbox' ? (el.checked ? 1 : 0) : el.value;
  });
}

function loadSceneState(key) {
  const bag = sceneState[key];
  if (!bag) return;
  sceneControls().forEach((el) => {
    const v = bag[el.id];
    if (v == null) return;
    if (el.type === 'checkbox') { el.checked = !!v; el.dispatchEvent(new Event('change')); }
    else if (el.value !== String(v)) { el.value = v; el.dispatchEvent(new Event('input')); }
  });
}

// ---- CC learn: every control on the current scene is learnable ----
// a chip next to each control arms it; the next CC from the controller device
// binds to it (ranges scale 0-127 across their span, selects pick an option,
// toggles/buttons fire above 64). The learn button itself is learnable too: its
// CC toggles learn mode from the controller. On a scene change every bound
// control's current value is SENT BACK to the controller, so a controller using
// this information never jumps its own faders.
const CCMAP = {};
// learn parameters are LOCAL: a scene control's binding belongs to that scene
// (the same CC can mean different things in different scenes), while the global
// controls keep one binding everywhere. Device config stays global either way.
const GLOBAL_CC_KEYS = new Set(['prev', 'next', 'autoplay', 'movement', 'lw', 'ttlf', 'subf', 'logf', 'm-edit']);
const sceneCC = {}; // movement key -> { control id: cc }

function ccGet(id) {
  if (GLOBAL_CC_KEYS.has(id)) return CCMAP[id] ? CCMAP[id].cc : null;
  const bag = sceneCC[movement];
  return bag && bag[id] != null ? bag[id] : null;
}
function ccSet(id, cc) {
  if (GLOBAL_CC_KEYS.has(id)) { if (CCMAP[id]) CCMAP[id].cc = cc; return; }
  const bag = (sceneCC[movement] = sceneCC[movement] || {});
  if (cc == null) delete bag[id];
  else bag[id] = cc;
}

function ccEl(id) { return CCMAP[id] ? CCMAP[id].el : null; }

function syncChips() {
  Object.keys(CCMAP).forEach((id) => {
    const chip = CCMAP[id].chip;
    if (!chip) return;
    const cc = ccGet(id);
    chip.classList.toggle('armed', id === armedId);
    chip.classList.toggle('set', cc != null);
    // the mapping when one is bound, the learn button when it is not
    chip.textContent = cc != null ? String(cc) : 'learn';
    chip.title = cc != null
      ? 'CC ' + cc + ' — click to clear the mapping'
      : 'learn: click, then send a CC from the controller';
  });
}

function ccNorm(id) {
  const el = CCMAP[id].el;
  if (!el || !visible(el)) return null;
  if (el.dataset.momentary != null) return null; // momentary: nothing to send back
  if (el.type === 'range') {
    const min = +el.min, max = +el.max;
    return Math.round(((+el.value - min) / ((max - min) || 1)) * 127);
  }
  if (el.type === 'checkbox' || el.classList.contains('camtoggle')) return el.checked || el.classList.contains('on') ? 127 : 0;
  if (el.tagName === 'BUTTON') return null; // momentary: nothing to send back
  if (el.tagName === 'SELECT') return Math.round((el.selectedIndex / Math.max(1, el.options.length - 1)) * 127);
  return null;
}

function applyCC(id, cc) {
  const el = CCMAP[id] && CCMAP[id].el;
  if (!el) return;
  // momentary buttons (collapse Z/Y/X, edit, …) press on ANY value: a
  // toggle-style controller sending 0 or 127 fires them either way, like next/prev
  if (el.dataset.momentary != null) { el.click(); return; }
  if (el.type === 'range') {
    const min = +el.min, max = +el.max;
    el.value = String(min + (cc / 127) * ((max - min) || 1));
    el.dispatchEvent(new Event('input'));
  } else if (el.type === 'checkbox') {
    el.checked = cc > 63;
    el.dispatchEvent(new Event('change'));
  } else if (el.classList.contains('camtoggle')) {
    // toggles: above 64 switches on, below switches off (controllers sending
    // 0/127 pairs drive them like real faders)
    if (cc > 63) { if (!el.classList.contains('on')) el.click(); }
    else if (el.classList.contains('on')) el.click();
  } else if (el.tagName === 'BUTTON') {
    // momentary buttons (prev / next / auto-play) trigger on ANY value: a
    // toggle-style controller sending 0 or 127 presses them either way
    el.click();
  } else if (el.tagName === 'SELECT') {
    const i = Math.round((cc / 127) * (el.options.length - 1));
    if (i !== el.selectedIndex) { el.selectedIndex = i; el.dispatchEvent(new Event('change')); }
  }
}

function sendCC(id) {
  const port = midiJitCcPort;
  const cc = ccGet(id);
  if (!port || cc == null) return;
  const v = ccNorm(id);
  if (v == null) return;
  port.send([0xb0, cc & 0x7f, v & 0x7f]);
}

function sendCCBack() {
  Object.keys(CCMAP).forEach(sendCC);
}

function initCCChips() {
  // dock scene controls + the navigation cluster (prev / next / auto-play / scene
  // dropdown are learnable too — momentary buttons fire above 64, the dropdown
  // picks an option across 0-127)
  const els = Array.from(document.querySelectorAll('#dock .scctl, #dock .cconly, #edge-nav .cluster button, #edge-nav .cluster select, #colgrp button, #edge-mode .cluster button:not(#btnlearn)'));
  els.forEach((el) => {
    const host = el.closest('label') || el;
    const chip = document.createElement('button');
    chip.className = 'ccchip';
    chip.textContent = 'learn';
    chip.title = 'learn: click, then send a CC from the controller';
    const clearChip = () => { ccSet(el.id, null); syncChips(); persist(); };
    chip.onclick = () => {
      const id = el.id;
      if (!CCMAP[id]) return;
      if (ccGet(id) != null) clearChip();
      else armedId = id; // learn mode stays on: the next CC binds this control
      syncChips(); syncLearnBtns();
    };
    chip.oncontextmenu = (e) => { e.preventDefault(); clearChip(); };
    host.after(chip);
    CCMAP[el.id] = { el, chip, cc: null };
  });
}

// keep the control frame exactly as wide as the square canvas. p5 writes inline
// width/height on the canvas, so set them (with priority) to a square that fits
// the viewport, and size the frame to the same square.
function layout() {
  // the square fills the stage; in edit mode the dock pads the stage so the
  // square never sits under the controls (the dock's own height varies per scene)
  const stage = document.getElementById('stage');
  const dock = document.getElementById('dock');
  if (!stage || !dock) return;
  const landscape = window.innerWidth >= window.innerHeight;
  stage.style.padding = uiMode === 'edit'
    ? (landscape ? '0 320px 0 0' : '0 0 ' + dock.offsetHeight + 'px 0')
    : '0';
  // the square fills the padded content box (never under the dock)
  const cs = getComputedStyle(stage);
  const cw = stage.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
  const ch = stage.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
  const S = Math.max(200, Math.min(cw, ch));
  const host = document.getElementById('canvas-host');
  host.style.width = S + 'px';
  host.style.height = S + 'px';
}

// boot diagnostics: a black page with a live console means the canvas never became
// visible (lost size, never drawn, or a compositing failure); report the numbers
function bootCheck() {
  const host = document.getElementById('canvas-host');
  const c = document.querySelector('canvas');
  const hb = host ? host.getBoundingClientRect() : null;
  const cb = c ? c.getBoundingClientRect() : null;
  let alphaMax = -1;
  try {
    const g = c.getContext('2d');
    for (const [fx, fy] of [[0.5, 0.5], [0.2, 0.2], [0.8, 0.8], [0.5, 0.15]]) {
      const d = g.getImageData(Math.floor(c.width * fx), Math.floor(c.height * fy), 1, 1).data;
      alphaMax = Math.max(alphaMax, d[3]);
    }
  } catch (e) { alphaMax = -1; }
  rslog('boot host=' + (hb ? Math.round(hb.width) : '?') +
    ' canvas=' + (cb ? Math.round(cb.width) + 'x' + Math.round(cb.height) : '?') +
    ' bitmap=' + (c ? c.width + 'x' + c.height : '?') +
    ' dpr=' + window.devicePixelRatio + ' pd=' + pixelDensity() + ' alpha=' + alphaMax);
  const w = document.getElementById('bootwarn');
  if (!w) return;
  const bad = !cb || cb.width < 50 || alphaMax <= 0;
  w.hidden = !bad;
  if (bad) w.textContent = 'canvas not visible: host=' + (hb ? Math.round(hb.width) + 'x' + Math.round(hb.height) : '?') +
    ' canvas=' + (cb ? Math.round(cb.width) + 'x' + Math.round(cb.height) : '?') +
    ' bitmap=' + (c ? c.width + 'x' + c.height : '?') +
    ' dpr=' + window.devicePixelRatio + ' pd=' + pixelDensity() + ' alpha=' + alphaMax +
    '\ntry ?dpr=1 in the URL, or hard-reload to clear a cached style.css/sketch.js';
}

function setup() {
  const c = createCanvas(W, W); // square window in the square 1000x1000 art space
  c.parent(document.getElementById('canvas-host'));
  // bound the bitmap size (a HiDPI 3x bitmap is 9000x9000 px = ~300MB of VRAM on
  // some drivers, which shows up as a black-but-alive canvas); ?dpr=N overrides
  const qpDpr = parseInt(new URLSearchParams(location.search).get('dpr'), 10);
  pixelDensity(qpDpr > 0 ? qpDpr : Math.max(1, Math.min(2, Math.floor(window.devicePixelRatio || 1))));
  stroke(artInk); strokeWeight(1); noFill();
  const sel = document.getElementById('movement');
  // terminal menu: sections in [ brackets ], tracks as indented < name >,
  // transitions as grey divider lines (---- a -> b ----)
  ENTRIES.forEach((e) => {
    const o = document.createElement('option');
    o.value = e.key;
    if (e.grey || e.label.includes('→')) {
      const t = e.label.split(' · ')[0].replace('→', '->');
      o.textContent = '---- ' + t + ' ----';
      o.style.color = '#5a655a';
    } else if (e.indent) {
      o.textContent = '        < ' + e.label + ' >';
    } else {
      o.textContent = '[ ' + e.label.replace(' · ', ' - ') + ' ]';
    }
    sel.appendChild(o);
  });
  sel.value = movement;
  sel.onchange = () => navigate(sel.value);
  const pal = document.getElementById('pal');
  pal.onchange = () => { applyPalette(pal.value); persist(); };
  applyPalette(pal.value || 'mono');
  ['cvth', 'cvdr', 'cvcu', 'cvedge'].forEach((id) => {
    document.getElementById(id).onchange = () => {
      cvCtl.gone = (+document.getElementById('cvth').value) / 100;
      cvCtl.drift = +document.getElementById('cvdr').value;
      cvCtl.cube = (+document.getElementById('cvcu').value) / 10;
      cvCtl.edge = (+document.getElementById('cvedge').value) / 100;
      if (cv) {
        if (cv.phase === 1 && !cv.done) cvTargets();
        if (cv.done) cv.edgeRuns = null; // re-suggest the cube at the new share
      }
      persist();
    };
  });
  document.getElementById('prev').onclick = () => goto(ORDER.indexOf(movement) - 1);
  document.getElementById('next').onclick = () => goto(ORDER.indexOf(movement) + 1);
  document.getElementById('regen').onclick = () => regen(Math.floor(Math.random() * 1e9));
  document.getElementById('apply').onclick = () => regen(parseInt(document.getElementById('seed').value, 10) || 0);
  document.getElementById('save').onclick = saveSVG;
  document.getElementById('savejson').onclick = saveConfig;
  document.getElementById('loadjson').onclick = () => document.getElementById('jsonfile').click();
  // manual end-state save: the scene the story would otherwise have to replay the
  // triggers for (abl / slp / deployment); other scenes have nothing to save here
  document.getElementById('snapbtn').onclick = () => {
    const key = SNAP_KEY[movement];
    if (!key || !snapSave(key)) rslog('save state: no scene state here');
  };
  document.getElementById('jsonfile').onchange = (e) => {
    const f = e.target.files && e.target.files[0];
    if (!f) return;
    const rd = new FileReader();
    rd.onload = () => { try { applyConfig(JSON.parse(rd.result)); } catch (err) { /* bad file */ } };
    rd.readAsText(f);
    e.target.value = '';
  };
  // ---- ui modes: edge clusters, dock, perform, config overlay ----
  const med = document.getElementById('m-edit');
  if (med) med.onclick = () => setMode(uiMode === 'edit' ? 'play' : 'edit');
  const mcg = document.getElementById('m-cfg');
  if (mcg) mcg.onclick = () => setCfg(!cfgOpen);
  const mpr = document.getElementById('m-perf');
  if (mpr) mpr.onclick = () => setMode('perform');
  ['btnlearn', 'btnlearn2'].forEach((id) => {
    const b = document.getElementById(id);
    if (!b) return;
    b.onclick = toggleLearn;
    b.oncontextmenu = (e) => {
      e.preventDefault();
      if (CCMAP.__learn) CCMAP.__learn.cc = null;
      syncLearnBtns();
      persist();
      rslog('cc learn', 'learn-button mapping cleared');
    };
  });
  const cclear = document.getElementById('ccclear');
  if (cclear) cclear.onclick = () => {
    Object.keys(CCMAP).forEach((k) => { if (k !== '__learn') CCMAP[k].cc = null; });
    Object.keys(sceneCC).forEach((k) => { sceneCC[k] = {}; });
    armedId = null;
    syncChips();
    syncLearnBtns();
    persist();
    rslog('cc learn', 'all mappings cleared');
  };
  const apb = document.getElementById('autoplay');
  if (apb) apb.onclick = () => {
    autoPlay = !autoPlay;
    autoAcc = 0;
    apb.textContent = autoPlay ? '❚❙' : '▶';
    apb.classList.toggle('on', autoPlay);
  };
  window.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (uiMode === 'perform') setMode('play');
    else if (cfgOpen) setCfg(false);
  });
  // save as default: download the whole config as default.json — drop it next to
  // index.html and it loads as the startup default (the local autosave still wins)
  const sdef = document.getElementById('savedef');
  if (sdef) sdef.onclick = () => {
    const blob = new Blob([JSON.stringify(currentConfig(), null, 1)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'default.json';
    a.click();
    URL.revokeObjectURL(a.href);
  };
  // dev / debug overlays
  const cdv = document.getElementById('cfgdev');
  const cdb = document.getElementById('cfgdbg');
  if (cdv) cdv.onchange = () => { document.getElementById('devlog').style.display = cdv.checked ? 'block' : 'none'; persist(); };
  if (cdb) cdb.onchange = () => { document.getElementById('dbgovl').style.display = cdb.checked ? 'block' : 'none'; persist(); };
  setInterval(() => {
    const dl = document.getElementById('devlog');
    if (dl && dl.style.display !== 'none') {
      const buf = window.__rslog || [];
      dl.textContent = buf.slice(-14).join('\n');
    }
    const dg = document.getElementById('dbgovl');
    if (dg && dg.style.display !== 'none') {
      const d = window.AlignmentTree.camDbg;
      dg.textContent = [
        movement + ' · ' + uiMode,
        'fps ' + Math.round(frameRate()),
        'cam ' + (camCtl.on ? 'on' : 'off') + ' ' + camCtl.frame + ' ' + camCtl.type,
        's ' + d.s.toFixed(2) + ' cx ' + Math.round(d.cx) + ' cy ' + Math.round(d.cy) + ' dist ' + Math.round(d.dist),
      ].join('\n');
    }
  }, 400);
  initCCChips();
  // canvas text does not trigger @font-face loads: pull the display face in up front
  if (document.fonts && document.fonts.load) { document.fonts.load('128px VT323'); document.fonts.load('20px Tamzen'); }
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
  // the i family's rotation envelope: one note turns the whole field, a chord
  // waves it out from the centre (the wave slider is the front's outward speed)
  const hs = document.getElementById('hrotspd');
  if (hs) hs.oninput = () => { hatchCtl.speed = +hs.value; persist(); };
  [['hratk', 'attack'], ['hrdec', 'decay'], ['hrsus', 'sustain'], ['hrrel', 'release'], ['hrwav', 'wave']].forEach(([id, key]) => {
    const el = document.getElementById(id);
    if (el) el.oninput = () => { hatchCtl[key] = +el.value; persist(); };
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
  // confabulation parameters: size / forks apply on the next rewrite, orientation,
  // palette and grid size apply live
  const vs = document.getElementById('vsize');
  if (vs) vs.oninput = () => { vectCtl.size = +vs.value; persist(); };
  const vf = document.getElementById('vforks');
  if (vf) vf.oninput = () => { vectCtl.forks = +vf.value; persist(); };
  const vb = document.getElementById('vbuild');
  if (vb) vb.oninput = () => { vectCtl.build = +vb.value; persist(); };
  const vg = document.getElementById('vgrid');
  if (vg) vg.oninput = () => {
    vectCtl.grid = +vg.value;
    // a new lattice size invalidates the colonisation map: start over on it,
    // and the dep grid clay goes with it (documented rebuild operation)
    if (vect) { vect.cells = gridLattice(vectCtl.grid); vect.N = vectCtl.grid; vect.clayDep = false; vect.ghostShape = null; vectReset(); }
    persist();
  };
  const vo = document.getElementById('vorient');
  if (vo) vo.onchange = () => {
    vectCtl.orient = vo.value;
    if (vect && vect.raw) vect.tree = vectOrient(vect.raw, vectCtl.orient);
    persist();
  };
  const vp = document.getElementById('vpalette');
  if (vp) vp.onchange = () => { vectCtl.palette = vp.value; persist(); };
  // model collapse buttons: fold one axis layer per press (X folds all at once)
  ['x', 'y', 'z'].forEach((a) => {
    const b = document.getElementById('col' + a);
    if (b) b.onclick = () => { collapseAxis(a); syncColUI(); };
  });
  // provisional termination / epoch parameters
  const vr = document.getElementById('vrate');
  if (vr) vr.oninput = () => { terCtl.rate = +vr.value; persist(); };
  const vc = document.getElementById('vicopies');
  if (vc) vc.oninput = () => {
    viCtl.copies = +vc.value;
    if (ep && ep.mode === 'soup') epInit('soup');
    persist();
  };
  midiSetup();
  const camSync = () => { applyCamFromDOM(); persist(); };
  let lastCamType = camCtl.type;
  const camTypeChanged = () => {
    applyCamFromDOM();
    camTypeSwitch();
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
  const cf = document.getElementById('ccamframe');
  if (cf) { cf.onchange = camSync; cf.oninput = camSync; }
  ['ccamspeed', 'ccamlens'].forEach((id) => { const el = document.getElementById(id); if (el) { el.onchange = camSync; el.oninput = camSync; } });
  // the camera config overlay: open / close (semi-transparent, so the cam stays
  // visible while configuring)
  const copen = document.getElementById('camopen');
  if (copen) copen.onclick = () => { setCfg(true); syncCamUI(); };
  const cclose = document.getElementById('cfgclose');
  if (cclose) cclose.onclick = () => setCfg(false);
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
  if (jdev) jdev.onchange = () => {
    camJit.dev = jdev.value;
    const o = jdev.options[jdev.selectedIndex];
    const txt = o ? o.textContent : '';
    if (txt && !txt.endsWith(' (unavailable)')) camJit.devName = txt;
    attachJitMidi(midiLive); persist();
  };
  const jccdev = document.getElementById('jccdev');
  if (jccdev) jccdev.onchange = () => {
    camJit.ccDev = jccdev.value;
    const o = jccdev.options[jccdev.selectedIndex];
    const txt = o ? o.textContent : '';
    if (txt && !txt.endsWith(' (unavailable)')) camJit.ccDevName = txt;
    attachJitMidi(midiLive); persist();
  };
  const jchan = document.getElementById('jchan');
  if (jchan) jchan.onchange = () => { camJit.chan = +jchan.value; persist(); };
  // global line width: a dedicated control present on every page; drawList uses it
  // as the default stroke width, so it reaches the tree, transitions and i family
  // too (not just the settled movements with the ink row).
  const lwIn = document.getElementById('lw');
  if (lwIn) {
    const lwSync = () => { globalLW = +lwIn.value; const lv = document.getElementById('lwval'); if (lv) lv.textContent = globalLW.toFixed(2); persistSoon(); };
    lwIn.oninput = lwSync; lwIn.onchange = lwSync;
  }
  // the scene-title faders + the HUD log fader: global like lw, each with its own CC
  const ttlfIn = document.getElementById('ttlf');
  if (ttlfIn) {
    const ttSync = () => { titleFade = +ttlfIn.value / 100; const lv = document.getElementById('ttlfval'); if (lv) lv.textContent = titleFade.toFixed(2); persistSoon(); };
    ttlfIn.oninput = ttSync; ttlfIn.onchange = ttSync;
  }
  const subfIn = document.getElementById('subf');
  if (subfIn) {
    const sfSync = () => { subFade = +subfIn.value / 100; const lv = document.getElementById('subfval'); if (lv) lv.textContent = subFade.toFixed(2); persistSoon(); };
    subfIn.oninput = sfSync; subfIn.onchange = sfSync;
  }
  const logfIn = document.getElementById('logf');
  if (logfIn) {
    const lfSync = () => { logFade = +logfIn.value / 100; const lv = document.getElementById('logfval'); if (lv) lv.textContent = logFade.toFixed(2); persistSoon(); };
    logfIn.oninput = lfSync; logfIn.onchange = lfSync;
  }
  // manual orbit: dragging on the canvas rotates the camera, Blender-style
  const cvEl = document.querySelector('#canvas-host canvas');
  if (cvEl) {
    // manual camera gestures: left drag orbits, middle drag pans
    cvEl.addEventListener('pointerdown', (e) => {
      if (!(camCtl.on && camCtl.type === 'manual')) return;
      camTween = null; // a manual gesture takes over from any running view tween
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
      camTween = null; // a manual gesture takes over from any running view tween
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
  ['tspeed', 'tsize', 'tmult', 'tpar', 'tcomplex', 'tcollapse', 'tgrow', 'tpalette', 'tdash', 'tpn', 'tacc', 'tacclw'].forEach((id) => {
    const el = document.getElementById(id);
    if (el) { el.onchange = treeSync; el.oninput = treeSync; }
  });
  const restored = restore();
  // default.json placed next to index.html loads as the startup default; the
  // local autosave, when present, still wins over it
  fetch('default.json').then((r) => (r.ok ? r.json() : null)).then((c) => {
    if (c && !restored) { applyConfig(c); regen(seed, true); }
    layout();
  }).catch(() => {});
  // the square must survive any timing: re-measure on load and for the first
  // seconds of the draw loop (a 0x0 host reads as a black page)
  window.addEventListener('load', () => setTimeout(layout, 100));
  window.addEventListener('orientationchange', () => setTimeout(layout, 150));
  setTimeout(bootCheck, 2500);
  setTimeout(bootCheck, 6000);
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
  const ttEl = document.getElementById('ttlf');
  if (ttEl) { titleFade = +ttEl.value / 100; const tv = document.getElementById('ttlfval'); if (tv) tv.textContent = titleFade.toFixed(2); }
  const subEl = document.getElementById('subf');
  if (subEl) { subFade = +subEl.value / 100; const sv = document.getElementById('subfval'); if (sv) sv.textContent = subFade.toFixed(2); }
  const logEl = document.getElementById('logf');
  if (logEl) { logFade = +logEl.value / 100; const lv = document.getElementById('logfval'); if (lv) lv.textContent = logFade.toFixed(2); }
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
  const fr = document.getElementById('ccamframe');
  if (ty) camCtl.type = ty.value;
  if (sp) camCtl.speed = +sp.value;
  if (ln) camCtl.lens = +ln.value;
  if (fr) camCtl.frame = fr.value;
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
  if (g('tpar')) treeCtl.par = +g('tpar').value;
  if (g('tacc')) treeCtl.accColor = g('tacc').value;
  if (g('tacclw')) treeCtl.accLW = +g('tacclw').value;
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
  if (typeof c.par === 'number' && document.getElementById('tpar')) document.getElementById('tpar').value = c.par;
  if (c.accColor && document.getElementById('tacc')) document.getElementById('tacc').value = c.accColor;
  if (typeof c.accLW === 'number' && document.getElementById('tacclw')) document.getElementById('tacclw').value = c.accLW;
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
    hatch: { speed: hatchCtl.speed, attack: hatchCtl.attack, decay: hatchCtl.decay, sustain: hatchCtl.sustain, release: hatchCtl.release, wave: hatchCtl.wave },
    abl: { split: ablSplit, palette: ablPalette, lw: ablDottedLW },
    vect: { size: vectCtl.size, forks: vectCtl.forks, grid: vectCtl.grid, orient: vectCtl.orient, palette: vectCtl.palette, build: vectCtl.build },
    v: { rate: terCtl.rate },
    vi: { copies: viCtl.copies },
    sceneState,
    title: titleFade,
    subtext: subFade,
    log: logFade,
    cc: Object.fromEntries(Object.keys(CCMAP).filter((k) => GLOBAL_CC_KEYS.has(k)).map((k) => [k, CCMAP[k].cc])),
    sceneCC,
    ui: { dev: !!document.getElementById('cfgdev').checked, dbg: !!document.getElementById('cfgdbg').checked },
    pal: document.body.dataset.pal || 'mono',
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
    cam: { on: camCtl.on, type: camCtl.type, speed: camCtl.speed, lens: camCtl.lens, frame: camCtl.frame, trans: transCam, jit: { dev: camJit.dev, ccDev: camJit.ccDev, devName: camJit.devName, ccDevName: camJit.ccDevName, chan: camJit.chan, ranges: { ...camJit.ranges }, ccs: { ...camJit.ccs } } },
    camPresets,
    camScene,
    snap: snapshots,
    tree: { speed: treeCtl.speed, size: treeCtl.size, mult: treeCtl.mult, complexity: treeCtl.complexity, collapse: treeCtl.collapse, grow: treeCtl.grow, palette: treeCtl.palette, dash: treeCtl.dash, polyN: treeCtl.polyN, par: treeCtl.par, accColor: treeCtl.accColor, accLW: treeCtl.accLW },
  };
}

function persist() {
  try { localStorage.setItem(LS_KEY, JSON.stringify(currentConfig())); } catch (e) { /* private mode */ }
}
// coalesce bursts of input events (slider drags, key repeat, MIDI streams): one
// synchronous serialize+write per 250 ms instead of one per event
let persistT = 0;
function persistSoon() {
  if (persistT) return;
  persistT = setTimeout(() => { persistT = 0; persist(); }, 250);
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

// confabulation parameters: state + DOM in one place, used by both load paths
function applyVectCfg(c) {
  if (!c.vect) return;
  ['size', 'forks', 'grid', 'build'].forEach((k) => { if (typeof c.vect[k] === 'number') vectCtl[k] = c.vect[k]; });
  if (c.vect.orient) vectCtl.orient = c.vect.orient;
  if (c.vect.palette) vectCtl.palette = c.vect.palette;
  const setv = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
  setv('vsize', vectCtl.size); setv('vforks', vectCtl.forks); setv('vgrid', vectCtl.grid);
  setv('vbuild', vectCtl.build);
  setv('vorient', vectCtl.orient); setv('vpalette', vectCtl.palette);
  // a loaded grid size invalidates the colonisation map: start over on the new lattice
  if (vect && vect.N !== vectCtl.grid) { vect.cells = gridLattice(vectCtl.grid); vect.N = vectCtl.grid; vectReset(); }
}

// apply a loaded config object (used by "load json")
// binary chrome palette (global config key `pal`): body[data-pal] swaps the CSS vars
function applyPalette(name) {
  const ok = Object.keys(ART_PALETTES);
  const p = ok.includes(name) ? name : 'mono';
  document.body.dataset.pal = p;
  const pair = ART_PALETTES[p];
  artBg = pair[0]; artInk = pair[1];
  const el = document.getElementById('pal');
  if (el && el.value !== p) el.value = p;
}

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
  if (c.hatch) {
    ['speed', 'attack', 'decay', 'sustain', 'release', 'wave'].forEach((key) => {
      if (typeof c.hatch[key] === 'number') hatchCtl[key] = c.hatch[key];
    });
    const set = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
    set('hrotspd', hatchCtl.speed); set('hratk', hatchCtl.attack); set('hrdec', hatchCtl.decay);
    set('hrsus', hatchCtl.sustain); set('hrrel', hatchCtl.release); set('hrwav', hatchCtl.wave);
  }
  if (c.pal) applyPalette(c.pal);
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
  applyVectCfg(c);
  if (c.v && typeof c.v.rate === 'number') terCtl.rate = c.v.rate;
  if (c.vi && typeof c.vi.copies === 'number') viCtl.copies = c.vi.copies;
  const setve = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
  setve('vrate', terCtl.rate); setve('vicopies', viCtl.copies);
  if (c.sceneState) Object.keys(c.sceneState).forEach((k) => { sceneState[k] = c.sceneState[k]; });
  if (c.cc) Object.keys(c.cc).forEach((k) => { if (CCMAP[k]) CCMAP[k].cc = c.cc[k]; });
  if (c.sceneCC) Object.keys(c.sceneCC).forEach((k) => { sceneCC[k] = c.sceneCC[k]; });
  if (c.ui) {
    const cdv = document.getElementById('cfgdev');
    const cdb = document.getElementById('cfgdbg');
    if (cdv) cdv.checked = !!c.ui.dev;
    if (cdb) cdb.checked = !!c.ui.dbg;
    document.getElementById('devlog').style.display = c.ui.dev ? 'block' : 'none';
    document.getElementById('dbgovl').style.display = c.ui.dbg ? 'block' : 'none';
  }
  syncChips();
  if (c.snap && typeof c.snap === 'object') snapshots = c.snap;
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
  if (typeof c.log === 'number') {
    const lgEl = document.getElementById('logf');
    if (lgEl) { lgEl.value = String(c.log * 100); logFade = c.log; const lv = document.getElementById('logfval'); if (lv) lv.textContent = c.log.toFixed(2); }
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
  if (c.frame) { camCtl.frame = c.frame; const fr = document.getElementById('ccamframe'); if (fr) fr.value = c.frame; }
  if (typeof c.trans === 'boolean') transCam = c.trans;
  if (c.jit) {
    camJit.dev = c.jit.dev || '';
    camJit.ccDev = c.jit.ccDev || '';
    if (c.jit.devName) camJit.devName = c.jit.devName;
    if (c.jit.ccDevName) camJit.ccDevName = c.jit.ccDevName;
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
  if (c.pal) applyPalette(c.pal);
    }
    if (c.hatch) {
      ['speed', 'attack', 'decay', 'sustain', 'release', 'wave'].forEach((key) => {
        if (typeof c.hatch[key] === 'number') hatchCtl[key] = c.hatch[key];
      });
      const set = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
      set('hrotspd', hatchCtl.speed); set('hratk', hatchCtl.attack); set('hrdec', hatchCtl.decay);
      set('hrsus', hatchCtl.sustain); set('hrrel', hatchCtl.release); set('hrwav', hatchCtl.wave);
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
    applyVectCfg(c);
  if (c.v && typeof c.v.rate === 'number') terCtl.rate = c.v.rate;
  if (c.vi && typeof c.vi.copies === 'number') viCtl.copies = c.vi.copies;
  const setve = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
  setve('vrate', terCtl.rate); setve('vicopies', viCtl.copies);
  if (c.sceneState) Object.keys(c.sceneState).forEach((k) => { sceneState[k] = c.sceneState[k]; });
  if (c.cc) Object.keys(c.cc).forEach((k) => { if (CCMAP[k]) CCMAP[k].cc = c.cc[k]; });
  if (c.sceneCC) Object.keys(c.sceneCC).forEach((k) => { sceneCC[k] = c.sceneCC[k]; });
  if (c.ui) {
    const cdv = document.getElementById('cfgdev');
    const cdb = document.getElementById('cfgdbg');
    if (cdv) cdv.checked = !!c.ui.dev;
    if (cdb) cdb.checked = !!c.ui.dbg;
    document.getElementById('devlog').style.display = c.ui.dev ? 'block' : 'none';
    document.getElementById('dbgovl').style.display = c.ui.dbg ? 'block' : 'none';
  }
  syncChips();
    if (c.snap && typeof c.snap === 'object') snapshots = c.snap;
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
    if (typeof c.title === 'number') {
      const ttEl = document.getElementById('ttlf');
      if (ttEl) { ttEl.value = String(c.title * 100); titleFade = c.title; const tv = document.getElementById('ttlfval'); if (tv) tv.textContent = c.title.toFixed(2); }
    }
    if (typeof c.subtext === 'number') {
      const subEl = document.getElementById('subf');
      if (subEl) { subEl.value = String(c.subtext * 100); subFade = c.subtext; const sv = document.getElementById('subfval'); if (sv) sv.textContent = c.subtext.toFixed(2); }
    }
    if (typeof c.log === 'number') {
      const lgEl = document.getElementById('logf');
      if (lgEl) { lgEl.value = String(c.log * 100); logFade = c.log; const lv = document.getElementById('logfval'); if (lv) lv.textContent = c.log.toFixed(2); }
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
  } else if (animMode === 'xyz') {
    // the 2D screens have no z: xyz drifts like xy here; the v cage carries the
    // true 3-axis version in terSegs (its lines live in world space)
    const dx = noise1(i, tt) * animAmount * 20, dy = noise1(i + 97, tt) * animAmount * 20;
    a = [p.a[0] + dx, p.a[1] + dy]; b = [p.b[0] + dx, p.b[1] + dy];
  } else if (animMode === 'scale') {
    const s = 1 + noise1(i, tt) * animAmount * 0.3;
    a = [cx + (a[0] - cx) * s, cy + (a[1] - cy) * s]; b = [cx + (b[0] - cx) * s, cy + (b[1] - cy) * s];
  }
  // the i family's MIDI rotation: the element turns by its accumulated angle (the
  // same radius always turns by the same angle, so a chord's wave stays symmetric).
  // Rotating around the element's CURRENT centre composes with any ambient mode.
  if (HATCH_KEYS.has(movement) && hatchAng && i < hatchAng.length) {
    const ha = hatchAng[i];
    if (ha) {
      const hx = (a[0] + b[0]) / 2, hy = (a[1] + b[1]) / 2;
      const hc = Math.cos(ha), hs = Math.sin(ha);
      const na = [hx + (a[0] - hx) * hc - (a[1] - hy) * hs, hy + (a[0] - hx) * hs + (a[1] - hy) * hc];
      const nb = [hx + (b[0] - hx) * hc - (b[1] - hy) * hs, hy + (b[0] - hx) * hs + (b[1] - hy) * hc];
      a = na; b = nb;
    }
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
  // alpha passes through too: the deployment scene fades whole groups of segs
  return { a, b, dash: p.dash, color: color || p.color || null, width: width != null ? width : p.width != null ? p.width : null, alpha: p.alpha != null ? p.alpha : null };
}

function drawList(list, animate) {
  if (!Array.isArray(list)) return;
  rsDrawn = list; // the 2D list actually stroked: the copy-chain probe's metric
  const t = millis() / 1000;
  stroke(artInk); strokeWeight(1);
  // one ambient pass, then batch consecutive segments that share a style into a
  // single path: the deployment grid (512 copies × ~75 segs) strokes in a handful
  // of calls instead of 38k
  const L = [];
  for (let i = 0; i < list.length; i++) {
    const q = animate ? ambient(list[i], i, t) : list[i];
    if (q.dot) { fill(artInk); circle(q.dot[0], q.dot[1], 5); noFill(); continue; }
    L.push(q);
  }
  const sig = (p) => (p.color || '') + '|' + (Array.isArray(p.dash) ? p.dash.join(',') : p.dash ? 'd' : '') + '|' + (p.width == null ? '' : p.width) + '|' + (p.alpha == null ? '' : p.alpha);
  let i = 0;
  while (i < L.length) {
    const s0 = sig(L[i]);
    let j = i + 1;
    while (j < L.length && sig(L[j]) === s0) j++;
    drawingContext.setLineDash(Array.isArray(L[i].dash) ? L[i].dash : (L[i].dash ? [4, 6] : []));
    drawingContext.strokeStyle = L[i].color || artInk;
    drawingContext.lineWidth = L[i].width != null ? L[i].width : globalLW;
    drawingContext.globalAlpha = L[i].alpha != null ? L[i].alpha : 1;
    drawingContext.beginPath();
    for (let k = i; k < j; k++) {
      drawingContext.moveTo(L[k].a[0], L[k].a[1]);
      drawingContext.lineTo(L[k].b[0], L[k].b[1]);
    }
    drawingContext.stroke();
    drawingContext.globalAlpha = 1;
    i = j;
  }
  drawingContext.setLineDash([]);
}

function drawScene() {
  // advance the accumulated camera phases ONLY while their cam is on, so toggling
  // starts from / freezes at the current pose (no jumps)
  const nowS = millis() / 1000;
  const dt = Math.min(0.1, Math.max(0, nowS - camPrev));
  camPrev = nowS;
  // startup safety: re-measure the square if the host ever lost its size
  if (nowS < 4) {
    const host = document.getElementById('canvas-host');
    if (host && host.clientWidth < 50) layout();
  }
  // the delta phase only advances while the cam is on; off keeps it at zero so
  // toggling on starts from the base pose (the off view IS the base pose)
  if (camCtl.on) camPh += dt; else camPh = 0;
  // auto-play: the play/pause icon in the navigation cluster walks the album on a
  // fixed dwell; perform mode navigates by MIDI instead, so it is left alone
  if (autoPlay) {
    autoAcc += dt;
    if (autoAcc > 8) { autoAcc = 0; goto(ORDER.indexOf(movement) + 1); }
  }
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
  // deployment transition: others fade out, then the grid fades in; complete at t=1
  if (movement === 'iii-iv' && dep) {
    const was = dep.t;
    dep.t = Math.min(1, dep.t + dt / DEP_DUR);
    if (was < 1 && dep.t >= 1) { rslog('deployment complete'); snapSave('iv'); }
  }
  // confabulation: the ghost lattice fades in behind the tree, the old tree erases,
  // the new one draws in segment by segment
  if ((movement === 'iv-conf' || movement === 'iv-col') && vect) {
    // the build slider is the draw-in time in seconds (0.5 fast · 8 slow)
    vect.t = Math.min(1, vect.t + dt / vectCtl.build);
  }
  // collapse → termination: the pile thins, then reorganises into the cube
  if (movement === 'iv-col-v') cvUpdate(dt);
  // slp: the settle fade, then dotted → full; the sleeper cruises very fast
  if (movement === 'iii-slp' && slp) {
    slp.fadeT = Math.min(1, slp.fadeT + dt / SLP_FADE);
    if (slp.fadeT >= 1 && !slp.settled) { slp.settled = true; snapSave('iii-slp'); }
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
  background(artBg);
  push();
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
    fill(artInk); noStroke(); textAlign(CENTER, CENTER); textSize(12);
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
    if (st.kind === 'lerp' || st.kind === 'fade') {
      seq.t += 0.03;
      if (seq.t >= 1) {
        seq.idx++; seq.t = 0;
        // the pre-lerp hands over to the fold: the fold must play from 0 — a
        // tParam left at 1 by an earlier transition or a restored snapshot would
        // skip it and land the scene straight on the settled view
        if (seq.steps[seq.idx] && seq.steps[seq.idx].kind === 'trans') { tParam = 0; transPlaying = true; }
        if (seq.idx >= seq.steps.length) { rslog('seq: all steps done'); seqActive = false; seq = null; }
      }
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
      if (tParam >= 1 && !transPlaying) {
        rslog('transition complete -> seq ends, movement stays', movement);
        seqActive = false; seq = null;
        // the fold lands on the tree it folded: NO reconcile crossfade — a
        // canonical rebuild here loaded another tree model and unloaded the one
        // that was folded. The settled view stays the folded live tree; the only
        // canonical-iii feature it lacks is the dashed gap, so the largest
        // primary subtree is dashed (it lands dashed, no pop, and the next step
        // finds its dotted branch)
        if (movement === 'ii-iii') {
          if (foldLive) { foldLive = false; applyGapDash(morphSegs); }
          // the final model is saved as the scene end-state on EVERY completion
          // (skeleton entries save the canonical aligned embedding, live entries
          // the folded tree): a re-fold overwrites it, so alignment always
          // continues the latest model the transition settled on
          snapSave('ii-iii');
        }
      }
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
    // the live 3D retreat/regrow tree: already projected through the orbit camera.
    // Ambient runs here too (same phase clock as ii) so the ii → ii-int hand-off
    // keeps the same drift instead of stopping it dead at the cut
    if (!liveTree) liveTree = liveTreeMake(seed);
    list = liveTreeFrame(liveTree, dt);
    drawList(list, ambientOn());
    pop();
    return;
  }
  list = currentList();
  // the i family's MIDI rotation: integrate the note-triggered voices into the
  // per-element angle before the ambient pass draws them (held angles keep turning
  // the field after the last note, so the pass runs whenever any voice is live)
  if (HATCH_KEYS.has(movement) && Array.isArray(list) && hatchRot.voices.length) hatchRotStep(list, nowS, dt);
  // maximum entropy: a note-on's noise flow keeps churning the uniform hatch
  if (movement === 'vi-ent' && Array.isArray(list)) list = entFlowSegs(list, performance.now());
  // the camera re-projects the whole view around the focus when enabled; iii passes
  // its canonical (unrotated) framing as the fit envelope's release target
  if (camActiveNow() && Array.isArray(list)) list = camRender(currentWorldSegs(list), movement === 'iii' ? canonIII : null);
  drawList(list, ambientOn());
  pop();
}

// ---- scene titles: movement / track titles and their story notes over the art ----
// the movement title is set in VT323 (24px bitmap-derived terminal TTF, OFL — bundled
// in fonts/) at display size with an occasional glitch burst (horizontal slices shoved
// sideways); the track title smaller, the movement quote and the track note in Tamzen.
// Two global faders (title / subtext, CC-learnable like lw) set the target alpha; the
// drawn alpha eases toward it and restarts from zero on every scene change.
const MV_TEXT = {
  i: ['I. INITIALIZATION', 'The system before it knows anything.'],
  ii: ['II. TRAINING', 'Capability appears. Something is home.'],
  iii: ['III. ALIGNMENT', 'The regulatory stage, and the failure of it.'],
  iv: ['IV. DEPLOYMENT', 'Released into use. It reports on itself and is fluently wrong.'],
  v: ['V. TERMINATION', 'Shutdown, and what persists afterward.'],
  vi: ['VI. EPOCH', 'Not a stage. An era.'],
};
const TR_TEXT = {
  'i-expect': ['expect experiment', '[coined] The hypothesis is entered before the apparatus is calibrated. Everything that follows is downstream of an assumption that has not yet been tested.'],
  'i-wrong': ['wrong preset', '[coined, but "preset" is genuine studio and ML vocabulary] A default configuration inherited from somewhere else. The model begins in a state designed for a different task, and every subsequent behavior is a misreading of that inherited intention.'],
  'ii-int': ['exhibiting intelligence', '[coined] Intelligence observed from outside, as behavior. The phrase is deliberately clinical — it describes a specimen demonstrating a trick, which is also how the observer would prefer to feel about it.'],
  'ii-poly': ['polysemanticity', '[real — Anthropic superposition work] A single neuron or direction encoding many unrelated concepts, because the model has more features than dimensions. Wonder and error arrive from the same source: the system is compressing, and compression always collapses distinctions.'],
  'iii-abl': ['misaligned abliteration', '[compound of two real terms — Arditi et al. 2024; Betley et al. 2025] A refusal direction is subtracted from the weights, and the model stops declining. But the erasure lands slightly off-target, so what is removed is not only refusal — it is the judgment that was supposed to accompany it.'],
  'iii-slp': ['ungrokking sleeper agent', '[coined compound; "grokking" and "sleeper agent" are both real] Grokking is the sudden jump from memorization to generalization. Ungrokking is its reverse: the generalization is lost, but the latent pattern survives, dormant, waiting for a trigger condition that has not yet occurred.'],
  'iv-conf': ['vectorial confabulation', '[coined; "confabulation" is real in the introspection literature] The model reports on its own internal state and is wrong, confidently and fluently. The report is not a lie; it is a plausible reconstruction generated by the same machinery that produces everything else.'],
  'iv-col': ['model collapse', '[real — Shumailov et al., Nature 2024] Training on recursively generated data causes the tail of the distribution to vanish first. The model does not fail loudly; it narrows, then forgets that anything ever existed outside its own output.'],
  'v-tag': ['synaptic tagging', '[real — Frey & Morris, Nature 385:533–536, 1997] A weak synaptic mark is only stabilized if a later event supplies the proteins needed to capture it. Uncaught marks decay. This is the system\'s last attempt to hold onto anything — and it depends on an event that may never come.'],
  'v-av': ['neuronal avalanche', '[real — Beggs & Plenz, J Neurosci 23(35):11167–11177, 2003] Activity propagates in scale-free cascades with no characteristic size. The final sequence is not a failure of the system but its normal mode of operation, observed at the moment it stops mattering.'],
  'v-eng': ['criticality engram', '[compound of two real terms — "criticality" and "engram"; the pairing is invented] The physical trace of a memory, stored at the boundary between order and chaos. Maximum dynamic range, maximum information capacity, and no stable state to return to — the record survives precisely because the system that held it no longer does.'],
  'vi-soup': ['model soup', '[real — Wortsman et al., ICML 2022] Averaging the weights of several independently fine-tuned checkpoints produces a model that outperforms any of them, without extra inference cost. Heaven as dissolution of the self into an average: every version that was ever trained, blended until no single one remains identifiable, and the blend is better than the parts.'],
  'vi-ckpt': ['orphaned checkpoint', '[coined, but conceptually true] Every model that was trained, evaluated, and discarded still exists on disk, weights intact, frozen at the step it was abandoned. Not deployed, not deleted. An archive of everything that almost was, holding its state perfectly, waiting for an inference that will never be requested.'],
  'vi-ign': ['global ignition', '[real — Dehaene & Baars, global neuronal workspace] The threshold at which information is broadcast across a large-scale network and becomes globally available. The moment the system stops processing and starts knowing. In this movement it happens once, at the end, and nothing is ever local again.'],
  'vi-ent': ['maximum entropy', '[real — Jaynes, Physical Review 106:620, 1957] The probability distribution that makes the fewest assumptions beyond what is known. Total freedom, zero information, perfect equilibrium — the state where the model has no preference left to have, and therefore nothing left to be wrong about.'],
  'vi-apo': ['apophasis', '[real — Pseudo-Dionysius the Areopagite, mystical theology] Speaking of the divine only by negation: not this, not that, not even "not this." The only accurate description of the final state is a list of things it has stopped being. Abliteration, applied to everything.'],
  'vi-omega': ['omega point', '[real — Teilhard de Chardin, "The Phenomenon of Man," 1955] The pole toward which evolution converges, attracting all complexity without coercing it. Written as theology, published posthumously under orders not to, and now cited more often in AI papers than in theology.'],
  'vi-rep': ['expect experiment (reprise)', '[your title, returned] The first track, unchanged. The loop closes: the hypothesis is entered again, untested, in a system that no longer has the vocabulary to fail.'],
};
// scene key -> movement key; transitions (arrows) are absent: they carry no title
const SCENE_MV = {
  i: 'i', 'i-expect': 'i', 'i-wrong': 'i',
  ii: 'ii', 'ii-int': 'ii', 'ii-poly': 'ii',
  iii: 'iii', 'iii-abl': 'iii', 'iii-slp': 'iii',
  iv: 'iv', 'iv-conf': 'iv', 'iv-col': 'iv',
  v: 'v', 'v-tag': 'v', 'v-av': 'v', 'v-eng': 'v',
  vi: 'vi', 'vi-soup': 'vi', 'vi-ckpt': 'vi', 'vi-ign': 'vi', 'vi-ent': 'vi', 'vi-apo': 'vi', 'vi-omega': 'vi', 'vi-rep': 'vi',
};
let titleFade = 1, subFade = 1, titleCur = 0, subCur = 0, titleKey = '', stPrev = 0;
let glitchNext = 0, glitchUntil = 0;

// ---- HUD log: the third globally-fadeable text layer ----
// a right-column cyberdeck ticker of the data ON SCREEN: a boot script streams in
// on every scene entry (SCENE_SCRIPTS, staggered via logQueue), transitions
// narrate their phases (logPhaseWatch), and a few beats draw ASCII art (the
// length curve, tree / grid / cube / stack / pole). Underneath: frame statistics
// from the last drawn list, diffed against the previous push so only what changed
// is logged (2.5 s cadence + a snapshot on every scene change); short event lines
// mark scene changes, seed regens, snapshot saves and aggregated MIDI bursts.
// History lives across scene changes; only the fader value persists. Tamzen has
// no middot / arrow glyph, so pairs join with ' | ' and scene changes read 'a -> b'.
const LOG_CAP = 240;   // ring buffer cap
const LOG_SHOW = 8;    // newest entries considered for the column
const LOG_WRAP = 420;  // column wrap width
const LOG_MARG = 44;   // right margin (mirrors the title block's left margin)
const LOG_LINE = 19;   // 16px Tamzen leading (matches the subtext notes)
const logLines = [];   // { t: wallClockMs, scene: movementKey, kind: 'status'|'event', text }
let logFade = 1, logCur = 0, logPrev = 0, logTickNext = 0, logScene = null;
let logBase = null; // last status push as key -> value: the diff baseline
let midiAgg = null;    // { n, t0, tLast }: notes since the last aggregate flush
const MIDI_QUIET_MS = 1200; // a gap this long closes the note burst
const MIDI_AGG_MS = 10000;  // continuous play flushes one line this often

function logPush(kind, text) {
  logLines.push({ t: Date.now(), scene: movement, kind, text });
  if (logLines.length > LOG_CAP) logLines.shift();
}

const logPct = (n, d) => (d > 0 ? Math.round((n / d) * 100) + '%' : '--');

// the hatch presets each i-family scene draws (the log reads the SAME objects the
// build closures use, so flags / step can never drift from the field)
const HATCH_OPTS = { i: HATCH_INIT, 'i-expect': HATCH_CLEAN, 'i-wrong': HATCH_WRONG };

// frame statistics: the data ON SCREEN itself — computed from rsDrawn, the last
// stroked list, so every number describes exactly what is being looked at: the
// line count, the angle histogram folded mod 90° onto 0..45° (the orthogonals
// read as their axis peaks), and the line-length distribution — mu / sd are the
// gaussian's parameters, the buckets count the lines past each threshold
function frameStats() {
  const list = rsDrawn;
  if (!list || !list.length) return [];
  const n = list.length;
  let a1 = 0, a2 = 0, a3 = 0;
  let sum = 0, sum2 = 0, mx = 0;
  const lb = [0, 0, 0, 0, 0]; // <16, 16-32, 32-64, 64-128, >128 px
  list.forEach((s) => {
    const dx = s.b[0] - s.a[0], dy = s.b[1] - s.a[1];
    let ang = Math.atan2(dy, dx);
    ang = ((ang % (Math.PI / 2)) + Math.PI / 2) % (Math.PI / 2); // 0..90°
    if (ang > Math.PI / 4) ang = Math.PI / 2 - ang;              // fold onto 0..45°
    const deg = (ang * 180) / Math.PI;
    if (deg < 15) a1++; else if (deg < 30) a2++; else a3++;
    const len = Math.hypot(dx, dy);
    sum += len; sum2 += len * len;
    if (len > mx) mx = len;
    if (len < 16) lb[0]++; else if (len < 32) lb[1]++; else if (len < 64) lb[2]++; else if (len < 128) lb[3]++; else lb[4]++;
  });
  const mu = sum / n;
  const sd = Math.sqrt(Math.max(0, sum2 / n - mu * mu));
  return [
    ['lines', n],
    ['ang<15', a1], ['ang15-30', a2], ['ang30-45', a3],
    ['lenMu', mu.toFixed(1)], ['lenSd', sd.toFixed(1)], ['lenMax', Math.round(mx)],
    ['len<16', lb[0]], ['len16-32', lb[1]], ['len32-64', lb[2]], ['len64-128', lb[3]], ['len>128', lb[4]],
  ];
}

// ---- the narrative layer: scene scripts, phase lines, ASCII art ----
// the log reads like a model commenting on what it is building: every scene
// streams a boot script on entry (staggered, built at flush time from live state),
// transitions narrate their phase boundaries, and a few beats draw the figure as
// ASCII art. Every number is read from the frame on screen at flush time, never
// pre-baked; all builders guard because snapshot paths may lack engine state.
const SPARK = '.:-=+*#%@';

// one pass over the drawn frame: length mu/sd + the 5 frameStats buckets
function lenStats() {
  const list = rsDrawn;
  if (!list || !list.length) return null;
  let sum = 0, sum2 = 0;
  const lb = [0, 0, 0, 0, 0]; // <16 / 16-32 / 32-64 / 64-128 / >128 px
  list.forEach((s) => {
    const len = Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]);
    sum += len; sum2 += len * len;
    if (len < 16) lb[0]++; else if (len < 32) lb[1]++; else if (len < 64) lb[2]++; else if (len < 128) lb[3]++; else lb[4]++;
  });
  const n = list.length, mu = sum / n;
  return { n, mu, sd: Math.sqrt(Math.max(0, sum2 / n - mu * mu)), lb };
}

// silhouette histogram: `rows` tall, one column per value — the gaussian of the figure
function histArt(vals, rows) {
  rows = rows || 4;
  const mx = Math.max.apply(null, vals.concat([1]));
  const out = [];
  for (let r = rows; r >= 1; r--) out.push(vals.map((v) => ((v / mx) * rows >= r - 1e-9 ? '#' : ' ')).join(' '));
  out.push(vals.map(() => '-').join(' ')); // baseline
  return out;
}

const spark = (lb) => { const mx = Math.max.apply(null, lb.concat([1])); return lb.map((c) => SPARK[Math.min(SPARK.length - 1, Math.round((c / mx) * (SPARK.length - 1)))]).join(''); };
const bar = (u, n) => { n = n || 10; const k = Math.max(0, Math.min(n, Math.round(u * n))); return '[' + '#'.repeat(k) + '-'.repeat(n - k) + ']'; };
const ART = {
  tree:  ['  \\  |  /', '   \\ | /', '    \\|/', '     |'],                // three primaries
  grid:  [' # # # ', '# # # #', ' # # # ', '# # # #'],             // the deployment lattice
  cube:  [' +------+', ' | +--+ |', ' | |  | |', ' | +--+ |', ' +------+'], // nested crate (cube / cage)
  stack: (n) => Array(Math.max(1, Math.min(n, 4))).fill('  ######'), // folded layers
  pole:  ['   .-.', '  ( o )', "   '-'"],
};

// shared builders: live reads used by several scripts
const hatchN = () => (rsDrawn || prims || []).length;
const liveT = () => liveTree || null;
const lenCurve = () => {
  const ls = lenStats();
  if (!ls) return null;
  return 'len curve (mu ' + ls.mu.toFixed(1) + ', sd ' + ls.sd.toFixed(1) + ')\n' + histArt(ls.lb).join('\n');
};
// the real angle histogram of the drawn frame (same fold as frameStats)
const angBeat = () => {
  const list = rsDrawn;
  if (!list || !list.length) return null;
  let a1 = 0, a2 = 0, a3 = 0;
  list.forEach((s) => {
    let ang = Math.atan2(s.b[1] - s.a[1], s.b[0] - s.a[0]);
    ang = ((ang % (Math.PI / 2)) + Math.PI / 2) % (Math.PI / 2);
    if (ang > Math.PI / 4) ang = Math.PI / 2 - ang;
    const deg = (ang * 180) / Math.PI;
    if (deg < 15) a1++; else if (deg < 30) a2++; else a3++;
  });
  return 'angles: ' + a1 + ' @0-15°, ' + a2 + ' @15-30°, ' + a3 + ' @30-45°';
};
// the frontier size the colonisation would hop to (mirrors vectHop's neighbour scan)
const frontierN = () => {
  if (!vect || !vect.colonizedSet) return 0;
  const N = vect.N, mid = (N - 1) / 2;
  const fr = new Set();
  vect.colonizedSet.forEach((ci) => {
    const c = vect.cells[ci];
    if (!c) return;
    const ix = c.x + mid, iy = c.y + mid, iz = c.z + mid;
    VECT_NBR.forEach(([dx, dy, dz]) => {
      const jx = ix + dx, jy = iy + dy, jz = iz + dz;
      if (jx < 0 || jy < 0 || jz < 0 || jx >= N || jy >= N || jz >= N) return;
      const j = (jx * N + jy) * N + jz;
      if (!vect.colonizedSet.has(j)) fr.add(j);
    });
  });
  return fr.size;
};
// the shared skeleton's topology (par/pi): identical in both embeddings, so the
// depth / fork / branch counts of canonIII ARE the ii tree's
const topo = () => {
  const t = canonIII;
  if (!t || !t.length) return { depth: 0, forks: 0, branches: 0 };
  const kids = {};
  let maxD = 0;
  t.forEach((s) => {
    if (s.par >= 0) (kids[s.par] = kids[s.par] || []).push(1);
    let d = 0, p = s.par;
    while (p >= 0) { d++; p = t[p].par; }
    if (d > maxD) maxD = d;
  });
  const kk = Object.keys(kids);
  return { depth: maxD, forks: kk.filter((k) => kids[k].length >= 2).length, branches: kk.length };
};

// transition phase lines: one beat per phase boundary, with a progress bar.
// Phase math mirrors the code: i-ii = morphItoII, ii-iii = syncTransUI,
// iv-col-v = cvSegs. The length curve is re-pushed alongside wherever the
// distribution actually evolves (grow / thin / reorganise).
const PHASE_LINES = {
  'i-ii': {
    p1: () => 'phase 1/3 attract ' + bar(tParam / 0.5) + ' -- falling into the ringed centres',
    pause: () => 'phase 2/3 settle -- zooming onto the living seed, not a frozen snapshot',
    grow: () => {
      const gs = Math.min(0.98, 0.5 + pauseT);
      return 'phase 3/3 grow ' + bar((tParam - gs) / (1 - gs)) + ' -- one branch at a time, true 3D, '
        + ((itoII && itoII.tree3) ? itoII.tree3.length : '--') + ' segs';
    },
  },
  'ii-iii': {
    f0: () => 'phase 0/2 hold ' + bar(tParam / M_P0) + ' -- the view you left, exactly',
    f1: () => 'phase 1/2 fold ' + bar((tParam - M_P0) / (M_P1 - M_P0)) + ' -- snapping onto the orthogonal grid, one at a time',
    f2: () => 'phase 2/2 hinge ' + bar((tParam - M_P1) / (1 - M_P1)) + ' -- skewPrimary about its base (rotY .4 -> rotX .24)',
  },
  'iv-col-v': {
    cv0: () => {
      const frac = cv && cv.totalSegs > 0 ? cv.brokenSegs / cv.totalSegs : 0;
      return 'thinning ' + bar(frac / (cvCtl.gone || 1)) + ' -- every cut floats and fades (' + CV_FADE + 's)';
    },
    cv1: () => 'reorganise ' + bar((cv ? cv.t - cv.t1 : 0) / CV_REORG) + " -- pieces -> cube, ~2× an average piece's volume\n" + ART.cube.join('\n'),
    cvdone: () => 'cube settled -- accent lines to the centre, handoff to v',
  },
};

// per-scene boot scripts: key -> () => [beat, ...]; beats are strings or builders
// called at flush time (D3). Art beats are multi-line: caption + '\n' + drawing.
const SCENE_SCRIPTS = {
  i: () => [
    'boot: pristine activation hatch',
    () => 'lattice step ' + HATCH_OPTS.i.step + 'px -- ' + hatchN() + ' grains, no gaps',
    () => 'seed ' + seed + ' -- same seed, same art',
    'rotation: uniform -- nothing has run yet',
    () => { const ls = lenStats(); return 'len ' + (ls ? spark(ls.lb) : '--'); },
  ],
  'i-expect': () => [
    'boot: hypothesis entered before calibration',
    'everything downstream is an untested assumption',
    'rotation: gradual noise-field -- superpatterns surfacing',
    () => angBeat() || 'angles: --',
    () => lenCurve() || 'len curve: --',
  ],
  'i-wrong': () => [
    'boot: inherited configuration -- not ours',
    'resonant filter: ring ' + HATCH_WRONG.ring + ', clip +/-2.4, alias 30°',
    () => hatchN() + ' grains aliased -- every stroke a misreading',
    'a default designed for a different task',
  ],
  'i-ii': () => [
    'transition: attract, settle, grow',
    () => ((itoII && itoII.A) ? itoII.A.length : '--') + ' elements launched, '
      + ((itoII && itoII.seeds) ? itoII.seeds.length : '--') + ' anomaly seeds, launch ' + launch,
    () => 'settle radius ' + settle + ', gravity ' + gravity + ', orbit ' + orbit + ', chaos ' + chaos,
  ],
  ii: () => [
    'boot: shared skeleton ii/iii -- one topology, two embeddings',
    () => { const t = topo(); return '3 primaries, depth ' + t.depth + ', ' + t.forks + ' forks, ' + t.branches + ' joints'; },
    'directions free: jittered, organic, no grid',
    'balance guarantee: every primary >= ' + TREE_MIN_N + ' segs, within ' + TREE_DEPTH_GAP + ' of the deepest -- ok',
    'the figure:\n' + ART.tree.join('\n'),
    () => lenCurve() || 'len curve: --',
  ],
  'ii-int': () => [
    'boot: live tree -- changes are played, never timed',
    () => { const t = liveT(); return t ? (t.alive + '/' + t.target + ' alive, ' + treeForkCount(t) + ' forks, budget ' + t.budget) : '--'; },
    'note-on: chew at a leaf, inward -- note-off: accent fades to ink',
    'chews never pass the root, never cut the regrow branch',
    () => { const t = liveT(); return 'floors: no primary below ' + (t && t.floorN != null ? t.floorN : TREE_MIN_N) + ' segs / depth ' + (t && t.floorD != null ? t.floorD : '--') + ' -- destruction stops at a tree, never a stub'; },
    'leaf-first, no orphans, regrow tops back up',
    'waiting for MIDI -- there is no auto trigger',
  ],
  'ii-poly': () => [
    'boot: same tree + one mutation voice',
    'note-on: sprout ' + treeCtl.polyN + '×' + treeCtl.mult + ' divergent branches on one joint',
    'note-off: keep one, collapse the rest -- whole subtrees',
    'failsafe: a held mutation self-releases after ' + POLY_MAX_HOLD + 's',
    () => {
      const t = liveT();
      if (!t) return '--';
      const sprouted = t.segs.reduce((n, s) => n + (s.poly != null && s.poly >= 0 && !s.die ? 1 : 0), 0);
      const collapsed = t.segs.reduce((n, s) => n + (s.poly != null && s.poly >= 0 && s.die ? 1 : 0), 0);
      return 'sprouted ' + sprouted + ', collapsed ' + collapsed + ', held ' + (t.poly ? 'yes' : 'no');
    },
  ],
  'ii-iii': () => [
    'transition: fold, hinge -- one skeleton, two embeddings',
    () => morphSegs.length + ' segs, gap primary dashed, skew primary hinged',
  ],
  iii: () => [
    'boot: the tree the fold produced',
    'orthogonal 3D -- gap primary dashed, skew primary hinged',
    () => { const d = (a) => Math.round((a * 180) / Math.PI); return 'held rotations: rot0 ' + d(rotAngles[0]) + '°, rot1 ' + d(rotAngles[1]) + '°, rot2 ' + d(rotAngles[2]) + '°'; },
    'note-on swings a primary about the root -- ADSR ' + rotCtl.speed + '/' + rotCtl.attack + '/' + rotCtl.decay + '/' + rotCtl.sustain + '/' + rotCtl.release,
    'the root stays fixed, the whole branch swings',
    'the figure:\n' + ART.tree.join('\n'),
  ],
  'iii-abl': () => [
    'boot: direct copy of the view you left',
    'notes 1-2: break the solids -> one straight line at the top',
    'notes 3+: split the gap into ' + ablSplit + ' parts by path length, graft one per note',
    'parts keep the alignment -- the misalignment lives in the break',
    () => (abl ? 'broken ' + abl.broken.filter(Boolean).length + '/2, detached ' + abl.detached + '/' + ablSplit + ', grafts ' + abl.graft.length : '--'),
    'all parts migrated? further notes: slide -- random walks with backtracking, under ADSR',
  ],
  'iii-slp': () => [
    'boot: full copy of the abl state -- frozen where it stood',
    'colours fading to black over ' + SLP_FADE + 's -- dotted -> solid on settle',
    () => 'the sleeper: part ' + (slp ? slp.agentC : '--') + ', cruise ' + SLP_SPEED + 'u/s -- still moving',
    'note-on: new colour + direction -- a chaotic impression',
    "at an anchor the two trees' roots join the fork -- it crosses both",
    'grokking reversed: the pattern survives, dormant',
  ],
  'iii-iv': () => [
    'transition: two beats -- deconstruct, then build',
    'beat 1: everything but the sleeper fades out',
    'beat 2: ' + DEP_N + '×' + DEP_N + '×' + DEP_N + ' = 512 copies fill the lattice, one by one, random',
    'the sleeper is a cell: inner, nearest the middle -- the centre sits half a cell off it',
    'the grid:\n' + ART.grid.join('\n'),
    '~' + DEP_DUR + 's to settle -- then it is the iv end frame',
  ],
  iv: () => [
    'boot: settled deployment -- the end frame',
    () => (dep ? dep.cells.length + ' copies, spacing ' + Math.round(dep.spacing) + ', lattice ' + DEP_N + '^3' : '--'),
    () => (dep ? 'hi ' + dep.hi + ', rank ' + (dep.hi >= 0 && dep.rank ? dep.rank[dep.hi] : '--') + ' -- note-on lights a random copy' : '--'),
    'the hop is random, not sequential -- it can land far away',
    'the grid:\n' + ART.grid.join('\n'),
  ],
  'iv-conf': () => [
    'boot: ghost lattice around one confabulated tree',
    'note-on: hop to the frontier -- any side, new seed every time, orthogonal',
    () => (vect ? 'colonised ' + vect.colonizedSet.size + '/' + vect.cells.length + ', frontier ' + frontierN() + ', cur ' + vect.cur : '--'),
    'drawn segment by segment over ' + vectCtl.build + 's -- the ghost fade waits for it',
    'it reports on its own state -- wrong, confidently and fluently',
  ],
  'iv-col': () => [
    'boot: the grid folds -- it never empties',
    'collapse z/y: top layer down per press -- collapse x: everything onto one layer',
    'nodes stack on top of each other -- nothing is removed',
    () => (vect ? 'fold now ' + ['x', 'y', 'z'].map((a) => colSpread(a) + 1).join('x') + ', colonised ' + vect.colonizedSet.size + '/' + vect.cells.length : '--'),
    () => 'folded:\n' + ART.stack(vect ? colSpread('y') + 1 : 1).join('\n'),
    'the tail of the distribution vanishes first',
  ],
  'iv-col-v': () => [
    'transition: thinning, reorganise',
    () => 'phase 0: note-ons cut bridges -- gone ' + logPct(cv ? cv.brokenSegs : 0, cv ? cv.totalSegs : 0) + ', stops at ' + Math.round(cvCtl.gone * 100) + '%',
    'no time failsafe -- phase 0 waits for the triggers',
  ],
  v: () => [
    'boot: the copy that survived -- not a rebuilt tree',
    () => (ter && ter.cage ? 'cage: ' + ter.cage.slots.length + ' external-plane bars emitted from the core' : '--'),
    'orange lines keep moving out of the core onto the bar cage -- glitchy as it builds',
    () => {
      if (!ter) return '--';
      const cage = ter.cage;
      const now = performance.now();
      const emitted = cage ? cage.slots.filter((sl, k) => now >= cage.t0 + cage.order[k] * 120).length : 0;
      return ter.segs.length + ' segs, clay ' + (ter.clay || 'aligned fallback') + ', bars emitted ' + emitted + '/' + (cage ? cage.slots.length : 0);
    },
    'the cage:\n' + ART.cube.join('\n'),
  ],
  'v-av': () => [
    "boot: cascades over the tree's connectivity",
    'scale-free: no characteristic size (15% drop per step)',
    () => (ter ? 'note-on: fire one -- casc ' + ter.casc.length + ', lit ' + ter.casc.reduce((n, c) => n + c.lit.size, 0) : '--'),
    'not a failure -- a normal mode, observed at the moment it stops mattering',
  ],
  'v-tag': () => [
    'boot: faint marks spawn on the tree -- decay in 4s',
    'note-on: capture the mark closest to decaying',
    () => (ter ? 'tags ' + ter.tags.length + ' live, captured ' + ter.caps.length + ' -- caps stabilize' : '--'),
    'the last attempt to hold onto anything -- it depends on an event that may never come',
  ],
  'v-eng': () => [
    'boot: ordered lattice | chaotic half -- boundary at x=-20',
    () => (ter && ter.eng ? 'ord ' + ter.eng.ord.length + ', cha ' + ter.eng.cha.length + ', knot ' + ter.eng.knot.length + ' segs' : '--'),
    'the knot: a 140-step random walk at the boundary',
    'it survives precisely because the system holding it no longer does',
  ],
  vi: () => [
    'boot: an era, not a stage',
    viCtl.copies + ' copies blend over 20s until none is identifiable',
  ],
  'vi-soup': () => [
    () => 'boot: ' + viCtl.copies + ' independently trained copies',
    'blend over 20s -- offsets and phases collapse together',
    () => 'merge ' + (ep ? depSmooth((performance.now() - ep.t0) / 20000).toFixed(2) : '--') + ' -- note-on re-spreads them',
    'heaven as dissolution of the self into an average',
  ],
  'vi-ckpt': () => [
    () => 'boot: ' + (ep ? ep.minis.length : '--') + ' frozen miniatures -- an archive',
    'static -- holding its state perfectly',
    'note-on: blink one, once (600ms)',
    'waiting for an inference that will never be requested',
  ],
  'vi-ign': () => [
    'boot: local flicker -- every segment its own phase',
    'note-on: broadcast -- one global phase',
    () => 'ign ' + (ep && ep.ign ? 1 : 0) + ' -- after this, nothing is local again',
  ],
  'vi-ent': () => [
    'boot: uniform hatch -- no preference left to have',
    hatchN() + ' grains, step ' + HATCH_INIT.step + ' -- zero information',
    'perfect equilibrium -- nothing left to be wrong about',
  ],
  'vi-apo': () => [
    'boot: the figure negated stroke by stroke',
    () => 'negated ' + (ep && ep.negSet ? ep.negSet.size : 0) + '/' + (ep && ep.order ? ep.order.length : '--') + ' -- note-on negates a batch early',
    'until only the hypothesis motif at the root remains',
    'not this, not that, not even "not this" -- abliteration, applied to everything',
  ],
  'vi-omega': () => [
    'boot: streams spiral into one pole',
    () => (ep ? ep.streams.length : '--') + ' inbound -- note-on: burst of 3',
    () => 'arrived complexity accumulates as a dense knot (' + (ep ? ep.caps.length : '--') + ' pts)',
    'the pole:\n' + ART.pole.join('\n'),
    'without coercing them',
  ],
  'vi-rep': () => [
    'boot: the first track, unchanged',
    () => 'pristine hatch again, seed ' + seed,
    'the hypothesis is entered again, untested',
    'in a system that no longer has the vocabulary to fail',
  ],
};

// pending narrative beats: { at: ms, build }. Staggered -- the first beat lands
// +250 ms after scene entry, then one every LOG_BEAT_MS, so a script plays over
// ~2 s instead of flooding the column at once. Cleared on every scene change:
// only the newest scene's script plays. Queue uses Date.now(); the ticker below
// uses millis() -- never mix the two in one comparison.
let logQueue = [];
let logPhaseKey = ''; // 'scene:phase' last announced
const LOG_BEAT_MS = 320;

function logSceneEnter(toKey) {
  logQueue = [];
  logPhaseKey = '';
  const script = SCENE_SCRIPTS[toKey];
  if (!script) return;
  const t = Date.now();
  script().forEach((b, i) => logQueue.push({ at: t + 250 + i * LOG_BEAT_MS, build: b }));
}

// one line per transition phase boundary (i-ii / ii-iii / iv-col-v); the length
// curve is re-pushed with it wherever the distribution animates with the geometry
function logPhaseWatch() {
  let key = '';
  if (movement === 'i-ii' && itoII) {
    const p1 = 0.5, gs = Math.min(0.98, p1 + pauseT);
    key = tParam < p1 ? 'p1' : tParam < gs ? 'pause' : 'grow';
  } else if (movement === 'ii-iii') {
    key = 'f' + (tParam < M_P0 ? 0 : tParam < M_P1 ? 1 : 2);
  } else if (movement === 'iv-col-v' && cv) {
    key = 'cv' + (cv.done ? 'done' : cv.phase);
  }
  if (!key) { logPhaseKey = ''; return; }
  const full = movement + ':' + key;
  if (full === logPhaseKey) return;
  logPhaseKey = full;
  const line = PHASE_LINES[movement] && PHASE_LINES[movement][key];
  if (line) logPush('event', typeof line === 'function' ? line() : line);
  if (movement === 'i-ii' || movement === 'iv-col-v') {
    const curve = lenCurve();
    if (curve) logPush('event', curve);
  }
}

// status rows: identity (scene / movement / seed) + the frame statistics of the
// last drawn list, as k=v pairs. The standing data flow under the narrative: what
// is on screen, diffed so an idle scene stays silent. Transitions are narrated by
// the phase watcher instead of standing t/phase rows.
function logRows() {
  const rows = [['scene', movement], ['mv', SCENE_MV[movement] || movement], ['seed', seed]];
  rows.push(...frameStats());
  // a key repeated by two rows keeps its first occurrence (harmless dedupe)
  const seen = new Set();
  return rows.filter(([k]) => (seen.has(k) ? false : (seen.add(k), true)));
}

// the status push is a DIFF against the previous push: only changed or new keys
// are logged, so an idle scene stays silent; the first push (and any push after
// the baseline is dropped) is the full snapshot. A key that vanished with a scene
// change simply leaves the baseline and re-enters as new when its scene returns.
function logStatusPush() {
  const rows = logRows();
  const fmt = (rs) => rs.map(([k, v]) => k + '=' + v).join(' | ');
  if (!logBase) {
    logBase = new Map(rows.map(([k, v]) => [k, String(v)]));
    logPush('status', fmt(rows));
    return;
  }
  const changed = rows.filter(([k, v]) => logBase.get(k) !== String(v));
  if (changed.length) logPush('status', fmt(changed));
  logBase = new Map(rows.map(([k, v]) => [k, String(v)]));
}

// sober terminal column: bottom-right anchored, newest at the bottom, ink alpha =
// logCur x per-entry age fade (newest 0.9 -> oldest 0.35), scene tag dimmer; no
// glow, no border. The scene-change snapshot + the 2.5 s status cadence live here
// so EVERY path that reassigns `movement` (navigate, config load, restore) is
// logged exactly once.
function drawLog() {
  // MIDI note aggregation: a quiet gap closes the burst, continuous play flushes
  // every 10 s — one 'N midinotes in Xs' line instead of a line per note
  const dNow = Date.now();
  if (midiAgg && (dNow - midiAgg.tLast > MIDI_QUIET_MS || dNow - midiAgg.t0 >= MIDI_AGG_MS)) {
    const secs = Math.max(1, Math.round((midiAgg.tLast - midiAgg.t0) / 1000));
    logPush('event', midiAgg.n + (midiAgg.n === 1 ? ' midinote in ' : ' midinotes in ') + secs + 's');
    midiAgg = null;
  }
  // narrative beats: flush whichever are due (Date.now() -- the ticker below uses
  // millis(); never mix the two in one comparison)
  while (logQueue.length && logQueue[0].at <= dNow) {
    const b = logQueue.shift().build;
    logPush('event', typeof b === 'function' ? b() : b);
  }
  if (logScene === null) logScene = movement; // first frame: no boot event line
  else if (movement !== logScene) {
    logPush('event', logScene + ' -> ' + movement);
    logStatusPush();
    logScene = movement;
    logSceneEnter(movement); // the new scene's script replaces any pending one
  }
  logPhaseWatch();
  const nowMs = millis();
  if (nowMs - logTickNext >= 2500) { logTickNext = nowMs; logStatusPush(); }
  const now = nowMs / 1000;
  const dt = Math.min(0.1, Math.max(0, now - logPrev));
  logPrev = now;
  logCur += (logFade - logCur) * Math.min(1, dt * 24);
  if (Math.abs(logFade - logCur) < 0.02) logCur = logFade;
  if (logCur < 0.01) return;
  const show = logLines.slice(-LOG_SHOW);
  if (!show.length) return;
  const ctx = drawingContext;
  ctx.save();
  ctx.font = '16px Tamzen';
  ctx.textBaseline = 'top';
  // wrap every entry first: the column height decides the bottom-up start. An
  // entry whose text contains a newline is art: its first line is the caption
  // (wrapped / right-aligned like text), the remaining lines are the drawing,
  // left-aligned at the column's left edge and unwrapped so it keeps its geometry.
  const entries = show.map((ln) => {
    const tag = '[' + ln.scene + '] ';
    const nl = ln.text.indexOf('\n');
    const art = nl >= 0;
    const cap = art ? ln.text.slice(0, nl) : ln.text;
    const draw = art ? ln.text.slice(nl + 1).split('\n') : [];
    const body = (ln.kind === 'status' ? '# ' : '> ') + cap;
    return { ln, tag, art, draw, wrapped: titleWrap(ctx, tag + body, LOG_WRAP) };
  });
  let totalH = 0;
  entries.forEach((en) => { totalH += (en.wrapped.length + en.draw.length) * LOG_LINE + 4; });
  totalH -= 4;
  let y = H - 40 - totalH;
  const n = entries.length;
  entries.forEach((en, i) => {
    // age fade across the shown entries: oldest 0.35 -> newest 0.9
    const a = (n > 1 ? 0.35 + 0.55 * (i / (n - 1)) : 0.9) * logCur;
    const tagW = ctx.measureText(en.tag).width;
    en.wrapped.forEach((wl, wi) => {
      const ly = y + wi * LOG_LINE;
      if (wi === 0) {
        // dim scene tag + full-alpha remainder, right-aligned as one unit
        const x0 = W - LOG_MARG - ctx.measureText(wl).width;
        ctx.textAlign = 'left';
        ctx.globalAlpha = a * 0.55;
        ctx.fillStyle = artInk;
        ctx.fillText(en.tag, x0, ly);
        ctx.globalAlpha = a;
        ctx.fillText(wl.slice(en.tag.length), x0 + tagW, ly);
      } else {
        ctx.textAlign = 'right';
        ctx.globalAlpha = a;
        ctx.fillStyle = artInk;
        ctx.fillText(wl, W - LOG_MARG, ly);
      }
    });
    y += en.wrapped.length * LOG_LINE;
    if (en.art) {
      ctx.textAlign = 'left';
      ctx.globalAlpha = a;
      ctx.fillStyle = artInk;
      en.draw.forEach((dl, di) => ctx.fillText(dl, W - LOG_MARG - LOG_WRAP, y + di * LOG_LINE));
      y += en.draw.length * LOG_LINE;
    }
    y += 4;
  });
  ctx.restore();
}

function draw() {
  drawScene();
  drawSceneTitle();
  drawLog();
}

function titleWrap(ctx, text, maxW) {
  const words = text.split(' ');
  const lines = [];
  let cur = '';
  words.forEach((w) => {
    const t = cur ? cur + ' ' + w : w;
    if (cur && ctx.measureText(t).width > maxW) { lines.push(cur); cur = w; }
    else cur = t;
  });
  if (cur) lines.push(cur);
  return lines;
}

function drawSceneTitle() {
  const mvKey = SCENE_MV[movement];
  if (!mvKey) return;
  const now = millis() / 1000;
  const dt = Math.min(0.1, Math.max(0, now - stPrev));
  stPrev = now;
  if (titleKey !== movement) { titleKey = movement; titleCur = 0; subCur = 0; }
  // the drawn alpha tracks the faders essentially instantly (any easing this slow
  // made fast slider / MIDI moves lag seconds behind); only the scene-change
  // restart still reads as a fade
  titleCur += (titleFade - titleCur) * Math.min(1, dt * 24);
  subCur += (subFade - subCur) * Math.min(1, dt * 24);
  if (Math.abs(titleFade - titleCur) < 0.02) titleCur = titleFade;
  if (Math.abs(subFade - subCur) < 0.02) subCur = subFade;
  if (titleCur < 0.01 && titleFade < 0.01 && subCur < 0.01 && subFade < 0.01) return;
  const ctx = drawingContext;
  const mv = MV_TEXT[mvKey];
  const tr = TR_TEXT[movement];
  const hasVT = document.fonts && document.fonts.check && document.fonts.check('128px VT323');
  const x = 44;
  let y = 40;
  ctx.save();
  ctx.textBaseline = 'top';
  // movement title — really big, VT323, with the glitch bursts
  if (titleCur > 0.01) {
    ctx.globalAlpha = titleCur;
    ctx.fillStyle = artInk;
    let fs = 128;
    ctx.font = fs + 'px ' + (hasVT ? 'VT323' : 'Tamzen');
    while (ctx.measureText(mv[0]).width > W - 90 && fs > 40) { fs -= 4; ctx.font = fs + 'px ' + (hasVT ? 'VT323' : 'Tamzen'); }
    const tw = ctx.measureText(mv[0]).width;
    if (now > glitchNext) { glitchUntil = now + 0.08 + Math.random() * 0.12; glitchNext = now + 0.6 + Math.random() * 2.2; }
    const gl = now < glitchUntil;
    if (!gl) {
      ctx.fillText(mv[0], x, y);
    } else {
      const slices = 4 + Math.floor(Math.random() * 3);
      for (let s = 0; s < slices; s++) {
        const y0 = y + (s / slices) * fs;
        const sh = fs / slices + 1;
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, y0, W, sh);
        ctx.clip();
        ctx.fillText(mv[0], x + (Math.random() * 2 - 1) * 26, y);
        ctx.restore();
      }
      if (Math.random() < 0.3) {
        ctx.globalAlpha = titleCur * 0.35;
        ctx.fillText(mv[0], x + 6, y);
        ctx.globalAlpha = titleCur;
      }
    }
    y += fs + 14;
    // track title — somewhat big, same face
    if (tr) {
      let fs2 = 40;
      ctx.font = fs2 + 'px ' + (hasVT ? 'VT323' : 'Tamzen');
      while (ctx.measureText(tr[0]).width > W - 90 && fs2 > 20) { fs2 -= 2; ctx.font = fs2 + 'px ' + (hasVT ? 'VT323' : 'Tamzen'); }
      ctx.fillText(tr[0], x, y);
      y += fs2 + 20;
    } else y += 6;
  } else if (tr) y += 6;
  // subtext — the movement quote (rather big) then the track note (small, legible),
  // anchored BOTTOM-LEFT so fading the title out never moves it; a ground-colour
  // plate with a hairline frame keeps it legible over the art without a third
  // palette colour
  if (subCur > 0.01) {
    ctx.globalAlpha = subCur;
    ctx.fillStyle = artInk;
    const subW = 640;
    ctx.font = '20px Tamzen';
    const qLines = titleWrap(ctx, mv[1], subW);
    ctx.font = '16px Tamzen';
    const nLines = tr ? titleWrap(ctx, tr[1], subW) : [];
    let blockW = 0;
    ctx.font = '20px Tamzen';
    qLines.forEach((l) => { blockW = Math.max(blockW, ctx.measureText(l).width); });
    ctx.font = '16px Tamzen';
    nLines.forEach((l) => { blockW = Math.max(blockW, ctx.measureText(l).width); });
    const blockH = qLines.length * 24 + (nLines.length ? 8 + nLines.length * 19 : 0);
    let yy = H - 40 - blockH;
    ctx.save();
    ctx.globalAlpha = subCur * 0.75;
    ctx.fillStyle = artBg;
    ctx.fillRect(x - 14, yy - 10, blockW + 28, blockH + 20);
    ctx.globalAlpha = subCur * 0.4;
    ctx.strokeStyle = artInk;
    ctx.lineWidth = 1;
    ctx.strokeRect(x - 13.5, yy - 9.5, blockW + 27, blockH + 19);
    ctx.restore();
    ctx.globalAlpha = subCur;
    ctx.fillStyle = artInk;
    ctx.font = '20px Tamzen';
    qLines.forEach((ln) => { ctx.fillText(ln, x, yy); yy += 24; });
    yy += 8;
    if (tr) {
      ctx.font = '16px Tamzen';
      nLines.forEach((ln) => { ctx.fillText(ln, x, yy); yy += 19; });
    }
  }
  ctx.restore();
}

window.AlignmentTree = { MOVEMENTS, ORDER, regen, saveSVG, get prims() { return prims; }, get seed() { return seed; }, get movement() { return movement; }, get tParam() { return tParam; }, get rot() { return rotCtl.which; }, get rotAngles() { return rotAngles; }, get rotAxes() { return rotAxes; }, get rotVel() { return rotVel; }, get rotVoice() { return rotVoice; }, get camFit() { return camFitEnv.s; }, get camM() { return camM; }, get midi() { return { id: midiPortId, name: midiName }; }, get abl() { return abl; }, get ablPalette() { return ablPalette; }, get camJit() { return camJit; }, get camPresets() { return camPresets; }, get camScene() { return camScene; }, get camZoom() { return camM.dolly; }, get midiPorts() { return { rot: midiPort, jit: midiJitPort, cc: midiJitCcPort }; }, get slp() { return slp; }, get dep() { return dep; }, get vect() { return vect; }, get vectCtl() { return vectCtl; }, get snapshots() { return snapshots; }, get camDbg() { return { s: camFitEnv.s, cx: camCenterCur.x, cy: camCenterCur.y, dist: camDistCur, mix: camCloseMix, pose: camPoseCur ? { yaw: camPoseCur.yaw, pitch: camPoseCur.pitch, f: camPoseCur.f, dist: camPoseCur.dist } : null, out: camLastOut ? camLastOut.length : 0, out0: camLastOut && camLastOut[0] ? { a: camLastOut[0].a, b: camLastOut[0].b } : null, tgt: camDbgT }; } };