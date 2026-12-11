# The Amber Dig — devlog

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
