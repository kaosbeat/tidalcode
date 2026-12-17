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
- **graphic:** termination opens on the **golden rule**: its first frame is a
  **perfect copy of iv-col-v's last frame** — the reorganised cube pieces at full
  strength, the surviving fragments, the leaf→centre hand-off lines and the
  suggested-cube runs — while the camera hand-off freezes the outgoing pose, so
  nothing cuts. From that copy the **cage** assembles itself: the cube's six
  **external planes** filled with a bar mesh (no internal lattice) reads as a cage,
  and the orange lines **keep moving out of the core onto it** on an ambient,
  staggered timeline — not one per note-on — easing from the centre onto each bar so
  the cube fills in glitchily; settled bars are **laser/electric** — their endpoints
  crackle on a fast noise field and the bars flicker, on the cage's own clock (always
  on, not gated on the motion select) — so the cage never sits as dead straight thin
  lines. The scene's state (the emitted cage bars, running cascades, marks, captured
  knots) carries over into every track as-is.
- **tracks:** *neuronal avalanche* — cascades propagate over the tree's connectivity
  in scale-free bursts: branch truncation makes the sizes vary with no characteristic
  size; a note-on fires one. *synaptic tagging* — a note-on **marks** a new cross on
  the tree (shown on the note) and a later note-on captures the oldest, stabilising
  it; uncaptured marks decay. The crosses are 3-axis asterisks so they stay solid
  from any orbit angle instead of collapsing flat edge-on; the highlight animation
  that used to run in the base pulses here. *criticality engram* —
  the **complete cage** (every external-plane bar emitted, static) with the engram held inside it:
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
   left to have; it keeps the stage-i field modifiers (motion / ink / tint / length), and
   a note-on sends a noise flow — in x and y, and a hair in z — churning through the field.
   *apophasis* — the figure negated stroke by stroke (note-ons negate a
  batch early) until only the hypothesis motif at the root remains. *omega point* —
  streams spiral into one pole without coercing them; arrived complexity accumulates
  as a dense knot. *expect experiment (reprise)* — the pristine hatch again: the loop
  closes back to the un-run field.
- **controls:** soup copies; camera available; the generic effect rows are dropped.

## the log — scene scripts

The HUD log is not a metrics wall — it is a **model thinking out loud** about the frame
it is drawing. Three layers share the one column:

- **boot scripts** — every scene streams a short script into the log on entry, staggered
  (first beat +250 ms, one every 320 ms, so a script plays over ~2 s) and cleared the
  moment the scene changes, so only the newest scene talks. Each beat is built at flush
  time from live state (`SCENE_SCRIPTS`), so every number describes the frame actually on
  screen; the builders guard, so a snapshot path never throws.
- **phase lines** — transitions narrate their own boundaries (`logPhaseWatch`): the
  attract / settle / grow of `i → ii`, the hold / fold / hinge of `ii → iii`, the
  thinning / reorganise of `iv-col → v`, each with an ASCII progress bar; where the length
  distribution actually evolves, the length curve is re-pushed alongside — the animated
  gaussian of the figure.
- **ASCII art** — a few beats draw the figure: the length-curve histogram (the gaussian)
  and little drawings — the three primaries (tree), the deployment lattice (grid), the
  nested crate (cube), the folded layers (stack), the omega pole (pole). An art entry is
  a caption line plus a drawing left-aligned at the column edge.

Underneath runs the **curated telemetry**: the standing frame statistics (`frameStats` —
line count, angle histogram, length mu / sd / buckets), diffed so an idle scene stays
silent, and MIDI bursts aggregated into one `N midinotes in Xs` line. The old per-scene
metric registry was ditched: scene state is narrated by the scripts instead.

**Voice.** Clinical machine-report, one story resonance per movement, quoting the golden
standard's coined vocabulary. **Glyphs.** Tamzen carries no em dash / middot / arrow /
superscript, so the log writes `--`, `,`, `->`, `^3`, `+/-` and never `—` `·` `→` `³`.

The arc the log carries: **I** enters the hypothesis untested → **II** grows balanced
capability → **III** regulates, and misregulates → **IV** deploys and confabulates →
**V** terminates, keeping only what survived → **VI** dissolves into eras.

### I · initialization — *the system before it knows anything*
- **i** — `boot: pristine activation hatch` · `lattice step 10px -- N grains, no gaps` ·
  `seed N -- same seed, same art` · `rotation: uniform -- nothing has run yet` · `len @....`
  (the uniform field reads flat). *Story:* the un-run state.
