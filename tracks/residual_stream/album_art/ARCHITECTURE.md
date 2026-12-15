# residual stream — album art architecture

Working doc for the `residual_stream` album artwork. Read this before adding a
movement, a variant, or a transition, so every piece keeps the same language,
style, and structure.

---

## 1. the concept (what the art is saying)

- **One brain, six movements.** The album is a single system (a model) seen in six
  states: `i initialization → ii training → iii alignment → iv deployment →
  v termination → vi epoch`.
- **Closed loop.** `expect experiment` opens movement i and closes movement vi.
  The hypothesis motif (filled square + tick, `#|`) sits at the root in i and
  returns identical in vi. The loop must stay visible in the art, not just the
  track list.
- **Bridges.** Every state keeps a trace of the previous one (a surviving glyph,
  a removed primary, a contracted extent), so the metamorphosis is legible.
- **Black / white only.** No grey, no opacity. Presence = solid stroke.
  Absence / the-intended / the-removed = **dashed stroke** (`4 6`). Depth reads
  through *density and perspective*, never line weight (linewidth is fixed fine).
- **History of the look.** It started as an ASCII character grid, was rejected as
  too coarse, and pivoted to **all-vector SVG**: one branching/field organism per
  movement. The ASCII experiments live in `old design/` for reference only.

---

## 2. directory layout

```
album_art/
  albumart.md            # the original chat transcript / idea history
  old design/            # superseded lattice-v3 proof (reference only)
  ARCHITECTURE.md        # this doc
  redesign/
    generate.mjs         # SOURCE OF TRUTH for static art (node ESM generator)
    proof.html           # generated: six states + track list (review doc)
    state-1-initialization.svg … state-6-epoch.svg   # the six movement figures
    icon-01-…-18-….svg  # per-track crop icons for the track list
    state2-variants.html # ii exploration sheet (free / hatch / superpos / …)
    state3-variants.html # iii camera & skew variants sheet
    state-3-alignment-fullsize.png   # locked iii, rendered 2x
    p5/
      index.html         # live host page (controls)
      sketch.js          # SOURCE OF TRUTH for live/interactive art
      style.css          # black/white chrome
```

Two sources of truth, kept in sync by hand:

- **`redesign/generate.mjs`** — writes all static SVG/HTML. Run `node generate.mjs`.
- **`redesign/p5/sketch.js`** — the live, seedable, interactive version.

When you add or change a movement, implement its builder in **both**, using the
identical formula and seed, so the static figure and the live sketch match.

---

## 3. coding style & structure (follow this for every piece)

### 3.1 generator (`generate.mjs`)
- Single ES-module file. Pure functions; the only side effects are the
  `writeFileSync` calls at the bottom.
- **Seeded RNG only.** `mulberry32(seed)`. Never `Math.random` inside a builder —
  the same seed must always reproduce the same image. (p5's *regen* button may
  pick a new random seed, but drawing stays seed-deterministic.)
- **Virtual canvas `1000 × 800`.** All geometry lives in this space; a bbox-fit
  helper centers/scales a figure into a target box (`ALG.render`, `fit3`).
- **Primitives are plain objects:** `{ a:[x,y], b:[x,y], dash?:bool }` (plus
  `dot?:[x,y]` where points are needed). Draw them as `<line>` / `<circle>`.
- **Fixed fine linewidth** (`stroke-width="1"`); dashed = `stroke-dasharray="4 6"`.
- **Color:** `#000` strokes/fills on `#fff` only.
- Section-header comments only (`// ---- name ----`); no inline chatter.
- Outputs are written with explicit filenames (see 3.4).

### 3.2 p5 sketch (`p5/sketch.js`)
- **Movement registry.** `MOVEMENTS` maps a movement key to
  `{ label, build(seed) }` (static) or `{ label, morph, build(seed) }` (transition).
  `ORDER` is the album sequence and drives the selector + prev/next.
