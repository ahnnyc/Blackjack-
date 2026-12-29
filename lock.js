// OFF since 2026-12-28 (Mike: "remove the password screen"): KEY is empty, so nobody is asked. Kept so it can be put back.
// The password screen (Mike, 2026-12-13: "password protect the web page so that people can't stumble across the page
// and download the app", then "Go with the password screen inside the page").
// A light lock: it stops someone who finds the address, not someone who reads the code on GitHub.
// Each phone asks once and remembers. A phone that already has a game saved is let straight in, so players who had the
// game before the lock never see it. Capitals and spaces don't matter (phones capitalise the first letter; a phrase may be typed with or without spaces).
// To put a password back, or change it: put the SHA-256 of the new password, in lower case with the spaces taken out, in KEY, and change VERSION in sw.js.
// Not shown on this computer (localhost), so the checks in tools/ open the game as before; lock-test.js uses 127.0.0.1.
(function () {
  var KEY = '';   // empty = no password asked (Mike, 2026-12-28: "remove the password screen")
  var OK = 'vw-unlocked';
  if (!KEY || location.hostname === 'localhost') return;
  try {
    if (localStorage.getItem(OK) === KEY || localStorage.getItem('cg.state.v2') || localStorage.getItem('cg.state.v3')) return;
  } catch (e) { return; }
  if (!(window.crypto && crypto.subtle && window.TextEncoder)) return;   // can't check the word: let them in

  var root = document.documentElement;
  root.classList.add('vw-locked');
  var css = document.createElement('style');
  css.textContent =
    'html.vw-locked body>*:not(#vw-lock){display:none!important}' +
    'html.vw-locked,html.vw-locked body{background:#07021a!important;overflow:hidden!important}' +
    '#vw-lock{position:fixed;inset:0;z-index:2147483647;display:flex;align-items:center;justify-content:center;' +
      'padding:calc(env(safe-area-inset-top,0px) + 20px) 18px calc(env(safe-area-inset-bottom,0px) + 20px);' +
      'background:radial-gradient(120% 60% at 50% 0%,#2a0c4d 0%,#07021a 60%) #07021a;color:#f6f1ff;' +
      'font:400 18px/1.45 "IBM Plex Sans Condensed",system-ui,-apple-system,"Segoe UI",sans-serif;-webkit-user-select:auto;user-select:auto}' +
    '#vw-lock form{width:100%;max-width:400px;text-align:center}' +
    '#vw-lock img{width:104px;height:104px;border-radius:24px;display:block;margin:0 auto 14px;box-shadow:0 0 0 2px #f4d07055,0 0 28px #ff7ad966}' +
    '#vw-lock h1{font:400 44px/1.05 Lobster,"Brush Script MT",cursive;margin:0 0 8px;color:#fff;text-shadow:0 0 4px #fff,0 0 12px #ff7ad9,0 0 26px #ff7ad9}' +
    '#vw-lock p{margin:0 0 16px;color:#d6cbef;font-size:18px}' +
    '#vw-lock label{display:block;text-align:left;font-weight:700;font-size:18px;margin-bottom:6px;color:#f6f1ff}' +
    '#vw-lock input{width:100%;box-sizing:border-box;min-height:56px;padding:12px 14px;border-radius:12px;border:2px solid #8f73c9;' +
      'background:#0d0524;color:#f6f1ff;font:inherit;font-size:20px}' +
    '#vw-lock input:focus{outline:3px solid #fff;outline-offset:2px}' +
    '#vw-lock button{width:100%;min-height:58px;margin-top:14px;border-radius:14px;border:2px solid #f4d070;background:#f4d070;' +
      'color:#1a0b2e;font:inherit;font-weight:700;font-size:21px;cursor:pointer}' +
    '#vw-lock button:focus-visible{outline:3px solid #fff;outline-offset:3px}' +
    '#vw-lock .msg{min-height:1.5em;margin:12px 0 0;font-weight:700;color:#f6f1ff}';
  document.head.appendChild(css);

  var icon = /\/install\/$|\/install\/index\.html$/.test(location.pathname) ? '../icon-192.png' : 'icon-192.png';

  function show() {
    var box = document.createElement('div');
    box.id = 'vw-lock';
    box.innerHTML =
      '<form autocomplete="off" novalidate>' +
        '<img src="' + icon + '" alt="">' +
        '<h1>Vegas Whale</h1>' +
        '<p>This game is private. Enter the password you were given.</p>' +
        '<label for="vw-pw">Password</label>' +
        '<input id="vw-pw" type="password" autocapitalize="none" autocorrect="off" spellcheck="false" enterkeyhint="go">' +
        '<button type="submit">Enter</button>' +
        '<p class="msg" role="status" aria-live="polite"></p>' +
      '</form>';
    document.body.appendChild(box);
    var form = box.querySelector('form'), input = box.querySelector('input'), msg = box.querySelector('.msg');
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var word = input.value.replace(/\s+/g, '').toLowerCase();   // spaces anywhere and capitals don't matter
      if (!word) { msg.textContent = 'Type the password first.'; input.focus(); return; }
      crypto.subtle.digest('SHA-256', new TextEncoder().encode(word)).then(function (buf) {
        var hex = Array.prototype.map.call(new Uint8Array(buf), function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
        if (hex === KEY) {
          try { localStorage.setItem(OK, KEY); } catch (err) {}
          root.classList.remove('vw-locked');
          box.remove();
          dispatchEvent(new Event('resize'));   // the game sizes itself to the screen; it was hidden until now
        } else {
          msg.textContent = 'That isn’t the password. Try again.';
          input.select();
        }
      });
    });
    setTimeout(function () { input.focus(); }, 50);
  }
  if (document.body) show(); else document.addEventListener('DOMContentLoaded', show);
})();
