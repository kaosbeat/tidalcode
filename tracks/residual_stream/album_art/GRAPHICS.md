# Residual Stream — graphics & animation spec

A condensed description of the visual language and the animation of every movement and
track, written in one common style. It is the *what* (the picture and how it moves);
`ARCHITECTURE.md` is the *how* (the code, helpers and pitfalls).

## shared rules

- **Surface.** Black ink on white; the virtual canvas is 1000×800, letterboxed into a
  square window. Colour is opt-in (the polysemanticity palettes); the default reading is
  monochrome. Dotted / dashed lines come in several flavours.
- **Dimension.** Trees and their transitions are rendered in **true 3D** through a
  perspective camera; the flat hatch fields of `i` are the only genuinely 2D state. A
  global orbit camera (on/off, movement type, speed, lens) is available for the settled
  views and the tree tracks; it only moves while on and every view rests at its base
  pose with it off (toggling resets the offset, so nothing jumps), and
  a **manual** movement type lets you drag on the canvas to orbit the camera in 3D,
  Blender-style (global — every camera box has it); switching between camera types
  carries the current view over — zoom and pan included — so nothing jumps, and every
  zoom change eases rather than snapping. The camera's settings (on/off, type, speed,
  lens, presets, jitter) live in a semi-transparent overlay opened from the scene
  page; each scene can have a camera preset assigned, recalled on scene change. A
  **jitter** type jumps the view to a new random offset per axis on every note-on
  from a chosen trigger device (channel selectable; a separate controller device
  sends the CC-learnable ranges, including how much the zoom may change per jump)
  while keeping the tree centered. Two **framing modes**: **wide** always fits the
  whole object and slowly re-centres when part of it drifts out of view; **close**
  fits the scene's subject (the sleeper, the highlighted grid copy, the
  confabulated tree …) to half the screen and follows it — if a sudden move would
  push it out of sight, the camera pulls back until it fits again. Both follow with
  a smooth deceleration-then-acceleration, never a jerk.
- **Randomness.** Everything is seeded (`mulberry32`); the same seed always rebuilds the
  same art. Regrowth and mutation reuse the *same morphology formula* as the original
  growth, so new branches read as the same bush / genus.
- **Phase end-state snapshots.** Scenes continue their predecessor's story, so each one
  auto-saves its end-state the moment it completes (and the top bar's **save state**
  button saves the current state on demand); snapshots live in localStorage and travel
  with save json / load json. Jumping straight to a scene whose predecessor state is
  missing or unfinished (dropdown, `next` before the triggers arrived, `prev`) restores
  the saved end-state instead, so a picture never starts from an unprocessed state.
- **Transitions are phased.** Each transition is a set of labelled phase groups with an
  active indicator; phases that are not running are greyed but stay clickable. Camera
  controls appear only where a camera is meaningful. The play / t row is shared by both
  transitions.
- **No camera jumps.** Moving between scenes never snaps the viewport: the camera view
  carries over (orbit phase, anchor, manual zoom/pan, fit all persist), the base pose
  eases into the new scene's, preset recalls tween, and every scene opens on exactly
  the frame the previous one ended on — fades and rebuilds start a beat later, so the
  first frame is the last frame plus the start of an animation.
- **No orphans, no depletion.** Branch removal is leaf-first (a segment dies only once
  it has no living children) and regrowth tops the tree back up to its target density, so
  the tree never collapses, floats or drains.
- **MIDI input.** A global device picker in the top bar feeds the alignment branch
  rotation: note-on starts a rotation (successive note-ons cycle the branches), note-off
  stops it. On `iii-abl` the same note-ons drive the break / split / graft / slide
  sequence instead (note-off releases the sliding part the note started); on `iii-iv`
  they highlight a grid copy and on `iv-conf` they rewrite the confabulated tree; the
  page is fully usable without MIDI.

---

## movements & tracks

### i · initialization — *preset*
- **graphic:** the pristine activation hatch — a full lattice of equal-length black
  strokes with no gaps; the untouched, un-run state.
- **tracks:** *expect experiment* (a gradual rotation noise-field that reads as
  superpatterns) · *wrong preset* (the expect field plus a resonant filter — ringing,
  clipping, aliasing — so it turns chaotic).
- **animation:** ambient rotation / chaos; the view stays at its default flat pose (no
  orbit camera here).

### i → ii — *attract · settle · grow*
- **phase 1 · attract:** a particle condense — elements launch and fall into the ringed
  anomaly seeds (gravity / orbit / chaos / launch).
