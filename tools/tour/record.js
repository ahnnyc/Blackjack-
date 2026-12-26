// Part 1 of the feature video (Mike, 2026-12-26: "I want the video to explain all the game features."): plays the real game on a
// 390 x 844 phone screen, drawn at double size, and records each scene live, with what to say, where to circle, each tap, and the
// game's own sounds, all on one clock. Part 2 (make.js) adds the captions and joins the scenes.
// Usage: node tools/tour/record.js <work folder> [scene ...]
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const work = path.resolve(process.argv[2]), only = process.argv.slice(3); fs.mkdirSync(work, { recursive: true });
const game = require('../page')(path.relative(path.join(__dirname, '..'), work) + '/tour-game.html', { cover: true, rules: { talk: 0 },
  hook: 'window.__soundLog = []; window.__bj = { get S(){ return S; }, get R(){ return R; }, get busy(){ return busy; }, OFFERS, hideSheets, render, moveTo, welcomeBack, fenceOffer, hostOffer, stayBill, mealOfDay, giveRankLine, checkLevel, openCashier, CARD_HOLD, Sound, brokeAfterHand, showDead, cardAfterHand, betAtList };' });
fs.writeFileSync(work + '/frame.html', '<!doctype html><body style="margin:0;background:#000;overflow:hidden"><iframe id="f" src="' + game + '" style="border:0;width:390px;height:844px;transform:scale(2);transform-origin:0 0"></iframe>');
const c = (r, s = 0) => ({ A: 0, J: 10, Q: 11, K: 12 }[r] ?? r - 1) + 13 * s;   // suits: 0 spades, 1 hearts, 2 diamonds, 3 clubs
const state = o => `(() => { const S = __bj.S, o = ${JSON.stringify(o)}; S.fenceLast = 1e9; S.gifted = S.level = o.rank || 0; S.playPres = o.pts || 0; S.presHigh = 0; S.lineChecked = 2; S.bankroll = o.chips || 3000;
  if (o.card !== 0) S.clubCard = { t: Date.now(), fp: 0, up: o.rank || 0 }; if (o.line){ S.line = null; S.card = 0; __bj.giveRankLine(o.rank || 0); }
  __bj.hideSheets(); __bj.moveTo(o.table || 0, true); __bj.hideSheets(); S.settings.rules.talk = 0;
  const low = o.low || 0; S.shoe = Array.from({ length: low }, (_, i) => [1, 2, 3, 4, 5][i % 5] + 13 * (i % 4)).concat(o.cards || [], Array.from({ length: 220 }, (_, i) => (i * 7) % 52)); S.pos = low; S.shoeDecks = S.settings.decks; __bj.render(); })()`;

// The short version (Mike, 2026-12-26: "highlights the key features - the counting bar, the betting hints, the ranking bar (prestige bar)
// the levels, and the goal to become a whale. Rename ranking to prestige."). The game itself still says "rank", so these scenes swap
// the words on the screen being filmed; nothing in the game changes.
const PRESTIGE = `(() => { const W = [[/\\bNew rank\\b/g, 'New prestige level'], [/\\bNext rank\\b/g, 'Next prestige level'], [/\\brank\\b/g, 'prestige level'], [/\\branks\\b/g, 'prestige levels'], [/\\bRank\\b/g, 'Prestige']];
  const fix = n => { if (n.nodeType === 3){ let t = n.data; for (const [a, b] of W) t = t.replace(a, b); if (t !== n.data) n.data = t; } else n.childNodes.forEach(fix); };
  fix(document.body); new MutationObserver(l => l.forEach(m => { if (m.type === 'characterData') fix(m.target); else m.addedNodes.forEach(fix); })).observe(document.body, { childList: true, subtree: true, characterData: true }); })()`;
