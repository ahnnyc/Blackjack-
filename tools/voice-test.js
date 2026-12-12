// The dealer's voice (Mike, 2026-12-10: "can you apply eleven labs voice to the dealer?").
// Serves the game over a local web server (clips can't be fetched from a file), plays hands at a low and a high rank with
// the dealer talking every hand, and checks:
//  - every line in DEALER_LINES and DEALER_UPSELL (and its 1-deck "deck" wording) has its clip in voice/; any line without
//    one is named and the test fails, so new or changed lines get caught until they are recorded on Mike-PC
//  - each remark shown asks for its own clip, voice/<id>.mp3, and the clip plays; never two at once
//  - tapping the bubble stops its clip; a new remark stops the old one
//  - Dealer's voice off, Sounds off, or talk Off (the shuffle call still shows) plays nothing and fetches nothing
//  - a missing clip is silent and harmless; the switch sits right under the dealer's talk slider and starts On
// Since 2026-12-12 the voice is shut off (Mike: "Let's shut off audio voice", FEATURES.voice false). While it is off, the
// test checks only that: with Sounds on, the dealer talking every hand and a saved game that had the voice on, remarks
// still show, no clip is asked for, fetched or played, and Settings has no Dealer's voice switch. Turn it back on and the
// full checks above run again.
// Usage: node tools/voice-test.js
const { chromium } = require('playwright'); const fs = require('fs'); const http = require('http'); const path = require('path');
const dir = __dirname, root = path.join(dir, '..');
const HOOK = "FIRST_DAY_HOLD.on = false; window.__bj = { FEATURES, get S(){ return S; }, rankNo, dealerSay, dealerPick, render, saveLocal, hideSheets, renderRules, Sound, voiceId, clearQ(){ dealerQ = []; clearTimeout(dealerPend); dealerHush(); }, voiceNote, noShoe, DEALER_LINES, DEALER_UPSELL, get hist(){ return history.length; } }; window.TABLES = TABLES;\n";
const page = '<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1,viewport-fit=cover"><style>[hidden]{display:none!important}body{margin:0}</style></head><body>' +
  fs.readFileSync(dir + '/game.html', 'utf8').replace('/* ---------- boot ---------- */', HOOK + '/* ---------- boot ---------- */') + '</body></html>';
