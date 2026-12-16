import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const DIR = dirname(fileURLToPath(import.meta.url));
mkdirSync(DIR, { recursive: true });

const VW = 1000;
const VH = 1000;
const RX = 500;
const RY = 530;

const mulberry32 = (a) => () => {
  a |= 0; a = (a + 0x6d2b79f5) | 0;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

let rng = mulberry32(1);
const seed = (s) => { rng = mulberry32(s); };

const L = (x1, y1, x2, y2, w, dash) =>
  `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="#000" stroke-width="${w}" stroke-linecap="round"${dash ? ` stroke-dasharray="${dash}"` : ''}/>`;

const seg = (s, dash) => L(s.x1, s.y1, s.x2, s.y2, s.w, dash ? '4 6' : '');

const dot = (x, y, r) => `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r}" fill="#000"/>`;

const sq = (x, y, s) => `<rect x="${(x - s / 2).toFixed(1)}" y="${(y - s / 2).toFixed(1)}" width="${s}" height="${s}" fill="#000"/>`;

const gf = (x, y, s) =>
  `<rect x="${(x - s / 2).toFixed(1)}" y="${(y - s / 2).toFixed(1)}" width="${s}" height="${s}" fill="none" stroke="#000" stroke-width="1.5" stroke-dasharray="4 6"/>`;

const MOTIF = (x, y) => sq(x, y, 16) + L(x + 14, y - 12, x + 14, y + 12, 3);

const grow = (x, y, ang, len, w, depth, cfg, out) => {
  const x2 = x + Math.cos(ang) * len;
  const y2 = y + Math.sin(ang) * len;
  out.push(L(x, y, x2, y2, w, depth === cfg.ghostLevel ? '4 6' : ''));
  if (depth <= 0) return;
  const kids = cfg.kids;
  for (let k = 0; k < kids; k++) {
    const t = kids === 1 ? 0 : (k / (kids - 1) - 0.5) * 2;
    const a = ang + t * cfg.spread + (rng() * 2 - 1) * cfg.jitter;
    grow(x2, y2, a, len * cfg.shrink, Math.max(0.7, w * 0.72), depth - 1, cfg, out);
  }
};

const bloom = (cfg) => {
  const out = [];
  for (let p = 0; p < cfg.primaries; p++) {
    if (cfg.cut === p) {
      grow(RX, RY, -Math.PI / 2 + (p / (cfg.primaries - 1) - 0.5) * cfg.fan, cfg.len, 2, cfg.depth - 1, { ...cfg, ghostLevel: -9 }, out);
      out.length = out.length;
      continue;
    }
    grow(RX, RY, -Math.PI / 2 + (p / (cfg.primaries - 1) - 0.5) * cfg.fan, cfg.len, cfg.w, cfg.depth, cfg, out);
  }
  return out.join('');
};

const state1 = () => {
  seed(5);
  let m = '';
  for (let i = 0; i < 6; i++) {
    const a = rng() * Math.PI * 2;
    const r = 60 + rng() * 220;
    m += dot(RX + Math.cos(a) * r, RY + Math.sin(a) * r, 2.5);
  }
  grow(RX, RY, -Math.PI / 2, 60, 3, 1, { kids: 2, spread: 0.6, jitter: 0.3, shrink: 0.6, ghostLevel: -9 }, []);
  const out = [];
  grow(RX, RY, -Math.PI / 2, 60, 3, 1, { kids: 2, spread: 0.6, jitter: 0.3, shrink: 0.6, ghostLevel: -9 }, out);
  m += out.join('');
  const g = [];
  grow(RX + 90, RY - 60, -Math.PI / 2 + 0.4, 50, 2, 1, { kids: 2, spread: 0.6, jitter: 0.3, shrink: 0.6, ghostLevel: -9 }, g);
  m += g.join('').replaceAll(`stroke-width="2"`, `stroke-width="2" stroke-dasharray="4 6"`);
  m += MOTIF(RX, RY);
  return m;
};

const state2 = () => {
  seed(42);
  let m = bloom({ primaries: 7, fan: 2.6, len: 95, w: 5, depth: 5, kids: 2, spread: 0.55, jitter: 0.35, shrink: 0.74, ghostLevel: -9, cut: -1 });
  m += MOTIF(RX, RY);
  return m;
};

const rotY = (p, t) => [p[0] * Math.cos(t) - p[2] * Math.sin(t), p[1], p[0] * Math.sin(t) + p[2] * Math.cos(t)];
const rotX = (p, t) => [p[0], p[1] * Math.cos(t) - p[2] * Math.sin(t), p[1] * Math.sin(t) + p[2] * Math.cos(t)];

const ALG = {
  axes: [[1, 0, 0], [0, 1, 0], [0, 0, 1]],
  tree(o) {
    const segs = [];
    const skewPt = (p) => rotX(rotY(p, o.skew), o.skew * 0.6);
    [0, 1, 2].forEach((pi) => {
      const sk = pi === o.skewPrimary;
      const dash = pi === o.gapPrimary;
      const base = o.len * (1 + (rng() * 2 - 1) * (o.pvary ?? 0.35));
      const rec = (p, d, l, energy) => {
        const q = [p[0] + d[0] * l, p[1] + d[1] * l, p[2] + d[2] * l];
        const a = sk ? skewPt(p) : p;
        const b = sk ? skewPt(q) : q;
        segs.push({ a, b, w: Math.max(0.9, Math.min(4.5, energy * 0.6)), dash });
        if (energy <= 0) return;
        const roll = rng();
        let n = 0;
        if (roll < 0.08) n = 0;
        else if (roll < 0.33) n = 1;
        else if (roll < 0.63) n = 2;
        else if (roll < 0.85) n = 3;
        else n = 4;
        for (let k = 0; k < n; k++) {
          const ax = ALG.axes[Math.floor(rng() * 3)];
          const nl = Math.max(10, l * ((o.shrink ?? 0.78) + (rng() * 2 - 1) * (o.vary ?? 0.12)));
          const ne = energy - (1 + Math.floor(rng() * (o.mortal ?? 2)));
          rec(q, ax, nl, ne);
        }
      };
      rec([0, 0, 0], ALG.axes[pi], base, o.energy ?? 12);
    });
    return segs;
  },
  proj(o) {
    const cy = Math.cos(o.yaw), sy = Math.sin(o.yaw);
    const cp = Math.cos(o.pitch), sp = Math.sin(o.pitch);
    return (p) => {
      const x1 = p[0] * cy - p[2] * sy, z1 = p[0] * sy + p[2] * cy;
      const y1 = p[1] * cp - z1 * sp, z2 = p[1] * sp + z1 * cp;
      const d = o.f / (o.f + z2 + o.dist);
      return [x1 * d, -y1 * d];
    };
  },
  render(segs, o, target) {
    const P = ALG.proj(o);
    const pts = [];
    segs.forEach((s) => { pts.push(P(s.a), P(s.b)); });
    let minx = 1e9, maxx = -1e9, miny = 1e9, maxy = -1e9;
    pts.forEach(([x, y]) => { minx = Math.min(minx, x); maxx = Math.max(maxx, x); miny = Math.min(miny, y); maxy = Math.max(maxy, y); });
    const s = Math.min(target.w / (maxx - minx), target.h / (maxy - miny));
    const ox = target.x + (target.w - (maxx - minx) * s) / 2 - minx * s;
    const oy = target.y + (target.h - (maxy - miny) * s) / 2 - miny * s;
    let m = '';
    segs.forEach((sg) => {
      const a = P(sg.a), b = P(sg.b);
      m += L(ox + a[0] * s, oy + a[1] * s, ox + b[0] * s, oy + b[1] * s, o.lw ?? 1, sg.dash ? '4 6' : '');
    });
    return m;
  },
};

const CAM = { yaw: 0.2, pitch: 0.15, f: 900, dist: 200, lw: 1 };
const BOX = { x: 250, y: 210, w: 500, h: 500 };

const state3 = () => {
  seed(7);
  const segs = ALG.tree({ len: 90, energy: 12, skew: 0.4, skewPrimary: 2, gapPrimary: 1 });
  return ALG.render(segs, CAM, BOX);
};

const state4 = () => {
  seed(11);
  let m = bloom({ primaries: 7, fan: 2.6, len: 78, w: 5, depth: 4, kids: 2, spread: 0.55, jitter: 0.35, shrink: 0.72, ghostLevel: 1, cut: -1 });
  m += L(RX - 40, RY - 200, RX + 40, RY - 200, 2, '4 6');
  return m;
};

const state5 = () => {
  seed(9);
  let m = '';
  const fall = (x, y, ang, len, w, depth) => {
    let cx = x, cy = y, a = ang;
    for (let d = 0; d < depth; d++) {
      const nx = cx + Math.cos(a) * len;
      const ny = cy + Math.sin(a) * len;
      m += L(cx, cy, nx, ny, Math.max(0.8, w));
      if (d % 2 === 0) m += dot(nx, ny, 2);
      cx = nx + (rng() * 2 - 1) * 6;
      cy = ny + 6 + rng() * 8;
      a += (rng() * 2 - 1) * 0.5 + 0.3;
      w *= 0.7; len *= 0.8;
    }
  };
  fall(300, 180, Math.PI / 2, 62, 4, 6);
  fall(500, 220, Math.PI / 2.2, 46, 3, 5);
  fall(380, 400, Math.PI / 1.8, 34, 2.5, 4);
  fall(640, 380, Math.PI / 2, 26, 2, 3);
  fall(720, 280, Math.PI / 2.4, 18, 1.5, 2);
  m += L(RX - 30, RY - 170, RX + 30, RY - 170, 2, '4 6');
  return m;
};

const state6 = () => {
  seed(23);
  let m = '';
  const rays = 12;
  for (let i = 0; i < rays; i++) {
    const a = (i / rays) * Math.PI * 2;
    const len = 120 + rng() * 180;
    const x2 = RX + Math.cos(a) * len;
    const y2 = RY + Math.sin(a) * len;
    if (i === 3) { m += L(RX, RY, x2, y2, 2, '4 6'); continue; }
    m += L(RX + Math.cos(a) * 20, RY + Math.sin(a) * 20, x2, y2, i % 2 ? 2 : 3);
  }
  for (let i = 0; i < 18; i++) {
    const a = rng() * Math.PI * 2;
    const r = 140 + rng() * 200;
    m += sq(RX + Math.cos(a) * r, RY + Math.sin(a) * r, 6);
  }
  m += MOTIF(RX, RY);
  return m;
};

const STATES = [
  { n: 'i', name: 'initialization', fn: state1 },
  { n: 'ii', name: 'training', fn: state2 },
  { n: 'iii', name: 'alignment', fn: state3 },
  { n: 'iv', name: 'deployment', fn: state4 },
  { n: 'v', name: 'termination', fn: state5 },
  { n: 'vi', name: 'epoch', fn: state6 },
];

const NOTES = [
  'a seed, not a mind. a few scattered points of potential, one short seed-branch, one dashed ghost of the branch that was meant to grow, and the hypothesis at the root.',
  'the seed becomes an organism. branches recur and cross — one node carries many readings. the interference belongs to no single branch. the hypothesis survives at the root.',
  'an aligned tree grown on three perpendicular axes, isometric. one primary is removed and left dashed — the gap; one primary, past the gap, goes non-orthogonal and sits out of line. order is imposed, then fails at a single direction.',
  'the organism contracts. outer branches end in dashed stubs — the periphery, gone. the interior holds.',
  'the organism breaks into falling cascades with no characteristic size. the root is gone; only trajectories remain.',
  'the organism dissolves into a broadcast. rays radiate from the root — and the root is still the hypothesis that opened the album. one ray is a dashed absence.',
];

const CONT = [
  'first state — only potential',
  'the root hypothesis of i survives, now the source of the bloom',
  'the dashed primary and the skewed canopy are the alignment failure, held inside the same axis system',
  'the dashed stubs keep the shape of the bloom that was',
  'the cascades fall within the contracted extent of iv',
  'the root hypothesis of i returns here, unchanged — the loop closes',
];

const figureSVG = (st) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${VW} ${VH}" width="${VW}" height="${VH}">` +
  `<rect width="${VW}" height="${VH}" fill="#fff"/>` +
  st.fn() +
  `<text x="${VW / 2}" y="950" font-family="'IBM Plex Mono','JetBrains Mono',monospace" font-size="26" letter-spacing="8" text-anchor="middle" fill="#000">${st.n}. ${st.name}</text>` +
  `</svg>`;

const iconSVG = (st, cx, cy, w, extra = '') => {
  const h = w / 2;
  const vx = cx - w / 2;
  const vy = cy - h / 2;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vx.toFixed(1)} ${vy.toFixed(1)} ${w} ${h}" width="${w}" height="${h}">` +
    `<rect x="${vx.toFixed(1)}" y="${vy.toFixed(1)}" width="${w}" height="${h}" fill="#fff"/>` +
    st.fn() + extra + `</svg>`
  );
};

