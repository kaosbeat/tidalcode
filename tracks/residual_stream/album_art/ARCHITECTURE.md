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
- **Camera targets & framing modes.** `camCtl.frame` selects **wide** (fit the whole
  content, re-centre on it with a decel/accel spring) or **close** (rest the camera
  at ~6× the target radius, scale so the subject's radius spans ~80 % of the view —
  from the REST distance, so the manual wheel still zooms — and follow the target
  with a stiffened centre spring). Targets are per scene (`camTargetWorld`,
  assignments agreed with the user): sleeper scene → the sleeper; deployment → the
  highlighted copy, else the sleeper's cell; confabulation → the current
  confabulated tree; abliteration → the moving parts; iii → the rotating branch; the
  ii family → the live tree; default = the drawn content's centroid + extent. In
  scenes where far context would sit behind the camera plane at close range (the
  confabulation lattice), that context fades out via `camCloseMix`. The screen
  centre is a critically damped spring (`camCenterCur`), so retargeting decelerates
  then accelerates — no jerking; the fit envelope eases the scale in both modes.
- **Phase end-state snapshots.** Scenes that continue their predecessor's state
  (`slp` copies `abl`, `dep` copies `slp`, `conf` copies `dep`) auto-save a deep
  clone of that state the moment the scene completes (`snapSave`: last graft detach
  for abl, settle for slp, grid fill for deployment), and the top bar's **save
  state** button saves the current scene's state on demand. Snapshots live in
  `snapshots` (localStorage via `persist`, exported / imported with save / load
  json). `navigate()` runs `snapUse(target)` before anything else: when the target's
  prerequisite state is missing or unfinished and a snapshot exists, the deep-cloned
  snapshot is restored (dep at `t = 1`, slp settled) — so dropdown jumps, a fast
  `next` before the triggers arrived, or `prev` with nothing built never show an
  unprocessed state.
- **Expose for reuse.** `window.AlignmentTree = { MOVEMENTS, ORDER, regen,
  saveSVG, … }` so other sketches can drive it.
