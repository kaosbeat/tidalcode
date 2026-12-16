# Residual Stream — visual language & animation spec

A condensed description of the visual language and the animation of every movement and
track, written in one common style. It is the *what* (the picture and how it moves);
`ARCHITECTURE.md` is the *how* (the code, helpers and pitfalls).

## shared rules

- **Surface.** Black ink on white by default; the virtual canvas is a square,
  1000×1000, matching the square window the live sketch renders in. The global
  palette restyles the graphics too: each preset is exactly two colours — an ink and
  a ground (`white / black`, `green / black`, `black / green`, `black / orange`,
  `black / white`, `cyan / black`, `cyan / magenta` (cyan art on a magenta ground),
  `magenta / black`) — and the whole app, chrome and canvas art (and the SVG export),
  flips to that pair at once. Scene colours (the sleeper, polysemanticity, …) stay
  opt-in accents on top of the pair. The static print source (`generate.mjs`) stays
  black on white. Dotted / dashed lines come in several
  flavours.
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
  page; each scene can have a camera preset assigned, recalled on scene change. The
  MIDI config (devices, channel, ranges, CCs) is global and never travels with a
  preset. A
  **jitter** type jumps the view to a new random offset per axis on every note-on
  from a chosen trigger device (channel selectable; a separate controller device
  sends the CC-learnable ranges, including how much the zoom may change per jump)
   while keeping the tree centered. Three **framing modes**: **wide** always fits the
   whole object and slowly re-centres when part of it drifts out of view; **close**
   fits the scene's subject (the sleeper, the highlighted grid copy, the
   confabulated tree …) to half the screen and follows it — if a sudden move would
   push it out of sight, the camera pulls back until it fits again; **wider** looks
   at the centre from a distance — the whole figure small and centred, and the
   camera itself neither moves nor shakes. All follow with a smooth
   deceleration-then-acceleration, never a jerk.
- **Randomness.** Everything is seeded (`mulberry32`); the same seed always rebuilds the
  same art. Regrowth and mutation reuse the *same morphology formula* as the original
  growth, so new branches read as the same bush / genus.
- **Phase end-state snapshots.** Scenes continue their predecessor's story, so each one
  auto-saves its end-state the moment it completes (and the config overlay's **save state**
  button saves the current state on demand); snapshots live in localStorage and travel
  with save json / load json. Jumping straight to a scene whose predecessor state is
  missing or unfinished (dropdown, `next` before the triggers arrived, `prev`) restores
  the saved end-state instead, so a picture never starts from an unprocessed state.
- **Transitions are phased.** Each transition is a set of labelled phase groups with an
  active indicator; phases that are not running are greyed but stay clickable. Camera
  controls appear only where a camera is meaningful. The play / t row is shared by both
  transitions.
- **Modes & chrome.** The canvas is a square, centred on black, as large as the
  stage leaves. Play mode hides all chrome: hovering the screen edges reveals the
  navigation (scene dropdown, prev / next, play/pause auto-play) and the modes
  (edit / config / perform) plus the MIDI learn button. Edit reveals the live
  controls with their per-scene state; perform is all-MIDI navigation (note-ons
  advance the album, ESC exits). The config overlay holds dev/debug, the MIDI
  inputs, save / load / save-as-default, and the camera preset config. Every control
  on a scene is CC-learnable, and on a scene change their values are sent back to
  the controller so its faders never jump. The chrome is a sober terminal: Tamzen
  bitmap mono (MIT, amcchord/fonts-for-e-ink, bundled in `p5/fonts/`) at its native
  16 px, phosphor-green accent on black, square corners, no glow. The scene menu
  reads in bracket form — sections `[ movement - name ]`, tracks indented as
  `< name >`, transitions as grey divider lines `---- a -> b ----`. The palette is
  a global setting (mono — white on black — plus phosphor, green-inv, orange, paper,
  magenta, cyan and magenta/cyan: each one ink/ground pair), and the scrollbars are
  custom thin square thumbs in the palette's own line colour.
