"""Builds the installable, offline copy of the game.

Reads the game page (the same file published as the Claude artifact) and writes
index.html with a proper head, home-screen settings for iPhone, and the
offline helper registered. Run:  python3 tools/build.py <path-to-game.html>
"""
import hashlib
import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
src = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else ROOT / "tools" / "game.html").read_text()

split = src.index('<div id="app">')
head_part, body_part = src[:split], src[split:]

# The Claude viewer pads the page for the iPhone notch; a home-screen app must do it itself.
fixes = [
    # From the home screen: clear of the clock bar and the fade iOS draws under it. In a browser tab the browser's own bars
    # do that, so only the game's normal 8px margin (Mike, 2026-12-24; it was 44px everywhere).
    ("  padding-block:8px 6px;\n}", "  padding-block:calc(env(safe-area-inset-top, 0px) + 20px) 6px;\n}\nhtml.in-tab #app{padding-top:calc(env(safe-area-inset-top, 0px) + 8px)}"
     # The browser's own bar shrinks and grows; the game keeps the height it has with that bar at its largest, so nothing on
     # it moves (Mike, 2026-12-25: "the buttons ... should remain stationary"). The rail's felt fills whatever is left below.
     "\n@supports (height:100svh){ html.in-tab #app{height:100svh} @media (orientation:portrait){ html.in-tab #ctl{padding-bottom:4px} } }"),
    ("#ctl{border-top:2px solid transparent;padding:8px 0 calc(4px + env(safe-area-inset-bottom, 0px));",
     "#ctl{border-top:2px solid transparent;padding:8px 0 calc(4px + var(--home-bar, env(safe-area-inset-bottom, 0px)));"),
    ("  -webkit-tap-highlight-color:transparent; overflow:hidden;",
     "  -webkit-tap-highlight-color:transparent; overflow:hidden; margin:0;\n  -webkit-user-select:none; user-select:none; -webkit-touch-callout:none; overscroll-behavior:none; position:fixed; inset:0;"),
]
for old, new in fixes:
    if head_part.count(old) != 1:
        raise SystemExit("Expected exactly one: " + old)
    head_part = head_part.replace(old, new)

page = f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<script>
// The page never gets stuck zoomed in (Mike, 2026-12-28: a zoomed-in table on an iPhone 17 Pro, its sides cut off).
// First in the page, so the password screen, the videos and the loading moment are covered too. iPhones ignore the page's
// own zoom setting, so two-finger zooming is stopped here. If the page is zoomed anyway, it is put back to normal size,
// and until then pinching is allowed again, so a player can always pinch back out.
(function () {{
  var v = window.visualViewport, fingers = 0, tries = 0, timer = 0;
  function zoomed() {{ return !!v && v.scale > 1.01; }}
  function stop(e) {{ if (e.cancelable && !zoomed()) e.preventDefault(); }}
  ['gesturestart', 'gesturechange'].forEach(function (n) {{ document.addEventListener(n, stop, {{ passive: false }}); }});
  ['touchstart', 'touchmove'].forEach(function (n) {{
    document.addEventListener(n, function (e) {{ fingers = e.touches.length; if (fingers > 1) stop(e); }}, {{ passive: false, capture: true }});
  }});
  ['touchend', 'touchcancel'].forEach(function (n) {{
    document.addEventListener(n, function (e) {{ fingers = e.touches.length; if (!fingers) look(); }}, {{ passive: true, capture: true }});
  }});
  function look() {{ clearTimeout(timer); timer = setTimeout(fix, 250); }}
  function fix() {{
    var z = zoomed(), m = document.querySelector('meta[name=viewport]');
    document.documentElement.classList.toggle('vw-zoomed', z);
    if (!z) {{ tries = 0; return; }}
    if (fingers || !m || tries >= 4) return;   // never under a finger, and never over and over
    tries++;
    // A changed starting size (by a hair) makes the browser lay the page out again at that size; the same one is ignored.
    var was = m.getAttribute('data-was') || m.content;
    m.setAttribute('data-was', was);
    m.content = 'width=device-width,initial-scale=1.0001,minimum-scale=1,maximum-scale=1.0001,viewport-fit=cover';
    setTimeout(function () {{ m.content = was; look(); }}, 120);
  }}
  if (v) v.addEventListener('resize', look);
  ['load', 'pageshow', 'orientationchange'].forEach(function (n) {{ addEventListener(n, look); }});
}})();
</script>
<script src="move.js"></script>
<script src="lock.js"></script>
<script src="opening.js"></script>
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover">
<meta name="robots" content="noindex, nofollow">
<meta name="vw-build" content="BUILD-MARK">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black">
<meta name="apple-mobile-web-app-title" content="Vegas Whale">
<!-- Link preview when the game's address is shared (Mike, 2026-12-20): the home-screen icon, as on the install page. -->
<meta property="og:title" content="Vegas Whale">
<meta property="og:description" content="Casino blackjack on your phone. Walk in with $3,000 and climb from Guppy to Super Whale.">
<meta property="og:image" content="https://playvegaswhale.com/icon-512.png?v=j4">
<meta property="og:url" content="https://playvegaswhale.com/">
<meta name="twitter:card" content="summary">
<meta name="theme-color" content="#09362b">
<link rel="manifest" href="manifest.webmanifest">
<link rel="apple-touch-icon" href="icon-180.png">
<link rel="icon" href="icon-192.png">
<style>[hidden]{{display:none!important}}</style>
<script>
// Opened in a browser tab, not from the home screen: less space above the top bar (the in-tab rule on #app).
if (navigator.standalone !== true && !matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches) document.documentElement.classList.add('in-tab');
</script>
{head_part.strip()}
</head>
<body>
{body_part.strip()}
<script>
// Some iPhones draw a home-screen app under the clock but give it a screen one clock-bar
// shorter, so the home bar falls in the part already cut off. In exactly that case the
// margin kept for the home bar is wasted: drop it.
(function () {{
  var standalone = navigator.standalone === true || (window.matchMedia && matchMedia('(display-mode: standalone)').matches);
  if (!standalone) return;
  var probe = document.createElement('div');
  probe.style.cssText = 'position:fixed;top:0;left:0;width:0;height:env(safe-area-inset-top,0px);visibility:hidden;pointer-events:none';
  document.body.appendChild(probe);
  function check() {{
    var top = probe.getBoundingClientRect().height;
    var portrait = innerHeight > innerWidth;
    var full = portrait ? Math.max(screen.width, screen.height) : Math.min(screen.width, screen.height);
    var cutOff = full - innerHeight;
    var bug = top > 0 && cutOff > 0 && Math.abs(cutOff - top) <= 3;
    document.documentElement.style.setProperty('--home-bar', bug ? '0px' : 'env(safe-area-inset-bottom, 0px)');
    dispatchEvent(new Event('bj-fit'));
  }}
  check();
  addEventListener('resize', check);
  addEventListener('orientationchange', function () {{ setTimeout(check, 300); }});
}})();
if ('serviceWorker' in navigator) {{
  addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {{}}));
}}
</script>
</body>
</html>
"""
# The build mark: a fingerprint of this page, so a running game can tell when the site has a different one (the update
# check at the end of game.html, 2026-12-15). Made from the page itself, so it changes whenever the page does.
page = page.replace("BUILD-MARK", hashlib.sha256(page.encode()).hexdigest()[:16], 1)
(ROOT / "index.html").write_text(page)
print("wrote index.html", len(page), "bytes")
