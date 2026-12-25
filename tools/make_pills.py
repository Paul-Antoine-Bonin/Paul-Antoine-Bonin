"""Build the organisation pills (avatar plus @name) as light and dark SVGs.

Usage: python3 tools/make_pills.py assets
Avatars are downloaded once and embedded, since an SVG shown as an image cannot load
anything external.
"""
import base64
import os
import sys
import urllib.request

from PIL import ImageFont

ORGS = {"facebookresearch": 16943930, "huggingface": 25720743}
# Navy card for every theme, to match the personal site (dark only).
_NAVY = dict(fg="#f4f6fb", border="rgba(223,230,241,0.18)", tile="#0a0f2c", card="#0f1536")
THEMES = {"light": _NAVY, "dark": _NAVY}
FONT = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif"
H, PAD, AV, GAP, SIZE = 44, 8, 28, 12, 17
# Width is measured once here and pinned with textLength, so the pill fits whatever
# font the viewer ends up with.
MEASURE = ImageFont.truetype("/System/Library/Fonts/HelveticaNeue.ttc", SIZE, index=10)


def avatar(uid):
    url = "https://avatars.githubusercontent.com/u/%d?s=96&v=4" % uid
    with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "pills"})) as r:
        mime = r.headers.get_content_type()
        return "data:%s;base64,%s" % (mime, base64.b64encode(r.read()).decode())


def pill(login, data_uri, th):
    text = "@" + login
    tw = round(MEASURE.getlength(text))
    w = PAD + 2 + AV + GAP + tw + 16
    tx = PAD + 2 + AV + GAP
    return """<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="{w}" height="{H}" viewBox="0 0 {w} {H}" role="img" aria-label="{text}">
<rect x="0.75" y="0.75" width="{rw}" height="{rh}" rx="9" fill="{card}" stroke="{border}" stroke-width="1.5"/>
<clipPath id="c"><rect x="{ax}" y="{ay}" width="{AV}" height="{AV}" rx="6"/></clipPath>
<rect x="{ax}" y="{ay}" width="{AV}" height="{AV}" rx="6" fill="{tile}"/>
<image x="{ax}" y="{ay}" width="{AV}" height="{AV}" clip-path="url(#c)" href="{img}" xlink:href="{img}"/>
<rect x="{ax}" y="{ay}" width="{AV}" height="{AV}" rx="6" fill="none" stroke="{border}" stroke-width="1"/>
<text x="{tx}" y="{ty}" font-family="{FONT}" font-size="{SIZE}" font-weight="600" fill="{fg}" textLength="{tw}" lengthAdjust="spacingAndGlyphs">{text}</text>
</svg>
""".format(w=w, H=H, rw=w - 1.5, rh=H - 1.5, ax=PAD + 2, ay=(H - AV) // 2, AV=AV, img=data_uri,
           tx=tx, ty=H // 2 + 6, tw=tw, FONT=FONT, SIZE=SIZE, text=text, **th)


def main():
    out = sys.argv[1]
    os.makedirs(out, exist_ok=True)
    for login, uid in ORGS.items():
        uri = avatar(uid)
        for name, th in THEMES.items():
            with open(os.path.join(out, "org-%s-%s.svg" % (login, name)), "w") as f:
                f.write(pill(login, uri, th))
    print("ok")


if __name__ == "__main__":
    main()