- Same primitive shape `{a,b,dash,dot}` and same 1000×800 space as the generator.
- **Presentation.** The p5 canvas is a square window; the whole control column is
  pinned to exactly the canvas width (`layout()`), so no control row is ever wider
  than the drawing. Controls split by scope: the **top bar (`#ui`) is global** and
  always present (prev/next, movement, regen, seed, save); the **bottom panel
  (`#panel`) is contextual / local** and is laid out as a single column of **boxed
  `.grp` groups** — one boxed row per effect (motion, tint, ink, length,
  drift/speed/amount) for the settled movements, one boxed row per transition **phase**
  while a transition is active, and the **camera group (`#camgrp`)** (on/off, movement
  type, speed, lens) which is **always the last (bottom) group** whenever it applies.
  The i family keeps its default flat view; transitions use their own dedicated
  cameras. During a transition the effect rows are disabled.
  A dedicated **line width** group (`#lwgrp`, sitting just above the camera group) is
  **always visible on every page** — settled movements, the live tree, and the
  transitions alike. Its slider sets the **global base stroke width** (`globalLW`,
  linear 0.25 → 4) that `drawList` uses as the default whenever a segment carries no
  per-segment width, so one control reaches everywhere (the effect rows can't, since
  they are hidden on the tree/transition pages). The ink row's `amount` keeps its
  original job: the per-segment linewidth **wave amplitude** for `rot` / `radial`
  (those override the global base on their segments).
  The alignment **branch-rotation** group (`#rotgrp`) shows on the base alignment
  view (with its branch buttons), above the always-visible line-width group; on
  `iii-abl` the same group shows **only its speed + ADSR sliders** (the slide voices
  reuse that envelope; branch buttons hidden, label "abliteration · slide
  envelope"), and the **misaligned abliteration** group (`#ablgrp`, gap-part count
  slider + dotted-parts palette and width) shows in the same slot — `iii-abl` also
  hides the
  tint / ink / length effect rows (not needed there); the global **MIDI device**
  picker lives in
  the top bar (`#ui`) and feeds the branch rotation (note-on starts, note-off stops)
  — on `iii-abl` the same note-ons drive the break / split / graft / slide sequence
  instead — so one control set reaches the live art from anywhere.
  The camera re-projects the whole view around the content centroid
  (`camRender`): flat fields are lifted to a z=0 plane so the camera tilts/spins
  them, movements with a 3D builder (ii/iii) orbit their true geometry. The view
  state (`camM`: yaw/pitch/dolly/ox/oy) is **persistent and absolute**: manual and
  the **jitter** type read it directly, and the automatic types multiply the
  persistent zoom and carry the orientation via `camAnchor`, so switching between
  any two types starts from the current view — zoom and pan included — and never
  jumps. **Every zoom change eases** (zoom-out tracks the content at a fast-but-
  smooth tau; zoom-in holds ~1.2 s then releases over ~3.5 s), so no mode zooms
  in/out abruptly. The scene page keeps only a **per-scene preset selector** and an
  **open cam config** button; everything else — on/off, type, speed, lens, the
  jitter device/channel + per-axis ranges with **CC learn**, and preset
  save/load/delete — lives in the semi-transparent `#camcfg` overlay, so the view
  stays visible while configuring. **Jitter cam** listens on TWO MIDI devices: a
  **trigger** device (+ channel) whose note-ons jump the view by a random offset per
  axis within that axis's range — the zoom axis defining how much the zoom may change
  per jump — and a separate **controller** device whose CCs (learned per axis) drive
  the ranges. Jitter keeps the content **centered** (pan is a manual-only gesture and
  is suppressed in jitter mode). Presets snapshot the whole
  camera setup, persist in browser storage and the JSON export (`camPresets`,
  `camScene`), and the assignment for a scene is recalled on navigation. Loading a
  preset autofills the name field, so pressing save overwrites the loaded preset
  unless the name was changed.
- **Layout rules (coherent across every movement & track).** The panel is a single
  padded column of **boxed `.grp` groups** — never glued to the canvas, never several
  control groups crammed onto one row. **Each transition phase is its own boxed row**
  (a column of `.grp.ph`), with an active indicator; inactive phases are greyed but
  stay clickable. The **camera group (`#camgrp`) is always the last (bottom) group**
  whenever it applies, and the **line width group (`#lwgrp`) is always visible on
  every page** — the one group `syncTransUI` never hides, so the global stroke width
  is reachable even where the effect rows are replaced. One visibility rule
  (`syncTransUI`) decides which *other* groups show per movement/track, so the layout
  reads identically everywhere: i-family → effect rows + line width; settled/tree
  movements → their control group + line width + camera; transitions → their phase
  column (+ camera for ii→iii).