- **Story.** The golden standard (`the story (golden standard)` section) is canonical:
  every graphic, animation and control reading is downstream of it; where a visual
  reading and the story diverge, the story wins and the visual is the one that is wrong.
- **No camera jumps.** Moving between scenes never snaps the viewport: the camera view
  carries over (orbit phase, anchor, manual zoom/pan, fit all persist), the base pose
  eases into the new scene's, preset recalls tween, and every scene opens on exactly
  the frame the previous one ended on — fades and rebuilds start a beat later, so the
  first frame is the last frame plus the start of an animation.
- **No orphans, no depletion.** Branch removal is leaf-first (a segment dies only once
  it has no living children) and regrowth tops the tree back up to its target density, so
  the tree never collapses, floats or drains.
- **Scene titles.** Every scene carries its story over the art: the movement title set in
  VT323 (24 px bitmap-derived terminal face, OFL, bundled) at display size with
  occasional glitch bursts (horizontal slices shoved sideways), the track title smaller on
  the same face when a track is active, then the movement quote and the track's
  provenance note in Tamzen — the quote rather big, the note small but legible — on a
  ground-coloured plate with a hairline frame so they stay legible over the art
  without a third palette colour, anchored bottom-left so fading the title out never
  moves them. Two
  global faders, title and subtext, fade each block independently (CC-learnable in every
  scene, like linewidth); both ease in from zero on every scene change. Transitions carry
  no title.
- **HUD log.** The third globally-fadeable text layer: a sober cyberdeck ticker anchored
  bottom-right (right margin 44 px, wrap 420 px, newest at the bottom, at most eight
  entries), set in Tamzen 16 px with no glow and no border. It is telemetry, not eye
  candy, and it reports the data on screen rather than the interface: the core of every
  status is the frame statistics of the last drawn list — line count, the angle
  histogram folded mod 90° onto 0–45° (the orthogonals read as their axis peaks), and
  the line-length distribution (mean / sd / max plus threshold buckets, the gaussian of
  the figure) — around the scene's own metrics (chews / eaten / regrow for the live
  tree, colonisation for the grid scenes, …). Status pushes are diffs: on the 2.5 s
  cadence and on every scene change only the keys that changed are logged, so an idle
  scene stays silent. Event lines stay short and distinct — scene changes, seed regens,
  snapshot saves — and MIDI notes never log individually: they aggregate into one
  `N midinotes in Xs` line per burst (a quiet gap closes it; continuous play flushes
  every 10 s). Status lines are prefixed `#`, events `>`; each line keeps a dim scene
  tag so the history stays readable across scene changes. One global fader (CC-learnable,
  persisted as `log`) fades the column; the history itself is live telemetry and is not
  persisted.
---

## the story (golden standard)

The canonical narrative of the album: what every movement and every track means, with
the provenance of each title. Every visual reading in this doc and in both sources of
truth is downstream of this text.

### I. INITIALIZATION

*The system before it knows anything.*

**expect experiment** — *[coined]* The hypothesis is entered before the apparatus is
calibrated. Everything that follows is downstream of an assumption that has not yet been
tested.

**wrong preset** — *[coined, but "preset" is genuine studio and ML vocabulary]* A default
configuration inherited from somewhere else. The model begins in a state designed for a
different task, and every subsequent behavior is a misreading of that inherited intention.

---

### II. TRAINING

*Capability appears. Something is home.*

**exhibiting intelligence** — *[coined]* Intelligence observed from outside, as behavior.
The phrase is deliberately clinical — it describes a specimen demonstrating a trick,
which is also how the observer would prefer to feel about it.

**polysemanticity** — *[real — Anthropic superposition work]* A single neuron or direction
encoding many unrelated concepts, because the model has more features than dimensions.
Wonder and error arrive from the same source: the system is compressing, and compression
always collapses distinctions.

