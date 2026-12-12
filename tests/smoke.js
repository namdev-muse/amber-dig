// The Amber Dig v0.4.0 — smoke tests for the pure sim (physics.js).
// Run: node tests/smoke.js
import {
  VERSION, TOOLS, MAX_CRACKS, LEVELS, levelById, createRun, startRun,
  act, cellAt, solveDig, deduce, publicView, rankFor, markedCount,
  pinsPlaced, revealedCount, earthTotal, mulberry32,
} from '../physics.js';

let passed = 0; let failed = 0;
function check(name, cond, extra) {
  if (cond) { passed++; console.log('  PASS ' + name); }
  else { failed++; console.error('  FAIL ' + name + (extra !== undefined ? ' — ' + extra : '')); }
}

console.log('smoke: The Amber Dig ' + VERSION);
check('version is 0.3.0', VERSION === '0.4.0', VERSION);
check('12 digs defined (M2)', LEVELS.length === 12);
check('tools are brush/chisel/mark/strut', TOOLS.join(',') === 'brush,chisel,mark,strut');
check('two cracks ruin the dig', MAX_CRACKS === 2);

// --- level data sanity + solver-certified pars ---------------------------
for (const level of LEVELS) {
  check(`D${level.id} ${level.name}: fossil shape inside grid`,
    level.fossil.length >= 5 && level.fossil.every((c) =>
      c.x >= 0 && c.y >= 0 && c.x < level.w && c.y < level.h));
  check(`D${level.id}: fossil cells distinct`,
    new Set(level.fossil.map((c) => c.x + ',' + c.y)).size === level.fossil.length);
  check(`D${level.id}: budget is par+3..par+5`,
    level.budget >= level.par + 3 && level.budget <= level.par + 5,
    `budget=${level.budget} par=${level.par}`);
  check(`D${level.id}: seeds are earth, not fossil`,
    level.seeds.every((s) => !level.fossil.some((f) => f.x === s.x && f.y === s.y)));
  // M4 layering: D1-3 teach the core; amber from D4, tool caps from
  // D5, cave-in from D6; all three combined on the late digs.
  check(`D${level.id}: depth systems layered (amber D4+, caps D5+, cave D6+)`,
    (level.id < 4 ? level.amber.length === 0 : level.amber.length >= 1) &&
    (level.id === 5 || level.id >= 7 ? !!level.tools : level.tools === null) &&
    ([6, 8, 9, 10, 11, 12].includes(level.id) ? !!level.caveIn && level.struts === 1
      : level.caveIn === null));
  check(`D${level.id}: amber cells are fossil cells`,
    level.amber.every((a) => level.fossil.some((f) => f.x === a.x && f.y === a.y)));
  check(`D${level.id}: tool caps cover the par route with slack`,
    !level.tools || (level.tools.brush >= 7 && level.tools.brush < level.w * level.h && level.tools.chisel > 0));
  const run = startRun(level.id);
  check(`D${level.id}: starting state is NOT won (no-input loses)`, run.phase === 'playing');
  check(`D${level.id}: seeds pre-brushed with clues`,
    level.seeds.every((s) => cellAt(run, s.x, s.y).state === 'brushed'));
  const { actions, run: solved } = solveDig(level);
  check(`D${level.id}: deduction bot clears uncracked`, solved.phase === 'won' && solved.cracks === 0,
    `phase=${solved.phase} cracks=${solved.cracks}`);
  check(`D${level.id}: bot turns match certified par`, solved.turn === level.par,
    `bot=${solved.turn} par=${level.par}`);
  // Replay through the public inputs only.
  const replay = startRun(level.id);
  let allOk = true;
  for (const a of actions) { if (!act(replay, a.tool, a.x, a.y).ok) allOk = false; }
  check(`D${level.id}: bot route replays via public inputs and wins at par`,
    allOk && replay.phase === 'won' && replay.turn === level.par,
    `phase=${replay.phase} turn=${replay.turn}`);
  check(`D${level.id}: par clear uncracked ranks S`, rankFor(level, replay.turn, 0) === 'S');
  check(`D${level.id}: score positive with clear bonus`, replay.score > 500, replay.score);
  check(`D${level.id}: win state = bone pinned/amber lifted, earth revealed`,
    markedCount(replay) + replay.grid.filter((c) => c.state === 'extracted').length
      === replay.fossilTotal &&
    revealedCount(replay) === earthTotal(replay));
}
check('pars strictly increase from D3 on (M4 systems in par)',
  LEVELS.map((l) => l.par).join(',') === '12,18,18,21,25,30,37,40,42,48,50,51' &&
  LEVELS.slice(2).every((l, i, a) => i === 0 || l.par > a[i - 1].par),
  LEVELS.map((l) => l.par).join(','));
