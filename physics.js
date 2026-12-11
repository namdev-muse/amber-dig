// The Amber Dig v0.2.0 — pure deterministic sim (no DOM, no Three.js,
// no Math.random). One readable verb: work a covered earth block with
// the selected tool. A brushed block shows a number clue: how many of
// its 8 neighbouring cells hold fossil bone. The fossil is an authored
// skeleton shape buried in the grid — deduce it, pin it, clear the
// earth around it, and do not crack it.
//
// Rules (M1, exact):
//   Brush  — safe probe, 1 turn. Covered -> brushed: the clue number
//            shows, but not whether the block itself is fossil.
//   Chisel — full reveal, 1 turn. Empty earth -> revealed pit (clue
//            shows). Fossil bone -> the block cracks: +1 crack, the
//            bone is exposed. Two cracks ruin the dig (fail).
//   Mark   — terracotta pin, FREE (no turn). Toggles on covered,
//            brushed or exposed-bone blocks. Pins are your deduction,
//            written on the dig; wrong pins simply block the win.
//   A clue of 0 gives barren earth away: brushing it auto-brushes
//   every covered neighbour for free, and chiselling it flood-opens
//   the whole connected barren patch (clue 0 proves no fossil
//   neighbour, so the flood can never crack bone).
//   WIN: every fossil cell is pinned (or cleanly extracted, M4) AND
//   every non-fossil cell is chisel-revealed, within the turn budget
//   (the last light). FAIL: 2 cracks, or the budget runs out.
//   Denied work (revealed block, pinning a pit, acting after the dig
//   ends, ...) costs no turn and names the reason — never silent.
//   No oracle: clues, pins and counters show where things ARE, never
//   where the fossil lies. The total fossil-cell count is public
//   (the survey knows the skeleton's size, not its place).
//
// Depth systems, defined + unit-tested from M1, locked in the UI as
// "?" slots, unlocked at M4:
//   (a) tool economy — level.tools {brush, chisel} caps: chisel bits
//       wear out, brush strokes run short; spend turns vs tools.
//   (b) amber inclusions — level.amber fossil cells: chisel one
//       unbrushed and it cracks like bone; brush it first, then
//       chisel, and the amber lifts out clean (extracted: counts
//       toward the win with no pin needed, no crack).
//   (c) cave-in + support struts — level.caveIn {every, row}: at
//       every Nth turn the threatened row slumps unless strutted,
//       re-covering brushed clues and shaking pins loose in that
//       row. Tool 'strut' (1 turn, level.struts stock) shores the
//       row for good.
// Pars are certified by the deduction bot in tests (constraint
// solving over the public clue state only — it never peeks at the
// buried layout), never by formula.

export const VERSION = '0.2.0';

export const TOOLS = ['brush', 'chisel', 'mark', 'strut'];
export const MAX_CRACKS = 2;

function cells(list) { return list.map(([x, y]) => ({ x, y })); }