- **phase 2 · settle:** leaf-first retreat; the camera zooms onto the living, almost
  collapsed seeds while the others fade.
- **phase 3 · grow:** the tree grows branch by branch in true 3D; the cam adds an orbit.

### ii · training — *emergence*
- **graphic:** the free embedding of the shared ii/iii skeleton — three primaries whose
  branches point wherever they grew (jittered, free directions): organic, unaligned, no
  grid; same topology and lengths as iii, only the directions differ.
- **animation:** gentle ambient drift; reads as 3D through the shared tree pose.

### ii-int · exhibiting intelligence
- **graphic / animation:** a **live 3D tree** that is constantly changing — on a timer a
  branch retreats (leaf-first, outer canopy only) and new branches regrow from leaves
  using the same morphology, forced to fork so complexity is preserved.
- **controls:** speed, retreat depth, **multiplier** (retreat amount = multiplier ×
  retreat, regrown to match), complexity, collapse (shrink / explode / fold),
  grow (burst / push / sprout); camera available.

### ii-poly · polysemanticity
- **graphic / animation:** the same live tree, plus a mutation — on a cooldown one branch
  sprouts up to four **divergent, differently-coloured** branches simultaneously (different
  seeds / directions), holds them, then keeps one and collapses the rest (whole subtree)
  with the chosen collapse mode, before picking a new branch. Entering it preserves the
  tree and camera from ii-int.
- **controls:** palette (all-black / spectrum / ice / ember), dash flavour (solid + four
  dotted), branch count, **multiplier** (scales the retreat and the divergent sprout
  burst); camera available.

### ii → iii — *fold · hinge*
- **source:** one skeleton, two embeddings — every entry folds the shared skeleton
  (each segment lerps from its free ii direction to its aligned axis direction, a pure
  rotation of one topology); arriving from a live-tree track first morphs the
  on-screen tree into the canonical ii tree, then folds the same skeleton.
- **phase 0 · hold:** same view / tree, with an optional *fade colors* toggle.
- **phase 1 · fold:** branches fold into the orthogonal grid one at a time, in 3D; the
  gap primary dashes on exactly as its segments land, so t=0 matches ii.
- **phase 2 · hinge:** the skewed primary hinges about its base (rotY .4 → rotX .24)
  into iii's skew — no dotted copy (a ghost branch that popped in and faded out read as
  an artifact); the final frame is exactly the iii tree *and* the iii camera pose.
  Camera visible.

### iii · alignment — *intervention*
- **graphic:** the aligned embedding of the shared skeleton — the orthogonal 3D tree
  rendered with a stronger perspective pose so its depth reads; one primary removed (a
  dashed gap) and one skewed out of line (hinged about its base).
- **animation:** settled; ambient only.
- **branch rotation:** each of the three primaries can be turned about the root — the
  root stays fixed and the whole branch swings; every start picks a new random axis
  through the root (any direction in 3D) and a new sense, so no two performances repeat.
  Panel buttons pick and toggle the branch (with a speed slider); a stopped branch
  **holds** its angle and keeps rendering at it (clicking it resumes from there;
  only regen resets). The turn follows a per-branch ADSR envelope (attack / decay /
  sustain / release sliders): the speed ramps up from zero at the branch's current
  position, eases to the sustain speed while the note is held, and eases to zero on
  note-off; branches are independent voices (max 3 poly), so several can turn at once
  and note-off releases only the branch that note started (tracked per note number,
  so overlapping notes can never mis-release each other). MIDI note-on starts a
  rotation (each successive note-on moves to the next branch) and note-off stops it;
  the branch buttons light only while a voice is active. The camera
  zooms out instantly to keep the arm in view and holds that framing while a branch is
  held; it releases slowly to the canonical view only when nothing is held — it never
  pumps. The last MIDI device is remembered; a device that is not connected is listed
  with an " (unavailable)" suffix and re-selected when it reappears.

### iii-abl · misaligned abliteration — *intervention, taken apart*
- **graphic:** entered from iii by a **direct copy** — the tree exactly as it is on
  screen (held rotations included) and the camera pose carry over, so the scene opens
  on the view you left.
- **break:** the first MIDI note-on breaks one solid primary off the root — it turns
  about the root until horizontal, then slides to a line above the view; the second
  note-on breaks the other solid primary the other way, and the two bases align into
  **one straight line** across the top. The root stays an empty slot: broken primaries
  leave nothing behind.
- **split + graft:** further note-ons split the dashed gap branch into equal parts
  (by path length; a part-count slider, 2–16, re-splits live until the first part
  detaches) and graft **one part per note-on** at a random point of the solid tree.
  The small parts **keep the tree's orthogonal alignment** — only their root moves;
  the misalignment lives in the break.
