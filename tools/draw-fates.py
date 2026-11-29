# Four cartoon illustrations for the juice man's game-over screens, one shared style:
# a round scene on a soft backdrop, dark ink outlines, flat colours with one shade each.
INK = '#2b1e16'
def card(bg, body, ring='#f0e3c4'):
    return f'''<svg viewBox="0 0 140 140" width="150" height="150" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
<defs><clipPath id="c"><circle cx="70" cy="70" r="64"/></clipPath></defs>
<circle cx="70" cy="70" r="64" fill="{bg}"/>
<g clip-path="url(#c)">{body}</g>
<circle cx="70" cy="70" r="64" fill="none" stroke="{ring}" stroke-width="4"/></svg>'''

# 1) beaten up: a cartoon face with a black eye, a plaster on the forehead, a lump and stars
beat = card('#7a9bb8', f'''
<ellipse cx="70" cy="132" rx="52" ry="22" fill="#5f7f9c"/>
<path d="M42 132 Q44 108 70 106 Q96 108 98 132 Z" fill="#c4553f" stroke="{INK}" stroke-width="3"/>
<circle cx="70" cy="72" r="34" fill="#f1c7a1" stroke="{INK}" stroke-width="3"/>
<path d="M38 66 Q40 36 70 36 Q100 36 102 64 Q92 50 72 48 Q50 48 38 66 Z" fill="#6b4a33" stroke="{INK}" stroke-width="3" stroke-linejoin="round"/>
<circle cx="84" cy="46" r="7" fill="#f1c7a1" stroke="{INK}" stroke-width="2.5"/>
<g transform="rotate(-20 58 50)"><rect x="46" y="45" width="24" height="9" rx="3" fill="#f4e6c8" stroke="{INK}" stroke-width="2"/><rect x="54" y="46.5" width="8" height="6" fill="#e8d4ae"/></g>
<g transform="rotate(25 58 50)"><rect x="46" y="45" width="24" height="9" rx="3" fill="#f4e6c8" stroke="{INK}" stroke-width="2"/></g>
<ellipse cx="57" cy="72" rx="11" ry="10" fill="#6c4a8c" opacity=".85"/>
<path d="M52 72 Q57 76 62 72" fill="none" stroke="{INK}" stroke-width="3" stroke-linecap="round"/>
<circle cx="83" cy="71" r="4" fill="{INK}"/>
<path d="M77 63 L89 61" stroke="{INK}" stroke-width="2.5" stroke-linecap="round"/>
<path d="M60 92 Q70 86 82 93" fill="none" stroke="{INK}" stroke-width="3" stroke-linecap="round"/>
<path d="M66 90 l3 4 3 -4" fill="#fff" stroke="{INK}" stroke-width="1.5"/>
<ellipse cx="44" cy="82" rx="5" ry="3.5" fill="#e88f7c" opacity=".7"/>
<g fill="#ffd34d" stroke="{INK}" stroke-width="1.8" stroke-linejoin="round">
<path d="M28 34 l3 6 6 1 -5 4 1 6 -5 -3 -5 3 1 -6 -5 -4 6 -1 z"/>
<path d="M106 28 l2.4 4.8 4.8 .8 -4 3.2 .8 4.8 -4 -2.4 -4 2.4 .8 -4.8 -4 -3.2 4.8 -.8 z"/>
<path d="M114 60 l2 4 4 .6 -3.2 2.6 .8 4 -3.6 -2 -3.6 2 .8 -4 -3.2 -2.6 4 -.6 z"/></g>''')

# 2) an empty plaster cast bent at the elbow, signed, lying on its shadow
cast = card('#d98c5f', f'''
<ellipse cx="74" cy="112" rx="46" ry="9" fill="#b86e45"/>
<path d="M30 96 L66 96 Q80 96 82 82 L86 36" fill="none" stroke="{INK}" stroke-width="27" stroke-linecap="butt" stroke-linejoin="round"/>
<path d="M30 96 L66 96 Q80 96 82 82 L86 36" fill="none" stroke="#f7f4ec" stroke-width="21" stroke-linecap="butt" stroke-linejoin="round"/>
<path d="M33 101 L66 101 Q85 101 87 82 L91 40" fill="none" stroke="#dcd6c8" stroke-width="6" stroke-linejoin="round"/>
<ellipse cx="30" cy="96" rx="5" ry="12" fill="#e9e4d8" stroke="{INK}" stroke-width="3"/>
<ellipse cx="30" cy="96" rx="2.6" ry="8" fill="#4b3a2e"/>
<ellipse cx="86" cy="36" rx="12.5" ry="5" fill="#e9e4d8" stroke="{INK}" stroke-width="3" transform="rotate(5 86 36)"/>
<ellipse cx="86" cy="36" rx="8.5" ry="2.8" fill="#4b3a2e" transform="rotate(5 86 36)"/>
<path d="M44 90 q4 -4 8 0 q4 4 8 0" fill="none" stroke="#3b6fb6" stroke-width="2" stroke-linecap="round"/>
<path d="M78 56 q3 4 1 8 M83 58 l-6 5" fill="none" stroke="#c4433a" stroke-width="2" stroke-linecap="round"/>
<path d="M76 74 c2 -3 6 -3 5 1 c-1 3 -5 2 -3 -1" fill="none" stroke="#2f8a57" stroke-width="2" stroke-linecap="round"/>
<path d="M50 99 h10" stroke="#9a948a" stroke-width="1.5" stroke-linecap="round"/>''')