// Level shape:
//   w,h grid; fossil: authored skeleton cells; amber: subset of
//   fossil (M4); seeds: pre-brushed survey clues (free, at start);
//   budget: turn budget (last light); par: deduction-bot turns;
//   tools: null or {brush: n|null, chisel: n|null} (M4 economy);
//   caveIn: null or {every, row}; struts: stock count (M4).
export const LEVELS = [
  {
    id: 1, name: 'First Brush', creature: 'a trilobite, curled',
    w: 6, h: 5, budget: 17, par: 12, // par certified by deduction bot (tests)
    hint: 'Brush a block to read its number: fossil bone in the eight blocks around it. Pin what you deduce — pins are free.',
    fossil: cells([[2, 1], [3, 1], [3, 2], [2, 3], [3, 3]]),
    amber: [], seeds: cells([[1, 0], [4, 4]]),
    tools: null, caveIn: null, struts: 0,
  },
  {
    id: 2, name: "The Chisel's Risk", creature: 'a fish, mid-swim',
    w: 7, h: 5, budget: 22, par: 18,
    hint: 'The chisel opens a block outright — earth is fine, bone cracks. Two cracks ruin the dig. Chisel only what the numbers prove empty.',
    fossil: cells([[2, 1], [1, 2], [2, 2], [3, 2], [4, 2], [5, 1], [5, 3]]),
    amber: [], seeds: cells([[0, 1], [6, 3], [3, 4]]),
    tools: null, caveIn: null, struts: 0,
  },
  {
    id: 3, name: 'Last Light at the Quarry', creature: 'an ammonite, coiled',
    w: 8, h: 6, budget: 21, par: 18,
    hint: 'A bigger skeleton and a shorter evening. Every brush must earn its turn — let the numbers do the digging.',
    fossil: cells([[3, 1], [4, 1], [5, 2], [5, 3], [4, 4], [3, 4], [2, 3], [3, 2], [4, 2], [6, 4], [6, 5]]),
    amber: [], seeds: cells([[1, 1], [7, 4], [0, 5]]),
    tools: null, caveIn: null, struts: 0,
  },
  {
    id: 4, name: 'The Long Jaw', creature: 'a crocodile, jaw agape',
    w: 8, h: 6, budget: 23, par: 19, // par certified by deduction bot (tests)
    hint: 'A long jaw hides in the sand. Work the edges first — the numbers along the snout will tell you where the teeth sit.',
    fossil: cells([[3,1],[4,1],[2,2],[3,2],[4,2],[5,2],[6,2],[2,3],[6,3],[0,4],[7,0]]),
    amber: [], seeds: cells([[1,1],[5,4]]),
    tools: null, caveIn: null, struts: 0,
    // M4 seeds (locked until M4): future amber (4,2) snout tip; threatened row y=2 (jaw line)
  },
  {
    id: 5, name: 'Turtle in the Sand', creature: 'a turtle, shell down',
    w: 9, h: 6, budget: 27, par: 23, // par certified by deduction bot (tests)
    hint: 'A dome of shell, four flippers tucked under. Read the curve of the numbers — the shell edge is where the count drops.',
    fossil: cells([[3,1],[4,1],[5,1],[2,2],[3,2],[4,2],[5,2],[6,2],[3,3],[4,3],[5,3],[4,4],[0,3]]),
    amber: [], seeds: cells([[2,0],[7,3]]),
    tools: null, caveIn: null, struts: 0,
    // M4 seeds (locked until M4): future amber (4,2) shell crown; threatened row y=2
  },
  {
    id: 6, name: 'The Nautilus Turn', creature: 'a nautilus, coiled tight',
    w: 9, h: 7, budget: 32, par: 28, // par certified by deduction bot (tests)
    hint: 'The coil turns back on itself — a number that counts the outer ring says nothing about the chamber inside. Brush the coil, not the corners.',
    fossil: cells([[2,1],[3,1],[4,1],[5,1],[6,2],[6,3],[5,4],[4,4],[3,4],[3,3],[4,3],[0,5],[8,1],[8,5]]),
    amber: [], seeds: cells([[1,2],[7,4]]),
    tools: null, caveIn: null, struts: 0,
    // M4 seeds (locked until M4): future amber (4,3) inner chamber; threatened row y=4
  },
  {
    id: 7, name: 'Ribcage of the Dunes', creature: 'a ribcage, half-buried',
    w: 10, h: 7, budget: 37, par: 33, // par certified by deduction bot (tests)
    hint: 'Spine down the middle, ribs fanning out. A rib is a thin line — one wrong chisel and the cage is cracked.',
    fossil: cells([[4,0],[4,1],[4,2],[4,3],[4,4],[4,5],[2,2],[3,2],[5,2],[6,2],[3,3],[5,3],[2,4],[3,4],[5,4],[6,4],[0,5],[9,1],[0,0],[9,5],[0,2]]),
    amber: [], seeds: cells([[3,0],[7,3]]),
    tools: null, caveIn: null, struts: 0,
    // M4 seeds (locked until M4): future amber (4,3) spine joint; threatened row y=3
  },
  {
    id: 8, name: 'The Sea Scorpion', creature: 'a sea scorpion, tail curled',
    w: 10, h: 8, budget: 39, par: 35, // par certified by deduction bot (tests)
    hint: 'The tail curls over the body and the claws reach wide. The sting is at the tip — find it by the numbers, never by guessing.',
    fossil: cells([[4,3],[5,3],[4,4],[5,4],[4,5],[5,5],[6,2],[7,1],[8,1],[8,0],[3,3],[2,4],[6,3],[7,4],[0,6],[9,3],[0,1],[2,7],[9,6]]),
    amber: [], seeds: cells([[6,0],[3,6]]),
    tools: null, caveIn: null, struts: 0,
    // M4 seeds (locked until M4): future amber (8,0) stinger tip; threatened row y=4
  },
  {
    id: 9, name: 'Antlered Skull', creature: 'an elk skull, antlers wide',
    w: 11, h: 8, budget: 43, par: 39, // par certified by deduction bot (tests)
    hint: 'Two antlers, one skull. The tines branch — follow each fork with a brush before you trust a chisel anywhere near it.',
    fossil: cells([[5,3],[4,4],[5,4],[6,4],[5,5],[4,3],[3,2],[2,2],[2,1],[1,1],[6,3],[7,2],[8,2],[8,1],[9,1],[0,6],[10,3],[0,0],[10,6],[0,3],[1,6]]),
    amber: [], seeds: cells([[3,0],[6,6]]),
    tools: null, caveIn: null, struts: 0,
    // M4 seeds (locked until M4): future amber (5,4) skull; threatened row y=4
  },
  {
    id: 10, name: "The Whale's Spine", creature: 'a whale, beached long ago',
    w: 11, h: 9, budget: 47, par: 43, // par certified by deduction bot (tests)
    hint: 'Eight vertebrae in a row, ribs above and below. The spine is a straight line — the ribs are where the counting gets honest.',
    fossil: cells([[1,4],[2,4],[3,4],[4,4],[5,4],[6,4],[7,4],[8,4],[2,3],[3,3],[5,3],[6,3],[2,5],[3,5],[5,5],[6,5],[9,4],[0,1],[10,7],[0,0],[10,0],[5,0],[5,8],[0,8],[10,2],[0,6],[5,2],[8,8]]),
    amber: [], seeds: cells([[0,3]]),
    tools: null, caveIn: null, struts: 0,
    // M4 seeds (locked until M4): future amber (9,4) skull; threatened row y=4
  },
  {
    id: 11, name: 'Dragonfly in Amber', creature: 'a dragonfly, wings spread',
    w: 12, h: 9, budget: 49, par: 45, // par certified by deduction bot (tests)
    hint: 'Four wings, one thin body. The wings are gossamer lines of bone — brush along them and the numbers will trace the veins.',
    fossil: cells([[5,2],[5,3],[5,4],[5,5],[5,6],[5,7],[4,3],[3,2],[2,2],[6,3],[7,2],[8,2],[4,5],[3,6],[2,6],[6,5],[7,6],[8,6],[0,4],[11,4],[1,2],[9,2],[1,6],[9,6],[0,0],[11,0],[0,8],[11,8],[5,0]]),
    amber: [], seeds: cells([[4,1],[9,7]]),
    tools: null, caveIn: null, struts: 0,
    // M4 seeds (locked until M4): future amber (5,4) thorax; threatened row y=5
  },
  {
    id: 12, name: "The Mammoth's Tusk", creature: 'a mammoth, tusks curled',
    w: 12, h: 10, budget: 50, par: 46, // par certified by deduction bot (tests)
    hint: 'The biggest dig of the quarry. Skull, tusks, a leg — and a long evening to work it. Spend your light like it matters, because it does.',
    fossil: cells([[5,4],[6,4],[5,5],[6,5],[5,6],[6,6],[4,6],[3,7],[2,8],[7,6],[8,7],[9,8],[5,7],[5,8],[6,8],[4,4],[3,3],[7,4],[8,3],[6,3],[0,2],[11,5],[0,6],[2,0],[11,8]]),
    amber: [], seeds: cells([[4,2],[10,7]]),
    tools: null, caveIn: null, struts: 0,
    // M4 seeds (locked until M4): future amber (6,6) tusk root; threatened row y=6
  },
];

