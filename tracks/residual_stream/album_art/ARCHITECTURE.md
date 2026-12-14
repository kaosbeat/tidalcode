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
- **Presentation.** The p5 canvas is a square window (1000×1000) with the 1000×800
  art letterboxed inside (the hatch overscan covers the bars). Layout is
  orientation-aware: portrait puts global controls top and animation/transition
  controls bottom (horizontal); landscape puts global controls left and the rest
  right (vertical columns).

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
  = more chaotic.
- **ii · training** — free-direction stochastic tangle (organic, unaligned).
- **iii · alignment** — orthogonal stochastic 3D tree, perspective camera; one
  primary removed (dashed gap), one skewed out of line. Locked variant:
  `yaw .2 · pitch .15 · skew .4 · skewP 2 · gapP 1`, seed 7.
- **i→ii** — hatch resampled into the tangle (scrub + play).
- **ii→iii** — one topology, flat-2D ↔ 3D-aligned embeddings (scrub + play).
  End frame is deliberately un-dashed; iii is that geometry *plus* the dashes.
- **iv · v · vi** — registered slots in p5 (`ORDER`), not yet ported.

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

## 7. open questions / next steps

- Port iv · v · vi into the registry (and decide their visual language).
- Decide whether iii should reuse the ii→iii transition's aligned embedding so
  `transition(t=1) → iii` is literally the same image plus dashes.
- Whether the i→ii morph should preserve branch correspondence (like ii→iii)
  instead of the resampled field-match.
- Fold the locked system into the final A4 booklet (page order / imposition TBD).