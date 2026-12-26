// The new offers (Mike, 2026-12-23): a Guppy gets the Las Vegas ones, with no brand names; from Minnow on, the high life (2026-12-24, in place of the wishes) and none of
// the Las Vegas ones; the old shows, treats and tips never come. Every card's buttons fit a 320 x 568 screen, and one can be bought.
// Usage: node tools/new-offers-test.js
const { chromium } = require('playwright');
const url = require('./page')('no-page.html', { hook: 'window.__bj = { get S(){ return S; }, OFFERS, LEVELS, availableOffers, fenceOffer, hideSheets, render, checkLevel, prestige, catOf, dealerUpsell };' });
(async () => {
  const b = await chromium.launch(), fails = [], out = {}; const check = (n, ok, got) => { out[n] = got; if (!ok) fails.push(n); };
  const p = await (await b.newContext({ viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true })).newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message)); await p.route(/fonts/, r => r.abort()); await p.goto(url); await p.waitForTimeout(900);
  // a tenth of your chips: $300 covers 9 things and $500 covers 18, where it was 1 and 4 (Mike, 2026-12-25: "Write more offers under $50 for new players")
  const few = await p.evaluate(() => { const S = __bj.S; S.presHigh = 0; S.playPres = 0; return [300, 500].map(c => { S.bankroll = c; return __bj.availableOffers().length; }); });
  check('cheapOnesForFewChips', few[0] === 10 && few[1] === 18, few);
  const pools = await p.evaluate(() => __bj.LEVELS.map((l, i) => { __bj.hideSheets(); const S = __bj.S; S.settings.rules.motion = false; S.fenceLast = 1e9; S.presHigh = 0; S.playPres = l.at; S.bankroll = 4e6; __bj.checkLevel(); __bj.hideSheets();
    const ids = new Set(); for (let c = 150; c <= 4e6; c *= 1.5){ S.bankroll = c; __bj.availableOffers().filter(x => x.o.kind === 'treat' || x.o.tip).forEach(x => ids.add(x.o.id)); }   // over every size of bankroll: nothing under 1% of your chips comes (2026-12-26)
    return [...ids]; }));
  const all = k => ids => ids.every(id => new RegExp('^' + k + '\\d\\d$').test(id));
  check('guppyVegas', pools[0].length === 36 && all('v')(pools[0]), pools[0].length);
  check('highLifeFromMinnow', pools.slice(1, 6).every(x => x.length === 88 && all('h')(x)), pools.map(x => x.length));
  const words = await p.evaluate(() => __bj.OFFERS.filter(o => /^[vh]\d\d$/.test(o.id)).map(o => o.name + ' ' + o.blurb).join(' '));
  check('noBrands', !/Davidoff|Laugh Factory|Mob Museum|Eiffel|Penn|Cirque|Caesars|Bellagio|Wynn|Sphere|LINQ|Qua\b|High Roller|MGM|Neon Museum/.test(words), '');
  // no food at all: the meals the player gets have their own messages (Mike, 2026-12-23: "Don't do meals since that is confusing with the meals messages")
  const food = words.match(/\b(dinner|lunch|brunch|breakfast|supper|buffet|steak|pizza|slice|pie|pancakes?|meals?|feast|picnic|cookout|dessert|cake|food|eat|chef|tasting)\b/gi);
  check('noFood', !food, food);
  // right for any player (Mike, 2026-12-24: "Non gender specific")
  const all72 = await p.evaluate(() => __bj.OFFERS.filter(o => /^[vh]\d\d$/.test(o.id)).map(o => [o.name, o.blurb, o.out].join(' ')).join(' '));
  const sexed = all72.match(/\b(he|she|him|her|his|hers|suits?|gowns?|dress|dresses|tuxedos?|lapel|necktie|sir|madam|gentlem[ae]n|lad(y|ies)|king|queen|prince|princess|knighthood)\b/gi);
  check('anyGender', !sexed, sexed);
  const bad = await p.evaluate(() => { const bad = []; __bj.S.bankroll = 1e6; __bj.render(); for (const o of __bj.OFFERS.filter(o => /^[vh]\d\d$/.test(o.id))){ __bj.hideSheets(); __bj.fenceOffer(o);
    const bs = [...document.querySelectorAll('#fenceBtns button')].map(x => x.getBoundingClientRect()); if (bs.length !== 2 || !__bj.catOf(o.id) || bs.some(r => r.bottom > innerHeight || r.top < 0 || !r.height)) bad.push(o.id); } return bad; });
  check('cardsFit', !bad.length, bad);
  await p.evaluate(() => { __bj.hideSheets(); __bj.S.bankroll = 5000; __bj.render(); __bj.fenceOffer(__bj.OFFERS.find(o => o.id === 'h12')); }); await p.waitForTimeout(700);
  const p0 = await p.evaluate(() => __bj.prestige()); await p.click('#fenceBtns button.take'); await p.waitForTimeout(500); await p.click('#fenceBtns button'); await p.waitForTimeout(500);   // the outcome's OK
  
  const got = await p.evaluate(() => ({ bank: __bj.S.bankroll, pres: __bj.prestige(), msg: document.getElementById('msg').textContent })), price = await p.evaluate(() => __bj.OFFERS.find(o => o.id === 'h12').price);
  check('bought', got.bank === 5000 - price && got.pres >= p0 && got.msg.startsWith('You bought a black-and-white portrait for $' + price), got);
  check('noErrors', !errs.length, errs); await b.close();
  console.log(JSON.stringify(out)); console.log(fails.length ? 'FAIL: ' + fails.join(', ') : 'PASS'); process.exit(fails.length ? 1 : 0);
})();
