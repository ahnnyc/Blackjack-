# The juice man's endings, illustrated: soft shading, light and texture, no thick cartoon outlines.
import math, json, random
W, H = 160, 120
def frame(uid, defs, body):
    return (f'<svg viewBox="0 0 {W} {H}" width="208" height="156" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">'
            f'<defs><clipPath id="{uid}-c"><rect width="{W}" height="{H}" rx="14"/></clipPath>'
            f'<filter id="{uid}-b" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="3"/></filter>{defs}</defs>'
            f'<g clip-path="url(#{uid}-c)">{body}</g>'
            f'<rect x="1" y="1" width="{W-2}" height="{H-2}" rx="13" fill="none" stroke="#e9dcbc" stroke-opacity=".55" stroke-width="2"/></svg>')
def pts(p): return ' '.join(f'{x:.1f},{y:.1f}' for x, y in p)

# ---------- 1) broken sunglasses on a parking-garage floor ----------
rnd = random.Random(4)
speck = ''.join(f'<circle cx="{rnd.uniform(0,W):.1f}" cy="{rnd.uniform(0,H):.1f}" r="{rnd.uniform(.3,.9):.2f}" fill="{rnd.choice(["#77797d","#2f3134","#88898c"])}" opacity=".55"/>' for _ in range(260))
lens = lambda x: f'M{x} 50 Q{x} 44 {x+6} 44 L{x+38} 44 Q{x+44} 44 {x+43} 50 L{x+40} 68 Q{x+38} 76 {x+30} 76 L{x+12} 76 Q{x+3} 76 {x+2} 68 Z'
cracks = ('<g stroke="#eef3f7" stroke-width=".9" fill="none" stroke-linecap="round" opacity=".9">'
          '<path d="M44 58 L34 47 M44 58 L27 61 M44 58 L37 73 M44 58 L52 46 M44 58 L57 66 M44 58 L48 74"/>'
          '<path d="M38 52 l4 3 M33 64 l5 -2 M50 51 l-3 4 M53 64 l-4 -3" stroke-width=".6"/>'
          '<path d="M40 54 Q44 52 48 55 Q49 60 45 62 Q40 61 40 54 Z" stroke-width=".7"/></g>')
sun = frame('f1', '''
<linearGradient id="f1-floor" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6a6b6e"/><stop offset="1" stop-color="#3d3e41"/></linearGradient>
<linearGradient id="f1-lens" x1="0" y1="0" x2=".4" y2="1"><stop offset="0" stop-color="#3a4656"/><stop offset=".55" stop-color="#141820"/><stop offset="1" stop-color="#262c36"/></linearGradient>
<linearGradient id="f1-frame" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3b3530"/><stop offset="1" stop-color="#0f0d0c"/></linearGradient>
<radialGradient id="f1-light" cx=".7" cy=".1" r=".9"><stop offset="0" stop-color="#fff" stop-opacity=".18"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>''',
f'''<rect width="{W}" height="{H}" fill="url(#f1-floor)"/>{speck}
<path d="M-10 102 L170 86 L170 94 L-10 110 Z" fill="#c9a43a" opacity=".55"/>
<path d="M20 101 l8 -1 M70 96 l12 -1 M120 91 l9 -1" stroke="#3d3e41" stroke-width="2" opacity=".5"/>
<rect width="{W}" height="{H}" fill="url(#f1-light)"/>
<ellipse cx="80" cy="82" rx="58" ry="9" fill="#000" opacity=".45" filter="url(#f1-b)"/>
<g transform="rotate(-6 80 60)">
<path d="{lens(22)}" fill="url(#f1-lens)"/>
<path d="M27 47 L40 47 L30 64 Z" fill="#2a2f39"/>
<path d="{lens(86)}" fill="url(#f1-lens)"/>
<path d="M92 47 Q104 46 108 48 L95 70 Q90 68 90 60 Z" fill="#fff" opacity=".10"/>
<path d="{lens(22)}" fill="none" stroke="url(#f1-frame)" stroke-width="4.5"/>
<path d="{lens(86)}" fill="none" stroke="url(#f1-frame)" stroke-width="4.5"/>
<path d="M65 50 Q75 44 86 50" fill="none" stroke="url(#f1-frame)" stroke-width="4"/>
<path d="M23 46 Q40 42 63 46 M88 46 Q105 42 128 46" fill="none" stroke="#8a7e72" stroke-width=".8" opacity=".7"/>
{cracks}
<path d="M30 70 L36 66 L33 75 Z" fill="#5a5c60"/>
<path d="M129 50 L150 41 L156 44" fill="none" stroke="#0f0d0c" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>
<path d="M129 50 L150 41" fill="none" stroke="#5b524a" stroke-width="1" stroke-linecap="round"/>
<path d="M21 50 L8 66 L4 64" fill="none" stroke="#0f0d0c" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>
</g>
<g fill="#cfd8e0" opacity=".8"><path d="M58 92 l4 -2 l1 3 z"/><path d="M48 98 l3 -1 l-1 3 z"/><path d="M66 99 l2 -2 l2 2 z"/></g>''')

