# The juice man: an original character, not a real person. A noir silhouette in profile: a heavy-set man in a fedora and
# dark suit, lit from behind by a warm lamp so only a thin gold rim of light picks out his profile, with a cigarette's
# glowing tip and smoke curling up. No drawn face: the outline does the work.
import json
INK = '#0c0a09'
svg = f'''<svg viewBox="0 0 160 120" width="208" height="156" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
<defs>
<clipPath id="jm-c"><rect width="160" height="120" rx="14"/></clipPath>
<radialGradient id="jm-bg" cx=".7" cy=".38" r=".7"><stop offset="0" stop-color="#b07a3e"/><stop offset=".3" stop-color="#5a3a22"/><stop offset=".75" stop-color="#1c1410"/><stop offset="1" stop-color="#0a0807"/></radialGradient>
<filter id="jm-blur" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="2.4"/></filter>
<filter id="jm-soft" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation=".7"/></filter>
</defs>
<g clip-path="url(#jm-c)">
<rect width="160" height="120" fill="url(#jm-bg)"/>
<path d="M118 49 C126 40 114 32 123 22 C130 14 121 8 128 -2" fill="none" stroke="#e6d6bf" stroke-width="3.5" opacity=".22" filter="url(#jm-blur)"/>
<path d="M118 49 C125 40 115 33 123 23 C129 15 121 8 127 -1" fill="none" stroke="#f3e8d6" stroke-width="1" opacity=".4" filter="url(#jm-soft)"/>
<path d="M18 122 C20 104 30 92 48 86 C56 83 62 80 64 76 L90 78 C96 84 108 88 120 94 C132 100 140 110 142 122 Z" fill="{INK}"/>
<path d="M90 78 C96 84 108 88 120 94 C132 100 140 110 142 122" fill="none" stroke="#e7ae62" stroke-width="1.5" opacity=".85"/>
<path d="M64 80 C62 70 58 60 59 48 C60 40 64 34 70 31 L96 31 C97 34 97 37 98 40 C101 43 104 46 105 49 C103 51 100 51 99 52 C100 53 101 54 100 55 C99 56 99 57 98 58 C98 61 97 63 95 65 C92 68 88 69 86 70 L90 78 Z" fill="{INK}"/>
<path d="M96 31 C97 34 97 37 98 40 C101 43 104 46 105 49 C103 51 100 51 99 52 C100 53 101 54 100 55 C99 56 99 57 98 58 C98 61 97 63 95 65 C92 68 88 69 86 70" fill="none" stroke="#efb96a" stroke-width="1.3" opacity=".95"/>
<path d="M86 70 L90 78" fill="none" stroke="#efb96a" stroke-width="1.1" opacity=".7"/>
<path d="M45 32 C58 26 98 25 112 29 C108 32 60 34 45 32 Z" fill="{INK}"/>
<path d="M62 29 C62 20 64 12 70 9 C75 11 79 11 83 9 C89 11 92 18 93 28 Z" fill="{INK}"/>
<path d="M63 27 C70 25 86 25 93 26 L93 29 C86 28 70 28 63 30 Z" fill="#3a2a1e"/>
<path d="M83 9 C89 11 92 18 93 28 M98 27.6 C104 28 110 28.4 112 29" fill="none" stroke="#efb96a" stroke-width="1.1" opacity=".85"/>
<rect x="99" y="53" width="17" height="2.4" rx="1.1" fill="#e9e1d3" transform="rotate(-10 99 54)"/>
<circle cx="116.6" cy="50.6" r="1.9" fill="#ff7a2e"/>
<circle cx="116.6" cy="50.6" r="5" fill="#ff8a3a" opacity=".4" filter="url(#jm-blur)"/>
</g>
<rect x="1" y="1" width="158" height="118" rx="13" fill="none" stroke="#e9dcbc" stroke-opacity=".5" stroke-width="2"/></svg>'''
json.dump({{'juice': svg}}, open('juice.json', 'w')) if False else json.dump({'juice': svg}, open('juice.json', 'w'))
open('juice.html', 'w').write('<!doctype html><meta charset=utf8><body style="margin:0;background:#2d3530;padding:20px">' + svg + '</body>')