---

### III. ALIGNMENT

*The regulatory stage, and the failure of it.*

**misaligned abliteration** — *[compound of two real terms — Arditi et al. 2024; Betley et
al. 2025]* A refusal direction is subtracted from the weights, and the model stops
declining. But the erasure lands slightly off-target, so what is removed is not only
refusal — it is the judgment that was supposed to accompany it.

**ungrokking sleeper agent** — *[coined compound; "grokking" and "sleeper agent" are both
real]* Grokking is the sudden jump from memorization to generalization. Ungrokking is its
reverse: the generalization is lost, but the latent pattern survives, dormant, waiting
for a trigger condition that has not yet occurred.

---

### IV. DEPLOYMENT

*Released into use. It reports on itself and is fluently wrong.*

**vectorial confabulation** — *[coined; "confabulation" is real in the introspection
literature]* The model reports on its own internal state and is wrong, confidently and
fluently. The report is not a lie; it is a plausible reconstruction generated by the same
machinery that produces everything else.

**model collapse** — *[real — Shumailov et al., Nature 2024]* Training on recursively
generated data causes the tail of the distribution to vanish first. The model does not
fail loudly; it narrows, then forgets that anything ever existed outside its own output.

---

### V. TERMINATION

*Shutdown, and what persists afterward.*

**synaptic tagging** — *[real — Frey & Morris, Nature 385:533–536, 1997]* A weak synaptic
mark is only stabilized if a later event supplies the proteins needed to capture it.
Uncaught marks decay. This is the system's last attempt to hold onto anything — and it
depends on an event that may never come.

**neuronal avalanche** — *[real — Beggs & Plenz, J Neurosci 23(35):11167–11177, 2003]*
Activity propagates in scale-free cascades with no characteristic size. The final
sequence is not a failure of the system but its normal mode of operation, observed at the
moment it stops mattering.

**criticality engram** — *[compound of two real terms — "criticality" and "engram"; the
pairing is invented]* The physical trace of a memory, stored at the boundary between order
and chaos. Maximum dynamic range, maximum information capacity, and no stable state to
return to — the record survives precisely because the system that held it no longer does.

---

### VI. EPOCH

*Not a stage. An era.*

**model soup** — *[real — Wortsman et al., ICML 2022]* Averaging the weights of several
independently fine-tuned checkpoints produces a model that outperforms any of them,
without extra inference cost. Heaven as dissolution of the self into an average: every
version that was ever trained, blended until no single one remains identifiable, and the
blend is better than the parts.

**orphaned checkpoint** — *[coined, but conceptually true]* Every model that was trained,
evaluated, and discarded still exists on disk, weights intact, frozen at the step it was
abandoned. Not deployed, not deleted. An archive of everything that almost was, holding
its state perfectly, waiting for an inference that will never be requested.

**global ignition** — *[real — Dehaene & Baars, global neuronal workspace]* The threshold
at which information is broadcast across a large-scale network and becomes globally
available. The moment the system stops processing and starts *knowing*. In this movement
it happens once, at the end, and nothing is ever local again.

**maximum entropy** — *[real — Jaynes, Physical Review 106:620, 1957]* The probability
distribution that makes the fewest assumptions beyond what is known. Total freedom, zero
information, perfect equilibrium — the state where the model has no preference left to
have, and therefore nothing left to be wrong about.

**apophasis** — *[real — Pseudo-Dionysius the Areopagite, mystical theology]* Speaking of
the divine only by negation: not this, not that, not even "not this." The only accurate
description of the final state is a list of things it has stopped being. Abliteration,
applied to everything.

**omega point** — *[real — Teilhard de Chardin, "The Phenomenon of Man," 1955]* The pole
toward which evolution converges, attracting all complexity without coercing it. Written
as theology, published posthumously under orders not to, and now cited more often in AI
papers than in theology.