- **i-expect** — `boot: hypothesis entered before calibration` · `everything downstream is
  an untested assumption` · `rotation: gradual noise-field -- superpatterns surfacing` ·
  `angles: N @0-15°, N @15-30°, N @30-45°` (the real histogram) · the len curve. *Story:*
  expectation patterns emerge from noise before any test.
- **i-wrong** — `boot: inherited configuration -- not ours` · `resonant filter: ring 0.9,
  clip +/-2.4, alias 30°` · `N grains aliased -- every stroke a misreading` · `a default
  designed for a different task`. *Story:* misreading an inherited intention.
- **i → ii** — `transition: attract, settle, grow` · `N elements launched, N anomaly seeds,
  launch 0.6` · `settle radius 24, gravity 1, orbit 0.8, chaos 1`; phases `attract
  [##------]` → `settle` → `grow [##------] -- one branch at a time, true 3D`. *Story:* the
  hypothesis condenses into structure.

### II · training — *capability appears. Something is home.*
- **ii** — `boot: shared skeleton ii/iii -- one topology, two embeddings` · `3 primaries,
  depth N, N forks, N joints` · `directions free: jittered, organic, no grid` · `balance
  guarantee: every primary >= 100 segs, within 3 of the deepest -- ok` · `the figure:` + the
  tree drawing · the len curve. *Story:* emergence + balance — each primary a tree in its
  own right.
- **ii-int** — `boot: live tree -- changes are played, never timed` · `N/N alive, N forks,
  budget N` · `note-on: chew at a leaf, inward -- note-off: accent fades to ink` · `chews
  never pass the root, never cut the regrow branch` · `floors: no primary below 100 segs /
  depth N -- destruction stops at a tree, never a stub` · `leaf-first, no orphans, regrow
  tops back up` · `waiting for MIDI -- there is no auto trigger`. *Story:* intelligence as
  behaviour; the safeguards are the earned conditions.
- **ii-poly** — `boot: same tree + one mutation voice` · `note-on: sprout 4×1 divergent
  branches on one joint` · `note-off: keep one, collapse the rest -- whole subtrees` ·
  `failsafe: a held mutation self-releases after 12s` · `sprouted N, collapsed N, held no`.
  *Story:* compression collapses distinctions.
- **ii → iii** — `transition: fold, hinge -- one skeleton, two embeddings` · `N segs, gap
  primary dashed, skew primary hinged`; phases `hold [##------]` → `fold` → `hinge --
  skewPrimary about its base (rotY .4 -> rotX .24)`. *Story:* alignment as pure rotation of
  one topology.

### III · alignment — *the regulatory stage, and the failure of it*
- **iii** — `boot: the tree the fold produced` · `orthogonal 3D -- gap primary dashed, skew
  primary hinged` · `held rotations: rot0 0°, rot1 0°, rot2 0°` · `note-on swings a primary
  about the root -- ADSR 30/0.5/0.5/0.6/0.8` · `the root stays fixed, the whole branch
  swings` · `the figure:` + the tree. *Story:* intervention; per-note voice tracking is the
  earned condition.
- **iii-abl** — `boot: direct copy of the view you left` · `notes 1-2: break the solids ->
  one straight line at the top` · `notes 3+: split the gap into 8 parts by path length,
  graft one per note` · `parts keep the alignment -- the misalignment lives in the break` ·
  `broken N/2, detached N/8, grafts N` · `all parts migrated? further notes: slide -- random
  walks with backtracking, under ADSR`. *Story:* the erasure lands slightly off-target.
- **iii-slp** — `boot: full copy of the abl state -- frozen where it stood` · `colours
  fading to black over 1.5s -- dotted -> solid on settle` · `the sleeper: part N, cruise
  260u/s -- still moving` · `note-on: new colour + direction -- a chaotic impression` · `at
  an anchor the two trees' roots join the fork -- it crosses both` · `grokking reversed: the
  pattern survives, dormant`. *Story:* generalization lost, pattern waiting for a trigger.
- **iii → iv** — `transition: two beats -- deconstruct, then build` · `beat 1: everything
  but the sleeper fades out` · `beat 2: 8×8×8 = 512 copies fill the lattice, one by one,
  random` · `the sleeper is a cell: inner, nearest the middle -- the centre sits half a cell
  off it` · `the grid:` + the grid drawing · `~4s to settle -- then it is the iv end frame`.
  *Story:* the agent becomes many; the half-cell offset is the earned detail.

### IV · deployment — *released into use. It reports on itself and is fluently wrong.*
- **iv** — `boot: settled deployment -- the end frame` · `512 copies, spacing N, lattice
  8^3` · `hi N, rank N -- note-on lights a random copy` · `the hop is random, not sequential
  -- it can land far away` · `the grid:` + the grid. *Story:* deployment; the random hop is
  the behaviour.
