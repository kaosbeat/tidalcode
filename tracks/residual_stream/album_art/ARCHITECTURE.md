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
- **The story is the golden standard.** The full per-movement and per-track narrative —
  what each piece *means*, with the provenance of every title — lives in
  `VISUAL-LANGUAGE.md` · *the story (golden standard)*; every visual reading in both
  sources of truth is downstream of it, and where they diverge the story wins.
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
  VISUAL-LANGUAGE.md     # the *what*: visual language, animation & the story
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
  pick a new random seed, but drawing stays seed-deterministic.) Seeds are
  accepted through a **balance guarantee**: `treeSeedValid` requires at least
  three primaries, each holding `TREE_MIN_N` (100) segments or more and a depth
  within `TREE_DEPTH_GAP` (3) of the deepest one (max depth 8 → min depth 5
  style balance); `regen` resamples an invalid seed deterministically (LCG
  walk), so default, typed and random seeds all arrive balanced and the balance
  carries into ii-int / ii-poly / alignment. `liveTreeMake` records the
  per-tree floors (`tree.floorN` / `tree.floorD`) that the chew guard uses.
- **Virtual canvas `1000 × 1000` (square).** All geometry lives in this space; a bbox-fit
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
   content, re-centre on it with a decel/accel spring), **close** (rest the camera
   at ~6× the target radius, scale so the subject's radius spans ~80 % of the view —
   from the REST distance, so the manual wheel still zooms — and follow the target
   with a stiffened centre spring) or **wider** (a static distant view: the fit scale
   pulled back by `CAM_WIDER_SCALE` and the rest distance multiplied by
   `CAM_WIDER_DIST`, centred on the content, with the automatic motion delta zeroed —
   the camera neither moves nor shakes; manual gestures stay available). Targets are
   per scene (`camTargetWorld`,
  assignments agreed with the user): sleeper scene → the sleeper; deployment → the
  highlighted copy, else the sleeper's cell; confabulation → the current
  confabulated tree; abliteration → the moving parts; iii → the rotating branch; the
  ii family → the live tree; default = the drawn content's centroid + extent. In
  scenes where far context would sit behind the camera plane at close range (the
  confabulation lattice), that context fades out via `camCloseMix`. The screen
  centre is a critically damped spring (`camCenterCur`), so retargeting decelerates
   then accelerates — no jerking; the fit envelope eases the scale in both modes.
- **Camera hand-off — one shot, no cuts.** `camFreezeHandoff()` runs on every
  `navigateRaw`: the outgoing effective pose (`Cam.lastPose`), fit scale
  (`camFitEnv.s`) and screen centre (`camCenterCur`) freeze into `Cam.handoff`, and
  `camRender` blends pose / focal / distance / scale / centre from that frozen view
  onto the scene's own rest values over `CAM_HANDOFF` (1.1 s, smoothstep) while the
  new scene's animation delta fades in on the same curve (`Cam.influence`) — the
  previous camera position is erased while the new movement fades in. The morph
  scene rides the same path (`morphIII` = `camRender` plus a sin(t·π) wobble as an
  extra pose delta, vanishing at both ends) and `ii-iii` rests on `CAM_III`, so the
  settled fold view IS the iii view. Navigation between engine scenes (`ENGINE_CONT`:
  ii-iii … v-eng) is a continuation cut — no journey morph between pre-projected
  lists — the cut frame is covered by the hand-off blend; the i-family journey is
  unchanged. Gate instrumentation: `rsDrawn` (the last stroked list) and `fit3Last`
  (fit3's last 2D transform, fed into the hand-off state by the i→ii morph, which
  draws a fit3 list directly).
