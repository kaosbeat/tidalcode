# MIDI Visualiser findings

Reference document for this project. Written for future work: it documents how the
MIDI subsystem works, what each channel does, what the CCs mean, the cellular-automata
approach, and a few practical environment notes.

> Note: this doc predates the 2026-11-27 channel-3/4 pass — section-by-section staleness is
> flagged inline (e.g. channels, rule default, build flow) and the full list of changes is
> in "Updates — 2026-11-27" at the end.

## TL;DR

- Web MIDI drives a Three.js visualiser across 4 channels.
- Channel 1 (notes + CCs 7/10/11/14/15/16/17/18) spawns/decays squares and sets the
  formula; channel 2 (kick) applies the shake/scale/blur/rotation feedback; channel 3
  (hihats) spawns square copies; channel 4 (square effects) applies combined effects
  to all visible squares.
- Each note-on spawns one square (random drift, size, phase). The square's internal
  pattern is a 1D Wolfram cellular-automata texture, parameterised by CC 7/10/11/14/15/16/17/18.
- Default rule (CC 17) is **5** (rule 5). Never test rule **0** — see
  "rule 0 finding" below.

## File layout

| File | Role |
|---|---|
| `ca.js` | Pure logic (no DOM): CA simulation, CC mappings, rule selection. Imported by the page and by tests. |
| `visualiser.js` | App source: renderer, scene, state, spawn/decay/animation loop, MIDI plumbing, UI wiring (ch1–ch4). ~1050 lines. |
| `shell.html` | HTML template with `<script src="__THREE_BUNDLE__">` / `__APP_BUNDLE__` placeholders. Not directly served. |
| `app.bundle.js` | STALE artifact — not used by `_build.mjs`. |
| `three.iife.js` / `three.module.js` | Vendored Three.js (~1.27 MB each). Not to be edited. |
| `midi-visualiser.html` | Built artifact — do not edit. |
| `test_ca.mjs` | Existing node test; BROKEN as shipped (see "Test status"). |
| `_smoke.mjs` | Headless smoke test (Playwright, 31 checks) — see "Test status". |
| `_shot.mjs` | Helper that spawns squares and captures Playwright screenshots (ch3/ch4/hidden states). |
| `_probe.mjs` | Ad-hoc inspection helpers; untracked. |
| `test-dat.html` | Standalone three.js smoke-test page (importmap + data-URL Three), not part of the app. |
| `transcript-__LOCALID_DjnAGlx.md` | Session history from the build (~1.47 MB). Read-only; left in place. |

Build flow (for reference, since 2026-11-27): `node _build.mjs` strips `export`/`import`
from `ca.js`/`visualiser.js`, wraps them in an IIFE as `__APP_BUNDLE__`, inlines it and
`three.iife.js` (`__THREE_BUNDLE__`) into `shell.html` → `midi-visualiser.html`.
`app.bundle.js` is a stale artifact and is NOT used by the build.
A rebuild should only happen deliberately; it was not part of this work until 2026-11-27.

## How MIDI works

1. On page load, `connectMidi()` calls `navigator.requestMIDIAccess({ sysex: false })`.
   - Success: every input gets `onmidimessage`/`onstatechange`; the status line reads
     `connected (N inputs)`.
   - Failure (headless, or permission denied): status line reads `unavailable: ...`.
     The page works fine without MIDI — the simulated controls are the fallback.
2. On `statechange`, new inputs are subscribed (`subscribeToMidiInputs()`), and
   the status line refreshes.
3. Every `midi` message is decoded: `cmd = status & 0xf0`, `channel = status & 0x0f`.
   - `0x90` velocity > 0 → note-on → `spawnNote(note, velocity)`.
     Velocity is clamped in `scaleSize()` to 1..127.
   - `0x80` or `0x90` with velocity 0 → note-off → `decayNote(note)`.
     (Velocity-0 note-on and 0x80 are treated identically.)
   - `0xB0` → control change (see the CC table). Only CCs in the known `CC_DEFAULTS`
     map are handled; anything else is silently ignored.
   - Note-off decays the MOST RECENT matching held square (iterates newest → oldest).
4. `Enable MIDI` button re-calls `connectMidi()` on click.

Messages from channels beyond channel 1/2 (status nibble 2..15) are ignored silently.

### Channels — what each does