check('every dig has a distinct name + creature',
  new Set(LEVELS.map((l) => l.name)).size === 12 &&
  new Set(LEVELS.map((l) => l.creature)).size === 12);

// --- core rules ------------------------------------------------------------
{
  const run = startRun(1);
  const fossil = LEVELS[0].fossil[0];
  // Brush is safe even on bone, costs 1 turn, shows the clue.
  const r1 = act(run, 'brush', fossil.x, fossil.y);
  check('brush on fossil is safe, 1 turn, clue shows',
    r1.ok && run.turn === 1 && run.cracks === 0 &&
    cellAt(run, fossil.x, fossil.y).state === 'brushed');
  // Marking is free and toggles.
  const before = run.turn;
  check('pin is free', act(run, 'mark', fossil.x, fossil.y).ok && run.turn === before);
  check('pin counts', pinsPlaced(run) === 1 && markedCount(run) === 1);
  check('pinned block refuses the brush by name',
    !act(run, 'brush', fossil.x, fossil.y).ok);
  check('pin lifts again free', act(run, 'mark', fossil.x, fossil.y).ok && pinsPlaced(run) === 0);
  // Chisel on bone cracks + exposes; second crack ruins.
  const f2 = LEVELS[0].fossil[1];
  const rc = act(run, 'chisel', f2.x, f2.y);
  check('chisel on bone cracks and exposes',
    rc.ok && run.cracks === 1 && cellAt(run, f2.x, f2.y).state === 'exposed' &&
    rc.events.some((e) => e.type === 'crack'));
  check('exposed bone refuses more work by name',
    !act(run, 'chisel', f2.x, f2.y).ok && !act(run, 'brush', f2.x, f2.y).ok);
  const f3 = LEVELS[0].fossil[2];
  act(run, 'chisel', f3.x, f3.y);
  check('second crack ruins the dig', run.phase === 'lost' && run.loseReason === 'cracks');
  check('acting after the dig ends is denied by name',
    !act(run, 'brush', 0, 0).ok && /over/.test(act(run, 'brush', 0, 0).reason));
}
{
  // Denials: named, free.
  const run = startRun(1);
  const t0 = run.turn;
  check('outside the grid denied', !act(run, 'brush', -1, 0).ok && run.turn === t0);
  check('unknown tool denied', !act(run, 'spade', 0, 0).ok && run.turn === t0);
  const seed = LEVELS[0].seeds[0];
  const rd = act(run, 'brush', seed.x, seed.y);
  check('re-brushing a showing number denied by name, free',
    !rd.ok && /Already brushed/.test(rd.reason) && run.turn === t0);
  // Chisel earth open, then pinning the pit is denied.
  const earth = run.grid.find((c) => !c.fossil && c.state === 'covered');
  check('chisel opens earth', act(run, 'chisel', earth.x, earth.y).ok &&
    cellAt(run, earth.x, earth.y).state === 'revealed');
  check('pinning an open pit denied by name',
    !act(run, 'mark', earth.x, earth.y).ok);
  check('re-working an open pit denied by name',
    !act(run, 'chisel', earth.x, earth.y).ok);
}
{
  // Clue correctness + 0-cascade / flood.
  const run = startRun(1);
  let cluesOk = true;
  for (const c of run.grid) {
    const expect = run.grid.filter((n) => n.fossil &&
      Math.abs(n.x - c.x) <= 1 && Math.abs(n.y - c.y) <= 1 && n !== c).length;
    if (c.clue !== expect) cluesOk = false;
  }
  check('every clue counts fossil in the 8 neighbours', cluesOk);
  const zero = run.grid.find((c) => !c.fossil && c.clue === 0 && c.state === 'covered');
  check('a covered 0-clue earth cell exists in D1', !!zero);
  const before = revealedCount(run);
  const rf = act(run, 'chisel', zero.x, zero.y);
  check('chiselling a 0 flood-opens the barren patch',
    rf.ok && revealedCount(run) > before + 1 && run.cracks === 0,
    `opened=${revealedCount(run) - before}`);
}
{
  // Budget fail: waste turns brushing.
  const run = startRun(1);
  let guard = 0;
  while (run.phase === 'playing' && guard++ < 100) {
    const c = run.grid.find((g) => g.state === 'covered');
    if (!c) break;
    act(run, 'brush', c.x, c.y);
  }
  // If everything got brushed before budget, chisel earth to burn turns.
  guard = 0;
  while (run.phase === 'playing' && guard++ < 100) {
    const c = run.grid.find((g) => !g.fossil && g.state === 'brushed');
    if (!c) break;
    act(run, 'chisel', c.x, c.y);
  }
  check('running out of light loses the dig',
    run.phase === 'lost' && run.loseReason === 'light',
    `phase=${run.phase} turn=${run.turn}`);
}
{
  // Public view hides the buried layout (no oracle / no bot peeking).
  const run = startRun(2);
  const view = publicView(run);
  check('public view exposes no buried fossil flags (amber flecks are surface)',
    view.cells.every((c) => !('fossil' in c)));
  const amberView = publicView(startRun(4));
  check('public view shows amber flecks + tool/strut stocks (M4)',
    amberView.cells.filter((c) => c.amber).length === 1 &&
    'brushesLeft' in amberView && 'strutsLeft' in amberView);
  check('public view clue only where brushed/revealed',
    view.cells.every((c) => (c.state === 'brushed' || c.state === 'revealed') === (c.clue !== null)));
  check('fossil total is public (survey knows the size)',
    view.fossilTotal === LEVELS[1].fossil.length);
  const d = deduce(view);
  check('deduce returns forced sets from clues alone',
    Array.isArray(d.forcedFossil) && Array.isArray(d.forcedEmpty));
  check('deduce never forces a fossil cell empty (sound)',
    d.forcedEmpty.every((c) => !cellAt(run, c.x, c.y).fossil));
  check('deduce never forces an earth cell fossil (sound)',
    d.forcedFossil.every((c) => cellAt(run, c.x, c.y).fossil));
}
check('rank A within par+2, B beyond',
  rankFor(LEVELS[0], LEVELS[0].par + 2, 0) === 'A' &&
  rankFor(LEVELS[0], LEVELS[0].par + 3, 0) === 'B' &&
  rankFor(LEVELS[0], LEVELS[0].par, 1) === 'A');
{
  // Determinism: same inputs, same outcome; seeded rng stable.
  const a = startRun(3); const b = startRun(3);
  const { actions } = solveDig(LEVELS[2]);
  for (const actn of actions) { act(a, actn.tool, actn.x, actn.y); act(b, actn.tool, actn.x, actn.y); }
  check('sim is deterministic', a.phase === b.phase && a.turn === b.turn && a.score === b.score);
  const r1 = mulberry32(42); const r2 = mulberry32(42);
  check('mulberry32 seeded rng is stable', r1() === r2() && r1() === r2());
}