export function levelById(id) {
  return LEVELS.find((l) => l.id === id) || LEVELS[0];
}

const key = (x, y) => x + ',' + y;

export function neighbours(level, x, y) {
  const out = [];
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      if (dx === 0 && dy === 0) continue;
      const nx = x + dx; const ny = y + dy;
      if (nx >= 0 && ny >= 0 && nx < level.w && ny < level.h) out.push({ x: nx, y: ny });
    }
  }
  return out;
}

export function createRun(level) {
  const fossilSet = new Set(level.fossil.map((c) => key(c.x, c.y)));
  const amberSet = new Set((level.amber || []).map((c) => key(c.x, c.y)));
  const grid = [];
  for (let y = 0; y < level.h; y++) {
    for (let x = 0; x < level.w; x++) {
      const clue = neighbours(level, x, y)
        .filter((n) => fossilSet.has(key(n.x, n.y))).length;
      grid.push({
        x, y, clue,
        fossil: fossilSet.has(key(x, y)),
        amber: amberSet.has(key(x, y)),
        state: 'covered', // covered|brushed|revealed|exposed|extracted
        marked: false,
      });
    }
  }
  const run = {
    level, grid, turn: 0, cracks: 0, phase: 'playing', // playing|won|lost
    loseReason: null, score: 0,
    brushesLeft: level.tools && level.tools.brush != null ? level.tools.brush : null,
    chiselsLeft: level.tools && level.tools.chisel != null ? level.tools.chisel : null,
    strutsLeft: level.struts || 0,
    struttedRows: new Set(),
    fossilTotal: level.fossil.length,
  };
  // Survey seeds: pre-brushed clues, free. A seed clue of 0 cascades.
  for (const s of level.seeds || []) {
    const c = cellAt(run, s.x, s.y);
    if (c && c.state === 'covered') brushCell(run, c, []);
  }
  return run;
}