# ---------- 2) an empty arm cast, bent at the elbow, on a hospital blanket ----------
def bez(p0, p1, p2, t):
    return ((1-t)**2*p0[0]+2*(1-t)*t*p1[0]+t*t*p2[0], (1-t)**2*p0[1]+2*(1-t)*t*p1[1]+t*t*p2[1])
# axis: upper arm A->elbow E, forearm E->wrist Wr->knuckles K; a rounded bend at the elbow
A, E, Wr, K = (42, 12), (54, 84), (118, 76), (142, 72)
axis = []
for i in range(30): t = i/29; axis.append(((A[0]+(E[0]-A[0])*t*0.66), A[1]+(E[1]-A[1])*t*0.66, 'u', t))
c0 = (A[0]+(E[0]-A[0])*0.66, A[1]+(E[1]-A[1])*0.66); c2 = (E[0]+(Wr[0]-E[0])*0.3, E[1]+(Wr[1]-E[1])*0.3)
for i in range(1, 30): t = i/29; x, y = bez(c0, E, c2, t); axis.append((x, y, 'e', t))
for i in range(1, 30): t = i/29; axis.append((c2[0]+(Wr[0]-c2[0])*t, c2[1]+(Wr[1]-c2[1])*t, 'f', t))
for i in range(1, 12): t = i/11; axis.append((Wr[0]+(K[0]-Wr[0])*t, Wr[1]+(K[1]-Wr[1])*t, 'h', t))
def width(kind, t):   # a real arm: thick upper arm, full elbow, forearm tapering to a narrow wrist, flat wider hand
    return {'u': 31 - 2*t, 'e': 29 + 2*math.sin(t*math.pi), 'f': 29 - 12*t**1.2, 'h': 17 + 5*math.sin(t*math.pi/2)}[kind]
left, right = [], []
for i, (x, y, k, t) in enumerate(axis):
    a, b = axis[max(0, i-1)], axis[min(len(axis)-1, i+1)]
    dx, dy = b[0]-a[0], b[1]-a[1]; L = math.hypot(dx, dy) or 1; nx, ny = -dy/L, dx/L; w = width(k, t)/2
    left.append((x+nx*w, y+ny*w)); right.append((x-nx*w, y-ny*w))
