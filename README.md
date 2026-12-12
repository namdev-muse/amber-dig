# The Amber Dig

A 3D fossil-excavation deduction puzzle. A skeleton sleeps under the
sandstone — brush the earth to read its numbers, pin every bone by
deduction, and clear the dig before the last light, without cracking it.

**Play:** https://namdev-muse.github.io/amber-dig/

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
- **Amber inclusions** (Dig 4+) glint in the earth and will not take a
  pin: brush one, then chisel lifts it clean (+100). Unbrushed, it cracks.
- **Tool roll** (Dig 5+): brush strokes and chisel bits are capped and
  counted in the field notes — probing everything starves the clearing.
- **Cave-ins** (Dig 6+): the flagged, cracked row slumps on a fixed
  turn count, sliding earth back over clues, pits and pins. A **strut**
  (tool `4`, 1 turn) shores it for good.
- **Win** by pinning every fossil cell (lifting the amber) and chisel-clearing every earth
  cell before the last light (the turn budget) runs out. The survey
  knows how many bone cells sleep below — never where.
- Work that cannot be done is refused by name and costs nothing. Par is
  the surveyor's best; match it, uncracked, for rank S.

Controls: click a block to work it with the selected tool · `1`/`2`/`3`/`4`
or `B`/`C`/`F`/`T` select brush/chisel/pin/strut · arrow keys / WASD move the
survey ring · `Enter`/`Space` works the ringed block · `R` restarts ·
`Esc` pauses. Every input is a discrete tap.

## The digs (v0.5.0)

| Dig | Site | Below | Par | Light |
|-----|------|-------|-----|-------|
| 1 | First Brush | a trilobite, curled | 12 | 17 |
| 2 | The Chisel's Risk | a fish, mid-swim | 18 | 22 |
| 3 | Last Light at the Quarry | an ammonite, coiled | 18 | 21 |
| 4 | The Long Jaw | a crocodile, jaw agape | 21 | 25 |
| 5 | Turtle in the Sand | a turtle, shell down | 25 | 29 |
| 6 | The Nautilus Turn | a nautilus, coiled tight | 30 | 34 |
| 7 | Ribcage of the Dunes | a ribcage, half-buried | 37 | 41 |
| 8 | The Sea Scorpion | a sea scorpion, tail curled | 40 | 44 |
| 9 | Antlered Skull | an elk skull, antlers wide | 42 | 46 |
| 10 | The Whale's Spine | a whale, beached long ago | 48 | 52 |
| 11 | Dragonfly in Amber | a dragonfly, wings spread | 50 | 54 |
| 12 | The Mammoth's Tusk | a mammoth, tusks curled | 51 | 55 |

Pars are certified by a deduction bot that solves the clue constraints
over the public state only — it never peeks at the buried layout.
Random, always-brush, always-chisel and always-pin bots fail every dig,
and so do the ablation bots: amber-blind never lifts the inclusions,
cave-in-blind watches the row slump until the light dies, and
probe-everything play starves on the tool roll. Pars rise strictly
from Dig 3 on — 18, 21, 25, 30, 37, 40, 42, 48, 50, 51 — each later
dig asks for more deduction and more order-of-work, not just a bigger
grid. The depth systems layer in one at a time (amber at Dig 4, the
tool roll at Dig 5, cave-ins at Dig 6) and combine on the late digs:
clues decide what is safe, caps decide what is affordable, amber and
slumps decide the order you work in.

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