- **Phase end-state snapshots — the copy chain.** Every scene that continues its
  predecessor's state saves that state as an end state and the next scene places an
  intact copy as its clay before running its own operations: `slp` copies `abl`,
  `dep` copies `slp`, `conf` places `dep`'s end grid as its ghost lattice
  (`vect.clayDep` / `vect.ghostShape`; the grid slider is the documented rebuild op
  and drops the clay), `iv-col-v` copies the live collapsed pile, and `v` continues
  the cv end state (`cvClayPieces`: the live cv model first — the as-is copy at the
  cut — the saved snapshot only for a direct entry; the pieces carry no topology so
  the cascade graph is rebuilt from endpoint adjacency, the documented operation
  that makes the copy runnable). Saves happen on completion (`snapSave`: last graft
  detach for abl, settle for slp, grid fill for deployment, fold completion for
  ii-iii — saved on **every** completion, skeleton entries included, since a re-fold
  overwrites it) and, for iv-col-v, as-is on departure (`navigateRaw` leave-save, so
  the next scene's clay is exactly what was on screen at the cut). The v family
  carries its `ter` state across mode changes (`terSegs` re-inits only on seed
  change), so cascades / tags / captured marks survive each `next`. The thinning
  stops at the gone-share threshold: `cvBreakOne` is gated to phase 0, so triggers
  after the threshold delete nothing. Snapshots live in `snapshots` (localStorage
  via `persist`, exported / imported with save / load json). `navigate()` runs
  `snapUse(target)` before anything else: when the target's prerequisite state is
  missing or unfinished and a snapshot exists, the deep-cloned snapshot is restored
  (dep at `t = 1`, slp settled) — so dropdown jumps, a fast `next` before the
  triggers arrived, or `prev` with nothing built never show an unprocessed state.
  `snapPrereq` rows: iii-slp←iii-abl, iii-iv/iv←iii-slp, iv-conf←iv, v←iv-col-v.
  `redesign/p5/probe-copychain.mjs` is the gate: it walks ORDER i → v-eng and
  asserts, per adjacent pair, that the next scene's clay is an intact copy of the
  previous end state and that the first frame continues the previous view.
- **Expose for reuse.** `window.AlignmentTree = { MOVEMENTS, ORDER, regen,
  saveSVG, … }` so other sketches can drive it.
- Same primitive shape `{a,b,dash,dot}` and same square 1000×1000 space as the generator.
- **Presentation & modes.** The canvas is always a square, centred in the viewport
  and as large as the stage leaves; everything around it is **black**. Three modes
  plus one overlay: **play** (default — the canvas alone; hovering the top edge in
  portrait / the left edge in landscape reveals the navigation cluster — scene
  dropdown, prev, next, and a play/pause icon for automatic play — and the opposite
  corner reveals the mode cluster — edit / config / perform — plus the MIDI learn
  button); **edit** reveals the live-controls dock (bottom in portrait, right in
  landscape) and pads the stage so the square never sits under it, while both edge
  clusters stay on screen (not hover-revealed) so the scene dropdown, prev / next
  and the modes remain reachable; **perform** hides
  all chrome (canvas fullscreen, navigation by MIDI note-ons only, ESC exits). The
  **config overlay** opens from the mode cluster or the camera group's button: dev +
  debug toggles (log and camera overlays), the MIDI section (trigger-input dropdown
  for note on/off, controller-input dropdown for CC mappings, learn button), the
  config section (save svg / save json / load json / save state / **save as default**
  — downloads `default.json`, which loads as the startup default when placed next to
  `index.html`), the camera section (cam, move type, framing, speed, lens, jitter
  ranges + learn, presets — as before) and a close (x). The MIDI config (trigger /
  controller devices, channel, jitter ranges, CCs) is **global**: it lives in this
  overlay and the session config, and presets never carry it, so recalling a scene
  preset can never re-bind the controllers. The chrome is a sober terminal:
  **Tamzen** bitmap mono (`@font-face` from `p5/fonts/`, MIT, amcchord/fonts-for-e-ink)
  at its native 16 px, phosphor accent on black, square corners; the scene dropdown
  formats its entries in setup() as `[ movement - name ]` sections, indented
  `< track >` entries and grey `---- a -> b ----` divider lines for transitions.
  The chrome palette is a **global config key** (`pal`, applied in both load
  paths): `body[data-pal]` swaps the pair — `white / black` by default, plus green /
  black, black / green, black / orange, black / white, cyan / black, cyan / magenta
  (cyan art on a magenta ground), magenta / black; every derived chrome step
  (dim / line / line2 / accent / panel) is `color-mix`ed from the pair **on `body`**
  — declared on `:root` it substitutes against the root pair and never re-resolves —
  and `html` stays unpainted so body's background propagates to the viewport; custom
  thin square scrollbars read the same vars. The same key swaps the **canvas art
   pair** (`artBg` / `artInk`, `ART_PALETTES`): the live sketch and its SVG export
   draw in the palette's ink/ground, so the palette restyles the graphics too; the
   static print source stays black on white. Every stroke resolves to the theme
   ink (`artInk`) — deployment grid, ghost lattice, sleeper settle, accent fade —
   and the 'black' poly/abl palette means "ink, no colour": literal black strokes
   would vanish on the dark grounds instead of reading as ink.
- **Scene titles.** `draw()` wraps `drawScene()` (the old body) and calls
  `drawSceneTitle()`: `MV_TEXT` / `TR_TEXT` / `SCENE_MV` carry the movement titles,
  quotes and the track titles + provenance notes verbatim from
  `VISUAL-LANGUAGE.md` (transitions are absent from the map → no overlay). The
  movement title is set in VT323 (`fonts/VT323-Regular.ttf`, OFL — `@font-face` plus
  an explicit `document.fonts.load`, because canvas text never triggers a font load)
  at a size auto-fitted to the canvas width, with glitch bursts (clipped horizontal
  slices shoved sideways plus an occasional ghost copy);   the track title is smaller on
  the same face, the quote and the note in Tamzen word-wrapped (at 640 px) on a
  ground-coloured plate (`artBg` at 75 % alpha) with a 1 px ink hairline frame —
  legible over the art without adding a third palette colour — anchored bottom-left
  (`H - 40 - blockH`) so the title's fade never moves the subtext. `titleFade` /
  `subFade` are global targets — dock faders `#ttlf` / `#subf` (`.cconly`, listed in
  `GLOBAL_CC_KEYS` like `lw`, persisted as `title` / `subtext`) — and the drawn alphas
  ease toward them, restarting from zero on every scene change (`titleKey`).
- **HUD log.** `draw()` adds `drawLog()` after `drawSceneTitle()`: a bottom-right
  ticker of the data on screen — a ring buffer of at most 240 lines (`logLines`,
  `{t, scene, kind, text}`) fed by a status push on a 2.5 s cadence plus one snapshot
  on every scene change (detected in `drawLog` by comparing `movement` with the logged
  scene, so navigation, config loads and restore all log exactly once). The status is
  a **diff** against the previous push (`logBase`): only changed or new keys are
  logged, so an idle scene stays silent. Its core is `frameStats()` — statistics of
  `rsDrawn`, the last stroked list: the line count, the angle histogram folded mod 90°
  onto 0–45° (`ang<15` / `ang15-30` / `ang30-45`; the orthogonals read as their axis
  peaks), and the line-length distribution (`lenMu` / `lenSd` / `lenMax` — the
   gaussian's parameters — plus the `len<16` … `len>128` threshold buckets), joined as
   `k=v` pairs with ` | ` (Tamzen carries no middot glyph). The status is identity
   (`scene` / `mv` / `seed`) + `frameStats()` only — the former per-scene `LOG_METRICS`
   registry was curated away (scene state is now narrated by the scripts below, not a
   standing metric wall). **Narrative layer.** `SCENE_SCRIPTS` maps every scene key to a
   boot script (strings or builder functions); `logSceneEnter` queues its beats into
   `logQueue` staggered (+250 ms, then `LOG_BEAT_MS` = 320 ms apart) and `drawLog`
   flushes whichever are due — the queue reads `Date.now()`, never mixed with the
   `millis()` ticker. Any scene change drops the pending queue, so only the newest
   scene's script plays. Beats are built at flush time from guarded live state, so every
   number describes the frame on screen. `logPhaseWatch` narrates transition phase
   boundaries (`i-ii` p1/pause/grow, `ii-iii` f0/f1/f2, `iv-col-v` cv0/cv1/cvdone —
   mirroring `morphItoII` / `syncTransUI` / `cvSegs`) with an ASCII progress bar,
   re-pushing the length curve wherever the distribution animates. Multi-line entries are
   **art**: the first line is a right-aligned caption, the rest render left-aligned at the
   column's left edge — the `histArt` length curve (`lenStats`) and the `ART` tree / grid
   / cube / stack / pole drawings. Event lines stay short and distinct:
  scene changes, `snapSave`, and `regen` (the seed, marked `(guaranteed)` when the
  balance guarantee resampled it); MIDI notes aggregate instead of logging per note —
  `midiAgg` counts the burst and `drawLog` pushes one `N midinotes in Xs` line on a
  1.2 s quiet gap or every 10 s of continuous play. Interface state (camera, devices,
  CC bindings) is deliberately not logged. Rendering: Tamzen 16 px, right margin
  44 px, wrap 420 px, newest at the bottom, ink alpha = `logCur` × a per-entry age
  fade (newest 0.9 → oldest 0.35) with a dimmer scene tag; no glow, no border.
  `logFade` is the global target — dock fader `#logf` (`.cconly`, listed in
  `GLOBAL_CC_KEYS` like `lw`, persisted as `log` in `currentConfig` + `applyConfig` +
  `restore`) — and the drawn alpha eases toward it with the same `dt*24` + 0.02-snap
  rule as the titles, without the scene-change restart. The history is live telemetry:
  it is not persisted across reloads.
- **Per-scene control state.** Every dock control tagged `.scctl` carries the scene
  it belongs to: leaving a scene stores its values, entering restores them (by
  dispatching the events, so the existing handlers apply them and persist). `.cconly`
  controls are CC-learnable but their state lives elsewhere (the camera preset
  assignment is per scene already); the line-width slider and the session row (regen
  / seed / apply / speed) are global. **Every screen has the camera state selector.**
- **CC learn.** Every control on the current scene is learnable, plus the navigation
  cluster (prev / next / auto-play / scene dropdown), the mode cluster (edit / config /
  perform) and the model-collapse fold buttons (collapse Z / Y / X): a chip next to it
  arms it and the next CC from the controller binds to it (ranges scale 0–127 across
  their span, selects pick an option). A bound CC **applies** when the controller sends
  it and always takes priority over learn sessions: momentary buttons (prev / next /
  auto-play, and the `data-momentary` collapse folds and the plain mode buttons)
  trigger on ANY value (a 0-or-127 toggle controller presses them either way), toggles
  switch on above 64 and off below, ranges interpolate. Momentary buttons have nothing
  to send back (`ccNorm` returns null), so a scene change never re-fires them. Bindings
  are **local to the scene** of the control they belong to (the same CC can mean
  different controls in different scenes); the navigation cluster, the edit key and the
  line width keep one global binding, and the device config stays global. Arming a chip
  keeps learn mode on; the learn button itself is learnable — its CC toggles learn mode
  from the controller.
  Clearing: click (or right-click) a bound chip to clear that control, right-click
  a learn button to clear its own binding, and the config MIDI section's **clear cc
  maps** button clears every mapping at once. On a scene change every bound control's
  current value is **sent back** to the controller, so a controller using this
  information never jumps its own faders.
- **MIDI input & roles.** All MIDI configuration is **global**: it lives in the config
  overlay's MIDI section and the session config (trigger-input device for note on/off,
  controller-input device for CC, channel, jitter ranges, CC map) and never travels with
  a preset. Every live port carries exactly one `onmidimessage` running the role
  dispatcher (`midiHandler`), which checks the current role ids at message time, so one
  piece of hardware can be the rotation device, the jitter trigger and the controller at
  once. Roles at message time: **perform** — any note-on advances the album (ESC exits);
  **iii** — note-on starts a branch rotation (successive note-ons cycle 1 → 2 → 3),
  note-off (or a velocity-0 note-on) releases exactly the voice that note started,
  tracked per note number; **iii-abl** — the break / split / graft / slide sequence
  (note-off releases the sliding part the note started); **iii-slp** — the sleeper changes
  colour and direction; **iii-iv / iv** — a grid copy is highlighted; **iv-conf** — the
  confabulated tree colonises the frontier; **v / vi** — the scene's trigger per mode
  (cascade / tag capture / knot re-place; re-spread / blink / ignite / negate / burst);
  the **jitter trigger** device jumps the view per note-on. Controller CCs apply with top
  priority per the CC-learn rules above, and every bound control's current value is sent
  back to the controller on a scene change. The page is fully usable without MIDI; a
  saved device that is missing is listed with an " (unavailable)" suffix and re-selected
  the moment it reappears.
- **Layout rules (coherent across every movement & track).** The dock is a single
  padded column of **boxed `.grp` groups** (portrait: a scrollable strip along the
  bottom; landscape: a column along the right) — never glued to the canvas, never
  several control groups crammed onto one row. **Each transition phase is its own boxed row**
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
   **MIDI rotation**: a note-on starts one ADSR voice (`hatchRot`, tracked per note
   number, like the alignment rotation). A single voice turns the WHOLE field
   uniformly; two or more turn it as a **radial wave** — every element's envelope is
   delayed by its distance from the canvas centre over `hatchCtl.wave`, so the turn
   starts at the centre and travels outwards with the ADSR respected at every radius
   (the same radius always turns by the same angle: symmetric, never noisy). Note-off
   eases the voice's speed to zero over the release and the field HOLDS the angle it
   reached (`hatchAng`, a per-element Float32Array). One direction per gesture — a
   fresh trigger re-rolls `hatchRot.dir`, the notes of a chord share it — so opposing
   voices never cancel. `hatchRotStep` integrates the voices per frame (only while a
   voice is live; a uniform single voice computes its speed once), `ambient()` applies
   the per-element angle around each element's current centre (composing with any
   motion mode), and `hatchReset()` on scene entry/leave and on regen keeps the field
   pristine. `#hatchgrp` (speed / attack / decay / sustain / release / wave) is
   `.scctl` (per-scene memory, CC-learnable) and persists as `hatch`.
