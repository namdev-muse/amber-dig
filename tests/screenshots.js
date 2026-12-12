// The Amber Dig v0.5.0 — capture the README / scorecard evidence set
// into docs/screenshots/: menu, active play at three sizes, dig 2
// chisel risk, dig 3, complete, game-over, and a brush motion pair.
// Run: node tests/screenshots.js
import path from 'node:path';
import { launchGame, makeChecker, GAME_DIR } from './browser-harness.js';
import { LEVELS, solveDig } from '../physics.js';

const OUT = path.join(GAME_DIR, 'docs', 'screenshots');
const { check, summary } = makeChecker('screenshots');
const taken = [];
async function snap(game, name) {
  const ok = await game.shot(path.join(OUT, name));
  check(`captured ${name}`, ok);
  if (ok) taken.push(name);
}

{
  const game = await launchGame({ width: 1280, height: 720 });
  const { page } = game;
  try {
    await game.goto();
    await page.waitForTimeout(1800);
    await snap(game, 'menu-1280x720.png');
    await page.click('#btn-play');
    await page.waitForTimeout(800);
    // Mid-deduction state: replay the first half of the bot route.
    const { actions } = solveDig(LEVELS[0]);
    const half = actions.slice(0, Math.floor(actions.length * 0.55));
    await page.evaluate((acts) => {
      const h = window.__amberdig;
      for (const a of acts) h.act(a.tool, a.x, a.y);
    }, half);
    await page.waitForTimeout(2200);
    await snap(game, 'gameplay-1280x720.png');
    // Motion pair: brush anticipation -> clue pop.
    await page.evaluate(() => window.__amberdig.act('brush', 0, 3));
    await page.waitForTimeout(160);
    await snap(game, 'motion-a-brush-1280x720.png');
    await page.waitForTimeout(650);
    await snap(game, 'motion-b-clue-1280x720.png');
    // Finish the dig for the complete screen.
    await page.evaluate((acts) => {
      const h = window.__amberdig;
      for (const a of acts) h.act(a.tool, a.x, a.y);
    }, actions.slice(half.length));
    await page.waitForTimeout(3000);
    await snap(game, 'complete-1280x720.png');

    // Dig 2: chisel risk — one crack showing.
    await game.goto('?dig=2&unlock=1');
    await page.waitForTimeout(700);
    const acts2 = solveDig(LEVELS[1]).actions.slice(0, 9);
    await page.evaluate((acts) => {
      const h = window.__amberdig;
      for (const a of acts) h.act(a.tool, a.x, a.y);
    }, acts2);
    await page.waitForTimeout(2200);
    await snap(game, 'dig2-chisel-1280x720.png');

    // Dig 3: the big ammonite, mid-dig.
    await game.goto('?dig=3&unlock=1');
    await page.waitForTimeout(700);
    const acts3 = solveDig(LEVELS[2]).actions.slice(0, 12);
    await page.evaluate((acts) => {
      const h = window.__amberdig;
      for (const a of acts) h.act(a.tool, a.x, a.y);
    }, acts3);
    await page.waitForTimeout(2200);
    await snap(game, 'dig3-ammonite-1280x720.png');

    // Dig 12: the mammoth, late-game mid-dig.
    await game.goto('?dig=12&unlock=1');
    await page.waitForTimeout(700);
    const acts12 = solveDig(LEVELS[11]).actions.slice(0, 34);
    await page.evaluate((acts) => {
      const h = window.__amberdig;
      for (const a of acts) h.act(a.tool, a.x, a.y);
    }, acts12);
    await page.waitForTimeout(3000);
    await snap(game, 'dig12-mammoth-1280x720.png');

    // Dig 6: cave-in row dressing (pennants, crack marks, amber).
    await game.goto('?dig=6&unlock=1');
    await page.waitForTimeout(700);
    const acts6 = solveDig(LEVELS[5]).actions.slice(0, 14);
    await page.evaluate((acts) => {
      const h = window.__amberdig;
      for (const a of acts) h.act(a.tool, a.x, a.y);
    }, acts6);
    await page.waitForTimeout(3000);
    await snap(game, 'dig6-cavein-1280x720.png');

    // Dig 4: first amber inclusion glinting in the earth.
    await game.goto('?dig=4&unlock=1');
    await page.waitForTimeout(1600);
    await snap(game, 'dig4-amber-1280x720.png');

    // Game over: two cracks.
    await game.goto('?dig=1&unlock=1');
    await page.waitForTimeout(700);
    const fossils = LEVELS[0].fossil;
    await page.evaluate(([a, b]) => {
      const h = window.__amberdig;
      h.act('chisel', a.x, a.y);
      h.act('chisel', b.x, b.y);
    }, [fossils[0], fossils[1]]);
    await page.waitForTimeout(3000);
    await snap(game, 'gameover-1280x720.png');
    check('zero console/page errors (1280x720 set)', game.errors.length === 0,
      game.errors.join(' | '));
  } finally {
    await game.close();
  }
}

for (const [w, h, label] of [[2560, 1080, '2560x1080'], [1080, 2340, '1080x2340']]) {
  const game = await launchGame({ width: w, height: h });
  try {
    await game.goto('?dig=2&unlock=1');
    await game.page.waitForTimeout(700);
    const acts = solveDig(LEVELS[1]).actions.slice(0, 9);
    await game.page.evaluate((a) => {
      const h = window.__amberdig;
      for (const act of a) h.act(act.tool, act.x, act.y);
    }, acts);
    await game.page.waitForTimeout(2200);
    await snap(game, `gameplay-${label}.png`);
    check(`zero console/page errors (${label})`, game.errors.length === 0,
      game.errors.join(' | '));
  } finally {
    await game.close();
  }
}

console.log('screenshots taken: ' + taken.join(', '));
process.exit(summary() > 0 ? 1 : 0);