- **Transitions keep one topology.** A transition builds a single recursion whose
  branches carry *two embeddings* (e.g. flat-2D + 3D-aligned, or hatch + tangle);
  the animation lerps the endpoint pairs by `t`. Never invent/remove branches
  mid-morph. (`i→ii` is the exception: an unrelated hatch field is resampled to
  the tangle's segment count and lerped.)
- **State lives in module-level `let`s** (`seed`, `movement`, `prims`, `tParam`,
  `playing`, …); `regen(seed)` rebuilds, `draw()` renders, `saveSVG()` exports.
- **Expose for reuse.** `window.AlignmentTree = { MOVEMENTS, ORDER, regen,
  saveSVG, … }` so other sketches can drive it.
- Same primitive shape `{a,b,dash,dot}` and same 1000×800 space as the generator.
- **Presentation.** The p5 canvas is a square window; the whole control column is
  pinned to exactly the canvas width (`layout()`), so no control row is ever wider
  than the drawing. Controls split by scope: the **top bar (`#ui`) is global** and
  always present (prev/next, movement, regen, seed, save); the **bottom panel
  (`#panel`) is contextual / local** — one row per effect (motion, tint, ink,
  length, drift/speed/amount) shown for the settled movements, a set of phase
  groups that appears only while a transition is active, and a **camera group
  (`#camgrp`)** (on/off, movement type, speed, lens) shown only for the settled,
  non-i-family movements (the i family keeps its default flat view; transitions use
  their own dedicated cameras). During a transition the effect rows are disabled.
  The camera re-projects the whole view around the content centroid
  (`camRender`/`camPose`): flat fields are lifted to a z=0 plane so the camera
  tilts/spins them, movements with a 3D builder (ii/iii) orbit their true geometry.

### 3.3 shared helpers (re-implement identically in both files)
- `mulberry32(seed)` — the RNG.
- `project(p, cam)` — perspective; `CAM3 = { yaw:.2, pitch:.15, f:900, dist:200 }`.
- `fit3(segs, cam, w, h, pad)` — bbox-fit + project to canvas coords.
- `prepMorph(segs)` / `morph*(t)` — screen-space normalized two-embedding lerp.
- `rotX` / `rotY` — 3D rotations (used by iii's skew).

### 3.4 naming conventions
- Movements: `state-<n>-<name>.svg` (n = 1..6, kebab name).
- Track icons: `icon-<NN>-<track-slug>.svg` (NN = 01..18, track title kebab).
- Variant sheets: `state<n>-variants.html`.
- p5 movement keys: `i`, `ii`, `iii`, … plus transitions `i-ii`, `ii-iii`.
- Saved SVGs embed `data-seed` (and `data-movement` from p5) so any export carries
  the formula that produced it.

---

## 4. the mark vocabulary

| mark | meaning |
|---|---|
| solid stroke / glyph | presence, an active mark |
| dashed stroke | absence, the intended, the removed (the gap) |
| filled square + tick (`#|`) | the hypothesis — root of i and vi (the loop) |
| dots / sparse glyphs | potential, residue, thinning |
| `=` rules | order (used while exploring iii) |
| falling cascades | termination |
| radiating rays | epoch / broadcast |

Bridges currently in place: `#|` i→ii→vi · a removed/skewed primary ii→iii→iv ·
contracted extent iv→v→vi.

---

## 5. current state of each movement

- **i · initialization** — one FULL lattice (no holes) with a uniform stroke
  length; base / expect / wrong differ ONLY in per-element rotation, so morphing
  keeps every element in its spot and just rotates it (soft, slow, scaled by the
  animation speed slider): **base i** = uniform rotation (pristine field);
  **expect experiment** = gradual noise-field rotation (superpatterns emerge);
  **wrong preset** = expect + a resonant filter (ringing + clipping + aliasing)
  = more chaotic. Track navigation between any two of these — in both directions —
  is a per-element rotation tween from the field you are *leaving*; on completion
  the target field is committed to `prims`, so the view never snaps back to a stale
  frame. `navigate()` clears the tween / fade / journey / seq flags on every branch,
  so a stale mode can never keep `draw()` in the wrong branch (which previously left
  the canvas blank when entering a morph mid-tween).
- **ii · training** — free-direction stochastic tangle (organic, unaligned).
- **ii-int · exhibiting intelligence** — a LIVE 3D tree: on a timer a random branch
  retreats by the `retreat` depth — pruning **leaf-first**, removing a segment only
     once it has no living children, so branches are never cut mid-way and never
   orphaned; retreat is restricted to the **outer canopy** (depth ≥ 3) so the trunk /
   mid skeleton is never eroded and the tree keeps its volume instead of collapsing
   to a dot. The alive count is **recomputed from the array** each event (the
    incremental counter can drift). It **regrows back up to the tree's target density** (the seed count,
   checked against the total every step), with entry growth calls forced to **fork**
   so regrown branches keep the tree's branching character. The tree stays balanced
   and never depletes or degenerates into chains. It is constantly
  changing. It SEEDS from the exact `ii` (training) 3D tangle (`treeFreeII`, parent
  links from the growth joints) so it starts as the same model, and arriving from `ii`
  copies ii's current camera view (`treeCam`) and renders through the same
  `camRender` path, so the hand-off is seamless. Regrown branches continue the
  treeFreeII **child formula** (jittered direction, `len*0.65..0.95`, roll-based child
  count) from the parent's stored `dir`/`len`, so new growth reads as the same
  bush / genus — only the randomness differs. Rendered in true 3D (never flat). Its
  generic effect rows are hidden and replaced by a `#treegrp` control group
  (speed, **retreat** = prune depth per event, complexity, collapse =
  shrink/explode/fold, grow = burst/push/sprout); the camera group stays available.
  The growth cap is on the **live** count (not the total incl. dead) and **scales
  with the target** (`cap = target*1.15+50`), so neither piled-up dead segments nor a
  large seed can block regrowth and drain the tree; a top-bar `dbg`
  checkbox logs `alive / forks / total / target` once a second for debugging.
- **iii · alignment** — orthogonal stochastic 3D tree, rendered in true 3D with a
  stronger perspective pose (`CAM_III = yaw .5 · pitch .3`) so its depth and
  orthogonal axes read as 3D; one primary removed (dashed gap), one skewed out of
  line. Locked variant: `skew .4 · skewP 2 · gapP 1`, seed 7.
- **i→ii** — three-phase attractor→settle→grow transition, each phase a labelled
  button group (`#trans .grp.ph`) with an active indicator dot; the phases that are
  not running are greyed out but stay clickable so their settings can still be
  changed mid-transition. **phase 1 · attract** exposes `gravity`, `orbit`,
  `chaos`, `launch` (a particle simulation: elements launch with random x,y speed
  and the seeds act as gravity centres). **phase 2 · settle** exposes `threshold`,
  `duration`, `hold` plus a `cam` toggle (the angled zoom vantage on the first
  seed). The pause is not a frozen snapshot: it plays the *continuation* frames of
  the same simulation, so the residual rings keep tightening into tight, still-moving
  clusters. **phase 3 · grow** exposes `duration` plus a `cam` toggle (a slow orbit
  while growing); the tree grows **one branch at a time** (depth-first) rendered in
  **true 3D** through the perspective camera, like ii training. The ringed anomaly
  centres (seeds) are computed per seed, so they move on regen. During the
  transition the effect rows are hidden and replaced by these phase groups; the
  global speed slider lives in the top bar. All transition params persist in
  localStorage and export/import via save json / load json. On `next` from the
  completed grow, the grow's exact camera pose is copied into `ii` (`treeCam`), so
  the hand-off view is identical (a direct cut, same geometry, no journey morph);
  leaving `ii` clears the inherited pose.
- **ii→iii** — the ii free tangle's branches rotate, **one at a time** (staggered
  along the depth-first recursion order), from their free directions into the
  orthogonal (iii) configuration, interpolated and projected in **true 3D**; at
  t=1 it lands on exactly the iii base pose. End frame is deliberately un-dashed;
  iii is that geometry *plus* the dashes.
