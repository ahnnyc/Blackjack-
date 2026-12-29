// The sound comes back by itself (Mike, 2026-12-29: "The audio shuts off and I have to restart the app to start it").
// Breaks the sound the ways a phone can, taps the table, and listens for real sound coming out.
// Usage: node tools/sound-back-test.js
const { chromium } = require('playwright'); const fs = require('fs'); const dir = __dirname;
const url = require('./page')('soundback-page.html', { hook: 'window.__bj = { get S(){ return S; }, Sound, hideSheets };', rules: { fence: false, warn: false } });
const out = {}, fails = []; const check = (n, ok, got) => { out[n] = got; if (!ok) fails.push(n); };
// every sound engine the game makes is kept in __all, with a meter on what it sends to the speaker
const SPY = () => { const Real = window.AudioContext; window.__all = [];
  window.AudioContext = class extends Real { constructor(...a){ super(...a); this.meter = this.createAnalyser(); this.meter.fftSize = 32768; __all.push(this); } };
  const conn = AudioNode.prototype.connect; AudioNode.prototype.connect = function (d, ...r){ if (d && d === this.context.destination && this.context.meter) conn.call(this, this.context.meter); return conn.call(this, d, ...r); };
  window.__breakIt = (state, wakes) => { const c = __all[__all.length - 1]; let st = state; const real = c.suspend.bind(c); real();
    Object.defineProperty(c, 'state', { configurable: true, get: () => st });
    c.resume = () => { if (!wakes) return new Promise(() => {}); delete c.state; delete c.resume; return c.resume(); }; };
  window.__loud = async () => { __bj.Sound.play('chip', 100, 3, 80); await new Promise(r => setTimeout(r, 450)); const c = __all[__all.length - 1], d = new Float32Array(32768); c.meter.getFloatTimeDomainData(d); return +Math.max(...d.map(Math.abs)).toFixed(3); };
  window.__open = () => __all.filter(c => c.state !== 'closed').length; };
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=user-gesture-required'] }), errs = [];
  const start = async () => { const ctx = await b.newContext({ viewport: { width: 390, height: 797 }, isMobile: true, hasTouch: true }); const p = await ctx.newPage();
    p.on('pageerror', e => errs.push(e.message)); await p.addInitScript(SPY); await p.route(/fonts/, r => r.abort()); await p.goto(url); await p.waitForTimeout(1200); await p.evaluate(() => __bj.hideSheets());
    await tap(p); await p.waitForTimeout(900); return p; };
  const tap = p => p.touchscreen.tap(195, 330), loud = p => p.evaluate(() => __loud());
  const twoTaps = async p => { await tap(p); await p.waitForTimeout(900); await tap(p); await p.waitForTimeout(500); };
  let p = await start(); let v = await loud(p); check('worksToBeginWith', v > 0.02, v);
  for (let i = 0; i < 5; i++){ await tap(p); await p.waitForTimeout(800); } check('leftAloneWhenFine', (await p.evaluate(() => __all.length)) === 1, await p.evaluate(() => __all.length));
  for (const [name, state, wakes] of [['interruptedThenWakes', 'interrupted', true], ['interruptedForGood', 'interrupted', false], ['suspendedForGood', 'suspended', false], ['saysOnButStopped', 'running', false], ['closed', 'closed', false]]){
    p = await start(); await p.evaluate(([s, w]) => __breakIt(s, w), [state, wakes]); await p.waitForTimeout(400);
    const during = await loud(p); await twoTaps(p); v = await loud(p); check(name, v > 0.02, { during, after: v }); }
  p = await start(); await p.evaluate(() => { for (const s of ['hidden', 'visible']){ Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => s }); document.dispatchEvent(new Event('visibilitychange', { bubbles: true })); } });
  await tap(p); await p.waitForTimeout(500); v = await loud(p); let n = await p.evaluate(() => [__all.length, __open()]); check('backFromAnotherApp', v > 0.02 && n[0] === 2 && n[1] === 1, { v, n });
  p = await start(); await p.tap('#muteBtn'); await p.waitForTimeout(400); const off = await loud(p); await p.tap('#muteBtn'); await p.waitForTimeout(500); v = await loud(p); n = await p.evaluate(() => [__all.length, __open()]);
  check('speakerButtonStartsItAfresh', off === 0 && v > 0.02 && n[0] === 2 && n[1] === 1, { off, v, n });
  check('noErrors', !errs.length, errs);
  await b.close(); fs.unlinkSync(dir + '/soundback-page.html');
  console.log(JSON.stringify(out, null, 1)); console.log(fails.length ? 'FAIL: ' + fails.join(', ') : 'PASS'); process.exit(fails.length ? 1 : 0);
})();