// --- depth systems (M4 live): unit rules -------------------------------
function customLevel(over) {
  return Object.assign({
    id: 99, name: 'Test Pit', creature: 'a test beast', w: 4, h: 3,
    budget: 30, par: 10, hint: '',
    fossil: [{ x: 1, y: 1 }, { x: 2, y: 1 }],
    amber: [], seeds: [], tools: null, caveIn: null, struts: 0,
  }, over);
}
{
  // (a) tool economy: caps bite with named denials.
  const run = createRun(customLevel({ tools: { brush: 1, chisel: 1 } }));
  check('tool economy: first brush spends the stroke',
    act(run, 'brush', 0, 0).ok && run.brushesLeft === 0);
  const rd = act(run, 'brush', 3, 0);
  check('tool economy: worn-out brush denied by name',
    !rd.ok && /worn/.test(rd.reason));
  check('tool economy: chisel bit spends', act(run, 'chisel', 0, 2).ok && run.chiselsLeft === 0);
  const rc = act(run, 'chisel', 3, 2);
  check('tool economy: snapped bit denied by name', !rc.ok && /snapped/.test(rc.reason));
  check('tool economy: pins stay free under caps', act(run, 'mark', 1, 1).ok);
}
{
  // (b) amber: brush-first extracts clean; unbrushed cracks.
  const lvl = customLevel({ amber: [{ x: 1, y: 1 }] });
  const run = createRun(lvl);
  act(run, 'brush', 1, 1);
  const re = act(run, 'chisel', 1, 1);
  check('amber brushed first lifts out clean',
    re.ok && run.cracks === 0 && cellAt(run, 1, 1).state === 'extracted' &&
    re.events.some((e) => e.type === 'extract'));
  check('extracted amber refuses pins by name', !act(run, 'mark', 1, 1).ok);
  const runP = createRun(lvl);
  const rp = act(runP, 'mark', 1, 1);
  check('amber refuses pins by name (must be lifted, not pinned)',
    !rp.ok && /Amber will not take a pin/.test(rp.reason) && runP.turn === 0);
  const run2 = createRun(lvl);
  const rc = act(run2, 'chisel', 1, 1);
  check('amber chiselled unbrushed cracks',
    rc.ok && run2.cracks === 1 && cellAt(run2, 1, 1).state === 'exposed');
}
{
  // (c) cave-in + struts.
  const lvl = customLevel({ caveIn: { every: 3, row: 1 }, struts: 1 });
  const run = createRun(lvl);
  act(run, 'brush', 0, 1); // brushed clue in the threatened row
  act(run, 'mark', 2, 1); // pin in the row (free)
  act(run, 'brush', 0, 0);
  const r3 = act(run, 'brush', 3, 0); // turn 3: slump
  check('cave-in fires on the Nth turn',
    r3.events.some((e) => e.type === 'cavein'));
  check('cave-in re-covers brushed clues and shakes pins loose',
    cellAt(run, 0, 1).state === 'covered' && !cellAt(run, 2, 1).marked);
  const runPit = createRun(lvl);
  act(runPit, 'chisel', 0, 1); // open pit in the threatened row
  act(runPit, 'brush', 0, 0);
  act(runPit, 'brush', 3, 0); // turn 3: slump refills the pit
  check('cave-in refills open pits in the row (earth slides back)',
    cellAt(runPit, 0, 1).state === 'covered');
  const run2 = createRun(lvl);
  check('strut shores the threatened row', act(run2, 'strut', 0, 1).ok && run2.strutsLeft === 0);
  check('second strut on a shored row denied by name', !act(run2, 'strut', 1, 1).ok);
  act(run2, 'brush', 0, 1);
  const r3b = act(run2, 'brush', 3, 0); // turn 3, strutted
  check('strutted row does not slump',
    !r3b.events.some((e) => e.type === 'cavein') &&
    cellAt(run2, 0, 1).state === 'brushed');
  const run3 = createRun(customLevel({}));
  check('strut with no threatened row denied by name', !act(run3, 'strut', 0, 1).ok);
  const run4 = createRun(customLevel({ caveIn: { every: 3, row: 1 }, struts: 1 }));
  check('strut on the wrong row denied by name', !act(run4, 'strut', 0, 0).ok);
}

console.log(`smoke: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
