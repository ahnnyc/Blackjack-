// Start over always starts a fresh game, even owing the juice man (Mike, 2026-12-13: "when I start over from the game from
// the settings or from the record, just let me start over the game from scratch"). He owed the juice man, was told to pay
// him back first, and couldn't start over. A Shark who owes the juice man $112,000 and the casino $50,000, owns a thing and
// has eye candy taps Start over on the Record page, confirms, and gets a new game: $3,000, nothing owed, nothing owned,
// Guppy at 0%. Cancel first keeps everything. Usage: node tools/start-over-test.js   (reads tools/game.html)
const { chromium } = require('playwright'); const fs = require('fs'); const dir = __dirname;
const url = require('./page')('so-page.html', { hook: 'window.__bj = { get S(){ return S; }, hideSheets, render, applyMotion, openStuff, prestige, rankNo };' });
const out = {}, fails = []; const check = (n, ok, got) => { out[n] = got; if (!ok) fails.push(n); };
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await ctx.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
  const p = await ctx.newPage(), errs = []; p.on('pageerror', e => errs.push(e.stack || e.message));
  await p.goto(url); await p.waitForTimeout(1500); if (await p.isVisible('#bankStart')) await p.click('#bankStart'); await p.waitForTimeout(400);
  const setUp = () => p.evaluate(() => { const S = __bj.S; __bj.hideSheets(); S.settings.rules.motion = false; __bj.applyMotion(); S.fenceLast = 1e9;
    S.presHigh = 0; S.playPres = 100000; S.level = 4; S.gifted = 4; S.bankroll = 3000; S.shark = 112000; S.sharkNext = 999; S.card = 50000;
    S.line = { id:'testline', name:'a bigger casino marker', limit:1000000, rate:0.03 };
    S.stash = [{ id:'x1', oid:'suit', item:'a vintage Hermès scarf', paid:506, t:Date.now(), game:S.session }]; S.people = { candy: true }; __bj.render(); });
  const state = () => p.evaluate(() => { const S = __bj.S; return { chips: S.bankroll, juice: S.shark, casino: S.card, stuff: S.stash.length, people: Object.keys(S.people || {}).length,
    rank: document.getElementById('levelBtn').textContent, pct: document.getElementById('rbN').textContent, game: S.session }; });
  const tapStartOver = async () => { await p.evaluate(() => __bj.openStuff()); await p.waitForTimeout(300);
    await p.locator('#newBankBtn').scrollIntoViewIfNeeded(); await p.click('#newBankBtn'); await p.waitForTimeout(400); };
  await setUp(); const before = await state(); out.before = before;
  // Start over opens its own confirmation, not the juice man's "pay him back first"
  await tapStartOver();
  const sheet = await p.evaluate(() => ({ shown: !document.getElementById('bankSheet').hidden, h: document.getElementById('bankH').textContent, btn: document.getElementById('bankStart').textContent,
    juice: [...document.querySelectorAll('.sheet:not([hidden])')].some(s => /Pay him back first/.test(s.innerText)) }));
  check('confirmShown', sheet.shown && sheet.h === 'Start over?' && sheet.btn === 'Start over with $3,000' && !sheet.juice, sheet);
  // Cancel keeps the game exactly as it was
  await p.click('#bankCancel'); await p.waitForTimeout(300);
  const kept = await state(); check('cancelKeeps', JSON.stringify(kept) === JSON.stringify(before), kept);
  // confirm: a brand new game
  await tapStartOver(); if (await p.isVisible('#bankStart')) await p.click('#bankStart'); await p.waitForTimeout(500);
  if (await p.isVisible('#bankStart')) { await p.click('#bankStart'); await p.waitForTimeout(500); }   // the opening message of the new game
  await p.evaluate(() => { __bj.hideSheets(); __bj.render(); }); await p.waitForTimeout(300);
  const fresh = await state(); out.fresh = fresh;
  check('freshGame', fresh.chips === 3000 && fresh.juice === 0 && fresh.casino === 0 && fresh.stuff === 0 && fresh.people === 0 && fresh.game === before.game + 1, fresh);
  check('freshRank', fresh.rank === 'Guppy' && fresh.pct === '0 / 1,000 prestige', fresh);
  out.errors = errs; out.fails = fails; console.log(JSON.stringify(out, null, 1)); await b.close(); fs.unlinkSync(dir + '/so-page.html');
  process.exit(fails.length || errs.length ? 1 : 0);
})();