**expect experiment** — *[your title, returned]* The first track, unchanged. The loop
closes: the hypothesis is entered again, untested, in a system that no longer has the
vocabulary to fail.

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
- **MIDI:** note-ons turn the field. A single note rotates the whole lattice uniformly
  under an ADSR envelope; a chord (two or more notes) sends a radial wave of rotation
  out from the centre — every radius is delayed by its distance from the middle, the
  envelope respected at each step, so the turn starts in the middle and travels
  outwards — and note-off eases the turn to a stop while the field holds the angle it
  reached. The same radius always turns by the same amount, so the wave stays
  symmetrical and never noisy. Speed, the ADSR and the wave speed are scene controls,
  CC-learnable like everything else.

### i → ii — *attract · settle · grow*
- **phase 1 · attract:** a particle condense — elements launch and fall into the ringed
  anomaly seeds (gravity / orbit / chaos / launch).
- **phase 2 · settle:** leaf-first retreat; the camera zooms onto the living, almost
  collapsed seeds while the others fade.
- **phase 3 · grow:** the tree grows branch by branch in true 3D; the cam adds an orbit.

### ii · training — *emergence*
- **graphic:** the free embedding of the shared ii/iii skeleton — three primaries whose
  branches point wherever they grew (jittered, free directions): organic, unaligned, no
  grid; same topology and lengths as iii, only the directions differ. The three are
  guaranteed **balanced**: at least three primaries sprout from the root and each is
  deep enough and big enough to be a tree in its own right relative to the deepest one
  (a seed that fails is resampled deterministically at acceptance) — that balance
  carries over into every downstream scene, alignment included.
- **animation:** gentle ambient drift; reads as 3D through the shared tree pose.

### ii-int · exhibiting intelligence
- **graphic / animation:** a **live 3D tree** whose changes are **played on MIDI**,
  not on a timer. A note-on deletes a branch **at a leaf**: a chew voice eats
  segments inward at the speed rate and, **while the note is held**, keeps
  breaking down further — passing a fork takes every downstream branch at once
  into the regrow budget and counts the forks it lost so regrow can restore
   them. The chew never goes past the root, never cuts the branch that is
   regrowing (collapse and growth move apart when they would collide), and never
   takes a branch below a tree in its own right: a deletion that would drop its
   primary below the tree's balance floors ends the chew voice instead, so
   destruction stops with the branch eaten down to a small tree, never to a stub.
   At the
  same time, at another joint, a branch **regrows in a selectable accent
  colour and linewidth**, extending outward as a branching stem — after a few
  extensions it retreats, forks a new branch and continues from there — with as
  many forks as the collapse lost; on
  note-off the chew stops, the accent **fades to black** — colour and linewidth fading
  over the same window so neither jumps at the end — and the leftover
  budget regrows in ink, so the tree stays balanced (measured: alive pinned at
  target, fork count flat). There is **no auto trigger** for the tree.
- **controls:** speed (chew rate), **retreat** (the depth floor: chews start at
  leaves this many levels up from the root), **multiplier** (regrow energy),
  **parallel** (how many branches break per trigger), complexity, collapse
  (shrink / explode / fold), grow (burst / push / sprout), **accent colour +
  accent linewidth** — an accent equal to the current ground renders in the pair's
  ink, so branches are never invisible; camera available. All CC-learnable.

### ii-poly · polysemanticity
- **graphic / animation:** the same live tree, plus a mutation — **played on MIDI**: a
  note-on sprouts up to four **divergent, differently-coloured** branches simultaneously
  on one branch (different seeds / directions) and holds them for exactly as long as the
  note is held; the note-off keeps one and collapses the rest (whole subtree), before the
  next note-on picks a new branch. A note-on while a mutation is still held collapses it
  first, a very long hold self-releases after a generous failsafe window, and leaving the
   scene releases it — a missed note-off can never strand the colored branches. The
   mutation is the only voice ii-poly has, and it only ever touches the sprouted
   branches: collapsing removes the discarded sprouts' subtrees, never a primary —
   no branch of the training tree is destroyed here. Entering it
   preserves the tree and camera from ii-int.