| Channel (status nibble) | Role |
|---|---|
| 0 ("channel 1") | Full control: notes (spawn/decay) + CCs 7/10/11/14/15/16/17/18. |
| 1 ("channel 2") | **Kick**: note-on (0x90) → `applyKick()`; control change (0xB0) → `state.ch2.cc[d1]` (CCs 1..6). |
| 2 ("channel 3") | **Hihats**: note-on (0x90) → `spawnCopies()`; control change (0xB0) → `state.ch3.cc[d1]` (CCs 1..4, see the ch3 CC table). |
| 3 ("channel 4") | **Square effects**: note-on (0x90) → `applyChannel4Effect()`; control change (0xB0) → `state.ch4.cc[d1]` (CCs 1..6, see the ch4 CC table). |

All non-zero channels do nothing unless their channel-specific CC range is used; anything
beyond is silently ignored. (Note: the earlier "channel 2 idle placeholder" design was
superseded on 2026-11-27; ch3/ch4 were added in the same pass.)

## What each CC does

All "CC →" mappings come from `ca.js` (`CC`, `ccWidthCells`, …). Unknown CCs ignored.
CC 17's default is **5** (not 64) as of 2026-11-27 — the CC table below still shows the
historical default column entry `64` for reference.

| CC | Name | Maps to | Range | Default (64 → e.g. `50 cells`) |
|---|---|---|---|---|
| 7 | WIDTH | base pattern width (cells) | 4..96 | 64 → 50 cells |
| 10 | SPEED | drift multiplier | 0.25x..2.5x | 64 → 1.38x |
| 11 | BRIGHTNESS | intensity (`uIntensity`) | 0.1x..2.0x | 64 → 1.06x |
| 14 | SIZE | square size as % of `min(width, height)`, ×`sizeFactor` per square (80%..120% × velocity factor), clamped at 100% | 4..100 | 64 → 52% (≈ buttons at 52%) |
| 15 | OFFSET_LEFT | shift pattern left (cells, wraps in width) | 0 .. width cells | 0 |
| 16 | OFFSET_DOWN | shift pattern down (cells; blank rows appear at the top) | 0 .. 96 cells | 0 |
| 17 | RULE_LOW | formula rule number | 0..127 (register-scoped, see below) | 64 |
| 18 | RULE_REG | formula register | 0..4 | 0 (RANGE_LOW) |

`ccSizePercent` uses linear mapping; CC 64 ⇒ 52% (not exactly 50%). CC 17/18 state:
both sliders and MIDI CC updates clamp to their max; `sliderReg`'s max is 4.

### Formula registers (CC 18)

| Register | Label | Rule resolution |
|---|---|---|
| 0 | RANGE_LOW | `CC17` as-is (rule 0..127) |
| 1 | RANGE_HIGH | `128 + CC17` (128..255) |
| 2 | RANDOM | fresh `Math.random()` 0..255 per square (stored CC17 still shown) |
| 3 | EVEN | `CC17 * 2` (even rules 0..254) |
| 4 | ODD | `CC17 * 2 + 1` (odd rules 1..255) |

In RANDOM mode each square keeps its own rule, so slider/CC changes do NOT retroactively
re-issue existing squares (see `refreshTextures`). In every other mode, changing CC 17
or CC 18 (through the UI slider or MIDI) marks textures dirty and re-issues the rule
for all live squares.

### Rule 0 finding (important for testing)

**If the formula (CC 17) is 0, nothing is rendered.** Confirmed by code analysis and
by the user. `makeRuleTable(0)` returns an all-zeros table, so after generation 0 the
pattern is empty; only the seed row (single center cell) exists, and any downward
offset blanks it out entirely. `CC 18 = 3` (EVEN) with `CC 17 = 0` also yields rule 0,
and RANDOM can roll rule 0 with probability 1 / 256 per spawn.

- **Do not test with rule 0.** Use another non-zero rule — rule 5 is a good,
  well-behaved choice. It is also what the UI/verification screenshots use.
- If the formula has to be in range-0, use **RANDOM** (register 2) instead.
- 2026-11-27: the default formula (CC 17) is 5, so a fresh panel never lands on rule 0.

## CA details (`ca.js` + texture build)

- 1D Wolfram rule (pre-combinatorics): next cell = `table[(left << 2) | (center << 1) | right]` with
  `table[i] = (rule >> i) & 1`.
- Seed row: single center cell (`Math.floor(width/2)`), `width >= 2`.
- Edges wrap both ways (torus), so every row is periodic around the width.
- `height = 96` (`TEXTURE_HEIGHT` in `visualiser.js`) — fixed, not CC-driven.
- `simulateCA` returns row-major `Uint8Array [g * width + x]`; generation 0 is the seed.
  Pattern row 0 is rendered at the BOTTOM of the screen (texture row 0 ↔ `uv.y = 0`).