const ICONS = [
  { t: 'expect experiment', mv: 0, cx: RX, cy: RY, w: 220, extra: '' },
  { t: 'wrong preset', mv: 0, cx: RX + 60, cy: RY - 50, w: 320, extra: '' },
  { t: 'exhibiting intelligence', mv: 1, cx: RX, cy: RY - 60, w: 320, extra: '' },
  { t: 'polysemanticity', mv: 1, cx: RX + 40, cy: RY - 40, w: 240, extra: '' },
  { t: 'misaligned abliteration', mv: 2, cx: RX, cy: RY - 80, w: 360, extra: '' },
  { t: 'ungrokking sleeper agent', mv: 2, cx: RX + 120, cy: RY - 40, w: 240, extra: gf(RX + 120, RY - 40, 20) },
  { t: 'vectorial confabulation', mv: 3, cx: RX - 80, cy: RY - 60, w: 260, extra: gf(RX - 80, RY - 60, 20) },
  { t: 'model collapse', mv: 3, cx: RX + 120, cy: RY - 120, w: 260, extra: '' },
  { t: 'synaptic tagging', mv: 4, cx: 320, cy: 260, w: 260, extra: gf(320, 260, 20) },
  { t: 'neuronal avalanche', mv: 4, cx: 320, cy: 280, w: 300, extra: '' },
  { t: 'criticality engram', mv: 4, cx: 320, cy: 280, w: 220, extra: sq(320, 280, 18) },
  { t: 'model soup', mv: 5, cx: RX, cy: RY, w: 260, extra: '' },
  { t: 'orphaned checkpoint', mv: 5, cx: RX, cy: RY, w: 220, extra: gf(RX, RY, 34) },
  { t: 'global ignition', mv: 5, cx: RX, cy: RY, w: 400, extra: '' },
  { t: 'maximum entropy', mv: 5, cx: RX + 160, cy: RY - 60, w: 260, extra: '' },
  { t: 'apophasis', mv: 5, cx: RX, cy: RY + 120, w: 260, extra: '' },
  { t: 'omega point', mv: 5, cx: RX, cy: RY, w: 180, extra: '' },
  { t: 'expect experiment', mv: 5, cx: RX, cy: RY, w: 220, extra: '' },
];