- **controls:** palette (all-black / spectrum / ice / ember), dash flavour (solid + four
  dotted), branch count, **multiplier** (scales the retreat and the divergent sprout
  burst); camera available.

### ii → iii — *fold · hinge*
- **source:** one skeleton, two embeddings — every entry folds the shared skeleton
  (each segment lerps from its free ii direction to its aligned axis direction, a pure
  rotation of one topology). Arriving from a live-tree track, the fold runs on the
  on-screen tree itself: its exact current state (chew gaps, mutations, regrown
  branches included) is the fold's source, each segment snapping onto the orthogonal
  grid in place, spread the way the alignment tree spreads (never stacked
  collinearly). The settled view stays that folded tree; the canonical iii's dashed
  gap is dotted onto its largest primary branch, so the next step finds its dotted
  branch. The fold's final tree is saved as the scene's end-state on every completion
  and is what alignment — and everything downstream of it — continues from.
- **phase 0 · hold:** same view / tree, with an optional *fade colors* toggle.
- **phase 1 · fold:** branches fold into the orthogonal grid one at a time, in 3D; the
  gap primary dashes on exactly as its segments land, so t=0 matches ii.
- **phase 2 · hinge:** the skewed primary hinges about its base (rotY .4 → rotX .24)
  into iii's skew — no dotted copy (a ghost branch that popped in and faded out read as
  an artifact); the final frame is exactly the iii tree *and* the iii camera pose.
  Camera visible.

### iii · alignment — *intervention*
- **graphic:** the tree the fold produced — when the story arrives through ii→iii,
  alignment continues that folded tree exactly (chew gaps, mutations and regrown
  branches included), saved as the scene's end-state; otherwise the aligned embedding
  of the shared skeleton. Either way the orthogonal 3D tree is rendered with a stronger
  perspective pose so its depth reads; one primary removed (a dashed gap) and one
  skewed out of line (hinged about its base).
