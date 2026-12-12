// The Amber Dig v0.3.0 — headless render check: menu over the live
// dig site, screens, settings toggles, a full deduction-bot
// playthrough of dig 1 through the public hooks at par, denials,
// keyboard play, pause/restart, crack fail + retry, deep links,
// accessibility toggles, zero console errors.
// Run: node tests/render-check.js
import { launchGame, makeChecker } from './browser-harness.js';
import { LEVELS, solveDig } from '../physics.js';

const { check, summary } = makeChecker('render-check');
const game = await launchGame({ width: 1280, height: 720 });
const { page } = game;
const info = () => page.evaluate(() => window.__amberdig.info());

try {
  await game.goto();
  let inf = await info();
  check('menu screen over live dig site', inf.screen === 'menu', JSON.stringify(inf));
  check('version is 0.3.0', inf.version === '0.3.0');
  const menuText = await page.locator('#screen-menu').innerText();
  check('menu title is THE AMBER DIG', /AMBER/.test(menuText) && /DIG/.test(menuText));
  check('no engine or version text on the menu', !/three\.js|0\.2\.0/i.test(menuText));
  check('12 dig cards', await page.locator('.dig-card').count() === 12);
  check('primary action is Take up the brush',
    /Take up the brush/.test(await page.locator('#btn-play').innerText()));
  check('later digs sealed before unlock',
    await page.locator('.dig-card:disabled').count() === 11);

  // How / settings screens + toggles.
  await page.click('#btn-how');
  await page.waitForTimeout(350);
  check('how-to overlay opens', await page.locator('#screen-how.open').count() === 1);
  const howText = await page.locator('#screen-how').innerText();
  check('how-to teaches brush/chisel/pin + win condition',
    /Brush/.test(howText) && /Chisel/.test(howText) && /Pin/.test(howText) &&
    /pinning every fossil/.test(howText));
  await page.click('#btn-how-back');
  await page.waitForTimeout(300);
  await page.click('#btn-settings');
  await page.waitForTimeout(350);
  check('settings overlay opens', await page.locator('#screen-settings.open').count() === 1);
  await page.check('#set-text');
  await page.check('#set-contrast');
  check('large-text + contrast toggles apply',
    await page.evaluate(() =>
      document.body.classList.contains('large-text') &&
      document.body.classList.contains('contrast')));
  await page.uncheck('#set-text');
  await page.uncheck('#set-contrast');
  check('shake/flash/music toggles present and on',
    await page.evaluate(() =>
      ['set-shake', 'set-flash', 'set-music'].every((id) => document.getElementById(id).checked)));
  await page.click('#btn-settings-back');
  await page.waitForTimeout(300);

  // Start dig 1.
  await page.click('#btn-play');
  await page.waitForTimeout(700);
  inf = await info();
  check('play starts dig 1', inf.screen === 'playing' && inf.levelId === 1 && inf.turn === 0);
  check('HUD + field notes + tool tray visible',
    await page.evaluate(() =>
      !document.getElementById('hud').classList.contains('hidden') &&
      !document.getElementById('notes').classList.contains('hidden') &&
      !document.getElementById('tray').classList.contains('hidden')));
  const notesText = await page.locator('#notes').innerText();
  check('field notes name the trilobite + bone count',
    /trilobite/.test(notesText) && /Bone cells/.test(notesText));
  check('locked depth chips shown as ? slots',
    /\? Bits/.test(notesText) && /\? Amber/.test(notesText) && /\? Struts/.test(notesText));
  await page.click('#chip-amber');
  await page.waitForTimeout(250);
  check('locked chip names its system (no dead button)',
    /Amber inclusions/.test(await page.locator('#toast-text').innerText()));

  // M3 HUD: bone/cracks readout + dawn light + music floor.
  check('HUD bone/cracks readout present',
    /Bone 0\/\d+ · ✕ 0\/2/.test(await page.locator('#hud-bone').innerText()));
  check('dig starts at dawn, music at floor',
    inf.lightFrac === 0 && inf.musicIntensity <= 0.3, JSON.stringify(inf));

  // Denial: re-brush a seed clue — named, free.
  const seed = LEVELS[0].seeds[0];
  const denied = await page.evaluate(
    ([x, y]) => window.__amberdig.act('brush', x, y), [seed.x, seed.y]);
  check('re-brush denial names reason, costs no turn',
    denied.ok === false && /Already brushed/.test(denied.reason) && denied.turn === 0);

  // Tool selection via tray + keyboard.
  await page.click('[data-tool="chisel"]');
  check('tray selects chisel', (await info()).tool === 'chisel');
  await page.keyboard.press('3');
  check('key 3 selects pin', (await info()).tool === 'mark');
  await page.keyboard.press('1');
  check('key 1 selects brush', (await info()).tool === 'brush');

  // Keyboard cursor + Enter works a block.
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowDown');
  inf = await info();
  check('arrow keys move the survey ring', inf.cursor.x === 1 && inf.cursor.y === 1);
  const before = inf.turn;
  await page.keyboard.press('Enter');
  await page.waitForTimeout(300);
  inf = await info();
  check('Enter brushes the ringed block (1 turn)', inf.turn === before + 1);
  const cs = await page.evaluate(() => window.__amberdig.cellState(1, 1));
  check('brushed block shows its clue', cs.state === 'brushed' && typeof cs.clue === 'number');

  // Pin-click regression (live M1 playtest defect): a tall pin pole/flag
  // visually overlaps the cell behind it; clicking the flag must act on
  // the pinned cell (named denial), never on the cell behind it — (2,2)
  // is covered earth, the cell behind it (2,1) is fossil, so a miss
  // here would crack the skeleton.
  const pinCell = { x: 2, y: 2 };
  const pinRes = await page.evaluate(([x, y]) => window.__amberdig.act('mark', x, y), [pinCell.x, pinCell.y]);
  check('pin a covered cell is free', pinRes.ok === true && pinRes.turn === 1);
  await page.waitForTimeout(600); // pin drop tween settles
  const snap = () => page.evaluate(() => {
    const h = window.__amberdig; const s = {};
    for (let y = 0; y < 5; y++) for (let x = 0; x < 6; x++) s[x + ',' + y] = h.cellState(x, y);
    return s;
  });
  const boardBefore = await snap();
  await page.click('[data-tool="chisel"]');
  const flagAt = await page.evaluate(([x, y]) => {
    const CELL = 1.42;
    const wx = (x - 2.5) * CELL + 0.49; // flag centroid x
    const wz = (y - 2) * CELL - 0.32;
    return window.__amberdig.project(wx, 1.14, wz);
  }, [pinCell.x, pinCell.y]);
  await page.mouse.click(flagAt.x, flagAt.y);
  await page.waitForTimeout(300);
  inf = await info();
  const boardAfter = await snap();
  check('clicking the pin flag with chisel is denied: no turn, no crack, board unchanged',
    inf.turn === 1 && inf.cracks === 0 &&
    JSON.stringify(boardBefore) === JSON.stringify(boardAfter),
    JSON.stringify({ turn: inf.turn, cracks: inf.cracks }));
  check('pin-click denial names the pin',
    /pin stands there/i.test(await page.locator('#toast-text').innerText()));
  check('denial toast is showing before restart', (await info()).toastShown === true);

  // Restart, then full deduction playthrough at par via public hooks.
  await page.keyboard.press('r');
  await page.waitForTimeout(400);
  inf = await info();
  check('R restarts the dig', inf.turn === 0 && inf.phase === 'playing');
  check('restart clears the stale toast (M2 cosmetic)', inf.toastShown === false);
  // Ring lowers over an open pit (M2 cosmetic): chisel a seed-clue earth
  // cell open, park the ring on it, compare heights.
  const ringCheck = await page.evaluate(([x, y]) => {
    const h = window.__amberdig;
    const coveredY = h.info().ringY;
    h.act('chisel', x, y);
    return { coveredY, pitY: h.info().ringY, state: h.cellState(x, y).state };
  }, [seed.x, seed.y]);
  check('survey ring lowers over an opened pit',
    ringCheck.state === 'revealed' && ringCheck.pitY < ringCheck.coveredY - 0.5,
    JSON.stringify(ringCheck));
  await page.keyboard.press('r');
  await page.waitForTimeout(400);
  const { actions } = solveDig(LEVELS[0]);
  const result = await page.evaluate((acts) => {
    const h = window.__amberdig;
    let allOk = true;
    for (const a of acts) { if (!h.act(a.tool, a.x, a.y).ok) allOk = false; }
    return { allOk, ...h.info() };
  }, actions);
  check('deduction playthrough clears dig 1 at par 12, uncracked',
    result.allOk && result.phase === 'won' && result.turn === 12 && result.cracks === 0,
    JSON.stringify(result));
  await page.waitForTimeout(2800);
  inf = await info();
  check('complete screen shows', inf.screen === 'complete');
  check('music lifted and earth cleared by the win',
    result.clearedFrac === 1 && result.musicIntensity > 0.9, JSON.stringify(result));
  check('complete rank is S',
    (await page.locator('#complete-rank').innerText()).trim() === 'S');
  check('best saved and dig 2 unlocked', inf.unlocked >= 2 &&
    await page.evaluate(() => !!localStorage.getItem('amber-dig-best')));

  // Next dig, crack twice -> game over -> retry.
  await page.click('#btn-next');
  await page.waitForTimeout(700);
  inf = await info();
  check('next dig is dig 2', inf.levelId === 2 && inf.screen === 'playing');
  const fossils = LEVELS[1].fossil;
  await page.evaluate(([a, b]) => {
    const h = window.__amberdig;
    h.act('chisel', a.x, a.y);
    h.act('chisel', b.x, b.y);
  }, [fossils[0], fossils[1]]);
  await page.waitForTimeout(2800);
  inf = await info();
  check('two cracks end the dig on the game-over screen',
    inf.screen === 'gameover' && inf.cracks === 2, JSON.stringify(inf));
  check('game-over names the ruined bone',
    /ruined/.test(await page.locator('#gameover-title').innerText()));
  await page.click('#btn-retry');
  await page.waitForTimeout(600);
  inf = await info();
  check('retry digs it fresh', inf.screen === 'playing' && inf.turn === 0 && inf.cracks === 0);

  // Pause / resume.
  await page.keyboard.press('Escape');
  await page.waitForTimeout(350);
  check('pause overlay opens', (await info()).screen === 'pause');
  await page.click('#btn-resume');
  await page.waitForTimeout(350);
  check('resume returns to play', (await info()).screen === 'playing');

  // Deep link to dig 3.
  await game.goto('?dig=3&unlock=1');
  await page.waitForTimeout(600);
  inf = await info();
  check('deep link ?dig=3 starts dig 3 unlocked',
    inf.levelId === 3 && inf.screen === 'playing' && inf.unlocked === LEVELS.length);
  check('dig 3 budget/par in HUD state', inf.budget === 21 && inf.par === 18);

  check('zero console/page errors', game.errors.length === 0, game.errors.join(' | '));
} finally {
  await game.close();
}
process.exit(summary() > 0 ? 1 : 0);