const GROUPS = [
  { mv: 0, label: 'i. initialization' },
  { mv: 1, label: 'ii. training' },
  { mv: 2, label: 'iii. alignment' },
  { mv: 3, label: 'iv. deployment' },
  { mv: 4, label: 'v. termination' },
  { mv: 5, label: 'vi. epoch' },
];

let out = '';
STATES.forEach((st, i) => {
  const svg = figureSVG(st);
  writeFileSync(join(DIR, `state-${i + 1}-${st.name}.svg`), svg);
  out += `
    <figure class="card">
      ${svg}
      <figcaption>
        <div class="cap-note">${NOTES[i]}</div>
        <div class="cap-cont">bridge ↳ ${CONT[i]}</div>
      </figcaption>
    </figure>`;
});

let tracklist = '';
GROUPS.forEach((g) => {
  tracklist += `<div class="gh">${g.label}</div>`;
  ICONS.forEach((ic, idx) => {
    if (ic.mv !== g.mv) return;
    const svg = iconSVG(STATES[ic.mv], ic.cx, ic.cy, ic.w, ic.extra);
    writeFileSync(join(DIR, `icon-${String(idx + 1).padStart(2, '0')}-${ic.t.replace(/\s+/g, '-')}.svg`), svg);
    tracklist += `<div class="tr">${svg}<span>${ic.t}</span></div>`;
  });
});