const tc = (hi, lo) => `(() => { const S = __bj.S; for (let i = 0; i < 60; i++) S.shoe[i] = i < ${hi} ? 9 : i < ${hi + lo} ? 3 : 7; __bj.render(); })()`;
const SCENES = {
  async s_goal(k){ await k.js(PRESTIGE); await k.set({}); await k.js('__bj.welcomeBack()'); await k.wait(900); await k.start(); await k.wait(300);
    await k.cue('Seven prestige levels', 'You start at the bottom, as a Guppy.', '.rankmap', 3.4); await k.cue('Your goal: become a Whale', 'It takes 250,000 prestige points. Super Whale is the very top.', '.rankmap [role=listitem] >> nth=1', 4); },
  async s_bar(k){ await k.js(PRESTIGE); await k.set({ pts: 400, cards: [c(10), c(6, 1), c(10, 1), c(10, 3), c('K', 2)] }); await k.start();
    await k.cue('The prestige bar', 'It shows your level and how close you are to the next one.', '#levelPct', 3.6); await k.tap('#chips .chip >> text="100"'); await k.wait(900); await k.tap('#actions button:has-text("Deal")'); await k.wait(3500); await k.tap('#actions button:text-is("Stand")'); await k.wait(3000);
    await k.cue('Play well to climb', 'Every win earns prestige points. A wrong move earns none.', '#banner', 3.6); },
  async s_count(k){ await k.js(PRESTIGE); await k.set({ low: 60 }); await k.js(tc(0, 0)); await k.wait(400); await k.start();
    await k.cue('The count bar', 'It tracks the cards already played and shows your odds.', '#countBox', 3.6); await k.js(tc(0, 16)); await k.wait(900);
    await k.cue('To the right', 'The marker moves toward the plus. The odds are with you.', '#countBox', 3.2); await k.cue('The betting hint', 'These words tell you what to do. Here: raise your bet.', '#cbarBet', 3.4); await k.tap('#chips .chip >> text="100"'); await k.wait(350); await k.tap('#chips .chip >> text="100"'); await k.wait(900);
    await k.tap('#clearChip'); await k.wait(700); await k.js(tc(24, 0)); await k.wait(900); await k.cue('To the left', 'The marker moves toward the minus. Now the hint says to bet low.', '#countBox', 3.6); },
  async s_whale(k){ await k.js(PRESTIGE); await k.set({ rank: 4, pts: 249990, chips: 184000, table: 2 }); await k.start(); await k.cue('Almost there', 'Fill the bar and you move up.', '#levelPct', 2.4); await k.js('__bj.S.playPres = 250100; __bj.checkLevel(); __bj.render();'); await k.wait(2200);
    await k.cue('You’re a Whale', 'Each new level brings a better life and bigger bets.', null, 4); },
  async bet(k){ await k.set({ cards: [c(8), c(6, 1), c(8, 1), c(10, 2), c(3, 2), c(10, 3), c(9, 3)] });
    await k.start(); await k.cue('Place a bet', 'Tap a chip to add it to your bet. Tap more to bet more.', '#chips'); await k.tap('#chips .chip >> text="25"'); await k.wait(400); await k.tap('#chips .chip >> text="25"'); await k.wait(700);
    await k.cue('Changed your mind?', 'Tap the ✕ to take your bet back.', '#clearChip'); await k.cue('Deal', 'Tap Deal to get your cards.', '#actions button:has-text("Deal")', 1.6); await k.tap('#actions button:has-text("Deal")'); await k.wait(3300);
    await k.cue('Hit', 'Take another card. Get close to 21, but not over.', '#actions button:text-is("Hit")'); await k.cue('Stand', 'Keep the cards you have.', '#actions button:text-is("Stand")', 2.2);
    await k.cue('Double', 'Double your bet and take just one more card.', '#actions button:has-text("Double")'); await k.cue('Surrender', 'Give up the hand and get half your bet back.', '#actions button:has-text("Surrender")');
    await k.cue('Split', 'With a pair, play two hands, with a second bet.', '#actions button:has-text("Split")'); await k.tap('#actions button:has-text("Split")'); await k.wait(2600); },
  async advice(k){ await k.set({ cards: [c(10), c(6, 1), c(6, 2), c(10, 3), c('K', 2), c(5, 1)] }); await k.bet(['25', '25']);
    await k.start(); await k.wait(300); await k.tap('#actions button:text-is("Hit")'); await k.wait(900);
    await k.cue('The dealer helps you', 'Pick a weak move and you hear the best one first.', '#dealerSay', 3.2); await k.cue('Follow the star', 'The best move’s button gets a star. The choice is still yours.', '#actions button:text-is("Stand")', 3); await k.tap('#actions button:text-is("Stand")'); await k.wait(3000);
    await k.cue('See what you won', 'Each hand shows your winnings and your points toward the next rank.', '#banner', 3.2); },
  async insurance(k){ await k.set({ cards: [c(10), c('A', 1), c(9, 2), c(7, 3)] }); await k.bet(['100']);
    await k.start(); await k.cue('Insurance', 'When the dealer shows an ace, you can bet that it’s a blackjack. It pays 2 to 1.', '#actions button:has-text("Insure")', 4); },
  async count(k){ await k.set({ low: 60 }); await k.start();
    await k.cue('The count bar', 'It tracks the cards already played, so you know your odds.', '#countBox', 3.2);
    await k.cue('Right: bet more', 'The marker is on the plus side. The cards left favor you.', '#countBox', 2.8);
    await k.js("(() => { const S = __bj.S; for (let i = 0; i < 60; i++) S.shoe[i] = [9, 10, 11, 12, 0][i % 5] + 13 * (i % 4); __bj.render(); })()"); await k.wait(300);
    await k.cue('Left: bet less', 'The marker is on the minus side. The dealer has the edge.', '#countBox', 2.8); },
  async rank(k){ await k.set({ rank: 1, pts: 4990, chips: 6200, table: 0 }); await k.start();
    await k.cue('Your goal: move up', 'This bar shows your rank and how close the next one is.', '#levelPct', 3); await k.js('__bj.welcomeBack()'); await k.wait(700);
    await k.cue('Seven ranks', 'Start as a Guppy. Climb to Super Whale.', '.rankmap', 3.2); await k.js('__bj.hideSheets()'); await k.wait(500);
    await k.js('__bj.S.playPres = 5010; __bj.checkLevel(); __bj.render();'); await k.wait(2000); await k.cue('How to climb', 'Win hands, play them right, and take the casino’s offers.', null, 3.4); },
  async tables(k){ await k.set({ rank: 3, pts: 12000, chips: 46000, table: 1 }); await k.start(); await k.cue('Change tables', 'Tap the Limits sign.', '#limits', 2); await k.tap('#limits'); await k.wait(700);
    await k.cue('Five tables', 'Fewer decks mean better odds and bigger bets. More tables open as your rank climbs.', '#tablesSheet .sheetbody, #tablesList', 4.2); await k.tap('button:has-text("Move to this table") >> nth=0', 'last'); await k.wait(1500); },
  async card(k){ await k.set({ chips: 3400, card: 0 }); await k.js("(() => { const S = __bj.S; __bj.CARD_HOLD.on = true; S.clubCard = null; })()"); await k.clubCard(); await k.start(); await k.wait(300);
    await k.cue('Players club card', 'Bet $1,000 in all and it’s yours: $500 of free play, and the casino’s offers start.', null, 4); },
  async offer(k){ await k.set({ rank: 5, pts: 412000, chips: 236000, table: 3 }); await k.start(); await k.js("__bj.fenceOffer(__bj.OFFERS.find(o => o.id === 'h51'), true)"); await k.wait(900);
    await k.cue('Offers', 'On a winning run, the casino may offer you a treat. Buying one moves you up in rank.', null, 3.6); await k.cue('Is it worth it?', 'This line hints at how many points you’ll get. The number is a surprise.', '#fenceSheet .o-up', 3.6);
    await k.tap('#fenceBtns button >> nth=0'); await k.wait(1000); await k.cue('How it went', 'You see how your treat turned out.', null, 2.2); await k.tap('#fenceBtns button >> nth=0'); await k.wait(5200); },
  async day(k){ await k.set({ rank: 2, pts: 7000, chips: 9000, table: 1 }); await k.start(); await k.js('__bj.stayBill(__bj.mealOfDay(1), 1)'); await k.wait(900);
    await k.cue('Life in Vegas costs money', 'Every 75 hands is a day. You pay for a meal and a room.', null, 3.4); await k.js('__bj.hideSheets()'); await k.wait(300); await k.js('__bj.stayBill(3, 1)'); await k.wait(900);
    await k.cue('It grows with your rank', 'Higher ranks live better, and the casino may pick up the check.', null, 3.4); },
  async people(k){ await k.set({ rank: 4, pts: 60000, chips: 92000, table: 2 }); await k.start(); await k.js("__bj.hostOffer('candy')"); await k.wait(900); await k.cue('Hire company', 'From Shark up, hire people by the day. They raise your rank too.', null, 3.4); },
  async credit(k){ await k.set({ rank: 3, pts: 12000, chips: 1800, table: 1, line: 1 }); await k.start(); await k.cue('Low on chips?', 'Tap Credit to borrow or pay back.', '#openCredit', 2.4); await k.tap('#openCredit'); await k.wait(900);
    await k.cue('Casino credit', 'Your limit grows with your rank. Pay it back on time.', '#cardBox', 3.2); await k.scroll('#sharkBox'); await k.wait(700);
    await k.cue('The juice man', 'The last resort. Read his terms before you borrow.', '#sharkBox', 3.2); },
  async broke(k){ await k.set({ rank: 1, pts: 2300, chips: 12, line: 1 }); await k.js("(() => { const S = __bj.S; S.card = 10000; __bj.hideSheets(); __bj.render(); })()"); await k.start(); await k.js("__bj.brokeAfterHand()"); await k.wait(900); await k.cue('Out of chips?', 'Borrow more, even against your house or your parents’ house. Or leave town and start over.', null, 3.4);
    await k.js('__bj.hideSheets(); __bj.S.dead = { house: true, all: true, t: Date.now(), chips: 0, owed: 0, game: __bj.S.session }; __bj.showDead()'); await k.wait(900); await k.cue('Game over', 'You see how you played, then start over with $3,000.', null, 3.2); },
  async menu(k){ await k.set({ rank: 1, pts: 2300, chips: 4200, table: 1 }); for (const cards of [[9, 5, 22, 35, 12], [0, 8, 12, 35], [9, 5, 22, 35, 12]]){ await k.hand(cards); } await k.start(); await k.cue('The menu', 'Everything else is in here.', '#openMenu', 2); await k.tap('#openMenu'); await k.wait(700);
    await k.tap('#openRules'); await k.wait(800); await k.cue('Rules', 'How the game works, and switches for the table’s rules.', null, 3); await k.js("document.querySelectorAll('.sheet:not([hidden]) [data-close]').forEach(b => b.click())"); await k.wait(400);
    await k.tap('#openMenu'); await k.wait(500); await k.tap('#openRecord'); await k.wait(900); await k.cue('Record', 'How you live at your rank. Tap a picture to live cheaper.', null, 3); await k.scroll('#histBtn'); await k.wait(900); await k.cue('Your history', 'Your totals, and every hand you’ve played. Start over from here too.', null, 3.2);
    await k.js("document.querySelectorAll('.sheet:not([hidden]) [data-close]').forEach(b => b.click())"); await k.wait(400); await k.tap('#openMenu'); await k.wait(500); await k.tap('#openSettings'); await k.wait(800);
    await k.cue('Settings', 'Turn warnings, sounds, animations, hand totals and the count bar on or off.', null, 3.6); await k.js("document.querySelectorAll('.sheet:not([hidden]) [data-close]').forEach(b => b.click())"); await k.wait(400);
    await k.cue('Need quiet?', 'Tap the speaker to mute the game.', '#muteBtn', 2.2); await k.tap('#muteBtn'); await k.wait(500); await k.cue('Play anywhere', 'Once it’s on your phone, the game works with no internet.', null, 3); },
};