- **ii · training** — the FREE embedding of the shared ii/iii skeleton
  (`buildAlign`): three primaries from the origin with the same topology and
  lengths as iii, but every branch points wherever it grew (free, jittered
  directions) — organic, unaligned.
- **ii-int · exhibiting intelligence** — a LIVE 3D tree driven **entirely by MIDI
  notes** (no timer auto-fire): a note-on starts `treeCtl.par` **chew voices**
  (`treeStartChew`, tagged `note/k`) at leaf branches above the retreat depth
  floor; each chew deletes segments inward at `speed/40` per second. A chew
  **passes through forks**: every downstream branch is gone at once into
  `tree.budget`, the fork joint itself and the forks inside the killed subtrees
  are counted into `tree.forksLost`, and the chew keeps eating upward; a
  single-child cut kills the segment **with its other living children's
   subtrees** (into the budget), so nothing is ever orphaned. Chew paths **stop
   above the root** (depth 0 is never deleted) and **stop at the balance floors**:
   `treeChewFloorOk` simulates each deletion and ends the voice when it would drop
   its primary below `tree.floorN` / `tree.floorD`, so complete destruction never
   leaves a stub branch for the alignment phase — a chewed primary stays a tree in
   its own right. While the note is held, an
  **accent regrow voice** (`tree.regrow`) spends that budget at another joint in
  the accent colour/width (`treeCtl.accColor` / `accLW`, tagged `seg.acc`),
  growing fast (0.02 s/chunk) and **forked** while it still owes forks to the
  collapse, then plain growth at the normal pace (0.06 s) once caught up
  (`tree.forksLost` resets), so draining the budget never pushes the fork count
  up. Each chunk never exceeds the remaining budget (a regrow can never push
  alive past target) and **walks**: the next chunk continues from a new tip;
  after 3 extensions (`tree.regrow.ext`) the voice **retreats to the retreat
  point, forks a new branch there and continues from it** (the next retreat
  point is a tip of that new branch), so the accent reads as a branching stem
  instead of one long whip with micro-forks. The chew guard
  (`treeWouldCutAccent`) skips / re-paths any deletion that would cut the accent
  line off from the root — the regrow joint *or any living accent segment* below
  it — killing the accent's base would otherwise detach the whole branch; the
  dead-segment remap re-attaches children of pruned parents to the nearest
  surviving ancestor instead of a fresh root; and a regrow voice whose joint dies
  or grows nothing for 10 chunks retargets (`treeRetargetRegrow`), so growth can
  never stall on a stale joint. `growFrom`
  creates a joint's children before recursing into them — a depth-first dive
  would spend the whole chunk budget on its first chain and never fork.
  `treeTopUpForks` restores the fork count both ways (paired add/prune below
  the reference; above it, pruning one leaf child of a two-child fork paired
  with adding one child at a leaf joint), so forks stay flat at
  `tree.forksRef`. **Collapse and growth never cut each other**: a chew
  restarts from a clear leaf whenever
  its next segment would take the regrow's joint with it (`treeIsAnc` guard),
  and the regrow retargets (`treeRetargetRegrow`) to a joint clear of every chew
  path. Note-off (`treeEndNote`, called for the bare note and for every `note/k`
  voice) stops the chews, fades the accent **to black** over 1.5 s — the linewidth
  fades to `globalLW` over the same window so neither jumps at the end — and spends the
  leftover budget in ink, then `treeTopUpForks` restores the fork count to its
  make-time reference (`tree.forksRef`) with the paired prune so alive stays at
  target. `liveTreeFrame` advances chews / regrow / fades / the poly collapse on
  the frame clock and skips the dead-segment remap while voices hold segment
  indices. `ii-poly`'s divergent sprout (`treePolySprout`) is note-driven too: a
  note-on sprouts (one mutation at a time), the note-off releases it via
  `treePolyCollapse` (keeps one, collapses the rest with their subtrees), and the
  ink refill stops AT the target so the kept branch cannot overshoot it.
  Missed-note-off robustness: a note-on while a mutation is held collapses it before
  sprouting, the `POLY_MAX_HOLD` (12 s) failsafe collapses a stranded mutation from
  the frame clock, and leaving ii-poly releases it, so the shared tree never carries
  colors into the next scene. Slider maxima were raised "until it's too much" (speed 400,
  retreat 10, multiplier 16, parallel 16, complexity 10).