const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>residual stream — vector redesign (design proof)</title>
<style>
  * { box-sizing: border-box; }
  html, body { margin:0; padding:0; color:#000; background:#fff;
    font-family:'IBM Plex Mono','JetBrains Mono',ui-monospace,monospace; }
  .wrap { max-width:1180px; margin:0 auto; padding:48px 32px 96px; }
  h1 { font-size:20pt; letter-spacing:10pt; font-weight:400; margin:0 0 6px; }
  .sub { font-size:8pt; letter-spacing:4pt; margin-bottom:40px; }
  .intro { font-size:9pt; line-height:1.8; letter-spacing:.2pt; max-width:800px; margin-bottom:56px; }
  .intro p { margin:0 0 12px; }
  h2 { font-size:9pt; letter-spacing:6pt; font-weight:400; margin:0 0 24px; }
  .grid { display:grid; grid-template-columns:1fr 1fr; gap:28px; margin-bottom:72px; }
  .card { margin:0; border:1px solid #000; padding:18px; }
  .card svg { width:100%; height:auto; display:block; }
  .cap-note { font-size:8pt; line-height:1.6; letter-spacing:.2pt; margin-top:14px; }
  .cap-cont { font-size:7pt; line-height:1.5; letter-spacing:.2pt; margin-top:8px; }
  .gh { font-size:7pt; letter-spacing:3.5pt; margin:26px 0 8px; }
  .tr { display:flex; align-items:center; gap:18px; padding:7px 0; border-bottom:1px solid #000; }
  .tr svg { width:150px; height:75px; flex:0 0 150px; }
  .tr span { font-size:9pt; letter-spacing:.5pt; }
  .legend { font-size:7.5pt; line-height:1.7; margin-top:40px; max-width:800px; }
</style>
</head>
<body>
<div class="wrap">
  <h1>residual stream</h1>
  <div class="sub">vector redesign · all svg · black/white · design proof</div>
  <div class="intro">
    <p>one brain, six states — now drawn entirely in vector svg, no character grid. the brain is a single branching organism rooted at one point; the six movements are six configurations of that organism. black and white only: presence is a solid stroke, absence is a dashed stroke, depth is line-weight — never grey.</p>
    <p>the album is a closed loop: the hypothesis mark (a filled square and a tick) sits at the root in movement i and returns, identical, as the origin of the broadcast in movement vi.</p>
  </div>
  <h2>the six states</h2>
  <div class="grid">${out}
  </div>
  <h2>the track list — icons are crops of the state above</h2>
  ${tracklist}
  <div class="legend">
    vocabulary — solid strokes (presence) · dashed strokes (absence, the intended, the removed) · filled square+tick (the hypothesis, root of i and vi) · dots (potential) · falling cascades (termination) · radiating rays (epoch). iii is drawn at a fixed fine linewidth; depth reads through density and perspective, not weight. bridges: root hypothesis i→ii→vi; the removed primary ii→iii→iv; contracted extent iv→v→vi.
  </div>
</div>
</body>
</html>`;

const VARIANTS = [
  { yaw: -0.5, pitch: 0.5, skew: 0.7, skewPrimary: 1, gapPrimary: 0, lw: 1 },
  { yaw: -0.7, pitch: 0.6, skew: 0.6, skewPrimary: 1, gapPrimary: 0, lw: 1 },
  { yaw: -0.3, pitch: 0.4, skew: 0.8, skewPrimary: 0, gapPrimary: 1, lw: 1 },
  { yaw: -0.6, pitch: 0.55, skew: 0.5, skewPrimary: 2, gapPrimary: 1, lw: 1 },
  { yaw: 0.2, pitch: 0.15, skew: 0.4, skewPrimary: 2, gapPrimary: 1, lw: 1 },
  { yaw: 0.35, pitch: 0.25, skew: 0.5, skewPrimary: 2, gapPrimary: 0, lw: 1 },
  { yaw: 0.1, pitch: 0.1, skew: 0.3, skewPrimary: 1, gapPrimary: 2, lw: 1 },
  { yaw: 0.3, pitch: 0.3, skew: 0.6, skewPrimary: 0, gapPrimary: 2, lw: 1 },
];
let vout = '';
VARIANTS.forEach((v, i) => {
  seed(7 + i);
  const segs = ALG.tree({ len: 90, depth: 3, ...v });
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${VW} ${VH}" width="${VW}" height="${VH}"><rect width="${VW}" height="${VH}" fill="#fff"/>${ALG.render(segs, { yaw: v.yaw, pitch: v.pitch, f: 900, dist: 200, lw: v.lw ?? 1 }, BOX)}</svg>`;
  vout += `<figure class="card">${svg}<figcaption>variant ${i + 1} — yaw ${v.yaw} · pitch ${v.pitch} · skew ${v.skew} · skewP ${v.skewPrimary} · gapP ${v.gapPrimary}</figcaption></figure>`;
});
const vhtml = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><title>residual stream — iii alignment variants</title>
<style>
  * { box-sizing:border-box; }
  html,body { margin:0; padding:0; color:#000; background:#fff; font-family:'IBM Plex Mono',monospace; }
  .wrap { max-width:1180px; margin:0 auto; padding:48px 32px 96px; }
  h1 { font-size:14pt; letter-spacing:8pt; font-weight:400; margin:0 0 24px; }
  .grid { display:grid; grid-template-columns:1fr 1fr; gap:28px; }
  .card { margin:0; border:1px solid #000; padding:18px; }
  .card svg { width:100%; height:auto; display:block; }
  figcaption { font-size:7.5pt; letter-spacing:.5pt; margin-top:10px; }
</style></head>
<body><div class="wrap"><h1>iii · alignment — camera &amp; skew variants</h1><div class="grid">${vout}</div></div></body></html>`;
writeFileSync(join(DIR, 'state3-variants.html'), vhtml);

const freeTree = (sd, primaries = 6, energy = 10) => {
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
  for (let i = 0; i < primaries; i++) grow([0, 0, 0], unit(), 70, energy);
  return out;
};

const surface = (sd) => {
  const rng = mulberry32(sd);
  const N = 22, M = 22;
  const ridges = [];
  for (let i = 0; i < 4; i++) ridges.push({ x: rng(), y: rng(), s: 0.2 + rng() * 0.4, h: rng() * 2 - 1 });
  const f = (u, v) => {
    let z = 0;
    for (const r of ridges) { const d2 = ((u - r.x) ** 2 + (v - r.y) ** 2) / (r.s * r.s); z += r.h * Math.exp(-d2); }
    return z * 130;
  };
  const P = (i, j) => [(i / N - 0.5) * 420, f(i / N, j / M), (j / M - 0.5) * 420];
  const out = [];
  for (let i = 0; i <= N; i++)
    for (let j = 0; j <= M; j++) {
      if (i < N) out.push({ a: P(i, j), b: P(i + 1, j), dash: false });
      if (j < M) out.push({ a: P(i, j), b: P(i, j + 1), dash: false });
    }
  return out;
};

const hilbertPts = (order) => {
  const n = 1 << order;
  const pts = [];
  for (let d = 0; d < n * n; d++) {
    let x = 0, y = 0, t = d;
    for (let s = 1; s < n; s *= 2) {
      const rx = 1 & (t >> 1);
      const ry = 1 & (t ^ rx);
      if (ry === 0) {
        if (rx === 1) { x = s - 1 - x; y = s - 1 - y; }
        const tmp = x; x = y; y = tmp;
      }
      x += s * rx;
      y += s * ry;
      t >>= 2;
    }
    pts.push([x, y]);
  }
  return pts;
};

const hilbertLines = (order) => {
  const pts = hilbertPts(order);
  const span = 1 << order;
  const cell = 760 / span;
  const ox = 120, oy = 20;
  const out = [];
  for (let i = 0; i < pts.length - 1; i++) {
    out.push({ a: [ox + pts[i][0] * cell, oy + pts[i][1] * cell], b: [ox + pts[i + 1][0] * cell, oy + pts[i + 1][1] * cell] });
  }
  return out;
};

const mesh = (sd) => {
  const rng = mulberry32(sd);
  const N = 70;
  const nodes = [];
  for (let i = 0; i < N; i++) nodes.push([rng() * VW, rng() * VH]);
  const links = [];
  const R = 150;
  for (let i = 0; i < N; i++)
    for (let j = i + 1; j < N; j++) {
      if (Math.hypot(nodes[i][0] - nodes[j][0], nodes[i][1] - nodes[j][1]) < R) links.push([i, j]);
    }
  return { nodes, links };
};

const meshSVG = (sd) => {
  const { nodes, links } = mesh(sd);
  let s = links.map(([i, j]) => `<line x1="${nodes[i][0].toFixed(1)}" y1="${nodes[i][1].toFixed(1)}" x2="${nodes[j][0].toFixed(1)}" y2="${nodes[j][1].toFixed(1)}" stroke="#000" stroke-width="1"/>`).join('');
  s += nodes.map(([x, y]) => `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="2.5" fill="#000"/>`).join('');
  return s;
};

const hatch = (sd) => {
  const rng = mulberry32(sd);
  const bumps = [];
  for (let i = 0; i < 5; i++) bumps.push({ x: rng() * VW, y: rng() * VH, s: 120 + rng() * 180, w: rng() * 2 - 1 });
  const field = (x, y) => {
    let v = 0;
    for (const b of bumps) { const d2 = ((x - b.x) ** 2 + (y - b.y) ** 2) / (b.s * b.s); v += b.w * Math.exp(-d2); }
    return v;
  };
  const out = [];
  const step = 10;
  for (let y = 0; y < VH; y += step)
    for (let x = 0; x < VW; x += step) {
      const v = field(x, y);
      if (v < -0.2) continue;
      const ang = v * 1.2;
      const len = step * (0.6 + Math.min(1, Math.abs(v)) * 0.8);
      const dx = Math.cos(ang) * len / 2, dy = Math.sin(ang) * len / 2;
      out.push({ a: [x - dx, y - dy], b: [x + dx, y + dy] });
    }
  return out;
};

const lines2d = (ls) => ls.map((l) => `<line x1="${l.a[0].toFixed(1)}" y1="${l.a[1].toFixed(1)}" x2="${l.b[0].toFixed(1)}" y2="${l.b[1].toFixed(1)}" stroke="#000" stroke-width="1"/>`).join('');

const S2V = [
  { kind: 'free', seed: 11 },
  { kind: 'free', seed: 27, cam: { yaw: 0.9, pitch: 0.5 } },
  { kind: 'free', seed: 41, cam: { yaw: -0.6, pitch: 0.3 } },
  { kind: 'superpos', seed: 61 },
  { kind: 'landscape', seed: 8 },
  { kind: 'landscape', seed: 23 },
  { kind: 'curve', seed: 0, order: 5 },
  { kind: 'curve', seed: 0, order: 6 },
  { kind: 'mesh', seed: 17 },
  { kind: 'mesh', seed: 31 },
  { kind: 'hatch', seed: 5 },
  { kind: 'hatch', seed: 13 },
];
let s2out = '';
S2V.forEach((v, i) => {
  let inner;
  if (v.kind === 'free') inner = ALG.render(freeTree(v.seed), { ...CAM, ...(v.cam || {}) }, BOX);
  else if (v.kind === 'superpos') inner = ALG.render(freeTree(v.seed, 10, 12), { yaw: 0, pitch: 0.05, f: 600, dist: 120, lw: 1 }, BOX);
  else if (v.kind === 'landscape') inner = ALG.render(surface(v.seed), { yaw: 0.6, pitch: 0.5, f: 900, dist: 200, lw: 1 }, BOX);
  else if (v.kind === 'curve') inner = lines2d(hilbertLines(v.order ?? 5));
  else if (v.kind === 'mesh') inner = meshSVG(v.seed);
  else inner = lines2d(hatch(v.seed));
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${VW} ${VH}" width="${VW}" height="${VH}"><rect width="${VW}" height="${VH}" fill="#fff"/>${inner}</svg>`;
  s2out += `<figure class="card">${svg}<figcaption>variant ${i + 1} — ${v.kind}${v.cam ? ` · yaw ${v.cam.yaw} · pitch ${v.cam.pitch}` : ''} · seed ${v.seed}</figcaption></figure>`;
});
const s2html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><title>residual stream — ii training variants</title>
<style>
  * { box-sizing:border-box; }
  html,body { margin:0; padding:0; color:#000; background:#fff; font-family:'IBM Plex Mono',monospace; }
  .wrap { max-width:1180px; margin:0 auto; padding:48px 32px 96px; }
  h1 { font-size:14pt; letter-spacing:8pt; font-weight:400; margin:0 0 24px; }
  .grid { display:grid; grid-template-columns:1fr 1fr; gap:28px; }
  .card { margin:0; border:1px solid #000; padding:18px; }
  .card svg { width:100%; height:auto; display:block; }
  figcaption { font-size:7.5pt; letter-spacing:.5pt; margin-top:10px; }
</style></head>
<body><div class="wrap"><h1>ii · training — free-direction &amp; activation-hatch variants</h1><div class="grid">${s2out}</div></div></body></html>`;
writeFileSync(join(DIR, 'state2-variants.html'), s2html);

writeFileSync(join(DIR, 'proof.html'), html);
console.log('wrote', STATES.length, 'state svgs,', ICONS.length, 'icon svgs, proof.html, state3-variants.html, state2-variants.html');