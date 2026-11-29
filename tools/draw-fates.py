# The juice man's endings as game pieces: casino chips in the game's own chip style (a coloured chip with dashed white
# edge spots and a cream inlay), each with one simple dark icon. Darker chip, worse ending.
import json, math
INK = '#2a1f17'
def chip(uid, color, edge, icon):
    spots = ''.join(f'<rect x="-5" y="-60" width="10" height="13" rx="2" fill="#f6f1e4" transform="rotate({a})"/>' for a in range(0, 360, 45))
    return (f'<svg viewBox="-64 -64 128 128" width="150" height="150" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">'
            f'<defs><radialGradient id="{uid}-g" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#fff" stop-opacity=".22"/><stop offset="1" stop-color="#000" stop-opacity=".18"/></radialGradient></defs>'
            f'<circle r="62" fill="#000" opacity=".35" cy="3"/>'
            f'<circle r="61" fill="{color}"/>{spots}'
            f'<circle r="61" fill="url(#{uid}-g)"/>'
            f'<circle r="44" fill="none" stroke="{edge}" stroke-width="2" stroke-dasharray="3 4"/>'
            f'<circle r="40" fill="#f6f1e4"/><circle r="40" fill="none" stroke="{edge}" stroke-width="2.5"/>'
            f'<g transform="scale(.8)" fill="none" stroke="{INK}" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round">{icon}</g></svg>')

# 1) broken sunglasses: two dark lenses, one cracked
glasses = f'''
<path d="M-30 -8 h22 q3 0 3 3 l-2 12 q-1 6 -7 6 h-10 q-6 0 -7 -6 l-2 -12 q0 -3 3 -3 z" fill="{INK}"/>
<path d="M8 -8 h22 q3 0 3 3 l-2 12 q-1 6 -7 6 h-10 q-6 0 -7 -6 l-2 -12 q0 -3 3 -3 z" fill="{INK}"/>
<path d="M-5 -4 q5 -4 10 0"/>
<path d="M-31 -6 l-6 -3 M31 -6 l5 -2 l3 6"/>
<path d="M-19 -6 l2 6 l-5 4 l3 6 M-17 0 l6 -2 M-20 4 l-6 1" stroke="#f6f1e4" stroke-width="1.6"/>
<path d="M14 -4 l6 -2" stroke="#f6f1e4" stroke-width="2" opacity=".5"/>'''

# 2) a long arm cast, empty, bent at the elbow like an arm: a thick upper arm, a rounded elbow, a forearm narrowing
#    to the wrist, a flatter hand piece with a thumb hole, padding folded over both open ends, the wrap's bands
CAST = "M-27 -32 L-9 -32 L-8 -2 Q-7 6 1 6 L18 5 L22 4 L32 4 L33 18 L22 18 L16 19 L0 21 Q-27 23 -27 -4 Z"
cast = f'''
<path d="{CAST}" fill="#8fb4d8"/>
<g clip-path="none" stroke-width="1.5" opacity=".5"><path d="M-27 -20 L-8 -24 M-27 -9 L-8 -13 M-25 4 L-8 -1 M-10 21 L-4 6 M4 21 L8 6 M14 19 L17 5"/></g>
<path d="{CAST}"/>
<path d="M-27 -32 L-9 -32 L-9 -27 L-27 -27 Z" fill="#f6f1e4" stroke-width="2.6"/>
<path d="M32 4 L33 18 L28.5 18 L28 4 Z" fill="#f6f1e4" stroke-width="2.6"/>
<ellipse cx="22.5" cy="8.6" rx="3.4" ry="2.2" fill="#f6f1e4" stroke-width="2"/>'''

# 3) an empty wheelchair
wheel = '''
<circle cx="-6" cy="12" r="18"/>
<circle cx="-6" cy="12" r="2.5" fill="#2a1f17"/>
<path d="M-18 -26 L-14 -26 L-12 -2 L14 -2 L20 22 L26 22"/>
<path d="M-12 -2 L-10 12 M14 -2 L12 4"/>
<circle cx="22" cy="28" r="3.5"/>'''

# 4) a shallow grave by a cactus: the ground, a dark dug hole, a heap of dirt with a shovel stuck in it
grave = f'''
<path d="M-38 20 H38"/>
<ellipse cx="-2" cy="20" rx="17" ry="6" fill="{INK}"/>
<path d="M16 20 Q22 8 34 20 Z" fill="#c8a072"/>
<path d="M25 12 L29 -24 M24 -27 h10" stroke-width="3.4"/>
<path d="M22 9 l7 1 l-1 8 q-4 3 -7 -1 z" fill="{INK}" stroke-width="2.2"/>
<path d="M-30 20 V-14 q0 -6 5 -6 q5 0 5 6 V20 Z" fill="#7fae74"/>
<path d="M-30 4 h-5 q-4 0 -4 -4 v-8 q0 -3 3 -3 q3 0 3 3 v6 h3 Z" fill="#7fae74"/>
<path d="M-20 -2 h4 v-10 q0 -3 3 -3 q3 0 3 3 v10 q0 4 -4 4 h-6 Z" fill="#7fae74"/>'''

art = {'beat': chip('f1', '#c98a2b', '#9a6418', glasses), 'cast': chip('f2', '#c25a2c', '#8f3c19', cast),
       'wc': chip('f3', '#9b2c2c', '#6b1b1b', wheel), 'grave': chip('f4', '#26262a', '#5a5a62', grave)}
json.dump(art, open('chips.json', 'w'))
open('chips.html', 'w').write('<!doctype html><meta charset=utf8><body style="margin:0;background:#2d3530;display:flex;gap:24px;padding:24px">' + ''.join(f'<div>{v}</div>' for v in art.values()) + '</body>')