- **ii-poly · polysemanticity** — reuses the ii-int live tree, but the ii-int chew /
  accent-regrow voices are ii-int's: in ii-poly a note-on triggers ONLY the mutation.
  It sprouts up to `polyN` (2-4) **divergent, differently-coloured branches on
  the same branch simultaneously** (each a different seed/direction); the mutation
  holds for exactly as long as the note, and the note-off keeps **one** and
  collapses the rest — removing each
  discarded branch's **entire subtree** (root + twigs) so nothing is left floating /
   orphaned — with the selected collapse mode, before picking a new branch to repeat.
   The mutation is the only voice ii-poly has and it only touches sprouted branches:
   collapse removes discarded sprouts' subtrees, never a primary (primary stats are
   invariant across sprout / collapse cycles), so no training-tree branch is
   destroyed here. Entering it from ii-int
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
   only regen resets. An activation on an **unrotated** branch picks a new **random axis
   through the root** (any direction in 3D; only the root point stays fixed) plus a new
   sense, so successive first-time performances never repeat the same swing; an
   activation on a branch that **holds an angle continues around its existing axis and
   sense** — re-picking the axis per activation snapped the held orientation somewhere
   else (the branch read as jumping back to its origin). Each held branch keeps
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
  **MIDI** drives the same rotation: a device picker sits in the config overlay's MIDI
  section; note-on starts a rotation — each successive note-on moves to the next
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
  global speed slider lives in the dock's session row. All transition params persist in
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
   select chooses root/leaves × next/random; the *fade colors* toggle fades the poly
   colours out before the fold — they only exist on the live tree); **phase 2 · hinge** ramps the
  skewPrimary (pi 2) subtree's hinge skew (rotY .4 then rotX .24 about the origin —
  the primary's base) so the fold completes exactly onto iii — with **no dotted
  copy**: a ghost branch that pops in at the phase start and fades out by t=1 read
  as an extra artifact, so the hinge simply ramps the skew into place. `morphIII`
  settles the camera pose onto `CAM_III` as t→1 (bounded
  wobble mid-transition), so the final frame is literally the iii view — tree AND
  pose. The orbit **cam** group is visible and applies (`morphIII` routes through
   `camRender` when on). **Every entry lands on iii**: arriving from a live-tree
   track (ii-poly/ii-int) there is no pre-lerp and no skeleton replacement:
   `liveFoldSegs()` feeds `morphIII` the live tree itself — free embedding = its exact
   current positions, aligned embedding = the same topology re-anchored from the root
   with every segment on a pseudo-random positive axis (the spread rule `buildAlign`
   uses; snapping to each segment's *dominant* axis stacks the correlated live
   branches collinearly into a clump) with the roots pinned one per axis, and any
   segment whose parent was chewed away mid-flight re-attached to the nearest
   surviving ancestor — so the fold develops the tree as it stands (chew gaps,
   mutations, regrown branches included) for any seed or upstream state. Because
   the seed guarantee and the chew floors keep every primary a viable tree, the
   folded tree always reaches alignment with three branches that are each a tree
   in their own right — the phase-2 fallback of copying the smallest branch as the
   dotted hinge version and cutting it off the root is not needed. Because the
   ii→iii arrival list (`staticPrims`) is   iii's settled list (same geometry, same
   `CAM_III` pose), journeying ii→iii → iii is a no-op lerp: `next` never jumps.
   The settled view **stays the folded tree** — no reconcile crossfade
   and no regen at completion (that loaded a second tree model and unloaded the folded
   one); the canonical iii's dashed gap is applied to the folded tree instead
   (`applyGapDash` dashes its largest primary subtree; it lands dashed, no pop, and the
   next step finds its dotted branch), and the seq hand-off resets
   `tParam`/`transPlaying` to 0. **The fold's final model is saved as the scene
   end-state on every completion** (`snapSave('ii-iii')`, a re-fold overwrites it):
   the aligned endpoints with the hinge skew baked into the **hinge subtree only** —
   exactly as the t=1 frame applies it, so the saved model is the view ii→iii actually
   settled on. `iiiFoldWorld()` re-derives each segment's primary from `par`, and
   `treeIIIWorld()` returns the fold when one exists — the single choke point through
   which iii, abl, slp, deployment and the static prints all continue from the tree
   the fold produced; `regen` on ii-int/ii-poly/ii-iii deletes the stale fold. With
   the camera button **off** the fold does not force
  the scene's base pose on a hand-off: `camRender` already carries every settled scene
  over via its eased effective pose (`camPoseCur`), and the morph scene was the only
  bypass — its OFF path now starts from the view that was on screen at the cut
  (`camPoseCur` for any source, or the inherited orbit orientation `treeCam` for a
  live-tree entry), eases onto `CAM_III`, and at completion hands the landed pose back
  to `camPoseCur` so the next scene opens on the landed view instead of easing back
  from a stale base pose. The ON path keeps using `camRender` unchanged. The `t` scrubber is `.cconly`, not `.scctl`: a saved
  per-scene `t` value dispatched as an input event hijacked fresh transitions and
  landed the fold straight at the settled view.