outline = left + right[::-1]
inner = [(x+(cx-x)*.35, y+(cy-y)*.35) for (x, y), (cx, cy) in zip(left, [(a[0], a[1]) for a in axis])]
lx, ly = left[-1]; rx, ry = right[-1]; ux, uy = left[0]; vx, vy = right[0]
weave = ''.join(f'<path d="M{x0} 0 l-60 120" />' for x0 in range(-20, 220, 5))
cast = frame('f2', '''
<linearGradient id="f2-bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#9fb4c4"/><stop offset="1" stop-color="#6f8799"/></linearGradient>
<linearGradient id="f2-cast" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fbfaf6"/><stop offset=".6" stop-color="#ebe8df"/><stop offset="1" stop-color="#cfcbbf"/></linearGradient>
<radialGradient id="f2-hole" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#2b2723"/><stop offset="1" stop-color="#6b645a"/></radialGradient>''',
f'''<rect width="{W}" height="{H}" fill="url(#f2-bg)"/>
<path d="M0 30 Q80 20 160 34 M0 70 Q80 60 160 74 M0 104 Q80 96 160 108" stroke="#8aa0b1" stroke-width="6" fill="none" opacity=".5"/>
<polygon points="{pts([(x+5, y+7) for x, y in outline])}" fill="#2c3b47" opacity=".45" filter="url(#f2-b)"/>
<clipPath id="f2-k"><polygon points="{pts(outline)}"/></clipPath>
<polygon points="{pts(outline)}" fill="url(#f2-cast)"/>
<g clip-path="url(#f2-k)"><g stroke="#cfc9bb" stroke-width=".7" opacity=".55">{weave}</g>
<polyline points="{pts(right)}" fill="none" stroke="#b9b4a6" stroke-width="9" opacity=".45" filter="url(#f2-b)"/>
<polyline points="{pts(inner)}" fill="none" stroke="#fff" stroke-width="4" opacity=".7" filter="url(#f2-b)"/></g>
<polygon points="{pts(outline)}" fill="none" stroke="#8f8a7e" stroke-width="1"/>
<ellipse cx="{(ux+vx)/2:.1f}" cy="{(uy+vy)/2:.1f}" rx="{math.hypot(ux-vx, uy-vy)/2+1:.1f}" ry="5.5" transform="rotate({math.degrees(math.atan2(vy-uy, vx-ux)):.1f} {(ux+vx)/2:.1f} {(uy+vy)/2:.1f})" fill="#e6e2d6" stroke="#9a9488" stroke-width="1"/>
<ellipse cx="{(ux+vx)/2:.1f}" cy="{(uy+vy)/2:.1f}" rx="{math.hypot(ux-vx, uy-vy)/2-3:.1f}" ry="3.6" transform="rotate({math.degrees(math.atan2(vy-uy, vx-ux)):.1f} {(ux+vx)/2:.1f} {(uy+vy)/2:.1f})" fill="url(#f2-hole)"/>
<ellipse cx="{(lx+rx)/2:.1f}" cy="{(ly+ry)/2:.1f}" rx="4" ry="{math.hypot(lx-rx, ly-ry)/2+.5:.1f}" transform="rotate({math.degrees(math.atan2(ry-ly, rx-lx))-90:.1f} {(lx+rx)/2:.1f} {(ly+ry)/2:.1f})" fill="#e6e2d6" stroke="#9a9488" stroke-width="1"/>
<ellipse cx="{(lx+rx)/2:.1f}" cy="{(ly+ry)/2:.1f}" rx="2.4" ry="{math.hypot(lx-rx, ly-ry)/2-2.5:.1f}" transform="rotate({math.degrees(math.atan2(ry-ly, rx-lx))-90:.1f} {(lx+rx)/2:.1f} {(ly+ry)/2:.1f})" fill="url(#f2-hole)"/>
<ellipse cx="126" cy="68" rx="5.5" ry="3.5" transform="rotate(-10 126 68)" fill="#e6e2d6" stroke="#9a9488" stroke-width="1"/>
<ellipse cx="126" cy="68" rx="3.6" ry="2" transform="rotate(-10 126 68)" fill="url(#f2-hole)"/>
<path d="M78 80 q3 -5 7 -1 q3 4 7 -1 q2 -3 5 0" fill="none" stroke="#2e5fa6" stroke-width="1.4" stroke-linecap="round" opacity=".85"/>
<path d="M40 34 q4 2 3 6 q-2 3 2 5" fill="none" stroke="#b33a32" stroke-width="1.3" stroke-linecap="round" opacity=".85"/>
<path d="M56 60 c3 -3 7 -1 5 2 c-2 3 -6 1 -3 -2 l6 4" fill="none" stroke="#2f7a50" stroke-width="1.3" stroke-linecap="round" opacity=".85"/>''')