### 3.3 shared helpers (re-implement identically in both files)
- `mulberry32(seed)` — the RNG.
- `project(p, cam)` — perspective; `CAM3 = { yaw:.2, pitch:.15, f:900, dist:200 }`.
- `fit3(segs, cam, w, h, pad)` — bbox-fit + project to canvas coords.
- `prepMorph(segs)` / `morph*(t)` — screen-space normalized two-embedding lerp.
- `rotX` / `rotY` — 3D rotations (used by iii's skew and the ii→iii hinge ramp).
- `buildAlign(sd)` — p5-only: the shared ii/iii skeleton (one topology, three
  primaries, two embeddings); `treeFreeII` / `treeIII` are thin wrappers over it.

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
- **ii · training** — the FREE embedding of the shared ii/iii skeleton
  (`buildAlign`): three primaries from the origin with the same topology and
  lengths as iii, but every branch points wherever it grew (free, jittered
  directions) — organic, unaligned.
- **ii-int · exhibiting intelligence** — a LIVE 3D tree: on a timer a random branch
  retreats by **multiplier × `retreat`** (a chunkier, configurable change) — pruning
  **leaf-first**, removing a segment only
     once it has no living children, so branches are never cut mid-way and never
   orphaned; retreat is restricted to the **outer canopy** (depth ≥ 3) so the trunk /
   mid skeleton is never eroded and the tree keeps its volume instead of collapsing
   to a dot. The alive count is **recomputed from the array** each event (the
     incremental counter can drift). It **re-adds the same amount it removed**
    (multiplier × retreat, never below the target density), with entry growth calls
    forced to **fork** as often as forks were removed, so the total and the branching
    character are restored; the regrowth may land as one big forky branch or several
    small ones. The tree stays balanced
   and never depletes or degenerates into chains. It is constantly
   changing. It SEEDS from the exact `ii` (training) 3D tangle (`treeFreeII`, the
   shared skeleton's free embedding; parent links from the growth joints) so it
   starts as the same model, and arriving from `ii`
   copies ii's current camera view (`treeCam`) and renders through the same
   `camRender` path, so the hand-off is seamless. Regrown branches continue the
   shared skeleton's **child formula** (jittered direction ±0.6,
   `max(10, len*(0.78±0.12))`, roll-based child count) from the parent's stored
   `dir`/`len`, so new growth reads as the same bush / genus — only the randomness
   differs. Rendered in true 3D (never flat). Its
  generic effect rows are hidden and replaced by a `#treegrp` control group
  (speed, **retreat** = prune depth per event, complexity, collapse =
  shrink/explode/fold, grow = burst/push/sprout); the camera group stays available.
  The growth cap is on the **live** count (not the total incl. dead) and **scales
  with the target** (`cap = target*1.15+50`), so neither piled-up dead segments nor a
  large seed can block regrowth and drain the tree; a top-bar `dbg`
  checkbox logs `alive / forks / total / target` once a second for debugging.
- **ii-poly · polysemanticity** — reuses the ii-int live tree and retreat, then on a
  cooldown sprouts up to `polyN` (2-4) **divergent, differently-coloured branches on
  the same branch simultaneously** (each a different seed/direction), holds them for a
  short grow window, then keeps **one** and collapses the rest — removing each
  discarded branch's **entire subtree** (root + twigs) so nothing is left floating /
  orphaned — with the selected collapse mode, before picking a new branch to repeat. Entering it from ii-int
  **preserves the current tree and camera** (no rebuild). `#treegrp` swaps the
  redundant ii-int controls for **palette** (all-black / spectrum / ice / ember),
  **dash** (solid + four dotted flavours) and **branches**; the colour/line style flow
  through `camRender` → `drawList` (`q.color`, array `q.dash`).
- **iii · alignment** — the ALIGNED embedding of the shared ii/iii skeleton
  (`buildAlign`): orthogonal stochastic 3D tree, rendered in true 3D with a
  stronger perspective pose (`CAM_III = yaw .5 · pitch .3`) so its depth and
  orthogonal axes read as 3D; one primary removed (dashed gap), one skewed out of
  line — the skew hinges the skewPrimary subtree about the origin (its base),
  which is exactly what ii→iii's phase 2 ramps in. Locked variant:
  `skew .4 · skewP 2 · gapP 1`, seed 7. The topology stream of `buildAlign`
  consumes rng in the old standalone treeIII's exact order, so iii's geometry is
  bit-identical to the pre-skeleton version.
  **Branch rotation** (`#rotgrp`, base alignment only): any of the three
  primaries can be turned rigidly about an arbitrary axis through the root — the
  root stays fixed and the whole branch (subtree included) swings.
  The panel buttons `branch 1/2/3` toggle one branch at a time (clicking the
  active button stops it) and a `speed` slider (`#rotspeed`, default 30 →
  0.3 rad/s) scales the turn. The turn follows a per-branch **ADSR envelope**
  (`attack` / `decay` / `sustain` / `release` sliders, persisted): attack ramps
  the speed up from 0 at the branch's current position (no start jump), decay
  eases it to the sustain speed while the note is held, and release eases the
  speed to 0 on note-off so the turn stops smoothly. Each branch is an
  independent voice (max 3 poly), so several branches can turn at once and
  note-off releases only the current voice. A stopped branch **holds** the angle it reached —
  only regen resets — and every activation picks a new **random axis through the
  root** (any direction in 3D; only the root point stays fixed) plus a new sense,
  so successive performances never repeat the same swing. Each held branch keeps
  its OWN angle / axis / sense and is rendered independently of which branch (if
  any) is active — note-off once un-rotated a held branch because the renderer
  read the *active* branch's angle — and a branch reads as on in the panel while
  it is active or held; clicking a held branch resumes it from its held angle.
  The rotation lives in iii's `build3` (`treeIIIWorld` + `rotateBranch`,
  Rodrigues about each held branch's axis), so at rest the view stays
  byte-identical to the settled list. The camera answers
  with a side-chain **fit envelope**: the zoom-out that keeps a rotated arm in
  view is instant, holds ~1.2 s after the last zoom-out, then releases slowly
  (~3.5 s) — but toward the canonical unrotated framing **only when nothing is
  held**; while a branch holds an angle the framing stays where it is (creeping
  only to the fit of the held content, never past it), so a stopped branch keeps
  its place in the end and the camera never pumps while an arm sweeps.
  **MIDI** drives the same rotation: a global device picker sits in the top bar
  (`#ui`); note-on starts a rotation — each successive note-on moves to the next
  branch (1 → 2 → 3 → 1 …) — and note-off (or a note-on with velocity 0) stops
  it, leaving the branch held where it reached. Note-offs are tracked **per note
  number** (`midiActive`): a note-off releases the branch that exact note
  started, so an overlapping note-on before a previous note-off can never
  mis-release another voice or orphan a spinning branch. The branch buttons light
  only while their voice is active (a held angle after note-off keeps the tree
  rotated but leaves the button dark). The selected device (id + name)
  persists with the session config; a saved device that is not currently
  connected / permitted stays listed in the dropdown with an " (unavailable)"
  suffix and is re-selected the moment it reappears. The page is fully usable
  without MIDI.
- **iii-abl · misaligned abliteration** — a live MIDI scene entered from iii by a
  **direct copy**: `ablInit` rebuilds the exact tree on screen (`treeIIIWorld` plus
  the held branch rotations) and `navigate` copies the live camera pose delta into
  `ablCam`, so the scene opens on the view you left. Note-ons **break** instead of
  rotating: the first breaks solid primary 0 off the root (it turns about the root
  until horizontal, then slides to a top anchor), the second breaks primary 2 the
  other way so the two bases align into **one straight line**; the root stays an
  empty slot (broken primaries leave nothing behind). Further note-ons split the
  dashed gap primary (pi 1) into `ablSplit` contiguous preorder parts of near-equal
  path length and graft **one part per note-on** at a random point of the solid
  tree, keeping the tree's **orthogonal alignment** — only the part's root moves;
  the misalignment lives in the break. Once every part has migrated
  from the root the scene enters its **slide phase**: each further note-on cycles to
  the next part and holds it **walking the solid tree as a random walk** (a random
  child at every fork, backtracking at a dead end and at the root into a new random
  child, so parts keep moving and never clamp at a path end) under the previous
  scene's ADSR envelope (same attack / decay / sustain / release values; speed =
  `rotCtl.speed * 4` units/s), and note-off releases exactly the voice that note
  started (tracked per note number in `abl.slideNote`) so the part eases to a stop
  and **holds** where it reached — several parts walk at once (poly). A part's root
  is a base-coord point on its current solid edge, carried by the primary's break
  transform. Everything eases over `ABL_DUR` (0.5 s): a break is a rigid rotation
  about the root plus a slide to the anchor, a graft eases the chunk's root to its
  attachment point. The `#ablparts` slider (2–16, default 8) re-splits live **only
  while nothing is detached**; the `#ablpalette` select (black by default, plus
  spectrum / ice / ember) colours the dotted parts on demand and `#abllw` gives them
  their own stroke width; all three persist in the config (`abl.split`,
  `abl.palette`, `abl.lw`); the tint / ink / length effect rows are hidden in
  this scene, while the alignment group's speed + ADSR sliders show here (branch
  buttons hidden, label "abliteration · slide envelope") so the slide envelope is
  adjustable from the scene itself; regen resets the state. The
  break angle must come from the **un-normalised** cross product
  (`atan2(|cr|, dot)`); normalising the cross first collapses every angle towards
  ~0.785 and the broken primaries no longer land horizontal.
