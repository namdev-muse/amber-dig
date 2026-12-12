# The Amber Dig

A 3D fossil-excavation deduction puzzle. A skeleton sleeps under the
sandstone — brush the earth to read its numbers, pin every bone by
deduction, and clear the dig before the last light, without cracking it.

**Play:** https://namdev-muse.github.io/amber-dig/ *(live once the repo
is created and Pages deploys — M1 is built locally first)*

![Menu over the live dig site](docs/screenshots/menu-1280x720.png)
![Mid-deduction on dig 1](docs/screenshots/gameplay-1280x720.png)

## How to dig

- **Brush** a covered block (1 turn) to read its number: how many of the
  eight blocks around it hold fossil bone. Brushing is always safe.
- **Chisel** a block (1 turn) to open it outright. Empty earth becomes a
  pit and shows its number. **Bone cracks** — two cracks ruin the dig.
- **Pin** blocks you have deduced are fossil. Pins are free and lift
  again with another tap (right-click pins too).
- A number of **0** gives barren earth away: brushing it brushes its
  neighbours; chiselling it flood-opens the whole barren patch.
- **Win** by pinning every fossil cell and chisel-clearing every earth
  cell before the last light (the turn budget) runs out. The survey
  knows how many bone cells sleep below — never where.
- Work that cannot be done is refused by name and costs nothing. Par is
  the surveyor's best; match it, uncracked, for rank S.

Controls: click a block to work it with the selected tool · `1`/`2`/`3`
or `B`/`C`/`F` select brush/chisel/pin · arrow keys / WASD move the
survey ring · `Enter`/`Space` works the ringed block · `R` restarts ·
`Esc` pauses. Every input is a discrete tap.

## The digs (v0.3.0)

| Dig | Site | Below | Par | Light |
|-----|------|-------|-----|-------|
| 1 | First Brush | a trilobite, curled | 12 | 17 |
| 2 | The Chisel's Risk | a fish, mid-swim | 18 | 22 |
| 3 | Last Light at the Quarry | an ammonite, coiled | 18 | 21 |
| 4 | The Long Jaw | a crocodile, jaw agape | 19 | 23 |
| 5 | Turtle in the Sand | a turtle, shell down | 23 | 27 |
| 6 | The Nautilus Turn | a nautilus, coiled tight | 28 | 32 |
| 7 | Ribcage of the Dunes | a ribcage, half-buried | 33 | 37 |
| 8 | The Sea Scorpion | a sea scorpion, tail curled | 35 | 39 |
| 9 | Antlered Skull | an elk skull, antlers wide | 39 | 43 |
| 10 | The Whale's Spine | a whale, beached long ago | 43 | 47 |
| 11 | Dragonfly in Amber | a dragonfly, wings spread | 45 | 49 |
| 12 | The Mammoth's Tusk | a mammoth, tusks curled | 46 | 50 |

Pars are certified by a deduction bot that solves the clue constraints
over the public state only — it never peeks at the buried layout.
Random, always-brush, always-chisel and always-pin bots fail every dig.
Pars rise strictly from Dig 3 on: each later dig asks for more
deduction, not just a bigger grid. Scattered loose bones break up the
barren patches so late digs stay honest — and seed the amber
inclusions and cave-in rows that M4 will wake up.

Coming in later milestones: a tool economy (chisel bits wear, brushes
run short), amber inclusions that must be brushed before they can be
lifted clean, and cave-ins held off with support struts — the `?` chips
in the field notes are their locked slots.

## Tech

- Three.js 0.160.0 via pinned jsdelivr import map, no build step,
  static files on GitHub Pages.
- Pure deterministic sim in `physics.js` (no DOM, no Three.js, no
  `Math.random`); `game.js` is presentation, input and juice.
- All art is procedural: canvas textures (sandstone strata, brush
  strokes, timber, cloth), authored bone/pin/tent/mesa geometry,
  synthesized WebAudio (brush, chisel, crack, pin, desert plucks that
  lift as the earth clears). The sun sinks toward dusk as the turn
  budget burns — the last light is visible in the world, not only in
  the HUD.
- Accessibility: screen-shake and flash toggles, large text, high
  contrast panels, keyboard play, aria-live status announcements.

## Tests

```sh
npm test              # smoke (sim rules + pars) + bot gates
npm run render-check  # headless browser: screens, playthrough, denials
npm run tail-check    # size sweep 1280x720 / 2560x1080 / 1080x2340
npm run screenshots   # refresh docs/screenshots/
```

## License

MIT — see [LICENSE](LICENSE).