# ---------- 3) an empty wheelchair in a hospital corridor ----------
spokes = ''.join(f'<line x1="{58+5*math.cos(a):.1f}" y1="{84+5*math.sin(a):.1f}" x2="{58+27*math.cos(a+.25):.1f}" y2="{84+27*math.sin(a+.25):.1f}"/>' for a in [i*math.pi/9 for i in range(18)])
wc = frame('f3', '''
<linearGradient id="f3-wall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d7e0dc"/><stop offset="1" stop-color="#b8c6c0"/></linearGradient>
<linearGradient id="f3-floor" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9eaba5"/><stop offset="1" stop-color="#6f7c76"/></linearGradient>
<linearGradient id="f3-chrome" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f4f6f8"/><stop offset=".5" stop-color="#9aa2ab"/><stop offset="1" stop-color="#5d646c"/></linearGradient>
<linearGradient id="f3-cloth" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#2c3036"/><stop offset=".5" stop-color="#454b53"/><stop offset="1" stop-color="#22262b"/></linearGradient>
<radialGradient id="f3-tyre" cx=".45" cy=".4" r=".6"><stop offset=".78" stop-color="#3a3c40"/><stop offset="1" stop-color="#16171a"/></radialGradient>''',
f'''<rect width="{W}" height="78" fill="url(#f3-wall)"/><rect y="78" width="{W}" height="42" fill="url(#f3-floor)"/>
<rect y="70" width="{W}" height="8" fill="#9fb0a9"/><path d="M0 78 H160" stroke="#7e8d87"/>
<rect x="104" y="10" width="40" height="52" rx="2" fill="#c8d3ce" stroke="#a9b7b1"/><path d="M124 10 v52" stroke="#a9b7b1"/>
<ellipse cx="76" cy="113" rx="54" ry="5" fill="#2e3834" opacity=".45" filter="url(#f3-b)"/>
<circle cx="70" cy="86" r="26" fill="none" stroke="#2a2c30" stroke-width="5" opacity=".55"/>
<path d="M46 22 L50 62 L94 64 L104 98" fill="none" stroke="url(#f3-chrome)" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>
<path d="M40 22 L52 22" stroke="#1d1f22" stroke-width="4" stroke-linecap="round"/>
<path d="M48 26 L52 60 L60 60 L57 28 Z" fill="url(#f3-cloth)"/>
<path d="M52 58 L96 60 L95 66 L54 65 Z" fill="url(#f3-cloth)"/>
<path d="M60 48 Q76 44 90 50" fill="none" stroke="url(#f3-chrome)" stroke-width="2.4" stroke-linecap="round"/>
<path d="M98 98 L114 99" stroke="url(#f3-chrome)" stroke-width="3" stroke-linecap="round"/>
<circle cx="58" cy="84" r="28" fill="none" stroke="url(#f3-tyre)" stroke-width="6"/>
<circle cx="58" cy="84" r="23.5" fill="none" stroke="url(#f3-chrome)" stroke-width="1.6"/>
<g stroke="#c3c9cf" stroke-width=".7">{spokes}</g>
<circle cx="58" cy="84" r="5" fill="url(#f3-chrome)" stroke="#4d535a" stroke-width=".8"/>
<path d="M36 70 A28 28 0 0 1 58 56" fill="none" stroke="#fff" stroke-width="1.2" opacity=".35"/>
<path d="M104 98 L106 106" stroke="url(#f3-chrome)" stroke-width="2.5"/>
<circle cx="106" cy="108" r="5" fill="#26282c"/><circle cx="106" cy="108" r="1.8" fill="#9aa2ab"/>''')