- **iii-slp · ungrokking sleeper agent** — entered with a FULL COPY of the state
  misaligned abliteration was left in (`slpInit` JSON-clones `abl`: broken primaries,
  split parts and their frozen positions) plus the camera pose (`slpCam`). The copy
  then settles: the colours fade back to black (`SLP_FADE` 1.5 s) and — once the fade
  is complete — the dotted lines become full lines. EXCEPT the sleeper (the first
  detached part): it stays dotted and coloured, cruises very fast (`SLP_SPEED` 260
  u/s plus a per-frame speed jitter) across BOTH remaining trees — its walk runs on
  the combined solid graph whose two roots join at the anchor, preferring the other
  tree at that fork so it keeps crossing — and every note-on changes its colour
  (random hsl) and direction (`slpAgentTurn`: hop to the end of its current edge and
  take a random branch there). Note-offs do nothing.
- **iii-iv · deployment** — a transition scene entered from iii-slp: the sleeper's
  shape FREEZES where it stopped (`depInit` deep-copies the sleeper chunk's local
  offsets) and becomes ONE of the grid elements — the inner cell nearest the middle
  (`dep.sleeperI`), so the lattice origin (`dep.origin`) sits half a cell off the
  frozen sleeper ("near" the middle, not pinned to it). The transition runs in two
  beats over `DEP_DUR = 4 s`: first everything but the sleeper deconstructs (the slp
  leftovers fade over `t / 0.35`), then the 8×8×8 grid (`DEP_N`) BUILDS UP — the
  copies fill the lattice one by one in a random fill order (`dep.rank`,
  Fisher-Yates, the sleeper's cell first), each popping in over a 0.08 window from
  t=0.28 on. Note-ons hop the highlight **randomly** (never sequentially, never onto
  the same cell twice in a row), so the close camera's target can jump across the
  grid. The grid spacing derives from the shape's extent
  (`spacing = r * 2.4`) and the base pose rests at `dist: 30000` — at a rest distance
  near the tree's 200 the ~9000-unit-wide lattice put copies BEHIND the camera plane
  (inverted, exploding streaks). Note-ons highlight one copy at a time (`dep.hi`
  cycles, new random colour each). The scene is settled: ambient off (`ambientOn`
  excludes the grid scenes) and the generic effect rows hidden (`syncTransUI`).
  The `iv` registry entry IS that settled state (`build3: depSegs` at `t = 1`):
  `navigate('iv')` keeps the transition's grid (highlight included) when arriving
  from `iii-iv`, and settles at once when entered directly (a regen on `iv`
  rebuilds it at its end frame instead of replaying the fade); the far base pose,
  ambient-off, hidden effect rows and the note-on highlight all extend to `iv`.
- **iv-conf · vectorial confabulation** — entered from deployment: the uncolonised
  cells keep their sleeper copies as a faint ghost lattice (alpha → 0.1, tagged
  `nofit` so `camRender`'s fit ignores them). The scene is a COLONISATION: every
  note-on (`vectHop`) freezes the current tree into its cell (a colonised node),
  picks a random **frontier** cell next to the colonised region (`vect.colonizedSet`
  + 6-neighbour scan; any side of the frontier), colonises it and draws a new random
  orthogonal tree (`vectMake` — axis-aligned segments, fork probability from the
  complexity slider, segment budget = the sleeper shape's length × the size slider,
  different seed every time) in segment by segment (0.45 s) over that cell's fading
  sleeper copy; when no frontier is left (grid fully colonised) it replaces random
  nodes instead. The camera's focus is the COLONISED part: in this scene the
  centering bbox is the framing bbox (the colony), and `camTargetWorld` returns the
  colony's centre of mass + covering radius, so close view keeps the colony at half
  the screen and follows it as it grows and drifts; a scene cut restarts the fit
  envelope's holdoff so the cut frame equals the previous scene's last frame before
  the easing onto the colony framing begins. The orientation parameter rotates the
  generated tree (which always grows up) so its root points up / down / left / right
  / front / back (`vectOrient`: Rodrigues about cross(up, target), antipodal case a
  Y-flip); palette and grid size apply live (a grid change resets the colonisation),
  size / forks on the next hop. Controls live in `#vectgrp`; the generic effect rows
  are hidden here too.
  Camera: the **close** target is the CURRENT confabulated tree (`camTargetWorld`),
  the wide focus stays the colony's centre of mass. Close framing rests the camera
  at ~6× the target radius (eased, `camDistCur`) and scales so the subject's radius
  spans ~80 % of the view — derived from the REST distance, so the manual wheel
  (dolly) zooms beyond it instead of trading size against perspective; the lattice
  and the colonised nodes fade out via `camCloseMix` (at close range the far cells
  would sit behind the camera plane and streak), and the centre spring stiffens
  (`om = 12`) so the target sits exactly at the canvas centre.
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
- **ii→iii** — one skeleton, two embeddings. The direct path folds the **shared
  skeleton** (`buildAlign`): each segment lerps from its free (ii) embedding to its
  aligned (iii) embedding — a pure rotation of one topology — and the gap primary's
  dashes appear exactly as its segments land on the grid, so t=0 matches ii (all
  solid) and **t=1 is exactly iii's tree**. Three phases (`#trans3`): **phase 0**
  holds with an optional *fade colors* button; **phase 1** folds the branches into
  the orthogonal grid one at a time (staggered, true 3D; each branch's start
  **anchored to its parent's current end**, so no branch ever floats; a *fold order*
  select chooses root/leaves × next/random; the *fade colors* toggle is vestigial
  now — poly colours only exist on the live tree, which the pre-lerp drops at
  hand-off); **phase 2 · hinge** ramps the
  skewPrimary (pi 2) subtree's hinge skew (rotY .4 then rotX .24 about the origin —
  the primary's base) so the fold completes exactly onto iii — with **no dotted
  copy**: a ghost branch that pops in at the phase start and fades out by t=1 read
  as an extra artifact, so the hinge simply ramps the skew into place. `morphIII`
  settles the camera pose onto `CAM_III` as t→1 (bounded
  wobble mid-transition), so the final frame is literally the iii view — tree AND
  pose. The orbit **cam** group is visible and applies (`morphIII` routes through
  `camRender` when on). **Every entry lands on iii**: arriving from a live-tree
  track (ii-poly/ii-int) inherits the polysemanticity camera (`treeCam`) and first
  **lerps the tree that is on screen into the canonical ii tree** (a pre-lerp from a
  snapshot of the live view), then folds the same shared skeleton — the old
  live-tree fold (`buildMorphFromLive`, an approximate landing) is gone. Because the
  ii→iii arrival list (`staticPrims`) is iii's settled list (same geometry, same
  `CAM_III` pose), journeying ii→iii → iii is a no-op lerp: `next` never jumps.
- **iv · v · vi** — iv-conf is ported (above); v and vi remain registered slots in
  p5 (`ORDER`), not yet ported.

**Track placeholders.** Every album track has an indented placeholder entry under
its movement in the p5 registry (like `i-expect` / `i-wrong` under `i`), so the
dropdown lists the whole album:
I: expect experiment · wrong preset — II: exhibiting intelligence ·
polysemanticity — III: misaligned abliteration · ungrokking sleeper agent —
IV: vectorial confabulation · model collapse — V: synaptic tagging · neuronal
avalanche · criticality engram — VI: model soup · orphaned checkpoint · global
ignition · maximum entropy · apophasis · omega point · expect experiment
(reprise). The II track reuses its movement's geometry as a placeholder visual;
III's `iii-abl` and `iii-slp` are full interactive scenes (above); IV's `iv-conf` is
a full interactive scene (above) while `iv-col` stays a stub; V–VI tracks are stubs
("slot registered, not yet ported") until ported.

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
movements; keep the end frame consistent with the target movement's geometry. When
the target is a tree movement, derive both embeddings from ONE shared skeleton (the
`buildAlign` pattern) so the end frame *is* the target's geometry, and ramp any
skew/hinge in during the final phase so it completes exactly onto it.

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
- **Remap parent indices after filtering.** Any structure derived from the live tree
  must **remap `par`** into the filtered array **and store it on the output**; stale
  or dropped indices point at wrong (or missing) parents, so the aligned tree loses
  connectivity (branches float instead of folding into the grid) or a fold's
  parent-anchoring / hinge detection silently disables.
- **One projection, one orientation.** `project`/`fit3` (world y-up, projected 2D-bbox
  fit) are canonical — the static art (`generate.mjs`) uses the same sign. `camRender`
  once disagreed on both counts (a `+y` y-sign and a raw 3D-bbox fit with an extra
  `f/(f+dist)` shrink), so settled cam-rendered views were mirrored and rescaled
  copies of the fit3 landing/journey lists and every hand-off read as a glitch.
  `camPt3` and `camRender` now share the canonical rule: same y-sign, and the rest
  fit is the base-pose projected 2D bbox (stable in size while orbiting), which makes
  the rest view equal `fit3` byte-for-byte.
- **A transition's arrival list must equal the settled view it hands off to.**
  `staticPrims('ii-iii')` once used `CAM3` while the settled/iii views use `CAM_III`,
  and once resampled the tree to JN segments while the settled views keep full
  density — so `next` showed a differently-posed, then a *thinned*, intermediary
  frame before `regen` popped back. Keep the arrival list byte-identical to the
  target movement's settled list (same pose **and** full density) so the journey
  renders the exact settled image and is a no-op lerp.
- **Lerp/morph helpers must carry dashes.** `lerpList` and `morphTrack` once
  hardcoded `dash: false`, so every journey (and track morph) rendered the dashed
  gap primary solid for its whole duration and snapped back dashed on settle —
  "dotted becomes solid, then solid becomes dotted again". Carry the source
  field's `dash` through.
- **The ambient clock is relative, not absolute.** Ambient phases once used raw page
  time, so settling into a movement switched the ambient on at a huge
  already-rotated angle — the tree rearranged in a zoom-like jump. `animT0`
  restarts the ambient phase at movement entry / regen, so each movement's
  animation starts clean (angle 0) and the settled frame matches the hand-off frame.
- **A transition that lands on another movement must share its skeleton.** Folding a
  tree whose topology differs from the target's (axis-snapping the live tree) can
  never land exactly on it; derive both embeddings from ONE topology (`buildAlign`)
  and ramp any skew/hinge in the final phase so the last frame equals the target's
  geometry — dissolving any ghost copies by t=1.
- **`navigate()`'s pre-lerp only runs from a drawable lattice field.** Morph entries
  (i→ii / ii→iii) build internal structures (an object, or `{fa,fb}` segments), not
  `{a,b}` lists; lerping from those crashes `lerpList` on `s.a`. Guard on a drawable
  list and cut straight into the transition when entering one from another.
- **A MIDI port carries ONE `onmidimessage`.** The same hardware can be several roles
  at once (rotation device, jitter trigger, controller), so every attach assigns a
  role dispatcher (`midiHandler` via `rewireMidi`, which rewires every live port at
  once) that checks the current role ids at message time; assigning a handler per
  role let the last attach steal the port and silently kill the other roles'
  triggers.
- **The ambient rebuild must carry per-segment colour.** `ambient()` rebuilds every
  seg for motion / tint / ink; returning only the tint layer's colour silently drops
  per-segment colours (e.g. the abl scene's dotted-part palette) whenever ambient is
  on. The tint layer wins when active, else pass `p.color` through.
- **Never read absolute time for a toggleable camera.** Camera motion must be an
  *accumulated* phase (`camPh`, `transPh`, `transRotCur`) that advances only while
  the cam is on, applied as a delta on top of the movement's base pose — reading
  `millis()` directly makes every toggle jump. The cam only moves while it is
  **on**: with it off every cam-rendered view is its base pose (no frozen delta, no
  leftover manual orientation, base focal length), and toggling off resets the
  offset state (delta phase, type anchor, manual pose) so toggling on resumes from
  the base pose without a jump. Off = base is what makes the settled cam-rendered
  views agree with the fit3 landing / journey / morph lists — a frozen offset or a
  stale manual pose turned the settled view into a rotated/rescaled copy of the
  hand-off frame (the "zoom jump" on `next`).
- **`restore()` and `applyConfig()` must apply the SAME config keys.** They are
  separate functions (localStorage autosave vs "load json") with different
  indentation, so a bulk edit added a new key (the MIDI device, the rotation
  ADSR) to one of them and silently dropped it from the other — the device
  looked "not saved" on reload while load-json worked. When adding a config
  key, touch both functions.
- **Phase-scoped controls.** The i family hides the camera group and keeps the
  default flat view; transitions show phase groups (1 attract / 2 settle / 3 grow)
  with an active indicator, inactive phases greyed but still clickable. Keep camera
  controls out of any phase that does not use a camera.
- **Context geometry must not drive the camera fit.** The confabulation scene's
  ghost lattice spans far beyond the framed tree; including it in `camRender`'s
  bbox shrank the tree to a speck. Segments tagged `nofit` are skipped by the
  FRAMING bbox (`bboxOf(segs, false)`), so the camera frames the content while the
  context reads around it. The CENTERING bbox (`bboxOf(segs, true)`) still includes
  context: centering on the tree instead shifted the whole lattice ~30 px at the
  iv → iv-conf cut (the deployment scene centers on its grid). The converse rule
  already holds for the deployment grid: its ~9000-unit span needs `dist: 30000`,
  or copies land behind the camera plane and project as inverted streaks.
- **`navigate()` must not reset camera state.** Resetting `camPh`, `camAnchor`,
  `camFitEnv` or copying per-scene pose deltas all snapped the viewport at the cut.
  The continuous design: the orbit phase, type anchor, manual view (`camM`) and fit
  envelope persist across navigation; `camRender` eases the EFFECTIVE base pose
  (`camPoseCur`, ~0.4 s) toward the movement's base pose; the fit envelope eases
  scale; programmatic view sets tween (`camTweenTo` for preset lenses) or go through
  `camTypeSwitch()`; a manual gesture cancels a running tween. Hand-off scenes carry
  their story state (copies of `abl`/`slp`/`dep`) instead of pose deltas, and every
  scene's first frame equals the previous scene's last frame plus the start of an
  easing move — fades (deconstruct, ghost) are delayed a beat so frame 1 matches
  exactly, and the sleeper enters at the colour and nearest-edge walk position it
  had in the previous scene instead of a random one.

---

## 8. open questions / next steps

- Port v · vi into the registry (and decide their visual language); iv's deployment
  and confabulation scenes are ported, model collapse is next.
- ~~Decide whether iii should reuse the ii→iii transition's aligned embedding so
  `transition(t=1) → iii` is literally the same image plus dashes.~~ **Done:** the
  shared skeleton (`buildAlign`) makes iii and the ii→iii fold one topology; the
  hinge ramp + pose settle make `transition(t=1)` literally the iii view.
- Whether the i→ii morph should preserve branch correspondence (like ii→iii)
  instead of the resampled field-match.
- Fold the locked system into the final A4 booklet (page order / imposition TBD).