- `makePatternData` builds RGBA (rgb 255, alpha = cell ? 255 : 0).
  - `offsetX`: pattern moved LEFT (srcX = (x + offsetX) % width).
  - `offsetY`: pattern moved DOWN. Out-of-bounds rows get alpha 0 — producing blank
    rows at the TOP of the square.
- Textures are `THREE.DataTexture(RGBA, width, TEXTURE_HEIGHT)` with nearest sampling.
- On change (CC 7/15/16/17/18), dirty flag regenerates textures in-place (the old
  texture is disposed). On CC 10/11/14, they are NOT regenerated — speed/brightness/size
  are applied live in the animation loop instead.

## Square lifecycle (`visualiser.js`)

Spawn (`createSquare`):
- Rule: RANDOM → fresh `randomRule()`; otherwise `selectRule(cc 17, register)`.
- Config: axis x/y (50/50), sign ±1, size factor 0.8..1.2, drift velocity 28..83 px/s.
- Size: initial scale = `min(100, sizePct * sizeFactor)%` of `min(width, height)`.
- Position: random within ±0.4 of each axis.
- Rotation `z` 0 for horizontal (left-right drift), π/2 for vertical.
- Texture + ShaderMaterial (hue from pitch, 0..1), fade 0 → 1.

Per frame (`animate`):
- Drifts along its axis + wraps around the screen edges.
- Size/position re-applied from live CC values every frame.
- `uFade`: held squares ramp from 0 over 180 ms; after note-off, decay over 1.3 s
  and are destroyed (including texture + material disposal).
- `uIntensity` = live brightness factor.
- `MAX_SQUARES = 40`: the oldest square is force-destroyed beyond this cap. Note:
  destroying the oldest square does NOT warm the scene — no warning is shown.

Automatic controls (the UI that does not need MIDI):
- **⚡ Simulate a note** — random note + velocity 90..127 → spawn → auto-decay after 800 ms.
- **Auto-play** checkbox — every 600 ms spawn → auto-decay after 450 ms.
- **Clear all squares**.
- **Enable MIDI** + status line.
- Show/hide controls toggle (`Hide controls` button top-right).
- Blend mode dropdown + `value-*` boxes + a live-readout strip.

## Blend modes (ShaderMaterial + custom blending)

| Mode | Notes |
|---|---|
| additive (default) | `One, One` — brightness adds on top of background. |
| normal | `SRC_ALPHA` front-to-back, standard alpha. |
| multiply (burn-ish) | custom: `ZeroFactor` src, `SrcColorFactor` dst, shader mixed white→uColor by `a`. Not a true multiply. |
| subtract (difference-ish) | custom equation `SubtractEquation` with `One, One`. Not a true difference. |

Be aware: the "multiply" and "subtract" labels are approximations, per the UI select text.

## Files and build notes

- `app.bundle.js` and `midi-visualiser.html` are build artifacts — do not edit them.
- `ca.js` is a pure module (no DOM) and is imported directly by node tests.
- `visualiser.js` depends on the global `THREE` (loaded via the vendored iife); it stays
  a single IIFE module. Keep it that way if extending.

## Test status

Working in this folder (verified this session):

| Check | Result |
|---|---|
| Rule 5, register low (default): spawn → screenshot via repo Playwright | RENDERED — large green square with vertical-stripe pattern, additive blend. ✓ |
| Rule 5, register random (CC 18 = 2): spawn → screenshot | RENDERED — large random yellow/diagonal lattice square. ✓ |
| `node test_ca.mjs` | **BROKEN** — `ca.js` (`.js`) has no `"type": "module"` anywhere in the repo; node treats it as CJS so the ESM imports in `test_ca.mjs` fail with "named export 'makePatternData' not found". Workaround: temp `.mjs` copies of the test (do not permanently edit this harness without asking). |
| Built-in kilo-playwright browser | **BROKEN** — reports `Chromium distribution 'chrome' is not found at /opt/google/chrome/chrome` (README/docs tell you to run `npx playwright install chrome`, which fails with npm EROFS in this environment). Do not use; do not attempt to fix by installing globally. |
| `chromium --headless --screenshot` (system chromium) | Shows static HTML/UI only. `--virtual-time-budget` runs timers but does not drive `requestAnimationFrame` — the square never draws. Do NOT rely on it for canvas verification. |
| Repo Playwright (`playwright@1.65.1` in repo root) with its managed chromium (1255) | **Works.** Launched via `require('playwright')`, real-time waits, `page.screenshot()` — used for every rendered screenshot above. |
| `node _smoke.mjs` (2026-11-27) | **31/31 PASS** — rule 5, ch1/ch2/ch3/ch4 tabs, ch3 CC sliders + resets, ch4 chips/visibility rules + resets, hide/reveal/show cycle, square spawn, kick + copies, no page/console errors. |