const server = http.createServer((q, r) => {
  const u = decodeURIComponent(q.url.split('?')[0]);
  const m = u.match(/\/voice\/([0-9a-f]{8})\.mp3$/);
  if (m){ const f = path.join(root, 'voice', m[1] + '.mp3');
    if (fs.existsSync(f)){ r.writeHead(200, { 'Content-Type': 'audio/mpeg' }); r.end(fs.readFileSync(f)); } else { r.writeHead(404); r.end(); } return; }
  if (u === '/voice-page.html'){ r.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); r.end(page); return; }
  r.writeHead(404); r.end();
});
(async () => {
  await new Promise(ok => server.listen(0, '127.0.0.1', ok));
  const base = 'http://127.0.0.1:' + server.address().port;
  const b = await chromium.launch();   // no autoplay flag: sound starts only after a tap, as on a phone
  const p = await (await b.newContext({ viewport: { width: 390, height: 797 }, isMobile: true, hasTouch: true })).newPage();
  const errs = [], asked = [];
  p.on('pageerror', e => errs.push(e.message));
  p.on('console', m => { if (m.type() === 'error' && !/404|Failed to load resource/.test(m.text())) errs.push(m.text()); });
  p.on('request', q => { const m = q.url().match(/\/voice\/([0-9a-f]{8})\.mp3$/); if (m) asked.push(m[1]); });
  await p.route(/fonts/, r => r.abort());
  await p.goto(base + '/voice-page.html'); await p.waitForTimeout(1200);
  if (await p.isVisible('#bankStart')) await p.click('#bankStart'); else await p.click('#dealerSay', { force: true }).catch(() => {});

  // every line has a clip
  const lines = await p.evaluate(() => {
    const out = [], S = __bj.S, keep = S.settings.decks;
    const add = (t, where) => { S.settings.decks = 6; out.push({ id: __bj.voiceId(t), t, where });
      S.settings.decks = 1; const d = __bj.noShoe(t); if (d !== t) out.push({ id: __bj.voiceId(d), t: d, where: where + ' (1 deck)' }); };
    for (const [k, ranks] of Object.entries(__bj.DEALER_LINES)) ranks.forEach((list, r) => list.forEach(t => add(t, k + ' rank ' + r)));
    __bj.DEALER_UPSELL.forEach((list, r) => list.forEach(([, t]) => add(t, 'upsell rank ' + r)));
    S.settings.decks = keep; return out;
  });
  const missing = lines.filter(x => !fs.existsSync(path.join(root, 'voice', x.id + '.mp3')));
  // the page's id is the recorder's id (tools/voice/extract-lines.js)
  const recorded = JSON.parse(fs.readFileSync(dir + '/voice/lines.json', 'utf8'));
  const sameIds = recorded.slice(0, 200).every(x => lines.some(l => l.id === x.id && l.t === x.text));

  // the switch, right under the talk slider, On to start with
  const sw = await p.evaluate(() => { __bj.renderRules(); const s = document.getElementById('sw-voice'), sl = document.getElementById('sl-talk');
    return { exists: !!s, on: s && s.getAttribute('aria-checked') === 'true', word: s && s.textContent, nextToSlider: !!(s && sl && sl.closest('.rule').nextElementSibling === s.closest('.rule')),
      label: s && document.getElementById('rl-voice').textContent }; });

  // record each remark and the clip events that came with it
  await p.evaluate(() => {
    Object.assign(__bj.S.settings.rules, { fence: true, stay: false, warn: false, host: false, motion: false, talk: 4, dealerTalk: true, sound: true, voice: true });
    for (const k of Object.keys(__bj.S.settings.rules)) if (/^warn/.test(k)) __bj.S.settings.rules[k] = false;
    window.__voiceLog = []; window.__said = []; let seenLog = 0;
    new MutationObserver(() => { const t = document.getElementById('dealerSayT').textContent; if (!t) return;
      const ev = window.__voiceLog.slice(seenLog); seenLog = window.__voiceLog.length;
      window.__said.push({ t, rank: __bj.rankNo(), decks: __bj.S.settings.decks, logAt: seenLog, sound: !!__bj.S.settings.rules.sound, voice: __bj.S.settings.rules.voice !== false, talk: __bj.S.settings.rules.talk }); })
      .observe(document.getElementById('dealerSayT'), { childList: true, characterData: true, subtree: true });
    __bj.saveLocal(); __bj.render();
  });
  const isChip = l => /^(5|25|100|250|500|1K|5K|25K|100K)$/.test(l);
  async function play(hands, setup){
    if (setup) await p.evaluate(setup);
    for (let n = 0; n < hands; n++){
      await p.waitForFunction(() => !__bj.S.round, null, { timeout: 8000 }).catch(() => {});
      await p.evaluate(() => { const S = __bj.S; __bj.hideSheets(); if (S.bankroll < 2000) S.bankroll = 50000;
        const t = TABLES[S.table || 0], r = Math.random(); S.bet = Math.max(t.min, Math.min(t.max, Math.round((r < 0.2 ? t.min * 4 : t.min) / 5) * 5)); __bj.render(); });
      await p.click('#actions button:has-text("Deal")', { timeout: 3000 }).catch(() => {});
      await p.waitForTimeout(500);
      for (let i = 0; i < 400; i++){
        await p.evaluate(() => { if ([...document.querySelectorAll('.sheet')].some(x => !x.hidden)) __bj.hideSheets(); });
        const labels = await p.$$eval('#actions button:not([disabled])', bs => bs.map(x => x.textContent));
        if (labels.some(isChip) || labels.some(l => l.startsWith('Deal')) || labels.some(l => l.startsWith('Rebet'))) break;
        if (!labels.length){ await p.waitForTimeout(30); continue; }
        const pick = labels.includes('Stand') && Math.random() < 0.6 ? 'Stand' : labels[Math.floor(Math.random() * labels.length)];
        await p.click(`#actions button:not([disabled]):text-is("${pick}")`, { timeout: 2000 }).catch(() => {});
      }
      await p.waitForTimeout(600);
    }
  }
  const rich = () => { const S = __bj.S; S.playPres = 6000000; S.bankroll = 2000000; S.open = [true, true, true, true]; __bj.render(); };
  if (!(await p.evaluate(() => __bj.FEATURES.voice))){   // the voice is shut off (2026-12-12)
    const n0 = asked.length;
    await play(10); await play(10, rich);
    const off = await p.evaluate(() => { __bj.renderRules(); return { shown: window.__said.length, events: window.__voiceLog.filter(e => e.ev === 'ask' || e.ev === 'play').length,
      voicing: __bj.Sound.voicing, switchShown: !!document.getElementById('sw-voice') || /Dealer’s voice/.test(document.getElementById('settingsList').textContent) }; });
    off.fetched = asked.length - n0; off.errors = errs;
    console.log(JSON.stringify(off, null, 1));
    const ok = off.shown > 5 && off.events === 0 && off.fetched === 0 && !off.voicing && !off.switchShown && !errs.length;
    console.log(ok ? 'PASS' : 'FAIL');
    await b.close(); server.close(); process.exit(ok ? 0 : 1);
  }
  await play(25);
  await play(25, rich);
  await play(6, () => { const S = __bj.S; S.settings.decks = 1; S.shoe = null; __bj.render(); });   // a 1-deck table: the "deck" wording has its own clips
  await p.evaluate(() => { __bj.S.settings.decks = 6; __bj.S.shoe = null; });
  await p.waitForTimeout(1500);
  const onPhase = await p.evaluate(() => ({ said: window.__said.slice(), log: window.__voiceLog.slice() }));

  // which template a shown line came from, so its clip is known
  const check = await p.evaluate(({ said }) => {
    const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const S = __bj.S, keep = S.settings.decks, cands = [];
    for (const decks of [6, 1]){
      S.settings.decks = decks;
      for (const ranks of Object.values(__bj.DEALER_LINES)) for (const list of ranks) for (const t of list){
        const d = __bj.noShoe(t), shown = d.charAt(0).toUpperCase() + d.slice(1);
        cands.push({ decks, id: __bj.voiceId(d), re: new RegExp('^' + esc(shown).replace(/\\\{\w+\\\}/g, '[\\s\\S]+?') + '$') });
        // a filled-in value can carry "shoe" too; and a fill-in at the very start is capitalized after filling
        cands.push({ decks, id: __bj.voiceId(d), re: new RegExp('^' + esc(d).replace(/\\\{\w+\\\}/g, '[\\s\\S]+?') + '$', 'i') });
      }
      for (const list of __bj.DEALER_UPSELL) for (const [, t] of list) cands.push({ decks, id: __bj.voiceId(t), re: new RegExp('^' + esc(t) + '$') });
    }
    S.settings.decks = keep;
    return said.map(x => ({ want: [...new Set(cands.filter(c => c.decks === (x.decks === 1 ? 1 : 6) && c.re.test(x.t)).map(c => c.id))] }));
  }, onPhase);
  // a remark's clip is asked for as it shows (logged before the bubble's change is seen); it plays before the next remark
  const rowsFixed = onPhase.said.map((x, i) => {
    const from = i === 0 ? 0 : onPhase.said[i - 1].logAt, to = i + 1 < onPhase.said.length ? onPhase.said[i + 1].logAt : onPhase.log.length;
    const atShow = onPhase.log.slice(from, x.logAt), after = onPhase.log.slice(x.logAt, to);
    const askOrPlay = atShow.filter(e => e.ev === 'ask' || e.ev === 'play');
    const mine = askOrPlay.length ? askOrPlay[askOrPlay.length - 1].id : '';
    const played = [...atShow, ...after].some(e => e.ev === 'play' && e.id === mine);
    return { t: x.t, want: check[i].want, mine, played, ev: [...atShow, ...after].map(e => e.ev + ':' + e.id), next: to - x.logAt };
  });
  const unknown = rowsFixed.filter(r => !r.want.length);
  const wrong = rowsFixed.filter(r => r.want.length && !r.want.includes(r.mine));
  const notPlayed = rowsFixed.filter(r => r.mine && !r.played);
  const notAsked = rowsFixed.filter(r => r.mine && !asked.includes(r.mine) && !onPhase.log.some(e => e.ev === 'play' && e.id === r.mine));
  // never two clips at once: every play follows the end or stop of the one before
  let playing = null, overlap = 0;
  for (const e of onPhase.log){ if (e.ev === 'play'){ if (playing) overlap++; playing = e.id; } else if ((e.ev === 'stop' || e.ev === 'end') && e.id === playing) playing = null; }

  // tapping the bubble stops the clip; a new remark, once its turn comes, stops the old one
  const waitPlaying = () => p.waitForFunction(() => !!__bj.Sound.voicing, null, { timeout: 5000 }).then(() => true).catch(() => false);
  await p.evaluate(() => { __bj.hideSheets(); __bj.clearQ(); }); await p.waitForTimeout(500);   // nothing left in line from the hands above
  await p.evaluate(() => { __bj.dealerSay(__bj.dealerPick('vegas')); });
  const tapStarted = await waitPlaying(); const tapId = await p.evaluate(() => __bj.Sound.voicing);
  await p.click('#dealerSay'); await p.waitForTimeout(150);
  const tap = await p.evaluate(id => ({ voicing: __bj.Sound.voicing, stopped: window.__voiceLog.some(e => e.ev === 'stop' && e.id === id) }), tapId);
  await p.evaluate(() => { __bj.dealerSay(__bj.dealerPick('vegas')); });
  await waitPlaying(); const firstId = await p.evaluate(() => __bj.Sound.voicing);
  // remarks take turns (2026-12-11): the new one waits for the one on screen to be read, then its clip takes over
  const firstText = await p.textContent('#dealerSayT');
  await p.evaluate(() => { window.__voiceLog.length = 0; window.__second = __bj.dealerPick('life'); __bj.dealerSay(window.__second); });
  await p.waitForTimeout(300); const waited = (await p.textContent('#dealerSayT')) === firstText;
  await p.waitForFunction(() => document.getElementById('dealerSayT').textContent === window.__second, null, { timeout: 5000 }).catch(() => {});
  await waitPlaying(); await p.waitForTimeout(300);
  const replace = await p.evaluate(([first, waited]) => ({ waited, firstStopped: window.__voiceLog.some(e => (e.ev === 'stop' || e.ev === 'end') && e.id === first), now: __bj.Sound.voicing, first }), [firstId, waited]);
  await p.click('#dealerSay'); await p.waitForTimeout(200);

  // voice off, sound off, talk off with the shuffle call: shown, not spoken, nothing fetched
  const quiet = {};
  for (const [name, set] of [['voiceOff', { voice: false }], ['soundOff', { sound: false }]]){
    const n0 = asked.length;
    await p.evaluate(set => { Object.assign(__bj.S.settings.rules, { sound: true, voice: true, talk: 4, dealerTalk: true }, set); window.__voiceLog.length = 0; window.__said.length = 0; }, set);
    await play(8);
    quiet[name] = await p.evaluate(() => ({ shown: window.__said.length, events: window.__voiceLog.filter(e => e.ev === 'ask' || e.ev === 'play').length }));
    quiet[name].fetched = asked.length - n0;
  }
  { const n0 = asked.length;
    await p.evaluate(() => { Object.assign(__bj.S.settings.rules, { sound: true, voice: true, talk: 0, dealerTalk: false }); window.__voiceLog.length = 0; window.__said.length = 0;
      __bj.hideSheets(); window.__shuf = __bj.dealerPick('shuffle'); __bj.dealerSay(window.__shuf, true, true); });
    await p.waitForFunction(() => document.getElementById('dealerSayT').textContent === window.__shuf && !document.getElementById('dealerSay').hidden, null, { timeout: 5000 }).catch(() => {});
    await p.waitForTimeout(600);
    quiet.talkOffShuffle = await p.evaluate(() => ({ shown: window.__said.length, events: window.__voiceLog.filter(e => e.ev === 'ask' || e.ev === 'play').length }));
    quiet.talkOffShuffle.fetched = asked.length - n0;
    // and with talk on, the shuffle call speaks
    await p.evaluate(() => { Object.assign(__bj.S.settings.rules, { talk: 2, dealerTalk: true }); window.__voiceLog.length = 0; __bj.dealerSay(__bj.dealerPick('shuffle'), true, true); });
    quiet.talkOnShuffleSpeaks = await waitPlaying();
    await p.click('#dealerSay').catch(() => {}); await p.waitForTimeout(200);
  }
  // turning the switch off stops a clip that is playing
  await p.evaluate(() => { __bj.dealerSay(__bj.dealerPick('vegas')); }); await waitPlaying();
  const switchStops = await p.evaluate(() => { __bj.renderRules(); document.getElementById('sw-voice').click(); return { off: __bj.S.settings.rules.voice === false, voicing: __bj.Sound.voicing }; });
  await p.evaluate(() => { document.getElementById('sw-voice').click(); });

  // a line with no clip: silent, no error
  await p.evaluate(() => { window.__voiceLog.length = 0; __bj.voiceNote('A line nobody recorded.', 'A line nobody recorded.'); __bj.dealerSay('A line nobody recorded.'); });
  await p.waitForTimeout(800);
  const noClip = await p.evaluate(() => ({ asked: window.__voiceLog.some(e => e.ev === 'ask'), played: window.__voiceLog.some(e => e.ev === 'play'), voicing: __bj.Sound.voicing }));

  const spoken = rowsFixed.filter(r => r.mine), byRank = { low: onPhase.said.filter(x => x.rank <= 1).length, high: onPhase.said.filter(x => x.rank >= 4).length, oneDeck: onPhase.said.filter(x => x.decks === 1).length };
  const result = { lines: new Set(lines.map(x => x.id)).size, oneDeckClipsSpoken: rowsFixed.filter(r => lines.some(l => l.id === r.mine && /1 deck/.test(l.where))).length, missing: missing.length, sameIdsAsRecorder: sameIds, switch: sw, remarks: rowsFixed.length, byRank, spoken: spoken.length,
    played: spoken.filter(r => r.played).length, unknown: unknown.map(r => r.t), wrongClip: wrong.map(r => r.t + ' → ' + r.mine + ' (want ' + r.want.join('/') + ')'),
    notPlayed: notPlayed.map(r => r.t + ' [' + r.ev.join(' ') + ']'), notAsked: notAsked.map(r => r.t), overlap, tap: { started: tapStarted, ...tap }, replace, quiet, switchStops, noClip, errors: errs };
  console.log(JSON.stringify(result, null, 1));
  if (missing.length) console.log('Lines with no clip (record them on Mike-PC, see tools/voice/README.md):\n' + missing.map(x => '  ' + x.id + '  [' + x.where + ']  ' + x.t).join('\n'));
  const ok = !missing.length && sameIds && sw.exists && sw.on && sw.nextToSlider && byRank.low > 5 && byRank.high > 5 && spoken.length > 10 &&
    !unknown.length && !wrong.length && !notAsked.length && spoken.filter(r => r.played).length >= spoken.length * 0.9 && !overlap &&
    tapStarted && !tap.voicing && tap.stopped && replace.waited && replace.firstStopped && replace.now && replace.now !== replace.first &&
    Object.entries(quiet).every(([k, v]) => k === 'talkOnShuffleSpeaks' ? v === true : v.events === 0 && v.fetched === 0 && v.shown > 0) &&
    switchStops.off && !switchStops.voicing && !noClip.played && !noClip.voicing && !errs.length;
  console.log(ok ? 'PASS' : 'FAIL');
  await b.close(); server.close(); process.exit(ok ? 0 : 1);
})();