async function film(b, name){
  const ctx = await b.newContext({ viewport: { width: 780, height: 1688 }, deviceScaleFactor: 1 }), p = await ctx.newPage(); p.on('pageerror', e => { console.error(name, 'PAGE ERROR', e.message); process.exitCode = 1; });
  await p.goto('file://' + work + '/frame.html'); const f = p.frames().find(x => x.url().includes('tour-game')) || (await (await p.$('#f')).contentFrame()); await f.waitForSelector('#chips .chip'); await p.waitForTimeout(1500);
  const dir = work + '/' + name; fs.mkdirSync(dir, { recursive: true }); const frames = [], cues = [], taps = [], s = await ctx.newCDPSession(p); let n = 0; const now = () => Date.now() / 1000;
  const one = async sel => { const l = f.locator(sel); const m = await l.count(); for (let i = 0; i < m; i++) if (await l.nth(i).isVisible()) return l.nth(i); await p.screenshot({ path: work + '/fail-' + name + '.png' }); throw new Error(name + ': nothing on screen for ' + sel); };
  const rect = async sel => { const q = await (await one(sel)).boundingBox(); return [q.x / 2, q.y / 2, q.width / 2, q.height / 2]; };
  const k = { wait: ms => p.waitForTimeout(ms), js: x => f.evaluate(x), set: async o => { await f.evaluate(state(o)); await p.waitForTimeout(500); },
    async start(){ s.on('Page.screencastFrame', e => { const file = String(n++).padStart(5, '0') + '.jpg'; frames.push([e.metadata.timestamp, file]); fs.writeFileSync(dir + '/' + file, Buffer.from(e.data, 'base64')); s.send('Page.screencastFrameAck', { sessionId: e.sessionId }).catch(() => {}); });
      k.t0 = now(); await s.send('Page.startScreencast', { format: 'jpeg', quality: 90, maxWidth: 780, maxHeight: 1688 }); await p.waitForTimeout(250); },
    async cue(title, text, sel, hold = 2.8){ const r = sel ? await rect(sel) : null, a = now(); if (r && title.includes('star')){ r[1] -= 14; r[2] += 8; r[3] += 14; }   // the star sits on the button's corner
      await p.waitForTimeout(hold * 1000); cues.push({ a, b: now(), title, text, r }); await p.waitForTimeout(120); },
    async tap(sel, which){ let l = which === 'last' ? f.locator(sel.split(' >>')[0]).last() : await one(sel); await l.scrollIntoViewIfNeeded(); const q = await l.boundingBox(); taps.push({ t: now() + .35, x: (q.x + q.width / 2) / 2, y: (q.y + q.height / 2) / 2 }); await p.waitForTimeout(350); await l.click(); },
    async bet(chips){ for (const x of chips){ await (await one('#chips .chip >> text="' + x + '"')).click(); await p.waitForTimeout(250); } await p.waitForTimeout(900); await (await one('#actions button:has-text("Deal")')).click(); await p.waitForTimeout(3600); },
    async hand(cards){ await f.evaluate('__bj.S.shoe = ' + JSON.stringify(cards) + '.concat(__bj.S.shoe.slice(' + cards.length + ')); __bj.S.pos = 0'); await k.bet(['100']); if (await f.evaluate('!!__bj.R && __bj.R.phase === "player"')) await k.play(); else await k.wait(1500); for (let i = 0; i < 20 && await f.evaluate('__bj.busy'); i++) await k.wait(300); await k.js('__bj.hideSheets()'); await k.wait(500); },
    async play(){ for (let i = 0; i < 2; i++) await (await one('#actions button:text-is("Stand")')).click({ timeout: 1500 }).catch(() => {}); await p.waitForTimeout(4500); },
    async clubCard(){ await f.evaluate('__bj.betAtList().push(1000); __bj.cardAfterHand()'); await f.waitForSelector('#fenceSheet:not([hidden])', { timeout: 9000 }); await p.waitForTimeout(3500); },
    async scroll(sel){ await (await one(sel)).evaluate(e => e.scrollIntoView({ behavior: 'smooth', block: 'center' })); await p.waitForTimeout(500); } };
  await SCENES[name](k); const t1 = now(); await p.waitForTimeout(100); await s.send('Page.stopScreencast');
  const [origin, log] = await f.evaluate(() => [performance.timeOrigin, window.__soundLog]);
  const rel = t => t - k.t0; fs.writeFileSync(work + '/' + name + '.json', JSON.stringify({ name, len: rel(t1), frames: frames.map(([t, x]) => [rel(t), x]), cues: cues.map(q => ({ ...q, a: rel(q.a), b: rel(q.b) })), taps: taps.map(q => ({ ...q, t: rel(q.t) })), sounds: log.map(q => [q.name, rel((origin + q.at) / 1000)]).filter(q => q[1] > 0) }));
  console.log(name, rel(t1).toFixed(1) + 's', frames.length, 'pictures', cues.length, 'captions'); await ctx.close();
}
module.exports = Object.keys(SCENES);
if (require.main === module) (async () => { const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }), todo = only.length ? only : Object.keys(SCENES).filter(n => !n.startsWith('s_'));   // name the s_ scenes to film the short version
  await Promise.all([0, 1, 2].map(async () => { while (todo.length){ const n = todo.shift(); await film(b, n).catch(e => { console.error('FAILED', n, e.message.split('\n')[0]); process.exitCode = 1; }); } })); await b.close(); })();
