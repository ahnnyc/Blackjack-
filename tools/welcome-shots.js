// Takes the 7 screenshots on the listing page (welcome/shots/*.webp) from the real game, on a 390x844 phone screen at 2x:
// game states are set through the game's own code (rank, chips, table, the next cards in the shoe), then the screen is captured.
// Run:  node tools/welcome-shots.js   (needs python3 with Pillow for the webp files), then node tools/welcome-share.js.
// Added 2026-12-20 with the listing page. Animated moments (the sparkle, the fireworks) are caught at a fixed time; look at
// the pictures before keeping them.
const { chromium } = require('playwright');
const os = require('os'), path = require('path'), fs = require('fs');
const out = fs.mkdtempSync(path.join(os.tmpdir(), 'vw-shots-')) + '/';
const DPR = 2;
const HOOK = "window.__bj = { get S(){ return S; }, hideSheets, render, openTables, openCashier, moveTo, checkLevel, fenceOffer, OFFERS, deal, saveLocal, giveRankLine, brokeAfterHand, applyMotion, pumpSheets, get history(){ return history; } };\n";
const url = require('./page')('scene-page.html', { hook: HOOK, cover: true });
const only = process.argv[2];
async function fresh(b, setup) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: DPR, isMobile: true, hasTouch: true });
  const p = await ctx.newPage(); p.on('pageerror', e => console.log('ERR', e.message));
  await p.goto(url); await p.waitForTimeout(1800);
  if (await p.isVisible('#bankStart')) await p.click('#bankStart'); await p.waitForTimeout(600);
  await p.evaluate(setup);
  await p.waitForTimeout(700);
  return { p, ctx };
}
const base = (table, gifted, pres, bank) => `(() => { const S = __bj.S; S.fenceLast = 1e9; S.gifted = ${gifted}; S.level = ${gifted}; S.playPres = ${pres}; S.presHigh = 0; S.bankroll = ${bank};
  __bj.hideSheets(); __bj.moveTo(${table}, true); __bj.hideSheets(); __bj.render(); })()`;
const quiet = "__bj.S.settings.rules.talk = 0;";
const shoe = cards => `(() => { const S = __bj.S; S.shoe = ${JSON.stringify(cards)}.concat(Array.from({length:200},(_, i)=>(i*7)%52)); S.pos = 0; S.shoeDecks = S.settings.decks; })()`;
async function bet(p, chips) { for (const c of chips) { await p.click(`#chips .chip >> text="${c}"`).catch(e => console.log('chip', c)); await p.waitForTimeout(250); } await p.waitForTimeout(1300); }
const btns = p => p.$$eval('#actions button:not([disabled]):not(.nobet)', bs => bs.map(x => x.textContent));
const scenes = {
  async hand(b) {   // 4-deck table: 11 against a 6
    const { p, ctx } = await fresh(b, base(1, 3, 17850, 14650));
    await p.evaluate(quiet); await p.evaluate(shoe([5, 18, 4+13, 9+26]));
    await bet(p, ['500', '1K', '1K']);
    await p.click('#actions .betrow button:first-child'); await p.waitForTimeout(3200);
    console.log(await btns(p));
    await p.screenshot({ path: out + 'hand.png' }); await ctx.close();
  },
  async win(b) {   // 1-deck table: blackjack
    const { p, ctx } = await fresh(b, base(3, 5, 412400, 236000));
    await p.evaluate(quiet); await p.evaluate(shoe([0+39, 8+13, 12+26, 6]));
    await bet(p, ['25K', '25K']);
    await p.click('#actions .betrow button:first-child');
    await p.waitForTimeout(3600); await p.screenshot({ path: out + 'win.png' });   // the sparkle on the cards
    await ctx.close();
  },
  async advice(b) {   // 6-deck table, hitting hard 16 against a 6
    const { p, ctx } = await fresh(b, base(0, 1, 2300, 1640));
    await p.evaluate(quiet); await p.evaluate(shoe([9, 5+13, 5+26, 9+39, 3]));
    await bet(p, ['25', '25']);
    await p.click('#actions .betrow button:first-child'); await p.waitForTimeout(3000);
    await p.click('#actions button:text-is("Hit")'); await p.waitForTimeout(1200);
    await p.screenshot({ path: out + 'advice.png' }); await ctx.close();
  },
  async rankup(b) {   // reaching Whale
    const { p, ctx } = await fresh(b, base(3, 4, 249000, 318000));
    await p.evaluate(quiet);
    await p.evaluate(() => { const S = __bj.S; S.playPres = 251200; __bj.checkLevel(); __bj.render(); });
    await p.waitForTimeout(5300); await p.screenshot({ path: out + 'rank.png' });   // the last of the fireworks, clear of the words
    await ctx.close();
  },
  async offer(b) {
    const { p, ctx } = await fresh(b, base(2, 4, 61200, 92000));
    await p.evaluate(quiet);
    await p.evaluate(() => { __bj.S.settings.rules.fence = true; __bj.fenceOffer(__bj.OFFERS.find(o => o.id === 'h45'), true); });
    await p.waitForTimeout(1500);
    await p.screenshot({ path: out + 'offer.png' }); await ctx.close();
  },
  async parents(b) {
    const { p, ctx } = await fresh(b, base(0, 1, 2900, 12));
    await p.evaluate(quiet);
    await p.evaluate(() => { const S = __bj.S; S.line = null; S.card = 0; __bj.giveRankLine(1); S.card = 10000; __bj.hideSheets(); __bj.render(); __bj.brokeAfterHand(); __bj.pumpSheets(0);   /* out of chips and credit: the choices (2026-12-25) */ });
    await p.waitForTimeout(1500);
    await p.screenshot({ path: out + 'parents.png' }); await ctx.close();
  },
  async tables(b) {
    const { p, ctx } = await fresh(b, base(2, 4, 61200, 92000));
    await p.evaluate(() => __bj.openTables()); await p.waitForTimeout(900);
    await p.screenshot({ path: out + 'tables.png' }); await ctx.close();
  },
};
const NAMES = { win: '1-blackjack', hand: '2-table', advice: '3-best-move', offer: '4-vegas-offer', rankup: '5-new-level', tables: '6-tables', parents: '7-out-of-chips' };
const FILE = { win: 'win', hand: 'hand', advice: 'advice', offer: 'offer', rankup: 'rank', tables: 'tables', parents: 'parents' };
(async () => { const b = await chromium.launch();
  for (const [k, f] of Object.entries(scenes)) if (!only || only === k) { await f(b); console.log('captured', k); }
  await b.close();
  const dest = path.join(__dirname, '..', 'welcome', 'shots');
  const pairs = Object.keys(NAMES).filter(k => !only || only === k).map(k => [out + FILE[k] + '.png', path.join(dest, NAMES[k] + '.webp')]);
  require('child_process').execFileSync('python3', ['-c', 'import sys,json\nfrom PIL import Image\nfor a,b in json.loads(sys.argv[1]): Image.open(a).convert("RGB").save(b,"WEBP",quality=80,method=6)', JSON.stringify(pairs)]);
  console.log('written to welcome/shots/');
})();