- **iv-col · model collapse** — the confabulated grid folds: `collapseAxis('z'|'y')`
  pushes the top layer of that axis one level down per press (cells at the axis max
  decrement by one; `collapseAxis('x')` folds all cells onto the bottom layer in a
  single press), so nodes stack instead of disappearing and the triggers
  (`vectHop(false, true)`) keep replacing random nodes in the pile. `#colgrp` (below
  the canvas) holds the three buttons plus the remaining-dimensions readout; buttons
  disable at spread 0. The camera target is the centre of mass of the folded cells
  (+ the current tree radius) and the centering bbox is the colony (`bbF`), so the
  focus converges on the pile as it condenses.
- **iv-col → v · thinning → reorganise** — the transition between model collapse
  and termination: a stateful engine scene (`cv`), entered as a **direct copy** —
  `navigate` has an early branch for it (a journey morph between two engine lists
  only lerps stretched random endpoints). Phase 0 breaks a few bridges out of each
  collapsed tree as whole pieces. The thinning is **trigger-driven**: each
  note-on (`onMidi`) calls `cvBreakOne`, which cuts one bridge out of a piece's
  CURRENT body (`cvComponents` splits what is left; the detached part plus the cut
  segment float away and fade, `CV_FADE`), so the body shrinks with every break
  and `gone` is the share of **all** geometry — a pre-detached-fragment model left
  the whole body visible at "99 % gone". A body of one segment detaches whole, so
  the share reaches 100 %; `cvTargets`/the reorg lerp tolerate empty bodies. The
  trickle (one break every 2.5 s) runs only while the configured trigger device is
  NOT connected (`!midiPort`). Phase 0 has **no time failsafe** — it waits for the
  triggers until `gone` (CC slider, default 80 %) is reached; the only safety is a
  pile with nothing left to break. Phase 1 reorganises the remaining pieces
  into a cube whose edge is ~1.2× an average piece's extent at `cube` 1 (`cvTargets`:
  the pieces FORM the cube — eight biggest at the corners, rest on edge midpoints),
  each piece turning to the best of the 24 axis-aligned rotations (`CV_OCTET`) so
  it stays orthogonal and the mass reads as a cube; then draws every leaf to the
  centre in `CV_ACCENT`, plus the cube suggested by random partial accent runs
  along its twelve edges (`cvEdgeRuns`, share = `edges` CC slider, default 35 %),
  as the handoff to v. Entering from `iv-conf`/`iv-col` copies the colonised trees
  as the pieces; direct entry builds a synthetic pile. The transition always
  operates on the **live collapsed pile** (`cvPileFromVect`: colonised trees at
   their current cell positions — collapsing before entering is respected); the
   saved snapshot `iv-col-v` is written when the thinning completes and again
   as-is when `iv-col-v` is **left**, and is only a fallback for a direct entry
   with no live scene behind it — restoring it over a
   live pile would blow the collapsed grid open again to an older layout. `regen`
  sets `cvFresh` and builds a new pile. `ambientOn` excludes this and the v/vi
  scenes: ambient spin shreds engine figures. Controls: `#cvth` / `#cvdr` /
  `#cvcu` / `#cvedge` (`.scctl`, CC-learnable); effect rows hidden, camera on the
  pile.
