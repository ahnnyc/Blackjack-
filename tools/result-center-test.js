// The result box after a hand (Mike, 2026-12-29): a push reads just "Push", no equal sign and no $0, and the line under it is centered inside
// the box however long it is, on narrow phones too. Also the Welcome back list: "Prestige" once, as the heading.
// Usage: node tools/result-center-test.js
const { chromium } = require('playwright');
const url = require('./page')('rc-page.html', { rules: { fence: false, warn: false },
  hook: 'window.__bj = { get S(){ return S; }, set R(v){ R = v; }, render, hideSheets, rankMap };' });
(async () => {
  const fails = [], check = (n, ok, got) => { if (!ok) { fails.push(n); console.log("FAIL " + n, JSON.stringify(got)); } };
  const b = await chromium.launch();
  for (const w of [320,360,375,390,430]){
  const p = await (await b.newContext({ viewport: { width: w, height: 780 }, deviceScaleFactor: 2, isMobile: true, reducedMotion: 'reduce' })).newPage();
  await p.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
  await p.goto(url); await p.waitForTimeout(900); if (await p.isVisible('#bankStart')) await p.click('#bankStart'); await p.waitForTimeout(300);
  for (const note of ['+150 prestige toward Barracuda, from day 2.','No prestige this hand: wrong move.','+12,345 prestige toward Super Whale.','+1,234,567 prestige toward Moby Dick.']){
    const r = await p.evaluate(note => { __bj.hideSheets(); __bj.S.round=null;
      const h={cards:[{c:9},{c:22}],bet:25,r:'push',ret:25}; __bj.R={phase:'done',paid:true,net:0,hands:[h],dealer:[{c:9},{c:22}],hole:false,rankNote:note,ins:0,active:0}; __bj.render();
      const bn=document.getElementById('banner').getBoundingClientRect(), g=document.createRange(); g.selectNodeContents(document.getElementById('bannerRank')); const t=g.getBoundingClientRect();
      const q=document.createRange(); q.selectNodeContents(document.getElementById("bannerBig")); const w=q.getBoundingClientRect();
      return { wl: w.left-bn.left, wr: bn.right-w.right, left: +(t.left-bn.left).toFixed(1), right: +(bn.right-t.right).toFixed(1), text: document.getElementById("bannerBig").textContent + document.getElementById("bannerAmt").textContent }; }, note);
    check(w + ' centered: ' + note, r.left >= 10 && Math.abs(r.left - r.right) <= 1.5, r); check(w + ' push words', r.text === 'Push' && Math.abs(r.wl - r.wr) <= 1.5, r);
  }
  const m = await p.evaluate(() => { const d = document.createElement('div'); d.innerHTML = __bj.rankMap(); document.body.append(d); const o = { head: d.querySelector('.rh').innerText.trim(), rows: [...d.querySelectorAll('[role=listitem]')].map(x => x.innerText) }; d.remove(); return o; });
  check(w + ' list heading', m.head === 'Prestige' && m.rows.length === 10 && !m.rows.some(x => /prestige/i.test(x)), m);
  }
  await b.close(); require('fs').unlinkSync(__dirname + '/rc-page.html'); console.log(fails.length ? 'FAIL ' + fails.length : 'PASS all'); process.exit(fails.length ? 1 : 0);
})();
