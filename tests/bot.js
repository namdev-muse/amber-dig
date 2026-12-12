// The Amber Dig v1.0.0 — bot gates. The anti-slop contract:
//   - a no-input bot fails every dig (nothing is pinned or cleared);
//   - a random-act bot cannot flail into a win;
//   - one-strategy bots fail everywhere: always-brush never clears
//     earth, always-chisel cracks the bone twice, always-pin never
//     opens a pit;
//   - the deduction bot clears every dig at exactly par, uncracked,
//     solving constraints over the PUBLIC clue state only (it never
//     peeks at the buried layout) and replaying public inputs.
// Run: node tests/bot.js
import {
  VERSION, LEVELS, startRun, act, cellAt, solveDig, mulberry32,
} from '../physics.js';

let passed = 0; let failed = 0;
function check(name, cond, extra) {
  if (cond) { passed++; console.log('  PASS ' + name); }
  else { failed++; console.error('  FAIL ' + name + (extra !== undefined ? ' — ' + extra : '')); }
}
console.log('bot: The Amber Dig ' + VERSION);

// No-input: the dig is never won.
for (const level of LEVELS) {
  const run = startRun(level.id);
  check(`D${level.id}: no-input bot never wins`, run.phase !== 'won' && run.turn === 0);
}

// Random acts (seeded): 500 attempts per dig, zero wins allowed.
for (const level of LEVELS) {
  let wins = 0;
  for (let trial = 0; trial < 500; trial++) {
    const rng = mulberry32(1000 * level.id + trial);
    const run = startRun(level.id);
    let attempts = 0;
    while (run.phase === 'playing' && attempts < 300) {
      attempts++;
      const tool = ['brush', 'chisel', 'mark'][Math.floor(rng() * 3)];
      act(run, tool, Math.floor(rng() * level.w), Math.floor(rng() * level.h));
    }
    if (run.phase === 'won') wins++;
  }
  check(`D${level.id}: random bot wins 0/500`, wins === 0, `wins=${wins}`);
}

// One-strategy bots: same tool, row-major sweep, no deduction.
function oneStrategy(level, tool) {
  const run = startRun(level.id);
  let guard = 0;
  while (run.phase === 'playing' && guard++ < 400) {
    let acted = false;
    for (let y = 0; y < level.h && !acted; y++) {
      for (let x = 0; x < level.w; x++) {
        const c = cellAt(run, x, y);
        const target = tool === 'mark'
          ? !c.marked && c.state !== 'revealed'
          : (c.state === 'covered' || (tool === 'chisel' && c.state === 'brushed')) && !c.marked;
        if (target) { act(run, tool, x, y); acted = true; break; }
      }
    }
    if (!acted) break; // nothing legal left for this strategy
  }
  return run;
}
for (const level of LEVELS) {
  const brush = oneStrategy(level, 'brush');
  check(`D${level.id}: always-brush bot fails (earth never cleared)`,
    brush.phase !== 'won', `phase=${brush.phase} turns=${brush.turn}`);
  const chisel = oneStrategy(level, 'chisel');
  check(`D${level.id}: always-chisel bot fails (bone cracked twice)`,
    chisel.phase === 'lost' && chisel.loseReason === 'cracks',
    `phase=${chisel.phase} cracks=${chisel.cracks}`);
  const pin = oneStrategy(level, 'mark');
  check(`D${level.id}: always-pin bot fails (no pit opened)`,
    pin.phase !== 'won' && pin.turn === 0, `phase=${pin.phase}`);
}

// Deduction bot: clears at par, uncracked, public inputs only.
for (const level of LEVELS) {
  const { actions, run } = solveDig(level);
  check(`D${level.id}: deduction bot clears at par ${level.par}, uncracked`,
    run.phase === 'won' && run.turn === level.par && run.cracks === 0,
    `phase=${run.phase} turn=${run.turn} cracks=${run.cracks}`);
  const replay = startRun(level.id);
  let allOk = true;
  for (const a of actions) { if (!act(replay, a.tool, a.x, a.y).ok) allOk = false; }
  check(`D${level.id}: bot actions replay through public inputs to a win`,
    allOk && replay.phase === 'won');
  const brushes = actions.filter((a) => a.tool === 'brush').length;
  const chisels = actions.filter((a) => a.tool === 'chisel').length;
  const pins = actions.filter((a) => a.tool === 'mark').length;
  console.log(`    D${level.id} ${level.name}: ${brushes} brush, ${chisels} chisel, ${pins} pins, ${run.turn} turns (budget ${level.budget})`);
  check(`D${level.id}: bot mixes tools (real decisions, not one input)`,
    brushes > 0 && chisels > 0 && pins === level.fossil.length - level.amber.length);
}

// M4 ablation gates: ignoring a depth system fails the digs it gates.
for (const level of LEVELS) {
  if (level.amber.length) {
    const blind = solveDig(level, { amber: false }).run;
    check(`D${level.id}: amber-blind bot fails (amber never lifted)`,
      blind.phase !== 'won', `phase=${blind.phase} turn=${blind.turn}`);
  }
  if (level.caveIn) {
    const blind = solveDig(level, { strut: false }).run;
    check(`D${level.id}: cave-in-blind bot fails (row keeps slumping)`,
      blind.phase !== 'won', `phase=${blind.phase} turn=${blind.turn}`);
  }
  if (level.tools) {
    const blind = solveDig(level, { probeAll: true }).run;
    check(`D${level.id}: economy-blind probe-all bot fails (light/tools starve)`,
      blind.phase !== 'won', `phase=${blind.phase} turn=${blind.turn}`);
    const { actions } = solveDig(level);
    const b = actions.filter((a) => a.tool === 'brush').length;
    const c = actions.filter((a) => a.tool === 'chisel').length;
    check(`D${level.id}: par route fits tool caps (brush ${b}/${level.tools.brush}, bits ${c}/${level.tools.chisel})`,
      b <= level.tools.brush && c <= level.tools.chisel);
  }
}

console.log(`bot: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