export function startRun(id) { return createRun(levelById(id)); }

export function cellAt(run, x, y) {
  if (x < 0 || y < 0 || x >= run.level.w || y >= run.level.h) return null;
  return run.grid[y * run.level.w + x];
}

export function markedCount(run) {
  return run.grid.filter((c) => c.marked && c.fossil).length;
}
export function pinsPlaced(run) {
  return run.grid.filter((c) => c.marked).length;
}
export function revealedCount(run) {
  return run.grid.filter((c) => c.state === 'revealed').length;
}
export function earthTotal(run) {
  return run.level.w * run.level.h - run.fossilTotal;
}

// What the player (and the deduction bot) may see: no buried layout.
// Fossil-ness is visible only once bone is exposed or amber lifted.
export function publicView(run) {
  return {
    w: run.level.w, h: run.level.h,
    turn: run.turn, budget: run.level.budget, cracks: run.cracks,
    phase: run.phase, fossilTotal: run.fossilTotal,
    cells: run.grid.map((c) => ({
      x: c.x, y: c.y, state: c.state, marked: c.marked,
      clue: (c.state === 'brushed' || c.state === 'revealed') ? c.clue : null,
      bone: c.state === 'exposed' || c.state === 'extracted',
    })),
  };
}

function brushCell(run, cell, events) {
  cell.state = 'brushed';
  events.push({ type: 'brush', x: cell.x, y: cell.y, clue: cell.clue });
  if (cell.clue === 0) {
    for (const n of neighbours(run.level, cell.x, cell.y)) {
      const nc = cellAt(run, n.x, n.y);
      if (nc.state === 'covered') brushCell(run, nc, events);
    }
  }
}

function revealCell(run, cell, events) {
  cell.state = 'revealed';
  events.push({ type: 'chisel-empty', x: cell.x, y: cell.y, clue: cell.clue });
  if (cell.clue === 0) {
    for (const n of neighbours(run.level, cell.x, cell.y)) {
      const nc = cellAt(run, n.x, n.y);
      if ((nc.state === 'covered' || nc.state === 'brushed') && !nc.marked) {
        revealCell(run, nc, events);
      }
    }
  }
}

function checkEnd(run, events) {
  const fossilDone = run.grid.every((c) =>
    !c.fossil || c.marked || c.state === 'extracted');
  const earthDone = run.grid.every((c) => c.fossil || c.state === 'revealed');
  if (fossilDone && earthDone && run.cracks < MAX_CRACKS) {
    run.phase = 'won';
    run.score = Math.max(100,
      1000 + (run.level.budget - run.turn) * 50 - run.cracks * 150);
    events.push({ type: 'win', turn: run.turn, score: run.score });
    return;
  }
  if (run.cracks >= MAX_CRACKS) {
    run.phase = 'lost'; run.loseReason = 'cracks';
    events.push({ type: 'lose', reason: 'cracks' });
    return;
  }
  if (run.turn >= run.level.budget) {
    run.phase = 'lost'; run.loseReason = 'light';
    events.push({ type: 'lose', reason: 'light' });
  }
}

function caveInCheck(run, events) {
  const ci = run.level.caveIn;
  if (!ci || run.phase !== 'playing') return;
  if (run.turn === 0 || run.turn % ci.every !== 0) return;
  if (run.struttedRows.has(ci.row)) return;
  let buried = 0;
  for (const c of run.grid) {
    if (c.y !== ci.row) continue;
    if (c.state === 'brushed') { c.state = 'covered'; buried++; }
    if (c.marked && c.state !== 'exposed') { c.marked = false; buried++; }
  }
  events.push({ type: 'cavein', row: ci.row, buried });
}