- **v · termination** — provisional scene, one engine (`terSegs`) over the copied
   iv-col-v end state. The **first frame is a perfect copy** of that scene's last
   frame (the golden rule): `terInit` keeps the live collapse's fragment alphas, the
   world leaf→centre hand-off lines and the suggested-cube runs as `ter.copy`, and
   `terSegs('base')` renders the pieces at full alpha plus those, while the camera
   hand-off freezes the outgoing pose. From that copy the **cage** assembles itself:
   `terCage` builds the cube's six **external planes** as a bar mesh (no internal
   lattice) — 48 bar slots — and the orange lines **keep moving out of the core onto
   it** on an ambient, staggered timeline (`terSegs` emits each slot from the centre
   on a seeded-shuffle order, ~120 ms apart, easing over ~0.8 s; not one per note-on,
    so a base note-on has nothing to spend). A settled bar is **laser/electric** —
    its endpoints crackle on a fast noise field (`noise1` at ~9× the cage clock) and
    its alpha flickers (~13×), scaled to the cage half-size, on the cage's own clock:
    always on (not gated on the motion select), because the cage lives in world space
    and the 2D ambient pass is off for the v family, so it never sits as dead straight
    thin lines. The highlight cascade (lighting parts of the orthogonal structure) moved
   out of the base into **synaptic tagging**; avalanches (the `v-av` track;
   scale-free cascades growing over the tree's adjacency graph, children dropped at
   random so cascade sizes vary with no characteristic size), synaptic tagging (a
   note-on marks a new 3-axis cross and a later note-on captures the oldest;
   uncaptured marks decay; captured persist as solid 3-axis crosses; the highlight
   cascade pulses here), and the criticality engram (the
   **complete static cage** — every external-plane bar emitted — holding an ordered lattice half /
   jittered chaotic half with a dense knot at the boundary) complete the movement.
   `#vgrp` carries the cascade rate (`v.rate`); the base cage builds on its ambient
   timeline (a base note-on has nothing to spend), while note-ons fire cascades
   (`v-av`) / capture tags (`v-tag`) / re-place the knot (`v-eng`) per mode. The thinning's gone-share gate counts **broken** segments at
   break time (`cv.brokenSegs`), not faded fragments, so the threshold stops
   destruction in real time.
