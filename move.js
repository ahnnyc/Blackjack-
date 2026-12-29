// The game's own address, playvegaswhale.com (Mike, 2026-12-28: "Can we rename the URL?", then "build the move").
// Phones keep a saved game under the address it was played at, so the two addresses hand it over:
//   - the old address, in a browser: goes to the new one, once the new one says it's there (site/worker.js answers at /here);
//   - the new address, the first time, with no game yet: asks the old one (carry/), which packs the save into the link to
//     arrive/. Only the part of a link after # is used, which browsers never send to a website.
// The save at the old address is only read, never changed. A copy on the home screen at the old address stays there and
// keeps working and updating: leaving it would open a browser window on top of the app.
(function () {
  var SITES = [
    { old: 'https://ahnnyc.github.io/Blackjack-/', now: 'https://playvegaswhale.com/' },
    { old: 'https://raw.githack.com/ahnnyc/Blackjack-/claude/new-address/', now: 'https://new.playvegaswhale.com/' }   // the preview of the move
  ];
  var here = location.href, site = null, side = '';
  SITES.forEach(function (s) { ['old', 'now'].forEach(function (k) { if (here.indexOf(s[k]) === 0) { site = s; side = k; } }); });
  window.vwMove = { site: site, side: side };
  if (!site || document.currentScript.hasAttribute('data-only-say')) return;   // carry/ and arrive/ only need to know where they are
  if (navigator.standalone === true || matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches) return;
  if (navigator.onLine === false) return;
  var root = document.documentElement, path = location.pathname.slice(new URL(site[side]).pathname.length).replace(/(^|\/)index\.html$/, '$1');
  function hide(ms) { root.style.visibility = 'hidden'; root.style.background = '#07021a'; setTimeout(show, ms); }
  function show() { root.style.visibility = ''; root.style.background = ''; }

  if (side === 'old') {
    var stop = new AbortController(), late = setTimeout(function () { stop.abort(); }, 3000);   // a slow answer never pulls a player off the table
    hide(1500);
    fetch(site.now + 'here', { cache: 'no-store', signal: stop.signal }).then(function (r) { return r.json(); }).then(function (a) {
      clearTimeout(late);
      if (a && a.here === 'vegas-whale') location.replace(site.now + path + location.search); else show();
    }).catch(show);
    return;
  }

  if (path !== '') return;   // only the game itself has a save to ask for
  if (location.hash === '#here') { history.replaceState(null, '', location.pathname + location.search); return; }
  try {
    if (localStorage.getItem('vw.arrived') || localStorage.getItem('cg.state.v3') || localStorage.getItem('cg.state.v2')) return;
    var asked = JSON.parse(localStorage.getItem('vw.asking') || '{}'), n = (asked.n || 0) + 1;
    if (n > 3) return;   // the old address isn't answering: play
    // a number only this browser knows, so a link made by someone else can't put a game here
    var key = Array.prototype.map.call(crypto.getRandomValues(new Uint8Array(16)), function (x) { return ('0' + x.toString(16)).slice(-2); }).join('');
    localStorage.setItem('vw.asking', JSON.stringify({ n: n, key: key }));
    // The game must not start while the old address is being asked: it would save a new $3,000 game, and that would be in the way
    // of the one coming. This turns the rest of the page into plain text, so nothing in it runs. If no answer comes, ask again.
    hide(60000);
    document.write('<plaintext style="display:none">');
    setTimeout(function () { location.reload(); }, 12000);
    location.replace(site.old + 'carry/?key=' + key + '&q=' + encodeURIComponent(location.search));
  } catch (e) { show(); }   // nothing can be kept on this phone anyway
})();
