// Draws the link-preview picture for the listing page (welcome/share.jpg, 1200x630): the icon, the name, "In development"
// and three real screens from welcome/shots/. Run after tools/welcome-shots.js:  node tools/welcome-share.js
// Change ?v= on share.jpg in welcome/index.html when the picture changes, so apps fetch the new one (2026-12-20).
const { chromium } = require('playwright'), path = require('path');
const root = path.join(__dirname, '..'), w = 'file://' + root + '/welcome/';
const html = `<!doctype html><html><head><meta charset=utf-8>
<link href="https://fonts.googleapis.com/css2?family=Lobster&family=IBM+Plex+Sans+Condensed:wght@600;700&display=block" rel="stylesheet">
<style>
*{box-sizing:border-box}body{margin:0;width:1200px;height:630px;overflow:hidden;position:relative;color:#f6f1ff;
  font-family:"IBM Plex Sans Condensed",sans-serif;background:radial-gradient(70% 90% at 30% 0%,#2a0c4d 0%,#07021a 70%) #07021a}
.line{position:absolute;left:0;right:0;top:486px;height:3px;background:#5ce1ff;box-shadow:0 0 10px #5ce1ff,0 0 30px #5ce1ffaa}
.left{position:absolute;left:64px;top:70px;width:560px}
.icon{width:150px;height:150px;border-radius:34px;display:block;box-shadow:0 0 0 2px #f4d07055,0 0 30px #ff7ad966,0 0 70px #7a3cff55}
h1{font:400 98px/1 Lobster,cursive;margin:26px 0 0;color:#fff;text-shadow:0 0 5px #fff,0 0 16px #ff7ad9,0 0 34px #ff7ad9}
.tag{font-size:34px;font-weight:600;margin:14px 0 0;line-height:1.2}
.row{display:flex;gap:14px;align-items:center;margin-top:62px}
.pill{padding:8px 18px;border-radius:999px;border:3px solid #ff7ad9;color:#ff7ad9;background:#07021a;font-weight:700;font-size:26px}
.note{font-size:26px;font-weight:600;color:#d6cbef}
.ph{position:absolute;width:236px;border-radius:26px;border:2px solid #4a2d80;box-shadow:0 18px 50px #000c}
</style></head><body><div class=line></div>
<div class=left><img class=icon src="${w}../icon-512.png"><h1>Vegas Whale</h1><p class=tag>Casino blackjack on your phone.<br>Climb from Guppy to Super Whale.</p>
<div class=row><span class=pill>In development</span><span class=note>Free · No real money</span></div></div>
<img class=ph src="${w}shots/3-best-move.webp" style="left:676px;top:96px;transform:rotate(-7deg)">
<img class=ph src="${w}shots/5-new-rank.webp" style="left:930px;top:96px;transform:rotate(7deg)">
<img class=ph src="${w}shots/1-blackjack.webp" style="left:800px;top:52px;z-index:2">
</body></html>`;
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1200, height: 630 } });
  require('fs').writeFileSync(root + '/welcome/.share.html', html);
  await p.goto('file://' + root + '/welcome/.share.html'); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(800);
  await p.screenshot({ path: root + '/welcome/share.jpg', type: 'jpeg', quality: 86 });
  require('fs').unlinkSync(root + '/welcome/.share.html');
  await b.close(); console.log('welcome/share.jpg written');
})();