// One public input: act(run, tool, x, y). Returns
// {ok, reason?, events}. Denials are free and named.
export function act(run, tool, x, y) {
  const events = [];
  const deny = (reason) => ({ ok: false, reason, events });
  if (run.phase !== 'playing') return deny('The dig is over — start it fresh.');
  if (!TOOLS.includes(tool)) return deny('No such tool on the tray.');
  const cell = cellAt(run, x, y);
  if (!cell) return deny('That is outside the dig grid.');

  if (tool === 'mark') {
    if (cell.state === 'revealed') return deny('That pit is open earth — nothing to pin.');
    if (cell.state === 'extracted') return deny('The amber is already lifted out.');
    cell.marked = !cell.marked;
    events.push({ type: cell.marked ? 'mark' : 'unmark', x, y });
    checkEnd(run, events);
    return { ok: true, events };
  }

  if (tool === 'strut') {
    const ci = run.level.caveIn;
    if (!ci) return deny('No row is threatening to slump here.');
    if (y !== ci.row) return deny('Struts shore the threatened row only.');
    if (run.struttedRows.has(ci.row)) return deny('That row is already strutted.');
    if (run.strutsLeft <= 0) return deny('No struts left in the pile.');
    run.strutsLeft--; run.struttedRows.add(ci.row); run.turn++;
    events.push({ type: 'strut', x, y, row: ci.row });
    caveInCheck(run, events); checkEnd(run, events);
    return { ok: true, events };
  }

  // brush / chisel work a block.
  if (cell.state === 'revealed') return deny('That pit is already open.');
  if (cell.state === 'exposed') return deny('That bone is already exposed — pin it.');
  if (cell.state === 'extracted') return deny('The amber is already lifted out.');
  if (cell.marked) return deny('A pin stands there — lift the pin first.');

  if (tool === 'brush') {
    if (cell.state === 'brushed') return deny('Already brushed — the number is showing.');
    if (run.brushesLeft !== null && run.brushesLeft <= 0) {
      return deny('The brush is worn to a stub.');
    }
    if (run.brushesLeft !== null) run.brushesLeft--;
    run.turn++;
    brushCell(run, cell, events);
    caveInCheck(run, events); checkEnd(run, events);
    return { ok: true, events };
  }

  // chisel
  if (run.chiselsLeft !== null && run.chiselsLeft <= 0) {
    return deny('The last chisel bit has snapped.');
  }
  if (run.chiselsLeft !== null) run.chiselsLeft--;
  run.turn++;
  if (!cell.fossil) {
    revealCell(run, cell, events);
  } else if (cell.amber && cell.state === 'brushed') {
    cell.state = 'extracted';
    events.push({ type: 'extract', x, y });
  } else {
    cell.state = 'exposed';
    run.cracks++;
    events.push({ type: 'crack', x, y, cracks: run.cracks, amber: cell.amber });
  }
  caveInCheck(run, events); checkEnd(run, events);
  return { ok: true, events };
}