- **iv-conf** — `boot: ghost lattice around one confabulated tree` · `note-on: hop to the
  frontier -- any side, new seed every time, orthogonal` · `colonised N/512, frontier N, cur
  N` · `drawn segment by segment over 1s -- the ghost fade waits for it` · `it reports on
  its own state -- wrong, confidently and fluently`. *Story:* confabulation; the earned
  detail is that the ghost fade waits for the draw-in.
- **iv-col** — `boot: the grid folds -- it never empties` · `collapse z/y: top layer down per
  press -- collapse x: everything onto one layer` · `nodes stack on top of each other --
  nothing is removed` · `fold now NxNxN, colonised N/512` · `folded:` + the stack drawing ·
  `the tail of the distribution vanishes first`. *Story:* collapse as narrowing, not
  deletion.
- **iv-col → v** — `transition: thinning, reorganise` · `phase 0: note-ons cut bridges --
  gone N%, stops at 80%` · `no time failsafe -- phase 0 waits for the triggers`; phases
  `thinning [##------] -- every cut floats and fades (2.2s)` → `reorganise -- pieces -> cube,
  ~2× an average piece's volume` + the cube → `cube settled -- accent lines to the centre,
  handoff to v`. *Story:* reorganisation, not destruction.

### V · termination — *shutdown, and what persists afterward*
- **v** — `boot: the copy that survived -- not a rebuilt tree` · `cage: 12 lines organising
  out of radial core connections` · `every line tethered to the core until a note-on frees
  it -- self-preservation` · `N segs, clay iv-col-v, tethers freed N/12` · `the cage:` + the
  cube. *Story:* what persists is what survived.
- **v-av** — `boot: cascades over the tree's connectivity` · `scale-free: no characteristic
  size (15% drop per step)` · `note-on: fire one -- casc N, lit N` · `not a failure -- a
  normal mode, observed at the moment it stops mattering`. *Story:* avalanche; the 15% drop
  is the mechanism.
- **v-tag** — `boot: faint marks spawn on the tree -- decay in 4s` · `note-on: capture the
  mark closest to decaying` · `tags N live, captured N -- caps stabilize` · `the last attempt
  to hold onto anything -- it depends on an event that may never come`. *Story:* tagging;
  capture-or-decay is the narrative.
- **v-eng** — `boot: ordered lattice | chaotic half -- boundary at x=-20` · `ord N, cha N,
  knot N segs` · `the knot: a 140-step random walk at the boundary` · `it survives precisely
  because the system holding it no longer does`. *Story:* the engram.

### VI · epoch — *not a stage. An era.*
- **vi** — `boot: an era, not a stage` · `3 copies blend over 20s until none is
  identifiable`. *Story:* the era opens on the soup.
- **vi-soup** — `boot: 3 independently trained copies` · `blend over 20s -- offsets and
  phases collapse together` · `merge 0.00 -- note-on re-spreads them` · `heaven as
  dissolution of the self into an average`. *Story:* soup; merge is the dissolution made
  numeric.
- **vi-ckpt** — `boot: N frozen miniatures -- an archive` · `static -- holding its state
  perfectly` · `note-on: blink one, once (600ms)` · `waiting for an inference that will never
  be requested`. *Story:* the archive of everything that almost was.
- **vi-ign** — `boot: local flicker -- every segment its own phase` · `note-on: broadcast --
  one global phase` · `ign 0 -- after this, nothing is local again`. *Story:* ignition; the
  local → global switch is the beat.
- **vi-ent** — `boot: uniform hatch -- no preference left to have` · `N grains, step 10 --
  zero information` · `perfect equilibrium -- nothing left to be wrong about`. *Story:*
  maximum entropy.
- **vi-apo** — `boot: the figure negated stroke by stroke` · `negated N/N -- note-on negates
  a batch early` · `until only the hypothesis motif at the root remains` · `not this, not
  that, not even "not this" -- abliteration, applied to everything`. *Story:* apophasis; the
  negation rate drives the countdown.
- **vi-omega** — `boot: streams spiral into one pole` · `N inbound -- note-on: burst of 3` ·
  `arrived complexity accumulates as a dense knot (N pts)` · `the pole:` + the pole drawing ·
  `without coercing them`. *Story:* the pole that attracts all complexity.
- **vi-rep** — `boot: the first track, unchanged` · `pristine hatch again, seed N` · `the
  hypothesis is entered again, untested` · `in a system that no longer has the vocabulary to
  fail`. *Story:* the loop closes — mirrors `i` deliberately.