- **iv · v · vi** — registered slots in p5 (`ORDER`), not yet ported.

**Track placeholders.** Every album track has an indented placeholder entry under
its movement in the p5 registry (like `i-expect` / `i-wrong` under `i`), so the
dropdown lists the whole album:
I: expect experiment · wrong preset — II: exhibiting intelligence ·
polysemanticity — III: misaligned abliteration · ungrokking sleeper agent —
IV: vectorial confabulation · model collapse — V: synaptic tagging · neuronal
avalanche · criticality engram — VI: model soup · orphaned checkpoint · global
ignition · maximum entropy · apophasis · omega point · expect experiment
(reprise). The II/III tracks reuse their movement's geometry as a placeholder
visual; IV–VI tracks are stubs ("slot registered, not yet ported") until ported.

---

## 6. how to add things

**Add / change a movement:**
1. Write the builder as a pure function in `generate.mjs` (seeded, 1000×800,
   primitives). Add a `STATES` entry + note/bridge caption.
2. Port the same builder into `p5/sketch.js` `MOVEMENTS` (same formula, same
   seed) and add its key to `ORDER`.
3. Re-run `node generate.mjs`; open `proof.html` and `p5/index.html` to check
   they match.

**Add a variant (exploration):** append a config to the relevant
`state<n>-variants.html` generator block in `generate.mjs`; keep the sheet's
caption format (`variant n — kind · params · seed`).

