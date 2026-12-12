# The Amber Dig — devlog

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
