// A bill between hands that takes your last chips still brings the juice man (Mike, 2026-12-03: "I lost everything, but it
// didn't give me the message that the juice man killed me"). Bills (meals, the room, fees, the casino cashing a marker) run
// after the after-hand broke check, so they used to leave you at $0 with nothing on screen. Usage: node tools/broke-bill-test.js
const { chromium } = require('playwright'); const fs = require('fs'); const dir = __dirname;
const HOOK = "window.__bj = { get S(){ return S; }, hideSheets, render, applyMotion, handsThisGame, stayBill, queueSheet, livingL, roomPrice, saveLocal, sharkCut, levelOf, prestige };\n";
fs.writeFileSync(dir + '/bb-page.html', '<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1"><style>[hidden]{display:none!important}body{margin:0}</style></head><body>' +
  fs.readFileSync(dir + '/game.html', 'utf8').replace('/* ---------- boot ---------- */', HOOK + '/* ---------- boot ---------- */') + '</body></html>');
(async () => {
  const b = await chromium.launch(); const fails = [], out = {}, errs = [];
  const check = (n, ok, got) => { out[n] = got; if (!ok) fails.push(n); };
  const fresh = async st => {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 } }); await ctx.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
    const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message));
    await p.goto('file://' + dir + '/bb-page.html'); await p.waitForTimeout(1000);
    if (await p.isVisible('#bankStart')) await p.click('#bankStart'); await p.waitForTimeout(300);
    await p.evaluate(st => { const S = __bj.S; S.settings.rules.motion = false; __bj.applyMotion(); S.settings.rules.fence = false; S.settings.rules.talk = false; S.settings.rules.stay = true;
      Object.assign(S, { playPres: 6000, sharkNext: __bj.handsThisGame() + 4, stash: [] }, st); S.level = __bj.levelOf(__bj.prestige()); __bj.hideSheets(); __bj.render(); __bj.hideSheets(); }, st);
    await p.waitForTimeout(800); await p.evaluate(() => __bj.hideSheets()); await p.waitForTimeout(400);
    return p;
  };
  const seen = p => p.evaluate(() => [...document.querySelectorAll('.sheet')].filter(x => !x.hidden).map(x => x.innerText.replace(/\s+/g, ' ').trim()).join(' || '));
  const until = async (p, re, ms = 5000) => { for (let t = 0; t < ms; t += 200){ if (re.test(await seen(p))) return true; await p.waitForTimeout(200); } return false; };
  // the end-of-day room bill, with exactly your chips left to pay it
  const roomBill = p => p.evaluate(() => { const S = __bj.S, L = __bj.livingL(); S.bankroll = __bj.roomPrice(L); __bj.render(); __bj.queueSheet(() => __bj.stayBill(3, 1)); return S.bankroll; });
  const okThen = async (p, ms = 1500) => { await until(p, /End of day/); const bill = await seen(p); await p.click('#fenceSheet:not([hidden]) button:has-text("OK")'); await p.waitForTimeout(ms); return bill; };

  // 1. cut off by the juice man: the bill takes the last chips and the game ends with his message
  let p = await fresh({ shark: 1000, sharkRescues: 2 });
  const due = await roomBill(p); const bill = await okThen(p, 2500);
  check('billTookAll', due > 0 && /taken from your chips/.test(bill), [due, bill]);
  await until(p, /You couldn’t pay/);
  check('cutOffDies', await p.evaluate(() => !!__bj.S.dead) && /You couldn’t pay the juice man/.test(await seen(p)), await seen(p));
  await p.close();
  // 2. owes him, not cut off yet: he offers the bridge loan
  p = await fresh({ shark: 1000, sharkRescues: 0 });
  await roomBill(p); await okThen(p); await until(p, /A bridge loan/);
  check('bridgeOffered', /A bridge loan/.test(await seen(p)), await seen(p));
  await p.close();
  // 3. owes nobody: the out-of-chips choices, once (closing them doesn't bring them back)
  p = await fresh({ shark: 0 });
  await roomBill(p); await okThen(p); await until(p, /Out of chips/);
  const broke = await seen(p);
  check('outOfChips', /Out of chips/.test(broke), broke);
  await p.evaluate(() => __bj.hideSheets()); await p.waitForTimeout(1200);
  check('noNag', (await seen(p)) === '', await seen(p));
  await p.close();
  // 4. cut off, with something too cheap to cover his cut: the ending says what he took first
  p = await fresh({ shark: 1000, sharkRescues: 2, stash: [{ id:'s1', oid:'shirt', item:'a silk shirt', art:'👔', paid:40 }] });
  await roomBill(p); await okThen(p, 2500); await until(p, /You couldn’t pay/);
  const dead = await seen(p);
  check('tookThenDied', await p.evaluate(() => !!__bj.S.dead) && /He took a silk shirt first \(\$10 to him\), but it wasn’t enough\./.test(dead), dead);
  await p.close();
  // 5. a game saved at $0 with no message: opening it brings the juice man after the welcome
  p = await fresh({ shark: 1000, sharkRescues: 0 });
  await p.evaluate(() => { const S = __bj.S; S.bankroll = 0; S.updatedAt = Date.now(); __bj.saveLocal(); });
  await p.waitForTimeout(300); await p.reload(); await p.waitForTimeout(2500);
  const first = await seen(p);
  for (let k = 0; k < 4 && !/A bridge loan/.test(await seen(p)); k++){ const bt = await p.$('.sheet:not([hidden]) .row button:last-child, .sheet:not([hidden]) [data-close]'); if (bt) await bt.click(); else break; await p.waitForTimeout(1200); }
  check('stuckSaveGetsHim', /A bridge loan/.test(await seen(p)), [first, await seen(p)]);
  await p.close();
  check('noErrors', !errs.length, errs);
  console.log(JSON.stringify(out, null, 1)); console.log(fails.length ? 'FAIL ' + fails.join(', ') : 'ALL OK');
  await b.close(); fs.unlinkSync(dir + '/bb-page.html'); process.exit(fails.length ? 1 : 0);
})();