Environment facts worth knowing:

- `/tmp` is read-only. Write test scripts/screenshots inside `viz/`.
- Headless cannot grant MIDI permission (`requestMIDIAccess` rejects); the status line
  renders `unavailable: ...` and the page is fine — simulator buttons are the
  headless-safe spawn path.
- Watch out for stray screenshots/test artifacts in `viz/` — all test-side files were
  created under `_tmp-*` / `shot-*` and are safe to delete (the only committed artefact
  to keep is `transcript-__LOCALID_DjnAGlx.md`).

## How to extend (for future work)

- **New CC**: declare it in `ca.js` (`CC`, `CC_DEFAULTS`, a mapping fn, `clamp` rules),
  wire it in `visualiser.js` (state default + animate-time or regenerate-time usage,
  per the "regenerate vs live" split above), add slider + value box + live-readout line
  in `visualiser.js`, and a row in `shell.html`.
- **New channel**: channel 2 is the reserved/idle placeholder. Read/write `channel 1`
  status → implement `onMidiMessage` branch. Do not reuse the existing `0xB0` path for
  it; the current mapping is explicitly single-channel-1.
- **Rule-0 safe spawns**: pick a register (or clamp CC 17 away from 0) at spawn time
  in `randomSquare`/`createSquare` if rule 0 must never be spawned.
- **Texture height**: 96 (`TEXTURE_HEIGHT`) is the render budget of the 1D CA;
  CC 16 (offset down) is clamped against this constant at spawn/refresh time.

## Updates — 2026-11-27 (channel 3/4 + rule default)

Session that added channel 3 CC-mapping fixes and a new channel 4 square-effect stage,
and made the default formula (CC 17) **5** (was 64).

### What changed

- **Rule default**: `CC_DEFAULTS[CC.RULE_LOW]` 64 → 5; `shell.html` ch1 slider + `value-rule`
  now start at 5. Smoke checks assert `getState().cc[17] === 5`.
- **Channel 3 (hihats) — CC-driven**: state moved from raw effect values
  (`decay`/`copies`/`scaleFactor`/`direction`) to `state.ch3.cc` (CCs 1..4, 0..127).
  `CH3_CC = { DECAY: 1, COPIES: 2, SCALE: 3, DIRECTION: 4 }` in `ca.js`.
  - CC 1 → `ccHatsDecay(v) = 0.05 + clamp(v,0,127)/127 * 0.55` (0.05..0.60 s)
  - CC 2 → `ccHatsCopies(v) = 1 + round(clamp(v,0,127)/127 * 11)` (1..12)
  - CC 3 → `ccHatsScaleFactor(v) = 0.5 + clamp(v,0,127)/127 * 0.49` (0.5..0.99)
  - CC 4 → `ccHatsDirection(v)` → `CH3_DIRECTION_NAMES[round(clamp(v,0,127)/127*(len-1))]`
    with `CH3_DIRECTION_NAMES = ['random','inverse','same']` (CC 4 = 0/64/127).
  - Legacy raw-value configs in `localStorage` still load (fallback branch) and are
    re-quantised into `cc` on save.
  - Panel rows show the CC (e.g. `CC 1`) and the mapped value (`0.48 s`, `6`, `× 0.75`);
    sliders are `0..127`; the direction select is a CC 4-backed dropdown.