# 3) an empty wheelchair, side view
wc = card('#8fb38a', f'''
<ellipse cx="72" cy="118" rx="44" ry="7" fill="#6f946a"/>
<path d="M50 40 L50 78 L92 78" fill="none" stroke="{INK}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>
<path d="M50 40 L50 78 L92 78" fill="none" stroke="#6b7a8c" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>
<path d="M44 38 L56 38" stroke="{INK}" stroke-width="7" stroke-linecap="round"/>
<path d="M44 38 L56 38" stroke="#2f2f35" stroke-width="3.5" stroke-linecap="round"/>
<rect x="50" y="44" width="10" height="32" rx="3" fill="#c4553f" stroke="{INK}" stroke-width="2.5"/>
<rect x="56" y="70" width="38" height="9" rx="3" fill="#c4553f" stroke="{INK}" stroke-width="2.5"/>
<path d="M92 78 L104 102 L114 102" fill="none" stroke="{INK}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>
<path d="M92 78 L104 102 L114 102" fill="none" stroke="#6b7a8c" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
<circle cx="60" cy="90" r="27" fill="none" stroke="{INK}" stroke-width="8"/>
<circle cx="60" cy="90" r="27" fill="none" stroke="#3a3a42" stroke-width="4.5"/>
<circle cx="60" cy="90" r="21" fill="none" stroke="#b9c2cc" stroke-width="2.5"/>
<g stroke="#b9c2cc" stroke-width="1.6"><path d="M60 69v42M39 90h42M45 75l30 30M75 75l-30 30"/></g>
<circle cx="60" cy="90" r="4" fill="#6b7a8c" stroke="{INK}" stroke-width="2"/>
<circle cx="104" cy="110" r="7" fill="#3a3a42" stroke="{INK}" stroke-width="3"/>
<circle cx="104" cy="110" r="2" fill="#b9c2cc"/>''')

# 4) a shallow grave in the desert at dusk: a dug hole, a shovel, a saguaro, a sunset and a far mesa
grave = card('#f0a35e', f'''
<rect x="0" y="0" width="140" height="80" fill="#f2b36b"/>
<rect x="0" y="0" width="140" height="40" fill="#e98b5a"/>
<circle cx="96" cy="70" r="18" fill="#ffd97a"/>
<path d="M0 76 L18 60 L40 60 L52 76 Z" fill="#b5603e"/>
<path d="M0 78 Q70 70 140 78 L140 140 L0 140 Z" fill="#e5b77a"/>
<path d="M0 96 Q70 88 140 98 L140 140 L0 140 Z" fill="#d9a466"/>
<path d="M86 114 Q88 98 104 98 Q122 98 126 114 Z" fill="#c38c50"/><path d="M86 114 Q88 98 104 98 Q122 98 126 114" fill="none" stroke="{INK}" stroke-width="2.5" stroke-linecap="round"/>
<ellipse cx="62" cy="110" rx="26" ry="8" fill="#4a3324" stroke="{INK}" stroke-width="3"/>
<ellipse cx="62" cy="108" rx="20" ry="4.5" fill="#2e2018"/>
<path d="M26 112 q4 -6 10 -2 M86 106 q4 -5 9 -1" fill="none" stroke="#b9884f" stroke-width="2.5" stroke-linecap="round"/>
<g transform="rotate(14 104 76)"><rect x="102" y="52" width="4.5" height="40" rx="2" fill="#8a5a33" stroke="{INK}" stroke-width="2"/>
<path d="M97 52 h14" stroke="{INK}" stroke-width="5" stroke-linecap="round"/><path d="M97 52 h14" stroke="#8a5a33" stroke-width="2.5" stroke-linecap="round"/>
<path d="M98 92 h13 l-2 12 q-4.5 6 -9 0 z" fill="#9aa3ad" stroke="{INK}" stroke-width="2.5"/></g>
<g stroke="{INK}" stroke-width="3" stroke-linejoin="round" fill="#4f9a52">
<path d="M26 104 L26 52 Q26 44 32 44 Q38 44 38 52 L38 104 Z"/>
<path d="M26 82 L18 82 Q12 82 12 76 L12 64 Q12 59 16 59 Q20 59 20 64 L20 74 L26 74 Z"/>
<path d="M38 76 L44 76 L44 60 Q44 55 48 55 Q52 55 52 60 L52 78 Q52 84 46 84 L38 84 Z"/></g>
<path d="M32 50 V100 M16 63 v10 M48 60 v16" stroke="#3b7d3f" stroke-width="2" stroke-linecap="round"/>''', ring='#f0e3c4')

open('fates.html','w').write('<!doctype html><meta charset=utf8><body style="margin:0;background:#2d3530;display:flex;gap:24px;padding:24px">' + ''.join(f'<div>{x}</div>' for x in (beat, cast, wc, grave)) + '</body>')
import json; json.dump({'beat':beat,'cast':cast,'wc':wc,'grave':grave}, open('fates.json','w'))
