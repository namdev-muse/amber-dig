# The Amber Dig — devlog

## v1.0.0 — release (2026-12-12)

The dig is complete: 12 sites, three depth systems layered over the
brush/chisel/pin core (amber inclusions, the tool roll, cave-ins and
struts), a field-journal menu over a lived-in dawn dig site, and pars
certified by a deduction bot that never peeks at the buried layout.
Release gate: visual scorecard average 2.5 with no category below 2,
and a final live playthrough judged fun. Known limits, honestly:
lighting is ACES + soft shadows without IBL/bloom, open sand is still
fairly flat, and amber/cave-in markers get small on the Dig 12 grid.

## v0.5.0 — M5 graphics & menu max-out (2026-12-12)

The PEAK pass: the dig site, the blocks and the field journal all get
authored forms, and the readability defects from the M4 playtest are
fixed at the root.

- **Pits read as pits.** Open earth is now deep shadowed soil with
  rubble chunks, far darker than standing blocks — cleared, brushed
  and covered earth are three distinct states at a glance. Standing
  blocks carry per-cell tint variants, hairline sun cracks, pebbles
  and slight height jitter: hand-dug earth, not a waffle iron.
- **The survey ring cannot vanish.** A dark underlay, bright
  tool-coloured frame and corner brackets stay readable on pale sand
  and down in dark pits alike.
- **A lived-in site.** Trampled work apron, spoil heaps with a stuck
  shovel and bucket, a survey tripod, lantern stakes, half-buried
  ribs from the last dig, foreground boulders, clustered sage scrub
  with dry-grass spikes, and banded-strata mesas pushed back so the
  dawn sky enters the frame (camera lowered).
- **Menu as an open journal.** Title page left, the 12 dig sites as a
  survey grid right — the whole spread fits a 720p desktop with no
  scrolling (it clipped before). Bone-paper fibre grain, timber-grain
  HUD/tray planks, wax-seal rank badges on dig cards, ammonite stamp.
- **End screens step aside.** The complete/game-over card sits to the
  right so the freed skeleton stays on show; the final score now
  reconciles with the HUD ("dig work + last light").
- Exposed bone grew a vertebra disc and bigger ribs, so the skeleton
  reads as one creature emerging, not scattered rings.

## v0.4.0 — M4 depth systems (2026-12-12)

The three `?` field-note chips wake up, layered one at a time so each
system gets its own cheap-failure teaching dig before they combine.

- **Amber inclusions (Dig 4+)**: resin flecks glint on the block
  surface — known fossil that will not take a pin. Brush it, then the
  chisel lifts it clean (+100, a whole inclusion for the museum);
  chisel it unbrushed and it cracks like bone. Order of work matters.
- **Tool roll (Dig 5+)**: brush strokes and chisel bits are capped and
  counted live in the field notes, turning amber-red as they run low.
  Probing everything now starves the clearing — spend probes where
  the numbers are ambiguous, not where they already speak.
- **Cave-ins + struts (Dig 6+)**: one flagged row is cracked through
  (pennants at both ends, split earth on every block). Every N turns
  it slumps: earth slides back over the row, burying clues, refilling
  open pits and shaking pins loose, with a rumble and a dust wall.
  A strut (tool 4, 1 turn) raises timber shoring along the row for
  good — or finish the row between slumps and keep the turn.
- **Systems interact**: clues decide what is safe, caps decide what
  is affordable, amber and slumps decide the order. Pars re-certified
  by the deduction bot with the systems in play (18 → 51, strictly
  rising from Dig 3); budgets sit at par+4. Ablation bots prove the
  depth: amber-blind, cave-in-blind and probe-everything bots all
  fail the digs their system gates, while the full decision bot
  clears all 12 at par, uncracked.
- Dig cards now tag their systems (amber · tool roll · cave-in row);
  the HUD bone count includes lifted amber.

## v0.3.0 — M3 feel & juice (2026-12-12)

Every event answers in under a second, and the last light is a world
state, not just a number.

- **The sun sinks as you dig**: light, shadow direction, fog and the
  sun disc itself redden and drop toward dusk as the turn budget
  burns; the HUD light gauge pulses red in the last four turns with a
  one-time "last light" warning. Losing drops the site straight into
  dusk; winning ripples dust over the skeleton while the string flags
  snap in the evening breeze.