# ---------- 4) a shallow grave in the desert at dusk ----------
rnd = random.Random(9)
grain = ''.join(f'<circle cx="{rnd.uniform(0,W):.1f}" cy="{rnd.uniform(78,H):.1f}" r="{rnd.uniform(.25,.7):.2f}" fill="{rnd.choice(["#b98a55","#f0c890","#a87a48"])}" opacity=".6"/>' for _ in range(220))
grave = frame('f4', '''
<linearGradient id="f4-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2d3a6b"/><stop offset=".45" stop-color="#b8566a"/><stop offset=".8" stop-color="#f19a5a"/><stop offset="1" stop-color="#f7c27a"/></linearGradient>
<linearGradient id="f4-sand" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d9a066"/><stop offset="1" stop-color="#b87d47"/></linearGradient>
<radialGradient id="f4-sun" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#fff2c0"/><stop offset=".6" stop-color="#ffd27a"/><stop offset="1" stop-color="#ffb35a" stop-opacity="0"/></radialGradient>
<radialGradient id="f4-hole" cx=".5" cy=".35" r=".6"><stop offset="0" stop-color="#1c120c"/><stop offset="1" stop-color="#5a3b24"/></radialGradient>
<linearGradient id="f4-cac" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#2f5a36"/><stop offset=".45" stop-color="#5f9a5a"/><stop offset="1" stop-color="#2a4c2f"/></linearGradient>
<linearGradient id="f4-wood" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#6b4325"/><stop offset=".5" stop-color="#a5703f"/><stop offset="1" stop-color="#5a371e"/></linearGradient>
<linearGradient id="f4-steel" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#dfe3e6"/><stop offset="1" stop-color="#6d747b"/></linearGradient>''',
f'''<rect width="{W}" height="{H}" fill="url(#f4-sky)"/>
<circle cx="112" cy="66" r="26" fill="url(#f4-sun)"/>
<path d="M0 74 L10 62 L30 61 L36 70 L60 70 L66 64 L84 64 L90 74 Z" fill="#6e3a44" opacity=".85"/>
<path d="M0 76 Q50 68 100 74 Q130 78 160 72 L160 120 L0 120 Z" fill="url(#f4-sand)"/>{grain}
<path d="M0 96 Q60 88 160 94" stroke="#c48f58" stroke-width="3" fill="none" opacity=".6"/>
<path d="M18 80 L120 112" stroke="#6b4a3a" stroke-width="5" opacity=".18" filter="url(#f4-b)"/>
<path d="M86 104 Q92 88 110 88 Q132 89 138 104 Q112 110 86 104 Z" fill="#c78d55"/>
<path d="M88 102 Q96 92 110 92" stroke="#e3b27a" stroke-width="1.5" fill="none" opacity=".7"/>
<ellipse cx="62" cy="104" rx="30" ry="9" fill="url(#f4-hole)"/>
<path d="M32 104 Q62 116 92 104" stroke="#e7b57c" stroke-width="1.6" fill="none" opacity=".8"/>
<path d="M34 102 Q62 94 90 102" stroke="#3a2518" stroke-width="1" fill="none" opacity=".7"/>
<g transform="rotate(16 116 70)"><rect x="113.5" y="40" width="5" height="44" rx="2" fill="url(#f4-wood)"/>
<path d="M110 40 h12" stroke="#4d2f19" stroke-width="4.5" stroke-linecap="round"/>
<path d="M109 84 h15 l-1.5 12 q-6 7 -12 0 z" fill="url(#f4-steel)"/></g>
<g>
<path d="M24 102 L24 46 Q24 38 31 38 Q38 38 38 46 L38 102 Z" fill="url(#f4-cac)"/>
<path d="M24 80 L17 80 Q11 80 11 73 L11 60 Q11 55 15.5 55 Q20 55 20 60 L20 71 L24 71 Z" fill="url(#f4-cac)"/>
<path d="M38 70 L44 70 L44 54 Q44 49 48.5 49 Q53 49 53 54 L53 73 Q53 79 47 79 L38 79 Z" fill="url(#f4-cac)"/>
<path d="M28 42 V100 M31 39 V100 M34 42 V100 M14 58 V78 M17 57 V77 M47 52 V76 M50 52 V76" stroke="#8cc07f" stroke-width=".7" opacity=".55"/>
<path d="M24 102 L38 102 L34 106 L22 106 Z" fill="#8a5a33" opacity=".35"/></g>''')

art = {'beat': sun, 'cast': cast, 'wc': wc, 'grave': grave}
json.dump(art, open('fates2.json', 'w'))
open('fates2.html', 'w').write('<!doctype html><meta charset=utf8><body style="margin:0;background:#2d3530;display:flex;flex-wrap:wrap;gap:20px;padding:20px;width:460px">' + ''.join(f'<div>{x}</div>' for x in art.values()) + '</body>')