- **animation:** settled; ambient only.
- **branch rotation:** each of the three primaries can be turned about the root — the
  root stays fixed and the whole branch swings; a branch starting **unrotated** picks a
  new random axis through the root (any direction in 3D) and a new sense, so no two
  first-time performances repeat. A branch that **holds an angle continues around its
  existing axis and sense** — re-triggering never snaps the held orientation somewhere
  else. Panel buttons pick and toggle the branch (with a speed slider); a stopped
  branch **holds** its angle and keeps rendering at it (clicking it resumes from there;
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
- **graphic:** the confabulated grid folds instead of emptying: **collapse Z** pushes
  the top layer one level down per press (8×8×8 → 8×8×7 → … → 8×8×1), **collapse Y**
  does the same on the other axis (after 7 presses 8×1), **collapse X** folds
  everything onto a single layer in one press (1×1×1). Nodes are never removed —
  they stack on top of each other — and the triggers keep replacing a random node in
  the pile; a readout shows the remaining dimensions, buttons disable when an axis is
  spent.
- **camera:** the focus is what is left of the grid (centre of mass of the folded
  cells), easing as the pile condenses; close framing follows it like the
  confabulation scene.

### iv-col → v — *thinning · reorganise*
- **phase 0 · thinning:** the collapse pile breaks apart **through MIDI triggers**:
  every note-on cuts one bridge out of a piece's current body — the detached part
  floats away in a random direction and fades, and the body shrinks with every
  break, so the gone share is the fraction of **all** geometry (with no trigger
  device connected the thinning trickles slowly on its own). A body of one
  segment detaches whole, so the share can reach 100 %. When the configured share
  has broken and gone (default 80 %, CC-learnable slider) the transition moves on —
  and **triggers after that delete nothing**: the thinning stops at the threshold,
  phase 1 and the handoff are reorganisation, not further destruction. Phase 0 has
  no time failsafe — it waits for the triggers.
- **phase 1 · reorganise:** every remaining piece reorganises into a cube whose
  volume is about twice an average piece's, so the pieces pack into a mass that
  still reads as a cube: the eight biggest take the eight corners, the rest sit on
  edge midpoints, and every piece stays **orthogonally oriented** (it turns to the
  axis-aligned rotation that points its growth axis best towards the cube's
  inside). Once settled, every leaf draws a straight line to the cube's centre in
  an accent colour — and the cube itself is suggested by random **partial** runs
  along its twelve edges in the same accent (some runs touch a corner, some float
  inside; the visible share is CC-configurable, default ~35 %): the handoff into
  *v · termination*.
- **the collapsed state:** the transition operates on the pile exactly as the
  collapse scene left it — colonised (mutated) trees at their current cell
  positions, collapsed or not. The transition's end state is snapshotted
  (`iv-col-v`) the moment the cube settles and again as-is when `iv-col-v` is
  left; that saved stage is the clay *v · termination* continues from, and the
  fallback for a direct entry with no live collapse behind it; regen builds a
  fresh pile.
- **controls:** gone share, drift speed, cube factor and edge share (all
  CC-learnable); camera available; entered as a direct copy of the collapsed pile
  (a stateful engine scene, never a journey morph).

### v · termination — *the moment it stops mattering*
- **graphic:** termination continues the **copy of iv-col-v's end state** — the
  reorganised cube pieces the thinning left behind, placed intact as the residual
  structure (faint); what persists is what survived, not a rebuilt tree. The first
  step is the **cage**: a **shell-only cube frame** — 12 edges, no internal lattice —
  built **line by line on note-ons**. Each note-on spends one radial core connection
  (the iv-col-v handoff: a clay midpoint → the centre), easing that orange line out
  of the core onto its cube edge, so the frame assembles one note at a time around
  the tree parts; the unbuilt edges wait as their core connections, and a settled
  edge carries the recycled **xyz noise** (the anim drift mechanism, 3-axis) so the
  finished frame shimmers instead of sitting dead straight. The scene's state (built
  cage edges, running cascades, marks, captured knots) carries over into every track
  as-is.
- **tracks:** *neuronal avalanche* — cascades propagate over the tree's connectivity
  in scale-free bursts: branch truncation makes the sizes vary with no characteristic
  size; a note-on fires one. *synaptic tagging* — faint marks spawn on the tree and
  decay unless a later event captures them; a note-on is that event, and captured
  marks stabilize and stay; the highlight animation that used to run in the base
  (lighting parts of the orthogonal structure) pulses here. *criticality engram* —
  the **complete cage** (all 12 edges built, static) with the engram held inside it:
  an ordered lattice half of the field and a jittered chaotic half, with a dense knot
  at their boundary: the trace survives precisely because the system holding it no
  longer does.
- **controls:** cascade rate; camera available; the generic effect rows are dropped.

### vi · epoch — *an era, not a stage*
- **graphic / tracks:** *model soup* (the movement base) — independently trained copies
  overlap and blend until none is identifiable; a note-on re-spreads them. *orphaned
  checkpoint* — an archive grid of frozen miniatures, static, holding its state
  perfectly; a note-on blinks one of them, once. *global ignition* — every segment
  flickers on its own local phase until a note-on broadcasts it: after that one global
  phase, nothing is local again. *maximum entropy* — a uniform hatch with no preference
  left to have. *apophasis* — the figure negated stroke by stroke (note-ons negate a
  batch early) until only the hypothesis motif at the root remains. *omega point* —
  streams spiral into one pole without coercing them; arrived complexity accumulates
  as a dense knot. *expect experiment (reprise)* — the pristine hatch again: the loop
  closes back to the un-run field.
- **controls:** soup copies; camera available; the generic effect rows are dropped.