- **Channel 4 (square effects) — new tab**: `#page-ch4` with its own tab button.
  - State: `state.ch4 = { enabled, effects: { direction, size, color, formula }, cc: {1..6} }`.
    Effects are combinable (all four may be on; any subset works).
  - CC 1 → `ccChannel4Mode(v)` → `CH4_MODE_NAMES = ['same','different','plus90']`
  - CC 2 → `ccChannel4AngleSource(v)` → `CH4_ANGLE_SOURCE_NAMES = ['random','fixed']`
    (only meaningful when mode === 'same')
  - CC 3 → `ccChannel4Angle(v) = clamp(v,0,127)/127 * 360` (degrees; fixed-angle mode only)
  - CC 4 → `ccChannel4Size(v) = 0.5 + clamp(v,0,127)/127 * 1.5` (0.5..2.0)
  - CC 5 → `ccChannel4Color(v) = clamp(v,0,127)/127 * 0.5` (hue shift, 0..0.5)
  - CC 6 → `ccChannel4Formula(v) = round(clamp(v,0,127)/127 * 16)` (0..16 steps)
  - `applyChannel4Effect()` (0x90 on channel 4) applies the enabled effects to every
    visible square: direction (same → all squares get the same vector; different →
    per-square random absolute angle; plus90 → `rotate90Clockwise` of each square:
    `(vx,vy) -> (vy,-vx)`), size (`s.sizeFactor *= ccChannel4Size(...)`, clamped 0.5..4),
    color (hue shift; red set to `s.material.uniforms.uColor.value.setHSL((hue+shift)%1, 0.85, 0.62)`),
    formula (`s.rule = advanceRule(s.rule, reg, steps)` then texture re-render).
    New squares track `dirX/dirY`; per-frame drift uses the unit vector directly, so
    any angle is reachable (not just axis-aligned). Wrap is per-axis using `sz/2`.
  - Row visibility in the panel is driven by state: mode row hidden when direction is
    off; angle-source row hidden when not (direction on AND same); fixed-angle row
    hidden unless angle source is `fixed`; size/color/formula rows hidden unless the
    corresponding effect chip is on.
  - Test button `#btn-ch4-test` → `applyChannel4Effect()`; reset button restores
    defaults (`enabled`, `direction:true size:false color:false formula:true`,
    default cc).
- **Hide behavior**: clicking `#toggle` ("Hide controls") hides the panel AND the
  `#live` log AND the `#toggle` button itself; a `mousemove` (anywhere) reveals both
  while the panel stays hidden; if no mousemove for 2.5 s the two floats fade back
  out. `mouseenter`/`mouseleave` on the two floats cancel/arm the timer explicitly.
  The floats fade via `.float-hidden` (`opacity: 0; pointer-events: none`).

### Verification (all pass)

| Check | Result |
|---|---|
| `node _build.mjs` | built midi-visualiser.html: 1,347,931 bytes |
| `node --check` on the built app block | OK |
| `node _smoke.mjs` (Playwright) | 31/31 PASS — rule 5, tabs (ch1/ch2/ch3/ch4), ch3 CC sliders + resets, ch4 chips + visibility rules + resets, hide/reveal/show cycle, square spawn, kick + copies, no page/console errors |
| Screenshots (`_shot.mjs`) | `_shot-ch4.png`, `_shot-ch4-size.png`, `_shot-ch3.png`, `_shot-ch1.png`, `_shot-hidden.png` |

### Files touched
`ca.js`, `visualiser.js`, `shell.html` (rebuilt → `midi-visualiser.html` tracked),
plus untracked test files `_smoke.mjs`, `_shot.mjs`, `_shot-*.png`.

## Channel 5 (Words) — implementation notes

### Design
- DOM overlay (NOT the Three.js scene): words render as absolutely-positioned
  `.word-token` wrappers (rotated, hue-tinted, glowing) containing one `.word-letter`
  span per character. The wrapper is `translate(-50%, -50%) rotate(<rad>)`; letters
  get individual transforms inside it.
- Updated per frame from `updateWords(dt)`, called right before `renderer.render()`.
  Lifecycle: created at age 0, each frame drifts by `(dirX, dirY) * speed`, fades
  out after 55% of `fadeDuration` (2.8 s), then is removed and its element unmounted.
  Cap of 14 concurrent words; spawning past the cap shifts the oldest.
- One word on each note-ON (channel 5 / status nibble 4, same pattern as ch2/ch3/ch4:
  UI ch5 = MIDI channel 4). CC handling identical to ch4: `0xB0` → `clamp(d2,0,127)`,
  only known ch5 CCs (1–7) are applied, other CCs are ignored.
- Each letter gets an independent size factor, scatter vector, noisy offset and fade
  curve; `letterSizes` toggles the size factor, `fallApart` toggles scatter drift +
  growth, `noisy` toggles the amplitude wobble. `letterSizes` and `noisy` default ON,
  `fallApart` defaults OFF.