export function rankFor(level, turns, cracks) {
  if (turns <= level.par && cracks === 0) return 'S';
  if (turns <= level.par + 2) return 'A';
  return 'B';
}

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// --- Deduction solver -------------------------------------------------
// Constraint solving over the PUBLIC view only: clue numbers, pins,
// exposed bone, and the public fossil total. Returns the set of
// cells forced fossil / forced empty in every consistent layout.
export function deduce(view) {
  const at = (x, y) => view.cells[y * view.w + x];
  const unknown = view.cells.filter((c) =>
    (c.state === 'covered' || c.state === 'brushed') && !c.marked);
  const knownFossil = view.cells.filter((c) => c.marked || c.bone).length;
  const remaining = view.fossilTotal - knownFossil;
  const constraints = [];
  const frontierSet = new Set();
  for (const c of view.cells) {
    if (c.clue === null) continue;
    const ns = [];
    let known = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const nx = c.x + dx; const ny = c.y + dy;
      if (nx < 0 || ny < 0 || nx >= view.w || ny >= view.h) continue;
      const n = at(nx, ny);
      if (n.marked || n.bone) known++;
      else if (n.state === 'covered' || n.state === 'brushed') {
        ns.push(key(nx, ny)); frontierSet.add(key(nx, ny));
      }
    }
    if (ns.length) constraints.push({ cells: ns, need: c.clue - known });
  }
  const frontier = [...frontierSet];
  const idx = new Map(frontier.map((k, i) => [k, i]));
  const cons = constraints.map((c) => ({
    vars: c.cells.map((k) => idx.get(k)), need: c.need,
  }));
  const varCons = frontier.map(() => []);
  cons.forEach((c, ci) => c.vars.forEach((v) => varCons[v].push(ci)));
  const assign = new Array(frontier.length).fill(-1);
  const canFossil = new Array(frontier.length).fill(false);
  const canEmpty = new Array(frontier.length).fill(false);
  const totals = new Set();
  // Order variables by constraint degree for pruning.
  const order = frontier.map((_, i) => i)
    .sort((a, b) => varCons[b].length - varCons[a].length);
  function consistent(v) {
    for (const ci of varCons[v]) {
      const c = cons[ci];
      let sum = 0; let open = 0;
      for (const u of c.vars) {
        if (assign[u] === 1) sum++;
        else if (assign[u] === -1) open++;
      }
      if (sum > c.need || sum + open < c.need) return false;
    }
    return true;
  }
  (function bt(pos, fossilSoFar) {
    if (fossilSoFar > remaining) return;
    if (pos === order.length) {
      totals.add(fossilSoFar);
      for (let i = 0; i < frontier.length; i++) {
        if (assign[i] === 1) canFossil[i] = true; else canEmpty[i] = true;
      }
      return;
    }
    const v = order[pos];
    for (const val of [1, 0]) {
      assign[v] = val;
      if (consistent(v)) bt(pos + 1, fossilSoFar + val);
      assign[v] = -1;
    }
  })(0, 0);
  const forcedFossil = []; const forcedEmpty = [];
  frontier.forEach((k, i) => {
    const [x, y] = k.split(',').map(Number);
    if (canFossil[i] && !canEmpty[i]) forcedFossil.push({ x, y });
    if (canEmpty[i] && !canFossil[i]) forcedEmpty.push({ x, y });
  });
  // Non-frontier unknowns are constrained only by the fossil total.
  const offFrontier = unknown.filter((c) => !frontierSet.has(key(c.x, c.y)));
  if (offFrontier.length && totals.size) {
    const minLeft = remaining - Math.max(...totals);
    const maxLeft = remaining - Math.min(...totals);
    if (maxLeft <= 0) forcedEmpty.push(...offFrontier.map((c) => ({ x: c.x, y: c.y })));
    else if (minLeft >= offFrontier.length) {
      forcedFossil.push(...offFrontier.map((c) => ({ x: c.x, y: c.y })));
    }
  }
  return { forcedFossil, forcedEmpty };
}

// The deduction bot: pins forced fossil, chisels forced earth, and
// when the numbers prove nothing yet, brushes the covered block that
// touches the most clues (a safe probe). Public inputs only.
export function solveDig(level) {
  const run = createRun(level);
  const actions = [];
  let guard = 0;
  while (run.phase === 'playing' && guard++ < 500) {
    const view = publicView(run);
    const { forcedFossil, forcedEmpty } = deduce(view);
    let acted = false;
    for (const c of forcedFossil) {
      const cell = cellAt(run, c.x, c.y);
      if (!cell.marked && cell.state !== 'extracted') {
        actions.push({ tool: 'mark', x: c.x, y: c.y });
        act(run, 'mark', c.x, c.y); acted = true;
      }
    }
    if (run.phase !== 'playing') break;
    // Chisel one forced-empty per deduction round (its clue may
    // unlock more); prefer brushed cells (already paid for).
    const empties = forcedEmpty
      .map((c) => cellAt(run, c.x, c.y))
      .filter((c) => c.state === 'covered' || c.state === 'brushed')
      .sort((a, b) => (b.state === 'brushed') - (a.state === 'brushed'));
    if (empties.length) {
      const c = empties[0];
      actions.push({ tool: 'chisel', x: c.x, y: c.y });
      act(run, 'chisel', c.x, c.y);
      continue;
    }
    if (acted) continue;
    // No forced move: brush the best probe.
    const view2 = publicView(run);
    const probes = view2.cells.filter((c) => c.state === 'covered' && !c.marked);
    if (!probes.length) break;
    const clueCells = view2.cells.filter((c) => c.clue !== null);
    probes.sort((a, b) => {
      const score = (p) => clueCells.filter((c) =>
        Math.abs(c.x - p.x) <= 1 && Math.abs(c.y - p.y) <= 1).length;
      return score(b) - score(a) || a.y - b.y || a.x - b.x;
    });
    const p = probes[0];
    actions.push({ tool: 'brush', x: p.x, y: p.y });
    act(run, 'brush', p.x, p.y);
  }
  return { actions, run };
}