**Add a transition:** build ONE recursion carrying two embeddings; register it in
`MOVEMENTS` with `morph` + a `t` lerp; add its key to `ORDER` between the two
movements; keep the end frame consistent with the target movement's geometry.

---

## 7. pitfalls (hard-won rules — do not repeat)

Each of these was a real shipped bug that had to be undone; keep the rule when
touching navigation, the camera, or transitions.

- **Never gate a camera on `seqActive`.** The global orbit camera (`camActiveNow`)
  must exclude morph movements *by movement*, not by `seqActive`: the instant a
  transition completes, `seqActive` flips false and a `seqActive`-based gate turns
  the orbit cam ON, re-projecting the already-3D `fit3` grow output as a flat z=0
  plane — the tree "flattens" exactly at t=1 while t=0.99 still looks 3D. Morph
  transitions (i→ii, ii→iii) carry their own 3D cameras; the global cam must never
  touch them.
- **A shared pose for a hand-off.** The i→ii grow and `ii` must render at the same
  camera pose (`CAM_TREE`), or the last grow frame and the next movement read as a
  cut / flatten. Likewise ii→iii lands on exactly `CAM_III` (= the iii base pose).
- **Bounded camera sway, never an unbounded orbit.** A continuously increasing yaw
  eventually passes edge-on, which reads as "flat". Keep any orbiting camera within
  a 3/4-view range (a bounded sine sway around the base pose).
- **Don't freeze a transition on a static snapshot.** The i→ii pause plays
  *continuation* frames of the same simulation (still moving, tightening) rather
  than a frozen `endPos`, which read as a static image of loose stragglers.
- **`navigate()` must clear every animation mode** (`tweenActive`, `fadeActive`,
  `seqActive`, `journeyActive`, `trackAnim`) on each branch, and capture the tween
  *source* before reassigning `movement`. A stale mode keeps `draw()` in the wrong
  branch (blank canvas); a wrong source snaps back to the old field. Commit `prims`
  to the target field when a tween completes.
- **Don't name a global helper `log`.** `window.log` is a native binding; a
  top-level `function log` is shadowed/clobbered so the calls silently do nothing.
  Use a collision-free name (`rslog`) plus a `window.__rslog` buffer and
  `window.__rspose` (live camera pose) when debugging.
- **Never reassign a shared array that closures capture.** The live tree's pruning
  must mutate `tree.segs` **in place** (`length = 0` + push), not `tree.segs = ...`:
  the growth closure holds a reference to the original array, so reassigning orphans
  it — regrowth then pushes into a dead array and the tree silently drains to nothing
  even though the counters look balanced.
- **Never read absolute time for a toggleable camera.** Camera motion must be an
  *accumulated* phase (`camPh`, `transPh`, `transRotCur`) that advances only while
  the cam is on, applied as a delta on top of the movement's base pose. Then
  toggling on starts from the current pose and toggling off freezes it — reading
  `millis()` directly makes every toggle jump. The settled tree movements always
  render through the camera (off = frozen offset) so the off/on views match.
- **Phase-scoped controls.** The i family hides the camera group and keeps the
  default flat view; transitions show phase groups (1 attract / 2 settle / 3 grow)
  with an active indicator, inactive phases greyed but still clickable. Keep camera
  controls out of any phase that does not use a camera.

---

## 8. open questions / next steps

- Port iv · v · vi into the registry (and decide their visual language).
- Decide whether iii should reuse the ii→iii transition's aligned embedding so
  `transition(t=1) → iii` is literally the same image plus dashes.
- Whether the i→ii morph should preserve branch correspondence (like ii→iii)
  instead of the resampled field-match.
- Fold the locked system into the final A4 booklet (page order / imposition TBD).