- **vi · epoch** — provisional scenes, one `epSegs` engine per track: model soup (the
  base; overlapping copies blend over ~20 s, `#vig` copies slider = `vi.copies`, a
  note-on re-spreads), orphaned checkpoint (static archive grid of frozen miniatures;
  note-on blinks one), global ignition (local per-segment flicker until a note-on
  switches to one global phase for good), maximum entropy (uniform hatch carrying the
  stage-i field modifiers; a note-on sends a noise flow — x, y and a hair of z — through
  it), apophasis
  (stroke-by-stroke negation in random order leaving the hypothesis motif), omega point
  (streams spiralling into a pole knot; note-on bursts). The generic effect rows are
  hidden in both movements and the camera applies (`build3` world segs; the flat hatch
  fields lift onto the z=0 plane like the other settled views).

**Track placeholders.** Every album track has an indented placeholder entry under
its movement in the p5 registry (like `i-expect` / `i-wrong` under `i`), so the
dropdown lists the whole album:
I: expect experiment · wrong preset — II: exhibiting intelligence ·
polysemanticity — III: misaligned abliteration · ungrokking sleeper agent —
IV: vectorial confabulation · model collapse — V: synaptic tagging · neuronal
avalanche · criticality engram — VI: model soup · orphaned checkpoint · global
ignition · maximum entropy · apophasis · omega point · expect experiment
(reprise). The II track reuses its movement's geometry as a placeholder visual;
III's `iii-abl` and `iii-slp` are full interactive scenes (above); IV's `iv-conf` and
`iv-col` are full interactive scenes (above); the V and VI tracks are provisional
scenes (above) pending a final visual-language pass.

