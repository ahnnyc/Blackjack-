// The collectibles (Mike, 2026-12-13: "We need tell the player before we start offering that as their rank grows they'll be
// offered collectibles to buy investments ... Remove any mention that these items impress the casino employees ... The dealer
// shouldn't comment on those purchases"). On a phone-size screen: the first collectible offered is preceded, once, by the card
// that introduces them; the offer shows its photo; buying it brings no remark from the dealer; the second offer has no intro;
// no offer anywhere says it impresses the casino; there are 53, each with a photo and a story.
// Usage: node tools/collectibles-test.js   (reads tools/game.html)
const { chromium } = require('playwright');
const url = require('./page')('co-page.html', { hook: 'COLL_INTRO.on = true; window.__bj = { get S(){ return S; }, OFFERS, COLL_PICS, fenceOffer, hideSheets, render, applyMotion };' });
(async () => {
  const b = await chromium.launch();
  const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })).newPage();
  await p.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(url); await p.waitForTimeout(1500); if (await p.isVisible('#bankStart')) await p.click('#bankStart'); await p.waitForTimeout(400);
  const fails = []; const check = (n, ok, got) => { console.log((ok ? 'PASS ' : 'FAIL ') + n + (ok ? '' : ' ' + JSON.stringify(got))); if (!ok) fails.push(n); };
  await p.evaluate(() => { const S = __bj.S; S.settings.rules.motion = false; __bj.applyMotion(); S.bankroll = 5000; __bj.hideSheets(); __bj.render(); });
  const all = await p.evaluate(() => __bj.OFFERS.filter(o => o.coll).map(o => ({ id: o.id, pic: !!__bj.COLL_PICS[o.id], story: (o.blurb || '').split(' ').length, retired: !!o.retired })));
  check('allCollectibles', all.length === 53 && all.every(x => x.pic && !x.retired && x.story >= 8), all.filter(x => !x.pic || x.retired || x.story < 8));
  await p.evaluate(() => __bj.fenceOffer(__bj.OFFERS.find(o => o.id === 'k01'))); await p.waitForTimeout(700);
  const intro = await p.textContent('#fenceSheet');
  check('introFirst', /Collectibles/.test(intro) && /as your prestige grows/i.test(intro) && /investments/.test(intro), intro.slice(0, 160));
  check('introNoCash', !/Your cash/.test(intro), intro);   // Mike, 2026-12-15: "Remove the Your Cache and the number"
  if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT });
  await p.click('#fenceBtns button.take, #fenceBtns button:last-child'); await p.waitForTimeout(700);
  const offer = await p.evaluate(() => ({ h: document.getElementById('fenceH').textContent, img: !!document.querySelector('#fenceArt img.cpic'), text: document.getElementById('fenceSheet').textContent }));
  check('thenTheOffer', offer.h === 'Piece of the Berlin Wall' && offer.img, offer.h);
  await p.click('#fenceBtns button.take, #fenceBtns button:last-child'); await p.waitForTimeout(800);
  for (let i = 0; i < 20; i++){ await p.evaluate(() => { if ([...document.querySelectorAll('.sheet')].some(x => !x.hidden)) __bj.hideSheets(); }); await p.waitForTimeout(250); }
  const after = await p.evaluate(() => ({ owned: __bj.S.stash.some(x => x.oid === 'k01'), said: !document.getElementById('dealerSay').hidden && document.getElementById('dealerSayT').textContent }));
  check('bought', after.owned, after);
  check('dealerSilent', !after.said, after.said);
  await p.evaluate(() => { __bj.hideSheets(); __bj.fenceOffer(__bj.OFFERS.find(o => o.id === 'k02')); }); await p.waitForTimeout(700);
  check('introOnce', (await p.textContent('#fenceH')) === 'Whale tooth napkin ring', await p.textContent('#fenceH'));
  const src = require('fs').readFileSync(__dirname + '/game.html', 'utf8');
  check('noImpressesTheCasino', !/Impresses the casino/.test(src), '');
  check('noErrors', !errs.length, errs);
  console.log(fails.length ? 'FAIL ' + fails.join(', ') : 'PASS all'); await b.close(); require('fs').unlinkSync(__dirname + '/co-page.html'); process.exit(fails.length ? 1 : 0);
})();