- **slide:** once every part has migrated from the root, each further note-on cycles
  to the next part and holds it **walking the solid tree as a random walk** — a
  random child at every fork, backtracking at a dead end (and at the root into a new
  random child) so the parts keep moving instead of piling up at a path end — under
  the alignment scene's ADSR envelope (the same speed / attack / decay / sustain /
  release sliders, which show in this scene; the branch buttons hide). Note-off eases
  that part to a stop and it **holds** where it reached; several parts walk at once.
- **animation:** every break / graft / slide eases over ~0.5 s (a broken primary
  rotates rigidly then slides; a graft's root eases to its attachment point). The
  dotted parts are **black by default** with a palette selector (black / spectrum /
  ice / ember) to colour them **and their own linewidth slider**, and the tint / ink /
  length rows are dropped in this scene. Camera available.

### iii-slp · ungrokking sleeper agent — *the agent that stays*
- **graphic:** entered with a full copy of the state misaligned abliteration was left
  in (broken primaries, split parts, frozen positions) and the same view.
- **settle:** the colours fade back to black and, once the fade is complete, the
  dotted lines become full lines — the tree reads as settled solid black.
- **the sleeper:** one part stays dotted and coloured and keeps moving very fast
  across both remaining trees (they join at the anchor), changing colour and
  direction on every note-on — a chaotic impression. Note-off does nothing.

### iii → iv · deployment — *the agent, copied*
- **graphic:** entered with the sleeper scene's frozen state and view, in two beats.
  First everything but the sleeper **deconstructs**: all other lines fade out while
  the sleeper stays coloured. Then the grid **builds up**: the sleeper is one of the
  grid elements — the inner cell nearest the middle, so the lattice centre sits half
  a cell off it — and the copies of the cubic **8×8×8 grid** fill the lattice **one
  by one at random positions** around it, all black.
- **animation:** the build-up settles in ~4 s; after that the scene is
  settled — no ambient drift, and the motion / tint / ink / length rows are hidden.
- **MIDI:** every note-on highlights a different copy — one at a time, a new random
  colour per note. The hop is **random, not sequential**: it can land far away, and
  in close framing the camera follows the highlighted copy across the grid.
- **state:** the settled end of the transition is the `iv · deployment` base view —
  the same grid fully faded in, the sleeper coloured in the middle. Selecting it
  directly lands on that end frame; arriving from the transition keeps its grid and
  highlighted copy, and note-ons keep highlighting copies there too.

### iv · vectorial confabulation — *the rewrite*
- **graphic:** the copies stay as a faint ghost lattice around the view while one
  **confabulated tree** stands at the middle of it — the camera frames the tree,
  the lattice reads as context around it.
- **the rewrite / colonisation:** every MIDI note-on the confabulated agent hops to
  a random node **next to the colonised region** (any side of the frontier) and
  replaces that sleeper copy with a freshly drawn **orthogonal** tree — the same
  size as the sleeper's shape, a **different seed every time** — drawn in segment by
  segment while the old tree stays behind as a colonised node. Once no frontier is
  left (whole grid colonised) it replaces random nodes instead.
- **camera focus:** the wide focus is the **colonised part of the grid**: it holds
  the grid for a beat at the cut and then eases onto the colony. **Close** frames
  the **current confabulated vectorial** — its radius spans most of the view, the
  lattice and the colonised nodes fade out (at close range they would sit behind
  the camera plane), the camera rests a third of the way in, and the manual wheel
  zooms beyond the rest framing.
- **controls:** tree **size**, **forks** (complexity), **build** (the draw-in time
  in seconds after a hop: 0.5 fast · 8 slow), **grid** size (the ghost lattice),
  **root orientation** (up / down / left / right / front / back) and a palette for
  the confabulated tree; the motion / tint / ink / length rows are dropped in this
  scene too. Camera available.

### iv · model collapse — *degradation*
- Registered slot, not yet ported (placeholder).

### v · termination — *terminal*
- **tracks:** *synaptic tagging* · *neuronal avalanche* · *criticality engram*.
  Registered slot, not yet ported (placeholder).

### vi · epoch — *apophasis*
- **tracks:** *model soup* · *orphaned checkpoint* · *global ignition* · *maximum entropy* ·
  *apophasis* · *omega point* · *expect experiment (reprise)*. Registered slot, not yet
  ported (placeholder); the reprise closes the album loop back to the un-run hatch.