### CC mapping (`ca.js` — verified)
- CC 1 → `ccWordDrift(v) = 40 + v/127 * 220` (px/s, 40..260) — word drift speed
- CC 2 → `ccNoisyAmplitude(v) = v/127 * 22` (px, 0..22) — wobble amplitude
- CC 3 → `ccNoisySpeed(v) = 0.5 + v/127 * 4.0` (rad/s, 0.5..4.5) — wobble speed
- CC 4 → `ccScatterSpeed(v) = v/127 * 380` (px/s, 0..380) — fall-apart spread speed
- CC 5 → `ccScatterSize(v) = 0.4 + v/127 * 1.8` (×, 0.4..2.2) — fall-apart growth
- CC 6 → `ccSizeSpread(v) = v/127` (×, 0..1) — per-letter size spread
- CC 7 → `ccSizeBase(v) = 20 + v/127 * 60` (px, 20..80) — base letter size
- `normalizeWordList(data)`: accepts an array, or `{words}` / `{list}` / `{items}`;
  each item must be a string ≤ 32 chars, deduped keeping first occurrence, capped at 500.
  `CH5_WORDS_FALLBACK` (40 words) is embedded in `ca.js` and always available;
  `words.json` is fetched over HTTP at boot (skipped on `file://`, where the browser
  logs a console error even with a catch) and only replaces the list on a successful
  parse. Uploaded lists (via the file picker) are sticky — the fetch does not
  overwrite them.

### Spawn model (`spawnWord()`)
- Reads the current word list (embedded default or loaded/uploaded), takes the next
  word (cycling), then advances `nextIndex`.
- `base = ccSizeBase(...)`; each letter: `sizeFactor = letterSizes ? 1 + (v-0.5)*2*spread : 1`;
  scatter = `{dx: cos(a)*rand, dy: sin(a)*rand, scale: ccScatterSize(...)}` with
  `rand = 0.5 + rand*0.9` (0.5..1.5) and `a` random; noise = `{amp, speed*(0.6+rand*0.8), phase}`.
- Position: ±30% of canvas size from the center; `dirX/dirY` random unit vector;
  `speed = ccWordDrift(...)`; `hue = random 0..360`; rotation random 0..2π.
- Wrapper: `hsl(hue 85% 68%)` fill + `0 0 22px hsl(hue 90% 60% / 0.55)` shadow;
  font stack from `CH5_FONTS` (system / space-grotesk / jetbrains-mono / fraunces /
  bebas-neue / outfit / manrope / inter); `system` is the default — the Google Fonts
  are injected lazily per font (fire-and-forget `<link>` + `document.fonts.load`).

### Panel
- ch5 tab; `#page-ch5` with: enable checkbox, 3 effect chips (noisy / fallApart /
  letterSizes), rows CC1 (drift) always shown; CC2/3 hidden unless noisy; CC4/5 hidden
  unless fallApart; CC6/7 hidden unless letterSizes; font select (+label); word-list row
  (status text + Upload button + hidden `.json` file input + Restore default button);
  Test button (spawns a word) and Reset button (chips/defaults/font/nextIndex/clear).
- Test button = `spawnWord()`; Reset drops tokens and restores defaults but keeps the
  word list (Restore button is the explicit list reset). Both persist state via
  `saveEffectsConfig()`.
- Live readout: `'ch5: "<word>"'` on spawn, `'ch5 -- <list> words · <source>'` etc.

### Verification (all pass)

| Check | Result |
|---|---|
| `node _build.mjs` | built midi-visualiser.html: 1,370,814 bytes |
| `node --experimental-default-type=module --check` on ca.js + visualiser.js | OK |
| `node _smoke.mjs` (Playwright) | 43/43 PASS — rule 5, ch2/3/4, ch5 tabs/visibility/defaults/spawn/slider/fallApart/noise/font/reset/no-errors |
| Screenshots (`_shot-ch5.mjs`) | `_shot-ch5-tab.png`, `_shot-ch5-words.png`, `_shot-ch5-drift.png`, `_shot-ch5-mono.png`, `_shot-ch5-canvas.png` |

### Files touched
`ca.js` (unchanged — CH5 helpers already present and verified), `visualiser.js`
(imports, ch5 state, words layer, onMidiMessage ch5 branch, saveEffectsConfig/
loadEffectsConfig ch5, CH5_ROWS + ui refs, syncChEffects ch5 branch, wireCh5Controls,
loadCh5WordList, window.__viz exports), `shell.html` (ch5 tab, `#page-ch5` markup,
#words-layer div + CSS, hint line), `words.json` (new — default list, embedded fallback
is still the canonical default), rebuilt → `midi-visualiser.html` tracked, plus
untracked test files `_smoke.mjs`, `_shot-ch5.mjs`, `_shot-ch5-*.png`.