- **Music lifts as earth clears**: desert plucks densify, a harmony
  fifth joins past half-cleared, and a low root anchors the dig —
  progress you can hear.
- **Feedback bundles per event**: brush answers with its clue pop,
  cascades ripple outward block by block with rising ticks, pins pop
  their count (`pinned 3/11`), score gains float, a crack pulses the
  vignette red, and a refusal flashes the survey ring red, wobbles
  the block and pops "refused" beside the named reason. The ring
  recolours per tool and sits down in open pits instead of hovering
  over the row behind; restart clears any stale toast and the blocks
  rise back into place.
- **HUD** now carries bone pinned/total and cracks beside the light
  gauge; field notes keep the full survey card.

## v0.2.0 — M2 level craft (2026-12-12)

Twelve dig sites, one real difficulty curve.

- **9 new hand-crafted digs** (D4–D12): a crocodile jaw, a turtle, a
  nautilus coil, a ribcage, a sea scorpion, an antlered elk skull, a
  whale spine, a dragonfly and a mammoth — grids grow 8×6 → 12×10,
  fossil counts 11 → 29, and deduction pars rise strictly from Dig 3
  on: 18, 19, 23, 28, 33, 35, 39, 43, 45, 46. Each dig has its own
  identity, hint and seed clues; scattered loose bones break up the
  barren patches so late digs can't be flood-opened in a few chisels.
- **Pars certified by the deduction bot**, not by formula: the bot
  clears every dig at exactly par, uncracked, solving constraints
  over the public clue state only. Random (0/500 per dig),
  always-brush, always-chisel and always-pin bots fail all 12.
- **M4 seeds planted**: each late dig's layout marks its future
  amber cell and threatened row in the level data (still locked in
  the UI as `?` chips until M4).
- Tests: smoke 205/205, bot 96/96, render-check + tail-check +
  screenshots green locally; live FUN playtest on a spread of digs
  (see the sprint run log).

## v0.1.0 — M1 core (2026-12-12)

First dig season. Game #40, the second 3D game of the loop, chained
from the Lantern Ferry finale. Built locally first; repo creation,
browser upload and sprint crons follow at the first milestone run.

- **One readable verb: work a block.** Brush (safe, 1 turn, reveals the
  clue number — fossil cells in the 8 neighbouring blocks), chisel
  (1 turn, opens the block; earth is fine, bone cracks, two cracks ruin
  the dig), pin (free marker for deduced fossil). Win: every fossil
  cell pinned and every earth cell chisel-cleared before the last
  light. A 0 clue cascades — brush auto-brushes neighbours, chisel
  flood-opens the barren patch. Denied work is named and free. No
  oracle: clues and counters show state, never where the fossil lies.
- **3 hand-crafted digs** teaching brush→clue (First Brush, a curled
  trilobite, par 12), chisel risk (The Chisel's Risk, a fish, par 18)
  and marking under a tight budget (Last Light at the Quarry, a coiled
  ammonite, par 18, light 21). Survey seed clues open each dig.
- **Deduction bot certifies par**: constraint solving over the public
  clue state only (clues, pins, exposed bone, public fossil total) —
  it never peeks at the buried layout. Random (0/500 per dig),
  always-brush, always-chisel and always-pin bots all fail.
- **Depth systems seeded**: tool economy (brush strokes / chisel bits),
  amber inclusions (brush first, then chisel lifts clean; unbrushed
  amber cracks) and cave-in rows held by support struts are defined
  and unit-tested in `physics.js`, locked in the UI as `?` field-note
  chips until M4.
- **Identity**: sandstone/amber/sage/bone/terracotta; field-journal UI
  kit (bone-paper survey cards, timber tool tray, wax-seal rank),
  layered mesas, survey tent, string flags, dust motes, synthesized
  WebAudio. Live animated menu over the dig site, screen stack,
  S/A/B ranks + best saved, `?dig=N` / `?unlock=1` deep links,
  accessibility toggles (shake, flash, music, large text, contrast).
- Tests: smoke + bot + headless render check + tail size sweep +
  screenshots, all green locally (totals in the sprint run log).
