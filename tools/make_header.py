"""Generate the animated profile header SVGs (light and dark)."""
import math
import os
import random
import sys

OUT = sys.argv[1]
W, H = 900, 240
random.seed(7)

# Seeded random walk on top of a convex trend: low under the text, rising on the right.
n = 140
pts = []
noise = 0.0
for i in range(n):
    t = i / (n - 1)
    noise = 0.82 * noise + random.gauss(0, 5.0)
    u = min(1.0, max(0.0, (t - 0.55) / 0.45))
    rise = u * u * (3 - 2 * u)
    y = 208 - 4 * t - 150 * rise + noise * (0.45 + 0.55 * t)
    x = 20 + t * (W - 60)
    pts.append((x, max(30, min(228, y))))

line = "M" + " L".join("%.1f %.1f" % p for p in pts)
area = line + " L%.1f %d L%.1f %d Z" % (pts[-1][0], H, pts[0][0], H)
ex, ey = pts[-1]

# Albert palette from the personal site: a navy card, sky-blue equity curve, cyan tick.
# Both schemes use the same navy card so the profile reads like the (dark-only) site
# whatever GitHub theme the viewer is on.
_NAVY = dict(fg="#f4f6fb", muted="#a7b0cb", accent="#76beea", tick="#2daee0",
             grid="rgba(223,230,241,0.08)", card="#0f1536", border="rgba(223,230,241,0.18)")
THEMES = {"light": _NAVY, "dark": _NAVY}

FONT = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif"
MONO = "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace"

TEMPLATE = """<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" role="img" aria-labelledby="t">
<title id="t">Paul-Antoine Bonin</title>
<defs>
<linearGradient id="fill" x1="0" y1="0" x2="0" y2="1">
<stop offset="0" stop-color="{accent}" stop-opacity="0.22"/>
<stop offset="1" stop-color="{accent}" stop-opacity="0"/>
</linearGradient>
</defs>
<style>
.line {{ stroke-dasharray: 1; stroke-dashoffset: 1; animation: draw 2.6s cubic-bezier(.4,0,.2,1) .3s forwards; }}
.area {{ opacity: 0; animation: fade 1.2s ease-out 2.2s forwards; }}
.dot {{ opacity: 0; animation: fade .4s ease-out 2.8s forwards; }}
.ring {{ opacity: 0; transform-origin: {ex:.1f}px {ey:.1f}px; animation: pulse 2.4s ease-out 3s infinite; }}
.txt {{ opacity: 0; animation: rise .9s ease-out forwards; }}
.d1 {{ animation-delay: .1s; }} .d2 {{ animation-delay: .5s; }} .d3 {{ animation-delay: .9s; }}
@keyframes draw {{ to {{ stroke-dashoffset: 0; }} }}
@keyframes fade {{ to {{ opacity: 1; }} }}
@keyframes rise {{ from {{ opacity: 0; transform: translateY(8px); }} to {{ opacity: 1; transform: none; }} }}
@keyframes pulse {{ 0% {{ opacity: .6; transform: scale(1); }} 100% {{ opacity: 0; transform: scale(3.2); }} }}
@media (prefers-reduced-motion: reduce) {{
  .line, .area, .dot, .txt {{ animation: none; opacity: 1; stroke-dashoffset: 0; }}
  .ring {{ display: none; }}
}}
</style>
<rect x="0.5" y="0.5" width="{cw}" height="{ch}" rx="14" fill="{card}" stroke="{border}" stroke-width="1"/>
<g stroke="{grid}" stroke-width="1" stroke-dasharray="2 6">
<line x1="20" y1="60" x2="{gx}" y2="60"/>
<line x1="20" y1="120" x2="{gx}" y2="120"/>
<line x1="20" y1="180" x2="{gx}" y2="180"/>
</g>
<path class="area" d="{area}" fill="url(#fill)"/>
<path class="line" d="{line}" pathLength="1" fill="none" stroke="{accent}" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/>
<circle class="ring" cx="{ex:.1f}" cy="{ey:.1f}" r="4" fill="none" stroke="{tick}" stroke-width="1.5"/>
<circle class="dot" cx="{ex:.1f}" cy="{ey:.1f}" r="4" fill="{tick}"/>
<text class="txt d1" x="40" y="96" font-family="{FONT}" font-size="54" font-weight="700" fill="{fg}" letter-spacing="-1">Paul-Antoine Bonin</text>
<text class="txt d2" x="42" y="134" font-family="{FONT}" font-size="20" fill="{muted}">Maths, data and finance at Mines Paris PSL × Albert School</text>
<text class="txt d3" x="42" y="166" font-family="{MONO}" font-size="14" fill="{tick}">quant research  ·  ML systems  ·  formal maths</text>
</svg>
"""

os.makedirs(OUT, exist_ok=True)
for name, th in THEMES.items():
    svg = TEMPLATE.format(W=W, H=H, line=line, area=area, ex=ex, ey=ey, gx=W - 20, cw=W - 1, ch=H - 1,
                          FONT=FONT, MONO=MONO, **th)
    with open(os.path.join(OUT, "header-%s.svg" % name), "w") as f:
        f.write(svg)
print("ok", ex, ey)