---

## 6. how to add things

**Add / change a movement:**
1. Write the builder as a pure function in `generate.mjs` (seeded, 1000×1000,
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
- **One divisor, clamped, shared by fit / projection / centering.** A close-range
  rest distance puts part of the content behind the camera plane; an unclamped
  perspective divisor then projects it inverted (streaks, blank canvas, a runaway
  centre spring chasing an exploding desired centre). Clamp the divisor (`DMIN`),
  fade segments near the plane instead of streaking them, and use the SAME rule in
  `bboxOf`, `pt()` and the close centering so the two cancel at any pose. The centre
  spring also needs a velocity feed-forward: a critically damped spring lags a ramping
  desired centre by ~2·v/om, which pushed orbiting far content off-screen with the cam
  on. The feed-forward is **low-passed** (τ 0.25, clamped ±1200): differentiating cDes
  raw spikes on any *step* (a tiny parameter change, a nudged focus) and yanks the
  spring across the canvas — the "tension spring" jump. The springs are soft (wide
  om 4.5, close 8) and every ease is slow (fit zoom-out τ 0.35, rest distance τ 0.7,
  base pose and rotation centre τ 0.6), so the smallest change settles directly into
  its position instead of jumping. The rotation centre is the eased CONTENT centroid over ALL segments (continuous
  across cuts — the ghost lattice dominates the confabulation centroid), not the world
  origin; and in the confabulation / collapse scenes the centering bbox EASES from the
  grid onto the colony with the colonised fraction, so the cut frame equals the
  deployment scene's last frame.
- **The batched stroke path writes raw canvas state.** `drawList` batches
  consecutive segments into one `drawingContext` path and sets `strokeStyle` per
  style group itself; its fallback was a hardcoded `#000`, so every dark palette
  drew black ink on a black ground (invisible) while mono looked fine. The
  fallback is the palette ink (`artInk`); any new raw `drawingContext` colour
  write must read the palette too.
- **A `trackFrom` track renders the static `build` list, not `build3`.**
  `currentWorldSegs` skips `build3` for entries with `trackFrom` (the track tween
  morphs the 2D build lists), so a track whose live content lives in `build3`
  (engine scenes like `terSegs` / `epSegs`) silently renders its static first frame.
  Engine scenes self-init per movement and key on the seed; leave `trackFrom` unset.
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

- ~~Port v · vi into the registry.~~ **Done provisionally:** v and vi are live scenes
  (above); their visual language still wants a final pass (the engram knot, the omega
  spirals and the checkpoint archive are first-cut readings).
- ~~Decide whether iii should reuse the ii→iii transition's aligned embedding so
  `transition(t=1) → iii` is literally the same image plus dashes.~~ **Done:** the
  shared skeleton (`buildAlign`) makes iii and the ii→iii fold one topology; the
  hinge ramp + pose settle make `transition(t=1)` literally the iii view.
- Whether the i→ii morph should preserve branch correspondence (like ii→iii)
  instead of the resampled field-match.
- Fold the locked system into the final A4 booklet (page order / imposition TBD).